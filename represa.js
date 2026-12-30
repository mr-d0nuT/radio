/*
 * REPRESA — baixar un fitxer gros i, si es talla, continuar on era
 *
 * El que arriba es desa a trossos (<clau>.p0, .p1…) al Cache, i quan hi és tot s'ajunta a <clau>. Així un tall no llença
 * res, i ni tan sols recarregar la pàgina. Per continuar es demanen també els últims bytes que ja es tenen: si no són els
 * mateixos, el fitxer ha canviat (els podcasts hi posen anuncis diferents cada cop) i es comença de nou.
 * El fan servir els podcasts (baixades.js) i qui escolta la lletra (dj-lletra-obrer.js).
 */
(function (root) {
    'use strict';

    const SOLAPA = 1024, TROS = 4 << 20, ES_TROS = /\.p\d+$/;
    const error = codi => Object.assign(new Error(codi), { codi });
    const dorm = (ms, signal) => new Promise(ok => {
        const fi = () => { clearTimeout(t); if (signal) signal.removeEventListener('abort', fi); ok(); }, t = setTimeout(fi, ms);
        if (signal) signal.addEventListener('abort', fi);
    });
    /** Un altre intent hi pot fer alguna cosa? */
    const passatger = st => st === 408 || st === 425 || st === 429 || st >= 500;

    /** Els trossos desats: { blobs, bytes, total, tipus }. */
    async function llegeix(cache, clau) {
        const x = { blobs: [], bytes: 0, total: 0, tipus: '' };
        for (;;) {
            const r = await cache.match(clau + '.p' + x.blobs.length);
            if (!r) return x;
            const b = await r.blob();
            x.blobs.push(b); x.bytes += b.size;
            x.total = Number(r.headers.get('x-total')) || x.total; x.tipus = r.headers.get('content-type') || x.tipus;
        }
    }
    /** Quant se'n té, d'una que es va quedar a mitges; null si res. */
    const aMitges = async (cache, clau) => { const { bytes, total } = await llegeix(cache, clau); return bytes ? { bytes, total } : null; };

    /** Treu els trossos de les claus que no diu `viva(clau)`. */
    async function neteja(cache, viva = () => false) {
        for (const k of await cache.keys()) {
            const u = k.url || String(k);
            if (ES_TROS.test(u) && !viva(u.replace(ES_TROS, ''))) await cache.delete(u);
        }
    }

    /**
     * Baixa `url` i ho deixa a `clau`: { bytes, tipus }. Si falla, un error amb `codi`: 'cancel', 'cors' (no es deixa llegir),
     * 'http', 'espai' o 'xarxa'. Només en aquest últim cas es queda el que ja es tenia, per continuar un altre cop.
     * `reintents`: quants de seguits sense avançar gens. `calla`: quant pot estar sense enviar res.
     */
    async function baixa({ fetch: f, cache, clau, url, signal, onProgres = () => {}, reintents = 5, espera = dorm, calla = 30000, tros = TROS }) {
        let x = await llegeix(cache, clau), senseRang = false, seguides = 0, millor = x.bytes;
        const cancelat = () => Boolean(signal && signal.aborted);
        const treu = () => neteja(cache, k => k !== clau);
        const deNou = async () => { await treu(); x = { blobs: [], bytes: 0, total: 0, tipus: '' }; };

        /** El servidor contesta, encara que no se'n pugui llegir la resposta? */
        const hiEs = () => f(url, { method: 'HEAD', mode: 'no-cors', signal }).then(() => true, () => false);

        /** Un intent. Cert si ja hi és tot. */
        async function intent() {
            const ac = new AbortController(), para = () => ac.abort();
            let gos = null;
            const viu = () => { clearTimeout(gos); gos = setTimeout(para, calla); };
            if (signal) signal.addEventListener('abort', para);
            viu();
            let pendent = [], n = 0;
            const desa = async () => {
                if (!n) return;
                const b = new Blob(pendent);
                pendent = []; n = 0;
                await cache.put(clau + '.p' + x.blobs.length, new Response(b, { headers: { 'Content-Type': x.tipus, 'X-Total': String(x.total) } }));
                x.blobs.push(b); x.bytes += b.size;
            };
            try {
                const des = !senseRang && x.bytes > SOLAPA ? x.bytes - SOLAPA : 0;
                const demana = de => f(url, { signal: ac.signal, ...(de && { headers: { Range: `bytes=${de}-` } }) });
                let r;
                try { r = await demana(des); } catch (e) {
                    if (!des || ac.signal.aborted) throw e;
                    // O no hi ha xarxa, o el servidor no deixa demanar-ne un tros. Si sencer sí i a trossos altre cop no, és això
                    const sencer = await demana(0);
                    if (sencer.body) sencer.body.cancel().catch(() => {});
                    try { r = await demana(des); } catch (e2) { if (ac.signal.aborted) throw e2; senseRang = true; return false; }
                }
                if (des && r.status === 416) { senseRang = true; return false; }
                if (!r.ok) throw error(passatger(r.status) ? 'xarxa' : 'http');
                const llarg = parseInt(r.headers.get('content-length'), 10) || 0, segueix = des > 0 && r.status === 206;
                if (segueix && x.total && llarg && des + llarg !== x.total) { senseRang = true; return false; }
                if (!segueix) { await deNou(); x.total = llarg; }
                x.tipus = r.headers.get('content-type') || x.tipus || 'audio/mpeg';
                const lector = r.body.getReader();
                let cua = segueix ? new Uint8Array(await new Blob(x.blobs).slice(des).arrayBuffer()) : null, vist = 0;
                for (;;) {
                    let { done, value } = await lector.read();
                    if (done) break;
                    viu();
                    if (cua) {
                        const k = Math.min(value.length, cua.length - vist);
                        for (let i = 0; i < k; i++) if (value[i] !== cua[vist + i]) { senseRang = true; para(); return false; }
                        vist += k; value = value.subarray(k);
                        if (vist === cua.length) cua = null;
                        if (!value.length) continue;
                    }
                    pendent.push(value); n += value.length;
                    // Un comptador que recula fa patir: començant de nou, no es mou fins que passa d'on era
                    if (x.bytes + n > millor) { millor = x.bytes + n; onProgres(millor, x.total); }
                    if (cancelat()) throw error('cancel');
                    if (n >= tros) await desa();
                }
                await desa();
                return !cua && x.bytes > 0 && !(x.total && x.bytes < x.total);
            } catch (e) {
                // El que ha arribat, val
                if (!cancelat() && !(e && (e.codi || e.name === 'QuotaExceededError'))) await desa();
                throw e;
            } finally {
                clearTimeout(gos);
                if (signal) signal.removeEventListener('abort', para);
            }
        }

        try {
            if (x.bytes) onProgres(x.bytes, x.total);
            for (let fet = Boolean(x.total) && x.bytes === x.total; !fet;) {
                const abans = x.bytes, rang = senseRang;
                let tallada = false;
                try { fet = await intent(); } catch (e) {
                    tallada = true;
                    if (cancelat()) throw error('cancel');
                    if (e.name === 'QuotaExceededError') throw error('espai');
                    if (e.codi && e.codi !== 'xarxa') throw e;
                    // Ni el primer byte: o no hi ha xarxa, o el servidor hi és i no el deixa llegir
                    if (!e.codi && e.name !== 'AbortError' && !x.bytes && !abans && await hiEs()) throw error('cors');
                }
                if (fet) break;
                if (!tallada && senseRang && !rang) continue;        // no ha fallat la xarxa: s'ha de demanar sencer, i ara mateix
                seguides = x.bytes > abans ? 1 : seguides + 1;
                if (seguides > reintents) throw error('xarxa');
                await espera(Math.min(15000, 1000 * 2 ** (seguides - 1)), signal);
                if (cancelat()) throw error('cancel');
            }
            try { await cache.put(clau, new Response(new Blob(x.blobs), { headers: { 'Content-Type': x.tipus } })); } catch (e) { throw error(e && e.name === 'QuotaExceededError' ? 'espai' : 'xarxa'); }
            const { bytes, tipus } = x;
            await treu();
            return { bytes, tipus };
        } catch (e) {
            if (e.codi !== 'xarxa') await treu().catch(() => {});
            throw e.codi ? e : error('xarxa');
        }
    }

    const Represa = { baixa, neteja, aMitges, ES_TROS, SOLAPA };
    root.Represa = Represa;
    if (typeof module === 'object' && module.exports) module.exports = Represa;
})(typeof globalThis !== 'undefined' ? globalThis : this);
