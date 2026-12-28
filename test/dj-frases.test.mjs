// DJ, les frases: ningú no es queda amb la paraula a la boca, ni el que se'n va ni el que arriba.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const { frases, tall, escolta, cuida, valors } = req('../dj-frases.js'), { prepara } = req('../dj-rutines.js'), { cues } = req('../dj-estructura.js'), { candidats } = req('../dj-mostres.js');
const BPM = 140, PER = 60 / BPM, PAS = .1;
const REPOS = { baix: .5, mig: .5, alt: .5, vol: 1, eco: 0, hp: 0, lp: 0, filtre: .5, pong: 0, ecoT: 0, rev: 0, aire: 0, to: 0, bomba: 0, gel: 0 }, repos = () => ({ A: { ...REPOS }, B: { ...REPOS } });
/** Un plat fet de trossos [cops, bombo, ple], i qui canta: [[de, fins]…], en cops. */
function plat(trossos, canta = [], { mel = 10, bpm = BPM } = {}) {
    const per = 60 / bpm, n = trossos.reduce((a, t) => a + t[0], 0), forca = new Uint8Array(n), veu = new Uint8Array(Math.ceil(n * per / PAS));
    let c = 0;
    for (const [llarg, b, ple] of trossos) for (let i = 0; i < llarg; i++) forca[c++] = (b ? 128 : 0) | Math.round(ple * 127);
    for (let i = 0; i < veu.length; i++) { const t = (i + .5) * PAS / per; if (canta.some(([a, z]) => t >= a && t < z)) veu[i] = 95; }
    return { bpm, primer: 0, mapa: [[0, 0, per]], frase: [[0, 0]], inici: 0, forca, escala: 1, confianca: 1, durada: n * per, genere: 'trance', veu: { pas: PAS, veu, mel: new Uint8Array(veu.length).fill(mel) }, ondes: null };
}
const PISTA = [[512, 1, 1]], prop = (a, b, on) => assert.ok(Math.abs(a - b) < .35, `${on}: ${a} ${b}`);
const linia = (...xs) => xs.map(([t, plat, fes, mes]) => ({ t, plat, fes, ...(typeof mes === 'object' ? mes : { val: mes }) }));

test('les frases: agafar aire no n\'és el final, un soroll no n\'és cap, i una tirada sense fi es parteix on la veu afluixa', () => {
    const f = frases(plat(PISTA, [[32, 36], [36.6, 40], [50, 50.4], [64, 71.5], [74, 80]]));
    assert.equal(f.length, 3, JSON.stringify(f));
    prop(f[0].cop, 32, 'comença'); prop(f[0].fi, 40, 'acaba'); prop(f[1].fi, 71.5, 'la segona'); prop(f[2].cop, 74, 'la tercera');
    const x = plat(PISTA, [[100, 130]]), k = Math.round(116 * PER / PAS); for (let i = k - 1; i <= k + 1; i++) x.veu.veu[i] = 45;
    const g = frases(x); assert.equal(g.length, 2); prop(g[0].fi, 116, 'on respira');
    assert.deepEqual(frases({ ...plat(PISTA), veu: null }), []); assert.equal(tall([], 10), 0);
    assert.ok(tall(f, 36) > .8 && tall(f, 45) === 0 && tall(f, 32.2) === 0 && tall(f, 39.9) === 0);
    // Si algú toca la graella, es tornen a comptar
    const y = plat(PISTA, [[32, 40]]); frases(y); y.mapa = [[0, 0, PER / 2]]; prop(frases(y)[0].cop, 64, 'el doble de cops');
});

test('escoltar una mescla: qui es queda a mitges, qui entra començat i qui canta a sobre de qui', () => {
    const a = plat(PISTA, [[196, 204]]), b = plat(PISTA, [[60, 70]]), quin = (l, p = {}, de = a) => escolta({ linia: l, fi: 8, p: { seu: 200, meu: 64, ...p } }, { de, a: b, repos: repos() });
    const talla = quin(linia([-4, 'B', 'entra', { cop: 60 }], [0, 'A', 'vol', 0], [0, null, 'creuat', 1]));
    assert.deepEqual(talla.on.map(y => y.mena + y.plat).sort(), ['entraB', 'surtA'], JSON.stringify(talla.on)); assert.ok(talla.surt > .8 && talla.entra > .8 && talla.alhora === 0);
    const alhora = quin(linia([-8, 'B', 'entra', { cop: 56 }], [-8, null, 'creuat', .5], [6, 'A', 'vol', 0]));
    assert.ok(alhora.alhora > 6 && alhora.surt === 0 && alhora.entra === 0, JSON.stringify(alhora));
    // Amb els mitjos tancats no se la sent; i entre frase i frase es pot tallar tant com es vulgui
    const net = quin(linia([-2, 'B', 'entra', { cop: 72 }], [6, 'A', 'vol', 0], [6, null, 'creuat', 1])); assert.deepEqual([net.on.length, net.alhora], [0, 0]);
    const volta = quin(linia([-3, 'A', 'bucle', { cop: 197, temps: 1 }], [0, 'A', 'vol', 0])); assert.ok(volta.surt > .7, 'una volta a mitja frase també la talla');
    // Un redoble que repeteix mitja frase quatre cops, i després cau on ja no canta ningú
    const roda = quin(linia([-16, 'A', 'bucle', { cop: 184, temps: 4 }], [-8, 'A', 'bucle', { cop: 184, temps: 2 }], [0, 'A', 'vol', 0]), {}, plat(PISTA, [[185, 192]])); assert.ok(roda.surt > .7 && roda.on.length === 1, JSON.stringify(roda.on));
    assert.equal(quin(linia([-16, 'A', 'bucle', { cop: 184, temps: 4 }], [0, 'A', 'vol', 0]), {}, plat(PISTA, [[185, 187.8]])).surt, 0, 'una frase que hi cap sencera es pot repetir');
});

test('arreglar-la: el que no toca calla, i els mitjos tornen on eren', () => {
    // B comença a sonar a mitja frase, amb molta estona per endavant: la primera que se sent és la següent
    const a = plat(PISTA), b = plat(PISTA, [[34, 44], [48, 60]]), c = { de: a, a: b, k: 1, repos: repos() };
    const x = { rutina: 'capes', junts: true, fi: 4, p: { seu: 200, meu: 64, llarg: 0, baix: 0 }, linia: linia([-24, 'B', 'entra', { cop: 40 }], [-24, null, 'creuat', .5], [-20, 'B', 'mig', { de: .5, fins: .3, dura: 16, corba: 'lineal' }], [0, 'B', 'mig', .5], [0, 'A', 'vol', 0]) };
    assert.ok(escolta(x, c).entra > .8);
    const y = cuida(x, c), mig = valors(y.x.linia, 'B', 'mig', .5);
    assert.ok(y.v.entra < .1 && y.lleig < .2, JSON.stringify(y.v.on));
    assert.equal(mig.a(-22), 0); assert.ok(Math.abs(mig.a(-10) - .375) < .01, `la rampa segueix on aniria: ${mig.a(-10)}`); assert.equal(mig.a(1), .5);
    // Una mescla que ja estava bé no es toca
    const bona = { ...x, linia: linia([-4, 'B', 'entra', { cop: 60 }], [0, 'A', 'vol', 0], [0, null, 'creuat', 1]) }; assert.equal(cuida(bona, c).x, bona);
});

test('arreglar-la: si la frase de B comença abans de l\'1, se la sent des del principi, sense greus fins que cau', () => {
    const a = plat(PISTA), b = plat(PISTA, [[62, 70]]), c = { de: a, a: b, k: 1, repos: repos() };
    const x = { rutina: 'redoble', junts: true, fi: 8, p: { seu: 200, meu: 64, llarg: 0, baix: 0 }, linia: linia([-1, 'B', 'entra', { cop: 63, junts: true, clau: true }], [0, null, 'creuat', .5], [0, 'A', 'vol', 0]) };
    const { x: y, v } = cuida(x, c); assert.ok(v.entra < .1, JSON.stringify(v.on));
    const val = (f, t) => valors(y.linia, 'B', f, REPOS[f]).a(t), entra = y.linia.filter(e => e.fes === 'entra');
    assert.ok(entra.length === 1 && Math.abs(entra[0].t - 64 + entra[0].cop - 2 * entra[0].t) < 1e-6, 'segueix clavada: el cop 64 cau a l\'1');
    assert.ok(val('vol', -1) > .8 && val('baix', -1) === 0 && val('vol', -2.4) === 0); assert.deepEqual([val('vol', 0), val('baix', 0), val('hp', 0)], [1, .5, 0]);
});

test('arreglar-la: B dona voltes en un bucle i la seva frase comença abans de l\'1: el bucle es deixa anar abans, i cau al mateix lloc', () => {
    const a = plat(PISTA), b = plat(PISTA, [[62, 70]]), c = { de: a, a: b, k: 1, repos: repos() };
    const x = { rutina: 'bandes', junts: true, fi: 16.25, p: { seu: 200, meu: 64, llarg: 16, baix: 0 }, linia: linia([-32, 'B', 'entra', { cop: 80 }], [-32, 'B', 'bucle', { cop: 80, temps: 8 }], [-32, 'B', 'baix', 0], [-32, 'B', 'mig', 0], [-32, null, 'creuat', .5],
        [0, 'B', 'bucle', { temps: 0 }], [0, 'B', 'salta', { cop: 64 }], [0, 'B', 'mig', .5], [0, 'B', 'baix', .5], [0, 'A', 'baix', 0], [16, 'A', 'vol', 0]) };
    assert.ok(escolta(x, c).entra > .8);
    const y = cuida(x, c), salta = y.x.linia.filter(e => e.plat === 'B' && e.fes === 'salta'), mig = valors(y.x.linia, 'B', 'mig', .5), baix = valors(y.x.linia, 'B', 'baix', .5);
    assert.ok(y.v.entra < .1, JSON.stringify(y.v.on)); assert.equal(salta.length, 1);
    assert.ok(Math.abs(salta[0].cop - salta[0].t - 64) < 1e-9 && salta[0].t < -2 && salta[0].t > -3, 'al 0 és al mateix cop de sempre');
    assert.ok(mig.a(-3) === 0 && mig.a(-1.9) === .5 && baix.a(-.5) === 0 && baix.a(.1) === .5, 'els mitjos s\'obren amb la frase; els greus, a l\'1');
    // Si la frase ja fa massa que corre, no: B s'espera a la següent, com sempre
    const lluny = { ...c, a: plat(PISTA, [[50, 70]]) }; assert.equal(cuida(x, lluny).x.linia.find(e => e.plat === 'B' && e.fes === 'salta').t, 0);
});

test('el que es treu d\'una cançó són frases senceres', () => {
    const x = plat([[64, 1, .8], [64, 0, .6], [320, 1, 1]], [[70, 73.5], [80, 87.5], [100, 120], [130, 131.8], [140, 144], [144.8, 147]]), dins = (c, l) => frases(x).some(f => f.cop >= c - .6 && f.fi <= c + l + .6 && f.fi > c + l - 1.6);
    const veus = candidats(x).filter(c => c.mena === 'veu'); assert.ok(veus.length >= 2);
    for (const v of veus) assert.ok(dins(v.cop, v.llarg), JSON.stringify(v));
    const c = cues(x); assert.ok(c.frase && dins(c.frase.cop, c.frase.llarg), JSON.stringify(c.frase));
    assert.ok(tall(frases(x), c.crit.cop) < .1 && tall(frases(x), c.crit.cop + 2) < .1, JSON.stringify(c.crit));
});

test('i a les mescles de debò: canti qui canti, gairebé mai no es talla ningú', () => {
    let q = 11, dolentes = 0, n = 0;
    const dau = () => { q = (q * 48271) % 2147483647; return q / 2147483647; };
    const canco = () => { const canta = []; for (let c = 8 + dau() * 12; c < 420;) { const l = 3 + dau() * 6; canta.push([c, c + l]); c += l + 1.5 + dau() * 10; } return plat([[32, 1, .6], [32, 0, .6], [256, 1, 1], [32, 0, .7], [96, 1, 1]], canta, { mel: 50, bpm: 136 + Math.floor(dau() * 8) }); };
    for (let i = 0; i < 60; i++) {
        const a = canco(), b = canco(), k = b.bpm / a.bpm, p = prepara(a, b, { des: 60, xoc: dau() * .3, dosi: 2, firma: true, viu: { des: 200, fins: 300 }, atzar: dau, repos: repos() });
        const v = escolta({ linia: p.linia, fi: p.fi, p }, { de: a, a: b, k: p.junts ? 1 : k, repos: repos() });
        n++; if (v.on.some(y => y.v > .35) || v.alhora > 1.5) dolentes++;
    }
    assert.ok(dolentes <= 5, `${dolentes} de ${n}`);
});

test('el que l\'oïda es pensa que queda d\'una veu amb els mitjos abaixats és el que en queda de debò', () => {
    const Plats = req('../dj-motor.js').nucliPlats(), SR = 48000, { eq } = req('../dj-frases.js');
    const surt = (hz, mig) => {
        const x = new Plats(SR), o = Array.from({ length: 5 }, () => [new Float32Array(128), new Float32Array(128)]); let e = 0;
        x.ordre({ k: 'carrega', d: 0, canals: [new Float32Array(SR).map((_, i) => .4 * Math.sin(2 * Math.PI * hz * i / SR))], bpm: 120, primer: 0 });
        x.ordre({ k: 'mandos', d: 0, v: { mig }, creuat: 0, fix: {} }); x.creuat = 0; x.ordre({ k: 'toca', d: 0, on: true });
        for (let i = 0; i < 300; i++) { x.omple(o, 128); if (i >= 200) for (const v of o[4][0]) e += v * v; }
        return e;
    };
    const veu = [700, 900, 1300, 2000, 3000], queda = v => Math.sqrt(veu.reduce((n, hz) => n + surt(hz, v) / surt(hz, .5), 0) / veu.length);
    for (const v of [.4, .3, .24, .15, .06]) assert.ok(Math.abs(20 * Math.log10(eq(v) / queda(v))) < 1.2, `${v}: ${eq(v).toFixed(2)}, i de debò ${queda(v).toFixed(2)}`);
});

test('una mescla s\'aguanta sobre un bombo: sense base massa estona, de veu a veu, o amb els tons que grinyolen, no val', () => {
    const { mira } = req('../dj-estructura.js'), { fonament } = req('../dj-frases.js');
    const quin = (a, b, l, mes = {}) => fonament({ linia: l, fi: 1, p: { seu: 200, meu: 64 } }, { S: mira(a), E: mira(b), de: a, a: b, k: 1, repos: repos(), xoc: 0, ...mes });
    const tall0 = linia([0, 'B', 'entra', { cop: 64 }], [0, 'A', 'vol', 0], [0, null, 'creuat', 1]);
    // Bombo fins a l'1 i des de l'1; i un buit de quatre compassos abans de caure, que és com ha de ser
    assert.equal(quin(plat(PISTA), plat(PISTA), tall0).lleig, 0);
    assert.equal(quin(plat([[184, 1, 1], [328, 0, .6]]), plat(PISTA), tall0).lleig, 0);
    // Trenta-sis cops sense bombo abans de caure
    const llarg = quin(plat([[164, 1, 1], [348, 0, .6]]), plat(PISTA), tall0); assert.equal(llarg.buit, 36); assert.ok(llarg.lleig > 1.5, JSON.stringify(llarg));
    // El bombo hi és, però amb els greus tancats no se'l sent
    assert.ok(quin(plat(PISTA), plat(PISTA), [...tall0, ...linia([-40, 'A', 'baix', 0])]).buit >= 40);
    // D'una veu sola a una altra veu sola
    const veus = quin(plat([[190, 1, 1], [322, 0, .5]], [[191, 199]]), plat([[76, 0, .5], [436, 1, 1]], [[64, 74]]), tall0); assert.ok(veus.nues >= 16 && veus.lleig > 1.5, JSON.stringify(veus));
    // La melodia de B sobre el baix d'A: si els tons lliguen, bé; si no, tan poca estona com es pugui
    const junts = linia([-32, 'B', 'entra', { cop: 32 }], [-32, 'B', 'baix', 0], [-32, null, 'creuat', .5], [0, 'B', 'baix', .5], [0, 'A', 'vol', 0]), mel = { mel: 90 };
    assert.equal(quin(plat(PISTA), plat(PISTA, [], mel), junts).lleig, 0);
    const xoca = quin(plat(PISTA), plat(PISTA, [], mel), junts, { xoc: .6 }); assert.ok(xoca.xoquen >= 31 && xoca.lleig > 1.5, JSON.stringify(xoca));
});

// Un acord fins a un cop, i des d'allà un altre
const amb = (x, acords, afina = 0) => { const pas = .75, n = new Uint8Array(Math.ceil(x.durada / pas) * 12).fill(4); for (let c = 0; c * 12 < n.length; c++) for (const q of acords.filter(a => a[0] * PER <= c * pas + .01).at(-1)[1]) n[c * 12 + ((q % 12) + 12) % 12] = 120; return { ...x, veu: { ...x.veu, notes: { pas, afina, n } } }; };
test('els tons es miren al tros on es troben, i no a la cançó sencera', () => {
    const { mira } = req('../dj-estructura.js'), { fonament } = req('../dj-frases.js'), DO = [0, 4, 7], junts = linia([-32, 'B', 'entra', { cop: 32 }], [-32, 'B', 'baix', 0], [-32, null, 'creuat', .5], [0, 'B', 'baix', .5], [0, 'A', 'vol', 0]);
    const A = plat(PISTA), B = plat(PISTA, [], { mel: 90 }), mes = (n, xs) => xs.map(q => q + n);
    const quin = (a, b, o) => fonament({ linia: junts, fi: 1, p: { seu: 200, meu: 64 } }, { S: mira(a), E: mira(b), de: a, a: b, k: 1, repos: repos(), xoc: 0, puja: 0, ...o });
    const a = amb(A, [[0, DO]]);
    assert.equal(quin(a, amb(B, [[0, DO]])).lleig, 0);
    // El mateix to a la fitxa, però al tros on es troben, un semitò de diferència
    const xoca = quin(a, amb(B, [[0, mes(1, DO)], [100, DO]])); assert.ok(xoca.xoquen >= 31 && xoca.lleig > 1, JSON.stringify(xoca));
    // I a l'inrevés: la fitxa diu que no, i allà lliguen
    assert.equal(quin(a, amb(B, [[0, DO], [100, mes(1, DO)]]), { xoc: .8 }).lleig, 0);
    // Si B es mou un semitò, o si està afinada un semitò més avall, compta com sonarà
    assert.equal(quin(a, amb(B, [[0, mes(1, DO)]]), { puja: -1 }).lleig, 0);
    assert.equal(quin(a, amb(B, [[0, mes(1, DO)]], -.4), { puja: -.6 }).lleig, 0);
    // Sense les notes d'una de les dues, o sense saber quant es mou, com sempre: el to de tota la cançó
    for (const [b, o] of [[B, {}], [amb(B, [[0, DO]]), { puja: null }]]) { assert.equal(quin(a, b, o).lleig, 0); assert.ok(quin(a, b, { ...o, xoc: .6 }).lleig > 1.5); }
});

test('els tons també xoquen quan només se sent el fons: es compara amb els dotze tons que podria tenir', () => {
    const { mira } = req('../dj-estructura.js'), { fonament } = req('../dj-frases.js'), LA = [9, 0, 4], junts = linia([-32, 'B', 'entra', { cop: 32 }], [-32, null, 'creuat', .5], [0, 'A', 'vol', 0]);
    // Cap de les dues no té melodia a la fitxa: només baix i notes de fons
    const a = amb(plat(PISTA), [[0, LA]]), quin = (acord, puja = 0, l = junts) => { const b = amb(plat(PISTA), [[0, acord]]); return fonament({ linia: l, fi: 1, p: { seu: 200, meu: 64 } }, { S: mira(a), E: mira(b), de: a, a: b, k: 1, repos: repos(), xoc: 0, puja }); };
    assert.equal(quin(LA).lleig, 0, 'el mateix acord');
    assert.equal(quin([0, 4, 7]).lleig, 0, 'el relatiu');
    const xoca = quin(LA.map(q => q + 1)); assert.ok(xoca.xoquen > 24 && xoca.lleig > 1.5, JSON.stringify(xoca));
    assert.equal(quin(LA.map(q => q + 1), -1).lleig, 0, 'compta com sonarà');
    // A mig semitò de l'acord bo ja frega, però no tant com un de sencer
    const mig = quin(LA, .5); assert.ok(mig.lleig > 0 && mig.xoquen <= xoca.xoquen, JSON.stringify(mig));
    // I si B entra amb els greus i els mitjos tancats, no hi ha res que pugui xocar
    assert.equal(quin(LA.map(q => q + 1), 0, [...junts, ...linia([-32, 'B', 'baix', 0], [-32, 'B', 'mig', 0], [-32, 'B', 'alt', 0])]).xoquen, 0);
});

test('si a l\'hora de sortir A no té bombo, se\'n surt just abans que marxi, o quan ja ha tornat', () => {
    const { mira } = req('../dj-estructura.js'), b = plat([[64, 1, .5], [448, 1, 1]]);
    const on = trossos => { const a = plat(trossos), S = mira(a), xs = [1, 2, 3, 4, 5, 6].map(i => prepara(a, b, { des: 80, viu: { des: 346, fins: 410 }, repos: repos(), firma: true, dosi: 2, atzar: () => (i * .37) % 1 }).seu);
        for (const s of xs) { let n = 0; for (let c = s - 16; c < s; c++) n += S.bombo(c); assert.ok(n >= 12, `surt al ${s}, amb ${n} bombos als quatre compassos d'abans`); } return xs; };
    assert.ok(on([[320, 1, 1], [128, 0, .6], [256, 1, 1]]).every(s => s <= 336));                 // marxa poc abans: s'hi avança
    assert.ok(on([[272, 1, 1], [144, 0, .6], [288, 1, 1]]).every(s => s > 416 && s <= 464));      // torna de seguida: s'espera
    assert.ok(on([[704, 1, 1]]).every(s => s >= 340 && s <= 412));                                // amb bombo pertot, on tocava
});

test('els aguts també s\'enduen veu: amb els mitjos i els aguts avall, una frase queda tallada', () => {
    // Amb els mitjos a .15 la veu encara se sent (.33); amb els aguts a .17 a sobre, ja no (.22, el que surt dels filtres de debò)
    const a = plat(PISTA, [[180, 192]]), b = plat(PISTA), quin = (...l) => escolta({ linia: linia(...l), fi: 8, p: { seu: 200, meu: 64 } }, { de: a, a: b, repos: repos() });
    assert.equal(quin([-15, 'A', 'mig', .15]).surt, 0, 'només els mitjos: segueix');
    assert.equal(quin([-15, 'A', 'alt', .17]).surt, 0, 'només els aguts: segueix');
    assert.ok(quin([-24, 'A', 'alt', .17], [-15, 'A', 'mig', .15]).surt > .7, 'tots dos: tallada');
});

test('un bombo solt cada compàs no és ritme: la sala s\'hi queda sense base igual', () => {
    const { fonament } = req('../dj-frases.js'), { mira } = req('../dj-estructura.js'), b = plat(PISTA);
    const buit = tros => { const a = plat([[160, 1, 1], ...tros, [312, 1, 1]]); return fonament({ linia: linia([0, 'B', 'entra', { cop: 64 }], [0, null, 'creuat', 1]), fi: 8, p: { seu: 200, meu: 64 } }, { S: mira(a), E: mira(b), de: a, a: b, repos: repos() }).buit; };
    assert.ok(buit(Array.from({ length: 10 }, () => [[1, 1, .7], [3, 0, .5]]).flat()) > 30, 'un de cada quatre: quaranta cops sense base');
    assert.ok(buit(Array.from({ length: 20 }, () => [[1, 1, .7], [1, 0, .5]]).flat()) < 3, 'un de cada dos ja fa ballar');
    assert.ok(buit([[40, 1, 1]]) < 1);
});

test('la mescla sencera es tria amb les notes d\'on es troben, i duu apuntat el que no ha pogut arreglar', () => {
    const DO = [0, 4, 7], mes = DO.map(q => q + 1), A = plat(PISTA), B = plat([[64, 1, .5], [448, 1, 1]], [], { mel: 90 });
    const lleig = (b, o = {}) => { let n = 0; for (let i = 1; i < 9; i++) n += prepara(amb(A, [[0, DO]]), b, { des: 100, viu: { des: 300, fins: 360 }, repos: repos(), firma: true, dosi: 1, nomes: 'blend', puja: 0, atzar: () => i * .37 % 1, ...o }).lleig; return n; };
    assert.ok(lleig(amb(B, [[0, mes]])) > lleig(amb(B, [[0, DO]])) + 2, `${lleig(amb(B, [[0, mes]]))} ${lleig(amb(B, [[0, DO]]))}`);
    assert.ok(lleig(amb(B, [[0, mes]]), { puja: -1 }) < lleig(amb(B, [[0, mes]])) - 2);
});

test('si cap sortida d\'A no ho deixa net, es busca una altra entrada de B', () => {
    const DO = [0, 4, 7], mes = DO.map(q => q + 1), A = amb(plat(PISTA), [[0, DO]]);
    // B té dues gotes: la primera, la que faria servir sempre, grinyola amb A; la segona, no
    const B0 = plat([[64, 1, .5], [32, 0, .3], [96, 1, 1], [32, 0, .3], [288, 1, 1]], [], { mel: 90 }), c = cues(B0, true);
    assert.ok(c.altres.length && c.altres.length <= 4, JSON.stringify(c.altres)); assert.ok(c.altres.every(g => Math.abs(g.cop - c.gota.cop) >= 16 && g.v <= c.gota.v));
    const bona = c.altres[0].cop, B = amb(B0, bona > c.gota.cop ? [[0, mes], [bona - 48, DO]] : [[0, DO], [bona + 40, mes]]);
    const xs = [1, 2, 3, 4, 5, 6, 7, 8].map(i => prepara(A, B, { des: 100, viu: { des: 300, fins: 360 }, repos: repos(), firma: true, dosi: 1, nomes: 'capes', puja: 0, atzar: () => i * .37 % 1 }));
    assert.ok(xs.some(p => p.rutina === 'capes' && Math.abs(p.meu - c.gota.cop) >= 16 && p.lleig < .3), JSON.stringify(xs.map(p => [p.rutina, p.meu, p.lleig])));
    // Si algú ha triat per on entra, es respecta
    assert.equal(prepara(A, B, { des: 100, fix: 96, viu: { des: 300, fins: 360 }, repos: repos(), firma: true, dosi: 1, nomes: 'capes', puja: 0, atzar: () => .3 }).meu, 96);
});
