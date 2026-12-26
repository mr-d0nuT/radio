// DJ: la mescla tal com surt de la taula. Es toca de debò, sense navegador, i es mira el so que en queda.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const { nucliPlats, nucliSostre } = req('../dj-motor.js');
const { prepara, talla } = req('../dj-rutines.js');
const { trossos, repetible, mira } = req('../dj-estructura.js');
const Plats = nucliPlats(), Sostre = nucliSostre(), SR = 48000;

const sinus = (hz, s, g = .4) => new Float32Array(SR * s).map((_, i) => g * Math.sin(2 * Math.PI * hz * i / SR));
/** Un clic a cada cop: per veure on cauen. */
const clics = (bpm, s) => { const x = new Float32Array(SR * s), per = 60 / bpm * SR; for (let k = 0; k * per < x.length - 200; k++) for (let i = 0; i < 90; i++) x[Math.round(k * per) + i] = .8 * Math.sin(i / 90 * Math.PI) * Math.sin(i * .9); return x; };
function taula(cancons) {
    const x = new Plats(SR);
    cancons.forEach(([so, bpm], d) => x.ordre({ k: 'carrega', d, canals: [so], bpm, primer: 0 }));
    return x;
}
/** Toca `s` segons. Torna { sala, A, B }: el que se sent, i cada plat abans del volum. */
function toca(x, s, cada = null) {
    const n = Math.round(s * SR / 128), o = Array.from({ length: 5 }, () => [new Float32Array(128), new Float32Array(128)]), r = { sala: new Float32Array(n * 128), A: new Float32Array(n * 128), B: new Float32Array(n * 128) };
    for (let i = 0; i < n; i++) { if (cada) cada(i * 128 / SR); x.omple(o, 128); r.sala.set(o[4][0], i * 128); r.A.set(o[0][0], i * 128); r.B.set(o[1][0], i * 128); }
    return r;
}
const engega = (x, creuat = 0) => { x.creuat = creuat; x.ordre({ k: 'toca', d: 0, on: true }); };
const on = (x, nivell, des = 0) => { const r = []; for (let i = des; i < x.length; i++) if (Math.abs(x[i]) > nivell) { r.push(i); i += SR * .15; } return r; };
const pas = x => { let m = 0; for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; };
const nota = x => { let k = 0, a = -1, b = -1; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) { const t = i - x[i] / (x[i] - x[i - 1]); if (a < 0) a = t; b = t; k++; } return (k - 1) / (b - a) * SR; };
const pic = x => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

test('amb els mandos al mig, el que surt és el que hi ha al disc', () => {
    const so = sinus(330, 6), x = taula([[so, 120]]);
    engega(x);
    const { sala } = toca(x, 4);
    let m = 0;
    for (let i = SR; i < sala.length; i++) m = Math.max(m, Math.abs(Math.abs(sala[i]) - Math.abs(so[i])));
    assert.ok(Math.abs(pic(sala.subarray(SR)) - .4) < .003, `${pic(sala.subarray(SR))}`);
    assert.ok(Math.abs(nota(sala.subarray(SR)) - 330) < .05);
});

test('bandes i filtres: cadascú es menja el que li toca', () => {
    const nivell = (hz, mandos) => { const x = taula([[sinus(hz, 3), 120]]); x.ordre({ k: 'mandos', d: 0, v: mandos, creuat: 0, fix: {} }); engega(x); return 20 * Math.log10(pic(toca(x, 2).sala.subarray(SR)) / .4); };
    assert.ok(nivell(50, { baix: 0 }) < -40 && Math.abs(nivell(5000, { baix: 0 })) < 1.5);
    assert.ok(nivell(9000, { alt: 0 }) < -40 && Math.abs(nivell(60, { alt: 0 })) < 1.5);
    assert.ok(nivell(1000, { mig: 0 }) < -50);
    // Tots dos filtres alhora: només en queda el mig
    const tots = { hp: .5, lp: .4 };
    assert.ok(nivell(60, tots) < -25 && nivell(12000, tots) < -25 && nivell(900, tots) > -4);
});

test('el bucle s\'encongeix fins a un quart de cop i el pols no es perd', () => {
    const x = taula([[clics(120, 60), 120], [clics(125, 60), 125]]);
    engega(x, .5);
    toca(x, 2);
    x.ordre({ k: 'linia', id: 7, ref: 0, seu: 8, fi: 40, linia: [
        { t: 0, d: 1, fes: 'entra', cop: 0, junts: true },
        ...[[8, 4], [16, 2], [20, 1], [22, .5], [23, .25], [24, 0]].map(([t, temps]) => ({ t, d: 0, fes: 'bucle', temps, ...(temps ? { cop: 16 } : {}) })),
    ] });
    let fora = 0, t = 0;
    toca(x, 17, () => { if (!x.linia) return; t = x.linia.t; if (t > .5) { const c = x.compte(x.p[0]) - x.compte(x.p[1]); fora = Math.max(fora, Math.abs(c - Math.round(c)) * 500); } });
    assert.ok(t > 25 && fora < 1.5, `${t} ${fora} ms`);
    assert.equal(x.p[0].bucle, null);
    assert.ok(Math.abs(x.p[0].vel - 1) < 1e-9 && x.p[1].segueix, 'encara van junts');
});

test('la línia mou els mandos a la mostra, i no fa cap clic', () => {
    const x = taula([[sinus(110, 40, .3), 120], [sinus(110, 40, .3), 120]]);
    engega(x);
    toca(x, 1);
    const p = prepara(plat(TEMA, 120), plat(TEMA, 120), { des: 2, ara: true, repos: { A: REPOS, B: REPOS } });
    x.ordre(linia(p, { seu: 4 }));
    const { sala } = toca(x, 12);
    assert.equal(x.fet, 1);
    assert.ok(pas(sala) < .012, `${pas(sala)}`);                // un sinus de 110 Hz a .6 ja en fa .0086
    assert.deepEqual([x.p[0].toca, x.p[1].toca, x.creuat], [false, true, 1]);
});

test('estirar una cançó no li canvia el to, i els cops cauen on tocava', () => {
    for (const vel of [.94, 1.03, 1.08]) {
        const x = taula([[sinus(440, 30), 120]]);
        x.ordre({ k: 'clau', d: 0, on: true }); x.ordre({ k: 'vel', d: 0, v: vel });
        engega(x);
        const { sala } = toca(x, 8), so = sala.subarray(SR);
        assert.ok(Math.abs(nota(so) - 440) < .6, `${vel}: ${nota(so)}`);
        assert.ok(pas(so) < .4 * 2 * Math.PI * 440 / SR * 1.25, 'sense clics als empalmaments');
        assert.ok(Math.abs(x.p[0].pos / SR - 8 * vel) < .02, 'el tempo sí que ha canviat');
        const y = taula([[clics(120, 30), 120]]);
        y.ordre({ k: 'clau', d: 0, on: true }); y.ordre({ k: 'vel', d: 0, v: vel });
        engega(y);
        const c = on(toca(y, 12).sala, .25, SR), per = SR / 2 / vel;
        const err = c.map(i => { const f = i / per; return Math.abs(f - Math.round(f)) * per / 48; });
        assert.ok(c.length >= 20 && Math.max(...err) < 15, `${vel}: ${c.length} cops, ${Math.max(...err)} ms`);
    }
    const x = taula([[sinus(440, 30), 120]]);
    x.ordre({ k: 'vel', d: 0, v: 1.05 }); engega(x);
    assert.ok(Math.abs(nota(toca(x, 3).sala.subarray(SR)) - 462) < .2, 'sense, com un vinil');
});

test('el sostre: res no passa de dalt, i el que no hi arriba surt igual', () => {
    const passa = so => { const s = new Sostre(SR), y = new Float32Array(so.length); for (let i = 0; i + 128 <= so.length; i += 128) { const o = [new Float32Array(128), new Float32Array(128)]; s.omple([so.subarray(i, i + 128), so.subarray(i, i + 128)], o, 128); y.set(o[0], i); } return y; };
    let g = 3;
    const fort = new Float32Array(SR * 2).map((_, i) => { g = (g * 16807) % 2147483647; return (g / 1073741823 - 1) * (i % 9000 < 700 ? 2.6 : .7); });
    assert.ok(pic(passa(fort)) <= .9701, `${pic(passa(fort))}`);
    const suau = sinus(200, 1, .9), y = passa(suau.subarray(0, 47872)), N = Math.round(SR * .003) - 1;
    for (let i = 5000; i < 20000; i++) assert.ok(Math.abs(y[i] - suau[i - N]) < 1e-4);
});

test('l\'eco va a temps i s\'acaba', () => {
    const so = new Float32Array(SR * 20); so.set(clics(120, 1).subarray(0, 200), SR);
    const x = taula([[so, 120]]);
    x.ordre({ k: 'mandos', d: 0, v: { eco: 1 }, creuat: 0, fix: { ecoTemps: .5 } });
    engega(x);
    const { sala } = toca(x, 8), c = on(sala, .05);
    assert.ok(c.length >= 4);
    c.slice(1, 4).forEach((v, i) => assert.ok(Math.abs(v - c[i] - SR / 4) < 60, `${v - c[i]}`));
    x.ordre({ k: 'mandos', d: 0, v: { eco: 0 }, creuat: 0, fix: {} }); toca(x, 10);
    assert.ok(x.c[0].cua <= 0);
});

// ---------- Trossos i rutines ----------
const REPOS = { baix: .5, mig: .5, alt: .5, vol: 1, eco: 0, hp: 0, lp: 0, filtre: .5 };
function plat(trams, bpm = 140) { const forca = trams.flatMap(([n, b, e]) => Array(n).fill((b ? 128 : 0) + Math.round(e * 100))), per = 60 / bpm; return { bpm, primer: 0, confianca: 1, mapa: [[0, 0, per]], frase: [[0, 0]], inici: 0, forca, escala: 1, durada: forca.length * per }; }
const linia = (p, mes = {}) => ({ k: 'linia', id: 1, ref: 0, seu: p.seu, fi: p.fi, linia: p.linia.map(e => ({ ...e, d: e.fes === 'creuat' ? -1 : 'AB'.indexOf(e.plat) })), ...mes });
const TEMA = [[32, 1, .5], [32, 1, .7], [128, 1, 1], [64, 0, .4], [128, 1, 1], [64, 1, .5]];
const DE_COP = [[32, 1, .5], [128, 1, 1], [64, 0, .4], [16, 1, .35]];     // després del respir, quatre compassos i prou

test('els trossos: entrada, pista, respir, la que cau, i final', () => {
    const t = trossos(plat(TEMA));
    assert.deepEqual(t.map(x => [x.tipus, x.cop, x.llarg]), [['entrada', 0, 64], ['pista', 64, 128], ['respir', 192, 64], ['pista', 256, 128], ['final', 384, 64]]);
    assert.deepEqual(t.map(x => x.cau), [false, false, false, true, false]);
    const m = mira(plat(TEMA));
    assert.ok(repetible(m, 384, 16) > repetible(m, 64, 16) && repetible(m, 192, 16) === 0 && repetible(m, 440, 16) === 0);
});

test('si la que surt no té final, se\'n repeteix un tros mentre entra l\'altra', () => {
    const p = prepara(plat(DE_COP), plat(TEMA, 138), { des: 200, repos: { A: REPOS, B: REPOS } });
    assert.deepEqual([p.rutina, p.bucle, p.seu % 16], ['blend', 16, 0], JSON.stringify({ ...p, linia: 0 }));
    assert.ok(p.llarg >= 32 && p.seu === 224, 'més llarg que el tros que quedava');
    assert.equal(prepara(plat(TEMA), plat(TEMA, 138), { des: 200, repos: { A: REPOS, B: REPOS } }).bucle, 0, 'amb un bon final no cal');
});

const GREU = sinus(50, 200, .3);
test('tota mescla deixa els mandos on eren i mai no té dos greus oberts', () => {
    const casos = { blend: 138, eco: 100, filtre: 100, fons: 100 };
    for (const [quina, bpm] of Object.entries(casos)) for (const xoc of [0, 1]) {
        const de = quina === 'fons' ? plat([[128, 1, 1], [128, 0, .5]]) : plat(TEMA), ultima = quina === 'eco' ? 'filtre' : '';
        const p = prepara(de, plat(TEMA, bpm), { des: 100, xoc, ultima, repos: { A: REPOS, B: REPOS } });
        assert.equal(p.rutina, quina);
        const x = taula([[GREU, 140], [GREU, bpm]]);
        x.ordre({ k: 'ves', d: 0, pos: (p.seu - 12) * 60 / 140 * SR });
        engega(x); x.ordre(linia(p));
        let dos = 0;
        toca(x, (p.fi + 14) * 60 / 140, () => { const g = [x.c[0].m, x.c[1].m].map((m, d) => m.vol ** 2 * (m.baix > .3) * (m.hp < .3) * [Math.min(1, 2 - 2 * x.creuat), Math.min(1, 2 * x.creuat)][d]); if (x.p[0].toca && x.p[1].toca && x.p[1].pos > 0) dos = Math.max(dos, Math.min(...g)); });
        assert.ok(dos < .05, `${quina}: ${dos}`);
        assert.deepEqual([x.fet, x.p[0].toca, x.p[1].toca, x.creuat], [1, false, true, 1], quina);
        const B = x.c[1].m;
        assert.deepEqual([B.baix, B.mig, B.alt, B.hp, B.lp, B.eco].map(v => +v.toFixed(6)), [.5, .5, .5, 0, 0, 0], quina);
        assert.ok(p.linia.every(e => e.dura === undefined || e.dura > 0) && p.linia.every(e => e.t >= -10));
    }
});

test('un canvi net: al final d\'una frase, i la nova ja amb bombo', () => {
    const p = talla(plat(TEMA), plat([[64, 0, .2], ...TEMA], 100), { des: 100 });
    assert.deepEqual([p.seu % 32, p.meu], [0, 64], JSON.stringify(p));
    assert.ok(p.seu >= 384);
});
