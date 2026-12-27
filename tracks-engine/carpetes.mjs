/**
 * Les carpetes de cançons que es posen a la Biblioteca des de l'app per a Mac (carpeta.js).
 *
 * Només se'n llegeixen les que s'han triat al tauler de l'app, que les apunta a carpetes.json, i
 * només les cançons. Des d'aquí no es pot esborrar res: això ho fa l'app, i va a la Paperera.
 */
import fs from 'node:fs';
import path from 'node:path';

const MAXIM = 5000;
const MIME = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.aif': 'audio/aiff', '.aiff': 'audio/aiff' };
const mimeDe = nom => MIME[path.extname(nom).toLowerCase()];

/** Diu si la carpeta és una de les que s'han triat. */
export function esTriada(dataDir, dir) {
    try {
        const triades = JSON.parse(fs.readFileSync(path.join(dataDir, 'carpetes.json'), 'utf8'));
        return Array.isArray(triades) && path.isAbsolute(dir) && triades.includes(dir);
    } catch { return false; }
}

/** Les cançons que hi ha, també a les de dins: camins com ara `Trance/Gel.mp3`. */
export async function cancons(dir) {
    const r = [], perMirar = [''];
    while (perMirar.length && r.length < MAXIM) {
        const on = perMirar.shift();
        let dins;
        try { dins = await fs.promises.readdir(path.join(dir, on), { withFileTypes: true }); } catch (e) { if (!on) throw e; continue; }
        for (const x of dins) {
            if (x.name.startsWith('.')) continue;
            if (x.isDirectory()) perMirar.push(on + x.name + '/');
            else if (x.isFile() && mimeDe(x.name) && r.length < MAXIM) r.push(on + x.name);
        }
    }
    return r;
}

/** El fitxer d'una cançó, o null si no és una cançó de dins d'aquella carpeta. */
export function fitxer(dir, cami) {
    const mime = mimeDe(cami);
    if (!mime) return null;
    try {
        const arrel = fs.realpathSync(dir), f = fs.realpathSync(path.join(dir, cami));
        return f.startsWith(arrel + path.sep) && fs.statSync(f).isFile() ? { path: f, mime } : null;
    } catch { return null; }
}
