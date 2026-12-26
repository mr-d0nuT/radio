/**
 * Local music folder indexer & Soulseek virtual path mapper.
 * Enables sharing files/uploading to the Soulseek network safely
 * (strict path confinement to configured shared directories).
 */
import fs from 'node:fs';
import path from 'node:path';
import { AUDIO_EXTS, foldSearchText } from './ranking.mjs';
import { fileExt } from './protocol.mjs';

export class ShareIndex {
    constructor(sharedDirs = []) {
        this.sharedDirs = [];
        this.filesByVirtual = new Map(); // virtualPath -> { realPath, size, ext, dirVirtual, name }
        this.dirs = []; // [{ name: virtualDir, files: [...] }]
        this.totalFiles = 0;
        this.totalFolders = 0;
        this.setDirs(sharedDirs);
    }

    setDirs(dirs) {
        this.sharedDirs = (Array.isArray(dirs) ? dirs : [])
            .map(d => String(d || '').trim())
            .filter(Boolean)
            .map(d => path.resolve(d));
    }

    scan() {
        const byVirtual = new Map();
        const dirMap = new Map();

        const walk = (rootLabel, rootPath, currentPath) => {
            let entries;
            try {
                entries = fs.readdirSync(currentPath, { withFileTypes: true });
            } catch {
                return;
            }
            for (const entry of entries) {
                if (entry.name.startsWith('.')) continue;
                const full = path.join(currentPath, entry.name);
                if (entry.isDirectory()) {
                    walk(rootLabel, rootPath, full);
                } else if (entry.isFile()) {
                    const ext = fileExt(entry.name);
                    if (!AUDIO_EXTS.has(ext)) continue;
                    let stat;
                    try {
                        stat = fs.statSync(full);
                    } catch {
                        continue;
                    }
                    const rel = path.relative(rootPath, full);
                    const relDir = path.dirname(rel);
                    const virtualDir = relDir === '.'
                        ? rootLabel
                        : `${rootLabel}\\${relDir.split(path.sep).join('\\')}`;
                    const virtualPath = `${virtualDir}\\${entry.name}`;
                    const info = {
                        virtualPath,
                        dirVirtual: virtualDir,
                        name: entry.name,
                        realPath: full,
                        size: stat.size,
                        ext,
                    };
                    byVirtual.set(virtualPath, info);
                    if (!dirMap.has(virtualDir)) dirMap.set(virtualDir, []);
                    dirMap.get(virtualDir).push({
                        code: 1,
                        filename: entry.name,
                        size: stat.size,
                        ext,
                    });
                }
            }
        };

        for (const dir of this.sharedDirs) {
            if (!fs.existsSync(dir)) continue;
            const rootLabel = path.basename(dir) || 'Music';
            walk(rootLabel, dir, dir);
        }

        this.filesByVirtual = byVirtual;
        this.dirs = [...dirMap.entries()].map(([name, files]) => ({ name, files }));
        this.totalFolders = this.dirs.length;
        this.totalFiles = byVirtual.size;
        return { folders: this.totalFolders, files: this.totalFiles };
    }

    /** Matches a Soulseek query against indexed virtual paths (accent- & apostrophe-insensitive). */
    search(query, maxResults = 50) {
        const raw = String(query || '').trim();
        if (!raw) return [];
        const tokens = raw.split(/\s+/).filter(Boolean);
        const include = [];
        const exclude = [];
        for (const t of tokens) {
            if (t.startsWith('-') && t.length > 1) {
                const ex = foldSearchText(t.slice(1));
                if (ex) exclude.push(...ex.split(/\s+/).filter(Boolean));
            } else {
                const inc = foldSearchText(t);
                if (inc) include.push(...inc.split(/\s+/).filter(Boolean));
            }
        }
        if (include.length === 0) return [];

        const matches = [];
        for (const f of this.filesByVirtual.values()) {
            const hay = `${foldSearchText(f.virtualPath)} ${f.virtualPath.toLowerCase()}`;
            if (include.every(tok => hay.includes(tok)) && exclude.every(tok => !hay.includes(tok))) {
                matches.push({
                    code: 1,
                    filename: f.virtualPath,
                    size: f.size,
                    ext: f.ext,
                });
                if (matches.length >= maxResults) break;
            }
        }
        return matches;
    }

    /** Safely resolves a shared virtual path to its real filesystem path (or null). */
    resolveVirtual(virtualPath) {
        const normalized = String(virtualPath || '').replace(/\//g, '\\');
        const hit = this.filesByVirtual.get(normalized);
        if (!hit) return null;
        // Double-check containment inside one of the configured roots
        const resolved = path.resolve(hit.realPath);
        const inside = this.sharedDirs.some(root => resolved === root || resolved.startsWith(root + path.sep));
        return inside ? hit : null;
    }

    /** Returns Soulseek SharesReply directory list format. */
    getSharesReplyDirs() {
        return this.dirs;
    }
}
