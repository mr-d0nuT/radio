/**
 * Persistent state & config manager for tracks-engine.
 * Stores config, API token, downloaded library metadata, wishlist, and friends
 * inside a local data directory (default ~/.tracks-engine).
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

export function defaultDataDir() {
    return process.env.TRACKS_DATA_DIR || path.join(os.homedir(), '.tracks-engine');
}

export function defaultDownloadDir({ plataforma = process.platform, home = os.homedir() } = {}) {
    return process.env.TRACKS_DOWNLOAD_DIR || path.join(home, 'Music', ['darwin', 'win32'].includes(plataforma) ? 'Soulseek' : 'DonutTracks');
}

const hiEs = p => { try { const st = fs.statSync(p); return st.isFile() && st.size > 0; } catch { return false; } };

/** Tots els arxius de dins d'una carpeta, sense els amagats. */
function arxius(dir) {
    let es = [];
    try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch {}
    return es.filter(e => !e.name.startsWith('.')).flatMap(e => {
        const p = path.join(dir, e.name);
        return e.isDirectory() ? arxius(p) : e.isFile() ? [p] : [];
    });
}

/** A Windows un antivirus pot tenir l'arxiu agafat un instant: s'hi torna. */
export function posaAlLloc(de, a, { rename = fs.renameSync, cops = process.platform === 'win32' ? 12 : 0 } = {}) {
    for (let i = 0; ; i++) {
        try { return rename(de, a); } catch (e) {
            if (i >= cops || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e;
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
        }
    }
}

export class StateStore {
    constructor(dataDir = defaultDataDir(), { plataforma = process.platform, home = os.homedir() } = {}) {
        this.plataforma = plataforma;
        this.home = home;
        this.perdudes = []; // les de la Biblioteca que ara no són al seu lloc
        this.dataDir = path.resolve(dataDir);
        this.configPath = path.join(this.dataDir, 'config.json');
        this.libraryPath = path.join(this.dataDir, 'library.json');
        this.llistesPath = path.join(this.dataDir, 'llistes.json');
        this.data = this._loadConfig();
        this.library = this._loadLibrary();
    }

    _ensureDir(dir) {
        fs.mkdirSync(dir, { recursive: true });
    }

    _loadConfig() {
        this._ensureDir(this.dataDir);
        let parsed = {};
        try {
            if (fs.existsSync(this.configPath)) {
                parsed = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
            }
        } catch {
            parsed = {};
        }
        const muda = this._mudaCarpeta(parsed);
        const downloadDir = parsed.downloadDir || defaultDownloadDir(this);
        this._carpetaACasa(downloadDir);
        const sharedDirs = Array.isArray(parsed.sharedDirs) && parsed.sharedDirs.length > 0
            ? parsed.sharedDirs
            : [downloadDir];
        const cfg = {
            serverHost: parsed.serverHost || 'server.slsknet.org',
            serverPort: Number(parsed.serverPort) || 2242,
            listenPort: Number(parsed.listenPort) || 2234,
            username: parsed.username || '',
            password: parsed.password || '',
            apiToken: process.env.TRACKS_TOKEN || parsed.apiToken || crypto.randomBytes(24).toString('hex'),
            downloadDir,
            sharedDirs,
            maxDownloadConcurrency: Number(parsed.maxDownloadConcurrency) || 3,
            maxUploadSlots: Number(parsed.maxUploadSlots) || 3,
            autoFallback: parsed.autoFallback !== false,
            description: parsed.description || 'Radio Tracks Engine (clean-room Node.js)',
            wishlist: Array.isArray(parsed.wishlist) ? parsed.wishlist : [],
            friends: Array.isArray(parsed.friends) ? parsed.friends : [],
            rooms: Array.isArray(parsed.rooms) ? parsed.rooms : [],
            blockedUsers: Array.isArray(parsed.blockedUsers) ? parsed.blockedUsers : [],
            carpetaMac: parsed.carpetaMac || this.plataforma === 'darwin',
            ...(parsed.ordenada && { ordenada: true }),      // una carpeta per llista, i cada arxiu amb el nom de la cançó
            ...(parsed.mudaDe && { mudaDe: parsed.mudaDe }), // s'estava mudant des d'aquesta (muda.mjs)
        };
        if (muda) this._writeJson(this.configPath, parsed);
        if (!parsed.apiToken) this._writeJson(this.configPath, cfg);
        return cfg;
    }

    /**
     * Al Mac, les cançons van a Música/Soulseek, que es veu al Finder. Qui encara tenia una de les carpetes
     * d'abans hi passa un sol cop; la que ha triat un mateix no es toca. La vella es continua compartint si no és buida.
     */
    _mudaCarpeta(parsed) {
        if (this.plataforma !== 'darwin' || parsed.carpetaMac || !parsed.downloadDir || process.env.TRACKS_DOWNLOAD_DIR) return false;
        const vella = path.resolve(parsed.downloadDir), nova = defaultDownloadDir(this);
        if (![path.join(this.dataDir, 'downloads'), path.join(this.home, 'Music', 'DonutTracks')].includes(vella)) return false;
        try { this._ensureDir(nova); } catch { return false; }
        const altres = (Array.isArray(parsed.sharedDirs) ? parsed.sharedDirs : []).filter(d => path.resolve(d) !== vella && path.resolve(d) !== nova);
        Object.assign(parsed, { downloadDir: nova, sharedDirs: [nova, ...altres, ...(arxius(vella).length ? [vella] : [])], carpetaMac: true });
        return true;
    }

    _loadLibrary() {
        let desades = [];
        try { desades = JSON.parse(fs.readFileSync(this.libraryPath, 'utf8')); } catch {}
        this.library = Array.isArray(desades) ? desades.filter(x => x && x.localPath) : [];
        this.getLibrary();
        if (this._senseRepetides()) { try { this._desaLibrary(); } catch {} }
        return this.library;
    }

    /** Les que ara no hi són també es desen: si l'arxiu torna, tornen amb el títol i la llista que tenien. */
    _desaLibrary() {
        this._writeJson(this.libraryPath, [...this.library, ...this.perdudes]);
    }

    /** Busca per nom, a la carpeta de les cançons, les que han canviat de lloc. */
    _retroba() {
        const nom = p => path.basename(p).normalize('NFC'), on = new Map();
        for (const p of arxius(this.data.downloadDir)) on.set(nom(p), [...(on.get(nom(p)) || []), p]);
        const mida = p => { try { return fs.statSync(p).size; } catch { return 0; } };
        const trobades = [];
        this.perdudes = this.perdudes.filter(x => {
            const ps = hiEs(x.localPath) ? [x.localPath] : (on.get(nom(x.localPath)) || []).filter(hiEs);
            if (!ps.length) return true;
            trobades.push({ ...x, localPath: ps.find(p => mida(p) === x.size) || ps[0] });
            return false;
        });
        if (trobades.length) this.library = [...this.library, ...trobades].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
        return trobades.length;
    }

    _writeJson(filePath, value) {
        this._ensureDir(path.dirname(filePath));
        const tmp = `${filePath}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(value, null, 2), { mode: 0o600 });
        posaAlLloc(tmp, filePath);
    }

    /** Les llistes que comparteixen l'app i els navegadors d'aquest ordinador: { rev, llistes }. */
    getLlistes() {
        if (!this.llistes) {
            try {
                const x = JSON.parse(fs.readFileSync(this.llistesPath, 'utf8'));
                if (Array.isArray(x.llistes)) this.llistes = { rev: Number(x.rev) || 1, llistes: x.llistes };
            } catch {}
        }
        return this.llistes || { rev: 0, llistes: [] };
    }

    /** `base` és la versió que tenia qui les desa: si mentrestant n'hi ha una altra, no es trepitja (null). */
    saveLlistes(llistes, base) {
        const ara = this.getLlistes();
        if (base !== ara.rev) return null;
        if (!Array.isArray(llistes) || llistes.length > 2000 || !llistes.every(x => x && typeof x.id === 'string' && Array.isArray(x.tracks))) throw new Error('Invalid playlists');
        const nou = { rev: ara.rev + 1, llistes };
        if (ara.rev) try { fs.copyFileSync(this.llistesPath, this.llistesPath.replace('.json', '.anterior.json')); } catch {}
        this._writeJson(this.llistesPath, nou);
        return (this.llistes = nou);
    }

    saveConfig(patch = {}) {
        const allowed = [
            'serverHost', 'serverPort', 'listenPort', 'username', 'password',
            'downloadDir', 'sharedDirs', 'maxDownloadConcurrency', 'maxUploadSlots',
            'autoFallback', 'description', 'wishlist', 'friends', 'rooms', 'blockedUsers',
        ];
        for (const k of allowed) {
            if (patch[k] !== undefined) this.data[k] = patch[k];
        }
        this._carpetaACasa(this.data.downloadDir);
        this._writeJson(this.configPath, this.data);
        return this.publicConfig();
    }

    /** Si la carpeta és en un disc que ara no hi és, el motor engega igualment: les cançons tornen quan torna el disc. */
    _carpetaACasa(dir) {
        try { this._ensureDir(dir); } catch (e) { console.error(`  No s'arriba a ${dir}: ${e.code || e.message}`); }
    }

    /** La carpeta de les cançons, quan es muda (muda.mjs). */
    posaCarpeta(canvis) {
        Object.assign(this.data, canvis);
        this._writeJson(this.configPath, this.data);
    }

    /** Una cançó ara és en un altre lloc. Es desa a part, que són moltes de seguides; `ja`: si ha canviat de nom, de seguida. */
    canviaLloc(id, localPath, ja = false) {
        const x = this.getLibraryItem(id);
        if (x) x.localPath = localPath;
        if (ja) this._desaLibrary();
    }

    desaLloc() { this._desaLibrary(); }

    /** Com es diuen a la Biblioteca: { id: nom }. Buit, torna a manar el de l'arxiu. */
    posaNoms(noms) {
        let nous = 0;
        for (const [id, nom] of Object.entries(noms && typeof noms === 'object' ? noms : {})) {
            const x = this.getLibraryItem(id), net = typeof nom === 'string' ? nom.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
            if (!x || (x.nom || '') === net) continue;
            if (net) x.nom = net; else delete x.nom;
            nous++;
        }
        if (nous) this._desaLibrary();
        return nous;
    }

    /** Returns config safe to send to the web UI (never exposes raw password). */
    publicConfig() {
        return {
            serverHost: this.data.serverHost,
            serverPort: this.data.serverPort,
            listenPort: this.data.listenPort,
            username: this.data.username,
            hasPassword: Boolean(this.data.password),
            downloadDir: this.data.downloadDir,
            sharedDirs: this.data.sharedDirs,
            maxDownloadConcurrency: this.data.maxDownloadConcurrency,
            maxUploadSlots: this.data.maxUploadSlots,
            autoFallback: this.data.autoFallback,
            description: this.data.description,
            wishlist: this.data.wishlist,
            friends: this.data.friends,
            rooms: this.data.rooms,
            blockedUsers: this.data.blockedUsers,
        };
    }

    addLibraryItem(item) {
        const idx = this.library.findIndex(x => x.id === item.id);
        if (idx >= 0) this.library[idx] = { ...this.library[idx], ...item };
        else this.library.unshift(item);
        this.perdudes = this.perdudes.filter(x => x.id !== item.id);
        this._senseRepetides();
        this._desaLibrary();
        return item;
    }

    /**
     * Un arxiu esborrat a mà i tornat a baixar té dues fitxes: la vella tornaria com una cançó solta. Es queda la nova, i també les
     * que encara són en alguna llista. Si no se sap quines llistes hi ha, no es treu res. Torna si n'ha tret.
     */
    _senseRepetides() {
        const { llistes } = this.getLlistes(), cami = x => path.resolve(x.localPath).normalize('NFC'), nova = new Map();
        if (!llistes.length) return false;
        for (const x of this.library) { const y = nova.get(cami(x)); if (!y || (x.addedAt || 0) > (y.addedAt || 0)) nova.set(cami(x), x); }
        const repetides = [...this.library, ...this.perdudes].filter(x => nova.has(cami(x)) && nova.get(cami(x)) !== x);
        if (!repetides.length) return false;
        const enLlista = new Set(llistes.flatMap(l => l.tracks.map(t => t && t.dlId)));
        const fora = new Set(repetides.filter(x => !enLlista.has(x.id)));
        this.library = this.library.filter(x => !fora.has(x));
        this.perdudes = this.perdudes.filter(x => !fora.has(x));
        return fora.size > 0;
    }

    removeLibraryItem(id) {
        const idx = this.library.findIndex(x => x.id === id);
        if (idx === -1) return null;
        const [removed] = this.library.splice(idx, 1);
        this._desaLibrary();
        return removed;
    }

    /** Unes quantes de cop: es desa una sola vegada. Torna les que hi eren. */
    removeLibraryItems(ids) {
        const fora = new Set(ids), tretes = this.library.filter(x => fora.has(x.id));
        if (!tretes.length) return tretes;
        this.library = this.library.filter(x => !fora.has(x.id));
        this._desaLibrary();
        return tretes;
    }

    getLibraryItem(id) {
        return this.library.find(x => x.id === id) || null;
    }

    getLibrary() {
        const falten = this.library.filter(x => !hiEs(x.localPath));
        if (falten.length) {
            this.library = this.library.filter(x => !falten.includes(x));
            this.perdudes.push(...falten);
        }
        // Sense cap de nova, es torna a mirar cada mig minut: potser les estan movent ara
        if (this.perdudes.length && (falten.length || Date.now() - (this._buscat || 0) > 30_000)) {
            this._buscat = Date.now();
            if (this._retroba()) { this._senseRepetides(); try { this._desaLibrary(); } catch {} }
        }
        return this.library;
    }
}
