// DJ, les mostres: trossos d'una cançó que sonaran dins d'una altra. Què s'hi busca, com es retalla i què se'n guarda.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { candidats, sirena, prim, retalla, escull, creaSac } = createRequire(import.meta.url)('../dj-mostres.js');
const SR = 48000, BPM = 140, PER = 60 / BPM;
let q = 5;
const dau = () => ((q = (q * 7919 + 13) % 100003) / 100003) * 2 - 1;
const ona = (s, f) => new Float32Array(Math.round(SR * s)).map((_, i) => f(i / SR));
const oida = so => sirena(prim([so], SR, 0, so.length), SR);

/** 256 cops: ritme, un respir (64…127) amb una frase cantada al 80 i una sirena al 112, i ritme. */
const forca = Uint8Array.from({ length: 256 }, (_, c) => (c >= 64 && c < 128 ? 60 : 228)), passos = Math.ceil(256 * PER / .1);
const veu = { pas: .1, veu: new Uint8Array(passos), mel: new Uint8Array(passos).fill(10) };
for (let i = 0; i < passos; i++) { const c = (i + .5) * .1 / PER; if (c >= 80 && c < 84) veu.veu[i] = 95; }
const x = { mapa: [[0, 0, PER]], frase: [[0, 0]], inici: 0, forca, escala: 1, durada: 256 * PER, bpm: BPM, veu };
const canta = c => c >= 80.2 && c < 83.6, so = ona(256 * PER, t => { const c = t / PER; return canta(c) ? .3 * Math.sin(2 * Math.PI * 700 * t) : c >= 112 && c < 120 ? .3 * Math.sin(2 * Math.PI * (900 * t - 60 * Math.cos(2 * Math.PI * 1.2 * t))) : .002 * dau(); });

test('una sirena és un to que llisca: ni un acord, ni soroll, ni una melodia de notes', () => {
    assert.ok(oida(ona(3, t => .3 * Math.sin(2 * Math.PI * (900 * t - 60 * Math.cos(2 * Math.PI * 1.2 * t))))) > .6);
    assert.ok(oida(ona(3, t => .1 * (Math.sin(2 * Math.PI * 440 * t) + Math.sin(2 * Math.PI * 554 * t) + Math.sin(2 * Math.PI * 659 * t)))) < .1);
    assert.ok(oida(ona(3, () => .2 * dau())) < .1);
    assert.ok(oida(ona(3, t => .3 * Math.sin(2 * Math.PI * [440, 660, 550, 880][Math.floor(t * 5) % 4] * t))) < .3);
});

test('troba la frase que es canta sola i la sirena, i les retalla a compàs', async () => {
    const xs = candidats(x), v = xs.find(c => c.mena === 'veu');
    assert.ok(Math.abs(v.cop - 80) <= 1 && v.llarg === 4, JSON.stringify(v));
    assert.ok(xs.filter(c => c.mena !== 'veu').every(c => c.cop >= 60 && c.cop < 128), 'amb bombo a sota no se\'n treu cap melodia');
    const t = await escull(x, [so], SR), una = t.find(y => y.mena === 'veu'), s = t.find(y => y.mena === 'sirena');
    assert.ok(una && s, t.map(y => y.mena).join()); assert.ok(s.cop >= 108 && s.cop <= 116, `${s.cop}`);
    // El cop 1 del tros és el de la frase; i s'obre just on la síl·laba arrenca
    const on = c => una.mapa[0][0] + (c - una.mapa[0][1]) * una.mapa[0][2], dalt = una.canals[0].findIndex(z => Math.abs(z) > 3000);
    assert.ok(Math.abs((dalt - on(0)) / una.mapa[0][2] + una.cop - 1 - 80.2) < .02); assert.ok(Math.abs(una.obre + una.cop - 1 - 80.2) < .12, `${una.obre}`);
    assert.ok(una.canals[0].length < SR * PER * 7 && una.guany > .2 && una.guany < 6);
});

test('si es deixa estar a mitges, no en queda res', async () => { let n = 0; assert.deepEqual(await escull(x, [so], SR, () => ++n < 2), []); });

test('la graella elàstica viatja amb el tros', () => {
    const y = { ...x, mapa: [[0, 0, .43], [82 * .43, 82, .44]] }, t = retalla(y, [so], SR, { cop: 80, llarg: 4, mena: 'melodia', v: .8 });
    assert.equal(t.mapa.length, 2); assert.equal(t.mapa[1][1], 3); assert.ok(Math.abs(t.mapa[1][0] - t.mapa[0][0] - 3 * .43 * SR) < 1); assert.ok(Math.abs(t.mapa[1][2] - .44 * SR) < .01);
});

test('el sac: no s\'infla, i en surten primer les que ja han sonat', () => {
    const sac = creaSac({ max: 4 }), tall = v => ({ mena: 'veu', v, usos: 0, canals: [new Int16Array(1000).fill(16000)] });
    sac.posa({ id: 'a' }, [tall(.1), tall(.2)]); sac.posa({ id: 'b' }, [tall(.3), tall(.4)]);
    sac.tot()[3].usos = 1; sac.posa({ id: 'c' }, [tall(.5)]);
    assert.deepEqual(sac.tot().map(y => y.v), [.1, .2, .3, .5]); assert.ok(sac.te('a') && !sac.te('z'));
    sac.posa({ id: 'd' }, [tall(.6)]); assert.deepEqual(sac.tot().map(y => y.v), [.2, .3, .5, .6]);
    const o = sac.so(sac.tot()[0])[0]; assert.equal(o[0], 0); assert.ok(Math.abs(o[500] - .488) < .001 && o[999] === 0);
});
