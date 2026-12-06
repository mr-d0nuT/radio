/*
 * BAIXADES — episodis de podcast desats per escoltar-los sense connexió
 *
 * Com salut.js: el que necessita de la pàgina li arriba de fora, i es prova
 * amb Node. Hi ha dos baixadors amb la mateixa cara:
 *  - el web: fetch + Cache Storage, i el so surt d'un blob:. Només pot baixar
 *    el que deixa llegir l'àudio (CORS); iVoox, per exemple, no.
 *  - el natiu: l'app d'Android baixa el fitxer ella mateixa (sense CORS) i el
 *    serveix a la pàgina a <base><id>.
 */
(function (root) {
    'use strict';

    // ---------- Peces pures ----------

    function fnv(s) {
        let h = 0x811c9dc5;
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 0x01000193) >>> 0;
        }
        return h >>> 0;
    }
    const hex8 = n => n.toString(16).padStart(8, '0');

    /** L'id d'un episodi a partir de la seva URL: 16 hex, que també és un nom de fitxer. */
    function idDe(url) {
        const s = String(url || '');
        return hex8(fnv(s)) + hex8(fnv(s.split('').reverse().join('')));
    }

    /** 5,2 MB · 320 MB · 1,2 GB */
    function mida(bytes, lang) {
        const nf = (n, d) => new Intl.NumberFormat(lang, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
        const b = Math.max(0, Number(bytes) || 0);
        if (b >= 1e9) return nf(b / 1e9, 1) + ' GB';
        const mb = b / 1e6;
        return nf(mb, mb < 10 ? 1 : 0) + ' MB';
    }

    /** La llista desada, sense el que ja no és al dispositiu. */
    function concilia(llista, presents) {
        return (Array.isArray(llista) ? llista : []).filter(x => x && presents.has(x.id));
    }

    function error(codi) {
        const e = new Error(codi);
        e.codi = codi;
        return e;
    }

    // ---------- Baixador web ----------

    function creaBaixadorWeb({ fetch: f, caches: C, URL: U, base, nom = 'radio-baixades', estimacio = null }) {
        const enCurs = new Map();       // id → AbortController
        const arts = new Map();         // id → blob: de la caràtula
        let blobAudio = null;
        const obre = () => C.open(nom);

        const codiDe = (e, ac, perDefecte) => {
            if ((ac && ac.signal.aborted) || (e && e.name === 'AbortError')) return 'cancel';
            if (e && e.name === 'QuotaExceededError') return 'espai';
            return perDefecte;
        };

        async function treu(cache, id) {
            await cache.delete(base + id).catch(() => {});
            await cache.delete(base + id + '.img').catch(() => {});
        }

        async function baixa({ id, url, art }, onProgres = () => {}) {
            const ac = new AbortController();
            enCurs.set(id, ac);
            const cache = await obre();
            try {
                let r;
                // Un TypeError aquí és que el servidor no deixa llegir l'àudio.
                try { r = await f(url, { signal: ac.signal }); }
                catch (e) { throw error(codiDe(e, ac, 'cors')); }
                if (!r.ok) throw error('http');
                const total = parseInt(r.headers.get('content-length'), 10) || 0;
                let rebut = 0;
                const compta = new TransformStream({
                    transform(tros, c) {
                        rebut += tros.byteLength;
                        onProgres(rebut, total);
                        c.enqueue(tros);
                    }
                });
                const tipus = r.headers.get('content-type') || 'audio/mpeg';
                // El Cache només desa la resposta quan l'ha llegida sencera.
                try { await cache.put(base + id, new Response(r.body.pipeThrough(compta), { headers: { 'Content-Type': tipus } })); }
                catch (e) { throw error(codiDe(e, ac, 'xarxa')); }
                let teArt = false;
                if (art) {
                    try {
                        const ra = await f(art, { signal: ac.signal });
                        if (ra.ok) { await cache.put(base + id + '.img', ra); teArt = true; }
                    } catch (e) {}
                }
                if (ac.signal.aborted) throw error('cancel');
                return { bytes: rebut, art: teArt };
            } catch (e) {
                await treu(cache, id);
                throw e.codi ? e : error(codiDe(e, ac, 'xarxa'));
            } finally {
                enCurs.delete(id);
            }
        }

        function cancela(id) {
            const ac = enCurs.get(id);
            if (ac) ac.abort();
        }

        async function esborra(id) {
            cancela(id);
            const u = arts.get(id);
            if (u) { try { U.revokeObjectURL(u); } catch (e) {} arts.delete(id); }
            await treu(await obre(), id);
        }

        async function ids() {
            const claus = await (await obre()).keys();
            const s = new Set();
            for (const k of claus) {
                const u = k.url || String(k);
                if (u.startsWith(base) && !u.endsWith('.img')) s.add(u.slice(base.length));
            }
            return s;
        }

        /** El so desat com a blob:. Només n'hi ha un de viu: el de l'episodi que sona. */
        async function urlLocal(id) {
            const r = await (await obre()).match(base + id);
            if (!r) return null;
            const b = await r.blob();
            if (blobAudio) { try { U.revokeObjectURL(blobAudio); } catch (e) {} }
            blobAudio = U.createObjectURL(b);
            return blobAudio;
        }

        async function urlArt(id) {
            if (arts.has(id)) return arts.get(id);
            const r = await (await obre()).match(base + id + '.img');
            if (!r) return null;
            const u = U.createObjectURL(await r.blob());
            arts.set(id, u);
            return u;
        }

        async function lliure() {
            if (!estimacio) return null;
            try {
                const e = await estimacio();
                return e && isFinite(e.quota) && isFinite(e.usage) ? Math.max(0, e.quota - e.usage) : null;
            } catch (x) { return null; }
        }

        return { natiu: false, baixa, cancela, esborra, ids, urlLocal, urlArt, lliure };
    }

    // ---------- Baixador natiu (connector Baixades de l'app d'Android) ----------

    function creaBaixadorNatiu(P, { base, ua = '' }) {
        const esperes = new Map();      // id → { res, rej, onProgres }
        let oients = null;

        function escolta() {
            if (!oients) oients = Promise.all([
                P.addListener('progres', d => { const e = d && esperes.get(d.id); if (e) e.onProgres(d.rebut, d.total); }),
                P.addListener('fet', d => {
                    const e = d && esperes.get(d.id);
                    if (e) { esperes.delete(d.id); e.res({ bytes: d.bytes, art: !!d.art }); }
                }),
                P.addListener('error', d => {
                    const e = d && esperes.get(d.id);
                    if (e) { esperes.delete(d.id); e.rej(error(d.codi || 'xarxa')); }
                })
            ]);
            return oients;
        }

        const espera = (id, onProgres) => new Promise((res, rej) =>
            esperes.set(id, { res, rej, onProgres: onProgres || (() => {}) }));

        async function baixa({ id, url, art }, onProgres) {
            await escolta();
            const p = espera(id, onProgres);
            try { await P.baixa({ id, url, art: art || '', ua }); }
            catch (e) { esperes.delete(id); throw error('xarxa'); }
            return p;
        }

        /** Una baixada que ja anava abans de recarregar la pàgina. */
        async function segueix(id, onProgres) {
            await escolta();
            const p = espera(id, onProgres);
            // Pot haver acabat (o mort) entre que la pàgina ho ha preguntat i ara.
            const l = await P.llista();
            const fet = (l.fets || []).find(x => x.id === id);
            if (esperes.has(id)) {
                if (fet) { esperes.delete(id); return { bytes: fet.bytes, art: !!fet.art }; }
                if (!(l.enCurs || []).some(x => x.id === id)) { esperes.delete(id); throw error('xarxa'); }
            }
            return p;
        }

        const cancela = id => { P.cancela({ id }).catch(() => {}); };
        const esborra = id => P.esborra({ id });
        const ids = async () => new Set(((await P.llista()).fets || []).map(x => x.id));
        const enCurs = async () => (await P.llista()).enCurs || [];
        const lliure = async () => { const l = await P.llista(); return isFinite(l.lliure) ? l.lliure : null; };

        return {
            natiu: true, baixa, segueix, cancela, esborra, ids, enCurs, lliure,
            urlLocal: async id => base + id,
            urlArt: async id => base + id + '.img'
        };
    }

    const Baixades = { idDe, mida, concilia, creaBaixadorWeb, creaBaixadorNatiu };

    root.Baixades = Baixades;
    if (typeof module === 'object' && module.exports) module.exports = Baixades;
})(typeof globalThis !== 'undefined' ? globalThis : this);
