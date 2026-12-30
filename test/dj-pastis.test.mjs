// DJ: com ordena AUTO les cançons ràpides. Què hi entra, en quin ordre i a quin pols.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { llista, esSeva, delSeuGust, GUST, TEMPO, dosifica, AJUST } = createRequire(import.meta.url)('../dj-pastis.js');
let q = 11;
const dau = () => (q = (q * 7919 + 13) % 100003) / 100003;
const tema = (i, b, mes = {}) => ({ id: 'c' + i, titol: `Nom${i} Tema${i}`, sub: '', b, c: 1, e: .6 + dau() * .3, p: .8, t: i % 12, m: 1, a: 0, k: .6, s: 240, ...mes });
const biblioteca = [...Array(60)].map((_, i) => tema(i, 134 + dau() * 12)).concat([...Array(12)].map((_, i) => tema(100 + i, 148 + dau() * 16)));

test('hi entra el que li va, i res més', () => {
    const xs = [...biblioteca, tema(200, 110), tema(201, 150, { p: .1 }), tema(202, 150, { c: .1 }), tema(203, 150, { s: 30 }), tema(204, 148, { genere: 'rock' }), tema(205, 150, { p: undefined })];
    const l = llista(xs, { llavor: 1 }), ids = new Set(l.map(x => x.id));
    for (const n of [200, 201, 202, 203, 204, 205]) assert.ok(!ids.has('c' + n), 'c' + n);
    assert.ok(l.length >= 30 && l.length <= 40 && ids.size === l.length, `${l.length}`);
    assert.deepEqual(llista([], { llavor: 1 }), []);
    assert.equal(llista(biblioteca.slice(0, 3), { llavor: 1 }).length, 3, 'amb poca cosa, el que hi ha');
});

test('un sol pols per a tota la sessió, que puja i no torna enrere, sense passar-se de cap tema', () => {
    for (const llavor of [1, 2, 3, 4]) {
        const l = llista(biblioteca, { llavor });
        for (const [i, x] of l.entries()) {
            const v = x.tempo / x.b;
            assert.ok(v >= .96 - 1e-4 && v <= 1.05 + 1e-4, `${x.b} → ${x.tempo}`);
            if (i) assert.ok(x.tempo >= l[i - 1].tempo - 1e-6 && x.tempo <= l[i - 1].tempo * 1.03, `${l[i - 1].tempo} → ${x.tempo}`);
        }
        assert.ok(l[0].tempo >= 138 && l.at(-1).tempo >= 160 && l.at(-1).tempo <= TEMPO + .1, `${l[0].tempo} ${l.at(-1).tempo}`);
    }
});

test('cada cop és diferent, però la mateixa llavor fa la mateixa', () => {
    const a = llista(biblioteca, { llavor: 1 }).map(x => x.id), b = llista(biblioteca, { llavor: 2, abans: [a] }).map(x => x.id);
    assert.deepEqual(llista(biblioteca, { llavor: 1 }).map(x => x.id), a);
    assert.ok(b.filter(x => a.includes(x)).length < a.length * .75, `${b.filter(x => a.includes(x)).length} de ${a.length}`);
    assert.notEqual(a[0], b[0]);
});

test('una cançó nova s\'hi afegeix sense remenar la resta', () => {
    const a = llista(biblioteca, { llavor: 5 }).map(x => x.id), b = llista([...biblioteca, tema(300, 160)], { llavor: 5 }).map(x => x.id);
    assert.ok(b.includes('c300'));
    const comuns = a.filter(x => b.includes(x));
    assert.ok(comuns.length >= a.length - 1);
    const lloc = b.filter(x => comuns.includes(x)); let fora = 0;
    comuns.forEach((x, i) => { if (Math.abs(lloc.indexOf(x) - i) > 4) fora++; });
    assert.ok(fora <= comuns.length * .25, `${fora}`);
});

test('dues versions del mateix tema no hi van totes dues', () => {
    const l = llista([...biblioteca, tema(400, 160, { titol: 'Dancing With Tears In My Eyes (Short Rave)' }), tema(401, 159, { titol: 'Cabballero - Dancing With Tears In My Eyes (Dance mix)' })], { llavor: 3 });
    assert.equal(l.filter(x => /Tears/.test(x.titol)).length, 1);
});

test('coneix el seu gust: els seus temes passen davant, però ni sempre ni en el mateix ordre', () => {
    assert.equal(delSeuGust('11. Veracocha - Carte Blanche (Extended Mix)'), true);
    assert.equal(delSeuGust('Benny Benassi - Love Is Gonna Save Us'), false);
    assert.equal(delSeuGust('Fly Away', 'Haddaway'), false, 'mateix títol, un altre artista');
    const seus = GUST.map((g, i) => tema(600 + i, 150 + dau() * 16, { titol: `${g.artista} - ${g.titol}` })), altres = [...Array(60)].map((_, i) => tema(700 + i, 150 + dau() * 16));
    const llistes = [21, 22, 23].map(llavor => llista([...seus, ...altres], { llavor }).map(x => x.id)), quants = l => l.filter(id => seus.some(x => x.id === id)).length;
    for (const l of llistes) assert.ok(quants(l) > l.length * .55 && quants(l) < l.length, `${quants(l)} de ${l.length}`);
    assert.notDeepEqual(llistes[0], llistes[1]); assert.notDeepEqual(llistes[1], llistes[2]);
    const ordre = llistes.map(l => seus.map(x => l.indexOf(x.id)).filter(i => i >= 0));
    assert.ok(ordre.every(o => o.some((x, i) => i && x < o[i - 1])), 'no és la seva sessió, calcada');
});

test('ho demanen les cançons: vuit de ballables, o tres si són la majoria; el pop i el rock, no', () => {
    const rapides = [0, 1, 2, 3].map(i => tema(800 + i, 150)), pop = [0, 1, 2, 3].map(i => tema(820 + i, 150, { p: .1 })), lentes = [0, 1, 2, 3].map(i => tema(840 + i, 104)), house = [0, 1, 2, 3].map(i => tema(860 + i, 124 + i));
    assert.equal(esSeva(rapides), true);
    assert.equal(esSeva([...rapides, ...pop.slice(0, 2)]), true);
    assert.equal(esSeva([...rapides, ...pop]), false);
    assert.equal(esSeva(pop), false); assert.equal(esSeva(lentes), false);
    assert.equal(esSeva(house), true, 'el house també');
    assert.equal(esSeva([...rapides, ...house, ...Array(90).fill(pop[0])]), true, 'una biblioteca de tot: amb vuit ja es munta la festa');
    assert.equal(esSeva(rapides.slice(0, 2)), false, 'amb dues no n\'hi ha prou'); assert.equal(esSeva([]), false);
    assert.equal(llista([...rapides, ...lentes], { llarg: Infinity }).length, 4);
});

test('un acte segueix des del pols on s\'és: si hi arriben poques, baixa a poc a poc i torna a pujar', () => {
    const xs = [...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => tema(900 + i, 137 + i % 4)), tema(920, 146), tema(921, 148)], l = llista(xs, { llavor: 3, llarg: 10, des: 155 }), t = [155, ...l.map(x => x.tempo)];
    for (let i = 1; i < t.length; i++) {
        assert.ok(l[i - 1].b * 1.07 + 3.01 >= t[i - 1], `${l[i - 1].b} no arriba a ${t[i - 1]}`);
        assert.ok(t[i] >= t[i - 1] * .96 && t[i] <= t[i - 1] * 1.05, `${t[i - 1]} → ${t[i]}`);
    }
    assert.equal(new Set(l.map(x => x.id)).size, l.length);
    assert.ok(llista(xs.slice(0, 10), { llavor: 3, llarg: 10, des: 158 })[0].tempo < 150, 'si no hi ha per on baixar, es torna a començar');
});

test('del house al rave sense cap salt: cap tema no es frena ni s\'accelera més del compte, i cada pas és curt', () => {
    const xs = [...Array(120)].map((_, i) => tema(1000 + i, 119 + dau() * 42));
    for (const llavor of [1, 2, 3, 4, 5, 6]) {
        const l = llista(xs, { llavor, llarg: 10 });
        assert.ok(l.length >= 5, `${l.length}`);
        l.forEach((x, i) => {
            assert.ok(x.tempo >= x.b - .01 && x.tempo <= x.b * 1.0501, `${x.b} a ${x.tempo}`);
            if (i) assert.ok(x.tempo >= l[i - 1].tempo && x.tempo <= l[i - 1].tempo * 1.0551, `${l[i - 1].tempo} → ${x.tempo}`);
        });
    }
});

test('cap cançó no es planifica més lenta del que és: sola, frenada, avorreix', () => {
    const xs = Array.from({ length: 40 }, (_, i) => tema(2000 + i, 128 + (i * 7) % 26));
    for (const des of [0, 134, 150]) { let llarga = 0; for (let llavor = 1; llavor < 40; llavor++) {
        const l = llista(xs, { llavor, llarg: 10, des });
        llarga = Math.max(llarga, l.length);
        l.forEach((x, i) => {
            assert.ok(x.tempo >= x.b - .01 && x.tempo <= x.b * 1.05 + .01, `${llavor}/${des}: ${x.b} a ${x.tempo}`);
            const abans = i ? l[i - 1].tempo : des;
            if (abans) assert.ok(Math.abs(abans / x.b - 1) < .07, `${llavor}/${des}: de ${abans} a una de ${x.b}`);
        });
    } assert.ok(llarga >= 8, `des de ${des}, com a molt ${llarga}`); }
});

test('cada mode té el seu pols: precís, tranquil i pla; club, al mig i puja; festival, a dalt de tot', () => {
    const med = l => [...l].sort((a, b) => a - b)[l.length >> 1], VISTOSES = ['redoble', 'talls', 'resposta', 'anada', 'escalada', 'engany', 'quequeig', 'scratch', 'rentat', 'tons', 'malabars', 'falsa', 'alhora'];
    for (const [nom, xs] of [['ampla', Array.from({ length: 90 }, (_, i) => tema(3000 + i, 120 + (i * 7) % 31))], ['estreta', Array.from({ length: 60 }, (_, i) => tema(3200 + i, 131 + (i * 5) % 14))]]) {
        const [p, c, f] = [0, 1, 2].map(dosi => {
            const ls = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(llavor => llista(xs, { llavor, llarg: 10, dosi }));
            for (const l of ls) l.forEach((x, i) => { assert.ok(x.tempo >= x.b - .01 && x.tempo <= x.b * 1.0501, `${nom} ${dosi}: ${x.b} a ${x.tempo}`); if (i) assert.ok(x.tempo <= l[i - 1].tempo * 1.0551); });
            return { mig: med(ls.flatMap(l => l.map(x => x.tempo))), puja: med(ls.map(l => l[l.length - 1].tempo - l[0].tempo)), llarg: med(ls.map(l => l.length)) };
        }), on = `${nom} ${JSON.stringify([p, c, f])}`, pas = nom === 'ampla' ? 7 : 2;
        assert.ok(c.mig - p.mig >= pas && f.mig - c.mig >= pas, on);
        assert.ok(p.puja <= 5 && c.puja > p.puja, on);
        assert.ok(Math.min(p.llarg, c.llarg, f.llarg) >= 7, on);
    }
    const pes = d => dosifica(AJUST.pesos, d);
    for (const r of VISTOSES) assert.equal(pes(0)[r], 0, `${r} a precís`);
    for (const r of ['redoble', 'talls', 'escalada']) assert.ok(pes(1)[r] < .6 * pes(2)[r] && pes(1)[r] > 0, r);
    assert.ok(pes(0).blend > pes(1).blend && pes(1).blend > pes(2).blend);
});

test('si es canvia de mode a mitja sessió, el pols hi va de mica en mica', () => {
    const xs = Array.from({ length: 90 }, (_, i) => tema(3000 + i, 120 + (i * 7) % 31));
    for (const llavor of [1, 2, 3, 4, 5]) {
        const l = llista(xs, { llavor, llarg: 10, dosi: 0, des: 150 }), t = [150, ...l.map(x => x.tempo)];
        for (let i = 1; i < t.length; i++) assert.ok(t[i] >= t[i - 1] * .96 && t[i] <= t[i - 1] * 1.0551, `${llavor}: ${t}`);
        assert.ok(t[t.length - 1] < 143, `${llavor}: ${t}`);
    }
});

test('de precís a festival es puja per esglaons, i sempre hi ha llista', () => {
    const xs = Array.from({ length: 90 }, (_, i) => tema(3000 + i, 120 + (i * 7) % 31));
    for (const des of [122, 128, 134]) for (const llavor of [1, 2, 3, 4, 5]) {
        const l = llista(xs, { llavor, llarg: 10, dosi: 2, des }), t = [des, ...l.map(x => x.tempo)];
        assert.ok(l.length >= 7, `${des}/${llavor}: ${t}`);
        for (let i = 1; i < t.length; i++) assert.ok(t[i] >= t[i - 1] * .96 && t[i] <= t[i - 1] * 1.0551, `${des}/${llavor}: ${t}`);
        assert.ok(t[t.length - 1] > des * 1.06, `${des}/${llavor}: ${t}`);
    }
});

test('clava i malabars no surten soles a cap mode: escoltades, no van agradar', () => {
    for (const d of [0, 1, 2]) for (const r of ['clava', 'malabars']) assert.equal(dosifica(AJUST.pesos, d)[r], 0, `${r} a ${d}`);
});

// 30-12-2026: amb una llista de 215, gairebé totes al voltant de 128, FESTIVAL va obrir a 123, 125, 127 i 126
test('FESTIVAL obre amb les ràpides de debò, encara que gairebé tota la llista vagi a 128', () => {
    const xs = Array.from({ length: 215 }, (_, i) => ({ id: 'n' + i, titol: 'Tema ' + String.fromCharCode(97 + i % 26) + i, b: i < 55 ? 118 + i % 9 : i < 150 ? 126 + i % 4 : 130 + (i * 7) % 16, c: 1, p: .8, s: 220, t: i % 12, m: 1, a: 0, k: .7, e: .7 }));
    const bs = xs.map(x => x.b).sort((a, b) => a - b), terra = bs[Math.floor(.7 * bs.length)];
    const mig = [0, 1, 2].map(dosi => { const p = Array.from({ length: 40 }, (_, k) => llista(xs, { llavor: k + 1, llarg: 10, dosi })[0].tempo); if (dosi === 2) assert.ok(Math.min(...p) >= terra, `obre a ${Math.min(...p)} i el terra és ${terra}`); return p.reduce((s, x) => s + x, 0) / p.length; });
    assert.ok(mig[2] > mig[1] + 4 && mig[1] > mig[0], mig.map(x => x.toFixed(1)).join(' '));
});
