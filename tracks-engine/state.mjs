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

export function defaultDownloadDir() {
    return process.env.TRACKS_DOWNLOAD_DIR || path.join(os.homedir(), 'Music', 'DonutTracks');
}

export class StateStore {
    constructor(dataDir = defaultDataDir()) {
        this.dataDir = path.resolve(dataDir);
        this.configPath = path.join(this.dataDir, 'config.json');
        this.libraryPath = path.join(this.dataDir, 'library.json');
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
        const downloadDir = parsed.downloadDir || defaultDownloadDir();
        this._ensureDir(downloadDir);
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
        };
        if (!parsed.apiToken) this._writeJson(this.configPath, cfg);
        return cfg;
    }

    _loadLibrary() {
        try {
            if (fs.existsSync(this.libraryPath)) {
                const parsed = JSON.parse(fs.readFileSync(this.libraryPath, 'utf8'));
                if (Array.isArray(parsed)) {
                    const valid = parsed.filter(x => {
                        if (!x || !x.localPath) return false;
                        try {
                            const st = fs.statSync(x.localPath);
                            return st.isFile() && st.size > 0;
                        } catch { return false; }
                    });
                    if (valid.length !== parsed.length) {
                        try { this._writeJson(this.libraryPath, valid); } catch {}
                    }
                    return valid;
                }
            }
        } catch {}
        return [];
    }

    _writeJson(filePath, value) {
        this._ensureDir(path.dirname(filePath));
        const tmp = `${filePath}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(value, null, 2), { mode: 0o600 });
        fs.renameSync(tmp, filePath);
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
        this._ensureDir(this.data.downloadDir);
        this._writeJson(this.configPath, this.data);
        return this.publicConfig();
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
        this._writeJson(this.libraryPath, this.library);
        return item;
    }

    removeLibraryItem(id) {
        const idx = this.library.findIndex(x => x.id === id);
        if (idx === -1) return null;
        const [removed] = this.library.splice(idx, 1);
        this._writeJson(this.libraryPath, this.library);
        return removed;
    }

    getLibraryItem(id) {
        return this.library.find(x => x.id === id) || null;
    }

    getLibrary() {
        const before = this.library.length;
        this.library = this.library.filter(x => {
            if (!x || !x.localPath) return false;
            try {
                const st = fs.statSync(x.localPath);
                return st.isFile() && st.size > 0;
            } catch { return false; }
        });
        if (this.library.length !== before) {
            try { this._writeJson(this.libraryPath, this.library); } catch {}
        }
        return this.library;
    }
}
