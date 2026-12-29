import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url), { afina, bessones, neta, index, volta, embus, contradita } = req('../dj-paraules.js');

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

test('s\'escolta només on canten, i mai més de mig minut d\'un cop', () => {
    const V = new Uint8Array(400).fill(0), pas = .5;
    for (let i = 20; i < 60; i++) V[i] = 90;               // del 10 al 30
    for (let i = 64; i < 80; i++) V[i] = 90;               // del 32 al 40: amb l'altre ja no hi cap
    for (let i = 200; i < 300; i++) V[i] = i === 246 ? 50 : 90;       // cinquanta segons seguits, i al 123 hi canten menys
    V[350] = 90;                                           // un crit sol
    const f = DJParaules.finestres({ pas, veu: V }, 200);
    assert.ok(f.every(([a, z]) => z - a <= 28.01 && z > a));
    assert.ok(f[0][0] < 10 && f[0][0] > 9 && f[0][1] >= 30);
    assert.ok(f.some(([a]) => Math.abs(a - 123) < .6), 'es talla on canten menys');
    assert.ok(f.every(([a]) => a < 151));
    assert.deepEqual(DJParaules.finestres({ pas, veu: new Uint8Array(100) }, 50), []);
});

test('els trossets es fan paraules, amb la certesa de tots', () => {
    const llegeix = ids => ids.map(i => [' one', ' mo', 're', ' time', '!'][i]).join('');
    const ps = DJParaules.ajunta([{ id: 0, t: 0, p: 1 }, { id: 1, t: .5, p: .8 }, { id: 2, t: .7, p: .6 }, { id: 3, t: 1, p: .9 }, { id: 4, t: 1.4, p: .5 }], llegeix, 10, 3);
    assert.deepEqual(ps.map(w => w[0]), ['one', 'more', 'time!']);
    assert.deepEqual(ps[1].slice(1), [10.5, 11, .7]);
});

test('la segona orella: les mateixes paraules, seguides i al mateix lloc, o res', () => {
    const s = [['One', 10, 10.3, .9], ['more', 10.3, 10.6, .7], ['time', 10.6, 11, .95], ['dime', 20, 20.4, .9]], c = DJParaules.coincideix;
    assert.equal(c(s, 10.1, ['one', 'more', 'time']), .7);
    assert.equal(c(s, 12, ['one', 'more', 'time']), 0);
    assert.equal(c(s, 20, ['time']), 0);
    assert.equal(c(s, 10, ['one', 'time']), 0);
});

test('quan qui escolta s\'encalla repetint, es nota; una tornada que es repeteix de debò no hi té res a veure', () => {
    assert.equal(volta([9, 8, 7, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4]), 4);
    assert.equal(volta(Array(20).fill(5)), 1);
    assert.equal(volta([1, 2, 3, 4, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]), 0);
    assert.equal(volta([1, 2, 1, 2, 1, 2]), 0, 'tres cops, encara és una cançó');
});
test('ningú no canta quatre paraules en un no res: des d\'allà, el que diu és inventat', () => {
    const w = xs => xs.map((i, k) => ['mot' + k, i, i + .1, .95]);
    assert.equal(embus(w([1, 1.4, 1.8, 2.1, 2.5, 2.9])), -1);
    assert.equal(embus(w([1, 1.4, 1.8, 5, 5, 5, 5, 5.1])), 3);
    assert.equal(embus(w([1, 1.13, 1.26, 1.4, 1.54])), -1, 'un rap de pressa sí que hi cap');
});
test('si al mateix lloc de la frase un cop hi sent una cosa i un altre cop una altra que s\'hi assembla, no se\'n refia', () => {
    const x = (...fs) => ({ paraules: fs.flatMap((f, k) => f.split(' ').map((t, i) => [t, 60 + 10 * k + i * .5, 60 + 10 * k + i * .5 + .4, .9])) });
    assert.equal(contradita(x('you are my hair', 'you are my hit'), 'hair', 61.5), true);
    assert.equal(contradita(x('you are my dream', 'you are my dream', 'you are my dream'), 'dream', 61.5), false);
    assert.equal(contradita(x('you are my dream', 'you are my dream', 'you are my sunshine'), 'dream', 61.5), false, 'una altra paraula ben diferent és una altra frase');
    assert.equal(contradita(x('moonlight shines on me', 'moonlit shines on me'), 'moonlight', 60), true, 'i també pel que ve després');
});
