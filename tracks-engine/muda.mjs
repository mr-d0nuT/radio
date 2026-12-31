/**
 * MUDAR LA BIBLIOTECA — portar totes les cançons a una altra carpeta, i que a partir d'ara sigui la bona
 *
 * La carpeta es tria al tauler del Mac o del Windows, que obre el motor mateix: així funciona igual a l'app i al navegador, i cap web no pot
 * dir a quina carpeta va res. Les cançons conserven l'identificador, i per això les llistes, els cors i els noms no se n'assabenten.
 *
 * El disc és com la Biblioteca: cada llista té una carpeta que se'n diu igual, i cada arxiu es diu com la cançó. A partir d'aquí s'hi
 * manté sol: si es canvia el nom d'una llista o d'una cançó, o si se'n baixa una de nova, `ordena()` ho posa al seu lloc.
 *
 * Cap cançó no deixa de ser al disc en cap moment: al mateix disc només canvia de lloc, i a un altre no s'esborra la vella fins
 * que la nova hi és sencera. Mai no se'n trepitja cap. Si es talla a mig fer, tot segueix sonant i es continua en tornar a obrir.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

export const TAULER = `ObjC.import('AppKit');
function run(a) {
    const app = $.NSApplication.sharedApplication, p = $.NSOpenPanel.openPanel;
    app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);
    p.canChooseDirectories = true; p.canChooseFiles = false; p.canCreateDirectories = true; p.allowsMultipleSelection = false;
    p.message = a[0]; p.prompt = a[1]; p.directoryURL = $.NSURL.fileURLWithPath(a[2]);
    app.activateIgnoringOtherApps(true);
    return Number(p.runModal) === 1 ? p.URL.path.js : '';
}`;
/**
 * El de Windows. El que diu arriba per l'entorn, i així no hi ha res a escapar. La finestra transparent hi és perquè el tauler
 * surti al davant de tot: d'un programa sense finestra, Windows l'obriria a sota.
 */
export const TAULER_PC = `$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false; Opacity = 0; StartPosition = 'CenterScreen' }
$f.Show(); $f.Activate()
$d = New-Object System.Windows.Forms.FolderBrowserDialog -Property @{ Description = $env:RADIO_DIU; SelectedPath = $env:RADIO_DES; ShowNewFolderButton = $true }
$r = $d.ShowDialog($f)
$f.Close()
if ($r -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($d.SelectedPath) }`;
/** El PowerShell que porta tot Windows, pel camí sencer: cap altre programa que se'n digui no s'hi pot posar al mig. */
export const powershell = (env = process.env) => path.win32.join(env.SystemRoot || env.windir || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const DIU = {
    ca: ['Tria on vols la Biblioteca, o crea una carpeta nova. S\'hi mouran {n} cançons ({mida}), amb una carpeta per a cada llista i els noms que tenen a la Biblioteca, i les noves també hi aniran. El que hi hagi de música es compartirà a Soulseek, com fins ara.', 'Moure-la aquí'],
    es: ['Elige dónde quieres la Biblioteca, o crea una carpeta nueva. Se moverán {n} canciones ({mida}), con una carpeta para cada lista y los nombres que tienen en la Biblioteca, y las nuevas también irán ahí. La música que haya se compartirá en Soulseek, como hasta ahora.', 'Moverla aquí'],
    en: ['Choose where you want the Library, or create a new folder. {n} songs ({mida}) will move there, with a folder for each playlist and the names they have in the Library, and new ones will go there too. Any music in it will be shared on Soulseek, as it is now.', 'Move it here'],
};

/** Obre el tauler i torna la carpeta triada, o '' si s'ha deixat córrer. */
export const tauler = (missatge, boto, des) => new Promise((ok, no) => {
    if (process.platform === 'win32') return execFile(powershell(), ['-NoProfile', '-STA', '-Command', TAULER_PC],
        { windowsHide: true, env: { ...process.env, RADIO_DIU: missatge, RADIO_DES: des } }, (e, out) => (e ? no(e) : ok(String(out).trim())));
    execFile('/usr/bin/osascript', ['-l', 'JavaScript', '-e', TAULER, missatge, boto, des], (e, out) => (e ? no(e) : ok(String(out).replace(/\n$/, ''))));
});

const MARGE = 50e6;                             // que el disc no quedi ple del tot
const net = p => path.resolve(p).normalize('NFC');
/** `p` és a dins de `dir`? `cami`: el mòdul de camins, que a Windows no distingeix majúscules i té una arrel per disc. */
export function dins(p, dir, cami = path) {
    const n = x => cami.resolve(x).normalize('NFC'), r = cami.relative(n(dir), n(p));
    return Boolean(r) && r !== '..' && !r.startsWith('..' + cami.sep) && !cami.isAbsolute(r);
}
/** Ni l'arrel del disc del sistema ni la llista de discos: una de les altres unitats sencera, sí. */
export const esArrel = (dir, casa, cami = path) => dir === '/Volumes' || (dir === cami.parse(dir).root && dir.toLowerCase() === cami.parse(casa).root.toLowerCase());
/** Triar un disc sencer de Windows («D:\\»): a l'arrel no s'hi pot treballar com en una carpeta, i s'hi fa la nostra. */
export const laCarpeta = (dir, casa, cami = path) => (dir && dir === cami.parse(dir).root && !esArrel(dir, casa, cami) ? cami.join(dir, 'Soulseek') : dir);
/** El mateix arxiu amb dos noms? Els números de Windows no caben en un número normal: arrodonits, dos arxius diferents semblarien el mateix. */
export const mateixArxiu = (p, q) => { try { const [a, b] = [p, q].map(x => fs.statSync(x, { bigint: true })); return a.ino === b.ino && a.dev === b.dev; } catch { return false; } };
const real = p => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
const midaDe = p => { try { return fs.statSync(p).size; } catch { return 0; } };
const enGB = b => (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.max(1, Math.round(b / 1e6)) + ' MB');

/** Un nom que valgui a qualsevol disc, també als exFAT i als de Windows; mai un camí. */
export function nomArxiu(text, max = 180) {
    let xs = [...String(text || '').normalize('NFC').replace(/"/g, "'").replace(/\s*[/\\:|]+\s*/g, m => (/\s/.test(m) ? ' - ' : '-')).replace(/[<>?*\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').replace(/^[.\s]+/, '')];
    while (Buffer.byteLength(xs.join('')) > max) xs.pop();
    const nom = xs.join('').replace(/[.\s]+$/, '');
    return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(nom) ? nom + '_' : nom;
}

/** Un nom que no hi és: `Tema.mp3`, `Tema (1).mp3`… */
function lliure(p) {
    const ext = path.extname(p), cos = p.slice(0, p.length - ext.length);
    let r = p;
    for (let i = 1; fs.existsSync(r); i++) r = `${cos} (${i})${ext}`;
    return r;
}

/** Les carpetes que han quedat buides, fora; el .DS_Store del Finder no compta. Torna quants arxius hi queden. */
function escombra(dir, deixa, dalt = true) {
    let queden = 0, xs = [];
    try { xs = fs.readdirSync(dir, { withFileTypes: true }); } catch { return 0; }
    for (const x of xs) {
        const p = path.join(dir, x.name);
        if (net(p) === net(deixa)) continue;
        if (x.isDirectory()) queden += escombra(p, deixa, false);
        else if (!x.name.startsWith('.')) queden++;
    }
    if (!queden && !dins(deixa, dir)) try {
        if (fs.readdirSync(dir).every(n => n === '.DS_Store')) { fs.rmSync(path.join(dir, '.DS_Store'), { force: true }); fs.rmdirSync(dir); }
    } catch {}
    return queden;
}

/** Fora la carpeta que s'ha quedat buida, i les de sobre, sense passar de `sostre`. */
function treuBuida(dir, sostre) {
    for (; dins(dir, sostre); dir = path.dirname(dir)) try {
        if (!fs.readdirSync(dir).every(n => n === '.DS_Store')) return;
        fs.rmSync(path.join(dir, '.DS_Store'), { force: true });
        fs.rmdirSync(dir);
    } catch { return; }
}

/**
 * `tria(missatge, boto, des)`: d'on surt la carpeta. `reposa`: quant s'espera a moure una cançó que s'acabava de baixar, que
 * potser encara s'escolta mentre arriba.
 */
export function creaMuda({ store, engine, onFet = () => {}, tria = tauler, reposa = 5000, rename = fs.renameSync }) {
    let ara = null, ocupat = false;
    const vives = new Set();                    // les que s'estaven baixant quan s'ha mudat: hi van quan acaben
    const diu = x => (ara = { ...(ara || {}), ...x });

    // De quina llista és cada cançó, segons les que es comparteixen. Les preferides no en són cap: són de les altres
    // Si dues fitxes són del mateix arxiu, mana la primera i l'altra la segueix
    let seves = new Map(), segueixen = new Set();
    function miraLlistes() {
        const vistos = new Set();
        segueixen = new Set(store.library.filter(x => vistos.has(x.localPath) || !vistos.add(x.localPath)).map(x => x.id));
        seves = new Map();
        for (const l of store.getLlistes().llistes) {
            const nom = nomArxiu(l.name);
            if (nom) for (const t of l.tracks) if (t && t.dlId) seves.set(t.dlId, [...(seves.get(t.dlId) || []), { id: l.id, nom }]);
        }
    }
    /** La carpeta de la seva llista. Si és en més d'una, la que ja tenia: l'arxiu és un de sol. */
    const llistaDe = x => { const ls = store.data.ordenada && seves.get(x.id); return (ls && (ls.find(l => l.id === x.deLlista) || ls[0])) || null; };

    /** On ha d'anar i com s'ha de dir. */
    function desti(x, de, a) {
        if (segueixen.has(x.id)) return x.localPath;
        const l = llistaDe(x), vell = lloc(x, de, a), ext = path.extname(vell), cos = nomArxiu(x.nom) || path.basename(vell, ext);
        const dir = l ? path.join(a, l.nom) : store.data.ordenada && x.deLlista ? a : path.dirname(vell), vol = path.join(dir, cos + ext);
        // Dues que es diuen igual: la que ja duu el número hi està bé
        const seu = path.basename(x.localPath, ext).normalize('NFC');
        if (net(path.dirname(x.localPath)) === net(dir) && seu.startsWith(cos + ' (') && /^ \(\d+\)$/.test(seu.slice(cos.length)) && fs.existsSync(vol)) return x.localPath;
        return vol;
    }
    /** Sense llista: amb les carpetes de dins que tenia, si en tenia. */
    function lloc(x, de, a) {
        if (de && dins(x.localPath, de) && !(dins(a, de) && dins(x.localPath, a))) return path.join(a, path.relative(net(de), net(x.localPath)));
        return dins(x.localPath, a) ? x.localPath : path.join(a, path.basename(x.localPath));
    }

    async function mou(x, de, a) {
        const vell = x.localPath, vol = desti(x, de, a), l = llistaDe(x);
        const deLlista = () => { if (l) x.deLlista = l.id; else if (store.data.ordenada) delete x.deLlista; };
        if (net(vol) === net(vell)) return deLlista();
        if (!fs.existsSync(vell)) return;
        const apunta = nou => {
            deLlista();
            // Dues fitxes poden ser del mateix arxiu
            for (const y of store.library.filter(y => y.localPath === vell)) store.canviaLloc(y.id, nou);
            if (path.basename(nou) !== path.basename(vell)) store.desaLloc();
            for (const dl of engine.downloads ? engine.downloads.values() : []) if (dl.localPath === vell) dl.localPath = nou;
        };
        const buida = () => treuBuida(path.dirname(vell), dins(vell, a) ? a : de || path.dirname(vell));
        fs.mkdirSync(path.dirname(vol), { recursive: true });
        let nou = mateixArxiu(vol, vell) ? vol : lliure(vol);            // «gel.mp3» → «Gel.mp3»: és ell mateix
        try { rename(vell, nou); apunta(nou); return buida(); } catch (e) { if (e.code !== 'EXDEV') throw e; }
        // Un altre disc: primer la còpia sencera, i després fora la vella
        const tros = path.join(path.dirname(vol), '.muda-' + x.id + '.part');
        try {
            await fs.promises.copyFile(vell, tros);
            const f = await fs.promises.open(tros, 'r+');
            try { await f.sync(); } finally { await f.close(); }
            const abans = fs.statSync(vell);
            if (fs.statSync(tros).size !== abans.size) throw new Error('copy');
            try { fs.utimesSync(tros, abans.atime, abans.mtime); } catch {}
            if (!store.getLibraryItem(x.id)) return;       // mentrestant l'han esborrada
            nou = lliure(vol);
            fs.renameSync(tros, nou);
        } finally { fs.rmSync(tros, { force: true }); }
        apunta(nou);
        store.desaLloc();                                  // abans d'esborrar la vella, que consti on és la nova
        fs.rmSync(vell, { force: true });
        buida();
    }

    async function porta(de, a) {
        miraLlistes();
        const ids = store.library.map(x => x.id), total = ids.reduce((s, id) => s + midaDe(store.getLibraryItem(id).localPath), 0) || 1;
        let fets = 0, motiu = '', desat = Date.now();
        diu({ estat: 'va', nom: path.basename(a), dir: a, pct: 0, total: ids.length });
        for (const id of ids) {
            const x = store.getLibraryItem(id);
            if (!x) continue;
            fets += midaDe(x.localPath);
            try { await mou(x, de, a); } catch (e) {
                motiu = e.code === 'ENOSPC' ? 'espai' : !fs.existsSync(a) ? 'disc' : motiu;
                if (motiu) break;
            }
            diu({ pct: Math.min(99, Math.floor(fets / total * 100)) });
            if (Date.now() - desat > 1000) { store.desaLloc(); desat = Date.now(); }
            await new Promise(r => setImmediate(r));       // que mentrestant segueixi sonant
        }
        store.desaLloc();
        const falten = store.library.filter(x => !vives.has(x.id) && net(desti(x, de, a)) !== net(x.localPath)).length;
        let queden = 0;
        if (!falten && !motiu) {
            const mateix = net(de) === net(a);
            if (!mateix && !dins(de, a)) queden = escombra(de, a);
            // La d'abans ja no es comparteix. Si alguna encara s'hi baixa, hi anirà quan acabi
            store.posaCarpeta({ sharedDirs: (store.data.sharedDirs || []).filter(d => mateix || net(d) !== net(de)), mudaDe: undefined });
        }
        try { engine.rescanShares(); } catch {}
        diu({ estat: falten || motiu ? 'mig' : 'fet', pct: 100, falten, motiu, queden, de: path.basename(de) });
        onFet();
    }

    /** Les que es baixaven: les que encara no han escrit res ja van a la nova. */
    function baixades(a) {
        for (const dl of engine.downloads ? engine.downloads.values() : []) {
            if (!['queued', 'connecting', 'downloading'].includes(dl.state) || dins(dl.localPath, a)) continue;
            if (!dl._stream && !fs.existsSync(dl.localPath)) dl.localPath = lliure(path.join(a, path.basename(dl.localPath)));
            else vives.add(dl.id);
        }
    }
    if (engine.on) engine.on('library', () => {
        for (const id of vives) if (store.getLibraryItem(id)) {
            vives.delete(id);
            const t = setTimeout(async () => {
                const x = store.getLibraryItem(id);
                if (!x) return;
                try { await mou(x, '', store.data.downloadDir); store.desaLloc(); engine.rescanShares(); } catch {}
            }, reposa);
            if (t.unref) t.unref();
        }
    });

    let tard = null;
    /** El que ha canviat de nom o de llista, al seu lloc. Fora de la carpeta de la Biblioteca no es toca res. */
    async function posaAlSeuLloc() {
        const a = store.data.downloadDir;
        if (!fs.existsSync(a) || store.data.mudaDe) return;
        miraLlistes();
        let fets = 0;
        for (const { id } of [...store.library]) {
            const x = store.getLibraryItem(id);
            if (!x || !dins(x.localPath, a) || vives.has(id)) continue;
            const vell = x.localPath;
            try { await mou(x, a, a); } catch {}
            if (x.localPath !== vell) { fets++; await new Promise(r => setImmediate(r)); }
        }
        if (!fets) return;
        store.desaLloc();
        try { engine.rescanShares(); } catch {}
        onFet();
    }
    function ordena(quan = reposa) {
        if (tard) return;
        tard = setTimeout(() => {
            tard = null;
            if (ocupat) return ordena();
            ocupat = true;
            posaAlSeuLloc().catch(() => {}).finally(() => { ocupat = false; });
        }, quan);
        if (tard.unref) tard.unref();
    }
    if (engine.on) engine.on('library', () => { if (store.data.ordenada) ordena(); });

    async function comenca(lang, noms) {
        const items = store.getLibrary(), mida = items.reduce((s, x) => s + midaDe(x.localPath), 0), actual = store.data.downloadDir;
        const [text, boto] = DIU[lang] || DIU.en;
        let dir = '';
        try { dir = await tria(text.replace('{n}', items.length).replace('{mida}', enGB(mida)), boto, path.dirname(actual)); } catch { return diu({ estat: 'error' }); }
        if (!dir) return diu({ estat: 'res' });
        const casa = real(store.home || '/'), a = laCarpeta(real(dir), casa);
        try {
            if (!path.isAbsolute(dir) || !fs.statSync(real(dir)).isDirectory()) throw new Error('dir');
            if (a !== real(dir)) fs.mkdirSync(a, { recursive: true });
            fs.accessSync(a, fs.constants.W_OK);
        } catch { return diu({ estat: 'no' }); }
        // Ni l'arrel del disc, ni la carpeta d'usuari sencera, ni la que té amagada el motor
        if (esArrel(a, casa) || net(a) === net(casa) || net(a) === net(real(store.dataDir)) || dins(a, real(store.dataDir))) return diu({ estat: 'no' });
        if (noms) store.posaNoms(noms);
        const jaHoEra = store.data.ordenada;
        store.data.ordenada = true;
        miraLlistes();
        const de = store.data.mudaDe && net(a) === net(actual) ? store.data.mudaDe : actual;
        if (net(a) === net(real(actual)) && store.library.every(x => dins(x.localPath, actual) && net(desti(x, actual, a)) === net(x.localPath))) { store.posaCarpeta({ ordenada: true }); return diu({ estat: 'mateixa' }); }
        const perMoure = items.filter(x => net(desti(x, de, a)) !== net(x.localPath)), disc = fs.statSync(a).dev;
        const cal = perMoure.reduce((s, x) => { try { const st = fs.statSync(x.localPath); return s + (st.dev === disc ? 0 : st.size); } catch { return s; } }, 0);
        const f = fs.statfsSync(a), hiHa = Number(f.bavail) * Number(f.bsize);
        if (cal && hiHa < cal + MARGE) store.data.ordenada = jaHoEra;
        if (cal && hiHa < cal + MARGE) return diu({ estat: 'espai', cal: enGB(cal + MARGE), hiHa: enGB(hiHa) });
        // La nova, primer: si es talla, el motor ja sap on buscar les que hi han arribat
        store.posaCarpeta({ downloadDir: a, sharedDirs: [...new Set([a, ...(store.data.sharedDirs || [])])], mudaDe: de, ordenada: true });
        baixades(a);
        await porta(de, a);
    }

    const unaSola = fes => {
        if (ocupat) return ara;
        ocupat = true;
        Promise.resolve().then(fes).catch(() => diu({ estat: 'error' })).finally(() => { ocupat = false; });
        return ara;
    };
    return {
        estat: () => ara || { estat: 'res' },
        /** Obre el tauler i, si se'n tria una, comença. Torna de seguida: com va, ho diu `estat()`. */
        tria: (lang, noms) => { if (!ocupat) ara = { estat: 'tria' }; return unaSola(() => comenca(lang, noms)); },
        ordena,
        /** En engegar: el que va quedar a mig fer. Si la carpeta nova ara no hi és (un disc desendollat), un altre dia. */
        continua() {
            const { mudaDe: de, downloadDir: a } = store.data;
            if (de && fs.existsSync(a)) unaSola(() => porta(de, a));
        },
    };
}
