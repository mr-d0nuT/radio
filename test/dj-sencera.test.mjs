// DJ, PRECÍS: cada cançó sona sencera, i al final només hi ha un canvi senzill.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const { prepara, preparaAra } = req('../dj-rutines.js'), { mira } = req('../dj-estructura.js'), { assaja, nota } = req('../dj-assaig.js'), { nucliPlats, creaMotor } = req('../dj-motor.js');
const Plats = nucliPlats(), SR = 48000, REPOS = { baix: .5, mig: .5, alt: .5, vol: 1, eco: 0, hp: 0, lp: 0, filtre: .5, pong: 0, ecoT: 0, rev: 0, aire: 0 };

/** Trams [cops, bombo?, força], i el que s'hi canta [cop, llarg, veu, melodia]. */
function plat(trams, bpm = 128, canten = []) {
    const forca = trams.flatMap(([n, b, e]) => Array(n).fill((b ? 128 : 0) + Math.round(e * 100))), per = 60 / bpm, durada = forca.length * per, n = Math.ceil(durada / .1), veu = { pas: .1, veu: new Uint8Array(n), mel: new Uint8Array(n) };
    for (const [c, l, a, b] of canten) for (let i = Math.round(c * per / .1); i < (c + l) * per / .1 && i < n; i++) { veu.veu[i] = a; veu.mel[i] = b; }
    return { bpm, primer: 0, confianca: 1, mapa: [[0, 0, per]], frase: [[0, 0]], inici: 0, forca, escala: 1, durada, veu, genere: 'house' };
}
const op = (mes = {}) => ({ des: 16, xoc: 0, firma: true, dosi: 0, millor: true, atzar: () => .5, repos: { A: REPOS, B: REPOS }, ...mes });
const entra = p => p.linia.find(e => e.fes === 'entra'), para = p => p.linia.find(e => e.fes === 'para');
const CLUB = [[32, 1, .5], [128, 1, 1], [32, 0, .4], [128, 1, 1], [32, 1, .5]], CURTA = [[8, 0, .5], [152, 1, 1], [32, 0, .5], [96, 1, 1]];
const PARELLES = {
    'cues de ball': [plat(CLUB), plat(CLUB, 126)],
    'cançó que acaba de cop': [plat(CURTA, 124), plat(CLUB, 126)],
    'cap a una que comença de cop': [plat(CLUB), plat([[160, 1, 1], [32, 0, .4], [128, 1, 1]], 129)],
    'dues sense lloc': [plat([[256, 1, 1]], 120), plat([[256, 1, 1]], 122)],
    'tempos que no es poden ajuntar': [plat(CLUB, 100), plat(CLUB, 135)],
    'amb silenci al davant i al darrere': [plat([...CLUB, [12, 0, 0]]), plat([[6, 0, 0], ...CLUB], 127)],
};

test('precís: la que sona arriba al seu final, i la que ve comença pel principi', () => {
    for (const [nom, [A, B]] of Object.entries(PARELLES)) for (const xoc of [0, .5, 1]) {
        const p = prepara(A, B, op({ xoc })), S = mira(A), E = mira(B), on = `${nom}, xoc ${xoc}: ${p.motius.join('; ')}`;
        assert.ok(p.seu + para(p).t >= S.fi - .01, `${on} | s'atura al ${p.seu + para(p).t} de ${S.fi}`);
        assert.ok(p.seu + para(p).t <= S.fi + 6, on);
        const c = entra(p).cop; assert.ok(c >= E.i0 && [...Array(Math.max(0, Math.round(c - E.i0)))].every((_, i) => E.ple(E.i0 + i) < .02), `${on} | entra al ${c}`);
    }
});

test('precís: un sol gest, sense florituras: ni efectes, ni bucles, ni salts, ni trucs', () => {
    const NET = new Set(['entra', 'para', 'rampa', 'creuat', 'baix', 'mig', 'alt', 'corba']);
    for (const [nom, [A, B]] of Object.entries(PARELLES)) for (const xoc of [0, .5, 1]) for (const genere of ['house', 'makina', 'pop']) {
        const p = prepara({ ...A, genere }, { ...B, genere }, op({ xoc, passat: ['blend', 'blend'], atzar: () => .99 }));
        assert.ok(['blend', 'fosa'].includes(p.rutina), `${nom}: ${p.rutina}`); assert.deepEqual(p.trucs, []);
        for (const e of p.linia) assert.ok(NET.has(e.fes), `${nom}: ${e.fes}`);
        assert.equal(p.linia.filter(e => e.plat === 'B' && e.fes === 'entra').length, 1); assert.equal(p.linia.filter(e => e.fes === 'baix' && e.plat === 'A').length <= 1, true);
    }
});

test('precís: es troben a compàs, i com més cua i entrada buides, més estona', () => {
    const p = prepara(...PARELLES['cues de ball'], op()); assert.equal(p.rutina, 'blend');
    assert.equal(mira(PARELLES['cues de ball'][0]).pos(p.seu) % 8, 0); assert.equal(mira(PARELLES['cues de ball'][1]).pos(p.meu) % 16, 0);
    assert.ok(p.llarg >= 16, `${p.llarg}`);
    const q = prepara(...PARELLES['dues sense lloc'], op()); assert.ok(q.llarg <= p.llarg, `${q.llarg} ${p.llarg}`);
    // Tempos impossibles: mai dos bombos alhora fora de compàs
    const [A, B] = PARELLES['tempos que no es poden ajuntar'], r = prepara(A, B, op()); assert.equal(r.rutina, 'fosa'); assert.equal(entra(r).junts, undefined); assert.ok(entra(r).t > -1, 'l\'una darrere l\'altra');
});

test('precís: si totes dues canten, mai alhora', () => {
    const CANTA = plat([[256, 1, .8]], 124, [[0, 256, 95, 40]]), COMENCA = plat([[256, 1, .8]], 124, [[0, 256, 95, 40]]), p = prepara(CANTA, COMENCA, op()), S = mira(CANTA);
    assert.ok(S.fi - (p.seu + entra(p).t) <= 6, `se senten juntes ${S.fi - (p.seu + entra(p).t)} cops`);
});

test('precís: mentre canvien, els greus els té una i només una, i cap forat', () => {
    const val = (p, plat, fes, t, v) => { for (const e of p.linia.filter(e => e.fes === fes && e.plat === plat).sort((a, b) => a.t - b.t)) { if (t < e.t) break; v = e.dura ? (e.de ?? v) + (e.fins - (e.de ?? v)) * Math.min(1, (t - e.t) / e.dura) : e.val ?? e.fins; } return v; };
    for (const nom of ['cues de ball', 'cançó que acaba de cop', 'cap a una que comença de cop']) {
        const p = prepara(...PARELLES[nom], op()); if (p.rutina !== 'blend') continue;
        for (let t = entra(p).t; t < p.llarg; t += .25) {
            const a = val(p, 'A', 'baix', t, .5), b = val(p, 'B', 'baix', t, .5), x = p.linia.filter(e => e.fes === 'creuat').reduce((x, e) => (t < e.t ? x : e.de + (e.fins - e.de) * Math.min(1, (t - e.t) / e.dura)), 0);
            assert.ok(a < .3 || b < .3 || Math.abs(t - p.baix) <= 1, `${nom} ${t}: dos greus, ${a} ${b}`);
            if (t < p.baix - 1) assert.ok(x <= .56, `${nom} ${t}: la vella marxa abans que la nova tingui els greus (${x})`);
        }
    }
});

test('precís: "mescla ara" no espera al final, però la nova comença igualment pel principi', () => {
    const [A, B] = PARELLES['cues de ball'], p = preparaAra(A, B, op({ des: 70 }));
    assert.ok(p.seu + p.inici >= 70 && p.seu <= 70 + 40, `${p.seu}`); assert.equal(entra(p).cop, 0); assert.ok(['blend', 'fosa'].includes(p.rutina));
});

test('precís: si algú ha triat per on entra, o quina tècnica, mana', () => {
    const [A, B] = PARELLES['cues de ball']; assert.equal(entra(prepara(A, B, op({ fix: 64 }))).cop, 64);
    assert.equal(prepara(A, B, op({ nomes: 'capes', viu: { des: 150, fins: 300 } })).rutina, 'capes');
});

test('precís: l\'ordre de la sessió ja no fuig de repetir el canvi, que sempre és el mateix', () => {
    const ps = new Map([['a', plat(CLUB)], ['b', plat(CLUB, 127)], ['c', plat(CLUB, 129)]]), l = ['a', 'b', 'c'].map(id => ({ id, tempo: ps.get(id).bpm })), app = { k: 1, a: 0, t: 0, m: 1 };
    for (const p of ps.values()) p.memo = {};
    const s = assaja(l, { plats: id => ps.get(id), r: () => app, dosi: 0 });
    assert.equal(s.canvis.length, 2); assert.ok(s.nota > .3, `${s.nota}`); assert.ok(s.canvis[0].seu >= 352 - 65, `${s.canvis[0].seu}`);
    assert.ok(nota({ rutina: 'fosa', va: .6 }, { sona: 200, xoc: 0, segur: 1, gota: 0, dosi: 0 }) > 0 && nota({ rutina: 'fosa', va: .6 }, { sona: 200, xoc: 0, segur: 1, gota: 0, dosi: 2 }) < 0);
});

// ---------- Amb el motor de debò
const peca = () => { const n = { connect: x => x, disconnect() {}, start() {}, stop() {}, getFloatTimeDomainData() {}, getByteFrequencyData() {} }, par = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} }); return new Proxy(n, { get: (o, k) => (k in o ? o[k] : (o[k] = par())), set: (o, k, v) => { o[k] = v; return true; } }); };
async function sessio(T, durades, dosi, nivells = {}) {
    let cal = ''; const nucli = new Plats(SR), port = { onmessage: null, postMessage(m) { nucli.ordre(m); } }, cua = Object.keys(T).slice(1).map(id => ({ id, titol: id })), surt = Array.from({ length: 5 }, () => [new Float32Array(128), new Float32Array(128)]);
    const ctx = new Proxy({ currentTime: 0, sampleRate: SR, state: 'running', resume: async () => {}, destination: {}, audioWorklet: { addModule: async () => {} }, createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }), decodeAudioData: async () => { const n = Math.round(SR * durades[cal]); return { duration: durades[cal], sampleRate: SR, length: n, numberOfChannels: 1, getChannelData: () => new Float32Array(n) }; } }, { get: (o, k) => (k in o ? o[k] : typeof k === 'string' && k.startsWith('create') ? peca : undefined) });
    globalThis.AudioWorkletNode = class { constructor() { this.port = port; } connect(x) { return x; } disconnect() {} };
    const dj = creaMotor({ ctx, seguent: () => cua.shift() || null, llegeix: async c => { cal = c.id; return new ArrayBuffer(8); }, analitzaCanco: async () => ({ guany: 1, ondes: new Uint8Array(3), nivells: nivells[cal], ...T[cal] }), estil: () => ({ firma: true, dosi, estada: null, millor: true, atzar: () => .5 }) });
    const passa = async s => { for (let t = 0; t < s; t += .04) { for (let i = 0; i < 15; i++) nucli.omple(surt, 128); ctx.currentTime += .04; port.onmessage({ data: { t: ctx.currentTime, ...nucli.estat() } }); await null; } await new Promise(r => setImmediate(r)); };
    await dj.engega(); await dj.carrega(0, { id: Object.keys(T)[0], titol: 'primera' }); dj.fes('creuat', 0); dj.fes('auto', true); await passa(.2);
    if (!dj.estat(0).toca) dj.fes('a.play'); return { dj, nucli, passa };
}

test('precís, amb el motor: la primera s\'obre pel principi, sona fins al final, i l\'altra comença pel seu principi', async () => {
    const T = { x: plat([[16, 1, .5], [48, 1, 1], [16, 1, .5]], 120), y: plat([[16, 1, .5], [96, 1, 1]], 121) }, { dj, nucli, passa } = await sessio(T, { x: 40, y: 55.5 }, 0);
    assert.ok(dj.pos(0) < 1.5, `ha començat al ${dj.pos(0)}`);
    let fins = 0, primer = null;
    for (let i = 0; i < 300 && !(nucli.p[1].toca && !nucli.p[0].toca); i++) { await passa(.2); if (nucli.p[0].toca) fins = nucli.p[0].pos / SR; if (nucli.p[1].toca && primer === null) primer = nucli.p[1].pos / SR; }
    assert.ok(fins > 39, `la primera només ha sonat fins al ${fins}`); assert.ok(primer !== null && primer < .5, `la segona ha entrat al ${primer}`);
    assert.ok(nucli.p[1].toca && dj.plats[1].entrat < 1);
});

test('precís, sense ritme clar: també sencera, i el silenci del final no s\'espera', async () => {
    const cap = { bpm: 0, primer: 0, confianca: 0, mapa: [], frase: [], inici: 0, forca: new Uint8Array(0) }, niv = Float32Array.from({ length: 40 }, (_, i) => (i < 2 || i >= 32 ? 0 : .2));
    const { dj, nucli, passa } = await sessio({ x: cap, y: cap }, { x: 40, y: 40 }, 0, { x: niv, y: Float32Array.from({ length: 40 }, () => .2) });
    assert.ok(dj.pos(0) > 1.5 && dj.pos(0) < 2.5, `se salta el silenci del davant: ${dj.pos(0)}`);
    let entrat = null; for (let i = 0; i < 200 && nucli.p[0].toca; i++) { await passa(.2); if (nucli.p[1].toca && entrat === null) entrat = nucli.p[0].pos / SR; }
    assert.ok(entrat > 22 && entrat < 26, `l'altra entra al ${entrat}`); assert.ok(nucli.p[1].toca && nucli.p[0].pos / SR > 31.5 && nucli.p[0].pos / SR < 34, `${nucli.p[0].pos / SR}`);
});
