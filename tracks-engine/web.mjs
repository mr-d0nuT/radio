/**
 * La web que serveix l'app per a Mac: la darrera publicada, desada al disc, o
 * la que porta l'app a dins si no s'ha pogut baixar mai.
 */
import fs from 'node:fs';
import path from 'node:path';

export const WEB_PUBLICADA = 'https://mr-d0nut.github.io/radio/';

/** Els fitxers de la web, segons la CLOSCA del sw.js. Només noms, sense carpetes. */
export function fitxersDe(sw) {
    const closca = /const CLOSCA = \[([\s\S]*?)\]/.exec(sw);
    const noms = closca ? [...closca[1].matchAll(/'\.\/([\w-][\w.-]*)'/g)].map(m => m[1]) : [];
    return [...new Set(noms)];
}

/** Baixa la web sencera a `desti`. Tot o res: si falla res, es queda com estava. */
export async function actualitzaWeb({ desti, base = WEB_PUBLICADA, fetch: demana = fetch }) {
    const nova = desti + '.nova', vella = desti + '.vella';
    const treu = d => fs.rmSync(d, { recursive: true, force: true });
    try {
        const baixa = async nom => {
            const r = await demana(new URL(nom + '?t=' + Date.now(), base).href, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
            if (!r.ok) throw new Error(nom + ': HTTP ' + r.status);
            return Buffer.from(await r.arrayBuffer());
        };
        const noms = fitxersDe((await baixa('sw.js')).toString('utf8'));
        if (!noms.includes('index.html')) throw new Error('sw.js sense index.html');
        const cossos = await Promise.all([...new Set([...noms, 'sw.js'])].map(async n => [n, await baixa(n)]));
        if (!/<\/html>\s*$/.test(cossos.find(([n]) => n === 'index.html')[1].toString('utf8'))) throw new Error('index.html tallat');
        treu(nova);
        fs.mkdirSync(nova, { recursive: true });
        for (const [n, cos] of cossos) fs.writeFileSync(path.join(nova, n), cos);
        treu(vella);
        if (fs.existsSync(desti)) fs.renameSync(desti, vella);
        fs.renameSync(nova, desti);
        treu(vella);
        return true;
    } catch {
        try { treu(nova); } catch {}
        return false;
    }
}

export const triaWeb = ({ desti, dins }) => (fs.existsSync(path.join(desti, 'index.html')) ? desti : dins);
