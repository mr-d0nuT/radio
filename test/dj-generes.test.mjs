// DJ: de quin gènere és cada cançó, i on hi canten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const { deEtiqueta, etiqueta, deSo, genereDe, ajunta, PERFILS } = req('../dj-generes.js');
const { escoltaVeu } = req('../dj-veu.js');
const { cues } = req('../dj-estructura.js');

test('les etiquetes de debò cauen on toca', () => {
    for (const [t, g] of [['Hard Trance;Trance', 'trance'], ['Eurodance;Hard House;Trance', 'trance'], ['Pop / Rock', 'pop'], ['Pop Latino;Music;Latin;Rock', 'pop'], ['Alternative & Indie', 'rock'], ['Tech House', 'house'], ['Màkina', 'makina'], ['Happy Hardcore', 'makina'], ['Funk', 'disco'], ['Hip-Hop', 'pop'], ['Other', null], ['', null]]) assert.equal(deEtiqueta(t).genere, g, t);
    assert.ok(deEtiqueta('Electronic').vaga && !deEtiqueta('Other').vaga);
});

const bytes = (...xs) => { const o = []; for (const x of xs) typeof x === 'string' ? o.push(...[...x].map(c => c.charCodeAt(0))) : o.push(...x); return new Uint8Array(o).buffer; };
const u32 = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255], le = n => u32(n).reverse();
test('es llegeix de l\'MP3, del FLAC i de l\'M4A', () => {
    const id3 = (ver, cos) => bytes('ID3', [ver, 0, 0], [0, 0, 0, cos.length + 20], cos, Array(20).fill(0));
    const tcon = (c, t) => [...'TCON'].map(x => x.charCodeAt(0)).concat(u32(t.length + 1), [0, 0], [c], t);
    const lletres = t => [...t].map(c => c.charCodeAt(0));
    assert.equal(etiqueta(id3(3, tcon(0, lletres('Trance')))), 'Trance');
    assert.equal(etiqueta(id3(3, tcon(0, lletres('(31)')))), 'Trance');
    assert.equal(etiqueta(id3(4, tcon(3, lletres('House\0Techno')))), 'House;Techno');
    assert.equal(etiqueta(id3(3, tcon(1, [0xff, 0xfe, ...lletres('Pop').flatMap(c => [c, 0])]))), 'Pop');
    const com = [le(2), 'xx', le(2), le(9), 'TITLE=Hey', le(12), 'GENRE=Trance'], n = com.reduce((s, x) => s + x.length, 0);
    assert.equal(etiqueta(bytes('fLaC', [0, 0, 0, 2], [9, 9], [0x84, 0, 0, n], ...com)), 'Trance');
    const capsa = (nom, ...dins) => { const d = new Uint8Array(bytes(...dins)); return [...u32(d.length + 8), ...lletres(nom), ...d]; };
    assert.equal(etiqueta(bytes(capsa('ftyp', 'M4A '), capsa('moov', capsa('udta', capsa('meta', [0, 0, 0, 0], capsa('ilst', capsa('\u00a9gen', capsa('data', [0, 0, 0, 1, 0, 0, 0, 0], 'Dance')))))))), 'Dance');
    // Un fitxer trencat, o una altra cosa, no peta
    for (const x of [bytes('ID3', [3, 0, 0, 127, 127, 127, 127], 'TCON', [255, 255, 255, 255]), bytes('fLaC', [4, 255, 255, 255, 1]), new ArrayBuffer(0), bytes('RIFFxxxxWAVE')]) assert.equal(etiqueta(x), '');
});

test('mana la mà; si no, l\'etiqueta; si no diu res, l\'oïda', () => {
    const so = (bpm, bombo, trams = 1) => ({ bpm, mapa: Array(trams).fill([0, 0, .5]), forca: Uint8Array.from({ length: 400 }, (_, i) => (bombo(i) ? 228 : 60)) }), ple = () => true, pop = i => i % 2 === 0;
    assert.deepEqual([deSo(so(140, ple)), deSo(so(160, ple)), deSo(so(124, ple)), deSo(so(100, pop)), deSo(so(100, pop, 30))], ['trance', 'makina', 'house', 'pop', 'rock']);
    assert.deepEqual(genereDe({ aMa: 'disco', etiqueta: 'Trance', so: so(140, ple) }), { genere: 'disco', qui: 'mà' });
    assert.deepEqual(genereDe({ etiqueta: 'Pop', so: so(128, ple) }), { genere: 'pop', qui: 'etiqueta' });
    assert.equal(genereDe({ etiqueta: 'Electronic', so: so(140, ple) }).genere, 'trance');
    assert.equal(genereDe({ etiqueta: 'Progressive House', so: so(140, ple) }).genere, 'trance');
    assert.equal(genereDe({ etiqueta: 'Trance', so: so(160, ple) }).genere, 'makina');
    assert.equal(genereDe({}).genere, 'mig');
});

test('el pont: sense grooves alhora i més curt', () => {
    assert.ok(!ajunta('house', 'trance').pont && !ajunta('mig', 'pop').pont);
    const p = ajunta('trance', 'pop');
    assert.ok(p.pont && p.pesos.doble === 0 && Math.max(...p.llargs) <= 16 && p.estira === .05);
    for (const a in PERFILS) for (const b in PERFILS) assert.ok(ajunta(a, b).llargs.length > 0, a + b);
});

test('una gola que rellisca es distingeix d\'una tecla quieta', () => {
    const SR = 44100, S = 24, x = new Float32Array(SR * S), forma = f => 1 / (1 + ((f - 600) / 250) ** 2) + .7 / (1 + ((f - 1200) / 300) ** 2) + .35 / (1 + ((f - 2700) / 500) ** 2);
    let fase = 0;
    for (let i = 0; i < x.length; i++) {
        const s = i / SR, gola = s >= S / 2, nota = [220, 262, 294, 247][Math.floor(s * 2) % 4], hz = gola ? nota * (1 + .06 * Math.sin(s * 5) + .03 * Math.sin(s * 34)) : nota;
        fase += hz / SR;
        let v = 0;
        for (let h = 1; h < 18; h++) v += Math.sin(2 * Math.PI * h * fase) * (gola ? forma(h * hz) * (.6 + .4 * Math.sin(s * 11)) : 1 / h);
        x[i] = v * .12;
    }
    const r = escoltaVeu(x, SR), mig = (a, b) => { let t = 0; for (let i = Math.round(a / r.pas); i < b / r.pas; i++) t += r.veu[i]; return t / ((b - a) / r.pas); };
    assert.ok(mig(14, 22) > mig(2, 10) + 25, `${mig(2, 10)} ${mig(14, 22)}`);
    assert.deepEqual([...escoltaVeu(new Float32Array(SR * 8), SR).veu].filter(v => v > 5), [], 'en silenci no canta ningú');
    assert.equal(escoltaVeu(new Float32Array(100), SR).veu.length, 0);
});

test('les notes: quines sonen a cada moment, encara que tot vagi una mica desafinat', () => {
    const SR = 44100, to = (hz, t) => .2 * Math.sin(2 * Math.PI * hz * t), hz = st => 440 * 2 ** ((st - 69) / 12);
    const x = Float32Array.from({ length: SR * 16 }, (_, i) => { const t = i / SR; return (t < 8 ? [60, 64, 67] : [62, 66, 69]).reduce((n, q) => n + to(hz(q + .2), t), 0); }), { notes } = escoltaVeu(x, SR);
    assert.ok(Math.abs(notes.afina - .2) < .06, `afinació ${notes.afina}`);
    const son = t => { const c = Math.floor(t / notes.pas); return [...notes.n.slice(c * 12, c * 12 + 12)].map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(q => q[1]).sort((a, b) => a - b); };
    assert.deepEqual([son(4), son(12)], [[0, 4, 7], [2, 6, 9]]);
    assert.ok(escoltaVeu(new Float32Array(SR * 8), SR).notes.n.every(v => v === 0));
});

test('els cues: on cau, què es tasta i qui canta sol', () => {
    const forca = Uint8Array.from({ length: 400 }, (_, c) => (c < 32 ? 40 : c < 64 ? 30 : c < 200 ? 228 : c < 232 ? 40 : 228)), pas = .5, veu = Uint8Array.from({ length: 400 }, (_, c) => (c >= 208 && c < 220 ? 95 : 0)), mel = Uint8Array.from({ length: 400 }, (_, c) => (c >= 72 && c < 88 ? 90 : 10));
    const c = cues({ mapa: [[0, 0, .5]], frase: [], inici: 0, forca, escala: 1, durada: 200, veu: { pas, veu, mel } });
    assert.equal(c.gota.cop, 64);
    assert.ok(c.ganxo.cop >= 72 && c.ganxo.cop <= 80, JSON.stringify(c.ganxo));
    assert.equal(c.frase.cop, 208);
    const sense = cues({ mapa: [[0, 0, .5]], frase: [], inici: 0, forca, escala: 1, durada: 200 });
    assert.deepEqual([sense.ganxo, sense.frase, sense.gota.cop], [null, null, 64], 'sense saber on canten, no s\'inventa res');
});
