import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const req = createRequire(import.meta.url);
const { ES_VEU, filtreVist, marca, salts, creaGestos, alPlat, BUCLES } = req('../dj-gestos.js');
const { creaMans } = req('../dj-skins.js');

test('res no sona d\'amagat: tot el que una rutina pot moure té el seu lloc a la taula', () => {
    const fonts = ['dj-rutines.js', 'dj-moments.js', 'dj-frases.js', 'dj-patrons.js', 'dj-pastis.js'].map(f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')).join('\n'), noms = new Set();
    for (const m of fonts.matchAll(/fes: '([a-zA-Z]+)'/g)) noms.add(m[1]);
    for (const m of fonts.matchAll(/\b(?:fa|mou)\([^\n]*?, *(?:'[ABC]'|C|qui|altre|null), *'([a-zA-Z]+)'/g)) noms.add(m[1]);
    for (const m of fonts.matchAll(/posa\([^{\n]*\{([^}]*)\}/g)) for (const k of m[1].matchAll(/(?:^|,) *([a-zA-Z]+)(?=:|,|$)/g)) noms.add(k[1]);
    assert.ok(noms.size > 20, [...noms].join()); assert.deepEqual([...noms].filter(n => !ES_VEU[n]), []);
});

test('el botó FILTER es mou amb els filtres d\'AUTO, i cap al costat que toca', () => {
    assert.equal(filtreVist({}), .5); assert.equal(filtreVist({ hp: .6 }), .8); assert.equal(filtreVist({ lp: .6 }), .2); assert.equal(filtreVist({ filtre: .9 }), .9); assert.equal(filtreVist({ filtre: .9, lp: .9 }), .5 - .45);
});

test('AUTO es marca els punts on saltarà als pads lliures, i els de la mà no es toquen', () => {
    const meus = [null, 10, null, null, null, null, null, null], surt = marca(meus, [64, 32, 32, 20], c => c / 2);
    assert.deepEqual(surt, [16, null, 32, null, null, null, null, null]);         // el 20 és on la mà ja hi té el seu
    assert.deepEqual(salts([{ plat: 'B', fes: 'entra', cop: 4 }, { plat: 'A', fes: 'salta', cop: 9 }, { plat: 'B', fes: 'bucle', temps: 4 }, { plat: 'B', fes: 'vol', val: 1 }], 'B'), [4]);
});

test('cada truc apreta el seu pad: el punt en saltar, la mida del bucle mentre dura, i el sampler', () => {
    const g = creaGestos();
    assert.equal(g.mira(0, 1), null, 'si no fa res, la mà no hi és');
    g.fet(0, { fes: 'salta', cop: 8 }, 1, 3);
    let m = g.mira(0, 1.05); assert.ok(m.mode === 'cue' && m.pads.has(3)); assert.ok(!g.mira(0, 1.3).pads.has(3)); assert.equal(g.mira(0, 2), null);
    g.fet(0, { fes: 'bucle', temps: 4 }, 2); m = g.mira(0, 2.05, { bucle: 4 }); assert.ok(m.mode === 'bucle' && m.pads.has(BUCLES.indexOf(4)) && m.mida === 4 && m.botons.has('bucle'));
    assert.ok(g.mira(0, 5, { bucle: 4 }).pads.has(4), 'i es queda apretat mentre volta'); g.fet(0, { fes: 'bucle', temps: 2 }, 5); assert.ok(g.mira(0, 5.1, { bucle: 2 }).pads.has(3));
    g.fet(0, { fes: 'bucle', temps: 0 }, 6); assert.equal(g.mira(0, 6.1, {}).pads.size, 0); assert.equal(g.mira(0, 7, {}), null);
    assert.equal(g.mira(0, 8, { bucle: 8 }), null, 'un bucle de la mà no és cosa d\'AUTO');
    m = g.mira(1, 9, { caixaViu: true, caixa: true }); assert.ok(m.mode === 'mostra' && m.pads.has(1) && m.noms[1] === 'SNARE');
    m = g.mira(0, 9, { costat: -1 }); assert.ok(m.mode === 'mostra' && m.pads.has(4) && !m.pads.has(5) && m.noms[4] === '◀ VOX'); assert.ok(g.mira(0, 9.1, { costat: 1 }).pads.has(5));
    g.fet(1, { fes: 'esclat', val: 1 }, 10); m = g.mira(1, 10.1); assert.ok(m.pads.has(3) && m.noms[3] === 'CRASH');
    g.fet(1, { fes: 'entra', junts: true, cop: 4 }, 12, 0); m = g.mira(1, 12.05); assert.ok(m.botons.has('play') && m.botons.has('sync') && m.pads.has(0));
});

test('una frase de la que ve es toca des del seu plat, i el crossfader li obre pas i torna', () => {
    const l = alPlat([{ t: -5, plat: 'C', fes: 'entra', cop: 0 }, { t: -4, plat: 'C', fes: 'salta', cop: 1 }, { t: -4, plat: 'A', fes: 'mig', val: .3 }, { t: 1, plat: 'C', fes: 'para' }], 303, 0);
    assert.ok(!l.some(e => e.plat === 'C')); assert.deepEqual(l.filter(e => e.plat === 'B').map(e => e.cop), [303, 304, undefined]);
    const x = l.filter(e => e.fes === 'creuat'); assert.ok(x[0].fins === .5 && x[0].t < -5 && x[1].fins === 0 && x[1].t + x[1].dura < 1);
    assert.equal(alPlat([{ t: 0, plat: 'C', fes: 'entra', cop: 0 }, { t: 2, plat: 'C', fes: 'para' }], 0, .5).filter(e => e.fes === 'creuat').length, 0, 'si ja és al mig, no cal');
});

test('a la taula: els pads ensenyen el que fa AUTO, i la mà hi pot tocar igual', () => {
    let gest = null; const fets = [], plat = { ondes: [1], punts: Array(8).fill(null), mates: [], fxPosats: [false, false, false], fxTria: 0, filtre: .5 }, motor = { plats: [plat, plat], taula: {}, estat: () => ({ toca: true, bucle: null }), gest: () => gest, punts: () => [5, null, null, null, null, null, null, null], fxVist: () => ({ posats: [true, false, false], tria: 0 }), vist: () => .8 };
    const mans = creaMans({ fes: (q, v) => { fets.push([q, v]); return true; }, motor: () => motor });
    assert.equal(mans.llum('pad', 0, '0'), 1); assert.equal(mans.llum('pad', 0, '1'), 0); assert.equal(mans.llum('fxOn', 0), 1); assert.equal(mans.llum('aire0', 0), 1);
    gest = { mode: 'bucle', pads: new Set([4]), botons: new Set(['bucle']), noms: {}, mida: 4 };
    assert.equal(mans.llum('mode', 0, 'bucle'), 1); assert.equal(mans.llum('mode', 0, 'cue'), 0); assert.ok(mans.toca('pad', 0, '4') && !mans.toca('pad', 0, '3') && mans.toca('bucle', 0)); assert.equal(mans.llum('pad', 0, '4'), 1);
    const pobra = creaMans({ fes: () => true, motor: () => motor, senseFx: () => true }); gest = null;
    assert.ok(pobra.modeAra(0) === 'fx' && pobra.toca('pad', 0, '0') && !pobra.toca('pad', 0, '1'), 'sense botons FX, l\'efecte surt als pads'); assert.equal(mans.modeAra(0), 'cue');
    gest = { mode: 'bucle', pads: new Set([4]), botons: new Set(['bucle']), noms: {}, mida: 4 };
    mans.prem('pad', 0, '2', true); gest = null; mans.prem('pad', 0, '2', false); assert.deepEqual(fets, [['a.bucle', 1]]);
    assert.equal(mans.llum('mode', 0, 'cue'), 1, 'i quan acaba, els pads tornen on els tenia la mà');
});

test('cada mòdul del DJ declara els altres que fa servir: a node no es nota, al navegador no arrenca', () => {
    const NOMS = ['Ritme', 'Veu', 'Generes', 'Moments', 'Mostres', 'Gestos', 'Frases', 'Estructura', 'Patrons', 'Pastis', 'Rutines', 'Assaig', 'Sessio', 'Skins', 'Porta', 'Aspecte', 'Cabina', 'Mesa', 'Motor', 'Botons'], falten = [];
    for (const f of ['dj', 'dj-ritme', 'dj-veu', 'dj-sessio', 'dj-generes', 'dj-frases', 'dj-estructura', 'dj-patrons', 'dj-pastis', 'dj-mostres', 'dj-gestos', 'dj-moments', 'dj-rutines', 'dj-assaig', 'dj-obrer', 'dj-motor', 'dj-skins', 'dj-porta', 'dj-aspecte', 'dj-cabina', 'mesa']) {
        const s = readFileSync(new URL('../' + f + '.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
        for (const n of NOMS) if (new RegExp(`(?<![\\w.$'])${n}\\.[a-zA-Z]`).test(s) && !new RegExp(`(const|let|var|,) *${n}\\b *=|{[^}]*\\b${n}\\b[^}]*} *=`).test(s)) falten.push(f + ': ' + n);
    }
    assert.deepEqual(falten, []);
});

test('a cada taula hi ha on veure un eco, una sala, un filtre, un bucle i un punt', () => {
    const { htmlTaula, TAULES } = req('../dj-skins.js');
    assert.ok(TAULES.length > 5);
    for (const t of TAULES) {
        const h = htmlTaula(t);
        for (const [que, re] of [['efecte', /fxOn|fxPosa|fxTaula|data-hw="mode/], ['filtre', /\.filtre"|data-llum="aire|a\.baix"/], ['bucle', /"bucle"/], ['pads', /data-hw="pad"/], ['play', /data-hw="play"/], ['crossfader', /"creuat"/], ['fader', /a\.vol"/]]) assert.match(String(h), re, t.id + ': ' + que);
    }
});
