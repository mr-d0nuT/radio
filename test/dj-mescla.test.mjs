// DJ: la mescla tal com surt de la taula. Es toca de debò, sense navegador, i es mira el so que en queda.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const { nucliPlats, nucliSostre } = req('../dj-motor.js');
const { prepara, talla, mena } = req('../dj-rutines.js');
const { trossos, repetible, mira, plena, PLENA, forats, cues, marques, desDOn, falta, sortida, ESTADA } = req('../dj-estructura.js');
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
    // Treure els greus no s'endú el cos: si no, a cada canvi de baix la música s'enfonsa
    assert.ok(nivell(500, { baix: 0 }) > -6 && nivell(90, { baix: 0 }) < -26, `${nivell(500, { baix: 0 })} ${nivell(90, { baix: 0 })}`);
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
    const p = prepara(plat(TEMA, 120), plat(TEMA, 120), { des: 2, ara: true, nomes: 'blend', repos: { A: REPOS, B: REPOS } });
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
const REPOS = { baix: .5, mig: .5, alt: .5, vol: 1, eco: 0, hp: 0, lp: 0, filtre: .5, pong: 0, ecoT: 0, rev: 0, aire: 0 };
function plat(trams, bpm = 140) { const forca = trams.flatMap(([n, b, e]) => Array(n).fill((b ? 128 : 0) + Math.round(e * 100))), per = 60 / bpm; return { bpm, primer: 0, confianca: 1, mapa: [[0, 0, per]], frase: [[0, 0]], inici: 0, forca, escala: 1, durada: forca.length * per }; }
const linia = (p, mes = {}) => ({ k: 'linia', id: 1, ref: 0, seu: p.seu, fi: p.fi, linia: p.linia.map(e => ({ ...e, d: e.plat ? 'AB'.indexOf(e.plat) : -1 })), ...mes });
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
    const p = prepara(plat(DE_COP), plat(TEMA, 138), { des: 200, nomes: 'blend', repos: { A: REPOS, B: REPOS } });
    assert.deepEqual([p.rutina, p.bucle, p.seu % 16], ['blend', 16, 0], JSON.stringify({ ...p, linia: 0 }));
    assert.ok(p.llarg >= 32 && p.seu === 224, 'més llarg que el tros que quedava');
    assert.equal(prepara(plat(TEMA), plat(TEMA, 138), { des: 200, nomes: 'blend', repos: { A: REPOS, B: REPOS } }).bucle, 0, 'amb un bon final no cal');
});

const GREU = sinus(50, 200, .3);
/** Una veu i una melodia inventades: [[cop, llarg, veu, mel]]. */
const canta = (x, trams, per = 60 / x.bpm) => { const pas = .1, n = Math.ceil(x.durada / pas), v = { pas, veu: new Uint8Array(n), mel: new Uint8Array(n) }; for (const [c, l, a, b] of trams) for (let i = Math.round(c * per / pas); i < (c + l) * per / pas && i < n; i++) { v.veu[i] = a; v.mel[i] = b; } return { ...x, veu: v }; };
/** B: melodia a sobre de la gota, i una frase cantada sola al respir (cop 224). */
const nova = (bpm, genere = 'trance') => ({ ...canta(plat(TEMA, bpm), [[16, 112, 0, 80], [228, 8, 95, 10]]), genere });
const vella = (genere = 'trance', forma = TEMA) => ({ ...canta(plat(forma), []), genere });

test('cada rutina: els mandos on eren, mai dos greus oberts, i tot a temps', () => {
    const casos = { blend: 138, doble: 138, tasta: 138, veu: 138, redoble: 138, talls: 138, eco: 100, filtre: 100, fons: 100, sala: 100, enrere: 100, frena: 100 };
    for (const [quina, bpm] of Object.entries(casos)) for (const xoc of [0, .3, 1]) {
        if (xoc === 1 && (quina === 'tasta' || quina === 'veu')) continue;       // amb els tons que xoquen, aquestes no es fan
        const p = prepara(vella(), nova(bpm), { des: 100, xoc, nomes: quina, repos: { A: REPOS, B: REPOS } });
        assert.equal(p.rutina, quina);
        assert.ok(p.linia.every(e => e.dura === undefined || e.dura > 0) && p.inici >= -17, `${quina} ${p.inici}`);
        const x = taula([[GREU, 140], [GREU, bpm]]);
        x.ordre({ k: 'ves', d: 0, pos: (p.seu - 24) * 60 / 140 * SR });
        engega(x); x.ordre(linia(p));
        let dos = 0, fora = 0, t = 0, a = 0;
        toca(x, (p.fi + 26) * 60 / 140, () => {
            const g = [x.c[0].m, x.c[1].m].map((m, d) => m.vol ** 2 * (m.baix > .3) * (m.hp < .3) * [Math.min(1, 2 - 2 * x.creuat), Math.min(1, 2 * x.creuat)][d]);
            if (x.p[0].toca && x.p[1].toca && x.p[1].pos > 0) dos = Math.max(dos, Math.min(...g));
            if (x.linia) { t = x.linia.t; if (p.junts && x.p[0].toca && x.p[1].toca && t > p.inici + 1) { const c = x.compte(x.p[0]) - x.compte(x.p[1]); fora = Math.max(fora, Math.abs(c - Math.round(c)) * 430); } }
            if (x.p[1].toca && !a && t >= .5) a = x.p[1].pos / (60 / bpm * SR) - (t - x.linia.off * 0) * (p.junts ? 1 : bpm / 140);
        });
        assert.ok(dos < .05, `${quina}: ${dos}`);
        assert.ok(fora < 2, `${quina}: ${fora} ms`);
        assert.ok(p.rutina === 'doble' || p.rutina === 'blend' || Math.abs(a - p.meu) < .02, `${quina}: B cau al cop ${a}, i no al ${p.meu}`);
        assert.deepEqual([x.fet, x.p[0].toca, x.p[1].toca, x.creuat, x.p[1].bucle], [1, false, true, 1, null], quina);
        const B = x.c[1].m;
        assert.deepEqual(['baix', 'mig', 'alt', 'vol', 'hp', 'lp', 'eco', 'rev', 'aire'].map(k => +B[k].toFixed(6)), [.5, .5, .5, 1, 0, 0, 0, 0, 0], quina);
    }
});

test('la firma: cada rutina, a cada intensitat i amb cada remat, tot a temps i a lloc', () => {
    const vistos = new Set();
    for (const quina of ['respir', 'capes', 'resposta', 'anada']) for (const dosi of [0, 1, 2]) for (const xoc of [0, 1]) for (const q of [.05, .3, .5, .7, .95]) for (const net of [0, 1]) {
        if (net && quina !== 'capes') continue;
        let primer = true;
        const p = prepara(vella('makina'), quina === 'respir' ? { ...canta(plat([...TEMA.slice(0, 3), [64, 0, .7], [448, 1, 1], [64, 1, .5]], 143), [[192, 64, 0, 80]]), genere: 'makina' } : nova(143, 'makina'), { des: 60, xoc, nomes: quina, firma: true, dosi, viu: { des: 150, fins: 250 }, atzar: () => { if (!primer || quina !== 'capes') return q; primer = false; return net ? 0 : .999; }, repos: { A: REPOS, B: REPOS } }), on = `${quina} ${dosi} ${xoc} ${q} ${p.trucs}`;
        assert.equal(p.rutina, quina);
        assert.ok(p.seu >= 150 && p.seu <= 250 && p.seu % 8 === 0 && p.inici >= -81, `${on}: ${p.seu}`);
        for (const t of p.trucs) vistos.add(t);
        // Abans de caure, un sol gest: ni redoble i crit i repic l'un darrere l'altre, ni ràfegues de fader entre dues cançons senceres
        const gestos = p.trucs.filter(t => ['redoble', 'pica', 'llanca', 'creixent', 'tresets', 'enrere'].includes(t));
        assert.ok(gestos.length <= 1, `${on}: ${p.trucs}`);
        if (quina === 'capes') assert.ok((p.trucs.includes('net') && !gestos.length || p.motius.some(m => m.includes('base i melodia'))) && !p.linia.some(e => e.t < 0 && e.plat === 'A' && e.fes === 'bucle'), `${on}: ${p.trucs}`);
        const x = taula([[GREU, 140], [GREU, 143]]);
        x.ordre({ k: 'ves', d: 0, pos: Math.max(0, p.seu - 88) * 60 / 140 * SR });
        engega(x); x.ordre(linia(p));
        let dos = 0, fora = 0, a = 0, buit = 0, calla = 0;
        toca(x, (92 + p.fi) * 60 / 140, () => {
            if (!x.linia) return;
            const t = x.linia.t, cr = Plats.guanyCreuat(x.creuat, x.corba), v = x.c.slice(0, 2).map((c, d) => c.m.vol ** 2 * cr[d] * x.p[d].toca), g = x.c.slice(0, 2).map((c, d) => v[d] * (c.m.baix > .3 && c.m.hp < .3));
            dos = Math.max(dos, Math.min(...g));
            calla = Math.max(...v) < .02 && t < -.01 ? calla + 128 / SR * 140 / 60 : 0; buit = Math.max(buit, calla);
            if (x.p[0].toca && x.p[1].toca && !x.p[0].gira && t > p.inici + 1) { const c = x.compte(x.p[0]) - x.compte(x.p[1]); fora = Math.max(fora, Math.abs(c - Math.round(c)) * 420); }
            if (!a && t >= .5) a = x.p[1].pos / (60 / 143 * SR) - t;
        });
        assert.ok(dos < .05, `${on}: dos greus ${dos}`);
        assert.ok(fora < 2, `${on}: ${fora} ms`);
        assert.ok(buit <= 1.05, `${on}: ${buit} cops en silenci`);
        assert.ok(Math.abs(a - p.meu) < .03, `${on}: B cau al ${a}, i no al ${p.meu}`);
        assert.deepEqual([x.fet, x.p[0].toca, x.p[1].toca, x.creuat, x.corba, x.p[1].bucle], [1, false, true, 1, 0, null], on);
        assert.deepEqual(['baix', 'mig', 'alt', 'vol', 'hp', 'lp', 'eco', 'rev', 'aire'].map(k => +x.c[1].m[k].toFixed(6)), [.5, .5, .5, 1, 0, 0, 0, 0, 0], on);
    }
    for (const t of ['trossejat', 'contratemps', 'creixent', 'tresets', 'redoble', 'pica', 'llanca', 'enrere', 'relleu', 'net', 'tall']) assert.ok(vistos.has(t), `no surt mai: ${t}`);
});

test('capes ara mateix: també un sol gest abans de caure', () => {
    for (const dosi of [0, 1, 2]) for (const q of [.05, .3, .5, .7, .95]) {
        const p = prepara(vella('makina'), nova(143, 'makina'), { des: 100, xoc: 0, nomes: 'capes', firma: true, dosi, ara: true, atzar: () => q, repos: { A: REPOS, B: REPOS } });
        assert.equal(p.rutina, 'capes');
        assert.equal(p.trucs.filter(t => t !== 'relleu').length, 1, `${dosi} ${q}: ${p.trucs}`);
    }
});

/** A: al respir hi canta sola una melodia (192-256), i al 256 cau. */
const ambRespir = () => ({ ...canta(plat(TEMA), [[64, 128, 0, 30], [192, 64, 0, 85]]), genere: 'makina' });
/** B: vuit compassos de ritme sense melodia, i la caiguda al 64. */
const ambEntrada = () => ({ ...canta(plat([[32, 1, .5], [32, 1, .55], [256, 1, 1], [64, 1, .5]], 143), [[64, 200, 0, 60]]), genere: 'makina' });

test('un respir llarg vol prou cos, i no es queda buit: sempre hi ha algú a baix, i mai tots dos', () => {
    // El respir de B, amb més o menys cos: 64 cops, i la caiguda al 256
    const B = cos => ({ ...canta(plat([[32, 1, .5], [32, 1, .7], [128, 1, 1], [64, 0, cos], [448, 1, 1], [64, 1, .5]], 143), [[192, 64, 0, 80]]), genere: 'makina' });
    const respir = (cos, q) => prepara(vella('makina'), B(cos), { des: 60, nomes: 'respir', firma: true, dosi: 0, viu: { des: 150, fins: 250 }, atzar: () => q, repos: { A: REPOS, B: REPOS } });
    const compassos = p => +/respir de ([\d.]+)/.exec(p.motius.join())[1], tots = cos => [.01, .2, .4, .6, .8, .99].map(q => compassos(respir(cos, q)));
    assert.ok(tots(.75).includes(16), `amb cos, el llarg també: ${tots(.75)}`);
    assert.ok(tots(.5).every(n => n < 16), `amb mig cos, curt: ${tots(.5)}`);
    const p = respir(.75, .01), R = compassos(p) * 4, x = taula([[GREU, 140], [GREU, 143]]);
    x.ordre({ k: 'ves', d: 0, pos: (p.seu - R - 24) * 60 / 140 * SR });
    engega(x); x.ordre(linia(p));
    let dos = 0, buit = 9, on = 0;
    toca(x, (R + 22) * 60 / 140, () => {
        const t = x.linia && x.linia.t, cr = Plats.guanyCreuat(x.creuat, x.corba), v = x.c.slice(0, 2).map((c, d) => c.m.vol ** 2 * cr[d] * x.p[d].toca), g = x.c.slice(0, 2).map((c, d) => v[d] * (c.m.hp < .3 ? c.m.baix / REPOS.baix : 0));
        if (t > -R && t < 0) dos = Math.max(dos, Math.min(...g));
        if (t > -R + 5 && t < -.5 && Math.max(...g) < buit) { buit = Math.max(...g); on = t; }
    });
    assert.ok(dos < .1, `dos baixos alhora: ${dos}`);
    assert.ok(buit > .4, `sense ningú a baix al ${on}: ${buit}`);
});

test('capes: si de B només en gira un tros, hi entra amb els aguts sols, i el cos se li obre a mig camí', () => {
    const fes = (b, fix = null) => prepara(vella('trance'), { ...b, genere: 'trance' }, { des: 100, xoc: 0, fix, nomes: 'capes', firma: true, dosi: 1, atzar: () => .5, repos: { A: REPOS, B: REPOS } });
    const p = fes(nova(143, 'trance')), B = p.linia.filter(e => e.plat === 'B'), T = B.find(e => e.fes === 'entra').t;
    assert.equal(p.rutina, 'capes'); assert.ok(B.some(e => e.fes === 'bucle' && e.temps), 'gira');
    const abans = nom => B.find(e => e.t < T && e.fes === nom).val, hp = B.filter(e => e.fes === 'hp' && e.t >= T).sort((x, y) => x.t - y.t);
    // Amb el filtre, i no amb l'equalitzador: tancant-li els mitjos, dels aguts tampoc no se'n sentia gairebé res
    assert.ok(req('../dj-motor.js').nucliPlats().hzGreus(abans('hp')) > 1000 && abans('mig') === REPOS.mig && abans('alt') > REPOS.alt && abans('baix') === 0);
    assert.ok(hp[0].t === T / 2 && (hp[0].fins ?? hp[0].val) <= .3, 'el cos, a mig camí, quan el bucle torna a començar');
    // Si B hi ve per la seva drecera natural, cantant, com sempre: sencera des del principi
    const c = fes({ ...canta(plat([[64, 1, .6], [64, 1, .7], [320, 1, 1]], 143), [[0, 128, 0, 90]]) }, 128);
    assert.ok(!c.linia.some(e => e.plat === 'B' && e.fes === 'bucle' && e.temps) && c.linia.find(e => e.plat === 'B' && e.fes === 'hp').val === .3);
});

// 30-12-2026, sessió seva a l'app del Mac: Inna → iiO i iiO → Calvin Harris, «no me ha gustado nada». Una versió curta que
// tancava la vella amb un filtre: deu decibels menys de mitjos i aguts just abans de caure
test('capes: la base d\'una amb la melodia de l\'altra; si totes dues en porten, no és la mescla que toca', () => {
    const A = trams => ({ ...canta(plat(TEMA), trams), genere: 'trance' }), B = { ...canta(plat([[64, 1, .6], [64, 1, .7], [320, 1, 1]], 143), [[0, 448, 0, 90]]), genere: 'trance' };
    const fes = (trams, mes = { nomes: 'capes' }) => prepara(A(trams), B, { des: 60, xoc: 0, fix: 128, firma: true, dosi: 1, viu: { des: 150, fins: 250 }, atzar: () => .5, repos: { A: REPOS, B: REPOS }, ...mes });
    const bona = fes([[0, 448, 0, 10]]), t = (p, f, d) => p.linia.find(e => e.fes === f && e.plat === d).t;
    assert.deepEqual([bona.rutina, t(bona, 'entra', 'B'), t(bona, 'para', 'A')], ['capes', -64, 32], 'si només canta la nova, com sempre');
    // Tant si hi canta sempre, com si només és a l'últim tros, com si el que porta és veu
    for (const trams of [[[0, 448, 0, 90]], [[0, 448, 0, 10], [bona.seu - 32, 32, 0, 90]], [[0, 448, 0, 10], [bona.seu - 32, 32, 70, 20]]]) {
        const p = fes(trams); assert.ok(p.rutina !== 'capes' || p.seu !== bona.seu, JSON.stringify(trams));
        assert.ok(!fes(trams, { millor: true, dosi: 2 }).linia.some(e => e.plat === 'A' && e.fes === 'lp' && e.fins > .7 && e.t < -8), 'i ningú no la tapa amb el filtre');
    }
    // I si només en porta al final d'aquella frase, es busca una altra frase on faci de base, en lloc de deixar-ho córrer
    const p = fes([[0, 448, 0, 10], [bona.seu - 32, 32, 0, 90]]);
    assert.equal(p.rutina, 'capes'); assert.ok(p.seu !== bona.seu && p.seu >= 150 && p.seu <= 282, `${p.seu}`);
});

/** El que se'n sent de melodia de debò, en dB: [[cop, llarg, dB]]. */
const sona = (x, trams) => { const m = new Uint8Array(Math.round(x.durada * x.bpm / 60)).fill(160); for (const [c, l, dB] of trams) m.fill(-2 * dB, c, c + l); return { ...x, mitjos: m }; };

test('si els tons no lliguen, no sonen juntes: guanya una que no les solapi', () => {
    const { SOLAPEN } = req('../dj-rutines.js'), punts = grinyolen => prepara(vella('makina'), nova(143, 'makina'), { des: 60, xoc: .4, grinyolen, firma: true, millor: true, dosi: 1, viu: { des: 150, fins: 250 }, atzar: () => .5, repos: { A: REPOS, B: REPOS } }).candidats;
    const dalt = (l, quin) => Math.max(0, ...l.filter(x => SOLAPEN.has(x.rutina) === quin && x.rutina !== 'rescat').map(x => x.punts)), be = punts(false), mal = punts(true);
    assert.ok(SOLAPEN.has('capes') && SOLAPEN.has('bandes') && !SOLAPEN.has('talls') && !SOLAPEN.has('redoble'));
    const { grinyolen } = req('../dj-sessio.js'), to = (t, m, k) => ({ t, m, k, a: 0 });
    assert.ok(grinyolen(to(9, 1, .76), to(7, 1, .8), 1.018) && !grinyolen(to(9, 1, .76), to(7, 1, .25)) && !grinyolen(to(9, 1, .8), to(4, 1, .8)), 'només si els dos tons són segurs');
    assert.ok(dalt(be, true) > 2 * dalt(mal, true), JSON.stringify([be, mal])); assert.ok(dalt(mal, false) > .75 * dalt(be, false));
});

test('una mescla suau no cau mai on la nova es queda sense melodia', () => {
    const A = sona(ambRespir(), [[0, 448, -20]]), B = dB => sona({ ...canta(plat([[64, 1, .6], [32, 0, .6], [352, 1, 1]], 143), [[64, 32, 0, 10], [96, 352, 0, 40]]), genere: 'makina' }, [[0, 448, dB]]);
    const de = dB => Object.fromEntries(prepara(A, B(dB), { des: 60, xoc: 0, firma: true, millor: true, dosi: 1, viu: { des: 150, fins: 250 }, atzar: () => .5, repos: { A: REPOS, B: REPOS } }).candidats.map(x => [x.rutina, x.punts]));
    const be = de(-20), pelada = de(-27);
    assert.ok(be.bandes > 0, JSON.stringify(be)); assert.ok((pelada.bandes || 0) < .3 * be.bandes, JSON.stringify([be, pelada]));
});

test('de la pista al rock, o al revés: solapament curt, cua curta, i mai el disc enrere', () => {
    let q = 11;
    const atzar = () => (q = (q * 7919 + 13) % 1009) / 1009;
    const fes = (de, a, nomes, mes = {}) => prepara(vella(de), nova(143, a), { des: 60, xoc: 0, nomes, firma: true, dosi: 2, viu: { des: 150, fins: 250 }, atzar, repos: { A: REPOS, B: REPOS }, ...mes });
    const dura = p => [p.linia.find(e => e.fes === 'entra' && e.plat === 'B').t, p.linia.find(e => e.fes === 'para' && e.plat === 'A').t];
    assert.deepEqual(dura(fes('trance', 'trance', 'capes', { dosi: 1 })), [-64, 32], 'entre iguals, com sempre');
    for (const [de, a] of [['trance', 'rock'], ['rock', 'makina'], ['house', 'rock']]) {
        const p = fes(de, a, 'capes');
        assert.equal(p.rutina, 'capes'); assert.deepEqual(dura(p), [-32, 16], `${de} ${a}`); assert.ok(p.fi <= 17 && p.trucs.includes('net'), `${p.fi} ${p.trucs}`);
        let passat = [], trucs = [];
        for (let i = 0; i < 60; i++) {
            const y = fes(de, a, i % 3 ? '' : ['resposta', 'anada', 'engany', 'escalada'][i / 3 % 4], { passat, trucs, ...(i % 5 ? {} : { ara: true }) });
            assert.ok(!y.linia.some(e => e.fes === 'enrere' || e.fes === 'scratch'), `${de} ${a}: ${y.rutina} ${y.trucs}`);
            passat = [y.rutina, ...passat]; trucs = [y.trucs, ...trucs];
        }
    }
});

test('com més gran és el salt de B quan cau, més val arribar-hi amb un redoble, i menys anar-la destapant', () => {
    // La mateixa cançó, i abans de caure, gairebé plena o gairebé buida
    const B = abans => ({ ...canta(plat([[64, 1, .6], [32, 1, abans], [352, 1, 1]], 143), [[0, 448, 0, 10]]), genere: 'makina' });
    const de = abans => Object.fromEntries(prepara(ambRespir(), B(abans), { des: 60, xoc: 0, fix: 96, firma: true, millor: true, dosi: 2, viu: { des: 150, fins: 250 }, atzar: () => .5, repos: { A: REPOS, B: REPOS } }).candidats.map(x => [x.rutina, x.punts]));
    const plena = de(.95), buida = de(.3);
    assert.ok(plena.redoble && plena.bandes, JSON.stringify(plena));
    assert.ok(buida.redoble / buida.bandes > 1.5 * plena.redoble / plena.bandes, JSON.stringify([plena, buida]));
    // I ensenyar-ne la melodia abans també li'n treu: el que perd capes davant del redoble és això, i no només el que el redoble guanya
    const { esclata, mira } = req('../dj-estructura.js'), e = abans => esclata(mira(B(abans)), 96), va = (r, abans) => prepara(ambRespir(), B(abans), { des: 60, xoc: 0, nomes: r, fix: 96, firma: true, dosi: 2, viu: { des: 150, fins: 250 }, atzar: () => .5, repos: { A: REPOS, B: REPOS } }).va;
    const sense = abans => va('redoble', abans) / (.85 + .45 * e(abans)), perd = (va('capes', .3) / sense(.3)) / (va('capes', .95) / sense(.95));
    assert.ok(e(.3) > .95 && e(.95) < .5, `${e(.3)} ${e(.95)}`); assert.ok(Math.abs(perd - .82) < .02, `${perd}`);
});

test('bandes: la melodia de B es destapa sempre al començament d\'una frase seva, i mai a mitges', () => {
    // B: ritme, un respir de 32 cops i cau. La melodia, on digui cada cas
    const B = (trams, mel) => ({ ...canta(plat(trams, 143), mel), genere: 'makina' }), RESPIR = [[64, 1, .6], [32, 0, .6], [352, 1, 1]];
    const fes = (b, fix = 96, mes = {}) => prepara(ambRespir(), b, { des: 60, xoc: 0, nomes: 'bandes', fix, firma: true, dosi: 2, viu: { des: 150, fins: 250 }, atzar: () => .5, repos: { A: REPOS, B: REPOS }, ...mes });
    const surt = p => p.linia.find(e => e.plat === 'B' && e.fes === 'mig' && e.dura).t, marxa = p => p.linia.find(e => e.plat === 'A' && e.fes === 'mig' && e.dura), entra = p => p.linia.find(e => e.fes === 'entra').t;
    const ritme = fes(B(RESPIR, [[64, 32, 0, 10]])); assert.deepEqual([ritme.rutina, surt(ritme), entra(ritme)], ['bandes', -16, -32], 'si només és ritme, com sempre');
    // La melodia comença al 64, amb la frase: surt allà, i els plats, quatre compassos abans
    const frase = fes(B(RESPIR, [[64, 32, 0, 90]])); assert.deepEqual([frase.rutina, surt(frase), entra(frase)], ['bandes', -32, -48]);
    assert.ok(marxa(frase).t + marxa(frase).dura <= -32 + 1e-9, 'els mitjos d\'A ja són fora');
    // I just abans de caure, dos cops sense greus: si no, la caiguda no arriba, només canvia
    for (const p of [ritme, frase]) { const g = p.linia.filter(e => e.plat === 'A' && e.fes === 'baix').at(-1); assert.ok(g.fins === 0 && g.t + g.dura <= -1.9 && g.t >= -2.2, JSON.stringify(g)); }
    // Si els tons no lliguen, vuit compassos de melodia sobre el baix de l'altra, no
    assert.notEqual(fes(B(RESPIR, [[64, 32, 0, 90]]), 96, { xoc: .4 }).rutina, 'bandes');
    // I si no hi ha lloc per entrar abans, tampoc
    assert.notEqual(fes(B([[32, 0, .6], [416, 1, 1]], [[0, 32, 0, 90]]), 32).rutina, 'bandes');
});

test('flota, alhora i bandes: a temps, un sol baix, i cada cosa al seu lloc', () => {
    for (const quina of ['flota', 'alhora', 'bandes']) for (const dosi of [0, 1, 2]) for (const xoc of [0, .3]) {
        const p = prepara(ambRespir(), ambEntrada(), { des: 60, xoc, nomes: quina, firma: true, dosi, viu: { des: 150, fins: 250 }, atzar: () => .5, repos: { A: REPOS, B: REPOS } }), on = `${quina} ${dosi} ${xoc}`;
        assert.equal(p.rutina, quina);
        assert.equal(p.inici < 0, true);
        const x = taula([[GREU, 140], [GREU, 143]]);
        x.ordre({ k: 'ves', d: 0, pos: (p.seu - 48) * 60 / 140 * SR });
        engega(x); x.ordre(linia(p));
        let dos = 0, mitjos = 0, fora = 0, a = 0, calla = 0, buit = 0;
        toca(x, (52 + p.fi) * 60 / 140, () => {
            if (!x.linia) return;
            const t = x.linia.t, cr = Plats.guanyCreuat(x.creuat, x.corba), v = x.c.slice(0, 2).map((c, d) => c.m.vol ** 2 * cr[d] * x.p[d].toca), g = x.c.slice(0, 2).map((c, d) => v[d] * (c.m.baix > .3 && c.m.hp < .3));
            dos = Math.max(dos, Math.min(...g)); mitjos = Math.max(mitjos, Math.min(...x.c.slice(0, 2).map((c, d) => v[d] * (c.m.mig > .4))));
            calla = Math.max(...g) < .02 && t < -.7 ? calla + 128 / SR * 140 / 60 : 0; buit = Math.max(buit, calla);
            if (x.p[0].toca && x.p[1].toca && t > p.inici + 1) { const c = x.compte(x.p[0]) - x.compte(x.p[1]); fora = Math.max(fora, Math.abs(c - Math.round(c)) * 420); }
            if (!a && t >= .5) a = x.p[1].pos / (60 / 143 * SR) - t;
        });
        assert.ok(dos < .05, `${on}: dos greus ${dos}`);
        if (quina === 'bandes') assert.ok(mitjos < .1, `${on}: dos mitjos ${mitjos}`);
        assert.ok(fora < 2, `${on}: ${fora} ms`);
        assert.ok(buit < (quina === 'bandes' ? 1.6 : .2), `${on}: ${buit} cops sense ningú que porti el baix`);
        assert.ok(Math.abs(a - p.meu) < .03, `${on}: B cau al ${a}, i no al ${p.meu}`);
        assert.deepEqual([x.fet, x.p[0].toca, x.p[1].toca, x.creuat, x.p[1].bucle], [1, false, true, 1, null], on);
        assert.deepEqual(['baix', 'mig', 'alt', 'vol', 'hp', 'lp', 'eco', 'rev', 'aire'].map(k => +x.c[1].m[k].toFixed(6)), [.5, .5, .5, 1, 0, 0, 0, 0, 0], on);
    }
});

test('la melodia d\'A flota a sobre del ritme de B: just quan A es queda sense bombo, i s\'acaba on B cau', () => {
    const op = { des: 60, nomes: 'flota', firma: true, viu: { des: 150, fins: 250 }, repos: { A: REPOS, B: REPOS } }, p = prepara(ambRespir(), ambEntrada(), op);
    assert.deepEqual([p.seu, p.meu + p.llarg], [192, 64], JSON.stringify({ ...p, linia: 0 }));
    // Sense melodia al respir no hi ha res que floti; i si els tons no lliguen i B també canta, tampoc
    assert.notEqual(prepara({ ...canta(plat(TEMA), [[192, 64, 0, 10]]), genere: 'makina' }, ambEntrada(), op).rutina, 'flota');
    // Dues veus alhora, mai: si A hi canta, B no hi pot cantar també
    const amb = (x, trams) => ({ ...canta(x, trams), genere: 'makina' }), A = amb(ambRespir(), [[192, 64, 60, 95]]);
    assert.equal(prepara(A, amb(ambEntrada(), [[0, 384, 0, 20]]), op).rutina, 'flota'); assert.notEqual(prepara(A, amb(ambEntrada(), [[0, 384, 42, 20]]), op).rutina, 'flota');
    assert.notEqual(prepara(ambRespir(), { ...canta(plat(TEMA, 143), [[0, 384, 0, 80]]), genere: 'makina' }, { ...op, xoc: 1 }).rutina, 'flota');
});

test('la doble caiguda: totes dues cauen al mateix cop, només si els tons lliguen i no canten alhora', () => {
    const op = { des: 60, nomes: 'alhora', firma: true, viu: { des: 150, fins: 250 }, repos: { A: REPOS, B: REPOS } }, p = prepara(ambRespir(), ambEntrada(), op);
    assert.deepEqual([p.seu, p.meu], [256, 64]);
    assert.notEqual(prepara(ambRespir(), ambEntrada(), { ...op, xoc: .8 }).rutina, 'alhora');
    const canten = x => canta(x, [[0, 384, 90, 40]]);
    assert.notEqual(prepara({ ...canten(plat(TEMA)), genere: 'makina' }, { ...canten(plat(TEMA, 143)), genere: 'makina' }, op).rutina, 'alhora');
});

test('la firma es tria sola entre dues de màkina, no repeteix trucs, i la intensitat es nota', () => {
    const op = { des: 60, repos: { A: REPOS, B: REPOS } };
    assert.ok(prepara(vella('makina'), nova(143, 'makina'), op).firma && !prepara(vella('house'), nova(138, 'house'), op).firma);
    let q = 7;
    const nit = dosi => { let passat = [], trucs = []; const surt = []; for (let i = 0; i < 60; i++) { const p = prepara(vella('makina'), nova(143, 'makina'), { ...op, passat, trucs, dosi, atzar: () => (q = (q * 7919 + 13) % 1009) / 1009 }); surt.push(p); passat = [p.rutina, ...passat]; trucs = [p.trucs, ...trucs]; } return surt; };
    const [suau, fort] = [nit(0), nit(2)];
    for (const n of [suau, fort]) n.forEach((p, i) => { if (!i) return; assert.notEqual(p.rutina, n[i - 1].rutina); for (const t of ['enrere', 'tresets']) assert.ok(!(p.trucs.includes(t) && n[i - 1].trucs.includes(t)), t); });
    const quants = n => n.reduce((k, p) => k + p.trucs.filter(t => t !== 'net' && t !== 'relleu' && t !== 'tall').length, 0);
    assert.ok(quants(fort) > quants(suau) * 1.3, `${quants(suau)} ${quants(fort)}`);
    assert.ok(suau.filter(p => p.rutina === 'capes').every(p => p.trucs.includes('net')), 'precís: capes netes');
    assert.ok(!suau.some(p => p.trucs.includes('enrere')));
});

test('talls de fader: mai no sonen totes dues alhora', () => {
    const p = prepara(vella(), nova(138), { des: 100, nomes: 'talls', repos: { A: REPOS, B: REPOS } }), x = taula([[GREU, 140], [GREU, 138]]);
    x.ordre({ k: 'ves', d: 0, pos: (p.seu - 12) * 60 / 140 * SR }); engega(x); x.ordre(linia(p));
    let cap = 0, totes = 0;
    toca(x, 12, () => { if (!x.linia || x.linia.t < -7.9 || x.linia.t > -.001) return; const [a, b] = x.c.map(c => c.m.vol); totes = Math.max(totes, a * b); cap = Math.max(cap, 1 - a - b); });
    assert.ok(totes === 0 && cap < 1e-9, `${totes} ${cap}`);
});

test('la veu mana: no es barregen dues persones cantant, ni es talla una paraula', () => {
    const B = nova(138), callada = vella(), xerra = { ...canta(vella(), [[0, 500, 95, 40]]), genere: 'trance' }, op = { des: 100, repos: { A: REPOS, B: REPOS } };
    const nota = (de, a, r) => (prepara(de, a, { ...op, atzar: () => 0 }).candidats.find(c => c.rutina === r) || { punts: 0 }).punts;
    const cantaB = canta(plat(TEMA, 138), [[0, 500, 95, 40]]);
    assert.ok(nota(xerra, { ...cantaB, genere: 'trance' }, 'blend') < .5 * nota(callada, { ...cantaB, genere: 'trance' }, 'blend'));
    assert.equal(nota(xerra, B, 'veu'), 0, 'a sobre d\'algú que canta no s\'hi posa cap altra frase');
    assert.ok(nota(callada, B, 'veu') > 0);
});

test('es tria pel gènere, no es repeteix, i entre dos mons hi ha un pont', () => {
    const op = { des: 100, repos: { A: REPOS, B: REPOS } }, compta = (g, h, bpm = 138) => { const n = {}; for (let i = 0; i < 60; i++) { const p = prepara(vella(g), nova(bpm, h), { ...op, atzar: () => (i + .5) / 60 }), k = mena(p.rutina); n[k] = (n[k] || 0) + 1; } return n; };
    const house = compta('house', 'house'), rock = compta('rock', 'rock'), makina = compta('makina', 'makina');
    assert.ok(['blend', 'doble', 'capes', 'bandes', 'flota'].reduce((t, r) => t + (house[r] || 0), 0) > 45 && !house.rescat && !house.talls, JSON.stringify(house));
    assert.ok(rock.rescat > 40, JSON.stringify(rock));
    assert.ok(['capes', 'respir', 'flota', 'alhora', 'bandes'].reduce((t, r) => t + (makina[r] || 0), 0) > 35 && !makina.rescat, JSON.stringify(makina));
    const pont = compta('house', 'pop');
    assert.ok(!pont.doble && prepara(vella('house'), nova(138, 'pop'), op).pont);
    // Una nit sencera: mai dos cops seguits la mateixa
    let passat = [], q = 7;
    for (let i = 0; i < 80; i++) { q = (q * 7919 + 13) % 1009; const p = prepara(vella(), nova(i % 9 ? 138 : 100), { ...op, passat, atzar: () => q / 1009 }); assert.notEqual(p.rutina, passat[0], `${i}`); passat = [p.rutina, ...passat]; }
    assert.ok(new Set(passat.map(mena)).size >= 5, [...new Set(passat)].join());
});

test('una gravació que ensopega no s\'hi va gaire estona junts', () => {
    const op = { des: 100, atzar: () => 0, repos: { A: REPOS, B: REPOS } }, nota = b => prepara(vella(), b, op).candidats.find(c => c.rutina === 'blend').punts;
    const B = nova(138), per = 60 / 138, tall = salt => ({ ...B, mapa: [0, 24, 48, 72, 96, 120].map((c, i) => [c * per + i * salt, c, per]) });
    assert.ok(nota(tall(0)) === nota(B) && nota(tall(.05)) < nota(B) * .5);
});

test('una mica lluny de tempo: A s\'hi acosta abans, i B s\'estira menys', () => {
    const p = prepara(vella('house'), nova(128, 'house'), { des: 100, nomes: 'blend', repos: { A: REPOS, B: REPOS } }), r = p.linia.find(e => e.fes === 'rampa');
    assert.ok(r && r.v < 1 && Math.abs(140 * r.v / 128 - 1.06) < 1e-9, JSON.stringify(r));
    assert.ok(r.t + r.dura <= -4 && p.inici === r.t);
    assert.ok(!prepara(vella('house'), nova(134, 'house'), { des: 100, nomes: 'blend', repos: { A: REPOS, B: REPOS } }).linia.some(e => e.fes === 'rampa'));
    assert.equal(prepara(vella('rock'), nova(128, 'rock'), { des: 100, repos: { A: REPOS, B: REPOS } }).junts, false, 'el rock no s\'estira tant');
});

test('la que entra cau ja al seu tempo, no més lenta: puja la que se\'n va, abans', () => {
    const op = { des: 100, firma: true, repos: { A: REPOS, B: REPOS } }, acaba = (p, vel = 1) => { const r = p.linia.filter(e => e.fes === 'rampa').sort((x, y) => x.t - y.t).at(-1); return { r, v: r ? r.v : vel }; };
    let mirades = 0;
    for (const nomes of ['flota', 'blend', 'capes', 'respir', 'redoble', 'bandes']) for (const bpm of [142.2, 145]) for (const dosi of [0, 1, 2]) {
        const p = prepara(vella(), nova(bpm), { ...op, nomes, dosi });
        if (p.rutina !== nomes || !p.junts) continue;
        const { r, v } = acaba(p), cau = nomes === 'blend' ? p.baix : 0;
        assert.ok(r && 140 * v / bpm > .999, `${nomes} a ${bpm}, dosi ${dosi}: B hi va al ${(100 * 140 * v / bpm).toFixed(1)} %`);
        assert.ok(r.t + r.dura <= cau + 1e-9 && r.dura >= 8 && p.seu + r.t > 100, JSON.stringify(r));
        mirades++;
    }
    assert.ok(mirades >= 20, `${mirades}`);
    // Si la nova és més lenta, res a pujar; i la que se'n va no passa mai d'un 7 % de com es va gravar
    assert.ok(!prepara(vella(), nova(137), { ...op, nomes: 'capes', dosi: 1 }).linia.some(e => e.fes === 'rampa'));
    const { v } = acaba(prepara(vella(), nova(152), { ...op, vel: 1.05, nomes: 'capes', dosi: 1 }), 1.05);
    assert.ok(v <= 1.07 + 1e-9, `${v}`);
});

test('un canvi net: al final d\'una frase, i la nova ja amb bombo', () => {
    const p = talla(plat(TEMA), plat([[64, 0, .2], ...TEMA], 100), { des: 100 });
    assert.deepEqual([p.seu % 32, p.meu], [0, 96], JSON.stringify(p));     // al 64 ja hi ha bombo, però encara va a mig gas
    assert.ok(p.seu >= 384);
});

// ---- Els efectes
const uns = (x, d, v) => x.ordre({ k: 'mandos', d, v, creuat: x.creuat, fix: {} });
const rms = (x, a, b) => { let s = 0; a = Math.round(a); b = Math.round(b); for (let i = a; i < b; i++) s += x[i] ** 2; return Math.sqrt(s / (b - a)); };

test('l\'eco va d\'un costat a l\'altre, cada mig cop', () => {
    const so = new Float32Array(SR * 6); for (let i = 0; i < 400; i++) so[SR + i] = .5 * Math.sin(i / 400 * Math.PI) * Math.sin(i * .3);
    const x = taula([[so, 120]]), o = Array.from({ length: 5 }, () => [new Float32Array(128), new Float32Array(128)]), E = [], D = [];
    uns(x, 0, { eco: .8, pong: 1, ecoT: .5 });
    engega(x);
    for (let i = 0; i < SR * 3 / 128; i++) { x.omple(o, 128); E.push(...o[4][0]); D.push(...o[4][1]); }
    const a = k => { const i = SR + Math.round(k * SR / 4); return [rms(E, i, i + 500), rms(D, i, i + 500)]; };      // mig cop a 120 = un quart de segon
    const [e1, d1] = a(1), [e2, d2] = a(2);
    assert.ok(e1 > .02 && d1 < e1 / 20, `primer, a l'esquerra: ${e1} ${d1}`);
    assert.ok(d2 > .01 && e2 < d2 / 20, `segon, a la dreta: ${e2} ${d2}`);
});

test('la veu al costat: el que hi ha al mig hi va, el baix es queda, i en tornar no en queda res', () => {
    const so = [sinus(700, 6), sinus(60, 6)].reduce((a, b) => a.map((v, i) => (v + b[i]) / 2));
    const passa = costat => {
        const x = taula([[so, 120]]), o = Array.from({ length: 5 }, () => [new Float32Array(128), new Float32Array(128)]), E = [], D = [];
        uns(x, 0, { costat }); engega(x);
        for (let i = 0; i < SR * 3 / 128; i++) { if (i === Math.round(SR * 2 / 128)) uns(x, 0, { costat: 0 }); x.omple(o, 128); E.push(...o[4][0]); D.push(...o[4][1]); }
        const q = (s, hz, a) => { let c = 0, n = 0; for (let i = 0; i < SR / 2; i++) { c += s[a + i] * Math.cos(2 * Math.PI * hz * i / SR); n += s[a + i] * Math.sin(2 * Math.PI * hz * i / SR); } return Math.hypot(c, n) / (SR / 4); };
        return { veu: [q(E, 700, SR), q(D, 700, SR)], baix: [q(E, 60, SR), q(D, 60, SR)], E, D };
    };
    const mig = passa(0), esq = passa(-1), dre = passa(1);
    assert.ok(esq.veu[1] < esq.veu[0] / 15 && esq.veu[0] > mig.veu[0] * 1.2, `a l'esquerra: ${esq.veu} contra ${mig.veu}`);
    assert.ok(dre.veu[0] < dre.veu[1] / 15, `a la dreta: ${dre.veu}`);
    for (const x of [esq, dre]) for (const k of [0, 1]) assert.ok(Math.abs(x.baix[k] / mig.baix[k] - 1) < .12, `el baix no es mou: ${x.baix} ${mig.baix}`);
    for (let i = Math.round(SR * 2.5); i < SR * 3; i += 7) assert.ok(Math.abs(esq.E[i] - mig.E[i]) < 1e-4 && Math.abs(esq.D[i] - mig.D[i]) < 1e-4);
});

test('la sala: la cançó es talla i en queda la cua, que s\'apaga sola i no porta greus', () => {
    const cua = hz => {
        const x = taula([[sinus(hz, 12), 120]]);
        uns(x, 0, { rev: .9 }); engega(x); toca(x, 2);
        uns(x, 0, { rev: 0, vol: 0 }); toca(x, .1);
        const { sala } = toca(x, 5);
        return [rms(sala, 0, SR * .3), rms(sala, SR * 2, SR * 2.3), rms(sala, SR * 4.6, SR * 4.9)];
    };
    const [a, b, c] = cua(700), [greu] = cua(50);
    assert.ok(a > .02 && b < a / 4 && c < a / 60, `${a} ${b} ${c}`);
    assert.ok(greu < a / 5, `${greu}`);
});

test('el vent puja i no fa res quan és a zero', () => {
    const x = taula([[new Float32Array(SR * 20), 120]]);
    engega(x); assert.equal(pic(toca(x, 1).sala), 0);
    const n = [.3, .6, 1].map(v => { uns(x, 0, { aire: v }); toca(x, .3); return rms(toca(x, .5).sala, 0, SR * .4); });
    assert.ok(n[0] > 0 && n[1] > 2 * n[0] && n[2] > 2 * n[1] && n[2] < .2, n.join(' '));
    uns(x, 0, { aire: 0 }); toca(x, .5);
    assert.equal(pic(toca(x, .5).sala), 0);
});

test('el disc enrere: fa marxa enrere, s\'atura, i l\'altra ni se n\'adona', () => {
    const x = taula([[clics(120, 60), 120], [clics(126, 60), 126]]);
    engega(x, .5); toca(x, 4);
    x.ordre({ k: 'linia', id: 3, ref: 0, seu: 16, fi: 12, linia: [{ t: -4, d: 1, fes: 'entra', cop: 0, junts: true }, { t: 0, d: 0, fes: 'enrere', dura: 1.5 }] });
    let min = 0, abans = null, fora = 0;
    toca(x, 11, () => { min = Math.min(min, x.p[0].v); if (x.linia && x.linia.t > .1) { const c = x.compte(x.p[1]) - x.linia.t; if (abans !== null) fora = Math.max(fora, Math.abs(c - abans)); abans = c; } });
    assert.ok(min < -3, `${min}`);
    assert.ok(!x.p[0].toca && x.p[1].toca && x.fet === 3);
    assert.ok(fora < .002, `el pols segueix amb B: ${fora} cops`);
});

test('una rampa de tempo: arriba on ha d\'arribar, no canvia de to i B hi va enganxada', () => {
    const x = taula([[sinus(440, 60), 120], [clics(128, 60), 128]]);
    engega(x, 0); toca(x, 1);
    x.ordre({ k: 'linia', id: 4, ref: 0, seu: 40, fi: 8, linia: [{ t: -32, d: 0, fes: 'rampa', v: 1.04, dura: 24 }, { t: -4, d: 1, fes: 'entra', cop: 0, junts: true, clau: true }] });
    const { A } = toca(x, 16);
    assert.ok(Math.abs(x.p[0].vel - 1.04) < 1e-6);
    assert.ok(Math.abs(nota(A.subarray(SR * 13, SR * 15)) - 440) < 1.5, `${nota(A.subarray(SR * 13, SR * 15))}`);
    toca(x, 5);
    const c = x.compte(x.p[0]) - x.compte(x.p[1]);
    assert.ok(Math.abs(c - Math.round(c)) < .003, `${c}`);
});

test('davant del dubte, la mescla neta: sense un ritme claríssim no hi ha floritures', () => {
    const { seguretat } = req('../dj-rutines.js'), A = vella('makina'), B = nova(143, 'makina'), op = { des: 60, repos: { A: REPOS, B: REPOS }, firma: true, dosi: 2 };
    assert.ok(seguretat(A, B) > .95);
    const dubtosa = { ...A, confianca: .5 }, balla = { ...A, mapa: [[0, 0, 60 / 140], [60, 140, 60 / 137], [90, 208.5, 60 / 140]] };
    assert.ok(seguretat(dubtosa, B) < .6 && seguretat(A, { ...B, confianca: .5 }) < .6, 'la pitjor de les dues mana');
    assert.ok(seguretat(balla, B) < .85, `una graella que balla: ${seguretat(balla, B)}`);
    let q = 3; const atzar = () => (q = (q * 7919 + 13) % 1009) / 1009;
    for (const x of [dubtosa, { ...balla, confianca: .7 }]) for (let i = 0; i < 40; i++) {
        const p = prepara(x, B, { ...op, atzar });
        assert.ok(['blend', 'rescat'].includes(mena(p.rutina)) && !p.trucs.length, `${p.rutina} ${p.trucs}`);
    }
});

test('les floritures, comptades: després d\'una mescla amb trucs, en ve una de neta', () => {
    let q = 5; const atzar = () => (q = (q * 7919 + 13) % 1009) / 1009, neta = p => !p.trucs.some(t => !['net', 'relleu', 'tall'].includes(t));
    for (const dosi of [0, 1, 2]) {
        let passat = [], trucs = [], seguides = 0, max = 0, amb = 0;
        for (let i = 0; i < 80; i++) {
            const p = prepara(vella('makina'), nova(143, 'makina'), { des: 60, repos: { A: REPOS, B: REPOS }, firma: true, dosi, passat, trucs, atzar });
            seguides = neta(p) ? 0 : seguides + 1; max = Math.max(max, seguides); amb += !neta(p);
            passat = [p.rutina, ...passat].slice(0, 8); trucs = [p.trucs, ...trucs].slice(0, 4);
        }
        assert.ok(max <= (dosi === 2 ? 2 : 1), `${dosi}: ${max} seguides`);
        assert.ok(amb / 80 <= [.2, .4, .7][dosi], `${dosi}: ${amb} de 80`);
    }
});

test('si els tempos no s\'hi acosten, cap rutina que els hagi de portar junts', () => {
    for (const [de, a] of [[169, 143], [120, 143]]) for (const firma of [true, false]) for (const q of [.02, .2, .4, .6, .8, .98]) {
        const A = vella('makina'), B = { ...canta(plat([...TEMA.slice(0, 3), [64, 0, .7], [256, 1, 1], [64, 1, .5]], a), [[192, 64, 0, 80]]), genere: 'makina' };
        const p = prepara(A, B, { vel: de / 140, des: 60, firma, dosi: 1, viu: { des: 150, fins: 250 }, atzar: () => q, repos: { A: REPOS, B: REPOS } });
        assert.equal(p.junts, false, `${de} i ${a}: ${p.rutina}`); assert.equal(p.tempo, null);
    }
});

// ---- Els bots i els pous: el que pot esguerrar una sessió sencera
/** Ones de mentida: per a cada tros [cops, bombo, ple, aguts]. */
function ambOnes(trams, bpm = 150) {
    const x = plat(trams.map(([n, b, e]) => [n, b, e]), bpm), n = Math.ceil(x.durada * 100), o = new Uint8Array(n * 3), ag = trams.flatMap(([k, , , g]) => Array(k).fill(g));
    for (let i = 0; i < n; i++) { const c = Math.min(ag.length - 1, Math.floor(i / 100 * bpm / 60)); o[i * 3] = 180; o[i * 3 + 1] = 120; o[i * 3 + 2] = Math.round(200 * ag[c]); }
    return { ...x, ondes: o };
}
// Com «Back Order»: bombo des del primer segon, però sense plats fins al cop 96
const PELADA = [[96, 1, .8, .05], [160, 1, 1, 1], [32, 0, .1, .1], [160, 1, 1, 1], [64, 1, .6, .6]];

test('una entrada de bombo pelat no és mai una caiguda', () => {
    const x = ambOnes(PELADA), m = mira(x);
    assert.ok(plena(m, 32) < PLENA && plena(m, 96) >= PLENA);
    assert.ok(!cues(x).gota || cues(x).gota.cop >= 96, JSON.stringify(cues(x).gota));
});

test('cap barreja no deixa sonant sola una cançó que encara és buida', () => {
    for (let k = 0; k < 40; k++) {
        const de = ambOnes(PELADA), a = ambOnes(PELADA), p = prepara(de, a, { des: 100, dosi: 2, firma: true, viu: { des: 224, fins: 300 }, passat: [], atzar: () => (k * .137) % 1, repos: { A: REPOS, B: REPOS } });
        const m = mira(a), sola = p.meu + p.llarg;
        assert.ok(plena(m, Math.round(sola)) >= PLENA, p.nom + ' ' + JSON.stringify([p.meu, p.llarg]));
    }
});

test('ni en entrar ni en sortir no se sent cap pou: el d\'aviat pesa més que el de lluny, i A no el travessa', () => {
    const op = { des: 60, firma: true, dosi: 2, viu: { des: 150, fins: 250 }, atzar: () => .5, repos: { A: REPOS, B: REPOS } };
    // B té dos pous, tots dos amb bombo pelat: un de seguida, i l'altre quan ja se n'haurà pogut sortir
    const B = ambOnes([[32, 1, .5, 1], [80, 1, 1, 1], [32, 1, .1, .1], [192, 1, 1, 1], [32, 1, .1, .1], [160, 1, 1, 1]]);
    assert.ok(cues(B, true).gota.cop >= 144, `la gota, després del primer pou: ${cues(B, true).gota.cop}`);
    const p = req('../dj-rutines.js').planifica(plat(TEMA), B, { des: 100, viu: { des: 180, fins: 260 } });
    assert.ok(p.meu + p.llarg >= 143, `la mescla llarga s'acaba al ${p.meu + p.llarg}`);
    // Un pou cada dos minuts, i un de tan a prop que no hi ha temps de sortir-ne: es cau passat aquest, encara que després n'hi hagi un altre
    const C = ambOnes([[32, 1, .5, 1], [96, 1, .7, .7], [32, 0, .05, .1], [160, 1, 1, 1], [32, 0, .05, .1], [160, 1, 1, 1]]), r = req('../dj-rutines.js').planifica(plat(TEMA), C, { des: 100, viu: { des: 180, fins: 260 } });
    assert.ok(r.meu + r.llarg >= 160, `amb dos pous, s'acaba al ${r.meu + r.llarg}`);
    // El respir d'A sense res a dins: cauen totes dues alhora, però abans hi hauria un forat
    const muda = { ...canta(plat([[32, 1, .5], [32, 1, .7], [128, 1, 1], [64, 0, .1], [128, 1, 1], [64, 1, .5]]), [[64, 128, 0, 30]]), genere: 'makina' };
    assert.equal(prepara(ambRespir(), ambEntrada(), { ...op, nomes: 'alhora' }).rutina, 'alhora');
    assert.notEqual(prepara(muda, ambEntrada(), { ...op, nomes: 'alhora' }).rutina, 'alhora');
    // Capes: la base és d'A fins a l'últim cop, i no s'acaba quatre compassos abans
    const curta = llarg => prepara({ ...canta(plat([[32, 1, .5], [32, 1, .7], [llarg, 1, 1], [64, 0, .4], [256, 1, 1]]), []), genere: 'makina' }, ambEntrada(), { ...op, nomes: 'capes', viu: { des: 190, fins: 194 } });
    assert.equal(curta(160).rutina, 'capes');
    const avancada = curta(112); assert.ok(avancada.rutina !== 'capes' || avancada.seu <= 176, `el bombo d'A marxa al 176, i en surt al ${avancada.seu}`);
});

test('una pausa que s\'apaga i torna, i s\'apaga i torna, també és un pou; el silenci just abans de caure, no', () => {
    const mut = ambOnes([[160, 1, 1, 1], [32, 0, .8, .6], [8, 0, .6, .6], [9, 0, .03, .05], [8, 0, .6, .6], [7, 0, .03, .05], [128, 1, 1, 1]]), f = forats(mut);
    assert.ok(f.length === 1 && f[0].cop >= 184 && f[0].cop <= 200 && f[0].cop + f[0].llarg >= 216, JSON.stringify(f));
    assert.deepEqual(forats(ambOnes([[160, 1, 1, 1], [28, 0, .8, .6], [4, 0, .02, .02], [128, 1, 1, 1]])), []);
});
test('els pous d\'una cançó: el tros que s\'enfonsa sí, el respir amb melodia no', () => {
    const pous = forats(ambOnes([[160, 1, 1, 1], [32, 0, .1, .1], [160, 1, 1, 1], [64, 0, .5, .7], [128, 1, 1, 1]]));
    assert.deepEqual(pous.map(f => [f.cop, f.llarg]), [[160, 32]]);
});

test('cap cançó no s\'espera al final: se\'n surt on s\'acaba una part forta, i mai passats tres minuts i escaig', () => {
    const CLUB = ESTADA[1];
    // Cinc minuts a 128: pista fins al cop 352 (2:45), respir, i una altra pista
    const x = plat([[32, 1, .5], [320, 1, 1], [32, 0, .4], [256, 1, 1], [64, 1, .5]], 128), s = c => c * 60 / 128;
    const v = sortida(x, 0, CLUB);
    assert.ok(v.des <= 352 && v.fins >= 352 && v.fins - v.des <= 64, JSON.stringify(v));
    for (const entrat of [0, 64, 130]) {
        const w = sortida(x, entrat, CLUB);
        assert.ok(s(w.fins - Math.max(entrat, 0)) <= CLUB[1] + 15.1 && w.des < w.fins, JSON.stringify([entrat, w]));
    }
    // I una de curta en deixa sempre un tros per barrejar-hi
    const curta = plat([[32, 1, .5], [192, 1, 1], [32, 1, .5]], 128), c = sortida(curta, 0, CLUB);
    assert.ok(c.des >= 32 && c.fins <= 256 - 24, JSON.stringify(c));
});

test('precís i club, sense mínim ni màxim rígids: si la part forta s\'acaba una mica abans o després, mana la música', () => {
    const s = c => c * 60 / 128;
    // Una part forta que s'acaba al cop `c`, i l'altra molt lluny
    const surt = (c, dosi) => { const w = sortida(plat([[c, 1, 1], [32, 0, .4], [900, 1, 1]], 128), 0, ESTADA[dosi]); return [w.des, w.fins]; };
    for (const [dosi, cops] of [[0, [384, 576]], [1, [256, 416]]]) for (const c of cops) {
        const [min, max] = ESTADA[dosi]; assert.ok(s(c) < min || s(c) > max, 'fora del temps del mode');
        assert.deepEqual(surt(c, dosi), [c - 32, c], `${dosi}: s'acaba als ${s(c)} s`);
    }
    // Massa aviat o massa tard, no: el mode s'ha de notar. I festival, sempre dins del seu temps
    for (const [dosi, c] of [[0, 256], [0, 704], [1, 192], [1, 512], [2, 160], [2, 288]]) { const [min, max] = ESTADA[dosi], [x, z] = surt(c, dosi); assert.ok(s(x) >= min - 1 && s(z) <= max + 1, `${dosi}: ${s(x)} ${s(z)}`); }
    // I si n'hi ha una dins del temps del mode, aquella, encara que n'hi hagi una altra a tocar
    const w = sortida(plat([[384, 1, 1], [16, 0, .4], [48, 1, 1], [32, 0, .4], [900, 1, 1]], 128), 0, ESTADA[0]); assert.ok(w.des <= 448 && w.fins >= 448, JSON.stringify(w));
});

test('cada intensitat deixa sonar els temes el seu temps: precís, més de tres minuts; club, entre dos i tres; festival, menys de dos', () => {
    const { prepara: escriu } = req('../dj-rutines.js'), s = c => c * 60 / 128;
    assert.ok(ESTADA[0][0] >= 180 && ESTADA[1][0] >= 120 && ESTADA[1][1] <= 180 && ESTADA[2][0] >= 75 && ESTADA[2][1] <= 120, JSON.stringify(ESTADA));
    // S'enfonsa al minut: abans se'n sortia als trenta segons
    const A = ambOnes([[32, 1, 1, 1], [96, 1, 1, 1], [32, 0, .1, .1], [640, 1, 1, 1]], 128), B = ambOnes([[32, 1, .5, 1], [600, 1, 1, 1]], 128);
    for (const dosi of [0, 1, 2]) for (let k = 0; k < 6; k++) {
        const [min, max] = ESTADA[dosi], p = escriu(A, B, { des: 8, viu: sortida(A, 0, ESTADA[dosi]), firma: true, dosi, atzar: () => (k * .17) % 1, repos: { A: REPOS, B: REPOS } });
        assert.ok(s(p.seu) >= min - 16 && s(p.seu) <= max + 16, `${dosi} ${p.rutina}: ${s(p.seu).toFixed(0)} s`);
    }
    // De quatre minuts: per bona que sigui la gota del mig, s'hi entra per la que deixa temps
    const C = ambOnes([[32, 1, .5, 1], [32, 0, .5, .7], [160, 1, .9, .9], [32, 0, .5, .7], [256, 1, 1, 1]], 128);
    for (const [min] of ESTADA) { const g = cues(C, min).gota.cop; assert.ok(g <= 32 || s(mira(C).fi - g) >= min + 20, `per sonar ${min} s, entra al cop ${g}`); }
    // Una que no arriba als tres minuts també es pot punxar a precís: d'on comença, no li falta res
    const curta = plat([[32, 1, .5], [288, 1, 1]], 140); assert.equal(falta(curta, mira(curta).i0, ESTADA[0][0]), 0); assert.ok(falta(curta, 128, ESTADA[0][0]) > 30);
    // I si es canvia d'intensitat a mitja sessió, el lloc bo es torna a buscar
    assert.ok(desDOn(C, 0, ESTADA[0][0]) === 0 && marques({ ...C, memo: {} }, ESTADA[2][0]).gota.cop >= 0);
    const D = { ...C, memo: {} }; assert.ok(marques(D, 88) === marques(D, 88) && marques(D, 88) !== marques(D, 185));
});

test('sonant-ne només un tros, el DJ busca el millor, no el primer; si el primer ja és dels bons, no es mou', () => {
    const FESTIVAL = ESTADA[2][0], seg = (x, c) => (c - mira(x).i0) * 60 / x.bpm;
    // Tot comença a mig gas, i el que tothom en recorda ve passada la meitat
    const tard = plat([[32, 1, .3], [160, 1, .55], [16, 0, .3], [256, 1, 1], [32, 1, .3]], 128), g = cues(tard, FESTIVAL).gota.cop;
    assert.ok(g >= 192 && g <= 224, `cau al cop ${g}, on ja va plena`);
    const surt = sortida(tard, g, ESTADA[2]); assert.ok(seg(tard, surt.fins) - seg(tard, g) >= FESTIVAL - 1, 'i hi té temps de sonar');
    // Amb una primera part que ja és prou plena per caure-hi: FESTIVAL se'n va a la bona, i PRECÍS, que la deixa sonar sencera, comença pel principi
    const dues = plat([[32, 1, .3], [160, 1, .75], [16, 0, .3], [256, 1, 1], [32, 1, .3]], 128);
    assert.deepEqual([cues(dues, ESTADA[0][0]).gota.cop, cues(dues, FESTIVAL).gota.cop], [32, 208]);
    // Igual de plena tota l'estona: la primera gota ja és bona
    const igual = plat([[32, 1, .4], [512, 1, 1], [32, 1, .4]], 128); assert.equal(cues(igual, FESTIVAL).gota.cop, 32);
    // I mai tan tard que no li quedi estona
    const final = plat([[32, 1, .4], [320, 1, .7], [96, 1, 1]], 128), f = cues(final, FESTIVAL).gota.cop; assert.ok(falta(final, f, FESTIVAL) <= 10, `cop ${f}`);
});

const provaRedoble = (a, b, opcions = {}) => prepara(a, b, {
    des: 80, viu: { des: 128, fins: 160 }, nomes: 'redoble', atzar: () => .5,
    repos: { A: REPOS, B: REPOS }, ...opcions,
});
const rodaDe = p => p.linia.find(e => e.plat === 'A' && e.fes === 'bucle' && e.temps);
const pista = () => plat([[384, 1, 1]], 120);

test('redoble: si el primer cop és buit, prim o cantat, busca una altra volta dins la finestra', () => {
    for (const cas of ['buit', 'prim', 'veu', 'segon']) {
        const a = canta(pista(), cas === 'veu' ? [[112, 1, 98, 90]] : []);
        if (cas === 'buit') a.forca[112] = 0;
        if (cas === 'prim') a.forca[112] = 128 + 9;
        if (cas === 'segon') a.forca[113] = 0;
        const p = provaRedoble(a, pista());
        assert.equal(p.rutina, 'redoble', cas);
        assert.ok(p.seu >= 128 && p.seu <= 160);
        assert.notEqual(rodaDe(p).cop, 112, cas);
    }
});

test('redoble: amb la veu enganxada busca quatre compassos més nets, mai s\'escurça, i si no hi ha lloc el descarta', () => {
    const a = canta(pista(), [[112, 4, 95, 90], [128, 12, 95, 90]]);
    const p = provaRedoble(a, pista(), { viu: { des: 128, fins: 144 } });
    assert.equal(p.rutina, 'redoble');
    assert.equal(rodaDe(p).t, -16);
    assert.equal(rodaDe(p).cop, 120);
    const veu = canta(pista(), [[90, 90, 95, 90]]);
    for (const ara of [false, true]) assert.notEqual(provaRedoble(veu, pista(), { ara, des: 100 }).rutina, 'redoble');
});

test('redoble: si a B li falta el primer bombo, prova una altra caiguda i respecta un cue manual', () => {
    const b = pista();
    b.forca[0] = 100;
    const p = provaRedoble(pista(), b);
    assert.equal(p.rutina, 'redoble');
    assert.ok(p.meu > 0 && p.meu % 16 === 0);
    const fix = provaRedoble(pista(), b, { fix: 0 });
    assert.equal(fix.meu, 0);
    assert.notEqual(fix.rutina, 'redoble');
});

test('redoble: al plat, la volta arriba a la caiguda sense desplaçar el primer atac de B', () => {
    const a = canta(pista(), [[112, 4, 95, 90], [128, 12, 95, 90]]);
    const p = provaRedoble(a, pista(), { viu: { des: 128, fins: 144 }, fix: 32 });
    assert.equal(p.rutina, 'redoble');
    assert.deepEqual(p.linia.filter(e => e.fes === 'bucle').map(e => e.temps), [4, 2, 1, .5, .25, .125]);
    const so = clics(120, 90), x = taula([[so, 120], [so, 120]]);
    x.ordre({ k: 'ves', d: 0, pos: (p.seu - 20) * SR / 2 });
    engega(x); x.ordre(linia(p));
    const { A, sala } = toca(x, 12), zero = 10 * SR;
    // Un clic per volta fins a l'última corxera de la subdivisió.
    for (const t of [-16, -14, -12, -10, -8, -7, -6, -5, -4, -3, -2, -1.5, -1, -.75, -.5, -.25, -.125]) {
        const i = zero + t * SR / 2;
        assert.ok(pic(A.subarray(i - 96, i + 384)) > .1, 'falta el cop ' + t);
    }
    const atac = on(sala, .2, zero - 480)[0];
    assert.ok(Math.abs(atac - zero) < SR * .005, 'desfasament en mostres: ' + (atac - zero));
});

test('redoble: un compàs de bombo pelat no queda amagat en una bona mitjana de vuit compassos', () => {
    const b = pista();
    b.aguts = new Uint8Array(384).fill(100);
    b.aguts.fill(0, 0, 4);
    assert.equal(cues(b).gota.cop, 0);
    const p = provaRedoble(pista(), b);
    assert.equal(p.rutina, 'redoble');
    assert.ok(p.meu >= 16);
});
