/*
 * CARPETA — les cançons d'una carpeta de l'ordinador o del mòbil, per als plats de DJ i la Biblioteca
 *
 * Es llegeixen aquí mateix, sense pujar res enlloc ni passar pel motor de l'app Ràdio.
 * Hi ha tres maneres de triar-la, segons què sàpiga fer el navegador:
 *   - 'carpeta': Chrome i Edge; la recorden d'un dia per l'altre.
 *   - 'sencera': Safari; dona la carpeta, però només fins que es tanca la pàgina.
 *   - 'fitxers': on no es pot triar una carpeta (l'app d'Android), se'n trien les cançons.
 */
(function (root) {
    'use strict';

    const MAXIM = 5000;
    const SO = /\.(mp3|m4a|aac|flac|wav|ogg|oga|opus)$/i, AIFF = /\.aiff?$/i;
    const ordena = (a, b) => a.titol.localeCompare(b.titol, undefined, { numeric: true, sensitivity: 'base' });

    /** La fitxa d'una cançó a partir d'on és: `Casa/Trance/01 - Tema.flac`. */
    function fitxaDe(cami) {
        const trossos = cami.split('/'), nom = trossos.pop(), punt = nom.lastIndexOf('.');
        return { id: 'carpeta:' + cami, titol: nom.slice(0, punt), sub: [...trossos.slice(-1), nom.slice(punt + 1).toUpperCase()].join(' · '), portada: '' };
    }

    /** Què sap fer aquest navegador. L'app per a Mac 1.0 i 1.1 no deixa triar carpetes, només fitxers. */
    function manera(win) {
        if (win.showDirectoryPicker) return 'carpeta';
        const nav = win.navigator || {};
        if (/Android/i.test(nav.userAgent || '') || (win.__TRACKS_BOOTSTRAP__ && !win.__RADIO_MAC__)) return 'fitxers';
        return 'sencera';
    }

    /** El que hi ha dins d'una carpeta i de les que té a dins. Les ocultes, no. */
    async function* recorre(dir, on = '') {
        for await (const x of dir.values()) {
            if (x.name.startsWith('.')) continue;
            if (x.kind === 'directory') yield* recorre(x, on + x.name + '/');
            else yield { cami: on + x.name, fitxer: () => x.getFile() };
        }
    }

    /** On es recorda la carpeta: localStorage no sap desar el permís d'una carpeta, IndexedDB sí. */
    function calaix(idb) {
        const obre = () => new Promise((ok, no) => {
            const r = idb.open('radioCarpeta', 1);
            r.onupgradeneeded = () => r.result.createObjectStore('c');
            r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
        });
        const fes = (mode, que) => obre().then(db => new Promise((ok, no) => {
            const r = que(db.transaction('c', mode).objectStore('c'));
            r.onsuccess = () => { db.close(); ok(r.result); }; r.onerror = () => { db.close(); no(r.error); };
        }));
        return { llegeix: () => fes('readonly', s => s.get('dir')), desa: dir => fes('readwrite', s => s.put(dir, 'dir')) };
    }

    function crea({ win = root, memoria = calaix(win.indexedDB) } = {}) {
        let dir = null, nom = '', items = [], fonts = new Map(), tancada = false;
        const aiff = (() => { try { return Boolean(win.document.createElement('audio').canPlayType('audio/aiff')); } catch { return false; } })();
        const esCanco = n => SO.test(n) || (aiff && AIFF.test(n));

        /** Hi posa el que s'ha trobat. Sense cap cançó, es queda la que hi havia. */
        async function omple(nouNom, troballes) {
            const llista = [], on = new Map();
            for await (const { cami, fitxer } of troballes) {
                if (!esCanco(cami) || cami.split('/').pop().startsWith('.')) continue;
                const f = fitxaDe(cami);
                llista.push(f); on.set(f.id, fitxer);
                if (llista.length >= MAXIM) break;
            }
            if (!llista.length) return 'buida';
            nom = nouNom; items = llista.sort(ordena); fonts = on; tancada = false;
            return 'be';
        }

        const deFitxers = fs => [...fs].map(f => ({ cami: (f.webkitRelativePath || f.name).split('/').slice(f.webkitRelativePath ? 1 : 0).join('/'), fitxer: async () => f }));

        /** Amb un camp de fitxers de tota la vida. */
        const ambCamp = sencera => new Promise(ok => {
            const c = win.document.createElement('input');
            c.type = 'file'; c.multiple = true;
            if (sencera) c.webkitdirectory = true; else c.accept = 'audio/*';
            c.addEventListener('change', () => ok(c.files)); c.addEventListener('cancel', () => ok(null));
            c.click();
        });

        return {
            /** Deixa triar la carpeta. 'be', 'buida' (no hi ha cap cançó) o 'res' (s'ha deixat córrer). */
            async tria() {
                const com = manera(win);
                if (com !== 'carpeta') {
                    const fs = await ambCamp(com === 'sencera');
                    if (!fs || !fs.length) return 'res';
                    const arrel = (fs[0].webkitRelativePath || '').split('/')[0];
                    const r = await omple(arrel, deFitxers(fs));
                    if (r === 'be') dir = null;
                    return r;
                }
                let nova;
                try { nova = await win.showDirectoryPicker({ id: 'dj', mode: 'read', startIn: 'music' }); } catch (e) { if (e.name === 'AbortError') return 'res'; throw e; }
                const r = await omple(nova.name, recorre(nova));
                if (r === 'be') { dir = nova; await memoria.desa(nova).catch(() => {}); }
                return r;
            },
            /** La de l'altre dia. Si el navegador torna a demanar permís, surt tancada fins que es toca. */
            async recorda() {
                if (manera(win) !== 'carpeta') return false;
                const vella = await memoria.llegeix().catch(() => null);
                if (!vella || items.length) return false;
                dir = vella; nom = vella.name;
                if (await dir.queryPermission({ mode: 'read' }) === 'granted' && await omple(nom, recorre(dir)).catch(() => '') === 'be') return true;
                return (tancada = true);
            },
            /** Torna a obrir la que sortia tancada: ha de venir d'un toc. */
            async obre() {
                if (!dir || await dir.requestPermission({ mode: 'read' }) !== 'granted') return 'res';
                return omple(nom, recorre(dir));
            },
            /** Com un grup més de la Biblioteca; null si no se n'ha triat cap. */
            grup: () => (items.length || tancada ? { id: 'carpeta', nom, items, tancada } : null),
            te: id => fonts.has(id),
            fitxer: async id => fonts.get(id)(),
            llegeix: async id => (await fonts.get(id)()).arrayBuffer(),
        };
    }

    const api = { crea, manera, fitxaDe };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.Carpeta = api;
})(typeof window !== 'undefined' ? window : globalThis);
