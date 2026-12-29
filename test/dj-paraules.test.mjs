import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url), { afina, bessones, neta, index } = req('../dj-paraules.js');

const mapa = [[0, 0, .5]], forca = (n, f) => Array.from({ length: n }, (_, i) => f(i)), diu = xs => xs.map(([t, cop, d = .8]) => [t, cop / 2, (cop + d) / 2, .9]);
const A = (mes = {}) => ({ mapa, frase: [[0, 0]], forca: forca(400, () => 100), paraules: diu([['Give', 200], ['me', 201], ['the', 201.9, .1], ['Moonlight!', 202]]), ...mes });
const B = (mes = {}) => ({ mapa, frase: [[0, 0]], forca: forca(400, i => (i >= 60 && i < 64 ? 20 : 100)), paraules: diu([['moonlight', 62], ['again', 64]]), ...mes });

test('la mateixa paraula, al mateix punt del compàs, amb una pregunta al davant i una caiguda al darrere', () => {
    const [x] = bessones(A(), B());
    assert.deepEqual([x.t, x.a, x.b, x.cau], ['moonlight', 202, 62, 64]); assert.deepEqual(x.abans, ['give', 'me', 'the']); assert.ok(x.puja > .5);
});
test('no val si cau en un altre punt del compàs, si ningú no pregunta, o si la nova no té força', () => {
    const val = c => (bessones(A(), B({ paraules: diu([['moonlight', c]]) }))[0] || { val: 0 }).val; assert.ok(val(62) > 1.2 * val(60) && val(60) > val(61) && val(61.5) === 0, [62, 60, 61, 61.5].map(val).join());
    assert.equal(bessones(A({ paraules: diu([['moonlight', 202]]) }), B()).length, 0);
    assert.equal(bessones(A(), B({ forca: forca(400, i => (i < 100 ? 20 : 100)) })).length, 0);
    assert.deepEqual(bessones(A({ paraules: undefined }), B()), []); assert.deepEqual(bessones(A(), null), []);
});
test('les paraules buides no fan parella, i els accents i els signes no destorben', () => {
    assert.equal(neta('¿Corazón?'), 'corazon'); assert.equal(neta('Don’t,'), "don't");
    const p = [['oh', 200], ['yeah', 201], ['you', 202]]; assert.equal(bessones(A({ paraules: diu(p) }), B({ paraules: diu([['you', 62]]) })).length, 0);
});
test('una frase sencera val més que una paraula', () => {
    const a = A({ paraules: diu([['give', 200], ['me', 201], ['silver', 202], ['moonlight', 203]]) }), b = B({ paraules: diu([['silver', 62], ['moonlight', 63]]) });
    assert.equal(bessones(a, b)[0].t, 'silver moonlight'); assert.equal(index(a), index(a), 'es calcula un sol cop');
});
test('el compàs es compta com el resta del DJ, també si la frase no comença al cop 0', () => {
    // A la frase d'aquestes, el cop 2 n'és el cinquè: els uns de compàs són al 1, 5, 9…
    const frase = [[2, 5]], a = A({ frase, paraules: diu([['give', 200], ['me', 201], ['moonlight', 203]]) }), b = B({ paraules: diu([['moonlight', 62]]) });
    assert.deepEqual([bessones(a, b)[0].a, bessones(a, b)[0].gira], [203, 0]);
});
test('una paraula estirada cap enrere torna on es comença a cantar; una d\'aguantada o de normal no es toca', () => {
    const hz = 16000, so = f => Float32Array.from({ length: hz * 4 }, (_, i) => f(i / hz) * Math.sin(2 * Math.PI * 900 * i / hz) + .02 * Math.sin(2 * Math.PI * 90 * i / hz)), veu = f => ({ pas: .1, veu: Array.from({ length: 60 }, (_, i) => f(i * .1)) });
    const tard = so(t => (t >= 1.7 ? .3 : .03)), lluny = veu(t => (t >= 1.7 ? 95 : 10));
    const on = (p, m, v) => afina([p], m, hz, v)[0][1];
    for (const v of [lluny, null]) { const t = on(['The', 1, 1.85, .9], tard, v); assert.ok(t > 1.58 && t < 1.73, 'el silenci del davant no és paraula, i del principi no se\'n menja res: ' + t); }
    assert.ok(on(['anymore', 1, 2.3, .9], so(t => (t >= 1.05 ? (t > 1.8 ? .3 : .1) : .01)), veu(t => (t >= 1 ? 95 : 10))) < 1.1, 'si ja canta, és llarga de debò');
    const w = ['beat', 1, 1.4, .9]; assert.equal(afina([w], tard, hz, lluny)[0], w);
    assert.deepEqual(afina([], tard, hz), []); const fi = ['the', 3.5, 4.6, .9]; assert.ok(on(fi, tard, null) >= 3.5, 'al final de la cançó, tampoc no peta');
});
