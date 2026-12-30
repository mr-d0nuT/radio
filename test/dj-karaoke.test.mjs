import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../dj-karaoke.js';

const { frases, araDiu, quinPlat, onVa, TRIA } = globalThis.DJKaraoke;
const canta = (text, de = 10, pas = .4) => text.split(' ').map((w, i) => [w, de + i * pas, de + i * pas + pas * .9, .9]);

test('les paraules es fan frases: on calla, on acaba, i mai massa llargues', () => {
    const f = frases([...canta('Puja la lluna.', 10), ...canta('Baixa el sol', 11.2), ...canta('i ningú no dorm', 15)]);
    assert.deepEqual(f.map(x => x.text), ['Puja la lluna.', 'Baixa el sol', 'i ningú no dorm']);
    assert.equal(f[0].a, 10); assert.equal(f[0].mots.length, 3);
    const llarga = frases(canta(Array(60).fill('paraula').join(' ')));
    assert.ok(llarga.every(x => x.text.length <= 40 && x.mots.length <= 9));
    assert.equal(llarga.reduce((n, x) => n + x.mots.length, 0), 60, 'no se\'n perd cap');
    for (let i = 1; i < llarga.length; i++) assert.ok(llarga[i].a >= llarga[i - 1].z);
});

test('el que no s\'ha sentit bé no s\'ensenya, i sense lletra no hi ha res', () => {
    assert.deepEqual(frases([['bé', 1, 2, .9], ['soroll', 2, 3, .1]]).map(x => x.text), ['bé']);
    assert.deepEqual(frases(undefined), []); assert.deepEqual(frases([]), []);
    assert.equal(araDiu([], 5), -1);
});

test('una llengua sense espais s\'escriu junta', () => assert.equal(frases([['夜', 1, 1.2], ['空', 1.2, 1.5]])[0].text, '夜空'));

test('cada frase surt una mica abans i s\'aguanta fins que ve la següent', () => {
    const f = frases([...canta('Puja la lluna.', 10), ...canta('Baixa el sol', 12), ...canta('i ningú', 30)]);
    assert.equal(araDiu(f, 9.5), -1);
    assert.equal(araDiu(f, 9.8), 0);
    assert.equal(araDiu(f, 11.6), 0, 'entre frase i frase no queda buit');
    assert.equal(araDiu(f, 11.8), 1);
    assert.equal(araDiu(f, 20), -1, 'quan fa estona que calla, res');
    assert.equal(araDiu(f, 30.1), 2);
});

test('mana el plat que se sent més; si calla, el que canti', () => {
    assert.equal(quinPlat([{ sona: 1, i: 3 }, { sona: .6, i: 2 }]), 0);
    assert.equal(quinPlat([{ sona: 1, i: -1 }, { sona: .6, i: 2 }]), 1);
    assert.equal(quinPlat([{ sona: 1, i: -1 }, { sona: .1, i: 2 }]), -1, 'gairebé no se sent');
    assert.equal(quinPlat([{ sona: 0, i: 3 }, { sona: 0, i: 3 }]), -1);
});

test('la frase va al mig i, si hi ha AUTO, es posa al costat sense tapar-lo', () => {
    assert.equal(onVa(.06, null), .5);
    assert.equal(onVa(.06, [.8, .9]), .5, 'si no hi topa, no es mou');
    assert.ok(Math.abs(onVa(.06, [.5, .6]) - .44) < 1e-9);
    assert.ok(Math.abs(onVa(.06, [.4, .52]) - .58) < 1e-9);
    assert.equal(onVa(.3, [.35, .65]), .5, 'si no cap enlloc, al mig');
});

test('la tria és a totes les llengües de l\'app, i diu què pesa', () => {
    assert.deepEqual(Object.keys(TRIA).sort(), ['ar', 'ca', 'de', 'en', 'es', 'fr', 'it', 'ja', 'zh']);
    for (const x of Object.values(TRIA)) { assert.deepEqual(Object.keys(x), Object.keys(TRIA.ca)); assert.match(x.ambSota, /95/); }
});

test('la baixada es veu mentre dura, segueix si es canvia de taula, i se\'n va', () => {
    const fes = () => { const cl = new Set(), at = {}; return { children: [], style: { setProperty() {} }, at, cl, classList: { add: c => cl.add(c), remove: c => cl.delete(c), toggle: (c, si) => (si ? cl.add(c) : cl.delete(c)) },
        append(...xs) { for (const x of xs) { x.parentNode = this; this.children.push(x); } }, setAttribute: (k, v) => { at[k] = v; } }; };
    let taula = fes();
    const b = globalThis.DJKaraoke.creaBaixada({ createElement: fes }, () => taula, () => 'Reconeixement de veu');
    b.torna();
    assert.equal(taula.children.length, 0, 'si no es baixa res, no hi és');
    b.pinta(43);
    const [e] = taula.children;
    assert.equal(e.children[1].textContent, 'Reconeixement de veu · 43 %');
    assert.equal(e.at['aria-valuenow'], '43'); assert.ok(e.cl.has('hi'));
    taula = fes(); b.torna();
    assert.equal(taula.children[0], e);
    b.pinta(null);
    assert.ok(!e.cl.has('hi'));
    taula = null;
    b.pinta(50);
});
