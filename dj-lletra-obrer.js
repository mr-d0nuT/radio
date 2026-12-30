/*
 * DJ, QUI ESCOLTA LA LLETRA — el fil que sent què canten, dins del mateix aparell
 *
 * Un Whisper petit, sense enviar res enlloc. Rep { k: 'obre', on } (d'on surten els fitxers) i { k: 'sent', mono, veu } (la cançó a
 * 16.000 mostres per segon i el que n'ha tret DJVeu), i torna { k, paraules: [[paraula, inici, fi, certesa]], llengua }.
 * Amb { k: 'baixa', on } només ho deixa baixat: { k }. Mentre baixa diu { k: 'va', baixat: 0…99 }.
 * Amb { k: 'repassa', mono, llengua, punts } torna a sentir unes frases concretes: { k, segures: [certesa…] }.
 */
importScripts('represa.js', 'dj-ritme.js', 'dj-paraules.js');
const { finestres, ajunta, afina, coincideix, volta, embus, perRepassar } = self.DJParaules, HZ = 16000, sabudes = new Map();
let T, model, prepara, lletres;

/** Els dos fitxers grossos, primer i d'un en un: si es talla, continuen on eren. La biblioteca els busca al mateix lloc; si no hi són, els baixa ella (menys amb `nomes`: no s'ha de dir que hi són si no hi caben). */
async function baixa({ model, versio = 'main', grossos = [], pesos = [], wasm }, nomes = false) {
    if (!grossos.length || !self.caches) return;
    const cache = await caches.open('transformers-cache'), tot = pesos.reduce((a, b) => a + b, 0);
    let nou = false, fets = 0, dit = -1;
    const diu = b => { const p = tot ? Math.min(99, Math.floor((fets + b) / tot * 100)) : 0; if (p > dit) postMessage({ k: 'va', baixat: dit = p }); };
    for (const [i, g] of grossos.entries()) {
        const url = `https://huggingface.co/${model}/resolve/${versio}/${g}`;
        if (!await cache.match(url)) {
            nou = true; diu(0);
            try { await self.Represa.baixa({ fetch: (...a) => fetch(...a), cache, clau: url, url, onProgres: diu }); } catch (e) { if (e.codi === 'xarxa' || nomes) throw new Error(e.codi === 'xarxa' ? 'network' : e.codi); }
        }
        fets += pesos[i] || 0;
    }
    // I el motor que el fa anar: el navegador se'l guarda sol. Si ara no arriba, ja el demanarà la biblioteca
    if (nou && wasm && wasm.wasm) try {
        const lector = (await fetch(wasm.wasm)).body.getReader();
        for (let n = 0, x; !(x = await lector.read()).done;) diu(n += x.value.length);
    } catch {}
}

async function obre(on) {
    await baixa(on);
    T = await import(on.lib);
    Object.assign(T.env, { allowLocalModels: Boolean(on.aqui), allowRemoteModels: !on.aqui, ...(on.aqui && { localModelPath: on.aqui }) });
    Object.assign(T.env.backends.onnx.wasm, { wasmPaths: on.wasm, numThreads: on.fils || 1 });
    // Que es pugui donar per sentit el que ja s'ha sentit: la biblioteca no ho preveu per a aquest model
    [model, prepara, lletres] = await Promise.all([T.WhisperForConditionalGeneration.from_pretrained(on.model, { dtype: 'q8', device: 'wasm', revision: on.versio || 'main' }),
        T.AutoProcessor.from_pretrained(on.model, { revision: on.versio || 'main' }), T.AutoTokenizer.from_pretrained(on.model, { revision: on.versio || 'main' })]);
    model.forward_params = [...new Set([...model.forward_params, 'encoder_outputs'])];
    // I que l'hora de cada paraula sigui la seva: la biblioteca comença a mirar una fila tard, i a cadascuna li posa la de la que ve
    const hores = model._extract_token_timestamps;
    model._extract_token_timestamps = function (e, caps, n, pas, des) { return hores.call(this, e, caps, n, pas, des - 1); };
}

/** La certesa de cada tros que escriu: la probabilitat del que tria. */
const oient = ps => { const q = new T.LogitsProcessorList(), un = new (class extends T.LogitsProcessor { _call(_, l) { ps.push(sap(l.data)); return l; } })(); q.push(un); return q; };
function sap(d) { let m = -Infinity, s = 0; for (let i = 0; i < d.length; i++) if (d[i] > m) m = d[i]; for (let i = 0; i < d.length; i++) s += Math.exp(d[i] - m); return 1 / s; }

/** Les que entén prou bé. Amb música al darrere, de les altres (khmer, hawaià, llatí, gal·lès…) en diu quan no ho sap. */
const PARLA = new Set('en es fr it de pt ca gl nl sv da no fi pl ru uk tr el ro cs hu hr ja ko zh ar he hi id vi th'.split(' '));
/** En quina llengua canten: el que li sembla a la primera paraula, sumat pels trossos on canten més. */
async function quina(trossos) {
    const ids = Object.entries(model.generation_config.lang_to_id).filter(([l]) => PARLA.has(l.replace(/[<|>]/g, ''))), suma = new Map(); let n = 0;
    for (const f of trossos) {
        const { logits } = await model({ encoder_outputs: (await f()).dins, decoder_input_ids: new T.Tensor('int64', [BigInt(model.generation_config.decoder_start_token_id)], [1, 1]) });
        const v = ids.map(([, i]) => logits.data[i]), m = Math.max(...v), e = v.map(x => Math.exp(x - m)), s = e.reduce((a, b) => a + b, 0);
        ids.forEach(([l], i) => suma.set(l, (suma.get(l) || 0) + e[i] / s));
        const [bo, segon] = [...suma].sort((a, b) => b[1] - a[1]);
        if (++n > 1 && bo[1] - segon[1] > 1) break;
    }
    return [...suma].sort((a, b) => b[1] - a[1])[0][0].replace(/[<|>]/g, '');
}

const sentit = async (mono, [a, z]) => {
    const { input_features: x } = await prepara(mono.subarray(Math.round(a * HZ), Math.round(z * HZ))), r = await model.sessions.model.run({ input_features: x.ort_tensor });
    return { x, dins: new T.Tensor(r.last_hidden_state) };
};

/** Si s'encalla repetint, que plegui: ni és el que canten, ni cal esperar que s'atipi. */
const prou = des => { const q = new T.StoppingCriteriaList(), un = new (class extends T.StoppingCriteria { _call(ids) { return ids.map(x => volta(x.slice(des()).map(Number)) > 0); } })(); q.push(un); return q; };
const TROSSETS = 200;

/** El que es canta en un tros, a partir del que ja se n'ha sentit: { ps: les paraules que valen, tall: el segon des d'on cal tornar-ho a sentir, o null }. */
async function escriu({ x, dins }, [a, z], llengua) {
    const ps = [], eot = [model.generation_config.eos_token_id].flat()[0];
    const primer = 4;
    const r = await model.generate({ inputs: x, encoder_outputs: dins, language: llengua, task: 'transcribe', return_token_timestamps: true, num_frames: Math.floor((z - a) * 100), max_new_tokens: TROSSETS, logits_processor: oient(ps), stopping_criteria: prou(() => primer) });
    const ids = Array.from(r.sequences.data, Number), ts = Array.from(r.token_timestamps.data), des = ids.length - ps.length;
    const trossos = ps.map((p, i) => ({ id: ids[des + i], t: ts[des + i - 1], p })).filter(q => q.id < eot), ws = ajunta(trossos, q => lletres.decode(q), a, z - a), k = volta(trossos.map(q => q.id));
    // On s'acaba el que val: abans de la darrera volta, del que no hi ha hagut lloc per escriure, o del que va tan de pressa que és inventat
    let n = ws.length;
    if (k) { const t = a + trossos[trossos.length - k].t - .02; while (n && ws[n - 1][1] >= t) n--; } else if (trossos.length >= TROSSETS - 6) n -= 2;
    const e = embus(ws.slice(0, n));
    if (e >= 0) n = e < 4 ? 0 : e;
    return { ps: ws.slice(0, Math.max(0, n)), tall: n < ws.length ? (n > 0 ? ws[n][1] : a) : null };
}
const polides = (ps, mono, veu) => afina(ps, mono, HZ, veu).map(w => [w[0], Math.round(w[1] * 100) / 100, ...w.slice(2)]);

/** Tota la lletra d'una cançó. */
async function sent({ mono, veu }) {
    const fs = finestres(veu, mono.length / HZ), fets = new Map();
    if (!fs.length) return { paraules: [], llengua: '' };
    // Sentir-lo és la meitat de la feina: el que ja s'ha sentit per saber la llengua no es torna a sentir
    const un = f => { if (!fets.has(f)) fets.set(f, sentit(mono, f)); return fets.get(f); };
    const llargs = [...fs].sort((p, q) => (q[1] - q[0]) - (p[1] - p[0])).slice(0, 7), llengua = await quina(llargs.map(f => () => un(f))), paraules = [];
    for (const f of fs) {
        let [a, z] = f;
        for (let v = 0; v < 5 && z - a > 1.5; v++) {
            const { ps, tall } = await escriu(v ? await sentit(mono, [a, z]) : await un(f), [a, z], llengua);
            fets.delete(f);
            if (tall === null) { paraules.push(...ps); break; }
            // El que ha avançat, val; si no ha avançat gens, un altre tros
            if (tall - a > 2) { paraules.push(...ps); a = tall - .1; } else a += 5;
        }
        postMessage({ k: 'va', fet: f[1] });
    }
    return { paraules: polides(paraules, mono, veu), llengua };
}

/**
 * Una segona orella: cada frase curta de `punts`, [{ t: segon on comença, paraules: ['one', 'more', 'time'] }], es torna a sentir amb un altre
 * tros al voltant, dues vegades. Torna la certesa de cadascuna, o 0 si cap de les dues no hi sent el mateix al mateix lloc.
 */
async function repassa({ mono, llengua, punts }) {
    const dura = mono.length / HZ, segures = [], fets = [[], []];
    // Dues de seguides es poden sentir amb el mateix tros, si a cap no li queda massa a tocar de la vora
    const tros = async (k, t, abans, despres) => {
        const ja = fets[k].find(x => t - x.f[0] >= 4 && x.f[1] - t >= 4.5);
        if (ja) return ja.ps;
        const f = [Math.max(0, t - abans), Math.min(dura, t + despres)], { ps } = await escriu(await sentit(mono, f), f, llengua);
        fets[k].push({ f, ps });
        return ps;
    };
    for (const { t, paraules } of punts) {
        let bo = 1;
        for (const [k, [abans, despres]] of [[9, 5], [5.5, 8]].entries()) if (bo) bo = Math.min(bo, coincideix(await tros(k, t, abans, despres), t, paraules));
        segures.push(Math.round(bo * 100) / 100);
        postMessage({ k: 'va', fet: t });
    }
    return { segures };
}

/** El que ja se sap de cada cançó, i què cal tornar a sentir de `id` i d'aquestes altres, si es troben. */
const coneix = ({ cancons }) => { for (const x of cancons) sabudes.set(x.id, x); return {}; };
const busca = ({ id, entre }) => ({ feina: [...perRepassar(sabudes.get(id), entre.map(x => sabudes.get(x)).filter(Boolean))] });

onmessage = async ({ data }) => {
    try { postMessage({ k: data.k, ...(data.k === 'obre' ? await obre(data.on) : await { baixa: d => baixa(d.on, true), sent, repassa, coneix, busca }[data.k](data)) }); } catch (x) { postMessage({ k: data.k, mal: String((x && x.message) || x) }); }
};
