// Les taules de DJ: que cada peça dibuixada faci alguna cosa, i que se sàpiga quina s'ha endollat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { TAULES, ORIGINAL, taulaDe, idDe, esTaula, htmlTaula, encaixa, creaMans } = createRequire(import.meta.url)('../dj-skins.js');
const atributs = (h, re) => [...h.matchAll(re)].map(m => m[0]);
const dada = (tros, nom) => (new RegExp(`data-${nom}="([^"]*)"`).exec(tros) || [])[1];

/** Un motor de mentida: ho apunta tot i respon com si hi hagués cançó. */
function motorFals() {
    const plat = () => ({ ondes: [1], bpm: 120, primer: 0, cue: 0, punts: Array(8).fill(null), mates: [false, false, false], fxPosats: [], fxTria: 0, fxTemps: .5, filtre: .5, entrada: null });
    return { plats: [plat(), plat()], taula: { fx: 0, volum: 1, cascosMescla: 0, quantitza: true }, estat: () => ({ toca: true, bucle: null }), pos: () => 1, bpmAra: () => 120, quadrat: () => true };
}
function banc() {
    const fets = [], motor = motorFals();
    const mans = creaMans({ fes: (q, v) => { fets.push([q, v]); return true; }, motor: () => motor, llista: (q, v) => fets.push(['llista.' + q, v]), sense: () => fets.push(['sense']) });
    return { fets, motor, mans };
}

test('hi ha deu taules, cadascuna amb el seu nom, i la de sempre a part', () => {
    assert.equal(TAULES.length, 10);
    assert.equal(new Set(TAULES.map(t => t.id)).size, 10);
    assert.equal(taulaDe(ORIGINAL), null);
});

for (const t of TAULES) test(`${t.nom}: cada botó fa feina o diu que no en té`, () => {
    const h = htmlTaula(t);
    assert.doesNotMatch(h, /undefined|NaN/);
    const botons = atributs(h, /<button[^>]*data-hw="[^>]*>/g);
    for (const p of ['play', 'cue', 'sync']) for (const d of ['0', '1']) assert.ok(botons.some(b => dada(b, 'hw') === p && dada(b, 'd') === d), `falta ${p} ${d}`);
    for (const b of botons) {
        const { fets, mans } = banc(), que = dada(b, 'hw'), d = dada(b, 'd') === undefined ? null : Number(dada(b, 'd')), i = dada(b, 'i'), alt = dada(b, 'alt') || '';
        const estat = () => JSON.stringify([mans.mode, mans.estat, mans.llum(que, d, i, alt)]);
        // Un mode que ja hi és no canvia res: se'n posa un altre abans
        if (que === 'mode') mans.mode[d] = 'res';
        const abans = estat();
        mans.prem(que, d, i, true, alt); mans.prem(que, d, i, false, alt);
        assert.ok(fets.length || estat() !== abans, `${que} ${d} ${i} no fa res`);
    }
    // Els pads, en tots els modes que la taula deixa triar
    for (const m of new Set(botons.filter(b => dada(b, 'hw') === 'mode').flatMap(b => [dada(b, 'i'), dada(b, 'alt')]).filter(Boolean))) for (const b of botons.filter(x => dada(x, 'hw') === 'pad')) {
        const { fets, mans } = banc(), d = Number(dada(b, 'd'));
        mans.mode[d] = m;
        mans.prem('pad', d, dada(b, 'i'), true); mans.prem('pad', d, dada(b, 'i'), false);
        assert.ok(fets.length && fets.every(([, v]) => v === undefined || !Number.isNaN(v)), `pad ${dada(b, 'i')} en ${m}`);
    }
    for (const l of atributs(h, /data-llum="[^>]*>/g)) assert.ok([0, 1, 2, 3].includes(banc().mans.llum(dada(l, 'llum'), dada(l, 'd') === undefined ? null : Number(dada(l, 'd')), dada(l, 'i'))));
});

test('SHIFT: aguantat dura mentre s\'aguanta; amb un toc sol, fins al toc següent', () => {
    const { fets, mans } = banc(), toc = (q, d, i) => { mans.prem(q, d, i, true); mans.prem(q, d, i, false); };
    mans.prem('shift', 0, undefined, true); toc('pad', 0, '2'); mans.prem('shift', 0, undefined, false); toc('pad', 0, '2');
    assert.deepEqual(fets.splice(0).map(f => f[0]), ['a.treuPunt', 'a.punt']);
    toc('shift', 0); toc('pad', 0, '1'); toc('pad', 0, '1'); toc('shift', 0); toc('pad', 0, '1');
    assert.deepEqual(fets.splice(0).map(f => f[0]), ['a.treuPunt', 'a.treuPunt', 'a.punt']);
});

test('en canviar de taula no queda res premut', () => {
    const { fets, mans } = banc();
    mans.prem('rev', 1, undefined, true); mans.prem('cue', 0, undefined, true); mans.prem('shift', 0, undefined, true);
    fets.length = 0; mans.deixa();
    assert.deepEqual(fets.sort(), [['a.cueMesa', false], ['b.reves', false]]);
    assert.equal(mans.llum('shift', 0), 0);
});

test('sap quina taula és pel nom amb què es presenta', () => {
    for (const [nom, id] of [['DJControl Inpulse 200 MK2', 'i200'], ['DJControl Inpulse 300 MK2', 'i300'], ['DJControl Inpulse 300', 'i300'], ['DJControl Inpulse 500', 'i500'], ['DJControl Inpulse T7', 't7'],
        ['DJControl Starlight', 'star'], ['DJ Control Jogvision', 'visio'], ['P32 DJ', 'p32'], ['DJControl Mix Ultra', 'ultra'], ['Hercules DJControl T10', 't10'], ['Traktor Kontrol S2 MK3', 's2mk3']]) assert.equal(idDe(nom), id, nom);
    assert.equal(idDe('Teclat USB'), '');
    assert.equal(idDe(null), '');
    assert.ok(esTaula({ nom: 'DJControl Instinct' }));
    assert.ok(esTaula({ nom: '', fabricant: 1784 }));
    assert.ok(!esTaula({ nom: 'Teclat USB', fabricant: 1133 }));
});

test('la taula sempre hi cap, a qualsevol pantalla', () => {
    const tros = (w, h) => { const v = {}; return { dataset: { w, h }, style: Object.assign(v, { setProperty: (k, x) => { v[k] = x; } }) }; };
    for (const t of TAULES) for (const [w, h] of [[828, 290], [374, 560], [784, 960], [1264, 610], [320, 400], [2000, 700]]) {
        const parts = [tros(...t.plat), tros(...t.mescla), tros(...t.plat)];
        encaixa({ children: parts, classList: { toggle() {} } }, w, h);
        const [a, m, b] = parts.map(p => [parseFloat(p.style.width), parseFloat(p.style.height)]);
        if (w >= h) { assert.ok(a[0] + m[0] + b[0] <= w + 1 && Math.max(a[1], m[1]) <= h + 1, `${t.id} ${w}x${h}`); continue; }
        const costat = a[0] * 2 <= w;
        assert.ok(m[0] <= w + 1 && a[0] <= w + 1 && (costat ? a[1] : a[1] * 2) + m[1] <= h + 1, `${t.id} ${w}x${h}`);
    }
});
