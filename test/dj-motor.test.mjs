// DJ: el nucli dels plats, el ritme de les cançons i les ordres de la taula.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { nucliPlats, analitza, planifica, creaMotor, guanyCreuat, eqDb, filtreDe, faMostra, MOSTRES } = createRequire(import.meta.url)('../dj-motor.js');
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

test('un bombo que fa el clic i enfonsa 70 ms després: el cop és el clic, i la confiança no es perd', () => {
    const { segonsDe } = createRequire(import.meta.url)('../dj-ritme.js'), sr = 44100;
    for (const [bpm, sot] of [[125, 0], [125, 70], [142, 60]]) {
        const per = 60 / bpm, x = new Float32Array(sr * 70); let r = 12345;
        const soroll = () => { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; return r / 0x3fffffff - 1; };
        for (let k = 0; .3 + k * per < 69; k++) {
            const i0 = Math.round((.3 + k * per) * sr); let f = 0, g = 0, h = 0;
            for (let i = 0; i < .3 * sr; i++) {
                const t = i / sr, u = t - sot / 1000; f += 2 * Math.PI * (170 + 900 * Math.exp(-t * 250)) / sr;
                let y = Math.exp(-t * 400) * soroll() * .5 + Math.sin(f) * Math.exp(-t * (sot ? 45 : 30)) * .6;
                if (u >= 0) { g += 2 * Math.PI * 52 / sr; y += Math.sin(g) * Math.min(1, u / .012) * Math.exp(-u * 9) * .9; }
                x[i0 + i] += y * .6;
            }
            for (let i = 0, j = Math.round((.3 + (k + .5) * per) * sr); i < .04 * sr; i++) { const q = soroll(); x[j + i] += (q - h) * .15 * Math.exp(-i / sr * 90); h = q; }
        }
        const a = analitza(x, sr), e = []; for (let k = 8; k < 100; k += 4) { const t = (segonsDe(a.mapa, k) - .3) / per; e.push(Math.abs(t - Math.round(t)) * per * 1000); }
        e.sort((p, q) => p - q); assert.ok(e[e.length >> 1] < 8, `${bpm}, ${sot} ms: ${e[e.length >> 1].toFixed(0)} ms`); assert.ok(a.confianca > .5, `${a.confianca}`);
    }
});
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

test('dues cançons sonen igual de fortes a l\'orella, i no segons quant baix porten', () => {
    // El mateix bombo, i a sobre un to greu o un d'agut amb la mateixa força: l'agut se sent molt més
    const amb = (hz, q = .25) => bateria(120, 20).map((v, i) => v * .3 + q * Math.sin(2 * Math.PI * hz * i / SR));
    const greu = analitza(amb(55), SR).guany, agut = analitza(amb(2500), SR).guany;
    assert.ok(agut < greu * .72, `${greu} ${agut}`);
    // Una de molt forta també es baixa prou
    const forta = analitza(amb(2500, .36), SR).guany;
    assert.ok(Math.abs(forta * .36 / (agut * .25) - 1) < .1, `${forta} ${agut}`);
});

test('de cada segon se\'n sap quant se sent: el tros fluix i el fort, amb la mateixa mesura que el guany', () => {
    const x = bateria(120, 20).map((v, i) => (i < 10 * SR ? v * .5 : v)), a = analitza(x, SR);
    assert.equal(a.nivells.length, 20);
    const mig = (i, j) => a.nivells.slice(i, j).reduce((p, q) => p + q, 0) / (j - i);
    assert.ok(Math.abs(mig(12, 18) / mig(2, 8) - 4) < .1, `${mig(12, 18) / mig(2, 8)}`);
    assert.ok(Math.abs(Math.sqrt(mig(12, 18)) * a.guany / .15 - 1) < .05, `${Math.sqrt(mig(12, 18)) * a.guany}`);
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

test('una línia acabada de dir ja sap en quin cop és: si digués 0, tots els gestos s\'apretarien de cop', () => {
    const x = new Plats(48000), n = 48000 * 60;
    x.ordre({ k: 'carrega', d: 0, canals: [new Float32Array(n)], bpm: 120, primer: 0 }); x.ordre({ k: 'ves', d: 0, pos: 48000 * 5 }); x.ordre({ k: 'toca', d: 0, on: true });
    x.ordre({ k: 'linia', id: 7, ref: 0, seu: 40, fi: 8, linia: [] });
    assert.ok(Math.abs(x.estat().l.t + 30) < .01, String(x.estat().l.t));
});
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
    assert.deepEqual([filtreDe(.5), filtreDe(1), filtreDe(0)], [{ hp: 0, lp: 0 }, { hp: 1, lp: 0 }, { hp: 0, lp: 1 }]);
    const { hzGreus, hzAguts } = Plats;
    assert.ok(hzAguts(1) < 100 && hzGreus(1) > 6000 && hzAguts(0) > 18000 && hzGreus(0) < 15);
});

// ---------- La taula, amb un àudio de mentida ----------
const param = () => ({ value: 0, setTargetAtTime(v) { this.value = v; } });
const peca = () => new Proxy({ gain: param(), frequency: param(), Q: param(), delayTime: param(), port: {}, threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect: x => x, disconnect() {}, start() {} }, {});
async function taula({ bpms = { x: 120, y: 125, z: 124 }, seguents = [], durada = 60, analisi = () => ({}), so = null, mes = {} } = {}) {
    const ctx = {
        currentTime: 0, sampleRate: 48000, state: 'running', resume: async () => {}, destination: {},
        audioWorklet: { addModule: async () => {} }, createGain: peca, createBiquadFilter: peca, createAnalyser: peca, createDelay: peca, createDynamicsCompressor: peca, createChannelMerger: peca, createChannelSplitter: peca, createConvolver: peca, createOscillator: peca, createBufferSource: peca,
        createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }),
        decodeAudioData: async () => { const s = typeof durada === 'function' ? durada(cal) : durada; return { duration: s, sampleRate: 48000, length: Math.round(48000 * s), numberOfChannels: 1, getChannelData: () => (so && so(cal)) || new Float32Array(Math.round(48000 * s)) }; },
    };
    const nucli = new Plats(48000), port = { onmessage: null, postMessage(m) { nucli.ordre(m); } };
    globalThis.AudioWorkletNode = class { constructor() { this.port = port; } connect(x) { return x; } disconnect() {} };
    const mem = new Map();
    let cal = '';
    const dj = creaMotor({
        mana: { nomes: 'blend' }, ...mes, ctx, seguent: (...a) => { if (mes.escolta) mes.escolta(...a); return seguents.shift() || null; }, memoria: { llegeix: k => mem.get(k), desa: (k, v) => mem.set(k, { ...mem.get(k), ...v }) },
        llegeix: async c => { cal = c.id; if (c.id === 'trencada') throw new Error('no'); return new ArrayBuffer(8); },
        analitzaCanco: async (mono, sr, quanVeu) => { const { veu, ...a } = analisi(cal); if (veu) setImmediate(() => quanVeu(veu)); return { bpm: bpms[cal], primer: .5, confianca: 1, guany: 1, ondes: new Uint8Array(3), ...a }; },
    });
    /** Fa passar el temps: el nucli toca i el rellotge de la taula batega. */
    const passa = async s => {
        for (let t = 0; t < s; t += .04) {
            corre(nucli, 1920); ctx.currentTime += .04;
            port.onmessage({ data: { t: ctx.currentTime, ...nucli.estat() } });
            await null;
        }
        await new Promise(r => setImmediate(r));
    };
    await dj.engega();
    return { dj, nucli, passa, mem, ctx };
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

test('sap cap a quin plat va la mescla, o cap on aniria', async () => {
    const { dj, passa } = await taula({ seguents: [{ id: 'y' }] });
    await dj.carrega(1, { id: 'x' });
    assert.equal(dj.vaCap(), -1, 'en silenci, cap enlloc');
    dj.fes('creuat', 1); dj.fes('b.play'); await passa(1);
    assert.equal(dj.vaCap(), 0);
    dj.fes('automix'); await passa(.4);
    assert.ok(dj.mesclant()); assert.equal(dj.vaCap(), 0);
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
    await passa(10);                                       // al compàs que ve, i setze cops
    assert.deepEqual([dj.taula.creuat, dj.estat(0).toca, dj.estat(1).toca, dj.plats[0].baix, dj.plats[1].baix], [1, false, true, .5, .5]);
    await passa(26);                                       // a poc a poc: que no es noti
    assert.ok(Math.abs(dj.estat(1).vel - 1) < .001);
});

test('una cançó posada a mà mentre sona l\'altra queda calculada, no arrenca sola, i amb PLAY entra al cop', async () => {
    const { dj, passa } = await taula({ seguents: [] }), fase = d => ((dj.cop(d) % 4) + 4) % 4;
    dj.fes('auto', false);
    await dj.carrega(0, { id: 'x' }); dj.fes('a.play'); await passa(5.3);
    await dj.carrega(1, { id: 'y' }); dj.fes('b.aPunt'); await passa(.5);
    assert.equal(dj.estat(1).toca, false, 'no arrenca sola');
    assert.ok(Math.abs(dj.estat(1).vel - .96) < 1e-6, 'ja és al tempo de la que sona');
    assert.ok(Math.min(fase(1), 4 - fase(1)) < .02, 'i a l\'1 d\'un compàs');
    dj.fes('b.play'); await passa(3);
    const e = Math.abs(fase(0) - fase(1));
    assert.ok(dj.estat(1).toca && Math.min(e, 4 - e) < .05, 'a sobre de l\'altra: ' + e);
    // Si mentrestant l'altra s'ha aturat, sona al seu tempo; i si la mà ha tocat el pitch, mana la mà
    dj.fes('calla'); await dj.carrega(1, { id: 'y' }); dj.fes('a.play'); await passa(1); dj.fes('b.aPunt'); dj.fes('a.play'); await passa(1);
    dj.fes('b.play'); await passa(.5); assert.ok(dj.estat(1).toca && Math.abs(dj.estat(1).vel - 1) < 1e-6);
    dj.fes('calla'); await dj.carrega(1, { id: 'y' }); dj.fes('a.play'); await passa(1); dj.fes('b.aPunt'); dj.fes('b.pitch', .5); dj.fes('b.play'); await passa(.5);
    assert.ok(Math.abs(dj.estat(1).vel - 1.08) < 1e-6);
});

test('en silenci, o si porten tempos massa diferents, posar-la no li canvia res', async () => {
    const { dj, passa } = await taula({ seguents: [] });
    dj.fes('auto', false);
    await dj.carrega(1, { id: 'y' }); dj.fes('b.aPunt'); await passa(.3);
    assert.deepEqual([dj.estat(1).toca, dj.estat(1).vel], [false, 1]);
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

test('AUTO encès de bon principi: entrar-hi no fa soroll, i prémer-lo en silenci comença la sessió', async () => {
    const queden = [], { dj, passa } = await taula({ seguents: [{ id: 'x' }, { id: 'y' }], mes: { auto: true, escolta: (bpm, queda) => queden.push(queda) } });
    await passa(2);
    assert.deepEqual([dj.taula.auto, dj.sona(), queden.length], [true, false, 0]);
    dj.fes('auto');
    await passa(2);
    assert.deepEqual([dj.taula.auto, dj.sona(), dj.plats.map(p => p.canco && p.canco.id).sort().join()], [true, true, 'x,y']);
    assert.ok(queden.at(-1) > 50 && queden.at(-1) <= 60, 'diu quant queda');
    dj.fes('calla');
    await passa(3);
    assert.deepEqual([dj.sona(), dj.taula.auto], [false, true], 'callar és callar, i AUTO segueix a punt');
    dj.fes('auto'); await passa(1);
    assert.equal(dj.sona(), true);
    dj.fes('auto');
    assert.equal(dj.taula.auto, false, 'sonant, sí que s\'apaga');
});

test('si els tons no lliguen, les melodies s\'encavalquen menys', async () => {
    const mig = async xoc => {
        const { dj, passa } = await taula({ seguents: [{ id: 'y' }], mes: { xoc: () => xoc } });
        await dj.carrega(0, { id: 'x' });
        dj.fes('creuat', 0); dj.fes('a.play'); await passa(5); dj.fes('automix');
        let entra = 0;
        for (let i = 0; i < 60; i++) { await passa(.2); if (dj.mesclant() && dj.plats[1].baix < .05 && dj.estat(1).toca) entra = Math.max(entra, dj.plats[1].mig); }
        assert.deepEqual([dj.plats[1].mig, dj.taula.creuat], [.5, 1], 'acaba com sempre');
        return entra;
    };
    const be = await mig(0), mal = await mig(1);
    assert.ok(mal < be * .6, `${mal} i ${be}`);
});

test('el motor diu a la mescla quants semitons més amunt sonarà la que entra', async () => {
    const R = createRequire(import.meta.url)('../dj-rutines.js'), de_debo = R.preparaAra, vist = [];
    R.preparaAra = (a, b, o) => { vist.push([o.puja, o.vel, o.repos.B.to]); return de_debo(a, b, o); };
    try {
        const { dj, passa } = await taula({ seguents: [{ id: 'y' }] });
        await dj.carrega(0, { id: 'x' }); dj.fes('creuat', 0); dj.fes('a.play'); dj.fes('a.pitch', .5); await passa(5); dj.fes('automix'); await passa(2);
    } finally { R.preparaAra = de_debo; }
    const [puja, vel, to] = vist[0]; assert.ok(vel > 1.02, 'va més de pressa'); assert.equal(to, 0);
    // A, accelerada, sona més amunt: la que entra, sense canviar de to, hi queda per sota
    assert.ok(puja < -.3 && Math.abs(puja + 12 * Math.log2(vel)) < 1e-6, `${puja} a ${vel}`);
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

// ---------- L'oïda: cançons que no van com un rellotge ----------
const { copDe, segonsDe, posicio, copsEntre } = createRequire(import.meta.url)('../dj-ritme.js');

/**
 * Un tema de ball com els de debò. `lloc(k)`: segons on cau el cop k. `bombo(k)`: hi és? `extra`: el que
 * sona a partir d'un cop. El baix, a contratemps, amb més clic que el bombo.
 */
function tema({ cops, lloc, bombo = () => true, baix = () => true, extra = () => 0, sr = SR }) {
    const x = new Float32Array(Math.floor((lloc(cops) + 1) * sr));
    let llavor = 11;
    const soroll = () => { llavor = (llavor * 16807) % 2147483647; return llavor / 1073741823 - 1; };
    const posa = (t, dur, f) => { const i0 = Math.round(t * sr); for (let i = 0; i < dur * sr && i0 + i < x.length; i++) if (i0 + i >= 0) x[i0 + i] += f(i / sr); };
    for (let k = 0; k < cops; k++) {
        const t = lloc(k), mig = (lloc(k) + lloc(k + 1)) / 2;
        if (bombo(k)) posa(t, .2, s => .8 * Math.sin(2 * Math.PI * (48 * s + 3.2 * (1 - Math.exp(-s * 28)))) * Math.exp(-s * 13) + (s < .004 ? .2 * soroll() : 0));
        if (baix(k)) posa(mig, .15, s => .25 * Math.sin(2 * Math.PI * 62 * s) * Math.exp(-s * 6) + (s < .006 ? .3 * soroll() : 0));
        posa(mig, .05, s => .12 * soroll() * Math.exp(-s * 70));
        const e = extra(k);
        if (e) posa(t, mig * 2 - t * 2, s => e * (Math.sin(2 * Math.PI * 440 * s) + Math.sin(2 * Math.PI * 1320 * s) + .5 * soroll()));
    }
    return x;
}
/** El pitjor error de la graella contra on cau cada cop, en mil·lisegons, i si l'encerta de número. */
const pitjor = (r, lloc, cops, des = 8) => { let m = 0; for (let k = des; k < cops - 8; k++) { const c = copDe(r.mapa, lloc(k)); m = Math.max(m, Math.abs(segonsDe(r.mapa, Math.round(c)) - lloc(k)) * 1000); } return m; };

test('un vinil que balla: la graella el segueix cop a cop de cap a cap', () => {
    // 138 BPM amb un vaivé d'un 0,4 %, com un plat de debò
    const per = 60 / 138, lloc = k => .3 + k * per + .06 * Math.sin(k / 40);
    const r = analitza(tema({ cops: 400, lloc }), SR);
    assert.ok(Math.abs(r.bpm - 138) < .6, `${r.bpm}`);
    assert.ok(pitjor(r, lloc, 400) < 12, `${pitjor(r, lloc, 400)} ms`);
    // Amb un tempo sol, la mateixa cançó se n'aniria
    assert.ok(r.mapa.length > 4);
});

test('una cançó de màquina té un sol tram i ni un mil·lisegon de deriva', () => {
    const lloc = k => .2 + k * 60 / 141.3, r = analitza(tema({ cops: 420, lloc }), SR);
    assert.equal(r.mapa.length, 1);
    const desvia = k => segonsDe(r.mapa, Math.round(copDe(r.mapa, lloc(k)))) - lloc(k);
    assert.ok(Math.abs(desvia(400) - desvia(10)) < .002, `${desvia(400) - desvia(10)}`);
    assert.ok(r.confianca > .8);
});

test('el baix a contratemps, encara que ataqui més fort, no es pren pel bombo', () => {
    const lloc = k => .25 + k * 60 / 136, r = analitza(tema({ cops: 300, lloc }), SR);
    assert.ok(pitjor(r, lloc, 300) < 12, `${pitjor(r, lloc, 300)} ms`);
});

test('si el bombo ataca i el seu cos ve cinquanta mil·lisegons després, el cop és on ataca', () => {
    const per = 60 / 140, lloc = k => .3 + k * per, x = new Float32Array(SR * 90);
    let llavor = 5; const soroll = () => { llavor = (llavor * 16807) % 2147483647; return llavor / 1073741823 - 1; };
    for (let k = 0; lloc(k) < 89; k++) for (const [des, amp, clic] of [[0, .3, .3], [.048, .8, .5]]) { const i0 = Math.round((lloc(k) + des) * SR); for (let i = 0; i < SR * .12; i++) { const s = i / SR; x[i0 + i] += amp * Math.sin(2 * Math.PI * (50 * s + 4 * (1 - Math.exp(-s * 30)))) * Math.exp(-s * 20) + (s < .006 ? clic * soroll() : 0); } }
    const r = analitza(x, SR), c = copDe(r.mapa, lloc(100));
    assert.ok(Math.abs(segonsDe(r.mapa, Math.round(c)) - lloc(100)) < .015, `${(segonsDe(r.mapa, Math.round(c)) - lloc(100)) * 1000} ms`);
});

test('un cop sord de baix abans del bombo no és el bombo: el cop és on pica', () => {
    const per = 60 / 140, lloc = k => .3 + k * per, x = new Float32Array(SR * 90);
    let llavor = 5; const soroll = () => { llavor = (llavor * 16807) % 2147483647; return llavor / 1073741823 - 1; };
    for (let k = 0; lloc(k) < 89; k++) for (const [des, amp, clic] of [[-.038, .62, 0], [0, .8, .6]]) { const i0 = Math.round((lloc(k) + des) * SR); for (let i = 0; i < SR * .12; i++) { const s = i / SR; x[i0 + i] += amp * Math.sin(2 * Math.PI * (50 * s + (clic ? 4 * (1 - Math.exp(-s * 30)) : 0))) * Math.exp(-s * (clic ? 20 : 45)) + (s < .006 ? clic * soroll() : 0); } }
    const r = analitza(x, SR), c = copDe(r.mapa, lloc(100));
    assert.ok(Math.abs(segonsDe(r.mapa, Math.round(c)) - lloc(100)) < .012, `${(segonsDe(r.mapa, Math.round(c)) - lloc(100)) * 1000} ms`);
});

test('sap on comencen els compassos i les frases', () => {
    // Trencament del 128 al 192, i melodia a partir del 64: tot de 32 en 32, començant al cop 4
    const des = 4, k0 = k => k - des, lloc = k => .3 + k * 60 / 140;
    const x = tema({ cops: 324, lloc, bombo: k => !(k0(k) >= 128 && k0(k) < 192), baix: k => k0(k) >= 32 && !(k0(k) >= 128 && k0(k) < 192), extra: k => (k0(k) >= 64 && k0(k) < 256 ? .06 : 0) });
    const r = analitza(x, SR), c = Math.round(copDe(r.mapa, lloc(des + 192)));
    assert.equal(posicio(r.frase, c), 0, 'el bombo torna al començament d\'una frase');
    assert.equal(posicio(r.frase, c - 64), 0);
    assert.deepEqual([c - 32, c + 8].map(k => r.forca[k - r.inici] >> 7), [0, 1], 'i on hi ha bombo');
    const linies = copsEntre(r, lloc(des + 190), lloc(des + 193) + .01);
    assert.deepEqual(linies.map(l => l[1]), [0, 0, 2, 0]);
});

test('MAGIC amb un vinil que balla: enganxats cop a cop, i la mà el deixa anar', () => {
    const x = new Plats(48000), so = () => [new Float32Array(48000 * 200)];
    const mapa = Array.from({ length: 50 }, (_, i) => [i * 8 * 24000 * 1, i * 8, 24000]).map(([t, i], k, v) => [t + 900 * Math.sin(k), i, 24000]);
    for (let k = 0; k < mapa.length - 1; k++) mapa[k][2] = (mapa[k + 1][0] - mapa[k][0]) / 8;
    x.ordre({ k: 'carrega', d: 0, canals: so(), bpm: 120, mapa });
    x.ordre({ k: 'carrega', d: 1, canals: so(), bpm: 124, primer: 5000 });
    x.ordre({ k: 'toca', d: 0, on: true });
    corre(x, 48000 * 3.1);
    x.ordre({ k: 'quadra', d: 1 });
    const cop0 = () => { let t = mapa[0]; for (const m of mapa) if (m[0] <= x.p[0].pos) t = m; return t[1] + (x.p[0].pos - t[0]) / t[2]; }, cop1 = () => (x.p[1].pos - 5000) / (48000 * 60 / 124);
    let m = 0;
    for (let i = 0; i < 300; i++) { corre(x, 48000 * .2); if (i > 5) m = Math.max(m, lluny(cop0(), cop1()) * 500); }
    assert.ok(m < 4, `${m} ms`);
    assert.equal(+x.p[1].vel.toFixed(6), +(120 / 124).toFixed(6), 'la velocitat que es veu no tremola');
    x.ordre({ k: 'vel', d: 0, v: 1.03 });                    // si l'altra es mou, la segueix
    corre(x, 48000 * 4);
    assert.ok(lluny(cop0(), cop1()) < .01 && Math.abs(x.p[1].vel - 1.03 * 120 / 124) < 1e-6);
    x.ordre({ k: 'empeny', d: 1, mostres: 4800 });
    corre(x, 48000 * 2);
    assert.ok(lluny(cop0(), cop1()) > .1, 'un copet amb la mà mana més');
});

test('la línia: entra on s\'ha dit, abans callada, i encara que s\'hagi dit tard cau al seu lloc', () => {
    for (const espera of [0, 6.7]) {
        const x = plats([140, 135]);
        x.ordre({ k: 'toca', d: 0, on: true });
        corre(x, 48000 * (2 + espera));
        x.ordre({ k: 'linia', id: 1, ref: 0, seu: 16, fi: 40, linia: [{ t: -4, d: 1, fes: 'entra', cop: -4, junts: true }] });
        corre(x, 48000 * 9);
        const cops = [0, 1].map(d => (x.p[d].pos - x.p[d].primer) / x.per(d));
        assert.ok(Math.abs(cops[0] - 16 - cops[1]) < .005, `${cops}`);
    }
});

// ---------- El pla: on es troben dues cançons ----------
/** Una cançó feta de trams [cops, bombo, força]. */
const peca2 = (trams, bpm = 140) => { const forca = trams.flatMap(([n, b, e]) => Array(n).fill((b ? 128 : 0) + Math.round(e * 100))), per = 60 / bpm; return { bpm, confianca: 1, mapa: [[0, 0, per]], frase: [[0, 0]], inici: 0, forca, escala: 1, durada: forca.length * per }; };
const TEMA = [[32, 1, .5], [32, 1, .7], [128, 1, 1], [64, 0, .4], [128, 1, 1], [64, 1, .5]];

test('el pla: frase amb frase, la sortida d\'una amb l\'entrada de l\'altra', () => {
    const p = planifica(peca2(TEMA), peca2(TEMA, 138), { des: 100 });
    assert.equal(p.seu, 384, 'on comença el final');
    assert.deepEqual([p.meu % 32, p.baix % 16], [0, 0]);
    assert.ok(p.llarg >= 48 && p.seu + p.llarg <= 448);
    // Una introducció llarga sense bombo no deixa la pista buida: hi entra quan n'hi ha
    const q = planifica(peca2(TEMA), peca2([[96, 0, .2], ...TEMA], 138), { des: 100 });
    assert.ok(q.meu + q.baix >= 96, `${q.meu} ${q.baix}`);
});

test('el pla: si queda poc, el que hi càpiga; ara, al compàs que ve; amb CUE, per on s\'ha dit', () => {
    const t = peca2(TEMA), tard = planifica(t, t, { des: 435 });
    assert.ok(tard.seu >= 435 && tard.seu + tard.llarg <= 448 && tard.seu % 4 === 0, JSON.stringify(tard));
    const ara = planifica(t, t, { des: 101.3, ara: true });
    assert.deepEqual([ara.seu, ara.llarg, ara.baix], [104, 16, 8]);
    assert.equal(planifica(t, t, { des: 101.3, ara: true, fix: 77 }).meu, 77);
});

test('la que entra cau tan forta com el que sonava: si el seu tros és més fluix, se li puja la ganància, i mai més de 2,5 dB', async () => {
    let tornades = 0;
    // x sona sempre igual; y va `dB` per sota d'ella, tota l'estona
    const prova = async (dB, seg = 1) => {
        const nivells = v => new Float32Array(200).fill(v), T = { x: { ...peca2(TEMA, 140), nivells: nivells(.02) }, y: { ...peca2(TEMA, 136), nivells: seg ? nivells(.02 * Math.pow(10, dB / 10)) : undefined } };
        const { dj, passa } = await taula({ bpms: { x: 140, y: 136 }, seguents: [{ id: 'y' }], durada: 448 * 60 / 140, analisi: id => T[id] });
        await dj.carrega(0, { id: 'x' });
        dj.fes('creuat', 0); dj.fes('auto', true); await passa(1);
        dj.fes('a.play'); if (!dj.estat(0).toca) dj.fes('a.play');
        dj.fes('a.ves', 370 * 60 / 140); await passa(2);
        for (let i = 0; i < 200 && !dj.mesclant(); i++) await passa(.2);
        assert.ok(dj.mesclant()); assert.equal(dj.plats[0].guany, 1, 'la que sona no es toca');
        const puja = 20 * Math.log10(dj.plats[1].guany);
        // Aturada i tornada a fer, la ganància no se suma dues vegades
        await passa(.8); dj.fes('automix'); await passa(.2); assert.ok(!dj.mesclant());
        for (let i = 0; i < 400 && !dj.mesclant(); i++) await passa(.2);
        if (dj.mesclant()) { tornades++; assert.ok(Math.abs(20 * Math.log10(dj.plats[1].guany) - puja) < .3, `${puja} ${20 * Math.log10(dj.plats[1].guany)}`); }
        return puja;
    };
    const [dos, molt, forta, res] = [await prova(-2), await prova(-9), await prova(3), await prova(-2, 0)];
    assert.ok(Math.abs(dos - 2) < .05, `${dos}`);
    assert.ok(Math.abs(molt - 2.5) < .01, `${molt}`);
    assert.equal(forta, 0, 'més forta, ja va bé');
    assert.equal(res, 0, 'si no se sap, no es toca');
    assert.ok(tornades >= 1, 'cap no s\'ha tornat a fer: la prova no mira res');
});
test('la ganància de més torna a lloc a poc a poc mentre la cançó sona sola, i la pròxima no parteix ja del topall', async () => {
    const nivells = v => new Float32Array(400).fill(v), LLARG = [[32, 1, .5], [800, 1, 1], [64, 1, .5]], T = { x: { ...peca2(TEMA, 140), nivells: nivells(.02) }, y: { ...peca2(LLARG, 140), nivells: nivells(.02 * Math.pow(10, -.25)) } };
    const { dj, passa } = await taula({ bpms: { x: 140, y: 140 }, seguents: [{ id: 'y' }], durada: id => (id === 'x' ? 448 : 896) * 60 / 140, analisi: id => T[id] });
    await dj.carrega(0, { id: 'x' });
    dj.fes('creuat', 0); dj.fes('auto', true); await passa(1);
    dj.fes('a.play'); if (!dj.estat(0).toca) dj.fes('a.play');
    dj.fes('a.ves', 370 * 60 / 140); await passa(2);
    for (let i = 0; i < 200 && !dj.mesclant(); i++) await passa(.2);
    const dB = () => 20 * Math.log10(dj.plats[1].guany);
    assert.ok(Math.abs(dB() - 2.5) < .05, `${dB()}`);
    for (let i = 0; i < 400 && dj.mesclant(); i++) await passa(.2);
    assert.ok(dB() > 2.3, 'durant la mescla no es toca');
    let abans = dB(), salt = 0;
    for (let i = 0; i < 100; i++) { await passa(1); salt = Math.max(salt, abans - dB()); abans = dB(); }
    assert.ok(salt < .1, `mai de cop: ${salt} dB en un segon`);
    assert.equal(dB(), 0, 'als cent segons ja hi és');
});

test('AUTO de cap a cap: entra sola a la frase, els greus canvien allà mateix i no es perd ni un cop', async () => {
    const T = { x: peca2(TEMA, 140), y: peca2(TEMA, 136) };
    const { dj, passa, nucli } = await taula({ bpms: { x: 140, y: 136 }, seguents: [{ id: 'y' }], durada: 448 * 60 / 140, analisi: id => T[id] });
    await dj.carrega(0, { id: 'x' });
    dj.fes('creuat', 0); dj.fes('auto', true);
    await passa(1);
    dj.fes('a.play'); if (!dj.estat(0).toca) dj.fes('a.play');
    dj.fes('a.ves', 370 * 60 / 140);
    await passa(2);
    assert.equal(dj.plats[1].canco.id, 'y');
    const cop = d => nucli.p[d].pos / nucli.per(d), greus = [];
    let m = 0, n = 0;
    while (dj.cop(0) < 380 || dj.mesclant()) {
        await passa(.2);
        if (dj.mesclant() && nucli.p[1].pos > 0) { m = Math.max(m, lluny(cop(0), cop(1)) * 430); n++; greus.push([dj.cop(0), dj.plats[0].baix, dj.plats[1].baix]); }
        if (greus.length > 400) break;
    }
    assert.ok(n > 60 && m < 3, `${n} mirades, ${m} ms`);
    const canvi = greus.find(g => g[2] > .4)[0];
    assert.ok(Math.abs(canvi % 16) < 1.2 || canvi % 16 > 15, `els greus canvien al cop ${canvi}`);
    assert.ok(greus.every(g => g[1] + g[2] < .56), 'mai dos baixos alhora');
    assert.deepEqual([dj.estat(0).toca, dj.estat(1).toca, dj.taula.creuat, dj.plats[1].baix, dj.plats[1].mig], [false, true, 1, .5, .5]);
});

test('la firma: el tema no s\'espera a acabar, la que entra es queda al pols de la sessió, i se sap què ve', async () => {
    const T = { x: peca2(TEMA, 140), y: peca2(TEMA, 145) }, compte = [];
    const { dj, passa } = await taula({ bpms: { x: 140, y: 145 }, seguents: [{ id: 'y', titol: 'Ígrec' }], durada: 448 * 60 / 140, analisi: id => T[id],
        mes: { estil: () => ({ firma: true, dosi: 1, estada: [88, 118], tempo: 150 }) } });
    await dj.carrega(0, { id: 'x', titol: 'Ics' });
    dj.fes('creuat', 0); dj.fes('auto', true);
    assert.equal(dj.proxima(), null, 'no sona res: no ve res');
    await passa(1);
    if (!dj.estat(0).toca) dj.fes('a.play');
    await passa(4);
    const p = dj.proxima();
    assert.deepEqual([p.a, p.rutina, p.ara, p.firma], ['Ígrec', 'blend', false, true]);
    for (let i = 0; i < 600 && !(dj.estat(1).toca && !dj.mesclant()); i++) { await passa(.2); const q = dj.proxima(); if (q && q.rutina) compte.push(q.compassos); }
    assert.ok(dj.pos(0) < 384 * 60 / 140, `A surt al segon ${dj.pos(0)}`);
    assert.ok(compte.every((c, i) => !i || c <= compte[i - 1]) && compte.includes(1) && compte.at(-1) === 0, compte.join());
    await passa(35);
    assert.ok(Math.abs(dj.bpmAra(1) - 150) < .01, `${dj.bpmAra(1)}`);
    const [r] = dj.registre();
    assert.deepEqual([r.de, r.a, r.rutina, r.firma, dj.registre().length], ['Ics', 'Ígrec', 'blend', true, 1]);
});

test('AUTO amb tempos que no lliguen: canvi net amb eco, i cadascuna al seu tempo', async () => {
    const T = { x: peca2(TEMA, 140), y: peca2(TEMA, 112) };
    const { dj, passa } = await taula({ bpms: { x: 140, y: 112 }, seguents: [{ id: 'y' }], durada: 448 * 60 / 140, analisi: id => T[id] });
    await dj.carrega(0, { id: 'x' });
    dj.fes('creuat', 0); dj.fes('a.play');
    await passa(4);
    dj.fes('automix');
    let eco = 0;
    for (let i = 0; i < 40; i++) { await passa(.2); eco = Math.max(eco, dj.plats[0].eco); }
    assert.ok(eco > .5, `${eco}`);
    assert.deepEqual([dj.estat(0).toca, dj.estat(1).toca, dj.estat(1).vel, dj.plats[0].eco, dj.plats[0].vol, dj.taula.creuat], [false, true, 1, 0, 1, 1]);
});

test('×2 i ÷2 compten diferent sobre la mateixa graella, i es recorda', async () => {
    const mapa = [[.5, 0, .5], [8.5, 16, .502]];
    const { dj, mem } = await taula({ analisi: () => ({ mapa, frase: [[0, 0]], inici: 0, forca: new Uint8Array(100).fill(200) }) });
    await dj.carrega(0, { id: 'x' });
    dj.fes('a.meitat');
    assert.deepEqual([dj.plats[0].bpm, dj.plats[0].mapa], [60, [[.5, 0, 1], [8.5, 8, 1.004]]]);
    assert.equal(mem.get('x').bpm, undefined, 'la graella fina no es perd');
    await dj.carrega(1, { id: 'x' });
    assert.deepEqual([dj.plats[1].bpm, dj.plats[1].mapa.length], [60, 2]);
});

// ---------- Qui toca mana ----------
/** Dues cançons a mig mesclar: x surt i y entra, i ja se senten totes dues. */
async function mesclant(cops = 24) {
    const T = { x: peca2(TEMA, 140), y: peca2(TEMA, 136) };
    const t = await taula({ bpms: { x: 140, y: 136 }, seguents: [{ id: 'y' }], durada: 448 * 60 / 140, analisi: id => T[id] });
    await t.dj.carrega(0, { id: 'x' });
    t.dj.fes('creuat', 0); t.dj.fes('auto', true); await t.passa(1);
    if (!t.dj.estat(0).toca) t.dj.fes('a.play');
    t.dj.fes('a.ves', 372 * 60 / 140); await t.passa(1);
    for (let i = 0; i < 200 && !(t.dj.mescla() && t.dj.mesclant() && t.dj.mescla().t > cops); i++) await t.passa(.1);
    assert.ok(t.dj.mesclant(), 'ja mescla');
    return t;
}

test('tocar un mando enmig d\'una mescla se\'l queda la mà, i la resta segueix', async () => {
    const { dj, passa } = await mesclant();
    dj.fes('b.mig', .8); dj.fes('a.filtre', .7);
    await passa(4.5);
    assert.deepEqual([dj.mesclant(), dj.plats[1].mig, dj.plats[0].filtre], [true, .8, .7]);
    assert.ok(dj.plats[1].baix > .4, 'els greus sí que han canviat de mans');
    await passa(25);
    assert.deepEqual([dj.mesclant(), dj.estat(0).toca, dj.taula.creuat, dj.plats[1].mig, dj.plats[1].alt, dj.plats[0].mig], [false, false, 1, .8, .5, .5]);
});

test('si la mà té la nova callada, l\'altra no s\'atura i els mandos tornen', async () => {
    const { dj, passa } = await mesclant();
    dj.fes('creuat', 0);
    let sona = true;
    for (let i = 0; i < 90 && dj.estat(1).toca; i++) { await passa(.2); if (dj.mesclant()) sona = sona && dj.estat(0).toca && dj.taula.creuat === 0; }
    assert.ok(sona);
});

test('el mateix botó deixa la mescla on és, sense cap salt, i un altre cop l\'acaba', async () => {
    const { dj, passa } = await mesclant(28);
    const foto = () => [dj.taula.creuat, ...dj.plats.flatMap(p => [p.baix, p.mig, p.alt, p.vol])], abans = foto();
    dj.fes('automix');
    await passa(1);
    assert.deepEqual([dj.mesclant(), dj.estat(0).toca, dj.estat(1).toca], [false, true, true]);
    foto().forEach((v, i) => assert.ok(Math.abs(v - abans[i]) < .03, `${i}: ${abans[i]} → ${v}`));
    dj.fes('automix');
    await passa(9);
    assert.deepEqual([dj.mesclant(), dj.estat(0).toca, dj.estat(1).toca, dj.taula.creuat], [false, false, true, 1]);
    assert.deepEqual(dj.plats.flatMap(p => [p.baix, p.mig, p.alt, p.vol]), [.5, .5, .5, 1, .5, .5, .5, 1]);
});

test('una mescla deixada a mitges: quan només en queda una, els mandos tornen a lloc de mica en mica', async () => {
    const { dj, passa } = await mesclant(20);
    dj.fes('automix'); await passa(.5);
    dj.fes('auto', false);
    assert.ok(dj.plats[1].baix < .05);
    dj.fes('a.play');                                         // l'usuari para la vella
    let salt = 0, ant = dj.plats[1].baix;
    for (let i = 0; i < 80; i++) { await passa(.04); salt = Math.max(salt, Math.abs(dj.plats[1].baix - ant)); ant = dj.plats[1].baix; }
    assert.ok(salt < .06, `${salt}`);
    assert.deepEqual([dj.plats[1].baix, dj.plats[1].mig, dj.plats[1].alt, dj.taula.creuat], [.5, .5, .5, 1]);
});

test('deixar-la abans que se senti: la nova torna on era, i AUTO ho prova més endavant', async () => {
    const { dj, passa } = await mesclant(-3);
    dj.fes('automix'); await passa(.3);
    assert.deepEqual([dj.mesclant(), dj.estat(1).toca, dj.pos(1) < .02, dj.taula.creuat], [false, false, true, 0]);
    await passa(1);
    assert.equal(dj.mesclant(), false, 'no hi torna de seguida');
    for (let i = 0; i < 200 && dj.estat(0).toca; i++) await passa(.2);
    assert.equal(dj.estat(1).toca, true, 'però la festa no s\'atura');
});

/** Una de llarga, a prop del final; la que ve, molt més curta; i una altra a punt. */
async function llargaICurta() {
    const T = { x: peca2([[32, 1, .5], [700, 1, 1], [64, 1, .5]], 140), y: peca2(TEMA, 138), z: peca2(TEMA, 142) };
    const t = await taula({ bpms: { x: 140, y: 138, z: 142 }, seguents: [{ id: 'y' }, { id: 'z', titol: 'Zeta' }], durada: id => T[id].durada, analisi: id => T[id], mes: { mana: {}, estil: () => ({ firma: true, dosi: 2, estada: [150, 180] }) } });
    await t.dj.carrega(0, { id: 'x' });
    t.dj.fes('creuat', 0); t.dj.fes('auto', true); await t.passa(1);
    if (!t.dj.estat(0).toca) t.dj.fes('a.play');
    await t.passa(3);
    t.dj.fes('a.ves', 640 * 60 / 140); await t.passa(.2);
    if (!t.dj.mesclant()) t.dj.fes('automix');
    await t.passa(1);
    return t;
}
test('el compte enrere mai no passa del final de la que sona, encara que s\'hagi deixat una mescla amb una altra de més llarga', async t => {
    const daus = Math.random; Math.random = () => .5; t.after(() => { Math.random = daus; });
    const { dj, passa } = await llargaICurta();
    dj.fes('automix'); await passa(1);
    assert.equal(dj.mesclant(), false, 'deixada');
    dj.fes('automix');                                        // i ara sí
    for (let i = 0; i < 400 && (dj.mesclant() || dj.estat(0).toca); i++) await passa(.2);
    assert.deepEqual([dj.estat(0).toca, dj.estat(1).toca], [false, true]);
    let vist = 0;
    for (let i = 0; i < 2000 && dj.estat(1).toca && !dj.mesclant(); i++) {
        await passa(.2);
        const p = dj.proxima();
        if (p && p.rutina && !dj.mesclant()) { vist++; assert.ok(dj.cop(1) + p.cops < 448.1, `al cop ${dj.cop(1).toFixed(0)} de 448 n'anuncia ${p.cops.toFixed(0)} més (${p.rutina})`); }
    }
    assert.ok(vist > 50 && dj.mesclant(), `${vist}: i la mescla ve abans que s'acabi`);
});

test('deixar una mescla quan ja no queda gaire cançó: s\'hi torna abans del final, sense silenci', async t => {
    const daus = Math.random; Math.random = () => .5; t.after(() => { Math.random = daus; });
    const T = { x: peca2(TEMA, 140), y: peca2(TEMA, 136) };
    const { dj, passa } = await taula({ bpms: { x: 140, y: 136 }, seguents: [{ id: 'y' }], durada: 448 * 60 / 140, analisi: id => T[id], mes: { mana: {} } });
    await dj.carrega(0, { id: 'x' });
    dj.fes('creuat', 0); dj.fes('auto', true); await passa(1);
    if (!dj.estat(0).toca) dj.fes('a.play');
    dj.fes('auto', false); dj.fes('a.ves', 418 * 60 / 140); await passa(.2);
    dj.fes('automix'); await passa(.7);
    assert.ok(dj.mesclant() && !dj.estat(1).toca, 'encara no ha entrat');
    dj.fes('automix'); dj.fes('auto', true); await passa(.3);
    const p = dj.proxima();
    assert.ok(p && p.rutina && dj.cop(0) + p.cops < 448.1, JSON.stringify([dj.cop(0), p]));
    let callat = 0;
    for (let i = 0; i < 100 && !(dj.estat(1).toca && !dj.estat(0).toca); i++) { await passa(.2); if (!dj.sona()) callat += .2; }
    assert.ok(callat === 0 && dj.estat(1).toca, `${callat} s de silenci`);
});

test('canviar la que ve per una sense ritme clar esborra el compte de l\'anterior', async () => {
    const T = { x: peca2(LLARG, 140), y: peca2(LLARG, 142), z: { ...peca2(LLARG, 142), confianca: 0 } };
    const { dj, passa } = await taula({ bpms: { x: 140, y: 142, z: 142 }, seguents: [{ id: 'y', titol: 'Igrec' }], durada: 672 * 60 / 140, analisi: id => T[id], mes: { mana: {}, estil: () => ({ firma: true, dosi: 1, estada: [150, 180] }) } });
    await dj.carrega(0, { id: 'x' });
    dj.fes('creuat', 0); dj.fes('auto', true); await passa(1);
    if (!dj.estat(0).toca) dj.fes('a.play');
    await passa(4);
    assert.ok(dj.proxima().rutina && dj.proxima().a === 'Igrec');
    await dj.carrega(1, { id: 'z', titol: 'Zeta' }); await passa(.5);
    assert.deepEqual(dj.proxima(), { a: 'Zeta' });
});

test('la que entra es posa al tempo de l\'altra sense canviar de to, i després torna al seu', async () => {
    const { dj, passa } = await mesclant();
    assert.deepEqual([dj.estat(1).clau, Math.abs(dj.estat(1).vel - 140 / 136) < 1e-4], [true, true]);
    await passa(45);
    assert.equal(dj.estat(1).vel, 1);
});

test('deixar un redoble a mitges: cap volta curta ni cap vent no es queden enganxats', async () => {
    const T = { x: peca2(TEMA, 140), y: peca2(TEMA, 136) };
    const t = await taula({ bpms: { x: 140, y: 136 }, seguents: [{ id: 'y' }], durada: 448 * 60 / 140, analisi: id => T[id], mes: { mana: { nomes: 'redoble' } } });
    await t.dj.carrega(0, { id: 'x' });
    t.dj.fes('creuat', 0); t.dj.fes('auto', true); await t.passa(1);
    t.dj.fes('a.ves', 372 * 60 / 140); await t.passa(1);
    for (let i = 0; i < 600 && !(t.dj.mesclant() && t.dj.mescla().t > -3); i++) await t.passa(.1);
    assert.ok(t.dj.mesclant() && t.dj.estat(0).bucle && t.dj.plats[0].aire > .2, 'redobla');
    t.dj.fes('automix'); await t.passa(.3);
    assert.deepEqual([t.dj.mesclant(), t.dj.estat(0).bucle, t.dj.plats[0].aire, t.dj.plats[0].rev, t.dj.estat(0).toca], [false, null, 0, 0, true]);
});

test('el gènere: el troba, es corregeix a mà i es recorda', async () => {
    const T = { x: peca2(TEMA, 140), y: peca2(TEMA, 136) };
    const t = await taula({ bpms: { x: 140, y: 136 }, durada: 448 * 60 / 140, analisi: id => T[id], mes: { onCanvi() {} } });
    await t.dj.carrega(0, { id: 'x' });
    assert.deepEqual([t.dj.plats[0].genere, t.dj.plats[0].quiGenere], ['trance', 'oïda']);
    t.dj.fes('a.genere', 'house');
    assert.deepEqual([t.dj.plats[0].genere, t.dj.plats[0].quiGenere], ['house', 'mà']);
    await t.dj.carrega(0, { id: 'x' });
    assert.equal(t.dj.plats[0].genere, 'house');
    t.dj.fes('a.genere', null);
    assert.equal(t.dj.plats[0].genere, 'trance');
});

test('AUTOMIX mentre la següent encara s\'obre: s\'espera, no se la salta', async () => {
    let demanades = 0;
    const { dj, passa } = await taula({ mes: { escolta: () => demanades++, mana: { nomes: 'blend' } }, seguents: [{ id: 'z' }] });
    await dj.carrega(0, { id: 'x' }); dj.fes('creuat', 0); dj.fes('a.play'); await passa(3);
    const y = dj.carrega(1, { id: 'y' });      // encara s'obre
    dj.fes('automix');
    await y; await passa(3);
    assert.equal(dj.plats[1].canco.id, 'y');
    assert.equal(demanades, 0, 'no n\'ha demanat cap altra');
    assert.ok(dj.mesclant() && dj.estat(1).toca);
});

test('AUTO: una de llarga sense ritme clar tampoc no s\'espera al final', async () => {
    const cap = { bpm: 0, primer: 0, confianca: 0, guany: 1, ondes: new Uint8Array(0), mapa: [], frase: [], inici: 0, forca: new Uint8Array(0) };
    const { dj, passa } = await taula({ bpms: { x: 120, y: 120 }, seguents: [{ id: 'y', titol: 'Ígrec' }], durada: 200, analisi: () => cap, mes: { estil: () => ({ dosi: 1, estada: [20, 40] }) } });
    await dj.carrega(0, { id: 'x', titol: 'Ics' });
    dj.fes('creuat', 0); dj.fes('auto', true);
    await passa(1);
    if (!dj.estat(0).toca) dj.fes('a.play');
    for (let i = 0; i < 70 && !dj.mesclant(); i++) await passa(1);
    assert.ok(dj.mesclant() && dj.pos(0) > 35 && dj.pos(0) < 46, `mescla al segon ${dj.pos(0)}`);
});

/** Un acord sostingut i, si es vol, un bombo a cada cop, amb el to bloquejat i a una altra velocitat: el que en surt. */
function bloquejat(v, bombo, clau = true) {
    const sr = 48000, per = 60 / 140 * sr, c = new Float32Array(sr * 20), x = new Plats(sr), o = surt(128), y = new Float32Array(Math.floor(sr * 16 / 128) * 128);
    for (let i = 0; i < c.length; i++) for (const hz of [220, 277.2, 329.6]) c[i] += .08 * Math.sin(2 * Math.PI * hz * i / sr);
    for (let k = 0; bombo && sr / 10 + k * per < c.length - sr; k++) { const a = Math.round(sr / 10 + k * per); for (let i = 0; i < sr * .2; i++) { const s = i / sr; c[a + i] += .7 * Math.sin(2 * Math.PI * (48 * s + 6 * (1 - Math.exp(-s * 32)))) * Math.exp(-s * 14) + (i < 96 ? .3 * ((i * 7919 % 101) / 50 - 1) * (1 - i / 96) : 0); } }
    x.ordre({ k: 'carrega', d: 0, canals: [c], bpm: 140, primer: sr / 10 }); x.ordre({ k: 'clau', d: 0, on: clau }); x.ordre({ k: 'vel', d: 0, v }); x.ordre({ k: 'toca', d: 0, on: true });
    for (let i = 0; i < y.length; i += 128) { x.omple(o, 128); y.set(o[0][0], i); }
    return { y, sr, per, salt: i => Math.abs(y[i] - 2 * y[i - 1] + y[i - 2]) };
}

test('amb el to bloquejat, cada bombo cau al seu lloc i no uns mil·lisegons abans o després', () => {
    // Sense bloquejar, el disc gira i prou: és la referència
    const atacs = (v, clau) => { const { sr, per, salt } = bloquejat(v, true, clau), r = []; for (let k = 8; k < 30; k++) { const t = (sr / 10 + k * per) / v; for (let i = Math.round(t - 900); i < t + 900; i++) if (salt(i) > .12) { r.push((i - t) / sr * 1000); break; } } return r; };
    for (const v of [1.03, 1.07, .95]) {
        const net = atacs(v, false), fora = atacs(v, true).map((x, i) => x - net[i]);
        assert.equal(fora.length, 22);
        assert.ok(Math.max(...fora.map(Math.abs)) < 1.5, `${v}: ${fora.map(x => x.toFixed(1))}`);
    }
});

test('i on no hi ha cap bombo, el to bloquejat no fa cap clic', () => {
    const { y, salt } = bloquejat(1.07, false);
    let m = 0; for (let i = 9600; i < y.length; i++) m = Math.max(m, salt(i));
    assert.ok(m < .004, `${m}`);
});

// ---------- A mitja cançó ----------
const ambVeu = p => { const n = Math.ceil(p.durada / .25); return { ...p, veu: { pas: .25, veu: new Uint8Array(n), mel: new Uint8Array(n).fill(30) } }; };
const LLARG = [[32, 1, .5], [256, 1, 1], [64, 0, .4], [256, 1, 1], [64, 1, .5]];
async function sola(mes = {}, seguents = [{ id: 'y' }]) {
    const T = { x: ambVeu(peca2(LLARG, 140)), y: ambVeu(peca2(LLARG, 142)) };
    const t = await taula({ bpms: { x: 140, y: 142 }, seguents, durada: 672 * 60 / 140, analisi: id => T[id], mes: { estil: () => ({ firma: true, dosi: 2, estada: [150, 200], tempo: 140 }), ...mes } });
    await t.dj.carrega(0, { id: 'x', titol: 'Ics' });
    t.dj.fes('creuat', 0); t.dj.fes('auto', true); await t.passa(1);
    if (!t.dj.estat(0).toca) t.dj.fes('a.play');
    return t;
}
test('sola una bona estona, la mà hi fa els seus tocs: la cançó no es mou de lloc i els mandos hi tornen', async t => {
    const daus = Math.random; Math.random = () => .8;             // aquesta, de les que en duen dos
    t.after(() => { Math.random = daus; });
    const { dj, nucli, passa } = await sola(), vist = [], REP = { vol: 1, baix: .5, mig: .5, alt: .5, eco: 0, rev: 0, hp: 0, lp: 0, aire: 0, to: 0, gel: 0 };
    let t0 = null, abans = 0;
    for (let i = 0; i < 1200 && !dj.mesclant(); i++) {
        await passa(.2); const n = dj.tocs().length;
        if (n > abans) { abans = n; vist.push(dj.tocs()[0].nom); }
        if (!nucli.linia && t0 === null && i > 10) t0 = nucli.p[0].pos / 48000 - i * .2;
        if (!nucli.linia && t0 !== null) assert.ok(Math.abs(nucli.p[0].pos / 48000 - i * .2 - t0) < .06, `s'ha mogut ${nucli.p[0].pos / 48000 - i * .2 - t0}`);
    }
    assert.ok(vist.length >= 4 && vist.length <= 9, vist.join()); assert.ok(vist.filter(n => n === 'sirena').length <= 1, vist.join()); assert.ok(dj.mesclant(), 'i la mescla ve igualment');
    assert.equal(dj.tocs()[0].canco, 'Ics');
    for (const k in REP) assert.ok(Math.abs(dj.plats[0][k] - REP[k]) < 1e-6 || dj.mescla(), k);
});
test('la que ve hi treu el cap: una frase seva, a compàs, mentre encara sona l\'altra; i després comença des d\'on era', async t => {
    const daus = Math.random; Math.random = () => .5; t.after(() => { Math.random = daus; });
    const per = 60 / 142, veu = new Uint8Array(Math.ceil(672 * per / .25)), d = 672 * 60 / 140;
    for (let i = 0; i < veu.length; i++) { const c = (i + .5) * .25 / per; if (c >= 304 && c < 308) veu[i] = 95; }
    const crit = new Float32Array(48000 * d); for (let i = Math.round(304 * per * 48000); i < 308 * per * 48000; i++) crit[i] = .3 * Math.sin(2 * Math.PI * 800 * i / 48000);
    const T = { x: ambVeu(peca2(LLARG, 140)), y: { ...ambVeu(peca2(LLARG, 142)), veu: { pas: .25, veu, mel: new Uint8Array(veu.length) } } };
    const { dj, nucli, passa } = await taula({ bpms: { x: 140, y: 142 }, seguents: [{ id: 'y', titol: 'Igrec' }], durada: d, analisi: id => T[id], so: id => (id === 'y' ? crit : null), mes: { estil: () => ({ firma: true, dosi: 1, estada: [150, 200], tempo: 140 }) } });
    await dj.carrega(0, { id: 'x', titol: 'Ics' }); dj.fes('creuat', 0); dj.fes('auto', true); await passa(1); if (!dj.estat(0).toca) dj.fes('a.play');
    let sona = 0, on = [], play = 0, pad = 0, creuat = 0, vermell = 1;
    for (let i = 0; i < 4000 && !dj.mesclant(); i++) {
        await passa(.04);
        assert.ok(!nucli.p[2].toca, 'res no sona d\'amagat: el tercer plat no hi té res a fer');
        if (dj.cita() !== 1) { if (dj.tocs().some(q => q.de)) assert.ok(!dj.estat(1).toca && dj.pos(1) === 0 && dj.plats[1].entrat === null && dj.plats[1].vol >= .9, 'i després torna on era, quiet'); continue; }
        assert.equal(dj.mana(), 0, 'la que mana encara és l\'altra');
        const g = dj.gest(1); if (g && g.botons.has('play')) play++; if (g && g.mode === 'cue' && [...g.pads].some(k => k >= 0 && dj.punts(1)[k] !== null)) pad++;
        if (nucli.p[1].toca && nucli.c[1].m.vol > .5) {
            sona += .04; on.push(dj.pos(1) / per); creuat = Math.max(creuat, dj.taula.creuat); vermell = Math.min(vermell, dj.vist(0, 'mig'));
            assert.ok(dj.estat(1).toca && dj.vist(1, 'vol') > .5 && dj.vist(1, 'filtre') > .6, 'play, el fader amunt i el filtre obert, a la vista');
        }
    }
    assert.ok(on[0] > 302 && on.at(-1) < 310, `el disc és allà on ho canta: ${on[0]} ${on.at(-1)}`); assert.ok(play > 1 && pad > 1 && Math.abs(creuat - .5) < .02 && vermell < .4, [play, pad, creuat, vermell].join());
    const cita = dj.tocs().find(q => q.de);
    assert.ok(cita && cita.nom === 'veu' && cita.de === 'Igrec', JSON.stringify(dj.tocs())); assert.ok(sona > 1.2 && sona < 2.6, `${sona}`);
    assert.ok(dj.mesclant() && !nucli.p[2].toca);
});
test('la veu d\'un tema que no hi té res a veure no hi surt mai: només pot treure-hi el cap la que ve', async t => {
    const daus = Math.random; Math.random = () => .5; t.after(() => { Math.random = daus; });
    const per = 60 / 142, veu = new Uint8Array(Math.ceil(672 * per / .25)), d = 672 * 60 / 140;
    for (let i = 0; i < veu.length; i++) { const c = (i + .5) * .25 / per; if (c >= 304 && c < 308) veu[i] = 95; }
    const crit = new Float32Array(48000 * d); for (let i = Math.round(304 * per * 48000); i < 308 * per * 48000; i++) crit[i] = .3 * Math.sin(2 * Math.PI * 800 * i / 48000);
    const T = { x: ambVeu(peca2(LLARG, 140)), y: ambVeu(peca2(LLARG, 142)), z: { ...ambVeu(peca2(LLARG, 142)), veu: { pas: .25, veu, mel: new Uint8Array(veu.length) } } };
    const { dj, passa } = await taula({ bpms: { x: 140, y: 142, z: 142 }, durada: d, analisi: id => T[id], so: id => (id === 'z' ? crit : null), mes: { estil: () => ({ firma: true, dosi: 1, estada: [150, 200], tempo: 140 }) } });
    // La Zeta ha passat pel plat, i se'n saben les frases; però qui ve és l'Igrec
    await dj.carrega(1, { id: 'z', titol: 'Zeta' }); await passa(1); await new Promise(r => setTimeout(r, 400));
    await dj.carrega(0, { id: 'x', titol: 'Ics' }); await dj.carrega(1, { id: 'y', titol: 'Igrec' }); dj.fes('creuat', 0); dj.fes('auto', true); await passa(1); if (!dj.estat(0).toca) dj.fes('a.play');
    for (let i = 0; i < 1200 && !dj.mesclant(); i++) await passa(.2);
    assert.ok(dj.mesclant()); assert.deepEqual(dj.tocs().filter(q => q.de === 'Zeta'), []);
});
test('sense AUTO la mà no hi fa res; i si algú toca la taula enmig d\'un toc, el toc s\'acaba allà mateix', async t => {
    const daus = Math.random; Math.random = () => .8;
    t.after(() => { Math.random = daus; });
    const u = await sola(); u.dj.fes('auto', false);
    await u.passa(60); assert.equal(u.dj.tocs().length, 0);
    const { dj, nucli, passa } = await sola();
    for (let i = 0; i < 600 && !(nucli.linia && dj.tocs().length); i++) await passa(.1);
    assert.ok(nucli.linia); await passa(1.5);
    dj.fes('a.bucle', 4);
    assert.equal(nucli.linia, null); await passa(.3);
    for (const [k, v] of [['vol', 1], ['baix', .5], ['mig', .5], ['alt', .5], ['eco', 0], ['hp', 0], ['aire', 0]]) assert.equal(dj.plats[0][k], v, k);
    assert.ok(nucli.p[0].toca && nucli.p[0].bucle, 'i el que ha fet la mà, fet queda');
});

test('carregar una cançó no mou cap mando, digui el que digui l\'anàlisi', async () => {
    const so = analitza(bateria(128, 20), SR);
    assert.ok(so.cimAguts > 0, 'n\'ha de dir el brillo');
    const { dj } = await taula({ analisi: () => so }), M = ['vol', 'baix', 'mig', 'alt', 'filtre', 'hp', 'lp', 'eco', 'rev', 'aire', 'to', 'bomba', 'gel'], abans = M.map(q => dj.plats[0][q]);
    await dj.carrega(0, { id: 'x' });
    assert.deepEqual(M.map(q => dj.plats[0][q]), abans); assert.equal(dj.plats[0].cimAguts, so.cimAguts);
});

test('AUTO actua sense segon plat i desactivar-lo cancel·la el gest', async () => {
    const { dj, nucli, passa } = await sola({}, []);
    for (let i = 0; i < 1200 && !dj.tocs().length; i++) await passa(.1);
    assert.ok(dj.tocs().length);
    assert.ok(!dj.plats[1].canco);
    dj.fes('auto', false);
    await passa(.2);
    assert.ok(!nucli.linia && nucli.p[0].toca);
    const n = dj.tocs().length;
    await passa(25);
    assert.equal(dj.tocs().length, n);
});

test('pads: toc curt, pulsació llarga, dos dits, canvi de volum i silenci', async t => {
    const { dj, ctx } = await taula(), sons = [];
    await dj.engega();
    let ara = 0;
    t.mock.method(performance, 'now', () => ara);
    ctx.createBufferSource = () => {
        const s = { connect(g) { this.g = g; return g; }, start() { sons.push(this); }, stop(t) { this.fi = t; } };
        return s;
    };
    const pad = (i, on) => dj.fes('mostra', [i, on, 'dit' + i]);
    pad(0, true); pad(0, false);
    await Promise.resolve();
    assert.equal(sons[0].loop, false);
    assert.equal(sons[0].fi, undefined);
    pad(1, true); pad(6, true);
    await Promise.resolve();
    assert.ok(sons[1].loop && sons[2].loop);
    dj.fes('volMostres', .3);
    assert.equal(sons[2].g.gain.value, .3);
    ara += 300;
    pad(1, false);
    assert.equal(sons[1].fi, ctx.currentTime + .04);
    assert.equal(sons[1].g.gain.value, 0);
    assert.equal(sons[2].fi, undefined);
    dj.fes('calla');
    assert.equal(sons[2].fi, ctx.currentTime + .04);
});

// ---------- El tempo, quan es queda sola ----------
/** x sona a 140 i y, que és de 148, hi entra frenada. Torna quan y es queda sola. */
async function frenada(mes = {}) {
    const T = { x: peca2(TEMA, 140), y: peca2(TEMA, 148) };
    const t = await taula({ bpms: { x: 140, y: 148 }, seguents: [{ id: 'y' }], durada: 448 * 60 / 140, analisi: id => T[id], mes });
    await t.dj.carrega(0, { id: 'x' });
    t.dj.fes('creuat', 0); t.dj.fes('auto', true); await t.passa(1);
    if (!t.dj.estat(0).toca) t.dj.fes('a.play');
    t.dj.fes('a.ves', 372 * 60 / 140); await t.passa(1);
    for (let i = 0; i < 900 && !(t.dj.estat(1).toca && !t.dj.estat(0).toca && !t.dj.mesclant()); i++) await t.passa(.1);
    assert.ok(t.dj.estat(1).toca && !t.dj.mesclant() && t.dj.estat(1).vel > .999, `ja cau al seu tempo: ${t.dj.estat(1).vel}`);
    Object.assign(t.nucli.p[1], { vel: .95, rampa: null }); await t.passa(.2);        // i ara alguna cosa la frena
    assert.ok(t.dj.estat(1).vel < .97, `sola i frenada: ${t.dj.estat(1).vel}`);
    return t;
}

test('un gest a sobre de la que sona no li talla el camí cap al seu tempo: es quedava lenta fins al final', async () => {
    const { dj, nucli, passa } = await frenada();
    await passa(1);
    const p = nucli.estat().p[1];
    nucli.ordre({ k: 'linia', id: 999, ref: 1, seu: 0, fi: 2, sola: true, linia: [{ t: 0, d: 1, fes: 'filtre', de: .5, fins: .5, dura: 1 }] });
    await passa(25);
    assert.equal(dj.estat(1).vel, 1, `anava a ${p.vel}`);
});

test('AUTO no deixa mai una cançó sola més lenta del que és, ni que alguna cosa li aturi la rampa o el pla ho digui', async () => {
    const { dj, nucli, passa } = await frenada({ estil: () => ({ dosi: 1, tempo: 141 }) });
    await passa(1);
    nucli.p[1].rampa = null;
    await passa(50);
    assert.equal(dj.estat(1).vel, 1);
});

test('si la mescla es deixa a mitges, la que es queda sola també torna al seu tempo', async () => {
    const T = { x: peca2(TEMA, 140), y: peca2(TEMA, 148) };
    const { dj, nucli, passa } = await taula({ bpms: { x: 140, y: 148 }, seguents: [{ id: 'y' }], durada: 448 * 60 / 140, analisi: id => T[id] });
    await dj.carrega(0, { id: 'x' }); dj.fes('creuat', 0); dj.fes('auto', true); await passa(1);
    if (!dj.estat(0).toca) dj.fes('a.play');
    dj.fes('a.ves', 372 * 60 / 140); await passa(1);
    for (let i = 0; i < 300 && !(dj.mescla() && dj.mescla().t > 24); i++) await passa(.1);
    dj.fes('auto', false); dj.fes('automix'); Object.assign(nucli.p[1], { vel: .95, rampa: null }); await passa(.3); assert.equal(dj.mesclant(), false);
    dj.fes('a.play'); dj.fes('creuat', 1);                    // la mà atura l'antiga
    assert.deepEqual([dj.estat(0).toca, dj.estat(1).toca, dj.estat(1).vel < .97], [false, true, true]);
    await passa(30);
    assert.equal(dj.estat(1).vel, 1);
});

test('el TEMPO posat a mà mana: AUTO no el corregeix', async () => {
    const { dj, passa } = await frenada();
    await passa(25);
    dj.fes('b.pitch', -.25); await passa(8);
    assert.ok(Math.abs(dj.estat(1).vel - .96) < 1e-6, `${dj.estat(1).vel}`);
});

test('des de la notificació: pausa ho atura tot, i play segueix per la que manava, allà mateix', async () => {
    const { dj, passa } = await mesclant();
    assert.ok(dj.estat(0).toca && dj.estat(1).toca);
    const d = dj.mana();
    dj.fes('calla'); await passa(1);
    const on = dj.pos(d);
    assert.deepEqual([dj.sona(), dj.mana()], [false, -1]);
    await passa(5);
    assert.equal(dj.sona(), false, 'AUTO no s\'hi torna pel seu compte');
    dj.fes('segueix'); await passa(1);
    assert.deepEqual([dj.estat(d).toca, dj.estat(1 - d).toca], [true, false]);
    assert.ok(Math.abs(dj.pos(d) - on - 1) < .3, `${on} → ${dj.pos(d)}`);
});

test('el botó de següent mescla ara; i si ja mescla, no ho desfà', async () => {
    const { dj, passa } = await mesclant();
    dj.fes('seguent'); await passa(.3);
    assert.equal(dj.mesclant(), true);
    await passa(40); assert.equal(dj.mesclant(), false);
});
