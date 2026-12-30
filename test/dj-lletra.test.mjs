import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url), { creaLletra, onEs, VERSIO } = req('../dj-lletra.js'), P = req('../dj-paraules.js');

const mapa = [[0, 0, .5]], forca = Array.from({ length: 700 }, () => 100), diu = xs => xs.map(([t, cop, d = .8]) => [t, cop / 2, (cop + d) / 2, .9]);
const base = { bpm: 120, mapa, frase: [[0, 0]], forca, durada: 300, veu: { pas: .5, veu: new Uint8Array(600).fill(90) } };
const LLETRES = { a: diu([['give', 100], ['me', 101], ['moonlight', 102], ['give', 200], ['me', 201], ['moonlight', 202]]), b: diu([['moonlight', 62], ['again', 64], ['moonlight', 126]]), c: diu([['nothing', 40], ['here', 44]]) };

/** Un fil de mentida, amb la mateixa feina que dj-lletra-obrer.js però sense model. */
function banc({ segona = () => .9, noObre = false, ids = ['a', 'b', 'c'], escrita } = {}) {
    const rebut = [], sabudes = new Map(), viu = new Map(ids.map(id => [id, { ...base }]));
    const mapes = { te: id => viu.has(id), llegeix: id => viu.get(id) || null, porta: async () => {}, desa: async (id, d) => { viu.set(id, d); } };
    let quina = '';
    const obrer = () => {
        const w = { terminate() { rebut.push('tanca'); }, postMessage(m) {
            rebut.push(m.k + (m.k === 'sent' || m.k === 'repassa' ? ':' + quina : ''));
            let r = {};
            if (m.k === 'obre' && noObre) r = { mal: 'Failed to fetch' };
            if (m.k === 'sent') r = { paraules: LLETRES[quina] || LLETRES.c, llengua: 'en' };
            if (m.k === 'coneix') for (const x of m.cancons) sabudes.set(x.id, x);
            if (m.k === 'busca') r = { feina: [...P.perRepassar(sabudes.get(m.id), m.entre.map(x => sabudes.get(x)).filter(Boolean))] };
            if (m.k === 'repassa') r = { segures: m.punts.map(p => segona(quina, p)) };
            setTimeout(() => w.onmessage({ data: { k: m.k, ...r } }), 0);
        } };
        return w;
    };
    const l = creaLletra({ llegeix: async c => { quina = c.id; return new ArrayBuffer(8); }, mono: async () => new Float32Array(10), mapes, obrer, on: {}, espera: 1, ...(escrita && { escrita }) });
    return { l, rebut, viu, fi: async () => { for (let i = 0; i < 400 && (i < 5 || l.falten()); i++) await new Promise(r => setTimeout(r, 2)); } };
}
const CANCONS = ['a', 'b', 'c'].map(id => ({ id, titol: 'Prova ' + id }));

test('cada cançó se sent un sol cop, i només es repassa la paraula que comparteixen dues', async () => {
    const { l, rebut, viu, fi } = banc();
    l.demana(CANCONS); await fi();
    assert.equal(rebut.filter(x => x.startsWith('sent')).length, 3);
    assert.ok(viu.get('a').lletra === VERSIO && viu.get('a').llengua === 'en');
    assert.ok(rebut.includes('repassa:a') && rebut.includes('repassa:b') && !rebut.includes('repassa:c'));
    const [q] = P.bessones(viu.get('a'), viu.get('b'), { segures: true });
    assert.equal(q.t, 'moonlight');
    const abans = rebut.length;
    l.demana(CANCONS); await fi();
    assert.equal(rebut.length, abans, 'ja se sap tot');
});
test('una paraula que no és a la lletra escrita no fa parella, ni es torna a sentir', async () => {
    const { l, rebut, viu, fi } = banc({ escrita: async c => () => c.id !== 'b' });
    l.demana(CANCONS); await fi();
    assert.ok(rebut.includes('repassa:a') && !rebut.includes('repassa:b'));
    assert.ok(Object.values(viu.get('b').segures).length && Object.values(viu.get('b').segures).every(v => v === 0));
    assert.deepEqual(P.bessones(viu.get('a'), viu.get('b'), { segures: true }), []);
});
test('si la lletra escrita no s\'ha pogut mirar, no es dona res per bo ni per dolent', async () => {
    const { l, viu, fi } = banc({ escrita: async () => null });
    l.demana(CANCONS); await fi();
    assert.deepEqual(viu.get('b').segures, {});
});
test('si la segona orella no hi sent el mateix, no hi ha parella', async () => {
    const { l, viu, fi } = banc({ segona: quina => (quina === 'b' ? 0 : .9) });
    l.demana(CANCONS); await fi();
    assert.ok(Object.values(viu.get('b').segures).every(v => v === 0));
    assert.deepEqual(P.bessones(viu.get('a'), viu.get('b'), { segures: true }), []);
    assert.ok(P.bessones(viu.get('a'), viu.get('b')).length, 'sense demanar proves, sí que hi seria');
});
test('sense xarxa no peta, i es pot tornar a provar', async () => {
    const { l, viu, fi } = banc({ noObre: true });
    l.demana(CANCONS); await fi();
    assert.equal(viu.get('a').lletra, undefined);
});
test('una paraula que només se sent un cop i no és al títol, no val la pena ni repassar-la', () => {
    const f = (id, paraules, titol = '') => ({ ...base, id, titol, paraules, segures: {} }), a = f('a', diu([['give', 200], ['me', 201], ['moonlight', 202]])), b = f('b', LLETRES.b);
    assert.equal(P.perRepassar(a, [b]).size, 0);
    assert.equal(P.perRepassar({ ...a, titol: 'Moonlight (Radio Edit)' }, [b]).size, 2);
    assert.equal(P.perRepassar({ ...a, titol: 'Moonlight', bpm: 140 }, [b]).size, 0, 'i si el pols no lliga, tampoc');
});
test('d\'on surt qui escolta: d\'enlloc, si el navegador no pot', () => {
    assert.equal(onEs({}), null);
    const r = { location: { href: 'https://exemple.cat/radio/', protocol: 'https:' }, Worker: function () {}, WebAssembly };
    // Versions fixades: que no canviïn soles
    const x = onEs(r);
    for (const u of [x.lib, x.wasm.wasm, x.wasm.mjs]) assert.match(u, /^https:\/\/cdn\.jsdelivr\.net\/npm\/[^ ]+@\d+\.\d+\.\d+\/dist\//);
    assert.match(x.versio, /^[0-9a-f]{40}$/);
    assert.equal(onEs({ ...r, RADIO_LLETRA: null }), null);
});
test('dues que es van sentir en dies diferents també es comproven, el dia que es troben', async () => {
    const { l, rebut, viu, fi } = banc();
    l.demana([CANCONS[0]]); await fi();
    l.demana([CANCONS[1]]); await fi();
    assert.ok(!rebut.some(x => x.startsWith('repassa')), 'mai no han estat juntes');
    l.demana(CANCONS.slice(0, 2)); await fi();
    assert.equal(rebut.filter(x => x.startsWith('sent')).length, 2);
    assert.equal(P.bessones(viu.get('a'), viu.get('b'), { segures: true })[0].t, 'moonlight');
});
test('si no hi ha res per sentir, no es carrega qui escolta', async () => {
    const { l, rebut, viu, fi } = banc();
    for (const id of ['a', 'c']) viu.set(id, { ...viu.get(id), paraules: LLETRES[id], llengua: 'en', lletra: VERSIO, segures: {} });
    l.demana([CANCONS[0], CANCONS[2]]); await fi();
    assert.ok(!rebut.includes('obre'));
});
test('la mateixa paraula en dues llengües no és la mateixa paraula', () => {
    const x = (id, llengua, segures) => ({ ...base, id, titol: '', paraules: LLETRES[id], llengua, segures });
    const a = l => x('a', l, {}), b = l => x('b', l, {});
    assert.ok(P.bessones(a('en'), b('en')).length);
    assert.deepEqual(P.bessones(a('en'), b('de')), []);
    assert.equal(P.perRepassar(a('en'), [b('de')]).size, 0);
    assert.ok(P.bessones(a('en'), b('')).length, 'si no se sap, no es descarta');
});
test('amb moltes de seguides, qui escolta es renova cada poques: si no, cada cop va més a poc a poc', async () => {
    const ids = Array.from({ length: 12 }, (_, i) => 'x' + i), { l, rebut, viu, fi } = banc({ ids });
    l.demana(ids.map(id => ({ id, titol: '' }))); await fi();
    assert.ok(ids.every(id => viu.get(id).lletra === VERSIO));
    assert.equal(rebut.filter(x => x === 'obre').length, 3);
    // El nou torna a saber el que sabia el vell
    const nou = rebut.lastIndexOf('obre');
    assert.ok(rebut.indexOf('coneix', nou) > nou);
    assert.equal(rebut.filter(x => x.startsWith('sent')).length, 12, 'i no se\'n torna a sentir cap');
});

/** Un fil que només baixa: `passos`, el que va dient; `fi`: com acaba, o null si no acaba mai. */
function baixador(passos, fi = {}) {
    const vist = [], rebut = [], mapes = { te: () => false, llegeix: () => null, porta: async () => {}, desa: async () => {} };
    const obrer = () => { const w = { terminate() { rebut.push('tanca'); }, postMessage(m) {
        rebut.push(m.k);
        setTimeout(() => { for (const baixat of passos) w.onmessage({ data: { k: 'va', baixat } }); if (fi) w.onmessage({ data: { k: m.k, ...fi } }); }, 0);
    } }; return w; };
    return { vist, rebut, l: creaLletra({ llegeix: async () => new ArrayBuffer(8), mapes, obrer, on: {}, espera: 1, onBaixa: n => vist.push(n), ocupat: () => true }) };
}
const dorm = ms => new Promise(r => setTimeout(r, ms));
test('mentre es baixa qui escolta es diu quant en va, encara que es mescli, i quan hi és, també', async () => {
    const { l, vist, rebut } = baixador([0, 40, 99]);
    l.prepara(); l.prepara(); await dorm(10);
    assert.deepEqual(vist, [0, 40, 99, 100]);
    assert.deepEqual(rebut, ['baixa'], 'un sol cop, i sense obrir-lo');
});
test('si ja hi és, no se\'n diu res', async () => {
    const { l, vist } = baixador([]);
    l.prepara(); await dorm(10);
    assert.deepEqual(vist, []);
});
test('si es talla, el comptador se\'n va i es pot tornar a provar', async () => {
    const { l, vist, rebut } = baixador([0, 12], { mal: 'network' });
    l.prepara(); await dorm(10);
    assert.deepEqual(vist, [0, 12, null]);
    l.prepara(); await dorm(10);
    assert.deepEqual(rebut, ['baixa', 'baixa']);
});
test('si a mitja baixada ja no el volen, s\'atura, i després es pot tornar a demanar', async () => {
    const { l, vist, rebut } = baixador([0, 30], null);
    l.prepara(); await dorm(10);
    l.atura(); await dorm(5);
    assert.deepEqual(vist, [0, 30, null]);
    assert.ok(rebut.includes('tanca'));
    assert.equal(l.falten(), 0);
    l.prepara(); await dorm(10);
    assert.deepEqual(rebut, ['baixa', 'tanca', 'baixa']);
});
test('aturar-ho mentre es llegeix una cançó no ho deixa penjat', async () => {
    let deixa; const viu = { ...base }, obrer = () => { const w = { terminate() {}, postMessage(m) { setTimeout(() => w.onmessage({ data: { k: m.k, paraules: [], llengua: '', feina: [] } }), 0); } }; return w; };
    const l = creaLletra({ llegeix: () => new Promise(r => { deixa = r; }), mono: async () => new Float32Array(4), mapes: { te: () => true, llegeix: () => viu, porta: async () => {}, desa: async () => {} }, obrer, on: {}, espera: 1 });
    l.demana([CANCONS[0]]); await dorm(10);
    l.atura(); deixa(new ArrayBuffer(8)); await dorm(10);
    assert.equal(l.falten(), 0);
});
