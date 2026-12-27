// DJ: la taula de mescles. Corba del crossfader, talls sense clic i efectes després dels faders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { nucliPlats } = createRequire(import.meta.url)('../dj-motor.js');
const Plats = nucliPlats(), SR = 48000, BPM = 150, PER = SR * 60 / BPM;
const sinus = (hz, s, g = .4) => new Float32Array(SR * s).map((_, i) => g * Math.sin(2 * Math.PI * hz * i / SR));
const taula = (...sons) => { const x = new Plats(SR); sons.forEach((so, d) => x.ordre({ k: 'carrega', d, canals: [so], bpm: BPM, primer: 0 })); x.creuat = 0; x.ordre({ k: 'toca', d: 0, on: true }); return x; };
const toca = (x, s) => { const n = Math.round(s * SR / 128), o = Array.from({ length: 5 }, () => [new Float32Array(128), new Float32Array(128)]), r = new Float32Array(n * 128); for (let i = 0; i < n; i++) { x.omple(o, 128); r.set(o[4][0], i * 128); } return r; };
const pic = x => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const pas = x => { let m = 0; for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; };
const linia = (x, linia, fi, seu = 0) => x.ordre({ k: 'linia', id: 1, ref: 0, seu, fi, linia });

test('la corba: suau, els dos a tope només al mig; seca, gairebé a tot arreu', () => {
    const { guanyCreuat } = Plats;
    assert.deepEqual(guanyCreuat(.5, 0).map(v => +v.toFixed(3)), [1, 1]);
    assert.ok(guanyCreuat(.8, 0)[0] < .7 && guanyCreuat(.8, 1)[0] > .999);
    for (const c of [0, 1]) for (const [x, qui] of [[0, 1], [1, 0]]) assert.ok(guanyCreuat(x, c)[qui] < 1e-9, 'a la punta, l\'altra no se sent');
});

test('un tall sec: entre 2 i 6 ms, i sense clic', () => {
    for (const [d, fes, val] of [[0, 'vol', 0], [-1, 'creuat', 1]]) {
        const x = taula(sinus(1000, 4), new Float32Array(SR * 4)), T = 4.02;
        linia(x, [{ t: 0, d: -1, fes: 'corba', val: 1 }, { t: T, d, fes, val }], 6);
        const r = toca(x, 2.2), i0 = Math.round(T * PER) + 167, /* 167: el que triga el plat a arrencar */ ms = q => (i0 + q * SR / 1000) | 0;
        assert.ok(pic(r.subarray(ms(-20), ms(-2))) > .39);
        assert.ok(pic(r.subarray(ms(1.3), ms(2.5))) > .02, 'no és un tall de ganivet');
        assert.ok(pic(r.subarray(ms(6.8), ms(12))) < .4 * .06, `${fes}: ${pic(r.subarray(ms(6.8), ms(12)))}`);
        assert.ok(pas(r.subarray(SR / 2)) < .4 * 2 * Math.PI * 1000 / SR * 1.35, `clic ${pas(r.subarray(SR / 2))}`);
    }
});

test('l\'eco és després dels faders: es tanca de cop, i la cua segueix sencera', () => {
    for (const [d, fes, val] of [[0, 'vol', 0], [-1, 'creuat', 1]]) {
        const x = taula(sinus(700, 6), new Float32Array(SR * 6));
        linia(x, [{ t: 0, d: 0, fes: 'ecoT', val: .5 }, { t: 3, d: 0, fes: 'eco', val: 1 }, { t: 4, d, fes, val }], 5);
        const r = toca(x, 3), c = (a, b) => pic(r.subarray(Math.round(a * PER), Math.round(b * PER)));
        assert.ok(c(4.1, 4.4) > .15, `${fes}: la cua hi és, ${c(4.1, 4.4)}`);
        assert.ok(c(4.6, 4.9) > .05 && c(4.6, 4.9) < c(4.1, 4.4), 'i es va apagant');
    }
});

test('amb el fader tancat no entra res a l\'eco ni a la sala', () => {
    const x = taula(sinus(700, 6), new Float32Array(SR * 6));
    linia(x, [{ t: 0, d: 0, fes: 'vol', val: 0 }, { t: 1, d: 0, fes: 'eco', val: 1 }, { t: 1, d: 0, fes: 'rev', val: 1 }], 9);
    assert.ok(pic(toca(x, 3).subarray(Math.round(1.5 * PER))) < 1e-3);
});

test('la mà pot agafar la corba, i qui la mou es veu a l\'estat', () => {
    const x = taula(sinus(700, 6), new Float32Array(SR * 6));
    linia(x, [{ t: 0, d: -1, fes: 'corba', val: 1 }], 9);
    toca(x, .5);
    assert.equal(x.estat().l.q['-1.corba'], 1);
    x.ordre({ k: 'cedeix', d: -1, q: 'corba' });
    x.ordre({ k: 'mandos', d: 0, v: {}, fix: {}, creuat: 0, corba: 0 });
    toca(x, .1);
    assert.equal(x.corba, 0);
});
