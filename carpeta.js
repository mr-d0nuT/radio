/*
 * CARPETES — les carpetes de cançons de l'ordinador o del mòbil que s'afegeixen a la Biblioteca
 *
 * Els fitxers es queden on són: no es copien ni es pugen enlloc, i treure una carpeta (o una
 * cançó) de la Biblioteca no els toca. Esborrar-los és una altra cosa, i només es fa si es demana.
 * De cada carpeta se'n desa què s'hi ha tret (`fora`), i no què hi surt: el que s'hi afegeixi
 * demà també hi serà.
 *
 * Hi ha un pont per a cada lloc:
 *   - 'chrome': Chrome i Edge recorden la carpeta; de tant en tant tornen a demanar permís.
 *   - 'mac': l'app per a Mac 1.2; el motor la llegeix del disc, i el que s'esborra va a la Paperera.
 *   - 'android': l'app 1.8; Android en guarda el permís.
 *   - 'sencera' i 'fitxers': Safari i la resta; només hi és fins que es tanca la pàgina, i després
 *     surt tancada fins que es torna a triar.
 */
(function (root) {
    'use strict';

    const Noms = root.Noms || (typeof require !== 'undefined' ? require('./noms.js') : null);
    const MAXIM = 5000;
    const SO = /\.(mp3|m4a|aac|flac|wav|ogg|oga|opus)$/i, AIFF = /\.aiff?$/i;
    const ordena = (a, b) => a.titol.localeCompare(b.titol, undefined, { numeric: true, sensitivity: 'base' });
    const deCarpeta = id => /^carpeta\d*:/.test(String(id));
    const camiDe = id => String(id).slice(String(id).indexOf(':') + 1);

    /** La fitxa d'una cançó a partir d'on és: `Casa/Trance/01 - Tema.flac`. `k`: el número de la carpeta. */
    function fitxaDe(cami, k = '') {
        const trossos = cami.split('/'), nom = trossos.pop(), punt = nom.lastIndexOf('.');
        return { id: 'carpeta' + k + ':' + cami, titol: nom.slice(0, punt), sub: [...trossos.slice(-1), nom.slice(punt + 1).toUpperCase()].join(' · '), portada: '' };
    }

    /** Diu si `cami` és fora: ell, o una de les carpetes que el tenen a dins (`Vells/`). */
    function esFora(fora, cami) {
        if (fora.has(cami)) return true;
        for (let i = cami.indexOf('/'); i > 0; i = cami.indexOf('/', i + 1)) if (fora.has(cami.slice(0, i + 1))) return true;
        return false;
    }

    /** Una carpeta de dins que és fora tota sencera s'apunta un sol cop: el que hi arribi demà tampoc no hi sortirà. */
    function resumFora(camins, fora) {
        const dins = new Map();
        for (const c of camins) for (let i = c.indexOf('/'); i > 0; i = c.indexOf('/', i + 1)) {
            const d = c.slice(0, i + 1);
            dins.set(d, (dins.has(d) ? dins.get(d) : true) && esFora(fora, c));
        }
        const r = new Set([...dins].filter(([, tot]) => tot).map(([d]) => d));
        for (const d of [...r]) if (esFora(new Set([...r].filter(x => x !== d)), d.slice(0, -1))) r.delete(d);
        for (const c of camins) if (esFora(fora, c) && !esFora(r, c)) r.add(c);
        return r;
    }

    /** Què sap fer aquest navegador. L'app per a Mac 1.0 i 1.1 no deixa triar carpetes, només fitxers. */
    function manera(win) {
        const nav = win.navigator || {};
        if (win.Capacitor && win.Capacitor.isPluginAvailable && win.Capacitor.isPluginAvailable('Carpeta')) return 'android';
        if (/Android.*\bwv\b/.test(nav.userAgent || '')) return 'fitxers';       // l'app d'abans de la 1.8
        if (win.showDirectoryPicker) return 'chrome';
        const mac = win.__RADIO_MAC__ && win.webkit && win.webkit.messageHandlers;
        if (mac && mac.carpeta && win.__TRACKS_BOOTSTRAP__) return 'mac';
        if (/Android/i.test(nav.userAgent || '') || (win.__TRACKS_BOOTSTRAP__ && !win.__RADIO_MAC__)) return 'fitxers';
        return 'sencera';
    }

    // ------------------------------------------------------------- els ponts
    // tria() → { nom, ref, cancons } o null · llegeix(ref, ambGest) → cancons, o null si no hi deixa entrar
    // cancons: iterable de { cami, ...el que calgui per tornar-la a trobar }
    // adreca(c) o fitxer(c) · esborra(ref, xs) → les esborrades · mateixa(a, b) · oblida(ref)

    /** El que hi ha dins d'una carpeta i de les que té a dins. Les ocultes, no. */
    async function* recorre(dir, on = '') {
        for await (const x of dir.values()) {
            if (x.name.startsWith('.')) continue;
            if (x.kind === 'directory') yield* recorre(x, on + x.name + '/');
            else yield { cami: on + x.name, h: x, dir };
        }
    }
    const pontChrome = win => ({
        recorda: true,
        async tria() {
            let dir;
            try { dir = await win.showDirectoryPicker({ id: 'dj', mode: 'read', startIn: 'music' }); } catch (e) { if (e.name === 'AbortError') return null; throw e; }
            return { nom: dir.name, ref: dir, cancons: recorre(dir) };
        },
        async llegeix(dir, ambGest) {
            const permis = await (ambGest ? dir.requestPermission({ mode: 'read' }) : dir.queryPermission({ mode: 'read' }));
            return permis === 'granted' ? recorre(dir) : null;
        },
        fitxer: c => c.h.getFile(),
        async esborra(dir, xs) {
            if (await dir.requestPermission({ mode: 'readwrite' }) !== 'granted') return [];
            const fets = [];
            for (const x of xs) try { await x.dir.removeEntry(x.h.name); fets.push(x); } catch {}
            return fets;
        },
        mateixa: (a, b) => a.isSameEntry(b),
        oblida: async () => {},
    });

    const pontAndroid = win => {
        const P = win.Capacitor.Plugins.Carpeta;
        const adreca = (uri, c) => new URL('__carpeta__/?t=' + encodeURIComponent(uri) + '&d=' + encodeURIComponent(c.doc), win.location.href).href;
        const llista = async uri => (await P.llista({ uri })).cancons.map(c => ({ ...c, url: adreca(uri, c) }));
        return {
            recorda: true,
            async tria() { const r = await P.tria(); return r && r.uri ? { nom: r.nom, ref: r.uri, cancons: await llista(r.uri) } : null; },
            llegeix: uri => llista(uri).catch(() => null),
            adreca: c => c.url,
            async esborra(uri, xs) { const fets = new Set((await P.esborra({ uri, docs: xs.map(x => x.doc) })).fets); return xs.filter(x => fets.has(x.doc)); },
            mateixa: (a, b) => a === b,
            oblida: uri => P.oblida({ uri }),
        };
    };

    const pontMac = win => {
        const demana = x => win.webkit.messageHandlers.carpeta.postMessage(x), boot = win.__TRACKS_BOOTSTRAP__;
        const adreca = (dir, cami) => win.location.origin + '/api/carpeta' + (cami === undefined ? '' : '/fitxer') + '?dir=' + encodeURIComponent(dir)
            + (cami === undefined ? '' : '&cami=' + encodeURIComponent(cami)) + '&token=' + encodeURIComponent(boot.token || '');
        const llista = async dir => {
            const r = await win.fetch(adreca(dir));
            if (!r.ok) throw new Error('carpeta ' + r.status);
            return (await r.json()).cancons.map(cami => ({ cami, url: adreca(dir, cami) }));
        };
        return {
            recorda: true, paperera: true,
            async tria() { const dir = await demana({ fes: 'tria' }); return dir ? { nom: dir.split('/').filter(Boolean).pop() || dir, ref: dir, cancons: await llista(dir) } : null; },
            llegeix: dir => llista(dir).catch(() => null),
            adreca: c => c.url,
            async esborra(dir, xs) { const fets = new Set(await demana({ fes: 'esborra', dir, camins: xs.map(x => x.cami) })); return xs.filter(x => fets.has(x.cami)); },
            mateixa: (a, b) => a === b,
            oblida: dir => demana({ fes: 'oblida', dir }),
        };
    };

    /** Amb un camp de fitxers de tota la vida: es llegeixen, però ni es recorden ni es poden esborrar. */
    const pontCamp = (win, sencera) => ({
        recorda: false,
        async tria() {
            const fs = await new Promise(ok => {
                const c = win.document.createElement('input');
                c.type = 'file'; c.multiple = true;
                if (sencera) c.webkitdirectory = true; else c.accept = 'audio/*';
                c.addEventListener('change', () => ok(c.files)); c.addEventListener('cancel', () => ok(null));
                c.click();
            });
            if (!fs || !fs.length) return null;
            const tall = f => (f.webkitRelativePath || f.name).split('/').slice(f.webkitRelativePath ? 1 : 0).join('/');
            return { nom: (fs[0].webkitRelativePath || '').split('/')[0], ref: null, cancons: [...fs].map(f => ({ cami: tall(f), f })) };
        },
        llegeix: async () => null,
        fitxer: async c => c.f,
        mateixa: () => false,
        oblida: async () => {},
    });
    const PONTS = { chrome: pontChrome, android: pontAndroid, mac: pontMac, sencera: win => pontCamp(win, true), fitxers: win => pontCamp(win, false) };

    /** On es recorden: localStorage no sap desar el permís d'una carpeta, IndexedDB sí. */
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
        return { llegeix: clau => fes('readonly', s => s.get(clau)), desa: (clau, v) => fes('readwrite', s => (v === undefined ? s.delete(clau) : s.put(v, clau))) };
    }

    function crea({ win = root, memoria = calaix(win.indexedDB), onCanvi = () => {} } = {}) {
        const pont = PONTS[manera(win)](win), escolten = new Set([onCanvi]);
        let carpetes = [];                          // { k, nom, ref, fora, quantes, cancons: Map id → {...fitxa, cami, h|f|url}, tancada, nova }
        const canvi = () => escolten.forEach(f => f());
        const aiff = (() => { try { return Boolean(win.document.createElement('audio').canPlayType('audio/aiff')); } catch { return false; } })();
        const esCanco = n => SO.test(n) || (aiff && AIFF.test(n));
        const troba = id => { for (const c of carpetes) if (!c.nova && c.cancons.has(id)) return c.cancons.get(id); return null; };
        const deK = k => carpetes.find(c => c.k === k);
        const visibles = c => c.ordre.filter(x => !esFora(c.fora, x.cami));

        const desa = () => memoria.desa('dirs', carpetes.filter(c => !c.nova).map(c => ({ k: c.k, nom: c.nom, ref: c.ref, fora: [...c.fora], quantes: c.tancada ? c.quantes : visibles(c).length }))).catch(() => {});

        /** Llegeix les cançons que hi ha. Si no n'hi ha cap, null. */
        async function omple(k, troballes) {
            const m = new Map();
            for await (const x of troballes) {
                if (!esCanco(x.cami) || x.cami.split('/').pop().startsWith('.')) continue;
                const f = { ...fitxaDe(x.cami, k), ...x };
                m.set(f.id, f);
                if (m.size >= MAXIM) break;
            }
            return m.size ? { cancons: m, ordre: [...m.values()].sort(ordena), tancada: false } : null;
        }

        let recordant = null;
        async function recorda() {
            const [desades, vella] = await Promise.all([memoria.llegeix('dirs').catch(() => null), memoria.llegeix('dir').catch(() => null)]);
            // La d'abans, quan només n'hi podia haver una
            const totes = desades || (vella ? [{ k: '', nom: vella.name, ref: vella, fora: [] }] : []);
            if (!totes.length) return false;
            carpetes = [...totes.map(d => ({ quantes: 0, ...d, fora: new Set(d.fora), cancons: new Map(), ordre: [], tancada: true })), ...carpetes.filter(c => c.nova)];
            canvi();
            await Promise.all(carpetes.filter(c => !c.nova && c.ref).map(async c => {
                const xs = await pont.llegeix(c.ref, false).catch(() => null), r = xs && await omple(c.k, xs).catch(() => null);
                if (r) Object.assign(c, r);
            }));
            if (!desades) { await desa(); await memoria.desa('dir', undefined).catch(() => {}); }
            canvi();
            return true;
        }

        const api = {
            /** Avisa quan canvien: la Biblioteca i el DJ ensenyen les mateixes. */
            escolta: f => { escolten.add(f); },
            /** Les dels altres dies. Es pot demanar tants cops com calgui. */
            recorda: () => (recordant = recordant || recorda()),
            /**
             * Deixa triar una carpeta: { estat: 'be', k, nova }, 'buida' (no hi ha cap cançó) o 'res' (s'ha
             * deixat córrer), 'error' (no s'ha pogut llegir) o 'vella' (el motor és d'abans). Una de nova no és a la Biblioteca fins que no s'hi posa amb `posa`.
             */
            async tria() {
                let t;
                // Un 404 del motor vol dir que no en sap: és el d'una Ràdio d'abans, que encara és oberta
                try { t = await pont.tria(); } catch (e) { return { estat: e && e.message === 'carpeta 404' ? 'vella' : 'error' }; }
                if (!t) return { estat: 'res' };
                await api.recorda().catch(() => {});
                let jaHiEs = null;
                for (const c of carpetes) if (!jaHiEs && ((t.ref && c.ref && await pont.mateixa(t.ref, c.ref)) || (!t.ref && c.tancada && t.nom === c.nom))) jaHiEs = c;
                const k = jaHiEs ? jaHiEs.k : !carpetes.some(c => c.k === '') ? '' : String(Math.max(1, ...carpetes.map(c => Number(c.k) || 1)) + 1);
                const r = await omple(k, t.cancons);
                if (!r) return { estat: 'buida' };
                if (jaHiEs) Object.assign(jaHiEs, r);
                else { carpetes = carpetes.filter(c => !c.nova); carpetes.push({ k, nom: t.nom, ref: t.ref, fora: new Set(), quantes: 0, nova: true, ...r }); }
                canvi();
                return { estat: 'be', k, nova: !jaHiEs || Boolean(jaHiEs.nova) };
            },
            /** Obre una de les que surten tancades: ha de venir d'un toc. Torna el mateix que `tria`. */
            async obre(k) {
                const c = deK(k);
                if (!c) return { estat: 'res' };
                if (!c.ref || !pont.recorda) return api.tria();
                const xs = await pont.llegeix(c.ref, true).catch(() => null);
                if (!xs) return { estat: 'res' };
                const r = await omple(k, xs);
                if (!r) return { estat: 'buida' };
                Object.assign(c, r);
                canvi();
                return { estat: 'be', k, nova: false };
            },
            /** Totes les cançons d'una carpeta, també les que s'han tret: per triar què en surt. */
            sencera: k => { const c = deK(k); return c && { nom: c.nom, items: c.ordre, fora: new Set(c.ordre.filter(x => esFora(c.fora, x.cami)).map(x => x.id)) }; },
            /** La posa a la Biblioteca (o en canvia el que se'n veu). `fora`: els ids que no hi han de sortir. */
            async posa(k, fora = new Set()) {
                const c = deK(k);
                if (!c) return;
                c.fora = resumFora(c.ordre.map(x => x.cami), new Set([...fora].map(camiDe)));
                c.nova = false;
                canvi();
                await desa();
            },
            /** En treu la carpeta. Els fitxers es queden on són. */
            async treu(k) {
                const c = deK(k);
                carpetes = carpetes.filter(x => x !== c);
                canvi();
                if (!c || c.nova) return;
                await desa();
                if (c.ref) await Promise.resolve(pont.oblida(c.ref)).catch(() => {});
            },
            /** En treu una cançó. El fitxer es queda on és. */
            async treuCanco(id) {
                const c = carpetes.find(x => x.cancons.has(id));
                if (!c) return;
                c.fora.add(camiDe(id));
                canvi();
                await desa();
            },
            /** Aquí es poden esborrar fitxers? 'paperera' si es poden recuperar. */
            pot: () => (pont.esborra ? (pont.paperera ? 'paperera' : 'si') : ''),
            /** Esborra els FITXERS. Torna els ids que s'han esborrat de debò. */
            async esborra(k, ids) {
                const c = deK(k), xs = c && pont.esborra ? ids.map(id => c.cancons.get(id)).filter(Boolean) : [];
                if (!xs.length) return [];
                const fets = await pont.esborra(c.ref, xs);
                for (const x of fets) { c.cancons.delete(x.id); c.fora.delete(x.cami); }
                c.ordre = c.ordre.filter(x => c.cancons.has(x.id));
                canvi();
                await desa();
                return fets.map(x => x.id);
            },
            /** Les que hi ha a la Biblioteca, cadascuna com un grup més. */
            grups: () => carpetes.filter(c => !c.nova).map(c => ({ k: c.k, arrel: 'dir' + c.k + ':', nom: c.nom, items: visibles(c), quantes: c.tancada ? c.quantes : 0, tancada: Boolean(c.tancada) })),
            te: id => Boolean(troba(id)),
            fitxa: troba,
            /** Per on sona: una adreça, i si s'ha de deixar anar quan ja no calgui. */
            async adreca(id) {
                const x = troba(id);
                return pont.adreca ? { url: pont.adreca(x), blob: false } : { url: URL.createObjectURL(await pont.fitxer(x)), blob: true };
            },
            /** Els primers `n` bytes: hi ha escrit de qui és i com es diu. */
            async cap(id, n) {
                const x = troba(id);
                if (!pont.adreca) return (await pont.fitxer(x)).slice(0, n).arrayBuffer();
                const r = await win.fetch(pont.adreca(x));
                if (!r.ok) throw new Error('carpeta ' + r.status);
                return Noms.primers(r.body, n);
            },
            async llegeix(id) {
                const x = troba(id);
                if (!pont.adreca) return (await pont.fitxer(x)).arrayBuffer();
                const r = await win.fetch(pont.adreca(x));
                if (!r.ok) throw new Error('carpeta ' + r.status);
                return r.arrayBuffer();
            },
        };
        return api;
    }

    const api = { crea, manera, fitxaDe, esFora, resumFora, deCarpeta };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.Carpeta = api;
})(typeof window !== 'undefined' ? window : globalThis);
