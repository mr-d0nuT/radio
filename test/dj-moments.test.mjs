// DJ, els moments: el que fa posar la pell de gallina. Es toca de debò i es mira el so que en queda.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const { nucliPlats } = req('../dj-motor.js');
const Plats = nucliPlats(), SR = 48000, PER = SR / 2;                    // a 120, un cop és mig segon

const sinus = (hz, s, g = .4) => new Float32Array(SR * s).map((_, i) => g * Math.sin(2 * Math.PI * hz * i / SR));
function taula(cancons) {
    const x = new Plats(SR);
    cancons.forEach(([so, bpm], d) => x.ordre({ k: 'carrega', d, canals: [so], bpm, primer: 0 }));
    return x;
}
function toca(x, s) {
    const n = Math.round(s * SR / 128), o = Array.from({ length: 5 }, () => [new Float32Array(128), new Float32Array(128)]), sala = new Float32Array(n * 128);
    for (let i = 0; i < n; i++) { x.omple(o, 128); sala.set(o[4][0], i * 128); }
    return sala;
}
const engega = (x, creuat = 0) => { x.creuat = creuat; x.ordre({ k: 'toca', d: 0, on: true }); };
const pas = x => { let m = 0; for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; };
const nota = x => { let k = 0, a = -1, b = -1; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) { const t = i - x[i] / (x[i] - x[i - 1]); if (a < 0) a = t; b = t; k++; } return (k - 1) / (b - a) * SR; };
const forca = x => Math.sqrt(x.reduce((n, v) => n + v * v, 0) / x.length);

test('el to puja i el pols no es mou', () => {
    const x = taula([[sinus(440, 30), 120]]);
    engega(x); toca(x, 1);
    const abans = x.p[0].pos;
    x.ordre({ k: 'mandos', d: 0, v: { to: 1 }, fix: {} });
    toca(x, .5);
    const so = toca(x, 4);
    assert.ok(Math.abs(nota(so) - 440 * 2 ** (1 / 12)) < 1.5, `${nota(so)}`);
    assert.ok(Math.abs(x.p[0].pos - abans - 4.5 * SR) < 200, 'la cançó va per on aniria');
    assert.ok(pas(so) < .06, `sense clics: ${pas(so)}`);
    // I amb la cançó estirada i el to bloquejat, el semitò es compta des del seu to
    x.ordre({ k: 'vel', d: 0, v: 1.05 }); x.ordre({ k: 'clau', d: 0, on: true });
    toca(x, 1);
    const n = nota(toca(x, 4)); assert.ok(Math.abs(n - 440 * 2 ** (1 / 12)) < 1.5, `${n}`);
});

test('una volta que s\'enfila: cada cop més aguda, a temps, i callada quan se li acaba el tros', () => {
    const x = taula([[sinus(300, 30), 120]]);
    engega(x); toca(x, 4);
    x.ordre({ k: 'linia', id: 1, ref: 0, seu: 12, fi: 6, linia: [{ t: -3, d: 0, fes: 'bucle', cop: 9, temps: .5 }, { t: 0, d: 0, fes: 'to', val: 12 }, { t: 5, d: 0, fes: 'to', val: 0 }, { t: 5, d: 0, fes: 'bucle', temps: 0 }] });
    toca(x, 2);
    const so = toca(x, 2), mig = PER / 2;
    // Mig cop: sona el doble d'agut durant la meitat, i la resta calla
    for (const k of [1, 2, 5]) {
        const dins = so.subarray(k * mig + 600, k * mig + mig / 2 - 600), fora = so.subarray(k * mig + mig / 2 + 900, (k + 1) * mig - 600);
        assert.ok(Math.abs(nota(dins) - 600) < 6, `${nota(dins)}`); assert.ok(forca(fora) < .01 && forca(dins) > .25, `${forca(dins)} ${forca(fora)}`);
    }
    assert.ok(pas(so) < .12, `sense clics: ${pas(so)}`);
    toca(x, 1); assert.equal(x.p[0].bucle, null); assert.equal(x.c[0].m.to, 0);
});

test('respira amb el bombo de l\'altra: s\'aparta a cada cop i torna, i sola no fa res', () => {
    const x = taula([[sinus(500, 30), 120], [new Float32Array(SR * 30), 120]]);
    engega(x, .5); x.ordre({ k: 'toca', d: 1, on: true });
    x.ordre({ k: 'mandos', d: 0, v: { bomba: .6 }, fix: {} });
    toca(x, 2);
    const so = toca(x, 2);
    const fase = f => { let m = 0; const p0 = x.p[1].pos - so.length; for (let k = Math.ceil(p0 / PER); (k + f) * PER + 480 < x.p[1].pos; k++) m = Math.max(m, forca(so.subarray(Math.round((k + f) * PER - p0), Math.round((k + f) * PER - p0) + 480))); return m; };
    assert.ok(fase(.02) < fase(.7) * .55, `${fase(.02)} ${fase(.7)}`); assert.ok(Math.abs(fase(.7) - .4 / Math.SQRT2) < .01, `${fase(.7)}`);
    assert.ok(pas(so) < .06, `${pas(so)}`);
    x.ordre({ k: 'toca', d: 1, on: false }); toca(x, .5);
    assert.ok(Math.abs(forca(toca(x, 1)) - .4 / Math.SQRT2) < .01, 'sense l\'altra, sencera');
});

test('la nota congelada: aguanta tant com es vol sense créixer, i en deixar-la s\'apaga', () => {
    const x = taula([[sinus(600, 30), 120]]);
    engega(x); x.ordre({ k: 'mandos', d: 0, v: { rev: 1 }, fix: {} }); toca(x, 2);
    x.ordre({ k: 'mandos', d: 0, v: { rev: 1, gel: 1, vol: 0 }, fix: {} }); toca(x, .3);
    x.ordre({ k: 'toca', d: 0, on: false });
    const a = forca(toca(x, 1)); toca(x, 3); const b = forca(toca(x, 1));
    assert.ok(a > .03, `${a}`); assert.ok(b > a * .8 && b < a * 1.1, `${a} → ${b}`);
    x.ordre({ k: 'mandos', d: 0, v: { rev: 0, gel: 0, vol: 0 }, fix: {} });
    toca(x, 4); assert.ok(forca(toca(x, 1)) < a * .02);
});

test('després de la caiguda, el vent baixa encara que la cançó que el duia ja no hi sigui', () => {
    const x = taula([[sinus(100, 4, 0), 120]]);
    engega(x); x.ordre({ k: 'mandos', d: 0, v: { aire: .8 }, fix: {} }); toca(x, 1);
    x.ordre({ k: 'toca', d: 0, on: false }); toca(x, 1);
    assert.ok(forca(toca(x, .5)) > .01);
});

// ---- La festa: el redoble de caixa i l'esclat de la caiguda, fets a la taula
const cops = (so, llindar = .003) => { const E = []; for (let i = 0; i + 240 <= so.length; i += 240) E.push(forca(so.subarray(i, i + 240))); return E.map((v, i) => (v > llindar && v > 1.6 * (E[i - 1] ?? 0) ? i * 240 : -1)).filter(i => i >= 0).filter((i, k, l) => !k || i - l[k - 1] > 480); };
test('el redoble de caixa: a sobre de la graella, cada cop més espès i més fort, i callat quan toca', () => {
    const x = taula([[new Float32Array(SR * 30), 120]]);
    engega(x); toca(x, 1);                                               // al cop 2
    x.ordre({ k: 'linia', id: 1, ref: 0, seu: 12, fi: 4, linia: [{ t: -8, d: -1, fes: 'caixa', de: .3, fins: 1, dura: 7.9, corba: 'lineal' }, { t: -8, d: -1, fes: 'caixaN', val: 1 }, { t: -4, d: -1, fes: 'caixaN', val: 2 }, { t: -1, d: -1, fes: 'caixa', val: 0 }] });
    const so = toca(x, 6), zero = 5 * SR, on = cops(so).map(i => (i - zero) / PER);
    const toquen = [-8, -7, -6, -5, -4, -3.5, -3, -2.5, -2, -1.5];
    assert.equal(on.length, toquen.length, on.map(v => v.toFixed(2)).join(' '));
    toquen.forEach((t, i) => assert.ok(Math.abs(on[i] - t) < .02, `${on[i]} i no ${t}`));
    const f = t => forca(so.subarray(zero + t * PER, zero + t * PER + 2400));
    assert.ok(f(-2) > 2 * f(-8), `${f(-8)} → ${f(-2)}`); assert.ok(forca(so.subarray(zero - .4 * PER, zero)) < .004, 'el buit és buit');
    const cim = so.reduce((m, v) => Math.max(m, Math.abs(v)), 0); assert.ok(cim < .7, `${cim}`);
});
test('l\'esclat: just a la caiguda, sense greus, i se\'n va sol; i si s\'atura la mescla, el redoble calla', () => {
    const x = taula([[new Float32Array(SR * 30), 120]]);
    engega(x); toca(x, 1);
    x.ordre({ k: 'linia', id: 1, ref: 0, seu: 4, fi: 1, linia: [{ t: 0, d: -1, fes: 'esclat', val: 1 }] });
    const so = toca(x, 5), c = cops(so);
    assert.equal(c.length, 1); assert.ok(Math.abs(c[0] - SR) <= 240, `${c[0]}`);
    let y = 0; const greus = so.map(v => (y += (v - y) * .013));          // per sota d'uns 100 Hz
    assert.ok(forca(greus.subarray(SR, SR + 9600)) < .05 * forca(so.subarray(SR, SR + 9600)));
    assert.ok(forca(so.subarray(SR, SR + 4800)) > .04); assert.ok(forca(so.subarray(4 * SR)) < .001);
    x.ordre({ k: 'linia', id: 2, ref: 0, seu: 30, fi: 4, linia: [{ t: -20, d: -1, fes: 'caixa', val: 1 }, { t: -20, d: -1, fes: 'caixaN', val: 4 }] });
    assert.ok(forca(toca(x, 1)) > .02); x.ordre({ k: 'linia', id: 0 }); toca(x, .6); assert.ok(forca(toca(x, 1)) < 1e-4);
});

test('la pujada s\'aguanta per sota, i la caiguda surt sencera; si s\'atura la mescla, el volum hi torna', () => {
    const x = taula([[sinus(100, 40, .2), 120]]);
    engega(x); toca(x, 1); const ple = forca(toca(x, 1));                 // al cop 4
    const linia = [{ t: -8, d: -1, fes: 'mestre', de: 1, fins: .6, dura: 8, corba: 'lineal' }, { t: 0, d: -1, fes: 'mestre', val: 1 }];
    x.ordre({ k: 'linia', id: 1, ref: 0, seu: 14, fi: 4, linia });
    const so = toca(x, 6), f = t => forca(so.subarray((10 + t) * PER, (10.4 + t) * PER)) / ple;
    assert.ok(Math.abs(f(-4) - .8) < .02 && Math.abs(f(-.5) - .615) < .02, `${f(-4)} ${f(-.5)}`);
    assert.ok(Math.abs(forca(so.subarray(10 * PER + 240, 10 * PER + 1200)) / ple - 1) < .03, 'a l\'1 hi és tot');
    x.ordre({ k: 'linia', id: 2, ref: 0, seu: 24, fi: 4, linia }); toca(x, 1); x.ordre({ k: 'linia', id: 0 }); toca(x, .5);
    assert.ok(Math.abs(forca(toca(x, 1)) / ple - 1) < .02);
});
test('la mà al volum també pot empènyer: per sobre d\'1, sona més fort', () => {
    const x = taula([[sinus(100, 40, .2), 120]]);
    engega(x); toca(x, 1); const ple = forca(toca(x, 1));
    x.ordre({ k: 'linia', id: 1, ref: 0, seu: 6, fi: 4, linia: [{ t: 0, d: -1, fes: 'mestre', val: 1.12 }] });
    const so = toca(x, 6);
    assert.ok(Math.abs(forca(so.subarray(3 * PER, 5 * PER)) / ple - 1.12) < .01, `${forca(so.subarray(3 * PER, 5 * PER)) / ple}`);
});
test('a festival i a club, tota pujada baixa la mà mentre s\'enfila i l\'obre a l\'1; a precís, no es toca', () => {
    for (const nomes of ['escalada', 'engany', 'quequeig', 'falsa', 'rentat', 'tons', 'redoble']) for (const dosi of [0, 1, 2]) for (const q of [.05, .5, .95]) {
        const p = prepara(nomes === 'falsa' ? PUJA() : A(), B(143), { des: 60, xoc: 0, nomes, firma: true, dosi, viu: { des: 150, fins: 260 }, atzar: () => q, repos: { A: { ...REPOS }, B: { ...REPOS } } }), m = p.linia.filter(e => e.fes === 'mestre'), on = `${nomes} ${dosi} ${q}`;
        assert.equal(p.rutina, nomes, on);
        if (!dosi) { assert.equal(m.length, 0, on); continue; }
        // Quant val la mà a cada moment, com ho fa el nucli
        const val = t => { let v = 1; for (const e of m) if (e.t <= t + 1e-9) v = e.dura ? (e.de ?? v) + (e.fins - (e.de ?? v)) * Math.min(1, (t - e.t) / e.dura) : e.val; return v; };
        const puja = m.find(e => e.fins < 1), fons = [0, .7, .46][dosi], acaba = puja.t + puja.dura;
        assert.ok(puja.fins === fons && puja.t <= (nomes === 'tons' ? -4 : -7) && acaba <= 0, on + JSON.stringify(m));
        // El buit just abans, només a festival i només si la rutina no en porta ja un de seu
        const buit = Math.min(...m.map(e => e.val ?? e.fins));
        assert.equal(buit < fons, dosi === 2 && ['redoble', 'escalada'].includes(nomes) && acaba > -.6, on + JSON.stringify(m));
        if (buit < fons) assert.ok(m.filter(e => e.fins === buit).every(e => e.t >= -.6 && e.t < 0), on);
        // A l'1, una mica més que tot; i en dos compassos ja és a lloc: la que es queda sola ha de poder tornar al seu tempo
        assert.ok(Math.abs(val(0) - 1.12) < 1e-9 && val(1.9) > 1.1 && val(8) === 1 && p.fi >= 8, `${on} ${val(0)} ${val(8)} ${p.fi}`);
    }
});

// ---- El plat de les mostres: un tros d'una altra cançó, a sobre de la que sona
test('una mostra entra a tempo i al seu to, per sobre de la que sona, i se\'n va sense deixar res; la taula no se n\'adona', () => {
    const x = taula([[sinus(100, 40, .1), 120], [sinus(50, 30), 100]]);
    engega(x); toca(x, 1);
    // Un tros a 126, amb un clic a cada cop: ha de picar a sobre dels cops de la que sona, a 120
    const per = SR * 60 / 126, tros = new Float32Array(Math.round(per * 12)); for (let k = 0; k < 12; k++) for (let i = 0; i < 900; i++) tros[Math.round(k * per) + i] = .5 * Math.sin(2 * Math.PI * 1500 * i / SR) * (1 - i / 900);
    x.ordre({ k: 'carrega', d: 2, canals: [tros], bpm: 126, mapa: [[0, 0, per]] });
    const abans = JSON.stringify([x.creuat, x.corba, x.c[0].m, x.c[1].m]);
    x.ordre({ k: 'linia', id: 7, ref: 0, seu: 12, fi: 6, linia: [{ t: -1, d: 2, fes: 'entra', cop: 1, junts: true, clau: true }, { t: -1, d: 2, fes: 'vol', val: 0 }, { t: -1, d: 2, fes: 'hp', val: .42 }, { t: -.1, d: 2, fes: 'vol', val: 1 }, { t: 3.9, d: 2, fes: 'vol', val: 0 }, { t: 5, d: 2, fes: 'para' }] });
    assert.equal(x.estat().p.length, 2, 'la pantalla no en sap res');
    const so = toca(x, 9), alt = new Float32Array(so.length); let y = 0; for (let i = 0; i < so.length; i++) { y += (so[i] - y) * .1; alt[i] = so[i] - y; }
    const on = cops(alt, .02).map(i => (i - 5 * SR) / PER);
    assert.deepEqual(on.map(v => Math.round(v)), [0, 1, 2, 3]); for (const v of on) assert.ok(Math.abs(v - Math.round(v)) < .015, `${v}`);
    assert.equal(x.p[2].toca, false); assert.equal(x.c[2].m.vol, 0); assert.equal(JSON.stringify([x.creuat, x.corba, x.c[0].m, x.c[1].m]), abans);
    // I si s'atura a mitges, calla de seguida i l'altra segueix
    x.ordre({ k: 'carrega', d: 2, canals: [sinus(900, 20)], bpm: 126, mapa: [[0, 0, per]] });
    x.ordre({ k: 'linia', id: 8, ref: 0, seu: 24, fi: 6, linia: [{ t: -1, d: 2, fes: 'entra', cop: 1, junts: true, clau: true }, { t: -1, d: 2, fes: 'vol', val: 1 }] });
    toca(x, 2); assert.ok(forca(toca(x, .3)) > .2);
    x.ordre({ k: 'linia', id: 0 }); const cua = toca(x, .1); assert.ok(pas(cua) < .09, `sense clic: ${pas(cua)}`); toca(x, .3);
    assert.ok(Math.abs(forca(toca(x, 1)) - .1 / Math.SQRT2) < .005); assert.equal(x.p[2].toca, false);
});

// ---- La mà al disc
const { rasca, RASCADES, FRASES } = req('../dj-patrons.js');
test('els scratches: tot lliga amb el compàs, el fader s\'obre i es tanca per parelles, i la mà no corre més que una mà', () => {
    for (const [nom, xs] of Object.entries(FRASES)) for (const f of xs) { assert.ok(Math.abs(f.reduce((n, x) => n + x[1], 0) - 2) < 1e-9, nom); for (const [r] of f) assert.ok(RASCADES[r], r); }
    for (const [nom, r] of Object.entries(RASCADES)) for (const dura of [.25, .5, 1]) {
        const l = rasca([[nom, dura]], { cop: 8 }), m = l[0].mans, vols = l.slice(2).sort((a, b) => a.t - b.t);
        m.forEach(([t, d, de, fins], i) => { if (i) { assert.ok(t >= m[i - 1][0] + m[i - 1][1] - 1e-9, nom); assert.ok(Math.abs(de - m[i - 1][3]) < 1e-9, nom + ': la mà no salta'); } assert.ok(Math.abs(fins - de) / d < 4.2, `${nom} ${dura}: ${Math.abs(fins - de) / d}`); });
        vols.forEach((e, i) => assert.equal(e.val > 0, i % 2 === 0, nom)); assert.ok(vols.at(-1).t <= dura + 1e-9);
    }
});

test('la mà rasca el disc a temps, sense clics, i en deixar-lo anar la cançó hi és clavada', () => {
    const so = new Float32Array(SR * 30).map((_, i) => .4 * Math.sin(2 * Math.PI * 400 * i / SR)), x = taula([[new Float32Array(SR * 30), 120], [so, 120]]);
    engega(x, .5); x.ordre({ k: 'mandos', d: 1, v: { vol: 0 }, fix: {} }); toca(x, 1);
    const notes = [['tall', .5], ['tall', .5], ['flare', .5], ['chirp', .5], ['tear', .5], ['transform', 1], ['cranc', .5], ['diu', 1]];
    x.ordre({ k: 'linia', id: 1, ref: 0, seu: 12, fi: 4, linia: [{ t: -7, d: 1, fes: 'entra', cop: 20, junts: true, clau: true }, { t: -7, d: -1, fes: 'creuat', val: .5 },
        ...rasca(notes, { t: -6, cop: 20 }), { t: 0, d: 1, fes: 'salta', cop: 32 }, { t: 0, d: 1, fes: 'vol', val: 1 }].map(e => ({ d: 1, ...e })) });
    toca(x, 2);                                                   // cop 6: comença a rascar
    const sona = toca(x, 3), veus = sona.map(Math.abs);
    assert.ok(pas(sona) < .3, `sense clics: ${pas(sona)}`); assert.ok(forca(sona) > .08, `${forca(sona)}`);
    const tros = (a, z) => forca(sona.subarray(Math.round(a * PER + 200), Math.round(z * PER - 200)));
    assert.ok(tros(.05, .2) > .15 && tros(.3, .48) < .01, `la tornada és callada: ${tros(.05, .2)} ${tros(.3, .48)}`); assert.ok(veus.length);
    toca(x, 1);
    assert.equal(x.p[1].grata, null);
    const fora = (x.p[1].pos - x.p[0].pos) / PER, dif = Math.abs(fora - Math.round(fora));
    assert.ok(dif * 500 < 2, `${dif * 500} ms`); assert.ok(Math.abs(x.p[1].pos / PER - 34) < .02, `${x.p[1].pos / PER}`);
});

// ---- Les rutines, tocades de debò
const { prepara } = req('../dj-rutines.js');
const { guanyCreuat } = Plats;
const REPOS = { baix: .5, mig: .5, alt: .5, vol: 1, eco: 0, hp: 0, lp: 0, filtre: .5, pong: 0, ecoT: 0, rev: 0, aire: 0, to: 0, bomba: 0, gel: 0, costat: 0 };
/** Un plat fet de trossos [cops, bombo 0…1, ple 0…1], i qui canta: [[cop, llarg, veu, mel]…], de 0 a 100. */
function plat(trossos, bpm, canta = []) {
    const per = 60 / bpm, n = trossos.reduce((a, t) => a + t[0], 0), forca = new Uint8Array(n), pas_ = .25, veu = new Uint8Array(Math.ceil(n * per / pas_)), mel = new Uint8Array(veu.length);
    let c = 0;
    for (const [llarg, b, ple] of trossos) for (let i = 0; i < llarg; i++) forca[c++] = (b > .5 ? 128 : 0) | Math.round(ple * 127);
    for (const [a, l, v, m] of canta) for (let i = Math.round(a * per / pas_); i < Math.round((a + l) * per / pas_) && i < veu.length; i++) { veu[i] = v; mel[i] = m; }
    return { bpm, primer: 0, mapa: [[0, 0, per]], frase: [[0, 0]], inici: 0, forca, escala: 1, confianca: 1, durada: n * per, genere: 'makina', veu: { pas: pas_, veu, mel }, ondes: null };
}
const A = () => plat([[64, 1, .8], [192, 1, 1], [128, 1, 1], [64, 1, .5]], 140, [[180, 76, 0, 80]]);
/** B: un respir amb melodia, la caiguda al 96, i un crit cantat al 128, que hi cap sencer. */
const B = (bpm = 143) => plat([[64, 1, .4], [32, 0, .6], [480, 1, 1], [64, 1, .5]], bpm, [[60, 36, 0, 80], [128, 2, 95, 60]]);
const fets = new Map(), soroll = (s, bpm) => { const clau = s + '·' + bpm; if (!fets.has(clau)) fets.set(clau, soroll_(s, bpm)); return fets.get(clau); };
const soroll_ = (s, bpm) => { let q = 5; return new Float32Array(SR * s).map((_, i) => { q = (q * 16807) % 2147483647; const f = (i / SR * bpm / 60) % 1; return .3 * Math.sin(2 * Math.PI * 330 * i / SR) + (f < .12 ? .5 * Math.sin(2 * Math.PI * 55 * i / SR) : 0) + .02 * (q / 1073741823 - 1); }); };

const PUJA = () => plat([[64, 1, .8], [128, 1, 1], [32, 0, .6], [160, 1, 1], [64, 1, .5]], 140, [[190, 34, 0, 80]]);
/** B amb el buit que hi va deixar qui la va fer: `buit`, els cops d'abans de caure. */
const ambBuit = (buit = [2, 0, .35], canta = []) => plat([[64, 1, .4], [32 - buit[0], 0, .7], buit, [480, 1, 1], [64, 1, .5]], 143, canta);
test('suspens: A va plena fins al buit que B ja porta, es talla en sec, se sent el buit de B tot sol, i cau', () => {
    const op = { des: 60, xoc: 0, nomes: 'suspens', firma: true, dosi: 2, viu: { des: 150, fins: 260 }, atzar: () => .5 }, cop = 60 / 140 * SR, fes = (b, mes = {}, a = A()) => prepara(a, b, { ...op, repos: { A: { ...REPOS }, B: { ...REPOS } }, ...mes });
    for (const n of [1, 2]) for (const xoc of [0, .9]) {
        const p = fes(ambBuit([n, 0, .35]), { xoc }); assert.equal(p.rutina, 'suspens', `${n} ${xoc}`); assert.equal(p.meu, 96);
        const x = taula([[soroll(130, 140), 140], [soroll(150, 143), 143]]), nivell = d => () => { const cr = guanyCreuat(x.creuat, x.corba); return x.c[d].m.vol ** 2 * cr[d] * x.p[d].toca; };
        x.ordre({ k: 'ves', d: 0, pos: (p.seu - 36) * cop }); engega(x);
        x.ordre({ k: 'linia', id: 1, ref: 0, seu: p.seu, fi: p.fi, linia: p.linia.map(e => ({ ...e, d: e.plat ? 'AB'.indexOf(e.plat) : -1 })) });
        const o = Array.from({ length: 5 }, () => [new Float32Array(128), new Float32Array(128)]), a = nivell(0), b = nivell(1);
        for (let i = 0; i < 40 * cop / 128; i++) {
            x.omple(o, 128); if (!x.linia) continue; const t = x.linia.t;
            if (t < -n - .1) { assert.ok(b() < 1e-3, `B se sent al ${t}`); assert.ok(a() > .95 && x.c[0].m.hp < .01 && x.c[0].m.baix === .5, `A ha d'anar plena al ${t}`); }
            if (t > -n + .03) { assert.ok(a() < 1e-3, `A encara se sent al ${t}`); assert.ok(b() > .95 * guanyCreuat(.5, 0)[1] && x.c[1].m.hp < .01, `B ha de ser-hi sencera al ${t}`); }
        }
    }
    // Sense buit, o massa llarg, o ple de silenci, o que és la cua d'una frase cantada, o que cau en un bombo pelat: no
    const no = (b, a, q) => assert.notEqual(fes(b, {}, a).rutina, 'suspens', q);
    no(B(143), undefined, 'sense buit'); no(ambBuit([4, 0, .35]), undefined, 'massa llarg'); no(ambBuit([2, 0, .03]), undefined, 'silenci'); no(ambBuit([2, 0, .35], [[84, 11.5, 95, 40]]), undefined, 'hi acaba una frase');
    no(plat([[64, 1, .4], [30, 0, .7], [2, 0, .1], [32, 1, .3], [448, 1, 1]], 143), undefined, 'bombo pelat');
    // I una A que ja va sense bombo no té res a tallar
    no(ambBuit(), plat([[48, 1, .8], [288, 0, .5], [48, 1, .5]], 140), 'A sense bombo');
});

/** Toca una mescla i digues, tros a tros, què se sent de cada plat: f(t, a, b, x). */
function segueix(p, bpm, f) {
    const cop = 60 / 140 * SR, x = taula([[soroll(130, 140), 140], [soroll(150, bpm), bpm]]), o = Array.from({ length: 5 }, () => [new Float32Array(128), new Float32Array(128)]);
    x.ordre({ k: 'ves', d: 0, pos: (p.seu - 36) * cop }); engega(x);
    x.ordre({ k: 'linia', id: 1, ref: 0, seu: p.seu, fi: p.fi, linia: p.linia.map(e => ({ ...e, d: e.plat ? 'AB'.indexOf(e.plat) : -1 })) });
    for (let i = 0; i < 40 * cop / 128; i++) { x.omple(o, 128); if (!x.linia) continue; const cr = guanyCreuat(x.creuat, x.corba), v = d => x.c[d].m.vol ** 2 * cr[d] * x.p[d].toca; f(x.linia.t, v(0), v(1), x); }
}
const DUR = { des: 60, xoc: 0, firma: true, dosi: 2, viu: { des: 150, fins: 260 }, atzar: () => .5 }, fes1 = (nomes, b, mes = {}, a = A()) => prepara(a, b, { ...DUR, nomes, repos: { A: { ...REPOS }, B: { ...REPOS } }, ...mes });

test('clava: A a tope fins a l\'últim cop, sense tocar-li res, i a l\'1 la nova sencera; vagin o no al mateix tempo', () => {
    for (const bpm of [143, 172]) {
        const p = fes1('clava', B(bpm)); assert.deepEqual([p.rutina, p.meu], ['clava', 96], `${bpm}`);
        segueix(p, bpm, (t, a, b, x) => {
            if (t < -.06) { assert.ok(a > .95 && x.c[0].m.hp < .01 && x.c[0].m.baix === .5, `A ha d'anar plena al ${t}`); assert.ok(b < 1e-3, `B se sent al ${t}`); }
            if (t > .03 && t < 6) { assert.ok(a < 1e-3, `A encara hi és al ${t}`); assert.ok(b > .95 * guanyCreuat(.5, 0)[1] && x.c[1].m.hp < .01 && x.c[1].m.baix === .5, `B ha de ser-hi sencera al ${t}`); }
        });
    }
    const no = (b, a, q) => assert.notEqual(fes1('clava', b, {}, a).rutina, 'clava', q);
    no(ambBuit(), undefined, 'si B ja porta un buit, el seu buit fa més'); no(B(143), plat([[48, 1, .8], [288, 0, .5], [48, 1, .5]], 140), 'A sense bombo no té res a tallar');
    // Quan no hi ha manera de quadrar-les és quan més val
    assert.ok(fes1('clava', B(172)).va > 1.4 * fes1('clava', B(143)).va);
});

test('malabars: vuit cops fets a trossos de totes dues, ara una i ara l\'altra, sempre a temps, sense buits ni dues alhora, i B cau', () => {
    const p = fes1('malabars', B(143)), PA = 60 / 140 * SR, PB = 60 / 143 * SR; assert.deepEqual([p.rutina, p.meu], ['malabars', 96]);
    let qui = null, canvis = 0, calla = 0, abans = -99; const llocs = [];
    segueix(p, 143, (t, a, b, x) => {
        if (t < -8.02) { assert.ok(a > .95 && b < 1e-3, `abans, A sola: ${t}`); return; }
        if (t > .03) { if (t < 6) assert.ok(a < 1e-3 && b > .4, `ha caigut B: ${t}`); return; }
        assert.ok(Math.min(a, b) < 1e-3, `totes dues al ${t}`); if (t < -.01) assert.ok(x.c[a > b ? 0 : 1].m.mig < .13, `al ${t} s'hi sent la melodia: mitjos ${x.c[a > b ? 0 : 1].m.mig}`); calla = Math.max(a, b) < .2 ? calla + (t - abans) : 0; abans = t; assert.ok(calla < .08, `buit al ${t}`);
        const ara = a > b ? 0 : 1; if (ara !== qui) { canvis++; qui = ara; }
        const lloc = ara ? x.p[1].pos / PB : x.p[0].pos / PA, just = Math.round(t * 4) / 4;
        if (t - just >= 0 && t - just < .012 && (just * 2) % 1 === 0) llocs.push([ara, lloc - (t - just), just]);
    });
    assert.ok(canvis >= 7, `només ${canvis} canvis de mans`);
    // Cada tros comença al començament d'un cop amb bombo, de debò, i no a mig aire
    for (const [d, l, t] of llocs) if (p.linia.some(e => e.fes === 'salta' && Math.abs(e.t - t) < .05 && e.plat === 'AB'[d])) assert.ok(Math.abs(2 * l - Math.round(2 * l)) < .06, `${'AB'[d]} al ${t}: ${l}`);
    assert.ok(new Set(p.linia.filter(e => e.fes === 'salta' && e.t < -.5).map(e => e.plat + Math.round(e.cop))).size >= 4, 'dos cops diferents de cadascuna');
    // Bombo i espetec s'han de distingir: l'un porta els greus i l'altre no; i l'espetec es busca on de debò n'hi ha, també a contratemps
    const greus = p.linia.filter(e => e.fes === 'baix' && e.t < -.1 && e.t >= -8); assert.ok(greus.some(e => e.val === 0) && greus.some(e => e.val === .5));
    const ones = (x, on) => { const w = new Uint8Array(Math.ceil(x.durada * 100) * 3); for (let c = 0; c < x.durada / (60 / x.bpm) - 1; c++) { const i = Math.round(c * 6000 / x.bpm), j = Math.round((c + on) * 6000 / x.bpm); for (let q = 0; q < 8; q++) { w[(i + q) * 3] = 250; w[(j + q) * 3 + 2] = 220; } } return { ...x, ondes: w }; };
    const xarles = fes1('malabars', ones(B(143), .5)).linia.filter(e => e.plat === 'B' && e.fes === 'salta' && e.t < -.1).map(e => e.cop);
    assert.ok(xarles.some(c => c % 1 === .5) && xarles.some(c => c % 1 === 0), `${xarles}`);
    // Ningú cantant dins dels trossos, si n'hi ha de nets
    const canta = plat([[64, 1, .4], [32, 0, .6], [480, 1, 1], [64, 1, .5]], 143, [[96, 14, 95, 60]]), q = fes1('malabars', canta);
    assert.equal(q.rutina, 'malabars'); for (const e of q.linia.filter(e => e.plat === 'B' && e.fes === 'salta' && e.t < -.1)) assert.ok(e.cop >= 109.5 || e.cop < 95, `tros cantat: ${e.cop}`);
    assert.notEqual(fes1('malabars', B(143), {}, plat([[48, 1, .8], [288, 0, .5], [48, 1, .5]], 140)).rutina, 'malabars', 'sense bombo no hi ha res a fer ballar');
});

test('traspàs: la frase d\'A sencera, després la meitat, i els dos últims cops ja els diu la nova; el bombo, a l\'1', () => {
    const a = plat([[64, 1, .5], [384, 1, .9], [48, 1, .5]], 140, [[0, 480, 95, 90]]), b = (veu = 95, bombo = 0) => plat([[64, 1, .4], [32, bombo, .6], [480, 1, 1], [64, 1, .5]], 143, [[88, 20, veu, veu]]);
    const p = fes1('traspas', b(), {}, a), PA = 60 / 140 * SR; assert.deepEqual([p.rutina, p.meu], ['traspas', 96]);
    const cops = [];
    segueix(p, 143, (t, A, B, x) => {
        if (t < -2.05) assert.ok(A > .95 && B < 1e-3, `encara és d'A: ${t}`);
        else if (t > -1.95 && t < 6) assert.ok(A < 1e-3 && B > .4, `ja és de la nova: ${t}`);
        if (t > -16 && t < -2.05) cops.push([t, x.p[0].pos / PA - (p.seu - 16)]);
    });
    for (const [t, c] of cops) { const volta = t < -8 ? 4 : 2; assert.ok(Math.abs(c - (t + 16) % volta) < .06 || Math.abs(Math.abs(c - (t + 16) % volta) - volta) < .06, `al ${t.toFixed(2)} s'hi sent el cop ${c.toFixed(2)}`); }
    // Si la nova no hi diu res, o ja hi pica el bombo, no hi ha res a passar-li
    assert.notEqual(fes1('traspas', b(0), {}, a).rutina, 'traspas'); assert.notEqual(fes1('traspas', b(95, 1), {}, a).rutina, 'traspas');
    assert.notEqual(fes1('traspas', b(), {}, plat([[64, 1, .5], [384, 1, .9], [48, 1, .5]], 140, [])).rutina, 'traspas', 'A tampoc');
});

for (const quina of ['escalada', 'engany', 'quequeig', 'scratch', 'falsa', 'rentat', 'tons', 'suspens', 'clava', 'malabars']) test(`${quina}: a cada intensitat, tot a temps, sense dos greus alhora, i la taula queda com estava`, () => {
    for (const dosi of [0, 1, 2]) for (const q of [.05, .5, .95]) for (const bpm of ['escalada', 'falsa', 'rentat', 'clava'].includes(quina) ? [143, 172] : [143]) {
        const on = `${quina} ${dosi} ${q} ${bpm}`, p = prepara(quina === 'falsa' ? PUJA() : A(), quina === 'suspens' ? ambBuit() : B(bpm), { des: 60, xoc: 0, nomes: quina, firma: true, dosi, viu: { des: 150, fins: 260 }, atzar: () => q, repos: { A: { ...REPOS }, B: { ...REPOS, to: 1 } } });
        assert.equal(p.rutina, quina, on);
        assert.ok(p.seu >= 150 && p.seu <= 268 && p.inici >= -33 && p.fi <= 33, `${on}: ${p.seu} ${p.inici} ${p.fi}`);
        const x = taula([[soroll(130, 140), 140], [soroll(150, bpm), bpm]]);
        x.ordre({ k: 'ves', d: 0, pos: (p.seu - 36) * 60 / 140 * SR }); engega(x);
        x.ordre({ k: 'linia', id: 1, ref: 0, seu: p.seu, fi: p.fi, linia: p.linia.map(e => ({ ...e, d: e.plat ? 'AB'.indexOf(e.plat) : -1 })) });
        let dos = 0, buit = 0, calla = 0, cau = null, alt = 0;
        const o = Array.from({ length: 5 }, () => [new Float32Array(128), new Float32Array(128)]), junts = p.junts;
        for (let i = 0, n = (38 + p.fi) * 60 / 140 * SR / 128; i < n; i++) {
            x.omple(o, 128);
            if (!x.linia) continue;
            const t = x.linia.t, cr = guanyCreuat(x.creuat, x.corba), v = x.c.slice(0, 2).map((c, d) => c.m.vol ** 2 * cr[d] * x.p[d].toca), so = forca(o[4][0]);
            dos = Math.max(dos, Math.min(...x.c.slice(0, 2).map((c, d) => v[d] * (c.m.baix > .3 && c.m.hp < .25))));
            calla = so < .004 && t < 2 ? calla + 128 / SR * 140 / 60 : 0; buit = Math.max(buit, calla); alt = Math.max(alt, ...o[4][0].map(Math.abs));
            if (cau === null && t >= .5) cau = junts ? x.p[1].pos / (60 / bpm * SR) - t : p.meu;
        }
        assert.ok(dos < .05, `${on}: dos greus ${dos}`); assert.ok(buit <= (p.trucs.includes('sec') ? 1.05 : .7), `${on}: ${buit} cops en silenci`); assert.ok(alt < 2.2, `${on}: ${alt}`);
        assert.ok(Math.abs(cau - p.meu) < .03, `${on}: B és al ${cau}, i no al ${p.meu}`);
        assert.deepEqual([x.fet, x.p[0].toca, x.p[1].toca, x.creuat, x.corba, x.p[1].bucle, x.p[1].grata], [1, false, true, 1, 0, null, null], on);
        assert.deepEqual(['baix', 'mig', 'alt', 'vol', 'hp', 'lp', 'eco', 'rev', 'aire', 'to', 'bomba', 'gel'].map(k => +x.c[1].m[k].toFixed(6)), [.5, .5, .5, 1, 0, 0, 0, 0, 0, 1, 0, 0], on);
        assert.deepEqual(['aire', 'rev', 'gel', 'bomba', 'to'].map(k => +x.c[0].m[k].toFixed(6)), [0, 0, 0, 0, 0], on);
    }
});

test('engany: quan A es talla, B ja sona a dalt de tot, i si allà és massa fluixa no es fa', () => {
    const op = { des: 60, xoc: 0, nomes: 'engany', firma: true, viu: { des: 150, fins: 260 }, atzar: () => .5 }, cop = 60 / 140 * SR;
    for (const dosi of [0, 1, 2]) {
        const p = prepara(A(), B(143), { ...op, dosi, repos: { A: { ...REPOS }, B: { ...REPOS } } }); assert.equal(p.rutina, 'engany');
        // B, sempre igual de forta: del tall endavant s'ha de sentir com després de caure, cop a cop i també als greus
        const x = taula([[new Float32Array(SR * 130), 140], [soroll(150, 143), 143]]);
        x.ordre({ k: 'ves', d: 0, pos: (p.seu - 36) * cop }); engega(x);
        x.ordre({ k: 'linia', id: 1, ref: 0, seu: p.seu, fi: p.fi, linia: p.linia.filter(e => e.plat || e.fes === 'creuat' || e.fes === 'corba').filter(e => !(e.plat === 'A' && e.fes === 'aire')).map(e => ({ ...e, d: e.plat ? 'AB'.indexOf(e.plat) : -1 })) });
        toca(x, 32.05 * cop / SR);
        const penjats = [0, 1, 2, 3].map(() => forca(toca(x, cop / SR))), cau = forca(toca(x, 8 * cop / SR));
        for (const f of penjats) assert.ok(20 * Math.log10(f / cau) > -1.5, `${dosi}: ${penjats.map(f => (20 * Math.log10(f / cau)).toFixed(1))} dB`);
    }
    // El seu respir, gairebé buit, o que comença amb un cop de no res: allò no és una falsa caiguda, és un forat
    const surt = (...respir) => prepara(A(), plat([[64, 1, .4], ...respir, [480, 1, 1], [64, 1, .5]], 143, [[60, 36, 0, 80], [128, 2, 95, 60]]), { ...op, dosi: 2, repos: { A: { ...REPOS }, B: { ...REPOS } } }).rutina === 'engany';
    assert.ok(surt([32, 0, .7])); assert.ok(!surt([32, 0, .4])); assert.ok(!surt([28, 0, .7], [1, 0, .2], [3, 0, .9]));
});

test('els moments només es fan amb qui s\'hi presta', () => {
    const op = { des: 60, firma: true, dosi: 2, viu: { des: 150, fins: 260 }, atzar: () => .5, repos: { A: REPOS, B: REPOS } }, surt = (nom, a, b, mes = {}) => prepara(a, b, { ...op, ...mes, nomes: nom }).rutina === nom;
    const muda = plat([[64, 1, .4], [32, 0, .6], [320, 1, 1], [64, 1, .5]], 143, [[60, 36, 0, 80], [128, 3, 0, 60]]), sense = plat([[96, 1, .4], [320, 1, 1], [64, 1, .5]], 143);
    assert.ok(!surt('scratch', A(), muda), 'sense una paraula no es rasca');
    assert.ok(!surt('engany', A(), sense), 'si B no canta abans de caure, l\'engany seria un forat'); assert.ok(!surt('quequeig', A(), B(), { xoc: 1 }));
    const canta = plat([[64, 1, .8], [320, 1, 1], [64, 1, .5]], 140, [[0, 400, 95, 40]]);
    for (const r of ['scratch', 'quequeig']) assert.ok(!surt(r, canta, B()), r + ': a sobre d\'algú que canta, no');
});

const { tocs } = req('../dj-moments.js');
const llavors = q => () => (q = q * 48271 % 2147483647) / 2147483647;
const LLARGA = () => plat([[64, 1, .8], [128, 1, 1], [32, 0, .5], [256, 1, 1], [64, 1, .5]], 120, [[64, 128, 0, 60], [192, 28, 0, 80], [288, 32, 90, 60]]);
/** Es toca de debò, amb la mostra al tercer plat, i es mira com queda la taula. */
function tocat(t, mostra) {
    const y = taula([[soroll(240, 120), 120], [new Float32Array(SR), 120]]), vist = [];
    y.ordre({ k: 'ves', d: 0, pos: (t.seu - 24) * PER }); engega(y);
    if (mostra) y.ordre({ k: 'carrega', d: 2, canals: [mostra], bpm: 126, mapa: [[0, 0, SR * 60 / 126]] });
    y.ordre({ k: 'linia', id: 1, ref: 0, seu: t.seu, fi: t.fi, linia: t.linia.map(e => ({ ...e, d: { A: 0, C: 2 }[e.plat] })) });
    const n = Math.round((24 + t.fi + 1) / 2 * SR / 128), o = Array.from({ length: 5 }, () => [new Float32Array(128), new Float32Array(128)]), so = new Float32Array(n * 128);
    for (let i = 0; i < n; i++) { y.omple(o, 128); so.set(o[4][0], i * 128); if (y.linia && y.p[2].toca && y.c[2].m.vol > .5) vist.push(y.linia.t); }
    assert.equal(y.fet, 1); assert.ok(Math.abs(y.p[0].pos / PER - (t.seu + t.fi + 1)) < .02, `${t.nom}: ${y.p[0].pos / PER - t.seu}`);
    for (const k in REPOS) assert.ok(Math.abs(y.c[0].m[k] - REPOS[k]) < 1e-6, t.nom + ' ' + k);
    assert.equal(y.p[2].toca, false);
    return { so, vist };
}
test('la veu que es passeja: dreta, esquerra, dreta, esquerra i al mig, amb una frase sencera i en menys de cinc segons', () => {
    // Frases de deu cops amb sis de silenci entremig: a 140, 4,3 segons
    const cantada = (veu = 95, bpm = 140, llarg = 10) => plat([[64, 1, .8], [320, 1, 1], [64, 1, .5]], bpm, Array.from({ length: 6 }, (_, k) => [130 + 16 * k, llarg, veu, 40]));
    const busca = x => { for (let q = 1; q <= 60; q++) { const t = tocs(x, { des: 90, fins: 400, A: REPOS, dosi: 2, atzar: llavors(q * 101) }).find(y => y.nom === 'costats'); if (t) return t; } };
    const t = busca(cantada()), per = 60 / 140;
    assert.ok(t);
    const l = t.linia.filter(e => e.fes === 'costat').sort((a, b) => a.t - b.t), dura = (l[4].t + l[4].dura - l[0].t) * per;
    assert.deepEqual(l.slice(0, 5).map(e => e.fins), [1, -1, 1, -1, 0]);
    assert.ok(dura > 3.6 && dura <= 5, `${dura}`);
    const inici = (t.seu + l[0].t - 130 + 160) % 16;
    assert.ok(inici < .6 || inici > 15.4, `arrenca amb la frase: ${inici}`);
    tocat(t);
    assert.equal(busca(cantada(50)), undefined, 'si no canta de debò, no');
    // Qualsevol cançó amb veu: també si no calla mai, i sigui del tempo que sigui
    for (const bpm of [96, 128]) {
        const u = busca(plat([[64, 1, .8], [320, 1, 1], [64, 1, .5]], bpm, [[120, 200, 95, 40]])), l = u && u.linia.filter(e => e.fes === 'costat');
        assert.ok(u, `${bpm}`); assert.ok((Math.max(...l.map(e => e.t)) - Math.min(...l.map(e => e.t))) * 60 / bpm <= 5.05);
    }
});

test('els tocs: la mà als mandos a mitja cançó, on toca, lluny l\'un de l\'altre, i la cançó segueix on era', () => {
    const x = LLARGA(), vistos = new Set(), quants = [0, 0, 0];
    for (let i = 0; i < 120; i++) {
        const ts = tocs(x, { des: 90, fins: 400, A: REPOS, dosi: i % 3, atzar: llavors(i * 7919 + 77) });
        assert.ok(ts.length <= [1, 3, 7][i % 3]); quants[i % 3] += ts.length / 40;
        ts.forEach((t, k) => {
            vistos.add(t.nom); assert.ok((t.nom === 'costats' || t.seu % 16 === 0) && t.seu + t.inici >= 90 && t.seu + t.fi <= 400);
            if (k) assert.ok(t.seu + t.inici - ts[k - 1].seu - ts[k - 1].fi >= 24, `${ts[k - 1].nom} i ${t.nom}`);
            if (t.nom === 'buit') assert.equal(t.seu, 224); if (['llanca', 'sola'].includes(t.nom)) assert.equal(t.seu, 320);
            if (t.nom === 'onada') assert.ok(t.seu < 288 && t.seu > 224 || t.seu > 336, `${t.seu}: on canta algú, el filtre no hi va`);
        });
        assert.equal(new Set(ts.map(t => t.nom)).size, ts.length, 'cap de repetit a la mateixa cançó');
    }
    assert.deepEqual([...vistos].sort(), ['batega', 'buit', 'carrega', 'costats', 'dialeg', 'dub', 'llanca', 'mitjos', 'onada', 'repica', 'sola', 'tall', 'tisora', 'xarles']);
    assert.ok(quants[0] < .8 && quants[1] > 1 && quants[2] > 4, quants.join(' '));
    // El que s'acaba de fer no es torna a fer
    let rep = 0; for (let i = 0; i < 40; i++) if (tocs(x, { des: 90, fins: 400, A: REPOS, dosi: 1, darrers: ['tall', 'repica'], atzar: llavors(i * 6007 + 31) }).some(y => y.nom === 'tall')) rep++;
    assert.ok(rep < 6, `${rep}`);
    for (const nom of vistos) {
        let t; for (let q = 1; !t && q <= 500; q++) t = tocs(x, { des: 90, fins: 400, A: REPOS, dosi: 2, atzar: llavors(q * 101) }).find(y => y.nom === nom);
        assert.ok(t, nom);
        const { so } = tocat(t); assert.ok(pas(so) < .45 * (nom === 'costats' ? 1.41 : 1), `${nom}: ${pas(so)}`);      // quan se'n va a un costat, aquell puja
    }
});

test('les cites: un tros d\'una altra cançó, a compàs, on aquí no canta ningú, i la de sota s\'aparta', () => {
    const x = LLARGA(), base = { fase: 0, obre: .9, tanca: 4.9, llarg: 4, v: .8, usos: 0, xoc: 0, to: 0 };
    const M = [{ ...base, mena: 'veu', canco: { id: 'a' } }, { ...base, mena: 'veu', llarg: 8, tanca: 8.9, fase: 2, canco: { id: 'b' }, ve: true }, { ...base, mena: 'melodia', llarg: 8, tanca: 9, obre: 1, canco: { id: 'c' } }, { ...base, mena: 'sirena', llarg: 8, tanca: 9, obre: 1, canco: { id: 'd' } }];
    const menes = new Set(), so = sinus(900, 6, .2);
    for (let i = 0; i < 90; i++) {
        const dosi = i % 3, ts = tocs(x, { des: 90, fins: 400, A: REPOS, dosi, atzar: llavors(i * 7919 + 5), mostres: M }), cites = ts.filter(t => t.mostra);
        assert.ok(cites.length <= [1, 1, 2][dosi] && (dosi === 0 || cites.length));
        for (const t of cites) {
            menes.add(t.nom);
            const entra = t.linia.find(e => e.fes === 'entra'), a = t.seu + entra.t + 1, z = a + t.mostra.llarg;
            assert.equal(((a - t.mostra.fase) % 4 + 4) % 4, 0, 'els primers temps, a sobre dels primers temps');
            assert.ok(z <= 288 || a >= 320, `${t.nom} ${a}-${z}: allà canta algú`); assert.ok(!(t.nom === 'melodia' && a < 224), 'una melodia a sobre d\'una altra, no');
        }
        if (i < 24) for (const t of cites) {
            const { vist } = tocat(t, so), entra = t.linia.find(e => e.fes === 'entra').t + 1, encalla = t.fets.includes('encalla');
            assert.ok(vist.length && vist[0] >= entra - (encalla ? 1.05 : .15) && vist.at(-1) <= entra + t.mostra.llarg + .1, `${t.nom}: ${vist[0]} ${vist.at(-1)} ${entra}`);
        }
    }
    assert.deepEqual([...menes].sort(), ['melodia', 'sirena', 'veu']);
    // Si el to hi grinyola, cap melodia; i una veu que ja ha sonat gairebé no torna
    for (let i = 0; i < 30; i++) assert.ok(!tocs(x, { des: 90, fins: 400, A: REPOS, dosi: 2, atzar: llavors(i * 31 + 9), mostres: [{ ...M[2], xoc: .8 }] }).some(t => t.mostra));
    let vella = 0; for (let i = 0; i < 30; i++) vella += tocs(x, { des: 90, fins: 400, A: REPOS, dosi: 1, atzar: llavors(i * 31 + 9), mostres: [{ ...M[0], usos: 1 }, M[1]] }).some(t => t.mostra && t.mostra.canco.id === 'a');
    assert.ok(vella < 6, `${vella}`);
});

test('si la que porta els greus fa una aturada seva enmig de la mescla, aquella mescla gairebé no es tria: es quedaria muda', () => {
    const A_ = () => plat([[64, 1, .8], [384, 1, 1], [64, 1, .5]], 140), op = { des: 60, xoc: 0, atzar: () => .5, repos: { A: { ...REPOS }, B: { ...REPOS } } };
    const p = prepara(A_(), B(), { ...op, nomes: 'blend' }), punts = x => (prepara(x, B(), op).candidats.find(c => c.rutina === 'blend') || { punts: 0 }).punts, bo = punts(A_());
    assert.ok(p.baix >= 16 && bo > 0, `${p.baix} ${bo}`);
    const amb = des => { const x = A_(); for (let c = p.seu + des; c < p.seu + des + 4; c++) x.forca[c] = 2; return x; };
    assert.ok(punts(amb(5)) < .5 * bo, `${punts(amb(5))} de ${bo}`);
    assert.equal(punts(amb(p.baix + 4)), bo, 'quan els greus ja els porta l\'altra, no passa res');
});

test('el brillo: no es cau d\'una de brillant a una de fosca si es pot triar, i si toca, hi entra amb els aguts amunt i tornen a lloc', () => {
    const { salta, mira } = req('../dj-estructura.js'), op = { des: 60, xoc: 0, firma: true, dosi: 2, viu: { des: 150, fins: 260 }, atzar: () => .5 };
    const repos = () => ({ A: { ...REPOS }, B: { ...REPOS } }), amb = (x, brilla) => ({ ...x, brilla }), punts = (a, b) => prepara(a, b, { ...op, repos: repos() }).candidats.find(c => c.rutina === 'redoble').punts;
    assert.equal(salta(mira(A()), 100, mira(B()), 96), 0, 'si no se sap, com sempre');
    assert.ok(Math.abs(salta(mira(amb(A(), -26)), 100, mira(amb(B(), -38)), 96) + 12) < 1e-9);
    assert.equal(punts(amb(A(), -30), amb(B(), -33)), punts(A(), B())); assert.ok(punts(amb(A(), -26), amb(B(), -38)) < .4 * punts(A(), B()));
    const p = prepara(amb(A(), -26), amb(B(), -38), { ...op, nomes: 'redoble', repos: repos() }), alts = p.linia.filter(e => e.plat === 'B' && e.fes === 'alt').sort((x, y) => x.t - y.t), ult = alts.at(-1);
    assert.ok(Math.abs(p.brillo + 12) < 1e-9 && Math.abs(ult.de - .72) < .035 && ult.fins === .5 && ult.t + ult.dura <= p.fi, JSON.stringify(alts));
    assert.deepEqual(prepara(A(), B(), { ...op, nomes: 'redoble', repos: repos() }).linia.filter(e => e.plat === 'B' && e.fes === 'alt' && e.t > 9), [], 'i si no cal, no es toca res');
});

test('en una cançó fosca, treure els greus la deixa sense res: allà ni tall ni veu sola', () => {
    const { aguanta, mira } = req('../dj-estructura.js'), noms = brilla => new Set(Array.from({ length: 80 }, (_, i) => tocs({ ...LLARGA(), brilla }, { des: 90, fins: 400, A: REPOS, dosi: 2, atzar: llavors(i * 7919 + 77) })).flat().map(t => t.nom));
    assert.ok(aguanta(mira(LLARGA()), 100, 104), 'si no se sap, com sempre');
    assert.ok(noms(-24).has('tall') && noms(-24).has('sola'));
    const f = noms(-40); assert.ok(!f.has('tall') && !f.has('sola') && f.size > 3, [...f].join());
});

test('la cita va tan forta com la cançó allà on cau: en un respir fluix, no crida', () => {
    const x = LLARGA(), fluixa = { ...x, forca: x.forca.map((v, i) => (i >= 224 ? v : (v & 128) + Math.round((v & 127) * .5))) }, q = [{ mena: 'veu', canco: { id: 'a' }, fase: 0, obre: .9, tanca: 4.9, llarg: 4, v: .8, usos: 0, xoc: 0, to: 0 }];
    const forces = y => Array.from({ length: 60 }, (_, i) => tocs(y, { des: 90, fins: 220, A: REPOS, dosi: 2, atzar: llavors(i * 31 + 9), mostres: q })).flat().filter(t => t.mostra).map(t => Math.max(...t.linia.filter(e => e.plat === 'C' && e.fes === 'vol').map(e => e.val ?? e.fins)));
    const a = forces(x), b = forces(fluixa); assert.ok(a.length && b.length);
    assert.ok(Math.max(...b) < .85 && Math.max(...a) > .9, `${Math.max(...b)} ${Math.max(...a)}`);
});

test('una cançó que porta el silenci gravat: se salta a compàs, sense perdre el pols ni tallar ningú', () => {
    const amb = (llarg, veu = []) => plat([[64, 1, .8], [140, 1, 1], [llarg, 0, .02], [20 + 32 - llarg, 1, .9], [256, 1, 1], [64, 1, .5]], 120, [[64, 128, 0, 60], ...veu]), salts = (x, mes = {}) => tocs(x, { des: 90, fins: 440, A: REPOS, dosi: 0, atzar: llavors(77), ...mes }).filter(t => t.nom === 'pou');
    const [t, ...res] = salts(amb(12)); assert.equal(res.length, 0);
    assert.ok(t.seu <= 204 && t.seu >= 180 && t.salta >= 216 && t.salta <= 240, `${t.seu} ${t.salta}`); assert.equal((t.salta - t.seu) % 8, 0);
    assert.deepEqual([salts(amb(3)).length, salts(amb(12), { fins: 200 }).length, salts(LLARGA()).length], [0, 0, 0], 'un tall curt, o un respir, es queden');
    const canta = salts(amb(12, [[t.seu - 3, 6, 95, 10]]))[0]; assert.ok(!canta || canta.seu !== t.seu, 'si allà canta algú, no es talla');
    for (let i = 0; i < 40; i++) for (const y of tocs(amb(12), { des: 90, fins: 440, A: REPOS, dosi: 2, atzar: llavors(i * 91 + 5) })) if (y.nom !== 'pou') assert.ok(y.seu + y.fi <= t.seu || y.seu + y.inici >= t.salta, `${y.nom} ${y.seu}, dins del que se salta`);
    // Dues aturades quasi enganxades: un sol salt, i mai enrere
    const dues = salts(plat([[204, 1, 1], [8, 0, .02], [10, 1, .8], [8, 0, .02], [270, 1, 1]], 120, [[64, 64, 0, 60]])); assert.ok(dues.length === 1 && dues[0].salta >= 230, JSON.stringify(dues.map(t => [t.seu, t.salta])));
    // De debò: ni un forat, i a l'altra banda és al cop que toca
    const y = taula([[soroll(240, 120).map((v, i) => (i / PER >= 204 && i / PER < 216 ? 0 : v)), 120], [new Float32Array(SR), 120]]);
    y.ordre({ k: 'ves', d: 0, pos: (t.seu - 8) * PER }); engega(y); y.ordre({ k: 'linia', id: 1, ref: 0, seu: t.seu, fi: t.fi, linia: t.linia.map(e => ({ ...e, d: 0 })) });
    const o = Array.from({ length: 5 }, () => [new Float32Array(128), new Float32Array(128)]); let mut = 0, pitjor = 0;
    for (let i = 0; i < 32 * PER / 128; i++) { y.omple(o, 128); mut = o[4][0].some(v => Math.abs(v) > .01) ? 0 : mut + 1; pitjor = Math.max(pitjor, mut); }
    assert.ok(pitjor * 128 / PER < 1, `${pitjor * 128 / PER} cops muda`); assert.ok(Math.abs(y.p[0].pos / PER - (t.salta + 24)) < .03, `${y.p[0].pos / PER}`);
});

test('una sorpresa no es repeteix al cap de poc', () => {
    const op = { des: 60, xoc: 0, firma: true, dosi: 2, viu: { des: 150, fins: 260 }, atzar: () => .5 }, punts = (r, passat) => (prepara(A(), B(), { ...op, passat, repos: { A: { ...REPOS }, B: { ...REPOS } } }).candidats.find(c => c.rutina === r) || { punts: 0 }).punts;
    for (const r of ['escalada', 'scratch']) assert.ok(punts(r, ['capes', 'flota', r, 'anada']) < .4 * punts(r, ['capes', 'flota', 'anada', 'blend']) && punts(r, []) > 0, r);
    assert.equal(punts('redoble', ['capes', 'flota', 'redoble']), punts('redoble', ['capes', 'flota', 'anada']), 'les de cada dia, sí');
});

const festival = (a, b, opcions = {}) => prepara(a, b, {
    des: 60, dosi: 2, viu: { des: 150, fins: 260 }, atzar: () => 0,
    repos: { A: { ...REPOS }, B: { ...REPOS } }, ...opcions,
});
const base = () => plat([[448, 1, 1]], 168);
const melodia = (bombo, veu = 0) => plat([[64, 1, .6], [32, bombo, .7], [352, 1, 1]], 172, [[64, 32, veu, 90]]);

test('festival: la base deixa lloc a la frase sense trepitjar les veus ni el CUE', () => {
    const a = base(), b = melodia(0, 95);
    a.genere = 'trance';
    const p = festival(a, b);
    assert.ok(p.firma);
    assert.equal(p.rutina, 'capes');
    assert.equal(p.meu, 96);
    assert.equal(p.seu % 32, 0);
    assert.equal(p.linia.find(e => e.fes === 'entra').cop, 64);
    assert.deepEqual(p.trucs, ['net']);
    assert.ok(!p.linia.some(e => ['caixa', 'salta', 'bucle'].includes(e.fes)));
    const canta = plat([[448, 1, 1]], 168, [[0, 448, 100, 90]]);
    for (const q of [festival(canta, b), festival(a, b, { xoc: .9 }), festival(a, b, { dosi: 1 }), festival(a, b, { fix: 32 })])
        assert.ok(!q.motius.some(m => m.includes('base i melodia')));
    assert.equal(festival(a, b, { fix: 32 }).meu, 32);
});

for (const [bombo, dau, truc] of [[1, 0, 'relleu'], [0, 0, 'pica'], [0, .55, 'pica']]) test(`festival: ${truc} (${dau}), un sol greu i la nova clavada al primer cop`, () => {
    const op = { atzar: () => dau, nomes: 'capes' };
    const p = festival(base(), melodia(bombo), op);
    assert.deepEqual(p.trucs, [truc]);
    assert.ok(!festival(base(), melodia(bombo), { ...op, trucs: [[], [truc]] }).trucs.includes(truc));
    if (!bombo) assert.equal(p.linia.filter(e => e.fes === 'salta' && e.plat === 'A').length, 5);
    const x = taula([[soroll(115, 168), 168], [soroll(48, 172), 172]]);
    x.ordre({ k: 'ves', d: 0, pos: (p.seu - 34) * 60 / 168 * SR });
    engega(x);
    x.ordre({ k: 'linia', id: 1, ref: 0, seu: p.seu, fi: p.fi, linia: p.linia.map(e => ({ ...e, d: e.plat ? 'AB'.indexOf(e.plat) : -1 })) });
    const o = Array.from({ length: 5 }, () => [new Float32Array(128), new Float32Array(128)]);
    const canvis = [];
    let anterior = 0, cau = null;
    for (let i = 0; i < 36 * 60 / 168 * SR / 128; i++) {
        x.omple(o, 128);
        if (!x.linia || x.linia.t < -30) continue;
        const t = x.linia.t;
        assert.ok(Number.isFinite(forca(o[4][0])));
        assert.ok(Math.min(x.c[0].m.baix, x.c[1].m.baix) < .01 || x.creuat === 1);
        const b = Number(x.c[1].m.baix > .3);
        if (b !== anterior) canvis.push(Math.round(t) || 0);
        anterior = b;
        if (t >= .25 && cau === null) cau = x.p[1].pos / SR * 172 / 60 - t;
    }
    assert.deepEqual(canvis, bombo ? [-16, -12, -8, -6, -4, -3, 0] : [0]);
    assert.ok(Math.abs(cau - p.meu) < .03);
    assert.deepEqual([x.fet, x.p[0].toca, x.p[1].toca, x.creuat, x.c[1].m.bomba], [1, false, true, 1, 0]);
});

test('els gestos nous respecten la veu, el ritme dubtós i el mode precís', () => {
    const nous = new Set(['carrega', 'tisora', 'dub', 'dialeg']);
    for (const cas of ['veu', 'ritme', 'precis']) {
        const x = LLARGA();
        if (cas === 'veu') x.veu.veu.fill(95);
        if (cas === 'ritme') x.confianca = .4;
        for (let i = 1; i <= 30; i++) {
            const ts = tocs(x, { des: 90, fins: 400, A: REPOS, dosi: cas === 'precis' ? 0 : 2, atzar: llavors(i * 7619) });
            assert.ok(!ts.some(t => nous.has(t.nom)), cas);
        }
    }
});

test('cap nota congelada: ni per passar de l\'una a l\'altra ni a mitja cançó', () => {
    const { RUTINES, RESCATS } = req('../dj-rutines.js'), { TOCS } = req('../dj-moments.js'), { RUTINES: NOMS, TEXTOS } = req('../dj-cabina.js'), { PERFILS } = req('../dj-generes.js');
    for (const nomes of RUTINES) for (const bpm of [143, 172]) for (const q of [.1, .9]) {
        const p = prepara(A(), B(bpm), { des: 60, xoc: 0, nomes, firma: true, dosi: 2, viu: { des: 150, fins: 260 }, atzar: () => q, repos: { A: { ...REPOS }, B: { ...REPOS } } });
        assert.ok(!p.linia.some(e => e.fes === 'gel' && (e.val ?? e.fins) > 0), nomes);
    }
    for (let i = 0; i < 40; i++) for (const t of tocs(LLARGA(), { des: 90, fins: 400, A: REPOS, dosi: 2, atzar: llavors(i * 7919 + 5) })) assert.ok(!t.linia.some(e => e.fes === 'gel'), t.nom);
    // I cada nom segueix al seu lloc, en tots els idiomes i a tots els gèneres
    for (const r of [...RUTINES, ...RESCATS]) if (r !== 'rescat') assert.ok(NOMS.includes(r), r);
    assert.ok(!RUTINES.includes('suspes') && !NOMS.includes('suspes') && !TOCS.includes('suspensio') && Object.values(PERFILS).every(p => !('suspes' in p.pesos)));
    assert.deepEqual([TEXTOS.es, TEXTOS.ca].map(t => [t.rutines.engany, t.rutines.quequeig, t.rutines.tons]), [['falsa caída', 'la voz atascada', 'una nota tocada con los pads'], ['falsa caiguda', 'la veu encallada', 'una nota tocada amb els pads']]);
});

test('a la mateixa cançó, sempre els mateixos tocs i als mateixos llocs; i a una altra, uns altres', () => {
    const x = plat([[64, 1, .6], [448, 1, 1]], 140, [[0, 512, 0, 30]]), fes = (llavor, des = 10, mes = {}) => tocs(x, { des, fins: 480, A: REPOS, dosi: 2, llavor, ...mes }).map(q => q.nom + '@' + q.seu);
    const a = fes('una'); assert.ok(a.length >= 2, a.join());
    for (const y of [fes('una'), fes('una', 13), fes('una', 21)]) assert.deepEqual(y, a);
    assert.ok(new Set(['una', 'dues', 'tres', 'quatre', 'cinc'].map(q => fes(q).join())).size >= 3);
});

test('paraula: A es queda a mitja frase, la diu B sola i sense greus, i a l\'1 cau; no canten mai alhora', () => {
    const PA = 60 / 140, PB = 60 / 143, diu = (P, xs) => xs.map(([t, c, d = .8]) => [t, c * P, (c + d) * P, .9]);
    const a = plat([[64, 1, .5], [384, 1, .9], [48, 1, .5]], 140, [[0, 480, 95, 90]]), b = plat([[64, 1, .4], [32, 0, .6], [480, 1, 1], [64, 1, .5]], 143, [[88, 20, 95, 95]]);
    a.paraules = diu(PA, [['give', 298], ['me', 299], ['the', 300], ['moonlight', 301.9]]); b.paraules = diu(PB, [['oh', 88], ['moonlight', 94, 1.6], ['again', 97]]);
    const p = fes1('paraula', b, {}, a); assert.deepEqual([p.rutina, p.meu, p.seu], ['paraula', 96, 304]);
    const cops = [];
    segueix(p, 143, (t, A, B, x) => {
        if (t < -2.2) assert.ok(A > .95 && B < 1e-3, `encara és d'A: ${t}`);
        else if (t > -1.95 && t < 6) assert.ok(A < 1e-3 && B > .4, `ja és de la nova: ${t}`);
        else assert.ok(Math.min(A, B) < 1e-3, `totes dues al ${t}`);
        if (t > -1.9 && t < -.05) assert.ok(x.c[1].m.baix < .02, `la paraula, sense greus: ${x.c[1].m.baix}`);
        if (t > .3 && t < 6) assert.ok(x.c[1].m.baix > .4 && x.c[1].m.hp < .02, 'i la caiguda, sencera');
        if (t > -14 && t < -2.2) cops.push([t, x.p[0].pos / PA / SR]);
    });
    // A no arriba mai a dir-la: la volta s'acaba just on comença
    for (const [t, c] of cops) assert.ok(c < 301.9 && c > 297.7, `al ${t.toFixed(2)} s'hi sent el cop ${c.toFixed(2)}`);
    // Si es toquen, res pel mig; si la nova triga una mica més a dir-la, l'eco de la pregunta omple el forat
    const eco = q => q.linia.filter(e => e.plat === 'A' && e.fes === 'eco' && e.val > 0 && e.t < 0); assert.equal(eco(p).length, 0);
    const tard = fes1('paraula', b, {}, { ...a, paraules: diu(PA, [['give', 298], ['me', 299], ['the', 300], ['moonlight', 301.65]]) }); assert.equal(tard.rutina, 'paraula'); assert.equal(eco(tard).length, 1);
    // Sense paraules, o si la nova no diu la mateixa, no hi és
    assert.notEqual(fes1('paraula', { ...b, paraules: null }, {}, a).rutina, 'paraula'); assert.notEqual(fes1('paraula', { ...b, paraules: diu(PB, [['sunrise', 94]]) }, {}, a).rutina, 'paraula');
});
