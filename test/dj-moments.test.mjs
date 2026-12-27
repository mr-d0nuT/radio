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
    assert.ok(Math.max(...so) < .6, `${Math.max(...so)}`);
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
const { prepara, quinTo } = req('../dj-rutines.js');
const { guanyCreuat } = Plats;
const REPOS = { baix: .5, mig: .5, alt: .5, vol: 1, eco: 0, hp: 0, lp: 0, filtre: .5, pong: 0, ecoT: 0, rev: 0, aire: 0, to: 0, bomba: 0, gel: 0 };
/** Un plat fet de trossos [cops, bombo 0…1, ple 0…1], i qui canta: [[cop, llarg, veu, mel]…], de 0 a 100. */
function plat(trossos, bpm, canta = []) {
    const per = 60 / bpm, n = trossos.reduce((a, t) => a + t[0], 0), forca = new Uint8Array(n), pas_ = .25, veu = new Uint8Array(Math.ceil(n * per / pas_)), mel = new Uint8Array(veu.length);
    let c = 0;
    for (const [llarg, b, ple] of trossos) for (let i = 0; i < llarg; i++) forca[c++] = (b > .5 ? 128 : 0) | Math.round(ple * 127);
    for (const [a, l, v, m] of canta) for (let i = Math.round(a * per / pas_); i < Math.round((a + l) * per / pas_) && i < veu.length; i++) { veu[i] = v; mel[i] = m; }
    return { bpm, primer: 0, mapa: [[0, 0, per]], frase: [[0, 0]], inici: 0, forca, escala: 1, confianca: 1, durada: n * per, genere: 'makina', veu: { pas: pas_, veu, mel }, ondes: null };
}
const A = () => plat([[64, 1, .8], [192, 1, 1], [128, 1, 1], [64, 1, .5]], 140, [[180, 76, 0, 80]]);
/** B: un respir amb melodia, la caiguda al 96, i un crit cantat al 128. */
const B = (bpm = 143) => plat([[64, 1, .4], [32, 0, .6], [480, 1, 1], [64, 1, .5]], bpm, [[60, 36, 0, 80], [128, 3, 95, 60]]);
const fets = new Map(), soroll = (s, bpm) => { const clau = s + '·' + bpm; if (!fets.has(clau)) fets.set(clau, soroll_(s, bpm)); return fets.get(clau); };
const soroll_ = (s, bpm) => { let q = 5; return new Float32Array(SR * s).map((_, i) => { q = (q * 16807) % 2147483647; const f = (i / SR * bpm / 60) % 1; return .3 * Math.sin(2 * Math.PI * 330 * i / SR) + (f < .12 ? .5 * Math.sin(2 * Math.PI * 55 * i / SR) : 0) + .02 * (q / 1073741823 - 1); }); };

for (const quina of ['escalada', 'engany', 'suspes', 'quequeig', 'scratch']) test(`${quina}: a cada intensitat, tot a temps, sense dos greus alhora, i la taula queda com estava`, () => {
    for (const dosi of [0, 1, 2]) for (const q of [.05, .5, .95]) for (const bpm of ['suspes', 'escalada'].includes(quina) ? [143, 172] : [143]) {
        const on = `${quina} ${dosi} ${q} ${bpm}`, p = prepara(A(), B(bpm), { des: 60, xoc: 0, nomes: quina, firma: true, dosi, viu: { des: 150, fins: 260 }, atzar: () => q, repos: { A: { ...REPOS }, B: { ...REPOS, to: 1 } } });
        assert.equal(p.rutina, quina, on);
        assert.ok(p.seu >= 150 && p.seu <= 268 && p.inici >= -33 && p.fi <= 24, `${on}: ${p.seu} ${p.inici} ${p.fi}`);
        const x = taula([[soroll(130, 140), 140], [soroll(150, bpm), bpm]]);
        x.ordre({ k: 'ves', d: 0, pos: (p.seu - 36) * 60 / 140 * SR }); engega(x);
        x.ordre({ k: 'linia', id: 1, ref: 0, seu: p.seu, fi: p.fi, linia: p.linia.map(e => ({ ...e, d: e.plat ? 'AB'.indexOf(e.plat) : -1 })) });
        let dos = 0, buit = 0, calla = 0, cau = null, alt = 0;
        const o = Array.from({ length: 5 }, () => [new Float32Array(128), new Float32Array(128)]), junts = p.junts;
        for (let i = 0, n = (38 + p.fi) * 60 / 140 * SR / 128; i < n; i++) {
            x.omple(o, 128);
            if (!x.linia) continue;
            const t = x.linia.t, cr = guanyCreuat(x.creuat, x.corba), v = x.c.map((c, d) => c.m.vol ** 2 * cr[d] * x.p[d].toca), so = forca(o[4][0]);
            dos = Math.max(dos, Math.min(...x.c.map((c, d) => v[d] * (c.m.baix > .3 && c.m.hp < .25))));
            calla = so < .004 && t < 2 ? calla + 128 / SR * 140 / 60 : 0; buit = Math.max(buit, calla); alt = Math.max(alt, ...o[4][0].map(Math.abs));
            if (cau === null && t >= .5) cau = junts ? x.p[1].pos / (60 / bpm * SR) - t : p.meu;
        }
        assert.ok(dos < .05, `${on}: dos greus ${dos}`); assert.ok(buit <= .7, `${on}: ${buit} cops en silenci`); assert.ok(alt < 2.2, `${on}: ${alt}`);
        assert.ok(Math.abs(cau - p.meu) < .03, `${on}: B és al ${cau}, i no al ${p.meu}`);
        assert.deepEqual([x.fet, x.p[0].toca, x.p[1].toca, x.creuat, x.corba, x.p[1].bucle, x.p[1].grata], [1, false, true, 1, 0, null, null], on);
        assert.deepEqual(['baix', 'mig', 'alt', 'vol', 'hp', 'lp', 'eco', 'rev', 'aire', 'to', 'bomba', 'gel'].map(k => +x.c[1].m[k].toFixed(6)), [.5, .5, .5, 1, 0, 0, 0, 0, 0, 1, 0, 0], on);
        assert.deepEqual(['aire', 'rev', 'gel', 'bomba', 'to'].map(k => +x.c[0].m[k].toFixed(6)), [0, 0, 0, 0, 0], on);
    }
});

test('els moments només es fan amb qui s\'hi presta', () => {
    const op = { des: 60, firma: true, dosi: 2, viu: { des: 150, fins: 260 }, atzar: () => .5, repos: { A: REPOS, B: REPOS } }, surt = (nom, a, b, mes = {}) => prepara(a, b, { ...op, ...mes, nomes: nom }).rutina === nom;
    const muda = plat([[64, 1, .4], [32, 0, .6], [320, 1, 1], [64, 1, .5]], 143, [[60, 36, 0, 80], [128, 3, 0, 60]]), sense = plat([[96, 1, .4], [320, 1, 1], [64, 1, .5]], 143);
    assert.ok(!surt('scratch', A(), muda), 'sense una paraula no es rasca'); assert.ok(!surt('suspes', A(), sense), 'sense respir no hi ha res que creixi');
    assert.ok(!surt('engany', A(), sense), 'si B no canta abans de caure, l\'engany seria un forat'); assert.ok(!surt('quequeig', A(), B(), { xoc: 1 }));
    const canta = plat([[64, 1, .8], [320, 1, 1], [64, 1, .5]], 140, [[0, 400, 95, 40]]);
    for (const r of ['scratch', 'quequeig']) assert.ok(!surt(r, canta, B()), r + ': a sobre d\'algú que canta, no');
    // Dos tempos que no casen: la nota congelada hi va igual, i B entra al seu
    const p = prepara(A(), B(172), { ...op, nomes: 'suspes' }); assert.deepEqual([p.rutina, p.junts, p.meu + 32], ['suspes', false, 96]);
});

test('un semitò, si així lliguen; i mai amunt si ja va massa de pressa', () => {
    const xoc = bo => to => (to === bo ? 0 : .9);
    assert.deepEqual([quinTo(xoc(0)), quinTo(xoc(1)), quinTo(xoc(-1)), quinTo(xoc(5))], [0, 1, -1, 0]);
    assert.equal(quinTo(to => (to === 0 ? .55 : 0), 1.05), -1, 'més de pressa i més agut sona a revolucionat'); assert.equal(quinTo(to => (to === 0 ? .3 : 0)), 0, 'per poca cosa no val la pena');
});

const { tocs } = req('../dj-moments.js');
test('els tocs: a mitja cançó, pocs, lluny l\'un de l\'altre, on toca, i la cançó segueix on era', () => {
    const x = plat([[64, 1, .8], [128, 1, 1], [32, 0, .5], [256, 1, 1], [64, 1, .5]], 120, [[64, 128, 0, 60], [192, 28, 0, 80], [280, 40, 90, 60]]), vistos = new Set(); let cap = 0;
    for (let i = 0; i < 60; i++) {
        let q = i * 7919 + 77; const ts = tocs(x, { des: 90, fins: 400, A: REPOS, dosi: i % 3, atzar: () => (q = q * 48271 % 2147483647) / 2147483647 });
        assert.ok(ts.length <= [1, 2, 2][i % 3]); if (!ts.length) cap++;
        ts.forEach((t, k) => { vistos.add(t.nom); assert.ok(t.seu % 16 === 0 && t.seu + t.inici >= 90 && t.seu + t.fi <= 400); if (k) assert.ok(t.seu - ts[k - 1].seu >= 64 && t.nom !== ts[k - 1].nom); if (t.nom === 'buit') assert.equal(t.seu, 224); if (t.nom === 'llanca') assert.equal(t.seu, 320); });
    }
    assert.deepEqual([...vistos].sort(), ['buit', 'llanca', 'repica', 'tall']); assert.ok(cap > 4 && cap < 30, `algunes cançons es deixen sonar: ${cap}`);
    // El que s'acaba de fer no es torna a fer
    let rep = 0; for (let i = 0; i < 40; i++) { let q = i * 6007 + 31; const t = tocs(x, { des: 90, fins: 400, A: REPOS, dosi: 2, darrers: ['tall', 'repica'], atzar: () => (q = q * 48271 % 2147483647) / 2147483647 }); if (t[0] && t.some(y => y.nom === 'tall')) rep++; }
    assert.ok(rep < 8, `${rep}`);
    for (const nom of vistos) {
        let t, q = 1; while (!t) t = tocs(x, { des: 90, fins: 400, A: REPOS, dosi: 2, atzar: () => (q = q * 48271 % 2147483647) / 2147483647 }).find(y => y.nom === nom);
        const y = taula([[soroll(240, 120), 120], [new Float32Array(SR), 120]]);
        y.ordre({ k: 'ves', d: 0, pos: (t.seu - 20) * PER }); engega(y);
        y.ordre({ k: 'linia', id: 1, ref: 0, seu: t.seu, fi: t.fi, linia: t.linia.map(e => ({ ...e, d: 0 })) });
        const so = toca(y, (20 + t.fi + 1) / 2);
        assert.equal(y.fet, 1); assert.ok(Math.abs(y.p[0].pos / PER - (t.seu + t.fi + 1)) < .02, `${nom}: ${y.p[0].pos / PER - t.seu}`);
        for (const k in REPOS) assert.ok(Math.abs(y.c[0].m[k] - REPOS[k]) < 1e-6, nom + ' ' + k);
        assert.ok(pas(so) < .45, `${nom}: ${pas(so)}`);
    }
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

test('una sorpresa no es repeteix al cap de poc', () => {
    const op = { des: 60, xoc: 0, firma: true, dosi: 2, viu: { des: 150, fins: 260 }, atzar: () => .5 }, punts = (r, passat) => (prepara(A(), B(), { ...op, passat, repos: { A: { ...REPOS }, B: { ...REPOS } } }).candidats.find(c => c.rutina === r) || { punts: 0 }).punts;
    for (const r of ['escalada', 'scratch', 'suspes']) assert.ok(punts(r, ['capes', 'flota', r, 'anada']) < .4 * punts(r, ['capes', 'flota', 'anada', 'blend']) && punts(r, []) > 0, r);
    assert.equal(punts('redoble', ['capes', 'flota', 'redoble']), punts('redoble', ['capes', 'flota', 'anada']), 'les de cada dia, sí');
});
