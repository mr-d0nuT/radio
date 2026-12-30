/*
 * DJ, LA LLETRA — què canta cada cançó, sentit un sol cop pel mateix aparell
 *
 * Quan ja s'ha tret el ritme de les cançons, se n'escolta la lletra d'una en una, a poc a poc i en un altre fil (dj-lletra-obrer.js), i
 * es desa al costat del mapa. Després es busca quines es poden acabar la frase l'una a l'altra, i només aquelles paraules es tornen a sentir.
 */
(function (root) {
    'use strict';
    const VERSIO = 1, HZ = 16000;
    const Paraules = root.DJParaules || (typeof require !== 'undefined' ? require('./dj-paraules.js') : null);

    /**
     * D'on surt qui escolta: la biblioteca i el model, uns 95 MB, d'on els publiquen, un sol cop, i es queden a l'aparell.
     * `pesos`: els bytes dels dos fitxers grossos i del motor (`wasm`), per dir quant falta.
     * null si aquest navegador no pot. `root.RADIO_LLETRA`: un altre lloc, per provar-ho.
     */
    function onEs(r) {
        if (!r || !r.location || typeof r.Worker !== 'function' || typeof r.WebAssembly !== 'object' || !/^http/.test(r.location.protocol)) return null;
        if (r.RADIO_LLETRA !== undefined) return r.RADIO_LLETRA;
        const de = f => 'https://cdn.jsdelivr.net/npm/' + f;
        return { lib: de('@huggingface/transformers@4.4.0/dist/transformers.min.js'), wasm: { wasm: de('onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm'), mjs: de('onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.mjs') }, model: 'onnx-community/whisper-base_timestamped', versio: '608c49e61301901684bc36cac8f74b95ff6b5a8e', grossos: ['onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx'], pesos: [23159167, 53712708, 14848852] };
    }

    /** Tota la cançó en mono, a 16.000 mostres per segon: la lletra no en necessita més, i ocupa sis vegades menys. */
    async function aMono(dades) {
        const so = await new OfflineAudioContext(1, 1, HZ).decodeAudioData(dades), E = so.getChannelData(0), D = so.numberOfChannels > 1 ? so.getChannelData(1) : E, m = new Float32Array(so.length);
        for (let i = 0; i < m.length; i++) m[i] = (E[i] + D[i]) * .5;
        return m;
    }

    /** Un fil que contesta: diu(missatge) → promesa. */
    function parla(w, va = () => {}) {
        let ok = null, no = null, mort = false;
        w.onmessage = ({ data }) => { if (data.k === 'va') return va(data); if (!ok) return; const [si, mal] = [ok, no]; ok = no = null; if (data.mal) mal(new Error(data.mal)); else si(data); };
        w.onerror = e => { const mal = no; ok = no = null; if (mal) mal(new Error((e && e.message) || 'lletra')); };
        return { diu: (m, passa) => new Promise((si, mal) => { if (mort) return mal(new Error(TANCAT)); ok = si; no = mal; w.postMessage(m, passa || []); }), tanca: () => { mort = true; w.terminate(); const mal = no; ok = no = null; if (mal) mal(new Error(TANCAT)); } };
    }

    const SEGUIDES = 5, TANCAT = 'tancat';

    /**
     * `llegeix(canco)`: els bytes. `mapes`: creaMapes() de dj-assaig.js. `obrer()`: el fil. `on`: d'on es treu qui escolta, o null si no n'hi ha.
     * `escrita(canco, fitxa)`: promesa de (paraules, segon) → si és a la lletra escrita, o null si no s'ha pogut mirar.
     * `ocupat()`: ara no és moment (es mescla, o encara s'escolten ritmes). `onCanvi(id)`: d'aquesta se'n sap més.
     * `onBaixa(n)`: només si s'ha de baixar qui escolta: de 0 a 99, 100 quan ja hi és i null si s'ha quedat a mitges.
     */
    function creaLletra({ llegeix, mapes, obrer, on, ocupat = () => false, onCanvi = () => {}, onBaixa = () => {}, escrita = async () => () => true, mono = aMono, espera = 1500 }) {
        let cua = [], fil = null, sentides = 0, va = false, rellotge = null, mort = false, baixant = false, vol = false, preparat = false;
        const titols = new Map(), dites = new Set(), mirades = new Set(), vistes = new Set(), fallen = new Set(), sorda = d => !(d && d.mapa && d.mapa.length && d.veu);
        // El fil és lleuger; qui escolta, no: només s'obre quan hi ha alguna cosa per sentir
        const lloc = () => (fil = fil || parla(obrer(), d => { if (d.baixat !== undefined) { baixant = true; onBaixa(d.baixat); } }));
        const diuBaixa = n => { if (baixant) { baixant = false; onBaixa(n); } };
        const obert = f => { if (!f.obert) { f.obert = f.diu({ k: 'obre', on }); f.obert.then(() => diuBaixa(100), () => diuBaixa(null)); } return f.obert; };
        const plega = () => { if (fil) fil.tanca(); fil = null; sentides = 0; dites.clear(); };
        const fitxa = (id, d) => ({ id, titol: titols.get(id) || '', bpm: d.bpm, mapa: d.mapa, frase: d.frase, forca: d.forca, durada: d.durada, paraules: d.paraules, llengua: d.llengua, segures: d.segures || {} });
        const calma = async () => { while (!mort && ocupat()) await new Promise(r => setTimeout(r, espera)); };

        /** Les que ja es van sentir un altre dia: que el fil també les sàpiga. */
        async function presenta(f, ids) {
            const noves = ids.filter(id => !dites.has(id)), xs = noves.map(id => [id, mapes.llegeix(id)]).filter(([, d]) => d && d.lletra === VERSIO);
            if (xs.length) { await f.diu({ k: 'coneix', cancons: xs.map(([id, d]) => fitxa(id, d)) }); xs.forEach(([id]) => dites.add(id)); }
        }
        async function repassa(f, id, per) {
            const { feina } = await f.diu({ k: 'busca', id, entre: [...per.keys()] });
            for (const [qui, tots] of feina) {
                await calma();
                if (mort) return;
                // El que no és a la lletra escrita pot ser mal entès (en passava un de cada tres): ni es torna a sentir. Si no s'ha pogut mirar, un altre dia
                const hiEs = await escrita(per.get(qui), mapes.llegeix(qui)).catch(() => null), punts = hiEs ? tots.filter(p => hiEs(p.paraules, p.t)) : [], no = !hiEs ? [] : tots.filter(p => !punts.includes(p));
                if (no.length) {
                    const vell = mapes.llegeix(qui), nou = { ...vell, segures: { ...vell.segures, ...Object.fromEntries(no.map(p => [p.clau, 0])) } };
                    await mapes.desa(qui, nou);
                    await f.diu({ k: 'coneix', cancons: [fitxa(qui, nou)] });
                }
                if (!punts.length) continue;
                await obert(f);
                const m = await mono(await llegeix(per.get(qui))), d = mapes.llegeix(qui), { segures } = await f.diu({ k: 'repassa', mono: m, llengua: d.llengua, punts }, [m.buffer]);
                const nou = { ...d, segures: { ...d.segures, ...Object.fromEntries(punts.map((p, i) => [p.clau, segures[i] >= Paraules.FERMA ? segures[i] : 0])) } };
                await mapes.desa(qui, nou);
                await f.diu({ k: 'coneix', cancons: [fitxa(qui, nou)] });
                onCanvi(qui);
            }
        }
        async function una(c, totes) {
            // Qui escolta s'omple i es fa lent: cada poques cançons, un de nou
            if (sentides >= SEGUIDES) plega();
            const f = lloc(), per = new Map(totes.map(x => [x.id, x]));
            await mapes.porta(totes.map(x => x.id));
            let d = mapes.llegeix(c.id);
            if (sorda(d)) return;
            if (d.lletra !== VERSIO) {
                await obert(f);
                const m = await mono(await llegeix(c)), { paraules, llengua } = await f.diu({ k: 'sent', mono: m, veu: d.veu }, [m.buffer]);
                d = { ...mapes.llegeix(c.id), paraules, llengua, lletra: VERSIO, segures: {} };
                sentides++;
                await mapes.desa(c.id, d);
                onCanvi(c.id);
            }
            await presenta(f, totes.map(x => x.id));
            await repassa(f, c.id, per);
            mirades.add(c.id);
        }
        async function corre(totes) {
            if (va) return;
            va = true;
            // Baixar-lo no espera que hi hagi cançons ni que es deixi de mesclar: obrir-lo, que sí que és feina, ja vindrà
            if (vol) {
                vol = false;
                try { await lloc().diu({ k: 'baixa', on }); diuBaixa(100); } catch { diuBaixa(null); preparat = false; }
            }
            while (cua.length && !mort) {
                await calma();
                const c = cua.shift();
                if (!c) break;
                try { await una(c, totes()); } catch (e) { if (e.message === TANCAT) continue; fallen.add(c.id); if (fil && fil.obert && !(await fil.obert.then(() => true, () => false))) { plega(); cua = []; if (/fetch|network|load/i.test(e.message)) fallen.clear(); else mort = true; break; } }
            }
            va = false;
            // Quan ja no queda res per sentir, tot el que ocupa se'n va
            clearTimeout(rellotge);
            rellotge = setTimeout(() => { if (!va) plega(); }, 10000);
            if (rellotge.unref) rellotge.unref();
        }
        let ara = [];
        return {
            /** Que qui escolta ja sigui a l'aparell quan calgui. Si ja hi és, no fa res. */
            prepara() { if (!on || mort || preparat || va) return; preparat = vol = true; corre(() => ara); },
            /** Ja no el volen: s'atura tot, també si s'estava baixant. */
            atura() { cua = []; vol = preparat = false; plega(); diuBaixa(null); },
            /** Aquestes, i cap més, per ordre. Les que ja se sap què diuen només es comparen amb les que no havien trobat mai. */
            demana(cancons) {
                if (!on || mort) return;
                ara = cancons.filter(c => mapes.te(c.id));
                for (const c of cancons) titols.set(c.id, c.titol);
                if (ara.some(c => !vistes.has(c.id))) mirades.clear();
                for (const c of ara) vistes.add(c.id);
                mapes.porta(ara.map(c => c.id)).then(() => {
                    const falta = c => mapes.llegeix(c.id).lletra !== VERSIO, xs = ara.filter(c => !sorda(mapes.llegeix(c.id)) && !fallen.has(c.id) && (falta(c) || !mirades.has(c.id)));
                    cua = [...xs.filter(c => !falta(c)), ...xs.filter(falta)];
                    if (cua.length) corre(() => ara);
                }, () => {});
            },
            falten: () => cua.length + (va ? 1 : 0),
        };
    }

    const api = { creaLletra, parla, onEs, VERSIO };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJLletra = api;
})(typeof window !== 'undefined' ? window : globalThis);
