// Baixades que es tallen: continuen on eren, també després de recarregar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { baixa, neteja, aMitges, SOLAPA } = createRequire(import.meta.url)('../represa.js');

const CLAU = 'https://exemple/__baixades__/aaaa', URL_ = 'https://x/ep.mp3';
function calaix({ ple = Infinity } = {}) {
    const desat = new Map();
    return {
        desat,
        async put(k, r) {
            const cos = new Uint8Array(await r.arrayBuffer());
            if ([...desat.values()].reduce((a, x) => a + x.cos.length, 0) + cos.length > ple) throw Object.assign(new Error('ple'), { name: 'QuotaExceededError' });
            desat.set(String(k), { cos, caps: [...r.headers] });
        },
        async match(k) { const d = desat.get(String(k)); return d && new Response(d.cos, { headers: d.caps }); },
        async delete(k) { return desat.delete(String(k)); },
        async keys() { return [...desat.keys()].map(url => ({ url })); },
    };
}
const fitxer = (n, llavor = 7) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + (i >> 8) * llavor + llavor) & 255);
/** Un servidor que es talla: `talls[i]`, quants bytes dona a la petició i-èsima abans de caure (null: tots). */
function servidor(dades, { talls = [], rang = true, estats = [], penja = false, viu = true } = {}) {
    const demanat = [], s = { dades };
    const f = async (url, { signal, headers = {}, mode } = {}) => {
        if (mode === 'no-cors') { if (!viu) throw new TypeError('Failed to fetch'); return { type: 'opaque' }; }
        const n = demanat.length, r = headers.Range || '', estat = estats[n];
        demanat.push(r);
        if (estat === 'xarxa') throw new TypeError('Failed to fetch');
        if (estat) return new Response('', { status: estat });
        const des = r && rang ? Number(/bytes=(\d+)-/.exec(r)[1]) : 0;
        if (des >= s.dades.length) return new Response('', { status: 416 });
        const cos = s.dades.slice(des), tall = talls[n] ?? null;
        let i = 0;
        return new Response(new ReadableStream({
            pull(c) {
                if (tall !== null && i >= tall) { if (!penja) c.error(new TypeError('network error')); else return new Promise((_, no) => signal.addEventListener('abort', () => { const e = Object.assign(new Error('a'), { name: 'AbortError' }); c.error(e); no(e); })); return; }
                if (i >= cos.length) return c.close();
                const z = Math.min(cos.length, i + 1000, tall === null ? Infinity : tall);
                c.enqueue(cos.slice(i, z)); i = z;
            },
        }), { status: r && rang ? 206 : 200, headers: { 'content-type': 'audio/mpeg', 'content-length': String(cos.length) } });
    };
    return Object.assign(f, { demanat, s });
}
const fes = (f, cache, mes = {}) => baixa({ fetch: f, cache, clau: CLAU, url: URL_, espera: async () => {}, tros: 4000, ...mes });
const igual = (c, dades) => { assert.deepEqual([...c.desat.keys()], [CLAU], 'no queden trossos'); assert.ok(Buffer.compare(c.desat.get(CLAU).cos, dades) === 0, 'és el mateix fitxer'); };

test('si es talla, continua on era i el fitxer queda igual', async () => {
    const d = fitxer(20000), f = servidor(d, { talls: [9500, 5000] }), c = calaix(), va = [];
    const r = await fes(f, c, { onProgres: (a, b) => va.push([a, b]) });
    assert.deepEqual(r, { bytes: 20000, tipus: 'audio/mpeg' });
    assert.deepEqual(f.demanat, ['', `bytes=${9500 - SOLAPA}-`, `bytes=${9500 - SOLAPA + 5000 - SOLAPA}-`]);
    igual(c, d);
    assert.ok(va.every(([a, t], i) => t === 20000 && (!i || a >= va[i - 1][0])), 'el que porta no recula mai');
    assert.deepEqual(va.at(-1), [20000, 20000]);
});

test('si es rendeix, el que té es queda, i un altre dia continua des d\'allà', async () => {
    const d = fitxer(20000), c = calaix();
    await assert.rejects(fes(servidor(d, { talls: [9500], estats: [, ...Array(12).fill('xarxa')] }), c, { reintents: 3 }), e => e.codi === 'xarxa');
    assert.deepEqual(await aMitges(c, CLAU), { bytes: 9500, total: 20000 });
    const f = servidor(d);
    await fes(f, c);
    assert.deepEqual(f.demanat, [`bytes=${9500 - SOLAPA}-`]);
    igual(c, d);
});

test('si el fitxer ja no és el mateix, comença de nou i no els barreja', async () => {
    for (const nou of [fitxer(20000, 9), fitxer(23000)]) {
        const c = calaix(), f = servidor(fitxer(20000), { talls: [9500] }), g = async (u, o) => { const r = await f(u, o); f.s.dades = nou; return r; };
        await fes(g, c);
        igual(c, nou);
    }
});

test('un servidor que no sap continuar: de nou, però sencer i sense barrejar', async () => {
    const d = fitxer(20000), c = calaix();
    await fes(servidor(d, { talls: [9500], rang: false }), c);
    igual(c, d);
});

test('si no deixa demanar un tros (CORS), ho torna a provar sencer', async () => {
    const d = fitxer(20000), c = calaix(), f = servidor(d, { talls: [9500] });
    await fes(async (u, o) => { if (o.headers && o.headers.Range) throw new TypeError('Failed to fetch'); return f(u, o); }, c);
    igual(c, d);
});

test('sense xarxa una estona no es perd el que es tenia', async () => {
    const d = fitxer(20000), c = calaix(), f = servidor(d, { talls: [9500], estats: [, 'xarxa', 'xarxa', 'xarxa', 'xarxa'] });
    await fes(f, c);
    assert.equal(f.demanat.at(-1), `bytes=${9500 - SOLAPA}-`, 'i continua, no comença');
    igual(c, d);
});

test('si ni comença: el servidor no deixa llegir-lo, o és que no hi ha xarxa', async () => {
    const d = fitxer(20000), c = calaix(), f = servidor(d, { estats: ['xarxa', 'xarxa'], viu: false });
    await fes(f, c);
    igual(c, d);
    await assert.rejects(fes(servidor(d, { estats: Array(9).fill('xarxa'), viu: false }), calaix()), e => e.codi === 'xarxa');
    await assert.rejects(fes(servidor(d, { estats: Array(9).fill('xarxa') }), calaix()), e => e.codi === 'cors');
});

test('una connexió que calla també es talla i es continua', async () => {
    const d = fitxer(20000), f = servidor(d, { talls: [9500], penja: true }), c = calaix();
    await fes(f, c, { calla: 30 });
    assert.equal(f.demanat.length, 2);
    igual(c, d);
});

test('avançant, no es rendeix; sense avançar, sí', async () => {
    const d = fitxer(60000), c = calaix(), f = servidor(d, { talls: Array(20).fill(5000) });
    await fes(f, c, { reintents: 2 });
    assert.ok(f.demanat.length > 10);
    igual(c, d);
    const quiet = servidor(d, { estats: Array(9).fill(503) });
    await assert.rejects(fes(quiet, calaix(), { reintents: 2 }), e => e.codi === 'xarxa');
    assert.equal(quiet.demanat.length, 3);
});

test('el que no té remei no es reintenta ni deixa res: no llegible, 404, sense lloc, cancel·lat', async () => {
    const d = fitxer(20000);
    for (const [f, c, codi, n] of [[servidor(d, { estats: ['xarxa'] }), calaix(), 'cors', 1], [servidor(d, { estats: [404] }), calaix(), 'http', 1], [servidor(d), calaix({ ple: 6000 }), 'espai', 1], [servidor(d, { talls: [9500], estats: [, 410] }), calaix(), 'http', 2]]) {
        await assert.rejects(fes(f, c), e => e.codi === codi, codi);
        assert.equal(f.demanat.length, n, codi);
        assert.equal(c.desat.size, 0, codi);
    }
    const ac = new AbortController(), c = calaix();
    await assert.rejects(fes(servidor(d, { talls: [9500], penja: true }), c, { signal: ac.signal, onProgres: n => { if (n >= 9000) ac.abort(); } }), e => e.codi === 'cancel');
    assert.equal(c.desat.size, 0);
});

test('els trossos que ningú no espera se\'n van; els altres, no', async () => {
    const c = calaix(), a = CLAU, b = CLAU.replace('aaaa', 'bbbb');
    for (const k of [a, a + '.p0', a + '.p1', b + '.p0']) await c.put(k, new Response('x'));
    await neteja(c, k => k === b);
    assert.deepEqual([...c.desat.keys()], [a, b + '.p0']);
});
