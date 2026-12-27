// DJ: els gestos escrits. Els patrons de fader, els greus que van d'una mà a l'altra i el disc picat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { PATRONS, obertures, fader, relleu, pica, llanca } = createRequire(import.meta.url)('../dj-patrons.js');

const suma = xs => xs.reduce((n, [a, z]) => n + z - a, 0);
test('cada patró: ordenat, dins del seu lloc, sense trepitjar-se i mai més llarg de dos compassos', () => {
    for (const nom in PATRONS) for (const dura of [2, 4, 8]) {
        const xs = obertures(nom, { t: -8, dura });
        assert.ok(xs.length, nom);
        let abans = -8;
        for (const [a, z] of xs) { assert.ok(a >= abans - 1e-9 && z > a && z <= -8 + dura + 1e-9, `${nom} ${dura}: ${a} ${z}`); abans = z; }
        assert.ok(suma(xs) > dura * .2 && suma(xs) < dura * .8, `${nom}: ni sempre obert ni sempre tancat`);
    }
    assert.throws(() => obertures('pingpong', { t: 0, dura: 16 }), /curt/);
});

test('contratemps: B només s\'obre a la segona meitat de cada cop', () => {
    assert.deepEqual(obertures('contratemps', { t: 0, dura: 4 }), [[.5, 1], [1.5, 2], [2.5, 3], [3.5, 4]]);
});
test('ping-pong: ara l\'una, ara l\'altra', () => {
    assert.deepEqual(obertures('pingpong', { t: 0, dura: 2, graella: .5 }), [[.5, 1], [1.5, 2]]);
});
test('stutter creixent: 1/2, 1/4, 1/8, 1/16', () => {
    const xs = obertures('creixent', { t: 0, dura: 4 }), passos = [...new Set(xs.slice(1).map(([a], i) => +(a - xs[i][0]).toFixed(4)))];
    assert.deepEqual(passos, [.5, .25, .125, .0625]);
});
test('tresets: tres per cop', () => {
    assert.equal(obertures('tresets', { t: 0, dura: 2 }).length, 6);
});

test('amb el crossfader, corba seca i torna suau; amb el fader de canal, els mandos on toca', () => {
    const c = fader('pingpong', { t: -4, dura: 4, amb: 'creuat' });
    assert.deepEqual([c[0].fes, c[0].val, c.at(-1).fes, c.at(-1).val], ['corba', 1, 'corba', 0]);
    assert.ok(c.every(e => ['corba', 'creuat'].includes(e.fes) && e.t >= -4 && e.t <= 0));
    const v = fader('trossejat', { t: 0, dura: 4, amb: 'vol', plat: 'B', vol: .9 });
    assert.ok(v.every(e => e.plat === 'B' && e.fes === 'vol' && [0, .9].includes(e.val)));
    assert.equal(v.at(-1).val, 0, 'acaba tancat: qui cau després ja l\'obrirà');
});

test('relleu de greus: mai tots dos oberts', () => {
    const xs = relleu({ t: 0, dura: 16, cada: 4, A: .5, B: .55 }), q = { A: .5, B: 0 };
    for (let t = 0; t < 16; t += .25) { for (const e of xs) if (Math.abs(e.t - t) < .13) q[e.plat] = e.val; assert.ok(Math.min(q.A, q.B) === 0 && Math.max(q.A, q.B) > .4, `${t}`); }
});

test('picar el disc: salta al mateix cop i cada toc és curt', () => {
    const xs = pica({ plat: 'B', cop: 64, tocs: [-1, -.5, -.25], fi: 0, vol: 1 });
    assert.deepEqual(xs.filter(e => e.fes === 'salta').map(e => [e.t, e.cop]), [[-1, 64], [-.5, 64], [-.25, 64]]);
    assert.equal(xs.filter(e => e.fes === 'vol').at(-1).val, 0);
});

test('llançar: s\'obre, l\'eco l\'agafa, es tanca de cop', () => {
    const xs = llanca({ plat: 'A', t: -2, dura: 1, vol: 1 }), v = xs.filter(e => e.fes === 'vol');
    assert.deepEqual(v.map(e => [e.t, e.val]), [[-2, 1], [-1, 0]]);
    const eco = xs.filter(e => e.fes === 'eco');
    assert.ok(eco[0].t < -1 && eco[0].val > .5 && eco.at(-1).val === 0 && eco.at(-1).t >= -1);
});
