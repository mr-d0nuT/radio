// DJ: AUTO assaja la sessió abans de tocar-la.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const { aten, creaGuio, creaMapes, resumeix, plat, daus, dausDe, assaja, resum, velDe, ACTE, VERSIO } = req('../dj-assaig.js');
const { mira, obertura } = req('../dj-estructura.js'), { preparaAra, mena, RESCATS } = req('../dj-rutines.js');

/** Una cançó de pista: entrada pelada, tema, pou i gota. `d`: per fer-les diferents. */
function canco(id, bpm, d = 0) {
    const forca = [[64 + 32 * (d % 2), 1, .5], [64, 1, .8], [64, 0, .3], [128, 1, 1], [32, 0, .4], [96, 1, .95], [64, 1, .55]].flatMap(([n, b, e]) => Array(n).fill((b ? 128 : 0) + Math.round(e * 100)));
    const per = 60 / bpm, durada = forca.length * per, pas = .1, n = Math.ceil(durada / pas), mel = Uint8Array.from({ length: n }, (_, i) => (i * pas / per > 128 ? 70 : 10));
    return { mapa: resumeix({ bpm, primer: 0, confianca: 1, mapa: [[0, 0, per]], frase: [[0, 0]], inici: 0, forca: Uint8Array.from(forca) }, { pas, veu: new Uint8Array(n), mel }, durada), seva: { id, titol: 'Tema ' + id, sub: '', b: bpm, c: 1, s: durada, p: .9, e: .7 + (d % 5) / 20, t: d % 12, m: 1, a: .3, k: .5 } };
}
function sala(n = 24) {
    const tot = new Map(Array.from({ length: n }, (_, i) => canco('p' + String(i).padStart(2, '0'), 137 + i % 6, i)).map(x => [x.seva.id, x]));
    tot.set('lenta', { seva: { id: 'lenta', titol: 'Balada', sub: '', b: 84, c: 1, s: 240, p: .3, e: .4, t: 3, m: 1, a: .3, k: .5 } });
    return { tot, xs: [...tot.values()].map(x => x.seva).reverse(), mapa: id => (tot.get(id) || {}).mapa || null, r: id => (tot.get(id) || {}).seva };
}
const MANDOS = () => ({ baix: .5, mig: .5, alt: .5, vol: 1, eco: 0, hp: 0, lp: 0, filtre: .5, pong: 0, ecoT: 0, rev: 0, aire: 0 });
const O = { clau: 'x', dosi: 2, llavor: 5, sonades: [] };

test('AUTO: primer un acte que puja, i les lentes al final de tot', () => {
    const s = sala(), g = creaGuio({ mapa: s.mapa, r: s.r }), l = g.ordre(s.xs, null, O);
    assert.equal(l.length, s.xs.length); assert.equal(new Set(l).size, l.length, 'hi són totes, un cop');
    assert.equal(l.at(-1), 'lenta');
    const t = l.slice(0, ACTE).map(g.tempo);
    assert.ok(t.every((x, i) => !i || x >= t[i - 1] - .01) && t.at(-1) > t[0], t.join(' '));
    assert.deepEqual(g.ordre(s.xs, null, O), l, 'mentre no canvia res, l\'ordre tampoc');
});

test('una aturada curta de la cançó també compta: cinc cops de no res se senten', () => {
    const { muda } = req('../dj-estructura.js'), { mapa } = canco('x', 120), forca = Uint8Array.from(mapa.forca), amb = n => ({ ...mapa, forca: forca.map((v, i) => (i >= 300 && i < 300 + n ? 3 : v)) });
    assert.equal(muda(amb(0), 260, 340), 0); assert.equal(muda(amb(2), 260, 340), 0, 'dos cops són un tall, i fan gràcia');
    assert.equal(muda(amb(5), 260, 340), 2.5); assert.equal(muda(amb(5), 310, 340), 0, 'si ja hi ha passat, tant és');
});

test('un house de 121 és de pista, però enmig d\'una nit a 140 no s\'hi accelera: ve quan li toca o no ve a l\'acte', () => {
    const s = sala(), house = { ...s.r('lenta'), id: 'house', titol: 'House', b: 121, p: .8 }, r = id => (id === 'house' ? house : s.r(id)), g = creaGuio({ mapa: s.mapa, r });
    for (let llavor = 1; llavor < 9; llavor++) {
        const l = g.ordre([...s.xs, house], null, { ...O, llavor }), i = l.indexOf('house');
        assert.ok(i >= 0 && i < l.indexOf('lenta'), `${i}`);
        if (i < ACTE) assert.ok(g.tempo('house') <= 121 * 1.07, `${g.tempo('house')}`);
    }
});

test('AUTO: l\'acte se segueix cançó a cançó, i el que ve surt del pols on s\'ha arribat', () => {
    const s = sala(), g = creaGuio({ mapa: s.mapa, r: s.r }), sonades = [];
    let de = null, abans = 0;
    for (let i = 0; i < 20; i++) {              // al final en queden tan poques que potser cap ja no hi arriba
        const l = g.ordre(s.xs.filter(x => !sonades.includes(x.id)), de, { ...O, sonades: sonades.map(id => s.r(id).titol) }), t = g.tempo(l[0]);
        if (abans && i < 17) assert.ok(t > abans * .955 && t < abans * 1.055, `${i}: ${abans} → ${t}`);
        if (de) assert.equal(typeof g.daus(de.id, l[0]), 'function', 'el canvi s\'havia assajat');
        sonades.push(l[0]); de = s.r(l[0]); abans = t;
    }
    assert.equal(new Set(sonades).size, 20);
});

test('cada nit, unes altres i en un altre ordre; les que han sonat fa poc, menys', () => {
    const s = sala(36), nit = (llavor, sentida) => creaGuio({ mapa: s.mapa, r: s.r, sentida }).ordre(s.xs, null, { ...O, llavor }).slice(0, ACTE), a = nit(1), b = nit(2);
    assert.notDeepEqual(a, b); assert.notDeepEqual([...a].sort(), [...b].sort());
    let amb = 0, sense = 0;
    for (let k = 3; k < 11; k++) { sense += nit(k).filter(id => a.includes(id)).length; amb += nit(k, id => Number(a.includes(id))).filter(id => a.includes(id)).length; }
    assert.ok(amb < sense * .6, `${amb} de ${sense}`);
});

test('cap sessió no es repeteix: els canvis que ja s\'han sentit no tornen, ni amb els mateixos daus', () => {
    const s = sala(16), fets = new Set(), tots = new Set(); let repetits = 0, total = 0;
    for (let nit = 0; nit < 6; nit++) {
        const l = creaGuio({ mapa: s.mapa, r: s.r, feta: (de, a) => Number(fets.has(de + a)), ara: () => 0 }).ordre(s.xs, null, O).slice(0, ACTE);
        assert.ok(!tots.has(l.join()), 'una sessió calcada'); tots.add(l.join());
        for (let i = 1; i < l.length; i++) { total++; repetits += fets.has(l[i - 1] + l[i]); }
        for (let i = 1; i < l.length; i++) fets.add(l[i - 1] + l[i]);
    }
    assert.ok(repetits < total * .25, `${repetits} de ${total}`);
});

test('assaja a estones i avisa; mentrestant, ensenyar la llista no fa córrer res', () => {
    const s = sala(), cua = []; let avisos = 0, hora = 0;
    const g = creaGuio({ mapa: s.mapa, r: s.r, programa: f => cua.push(f), ara: () => (hora += 5), onCanvi: () => avisos++ });
    assert.equal(g.ordre(s.xs, null, { ...O, mira: true }).length, s.xs.length);
    assert.equal(avisos, 0);
    g.assaja(s.xs, null, O);
    let voltes = 0;
    while (cua.length) { cua.shift()(); voltes++; }
    assert.ok(voltes > 5, `${voltes} estones`); assert.equal(avisos, 1);
    const l = g.ordre(s.xs, null, O);
    g.assaja(s.xs, null, O); assert.equal(cua.length, 0, 'ja està fet');
    assert.deepEqual(g.ordre(s.xs, null, { ...O, mira: true }), l);
});

test('sense mapes encara, ja hi ha un acte curt i bo; i quan arriben, s\'assaja', () => {
    const s = sala(); let hiSon = false;
    const g = creaGuio({ mapa: id => (hiSon ? s.mapa(id) : null), r: s.r, programa: f => f() }), l = g.ordre(s.xs, null, O);
    assert.equal(l.at(-1), 'lenta'); assert.ok(g.tempo(l[0]) > 130);
    hiSon = true;
    g.assaja(s.xs.filter(x => x.id !== l[0]), s.r(l[0]), O);
    assert.notDeepEqual(g.ordre(s.xs.filter(x => x.id !== l[0]), s.r(l[0]), O).slice(0, 9), l.slice(1, 10));
});

test('de la mateixa cançó a la mateixa cançó, sempre la mateixa mescla: la de més nota, vingui d\'on vingui la sessió', () => {
    const { prepara } = req('../dj-rutines.js'), viva = x => plat(x.mapa), s = sala(16), P = new Map([...s.tot].filter(([k]) => k !== 'lenta').map(([k, x]) => [k, plat(x.mapa)])), fetes = new Map(); let vistes = 0;
    for (let llavor = 1; llavor < 25; llavor++) {
        const l = s.xs.filter(x => x.id !== 'lenta').sort((a, b) => daus(llavor, a.id, '')() - daus(llavor, b.id, '')()).slice(0, 10).map(x => ({ id: x.id, tempo: 142 }));
        for (const c of assaja(l, { plats: id => P.get(id), r: s.r, dosi: 2 }).canvis.slice(1)) {      // la primera de totes sona al seu to, i les altres no
            const q = c.de + '→' + c.a; if (fetes.has(q)) { vistes++; assert.equal(c.rutina, fetes.get(q), q); } else fetes.set(q, c.rutina);
        }
    }
    assert.ok(vistes > 3, `cap parella repetida: ${vistes}`);
    // I és la de dalt de tot
    const A = viva(canco('a', 140, 1)), B = viva(canco('b', 141, 2)), fes = mes => prepara(A, B, { des: 60, viu: { des: 150, fins: 260 }, firma: true, dosi: 2, millor: true, atzar: dausDe('a', 'b'), repos: { A: MANDOS(), B: MANDOS() }, ...mes });
    const p = fes(); assert.equal(p.rutina, p.candidats[0].rutina);
    for (const mes of [{ passat: [p.rutina, 'capes', p.rutina], trucs: [['redoble', 'pica'], ['relleu']] }, { passat: ['blend', 'blend', 'respir', 'falsa'] }]) { const y = fes(mes); assert.deepEqual([y.rutina, y.seu, y.meu, y.linia], [p.rutina, p.seu, p.meu, p.linia]); }
});

test('la varietat la posa l\'ordre: un acte que repeteix el mateix recurs val menys', () => {
    const c = rutina => ({ rutina, nota: 1 }), v = rs => resum(rs.map(c));
    assert.ok(v(['redoble', 'capes', 'respir', 'capes']) > v(['redoble', 'redoble', 'capes', 'respir']) + .05, 'dos cops seguits');
    assert.ok(v(['redoble', 'capes', 'escalada', 'blend']) > v(['redoble', 'escalada', 'capes', 'blend']) + .02, 'dos de vistosos seguits');
    // 31-12-2026: a FESTIVAL sortia un redoble cada tres mescles. Un truc ho és perquè quasi tot és net
    const net = ['capes', 'respir', 'blend', 'bandes', 'flota', 'capes', 'alhora', 'respir'], posa = (...on) => net.map((r, i) => (on.includes(i) ? 'redoble' : r));
    assert.ok(v(posa(3)) >= v(net), 'un de tant en tant no costa res');
    assert.ok(v(posa(3)) > v(posa(1, 3, 5, 7)) + .4, 'un sí i un no, molt');
});

test('els daus surten iguals assajant que tocant', () => {
    const a = daus(7, 'x', 'y'), b = daus(7, 'x', 'y'), c = daus(8, 'x', 'y'), t = f => [f(), f(), f()];
    const x = t(a); assert.deepEqual(x, t(b)); assert.notDeepEqual(x, t(c)); assert.ok(x.every(v => v >= 0 && v < 1));
});

test('el que s\'ha tocat a mà mana sobre el que s\'ha escoltat', () => {
    const { mapa } = canco('a', 140), x = plat(mapa, { bpm: 150, primer: .2 }), y = plat(mapa, { escala: .5 });
    assert.deepEqual([x.bpm, x.mapa[0][0], y.bpm], [150, .2, 70]); assert.ok(mira(x).i1 > 0);
    assert.ok(Math.abs(velDe({ bpm: 70 }, 143) - 143 / 140) < 1e-9, 'una de comptada a la meitat no va al doble');
});

test('una sessió comença de camí a la gota, i no amb un minut de bombo sol', () => {
    const x = plat(canco('a', 140, 1).mapa), o = obertura(x);
    const muda = canco('m', 140, 1).mapa; for (let c = 160; c < 224; c++) muda.forca[c] = 3;
    const q = obertura(plat(muda)); assert.ok(q.mut < .1, `ni amb un silenci pel mig: ${JSON.stringify(q)}`);
    assert.ok(o.gota - o.cop >= 32 && o.gota - o.cop <= 64 && o.cop > 0, JSON.stringify(o)); assert.equal(o.cop % 16, 0);
});

test('AUTOMIX NOW cau a principi de frase, aviat i amb una mescla de debò', () => {
    const A = plat(canco('a', 140, 1).mapa), B = plat(canco('b', 141, 2).mapa); let bones = 0, frase = 0;
    for (let des = 200; des < 420; des += 13) {
        const p = preparaAra(A, B, { des, atzar: daus(des, 'a', 'b'), firma: true, dosi: 2, vel: 1, repos: { A: MANDOS(), B: MANDOS() } });
        assert.ok(p.seu - des <= 72 && p.seu >= des, `${des} → ${p.seu}`);
        if (!RESCATS.includes(p.rutina)) { bones++; frase += p.seu % 16 === 0; assert.equal(p.seu % 4, 0, `${p.rutina} a ${p.seu}`); }
    }
    assert.ok(bones >= 14 && frase >= bones * .7, `${bones} de 17, ${frase} a principi de frase`);
});

test('els mapes es desen, i els d\'una altra versió no compten', async () => {
    let ple = false;
    const dades = new Map([['0·vella', { v: 0 }]]), acaba = x => { const r = { result: x }; queueMicrotask(() => r.onsuccess()); return r; };
    const idb = { open: () => acaba({ transaction: () => ({ objectStore: () => ({ getAllKeys: () => acaba([...dades.keys()]), get: k => acaba(dades.get(k)), delete: k => { dades.delete(k); return acaba(); }, put: (v, k) => { if (ple) { const r = { error: new Error('ple') }; queueMicrotask(() => r.onerror()); return r; } dades.set(k, v); return acaba(k); } }) }) }) };
    const m = creaMapes(idb);
    await m.obre(); assert.equal(m.te('vella'), false);
    await m.desa('nova', { v: VERSIO }); assert.equal(dades.size, 2);
    const n = creaMapes(idb);
    await n.obre(); assert.deepEqual([n.te('nova'), n.llegeix('nova')], [true, null]);
    await n.porta(['nova', 'cap']); assert.deepEqual(n.llegeix('nova'), { v: VERSIO });
    // Els d'abans encara serveixen, i quan s'hi torna ocupen el seu lloc
    dades.set('1·passada', { v: 1 });
    const q = creaMapes(idb); await q.obre();
    assert.deepEqual([q.te('passada'), q.vell('passada'), q.vell('nova'), q.vell('cap')], [true, true, false, false]);
    await q.porta(['passada']); assert.deepEqual(q.llegeix('passada'), { v: 1 });
    await q.desa('passada', { v: VERSIO }); assert.deepEqual([q.vell('passada'), dades.has('1·passada'), dades.has(VERSIO + '·passada')], [false, false, true]);
    // Els de la versió 3 tampoc no es perden. I si el nou no hi cap, el d'abans es queda on era
    dades.set('3·plena', { v: 3 }); ple = true;
    const t = creaMapes(idb); await t.obre(); assert.deepEqual([t.te('plena'), t.vell('plena')], [true, true]);
    await t.desa('plena', { v: VERSIO }); ple = false; assert.deepEqual([t.llegeix('plena'), dades.has('3·plena')], [{ v: VERSIO }, true], 'no hi cabia');
    const w = creaMapes(idb); await w.obre(); await w.porta(['plena']); assert.deepEqual([w.te('plena'), w.llegeix('plena')], [true, { v: 3 }]);
    const sense = creaMapes(null);
    await sense.desa('x', { v: 1 }); assert.deepEqual([sense.te('x'), sense.llegeix('x')], [true, { v: 1 }]);
});

test('es carrega abans que els plats, i també sense connexió', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), on = f => html.indexOf(`src="${f}"`);
    assert.ok(on('dj-veu.js') < on('dj-sessio.js') && on('dj-rutines.js') < on('dj-assaig.js') && on('dj-assaig.js') < on('dj-motor.js') && on('dj-assaig.js') > 0);
    assert.ok(sw.includes("'./dj-assaig.js'"));
});

test('una mescla que ha quedat lletja resta en triar la sessió, i les notes de cada tros es desen', () => {
    const { nota } = req('../dj-assaig.js'), { prepara } = req('../dj-rutines.js'), com = { sona: 160, xoc: 0, segur: 1, gota: .8 }, p = { rutina: 'capes', va: .8, brillo: 0 };
    assert.ok(nota({ ...p, lleig: 1 }, com) < nota({ ...p, lleig: 0 }, com) - .3);
    assert.ok(nota({ ...p, lleig: 9 }, com) > nota({ ...p, lleig: 0 }, com) - 1, 'una de dolenta no ho esborra tot');
    const notes = { pas: .75, afina: .1, n: Uint8Array.from({ length: 24 }, (_, i) => i) }, d = resumeix({ bpm: 140, primer: 0, confianca: 1, mapa: [], forca: null }, { pas: .1, veu: [1], mel: [2], notes }, 100);
    assert.deepEqual(d.veu.notes, notes);
    const a = plat(canco('a', 140).mapa), b = plat(canco('b', 140, 1).mapa), m = { ...MANDOS(), to: 0, bomba: 0, gel: 0 };
    assert.equal(typeof prepara(a, b, { des: 100, viu: { des: 380, fins: 440 }, repos: { A: m, B: { ...m } }, firma: true, dosi: 2, atzar: () => .3 }).lleig, 'number');
});

test('s\'assaja el que sonarà: cap cançó es puja ni es baixa de to per fer-la lligar', () => {
    const R = req('../dj-rutines.js'), { busca } = req('../dj-assaig.js'), s = sala(12), P = new Map([...s.tot].filter(([k]) => k !== 'lenta').map(([k, x]) => [k, plat(x.mapa)])), de_debo = R.prepara, vist = [];
    R.prepara = (a, b, o) => { vist.push([o.repos.A.to || 0, o.repos.B.to || 0, o.puja, o.vel]); return de_debo(a, b, o); };
    try { for (const _ of busca(s.xs.filter(x => x.id !== 'lenta'), { plats: id => P.get(id), r: s.r, dosi: 2, llavor: 3, quantes: 4 })); } finally { R.prepara = de_debo; }
    assert.ok(vist.length > 8, vist.length + ' mescles');
    for (const [a, b, puja, vel] of vist) { assert.deepEqual([a, b], [0, 0]); assert.ok(Math.abs(puja) < 1e-9 || Math.abs(puja + 12 * Math.log2(vel)) < 1e-9, `puja ${puja}`); }
});

test('la pitjor mescla de l\'acte s\'arregla: una altra cançó, un altre ordre o sense ella', () => {
    const R = req('../dj-rutines.js'), { busca } = req('../dj-assaig.js'), s = sala(24), P = new Map([...s.tot].map(([k, x]) => [k, plat(x.mapa)])), de_debo = R.prepara;
    // Gairebé la meitat de les parelles no lliguen, i no hi ha manera de saber quines sense assajar-les
    const dolenta = (a, b) => daus(1, a, b)() < .45;
    R.prepara = (A, B, o) => { const p = de_debo(A, B, o), a = [...P].find(q => q[1] === A)[0], b = [...P].find(q => q[1] === B)[0]; return { ...p, lleig: dolenta(a, b) ? 1.5 : 0 }; };
    let mal = 0, n = 0;
    try {
        for (const llavor of [1, 2, 3, 4]) { let bo; for (const b of busca(s.xs, { plats: id => P.get(id), r: s.r, dosi: 2, llavor })) bo = b; mal += bo.canvis.filter(c => dolenta(c.de, c.a)).length; n += bo.canvis.length; assert.equal(new Set(bo.l.map(x => x.id)).size, bo.l.length, 'cap de repetida'); for (let i = 1; i < bo.l.length; i++) assert.ok(bo.l[i].tempo >= bo.l[i - 1].tempo - .02, 'el pols no torna enrere'); }
    } finally { R.prepara = de_debo; }
    assert.ok(mal <= n * .1, `${mal} de dolentes en ${n}`);
});

test('un acte de dues cançons no guanya per tenir poc a fallar', () => {
    const { valor } = req('../dj-assaig.js'), l = n => Array.from({ length: n }, () => ({ e: .5, p: 0, b: 134, tempo: 134 })), c = Array(9).fill({ rutina: 'capes' });
    assert.ok(valor({ nota: 1.5, canvis: c.slice(0, 1) }, l(2), 10) < valor({ nota: 1.3, canvis: c }, l(10), 10));
    assert.ok(valor({ nota: 1.5, canvis: c.slice(0, 1) }, l(2), 2) > valor({ nota: 1.3, canvis: c.slice(0, 1) }, l(2), 2), 'si només n\'hi ha dues, dues');
});

test('arreglant l\'acte, cap cançó no s\'accelera més d\'un 5 %, ni quan es baixa de pols amb cançons de pont', () => {
    const R = req('../dj-rutines.js'), { busca } = req('../dj-assaig.js'), s = sala(24), P = new Map(), xs = s.xs.filter(x => x.id !== 'lenta').map((x, i) => ({ ...x, b: 118 + (i * 7) % 34 })), de_debo = R.prepara;
    for (const x of xs) P.set(x.id, plat(canco(x.id, x.b, 0).mapa));
    R.prepara = (A, B, o) => ({ ...de_debo(A, B, o), lleig: daus(1, A.bpm, B.bpm)() < .5 ? 1.5 : 0 });
    try {
        for (const de of [null, ...[136, 142, 148].map(tempo => ({ id: xs[0].id, tempo }))]) for (const llavor of [1, 2, 3]) {
            let bo; for (const b of busca(de ? xs.slice(1) : xs, { plats: id => P.get(id), r: s.r, de, dosi: 2, llavor })) bo = b;
            for (const x of bo.l) assert.ok(x.tempo <= x.b * 1.0501 + .01, `${de ? 'seguint a ' + de.tempo : 'de zero'}, llavor ${llavor}: ${x.b} a ${x.tempo}`);
        }
    } finally { R.prepara = de_debo; }
});

/** Un Worker de mentida, amb el que s'hi executa de debò: tot hi passa copiat, com al navegador. */
function obrerDeProva(rebuts = []) {
    const w = { onmessage: null, onerror: null }, dins = { postMessage: m => queueMicrotask(() => w.onmessage && w.onmessage({ data: structuredClone(m) })) };
    let hora = 0;
    aten(dins, { programa: f => setImmediate(f), ara: () => (hora += 5) });
    w.postMessage = m => { rebuts.push(m); const c = structuredClone(m); setImmediate(() => dins.onmessage({ data: c })); };
    return w;
}
const finsQue = async f => { for (let i = 0; i < 20000 && !f(); i++) await new Promise(r => setImmediate(r)); assert.ok(f(), 'no ha acabat mai'); };

test('amb un obrer, l\'assaig no fa res al fil que dibuixa, i en surt exactament la mateixa sessió', async () => {
    const s = sala(8), fets = new Set(['p01→p02', 'p03→p04']), feta = (de, a) => Number(fets.has(de + '→' + a)), sentida = id => Number(id === 'p05'), cua = []; let avisos = 0;
    const comu = { mapa: s.mapa, r: s.r, feta, sentida, ara: () => 0 };
    const sol = creaGuio({ ...comu, programa: f => cua.push(f) });
    sol.assaja(s.xs, null, O); while (cua.length) cua.shift()();
    const rebuts = [], amb = creaGuio({ ...comu, fetes: () => fets, programa: () => assert.fail('assaja al fil que dibuixa'), obrer: () => obrerDeProva(rebuts), onCanvi: () => avisos++ });
    amb.assaja(s.xs, null, O);
    await finsQue(() => avisos);
    const a = sol.ordre(s.xs, null, O), b = amb.ordre(s.xs, null, O);
    assert.deepEqual(b, a); assert.deepEqual(b.map(amb.tempo), a.map(sol.tempo));
    assert.equal(amb.daus(b[0], b[1])(), sol.daus(a[0], a[1])(), 'i els mateixos daus');
    // Els mapes pesen: cadascun hi va un sol cop
    const abans = rebuts.flatMap(m => m.mapes || []).length;
    amb.assaja(s.xs.filter(x => x.id !== b[0]), s.r(b[0]), { ...O, dosi: 1 });
    await finsQue(() => avisos > 1);
    assert.equal(abans, 8); assert.equal(rebuts.flatMap(m => m.mapes || []).length, 8);
});

test('si l\'obrer no arrenca, s\'assaja aquí mateix; i el que ja no cal, no s\'adopta', async () => {
    const s = sala(), cua = []; let avisos = 0, w;
    const g = creaGuio({ mapa: s.mapa, r: s.r, programa: f => cua.push(f), onCanvi: () => avisos++, obrer: () => (w = { postMessage() {}, terminate() {} }) });
    g.assaja(s.xs, null, O); assert.equal(cua.length, 0);
    w.onerror(); assert.equal(cua.length, 1);
    while (cua.length) cua.shift()();
    assert.equal(avisos, 1);
    const h = creaGuio({ mapa: s.mapa, r: s.r, onCanvi: () => avisos++, obrer: () => (w = { postMessage() {}, terminate() {} }) });
    h.assaja(s.xs, null, O); h.oblida();
    w.onmessage({ data: { n: 1, fi: true, bo: { v: 1, llavor: 1, l: [{ id: 'p01', tempo: 140 }] } } });
    assert.equal(avisos, 1);
});

test('escriure una mescla mira cada cançó un cop, i no centenars: si no, els discos s\'aturen just quan comença', () => {
    let mirades = 0;
    const viva = x => { const { memo, forca, ...y } = plat(x.mapa); return Object.defineProperty({ ...y, ondes: new Uint8Array(3 * 100 * Math.ceil(y.durada)).fill(90), cimAguts: 1 }, 'forca', { enumerable: true, get() { mirades++; return forca; } }); };
    const A = viva(canco('a', 140, 1)), B = viva(canco('b', 141, 2)), o = () => ({ des: 230, atzar: daus(3, 'a', 'b'), firma: true, dosi: 2, vel: 1, repos: { A: MANDOS(), B: MANDOS() } });
    const p = preparaAra(A, B, o());
    assert.ok(mirades < 60, `${mirades} mirades`);
    // I en surt la mateixa mescla que mirant-ho cada vegada
    const amb = x => ({ ...x, memo: {} });
    assert.deepEqual(p, preparaAra(amb(A), amb(B), o()));
});

test('l\'assaig sap de quin gènere és cada cançó, el mateix que hi troba el plat: si no, assaja una mescla i en toca una altra', () => {
    const { genereDe } = req('../dj-generes.js'), { mapa: m } = canco('x', 140), a = { ...m, ondes: null };
    const de = (e, veu = m.veu) => plat(resumeix(a, veu, m.durada, e)).genere;
    assert.equal(de(''), genereDe({ so: m, veu: 0 }).genere); assert.notEqual(de(''), '');
    assert.equal(de('Hard Rock'), 'rock'); assert.equal(de('House'), 'trance', 'a 140, l\'oïda mana sobre l\'etiqueta');
    assert.equal(plat(resumeix(a, m.veu, m.durada, 'Hard Rock'), { genere: 'house' }).genere, 'house', 'la mà, sempre');
    assert.equal(plat(resumeix(a, m.veu, m.durada, 'Hard Rock'), { escala: .5 }).genere, 'rock');
});

test('a precís, uns tons que no lliguen i una veu tallada pesen més que a festival', () => {
    const { nota } = req('../dj-assaig.js'), com = { sona: 190, segur: 1, gota: 1 }, p = { rutina: 'blend', va: .9, brillo: 0 };
    const perd = (dosi, mal, xoc) => nota(p, { ...com, xoc: 0, dosi }) - nota({ ...p, ...mal }, { ...com, xoc, dosi });
    assert.equal(nota(p, { ...com, xoc: 0, dosi: 0 }), nota(p, { ...com, xoc: 0, dosi: 2 }));
    assert.ok(perd(0, {}, .6) > 1.5 * perd(2, {}, .6)); assert.ok(perd(0, { lleig: .6 }, 0) > 1.5 * perd(2, { lleig: .6 }, 0));
    assert.equal(perd(1, {}, .6), perd(2, {}, .6));
});

test('dues cançons que es poden dir la mateixa paraula sonen de costat, si la paraula està comprovada', () => {
    const { parelles, ajunta, acosta } = req('../dj-assaig.js'), P = req('../dj-paraules.js');
    const s = sala(10), [a, b] = [s.xs[2].id, s.xs[7].id];
    const seg = (id, c) => { const { segonsDe } = req('../dj-ritme.js'); return segonsDe(s.mapa(id).mapa, c); };
    const diu = (id, xs) => xs.map(([t, c]) => [t, seg(id, c), seg(id, c + .8), .95]);
    const lletra = { [a]: diu(a, [['give', 330], ['me', 331], ['moonlight', 332]]), [b]: diu(b, [['moonlight', 60], ['tonight', 64]]) };
    const cl = (id, c) => P.clau('moonlight', seg(id, c)), segures = { [a]: { [cl(a, 332)]: .9 }, [b]: { [cl(b, 60)]: .9 } };
    const fets = new Map(), amb = ok => id => { const k = id + ok; if (!fets.has(k)) fets.set(k, plat({ ...s.mapa(id), ...(lletra[id] && { paraules: lletra[id], segures: ok ? segures[id] : {} }) })); return fets.get(k); };
    const ps = parelles(s.xs, amb(true));
    if (!ps.length) assert.fail('no troba la parella');
    assert.deepEqual([ps[0].de, ps[0].a], [a, b]);
    assert.deepEqual(parelles(s.xs, amb(false)), [], 'sense comprovar, no');
    const ids = s.xs.map(x => x.id), o = acosta(ids, amb(true));
    assert.equal(o.indexOf(b), o.indexOf(a) + 1); assert.deepEqual([...o].sort(), [...ids].sort());
    assert.equal(acosta(ids.filter(x => x !== a), amb(true), a)[0], b);
    const van = s.xs.filter(x => x.id !== 'lenta'), l = van.slice(0, 6).map(x => ({ ...x, tempo: x.b })), j = ajunta(l, s.xs, ps[0], { de: null, dau: () => .5, dosi: 2 });
    assert.ok(j); { const k = j.map(x => x.id); assert.equal(k.indexOf(b), k.indexOf(a) + 1); assert.equal(new Set(k).size, k.length); assert.equal(k.length, 6); assert.ok(j.every(x => x.tempo <= x.b * 1.07 + .01)); }
    const lluny = van.map(x => (x.id === b ? { ...x, b: 175 } : x)), sense = l.filter(x => x.id !== b);
    assert.equal(ajunta(sense, lluny, ps[0], { de: null, dau: () => .5, dosi: 2 }), null, 'si el pols no hi arriba, no es força');
});

test('arreglant un acte de FESTIVAL no s\'hi cola cap de lenta al davant', () => {
    const { busca } = req('../dj-assaig.js'), P = req('../dj-pastis.js');
    const xs = Array.from({ length: 60 }, (_, i) => ({ ...canco('w' + i, i < 40 ? 122 + i % 8 : 132 + i % 9, i).seva })), M = new Map(xs.map((x, i) => [x.id, plat(canco(x.id, x.b, i).mapa)]));
    const terra = [...xs].map(x => x.b).sort((a, b) => a - b)[Math.min(xs.length - 16, Math.floor(P.MODES[2].terra * xs.length))];
    for (const llavor of [1, 2, 3]) { let bo; for (const b of busca(xs, { plats: id => M.get(id), r: id => xs.find(x => x.id === id), dosi: 2, llavor, quantes: 24 })) bo = b; assert.ok(bo.l.every(x => x.b >= terra), bo.l.map(x => x.b).join(' ')); }
});
