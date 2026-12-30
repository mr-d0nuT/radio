// DJ: escoltar les cançons triades (to, energia) i ordenar-les com una sessió.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const req = createRequire(import.meta.url), S = req('../dj-sessio.js');
const SR = 22050;

/** Una roda d'acords (semitons des del do 4) amb harmònics. `fora`: desafinació, en semitons. */
function acords(roda, segons = 24, fora = 0) {
    const x = new Float32Array(segons * SR);
    for (let i = 0; i < x.length; i++) {
        const t = i / SR;
        for (const n of roda[Math.floor(t / 2) % roda.length]) for (const h of [1, 2, 3]) x[i] += .08 / h * Math.sin(2 * Math.PI * 261.626 * 2 ** ((n + fora) / 12) * h * t);
    }
    return x;
}
const major = n => [n, n + 4, n + 7], menor = n => [n, n + 3, n + 7];

test('sent el to: do major, la menor i fa sostingut menor, i si està desafinada', () => {
    const o = r => { const x = S.oida(r, SR); return [x.to, Boolean(x.menor)]; };
    assert.deepEqual(o(acords([major(0), major(5), major(7), major(0)])), [0, false]);
    assert.deepEqual(o(acords([menor(-3), menor(2), major(-5), menor(-3)])), [9, true]);
    assert.deepEqual(o(acords([menor(6), menor(-1), major(4), menor(6)])), [6, true]);
    const x = S.oida(acords([major(0), major(5), major(7), major(0)], 24, .3), SR);
    assert.ok(x.to === 0 && Math.abs(x.afina - .3) < .08, JSON.stringify(x));
});

const can = (id, b, t, m, e = .6, mes = {}) => ({ id, titol: 'Peça ' + id.repeat(4), b, c: 1, t, m, a: 0, k: .8, e, s: 300, ...mes });

test('la roda dels tons: la menor és 8A, do major 8B, i els veïns lliguen', () => {
    assert.deepEqual([S.camelot(can('x', 120, 9, 1)), S.camelot(can('x', 120, 0, 0)), S.camelot(can('x', 120, 4, 1)), S.camelot(can('x', 120, 9, 1, .6, { k: 0 }))], ['8A', '8B', '9A', '']);
    const la = can('a', 120, 9, 1), xoc = (t, m, vel) => S.xocDeTons(la, can('b', 120, t, m), vel);
    assert.ok(xoc(9, 1) <= xoc(4, 1) && xoc(4, 1) < .35 && xoc(0, 0) < .35 && xoc(3, 1) > .7);
    assert.ok(xoc(8, 1, 2 ** (1 / 12)) < .1, 'accelerada un semitò, sol sostingut sona la');
});

test('la sessió: comença tranquil·la, puja de tempo i d\'un to al del costat', () => {
    const xs = [can('d', 140, 4, 1, .8), can('b', 126, 4, 1, .6), can('a', 122, 9, 1, .5), can('e', 141, 11, 1, .8), can('c', 131, 4, 1, .7)];
    assert.equal(S.ordena(xs).join(''), 'abcde');
    assert.equal(S.ordena(xs, can('z', 142, 11, 1, .8))[0], 'e', 'amb una de sonant, segueix a partir d\'ella');
    assert.deepEqual(S.ordena([]), []);
});

test('no es deixa cap cançó ni la repeteix, i de milers en fa trossos', () => {
    for (const n of [1, 2, 7, 60, 950]) {
        const xs = Array.from({ length: n }, (_, i) => can('q' + i, 90 + (i * 37) % 80, i % 12, i % 2, (i % 10) / 10, { titol: 'tema' + i + ' grup' + i })), t = Date.now();
        assert.equal(new Set(S.ordena(xs)).size, n);
        assert.ok(Date.now() - t < 4000, n + ' cançons');
    }
});

test('si la que sona encara no s\'ha escoltat, o d\'alguna no se\'n sap res, l\'ordre surt igualment i no s\'hi queda voltant', () => {
    const xs = [0, 1, 2, 3].map(i => ({ id: 'l' + i, titol: 'Lenta ' + 'abcd'[i].repeat(4), b: 84 + i, c: 1, e: .4, p: .2, t: i, m: 1, a: 0, k: .5 }));
    // El bucle s'enduria la pàgina sencera: es prova a fora, i amb rellotge
    for (const [des, cua] of [[{ id: 'x', titol: 'Posada a mà', b: 140 }, xs], [null, [...xs, { id: 'n', titol: 'Sense escoltar' }]], [{ id: 'x', titol: 'Res' }, [{ id: 'n', titol: 'Sense escoltar' }]]]) {
        const r = spawnSync(process.execPath, ['-e', `const S = require(${JSON.stringify(req.resolve('../dj-sessio.js'))}); console.log(JSON.stringify(S.ordena(${JSON.stringify(cua)}, ${JSON.stringify(des)})))`], { encoding: 'utf8', timeout: 4000 });
        assert.equal(r.status, 0, 'no ha acabat'); assert.deepEqual(JSON.parse(r.stdout).sort(), cua.map(x => x.id).sort());
    }
});

test('dues versions del mateix tema no van seguides', () => {
    const w = t => S.paraules(t);
    assert.ok(S.mateixTema(w('01. Kay Cee - Millenium Stringz (Radio Edit)'), w('03 - Millenium Stringz - Vocal Mix')));
    assert.ok(!S.mateixTema(w('Marco V - Indicator (Original Mix)'), w('Nick Sentience - Discotech (Original Mix)')));
    const xs = Array.from({ length: 14 }, (_, i) => can('v' + i, 130 + i * .2, 9, 1, .6, { titol: i === 3 ? 'Infernal - Muzaik' : i === 4 ? 'Infernal - Muzaik (Extended)' : `titol${i} artista${i}` })), o = S.ordena(xs);
    assert.ok(Math.abs(o.indexOf('v3') - o.indexOf('v4')) >= 6, o.join());
});

test('les escoltades van en ordre de sessió; les altres, al darrere i sense tocar', () => {
    // La cançó porta coses pròpies que es diuen com les del resum: no s'hi han de barrejar
    const sap = { a: can('a', 122, 9, 1, .5), b: can('b', 126, 4, 1, .6), c: can('c', 131, 4, 1, .7), d: can('d', 140, 4, 1, .8) }, L = ['mala', 'd', 'nova', 'b', 'a', 'c'].map(id => ({ id, titol: 'Peça ' + id.repeat(4), c: {}, b: 'x' }));
    const o = S.sessio(L, id => sap[id], null, id => id === 'mala');
    assert.deepEqual(o.map(x => x.id), ['a', 'b', 'c', 'd', 'nova', 'mala']);
    assert.equal(o[0], L[4], 'torna les mateixes cançons');
});

test('una carpeta amb carpetes a dins', () => {
    const r = S.arbre(['01.mp3', 'Trance/b.mp3', 'Trance/90s/a.mp3', 'Pop 10/x.mp3', 'Pop 2/y.mp3'].map(f => ({ id: 'carpeta:' + f })), 'Música', 'dir:');
    assert.deepEqual([r.nom, r.items.length, r.seves.length, r.dins.map(x => x.nom)], ['Música', 5, 1, ['Pop 2', 'Pop 10', 'Trance']]);
    const t = r.dins[2];
    assert.deepEqual([t.id, t.items.length, t.seves.length, t.dins[0].id, t.dins[0].items[0].id], ['dir:Trance/', 2, 1, 'dir:Trance/90s/', 'carpeta:Trance/90s/a.mp3']);
});

test('escolta només les triades, un cop cadascuna, i les que fallen no encallen la cua', async () => {
    const mem = new Map([['ja', {}]]), llegides = [];
    const o = S.creaOida({
        memoria: { llegeix: id => mem.get(id) || null, desa: (id, v) => mem.set(id, v) },
        llegeix: async c => { llegides.push(c.id); if (c.id === 'mala') throw new Error('no'); return new ArrayBuffer(8); },
        descodifica: async () => ({ duration: 200, sampleRate: SR, numberOfChannels: 1, getChannelData: () => new Float32Array(8) }),
        treballa: async () => ({ b: 120 }),
    });
    const fins = async () => { for (let i = 0; i < 50 && o.falten(); i++) await new Promise(r => setImmediate(r)); };
    o.demana(['ja', 'x', 'mala', 'y', 'x', 'z'].map(id => ({ id })));
    assert.equal(o.falten(), 4);
    o.demana(['ja', 'x', 'mala', 'y'].map(id => ({ id })));          // la z ja no
    await fins();
    assert.deepEqual([llegides.join(), o.falten(), o.falla('mala'), mem.has('y')], ['x,mala,y', 0, true, true]);
    o.demana([{ id: 'mala' }]);
    assert.equal(o.falten(), 0, 'no hi torna fins que se la perdona');
    o.perdona(); o.demana([{ id: 'mala' }]);
    assert.equal(o.falten(), 1);
    await fins();
});

test('les que ja se saben, però amb alguna cosa de menys, s\'hi torna al final, d\'una en una i sense dir que en falten', async () => {
    const mem = new Map([['a', { b: 1 }], ['b', { b: 1 }]]), ordre = [], vells = new Set(['a', 'b']);
    let ara = 0, alhora = 0;
    const o = S.creaOida({
        memoria: { llegeix: id => mem.get(id) || null, desa: (id, v) => mem.set(id, v) }, repassa: id => vells.has(id), alhora: 2,
        llegeix: async c => { ordre.push(c.id); alhora = vells.has(c.id) ? Math.max(alhora, ++ara) : alhora; await new Promise(r => setImmediate(r)); return new ArrayBuffer(8); },
        descodifica: async () => ({ duration: 200, sampleRate: SR, numberOfChannels: 1, getChannelData: () => new Float32Array(8) }),
        treballa: async () => ({ r: { b: 2 }, a: {}, veu: null }), onSentida: id => { if (vells.delete(id)) ara--; },
    });
    o.demana(['a', 'x', 'b', 'y'].map(id => ({ id })));
    assert.equal(o.falten(), 2);
    for (let i = 0; i < 80; i++) await new Promise(r => setImmediate(r));
    assert.deepEqual([ordre.slice(0, 2).sort().join(), ordre.slice(2).join(), alhora, o.falten()], ['x,y', 'a,b', 1, 0]);
});

test('d\'una cançó escoltada en passa tot el que se n\'ha tret, i es torna a escoltar si en falta el mapa', async () => {
    const mem = new Map([['vella', { b: 140 }]]), sentides = [], mapes = new Set();
    const o = S.creaOida({
        memoria: { llegeix: id => mem.get(id) || null, desa: (id, v) => mem.set(id, v) }, sap: (d, id) => Boolean(d) && mapes.has(id),
        llegeix: async () => new ArrayBuffer(8), etiqueta: () => 'Trance', descodifica: async () => ({ duration: 200, sampleRate: SR, numberOfChannels: 1, getChannelData: () => new Float32Array(8) }),
        treballa: async () => ({ r: { b: 141 }, a: { mapa: [] }, veu: { pas: 1 } }), onSentida: (id, x) => { mapes.add(id); sentides.push([id, x.durada, x.veu.pas, x.etiqueta]); },
    });
    o.demana([{ id: 'vella' }]);
    for (let i = 0; i < 50 && o.falten(); i++) await new Promise(r => setImmediate(r));
    assert.deepEqual([sentides, mem.get('vella')], [[['vella', 200, 1, 'Trance']], { b: 141 }]);
    o.demana([{ id: 'vella' }]);
    assert.equal(o.falten(), 0);
});

test('mentre es mescla no se n\'escolta cap de nova; després, segueix sola', async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const mem = new Map(), llegides = []; let mescla = true;
    const o = S.creaOida({
        memoria: { llegeix: id => mem.get(id) || null, desa: (id, v) => mem.set(id, v) }, ocupat: () => mescla,
        llegeix: async c => { llegides.push(c.id); return new ArrayBuffer(8); },
        descodifica: async () => ({ duration: 200, sampleRate: SR, numberOfChannels: 1, getChannelData: () => new Float32Array(8) }), treballa: async () => ({ b: 120 }),
    });
    const passa = async () => { for (let i = 0; i < 40; i++) await new Promise(r => setImmediate(r)); };
    o.demana([{ id: 'x' }, { id: 'y' }]); await passa(); t.mock.timers.tick(5000); await passa();
    assert.deepEqual([llegides, o.falten()], [[], 2]);
    mescla = false; t.mock.timers.tick(1000); await passa();
    assert.deepEqual([llegides, o.falten()], [['x', 'y'], 0]);
});

test('sense plans, una sessió viva no comença per la més lenta', () => {
    const S = createRequire(import.meta.url)('../dj-sessio.js'), xs = Array.from({ length: 12 }, (_, i) => ({ id: 'v' + i, titol: 'Peça ' + String.fromCharCode(97 + i), b: 120 + i * 3, c: 1, t: 5, m: 1, a: 0, k: .7, e: .7 })), b = id => xs.find(x => x.id === id).b;
    assert.ok(b(S.ordena(xs)[0]) <= 123);
    assert.ok(b(S.ordena(xs, null, true)[0]) >= 147);
});
