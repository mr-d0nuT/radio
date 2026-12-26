// DJ: el nucli dels plats, el ritme de les cançons i les ordres de la taula.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { nucliPlats, analitza, creaMotor, guanyCreuat, eqDb, filtreDe, faMostra, MOSTRES } = createRequire(import.meta.url)('../dj-motor.js');
const Plats = nucliPlats();
const SR = 22050;

/** Bombo a cada cop, caixa al 2 i al 4, xarles a contratemps i una mica de baix. */
function bateria(bpm, segons, inici = .3, sr = SR, estil = 'club') {
    const x = new Float32Array(Math.floor(segons * sr)), per = 60 / bpm;
    let llavor = 7;
    const soroll = () => { llavor = (llavor * 16807) % 2147483647; return llavor / 1073741823 - 1; };
    const posa = (t, dur, f) => { const i0 = Math.round(t * sr); for (let i = 0; i < dur * sr && i0 + i < x.length; i++) x[i0 + i] += f(i / sr); };
    for (let k = 0; inici + k * per < segons; k++) {
        const t = inici + k * per;
        // Trencat: el bombo cau a l'1, al 2 i mig i al 3; la caixa, al 2 i al 4
        const bombos = estil === 'club' ? [0] : [[0], [.5], [0], []][k % 4];
        for (const b of bombos) posa(t + b * per, .18, s => .8 * Math.sin(2 * Math.PI * (50 * s + 4 * (1 - Math.exp(-s * 30)))) * Math.exp(-s * 18));
        if (k % 2) posa(t, .12, s => (estil === 'club' ? .3 : .6) * soroll() * Math.exp(-s * 30));
        posa(t + per / 2, .04, s => .15 * soroll() * Math.exp(-s * 90));
        posa(t + per / 2, per / 2, s => .12 * Math.sin(2 * Math.PI * 82 * s));
    }
    return x;
}

for (const [bpm, inici] of [[128, .3], [93.4, .12], [174, .05], [100, 1.1]]) {
    test(`troba ${bpm} BPM i on cau el cop`, () => {
        const r = analitza(bateria(bpm, 60, inici), SR), per = 60 / bpm;
        // El doble o la meitat també val: MAGIC els quadra igual, i hi ha ×2 i ÷2
        assert.ok([bpm, bpm / 2].some(x => Math.abs(r.bpm - x) < .06), `${r.bpm}`);
        const f = ((r.primer - inici) / per % 1 + 1) % 1, fora = Math.min(f, 1 - f) * per;
        assert.ok(fora < .02, `cop a ${r.primer}, desviat ${fora}`);
        assert.ok(r.confianca > .2);
        assert.equal(r.ondes.length, 60 * 100 * 3);
    });
}

for (const bpm of [88, 104, 126]) test(`amb la bateria trencada, com al pop i al hip-hop, també: ${bpm} BPM`, () => {
    const r = analitza(bateria(bpm, 70, .4, SR, 'pop'), SR), per = 60 / bpm;
    assert.ok(Math.abs(r.bpm - bpm) < .06, `${r.bpm}`);
    const f = ((r.primer - .4) / per % 1 + 1) % 1;
    assert.ok(Math.min(f, 1 - f) * per < .025, `${f}`);
});

test('del silenci o d\'una cançó molt curta no s\'inventa cap ritme', () => {
    assert.equal(analitza(new Float32Array(SR * 20), SR).bpm, 0);
    assert.equal(analitza(bateria(120, 3), SR).bpm, 0);
});

test('la forta es baixa i la fluixa es puja', () => {
    const x = bateria(120, 20), fluixa = x.map(v => v * .25);
    assert.ok(analitza(fluixa, SR).guany > analitza(x, SR).guany * 2);
});

const surt = n => [[new Float32Array(n), new Float32Array(n)], [new Float32Array(n), new Float32Array(n)]];
const corre = (x, mostres) => { const o = surt(128); for (let i = 0; i < mostres; i += 128) x.omple(o, 128); return o; };
const plats = (bpms = [120, 125], sr = 48000) => {
    const x = new Plats(sr);
    bpms.forEach((bpm, d) => x.ordre({ k: 'carrega', d, canals: [new Float32Array(sr * 60).map((_, i) => Math.sin(i / 20))], bpm, primer: sr * .25 }));
    return x;
};
const fase = (x, d) => { const p = x.p[d], q = (p.pos - p.primer) / x.per(d); return q - Math.floor(q); };
const lluny = (a, b) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d); };

test('MAGIC: la mateixa velocitat, el cop a sobre, i un minut després encara', () => {
    const x = plats([120, 125]);
    x.ordre({ k: 'toca', d: 0, on: true });
    corre(x, 48000 * 3.3);
    x.ordre({ k: 'quadra', d: 1 });
    assert.ok(Math.abs(x.p[1].vel - 120 / 125) < 1e-9);
    corre(x, 48000);
    assert.ok(lluny(fase(x, 0), fase(x, 1)) < .01, `${fase(x, 0)} ${fase(x, 1)}`);
    corre(x, 48000 * 40);
    assert.ok(lluny(fase(x, 0), fase(x, 1)) < .01);
});

test('MAGIC amb 70 i 140 no canvia la velocitat; amb ritmes incompatibles la deixa com és', () => {
    const x = plats([140, 70]);
    x.ordre({ k: 'toca', d: 0, on: true });
    corre(x, 48000);
    x.ordre({ k: 'quadra', d: 1 });
    assert.equal(x.p[1].vel, 1);
    const y = plats([120, 90]);
    y.ordre({ k: 'toca', d: 0, on: true });
    corre(y, 48000);
    y.ordre({ k: 'quadra', d: 1 });
    assert.deepEqual([y.p[1].vel, y.p[1].toca], [1, true]);
});

test('un bucle de quatre cops comença al cop, no se\'n surt i no fa clic', () => {
    const x = plats([120, 120]);
    x.ordre({ k: 'toca', d: 0, on: true });
    corre(x, 48000 * 2.1);
    x.ordre({ k: 'bucle', d: 0, temps: 4 });
    const { a, b } = x.p[0].bucle;
    assert.equal(b - a, 4 * 24000);
    assert.ok(Math.abs((a - 12000) % 24000) < 1);
    let salt = 0, ant = null;
    for (let i = 0; i < 48000 * 6; i += 128) {
        const o = surt(128);
        x.omple(o, 128);
        for (const v of o[0][0]) { if (ant !== null) salt = Math.max(salt, Math.abs(v - ant)); ant = v; }
        assert.ok(x.p[0].pos >= a - 1 && x.p[0].pos < b + 1);
    }
    assert.ok(salt < .12, `salt de ${salt}`);
    x.ordre({ k: 'bucle', d: 0, temps: 1 });
    assert.equal(x.p[0].bucle.a, a, 'canvia de mida sense moure\'s');
    x.ordre({ k: 'bucle', d: 0, temps: 0 });
    corre(x, 48000 * 3);
    assert.ok(x.p[0].pos > b);
});

test('amb la mà al disc el so segueix la mà, enrere també, i en deixar-lo continua', () => {
    const x = plats();
    x.ordre({ k: 'toca', d: 0, on: true });
    corre(x, 48000 * 2);
    x.ordre({ k: 'ma', d: 0, on: true });
    const p0 = x.p[0].pos;
    x.ordre({ k: 'gir', d: 0, mostres: -12000 });
    corre(x, 48000 * .5);
    assert.ok(Math.abs(x.p[0].pos - (p0 - 12000)) < 200);
    assert.ok(Math.abs(x.p[0].v) < .01, 'mà quieta, disc quiet');
    x.ordre({ k: 'ma', d: 0, on: false });
    corre(x, 48000);
    assert.ok(Math.abs(x.p[0].v - 1) < .01);
});

test('en acabar la cançó s\'atura i ho diu', () => {
    const x = plats();
    x.ordre({ k: 'ves', d: 0, pos: 48000 * 59.9 });
    x.ordre({ k: 'toca', d: 0, on: true });
    corre(x, 48000);
    assert.deepEqual([x.p[0].toca, x.p[0].fi], [false, true]);
});

test('crossfader, equalitzador i filtre', () => {
    assert.deepEqual(guanyCreuat(.5), [1, 1]);
    assert.deepEqual(guanyCreuat(0).map(v => +v.toFixed(3)), [1, 0]);
    assert.deepEqual([Math.abs(eqDb(.5)), eqDb(0), eqDb(1)], [0, -60, 9]);
    assert.equal(filtreDe(.5).tipus, 'allpass');
    assert.ok(filtreDe(0).hz < 100 && filtreDe(1).hz > 6000);
});

// ---------- La taula, amb un àudio de mentida ----------
const param = () => ({ value: 0, setTargetAtTime(v) { this.value = v; } });
const peca = () => new Proxy({ gain: param(), frequency: param(), Q: param(), delayTime: param(), port: {}, threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect: x => x, disconnect() {}, start() {} }, {});
async function taula({ bpms = { x: 120, y: 125, z: 124 }, seguents = [], durada = 60 } = {}) {
    const ctx = {
        currentTime: 0, sampleRate: 48000, state: 'running', resume: async () => {}, destination: {},
        audioWorklet: { addModule: async () => {} }, createGain: peca, createBiquadFilter: peca, createAnalyser: peca, createDelay: peca, createDynamicsCompressor: peca, createChannelMerger: peca, createChannelSplitter: peca, createConvolver: peca, createOscillator: peca, createBufferSource: peca,
        createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }),
        decodeAudioData: async () => ({ duration: durada, sampleRate: 48000, length: 48000 * durada, numberOfChannels: 1, getChannelData: () => new Float32Array(48000 * durada) }),
    };
    const nucli = new Plats(48000), port = { onmessage: null, postMessage(m) { nucli.ordre(m); } };
    globalThis.AudioWorkletNode = class { constructor() { this.port = port; } connect(x) { return x; } disconnect() {} };
    const mem = new Map();
    let cal = '';
    const dj = creaMotor({
        ctx, seguent: () => seguents.shift() || null, memoria: { llegeix: k => mem.get(k), desa: (k, v) => mem.set(k, { ...mem.get(k), ...v }) },
        llegeix: async c => { cal = c.id; if (c.id === 'trencada') throw new Error('no'); return new ArrayBuffer(8); },
        analitzaCanco: async () => ({ bpm: bpms[cal], primer: .5, confianca: 1, guany: 1, ondes: new Uint8Array(3) }),
    });
    /** Fa passar el temps: el nucli toca i el rellotge de la taula batega. */
    const passa = async s => {
        for (let t = 0; t < s; t += .04) {
            corre(nucli, 1920); ctx.currentTime += .04;
            port.onmessage({ data: { t: ctx.currentTime, p: nucli.estat() } });
            if (batec) batec();
            await null;
        }
        await new Promise(r => setImmediate(r));
    };
    let batec = null;
    const si = globalThis.setInterval;
    globalThis.setInterval = fn => { batec = fn; return 0; };
    await dj.engega();
    globalThis.setInterval = si;
    return { dj, nucli, passa, mem };
}

test('carregar, tocar, CUE, punts i STOP, com a l\'Atomix', async () => {
    const { dj, passa, mem } = await taula();
    assert.equal(dj.fes('a.play'), false, 'sense cançó no fa res');
    assert.equal(await dj.carrega(0, { id: 'x' }), true);
    dj.fes('a.play');
    await passa(4.1);
    dj.fes('a.cue');
    assert.equal(dj.plats[0].cue, 4, 'al cop més proper');
    dj.fes('a.punt', 2);
    await passa(3);
    dj.fes('a.punt', 2);
    assert.ok(Math.abs(dj.pos(0) - 4) < .05);
    await passa(1);
    dj.fes('a.stop');
    await passa(.3);
    dj.fes('a.stop');
    const llocs = [];
    for (let i = 0; i < 3; i++) { await passa(.1); llocs.push(+dj.pos(0).toFixed(2)); dj.fes('a.stop'); }
    assert.deepEqual(llocs, [4, 0, .5]);
    assert.equal(mem.get('x').cue, 4);
    await dj.carrega(1, { id: 'x' });
    assert.equal(+dj.pos(1).toFixed(2), 4, 'en tornar-la a carregar, va al seu punt');
});

test('una cançó que no es pot llegir ho diu i no trenca l\'altre plat', async () => {
    const { dj, passa } = await taula();
    await dj.carrega(0, { id: 'x' });
    dj.fes('a.play');
    await passa(1);
    assert.equal(await dj.carrega(1, { id: 'trencada' }), false);
    assert.equal(dj.plats[1].error, 'djNoLlegeix');
    assert.equal(dj.estat(0).toca, true);
});

test('AUTOMIX NOW: quadra, creua, canvia els baixos, atura l\'antiga i torna al tempo', async () => {
    const { dj, passa } = await taula({ seguents: [{ id: 'y' }] });
    await dj.carrega(0, { id: 'x' });
    dj.fes('creuat', 0);
    dj.fes('a.play');
    await passa(5);
    dj.fes('automix');
    await passa(1);
    assert.equal(dj.plats[1].canco.id, 'y', 'la carrega sola');
    assert.ok(dj.estat(1).toca && Math.abs(dj.estat(1).vel - .96) < 1e-6);
    assert.ok(dj.plats[1].baix < .05 && dj.plats[0].baix > .45);
    await passa(8);
    assert.deepEqual([dj.taula.creuat, dj.estat(0).toca, dj.estat(1).toca, dj.plats[0].baix, dj.plats[1].baix], [1, false, true, .5, .5]);
    await passa(13);
    assert.ok(Math.abs(dj.estat(1).vel - 1) < .001);
});

test('AUTO encadena cançons fins que no en queden, i tocar un control agafa el comandament', async () => {
    const { dj, passa } = await taula({ seguents: [{ id: 'y' }, { id: 'z' }], durada: 30 });
    await dj.carrega(0, { id: 'x' });
    dj.fes('auto');
    await passa(1);
    assert.deepEqual([dj.estat(0).toca, dj.taula.creuat], [true, 0], 'si no sona res, comença sola');
    assert.equal(dj.plats[1].canco.id, 'y', 'la següent ja està a punt');
    await passa(25);
    assert.equal(dj.plats[1].canco.id, 'y');
    await passa(26);
    assert.equal(dj.plats[0].canco.id, 'z');
    dj.fes('automix');
    await passa(1);
    if (dj.mesclant()) { dj.fes('creuat', .3); assert.equal(dj.mesclant(), false); }
    dj.fes('calla');
    assert.equal(dj.sona(), false);
});

// ---------- El que demana una mesa de debò ----------
test('CUE de mesa: el marca, hi sona mentre s\'aguanta, i amb PLAY s\'hi queda', async () => {
    const { dj, passa } = await taula();
    await dj.carrega(0, { id: 'x' });
    dj.fes('a.ves', 10.02);
    await passa(.1);
    dj.fes('a.cueMesa', true); dj.fes('a.cueMesa', false);
    assert.equal(dj.plats[0].cue, 10, 'enganxat al cop');
    dj.fes('a.cueMesa', true);
    await passa(1);
    assert.ok(dj.pos(0) > 10.9);
    dj.fes('a.cueMesa', false);
    await passa(.2);
    assert.deepEqual([dj.estat(0).toca, Math.abs(dj.pos(0) - 10) < .03], [false, true]);
    dj.fes('a.cueMesa', true); await passa(.2); dj.fes('a.play'); dj.fes('a.cueMesa', false);
    await passa(.5);
    assert.equal(dj.estat(0).toca, true);
    dj.fes('a.cueMesa', true); dj.fes('a.cueMesa', false);
    await passa(.2);
    assert.deepEqual([dj.estat(0).toca, Math.abs(dj.pos(0) - 10) < .03], [false, true], 'sonant, hi torna i para');
});

test('marxa enrere amb FLX: en deixar-la, la cançó és on hauria estat', () => {
    const x = plats(), seg = () => x.p[0].pos / 48000;
    x.ordre({ k: 'toca', d: 0, on: true });
    corre(x, 48000 * 5);
    x.ordre({ k: 'slip', d: 0, on: true });
    x.ordre({ k: 'reves', d: 0, on: true });
    corre(x, 48000 * 2);
    assert.ok(seg() < 3.1);
    x.ordre({ k: 'reves', d: 0, on: false });
    corre(x, 48000);
    assert.ok(Math.abs(seg() - 8) < .05, `${seg()}`);
});

test('saltar cops no perd el ritme, i el copet a la roda és suau', () => {
    const x = plats();
    x.ordre({ k: 'toca', d: 0, on: true });
    corre(x, 48000 * 3);
    const f = fase(x, 0), p = x.p[0].pos;
    x.ordre({ k: 'salt', d: 0, temps: 4 });
    assert.equal(x.p[0].pos - p, 4 * 24000);
    assert.ok(lluny(f, fase(x, 0)) < 1e-6);
    x.ordre({ k: 'salt', d: 0, temps: -100 });
    assert.equal(x.p[0].pos - p, 4 * 24000, 'més enrere del principi no hi ha res');
    const abans = x.p[0].pos;
    x.ordre({ k: 'empeny', d: 0, mostres: 480 });
    corre(x, 128);
    assert.ok(x.p[0].pos - abans < 128 + 480 * .3);
    corre(x, 48000);
    assert.ok(Math.abs(x.p[0].pos - abans - 48128 - 480) < 4);
});

test('el bucle de la mesa creix i minva amb el giratori', async () => {
    const { dj, passa } = await taula();
    await dj.carrega(0, { id: 'x' });
    dj.fes('a.play');
    await passa(2);
    dj.fes('a.bucleOn'); await passa(.1);
    assert.equal(dj.estat(0).bucle.temps, 4);
    dj.fes('a.midaBucle', -2); await passa(.1);
    assert.equal(dj.estat(0).bucle.temps, 1);
    dj.fes('a.bucleOn'); await passa(.1);
    assert.equal(dj.estat(0).bucle, null);
});

test('la sortida de quatre canals es pot posar i treure', async () => {
    const { dj } = await taula();
    await dj.quatreCanals(() => {});
    assert.equal(dj.taula.quatre, true);
    await dj.quatreCanals(null);
    assert.equal(dj.taula.quatre, false);
});

test('treure el disc: el plat calla i queda buit, els mandos on eren i l\'altre segueix', async () => {
    const { dj, passa } = await taula({ seguents: [{ id: 'z' }] });
    await dj.carrega(0, { id: 'x' }); await dj.carrega(1, { id: 'y' });
    dj.fes('a.play'); dj.fes('b.play'); dj.fes('a.vol', .4);
    await passa(1);
    dj.fes('a.ma', true); dj.fes('a.ma', false); dj.fes('a.treu');
    await passa(.5);
    assert.deepEqual([dj.plats[0].canco, dj.plats[0].ondes, dj.estat(0).toca, dj.plats[0].vol, dj.estat(1).toca], [null, null, false, .4, true]);
    assert.equal(dj.fes('a.play'), false, 'sense disc no hi ha res a tocar');
    // Amb AUTO, no omple el plat mentre se n'està triant un
    dj.plats[0].tria = true;
    dj.fes('auto', true);
    await passa(3);
    assert.equal(dj.plats[0].canco, null);
    dj.plats[0].tria = false;
    await passa(3);
    assert.equal(dj.plats[0].canco.id, 'z');
});

test('IN i OUT: el bucle va d\'un a l\'altre, i OUT un altre cop en surt', async () => {
    const { dj, passa } = await taula();
    await dj.carrega(0, { id: 'x' });
    dj.fes('a.play');
    await passa(2);
    dj.fes('a.sortida'); await passa(.1);
    assert.equal(dj.estat(0).bucle, null, 'sense IN no hi ha bucle');
    dj.fes('a.entrada');
    const des = dj.plats[0].entrada;
    await passa(1);
    dj.fes('a.sortida'); await passa(.1);
    const b = dj.estat(0).bucle;
    assert.equal(b.temps, 2);
    assert.ok(Math.abs(b.a / 48000 - des) < 1e-6);
    await passa(3);
    assert.ok(dj.pos(0) < des + 1.05);
    dj.fes('a.sortida'); await passa(.1);
    assert.equal(dj.estat(0).bucle, null);
});

test('ROLL i SLICER: en deixar el pad, la cançó és on hauria estat', async () => {
    const { dj, passa } = await taula();
    await dj.carrega(0, { id: 'x' });
    dj.fes('a.play');
    await passa(6);
    const ara = () => dj.pos(0);
    let p = ara();
    dj.fes('a.roda', .5); await passa(2);
    assert.ok(ara() < p + .6, 'dona voltes');
    dj.fes('a.roda', 0); await passa(.2);
    assert.ok(Math.abs(ara() - p - 2.2) < .1, `${ara() - p}`);
    p = ara();                                            // 8,2 s: la frase de vuit cops va de 4,5 a 8,5
    dj.fes('a.tall', 2); await passa(.6);
    assert.ok(ara() >= 5.45 && ara() < 6.05, `${ara()}`);
    dj.fes('a.tall', 0); await passa(.6);
    assert.ok(ara() >= 4.45 && ara() < 5.05, 'un altre tros de la mateixa frase');
    dj.fes('a.tall', -1); await passa(.2);
    assert.ok(Math.abs(ara() - p - 1.4) < .1, `${ara() - p}`);
    assert.equal(dj.plats[0].slip, false);
});

test('efectes: es posen, es treuen i el FILTER pot moure\'n un altre', async () => {
    const { dj } = await taula();
    const x = dj.plats[0];
    assert.equal(dj.fes('a.fxOn'), true, 'sense cançó també es poden preparar');
    assert.deepEqual(x.fxPosats, [true, false, false]);
    dj.fes('a.fxTria', 2);
    assert.deepEqual(x.fxPosats, [false, false, true], 'encès, passa al nou');
    dj.fes('a.fxOn', false);
    dj.fes('a.fxPad', [3, true]); assert.deepEqual(x.fxPads, [3]);
    dj.fes('a.fxPad', [3, false]); assert.deepEqual(x.fxPads, []);
    dj.fes('a.mata', [1, 0, 0]); assert.deepEqual(x.mates, [true, false, false]);
    dj.fes('a.mata', [1, 0, 0]); assert.deepEqual(x.mates, [false, false, false]);
    for (const i of [1, 2, 3, 4, 0]) { dj.fes('fxTaula', i); dj.fes('a.filtre', .9); assert.equal(dj.taula.fx, i); }
});

test('els sons del sampler són curts, s\'hi senten i no petaran', () => {
    assert.equal(MOSTRES.length, 8);
    MOSTRES.forEach((nom, i) => {
        const x = faMostra(i, SR), max = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
        assert.ok(x.length < SR * 2.1 && max > .2 && max <= 1, `${nom} ${max}`);
        assert.ok(Math.abs(x[x.length - 1]) < .05, nom);
    });
});
