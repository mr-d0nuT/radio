// DJ: la cabina. El que s'ha triat, el que diu la tira, i el registre.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url), C = req('../dj-cabina.js'), R = req('../dj-rutines.js');

test('tots els idiomes ho diuen tot, i cada rutina té nom', () => {
    const claus = Object.keys(C.TEXTOS.ca).sort(), DJ = req('../dj.js');
    assert.deepEqual(Object.keys(C.TEXTOS).sort(), Object.keys(DJ.TEXTOS).sort());
    for (const [l, t] of Object.entries(C.TEXTOS)) {
        assert.deepEqual(Object.keys(t).sort(), claus, l);
        for (const [k, v] of Object.entries(t)) if (k !== 'rutines') assert.ok(typeof v === 'string' && v, `${l} ${k}`);
        for (const r of [...R.RUTINES.filter(x => x !== 'rescat'), ...R.RESCATS, 'fosa']) assert.ok(t.rutines[r], `${l}: ${r}`);
    }
    assert.deepEqual([C.TEXTOS.es.espera, C.TEXTOS.es.ve, C.TEXTOS.es.pont, C.TEXTOS.ja.lliguen], ['Buscando el momento…', 'A continuación', 'puente entre géneros', 'キーが合う']);
});

test('recorda la intensitat', () => {
    let desat = null; const ls = { getItem: () => desat, setItem: (_, v) => { desat = v; } }, e = C.creaEstat(ls);
    assert.equal(e.dosi, 1);
    e.canviaDosi(); assert.equal(C.creaEstat(ls).dosi, 2);
    e.canviaDosi(); assert.equal(C.creaEstat(ls).dosi, 0);
    desat = '{mal'; assert.equal(C.creaEstat(ls).dosi, 1);
});

test('la tira diu què ve, com, i quants compassos falten; si no sona res, calla', () => {
    const t = C.TEXTOS.ca;
    assert.equal(C.diu(t, null).b, t.espera);
    assert.equal(C.diu(t, null, false).b, '');
    assert.deepEqual(C.diu(t, { a: 'Tema' }), { b: 'Tema', small: t.espera, i: '', ara: false });
    const x = C.diu(t, { a: 'Tema', rutina: 'respir', compassos: 12, ara: false, bpm: 150.4, tempo: -.021, lliguen: true, pont: false });
    assert.deepEqual(x, { b: 'Tema', small: 'respir i caiguda · 150 BPM · −2.1 % · els tons lliguen', i: '12', ara: false });
    assert.match(C.diu(t, { a: 'T', rutina: 'eco', compassos: 0, ara: true, tempo: null, lliguen: false, pont: true }).small, /^Mesclant: sortida amb eco · els tons no lliguen · pont/);
});

test('a la pantalla d\'una taula, el que ve hi cap en una ratlla: quan, i com', () => {
    const t = C.TEXTOS.ca, p = { a: 'Tema', rutina: 'redoble', compassos: 12, ara: false, bpm: 150.4, tempo: -.021, lliguen: true, pont: false };
    assert.equal(C.curt(t, null), null, 'sense res previst, la línia segueix dient el temps');
    assert.deepEqual(C.curt(t, p), { text: 'en 12 compassos · redoble', titol: 'A continuació: Tema. redoble · 150 BPM · −2.1 % · els tons lliguen', ara: false });
    assert.equal(C.curt(t, { ...p, compassos: 1 }).text, 'en 1 compàs · redoble');
    assert.equal(C.curt(t, p, true).text, '12 ▸ redoble');
    assert.equal(C.curt(t, { ...p, compassos: 0 }, true).text, 'redoble');
    assert.deepEqual([C.curt(t, { ...p, ara: true }).text, C.curt(t, { ...p, ara: true }).ara], ['Mesclant · redoble', true]);
    assert.equal(C.curt(t, { ...p, ara: true }).gran, 'redoble', 'mientras mezcla, el nombre va en grande');
    assert.equal(C.curt(t, { a: 'Tema' }).text, t.espera);
});

test('el compte enrere d\'AUTO: compassos fins a l\'últim, que va a cops; després, MIX', () => {
    const q = (cops, ara = false) => C.compte({ rutina: 'capes', cops, ara });
    assert.equal(C.compte(null), null);
    assert.equal(C.compte({ a: 'Una' }), null, 'encara sense pla');
    assert.deepEqual([q(220), q(33), q(32), q(16.1), q(16), q(4.1)].map(x => [x.text, x.fase]), [['55', 'lluny'], ['9', 'lluny'], ['8', 'prop'], ['5', 'prop'], ['4', 'ja'], ['2', 'ja']]);
    assert.deepEqual([4, 3.2, 3, 2, 1, .1].map(x => [q(x).text, q(x).fase, q(x).cops]), [['1', 'ultim', 4], ['1', 'ultim', 4], ['1', 'ultim', 3], ['1', 'ultim', 2], ['1', 'ultim', 1], ['1', 'ultim', 1]]);
    assert.equal(q(12, true).text, '3', 'si la mescla ja ha començat, compta fins que l\'altra cau');
    assert.deepEqual([q(0, true).text, q(-9, true).fase], ['MIX', 'mix']);
    assert.equal(q(0), null, 'el moment ha passat i no mescla: no diu res');
});

test('el nombre de la mezcla en grande: cuánto mide la línea más larga en una, dos y tres líneas', () => {
    const [u, dos, tres] = C.mides('silenci i caiguda');
    assert.ok(u > dos && dos >= tres, [u, dos, tres].join());
    assert.equal(dos, C.mides('silenci i')[0], 'se parte por donde queda más igualada');
    assert.deepEqual(C.mides('redoble'), Array(3).fill(C.mides('redoble')[0]), 'una palabra no se parte');
    assert.ok(C.mides('旋律漂浮在新节奏上')[1] < 6, 'en chino se parte por cualquier letra');
    for (const l in C.TEXTOS) for (const x of Object.values(C.TEXTOS[l].rutines)) assert.ok(C.mides(x).every(v => v > 0 && Number.isFinite(v)), l + ': ' + x);
});
