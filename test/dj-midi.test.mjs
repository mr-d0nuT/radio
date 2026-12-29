// La Party Mix III: aprendre-la, i que cada peça de debò faci el que fa la dibuixada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url), Midi = req('../dj-midi.js'), Skins = req('../dj-skins.js');
const { separa, llegeix, creaAprenent, creaTaula, creaCable, llegeixMapa, desaMapa, lloc, peca, PASSOS, mena, diu, TEXTOS } = Midi;

/**
 * Una taula de mentida, amb els números que ella vol. `canals`: el de cada plat, pads i mig.
 * Torna els missatges que faria una mà en cada peça.
 */
function taula({ c = [0, 1], cp = [4, 5], mig = 15, invertit = false, centre = false, fi = false, padsPerMode = false, salt = 0 } = {}) {
    const N = { play: 0, cue: 1, sync: 2, mode: 7, veu: 30, instrumental: 31, pfl: 27 }, C = { pitch: 9, vol: 28, alt: 24, mig: 26, baix: 25, filtre: 22 };
    const nota = (ch, n) => [[0x90 | ch, n, 127], [0x80 | ch, n, 0]];
    const puja = (ch, n) => { const xs = []; for (let v = 10; v <= 127; v += 9) { xs.push([0xB0 | ch, n, invertit ? 127 - v : v]); if (fi) xs.push([0xB0 | ch, n + 32, v]); } xs.push([0xB0 | ch, n, invertit ? 0 : 127]); if (fi) xs.push([0xB0 | ch, n + 32, invertit ? 0 : 127]); return xs; };
    const u = centre ? 65 : 1, on = [null, null];
    const m = [0, 0];
    return {
        toc: (nom, k = 0) => {
            const [q, x] = nom.includes('.') ? nom.split('.') : [null, nom], d = q === 'b' ? 1 : 0, s = d ? salt : 0;
            const pad = /^pad(\d)$/.exec(x);
            if (pad) return nota(cp[d], 20 + s + Number(pad[1]) - 1 + (padsPerMode ? m[d] * 16 : 0));
            if (x === 'modes') { m[d]++; return [...nota(c[d], N.mode + s), ...nota(cp[d], 20 + s + (padsPerMode ? (m[d] % 5) * 16 : 0))]; }
            if (x === 'mode') return nota(c[d], N.mode + s);
            if (x === 'roda') return [[0x90 | c[d], 6 + 0, 127], ...Array.from({ length: 300 }, () => [0xB0 | c[d], 6, u + 1]), [0x80 | c[d], 6, 0]];
            if (N[x] !== undefined) return nota(c[d], N[x] + s);
            if (C[x] !== undefined) return puja(c[d], C[x] - (fi ? 0 : 0));
            if (x === 'carrega') return nota(mig, 1 + d);
            if (x === 'llista') return Array.from({ length: 6 }, () => [0xB0 | mig, 0, u]);
            if (x === 'tria') return nota(mig, 0);
            if (x === 'mixa') return nota(mig, 5);
            return puja(mig, { volum: 10, cascosVol: 12, creuat: 8 }[x]);
        },
    };
}
/** Fa tot el que la pantalla demana, i torna el mapa i les peces que ha demanat. */
function apren(t, previ = null) {
    let ara = 0, pas = null, fi = null;
    const demana = [], a = creaAprenent({ ara: () => ara, onPas: x => { pas = x; }, onFi: m => { fi = m; }, previ });
    a.comenca();
    for (let n = 0; pas && n < 200; n++) { demana.push(pas.nom); for (const m of t.toc(pas.nom)) { a.entra(m); ara += 5; } ara += 2000; a.tic(); }
    assert.ok(fi, 'no acaba: es queda a ' + (pas && pas.nom));
    return { mapa: fi, demana };
}
/** La taula apresa, amb un motor que ho apunta tot. */
function banc(mapa, { valors = {}, toca = [true, true] } = {}) {
    const fets = [], plat = () => ({ ondes: [1], bpm: 120, cue: 0, punts: Array(8).fill(null), mates: [0, 0, 0], fxPosats: [], fxTria: 0, reves: false });
    const motor = { plats: [plat(), plat()], taula: { auto: false, cascosMescla: 0 }, estat: d => ({ toca: toca[d], bucle: null }), pos: () => 1, cop: () => 2, bpmAra: () => 120, quadrat: () => true, vaCap: () => -1 };
    const fes = (q, v) => { fets.push([q, v]); if (v !== undefined && q in valors) valors[q] = v; return true; };
    const mans = Skins.creaMans({ fes, motor: () => motor, llista: (q, v) => fets.push(['llista.' + q, v]), energia: () => fets.push(['energia']) });
    const tau = creaTaula({ mapa, mans, fes, valor: q => valors[q] ?? null, sona: d => toca[d] });
    return { fets, mans, tau, motor, valors, toca: ms => ms.forEach(m => tau.entra(m)) };
}

test('els octets del cable surten en missatges sencers, amb estat repetit, sysex i rellotge pel mig', () => {
    assert.deepEqual(separa([0x90, 1, 127, 1, 0, 0xF8, 0xB0, 6, 0xFE, 3, 0xF0, 1, 2, 0xF7, 0xE0, 0, 64]), [[0x90, 1, 127], [0x90, 1, 0], [0xB0, 6, 3], [0xE0, 0, 64]]);
    assert.deepEqual(llegeix([0x90, 5, 0]), { on: 'n0:5', v: 0 });
    assert.deepEqual(llegeix([0x85, 5, 64]), { on: 'n5:5', v: 0 });
});

test('cada peça que s\'aprèn és dibuixada a la taula, i cada peça dibuixada de debò s\'aprèn', () => {
    const t = Skins.taulaDe('party3'), h = Skins.htmlTaula(t), trossos = [...h.matchAll(/<(?:button|div)[^>]*data-(?:hw|ctl|dj-disc|hw-gira)="[^>]*>/g)].map(m => m[0]);
    const dades = tros => Object.fromEntries([...tros.matchAll(/data-([a-z-]+)="([^"]*)"/g)].map(([, k, v]) => [k.replace(/-(.)/g, (_, c) => c.toUpperCase()), v]));
    const hi = new Set(trossos.map(x => peca(dades(x))).filter(Boolean));
    for (const n of PASSOS) if (!/modes$|tria$/.test(n)) assert.ok(hi.has(n), n + ' no és a la taula');
    // El que hi ha de més és de l'app: AUTO, l'energia, la lletra i MIX
    for (const x of trossos) if (!peca(dades(x))) assert.match(x, /data-hw="(auto|energia|lletra|ara)"/);
    // I la peça que s'encén és la que toca
    for (const n of PASSOS) { const q = [...lloc(n).matchAll(/\[data-([a-z-]+)="([^"]*)"\]/g)]; assert.ok(trossos.some(x => q.every(([, k, v]) => x.includes(`data-${k}="${v}"`))), 'no s\'encén ' + n); }
});

test('s\'aprèn sencera, i el segon plat, si és igual, només demana PLAY i VOLUME', () => {
    const { mapa, demana } = apren(taula());
    assert.equal(demana.filter(x => x.startsWith('b.')).join(), 'b.play,b.vol,b.carrega');
    const tot = new Set(Object.values(mapa.de));
    for (const n of PASSOS) if (!/modes$/.test(n)) assert.ok(tot.has(n), 'falta ' + n);
    assert.equal(mapa.passos['a.roda'], 600); assert.equal(mapa.passos['b.roda'], 600);
});

test('si el segon plat no és igual que el primer, es demana peça per peça', () => {
    const { mapa, demana } = apren(taula({ salt: 40 }));
    assert.ok(demana.filter(x => x.startsWith('b.')).length > 20);
    assert.equal(mapa.de['n1:41'], 'b.cue');
});

for (const [que, o] of [['normal', {}], ['fader al revés', { invertit: true }], ['giratoris de 64', { centre: true }], ['14 bits', { fi: true }], ['pads diferents a cada mode', { padsPerMode: true }]]) test(`${que}: cada peça de debò fa el mateix que la dibuixada`, () => {
    const { mapa } = apren(taula(o)), t = taula(o);
    for (const n of PASSOS) {
        if (/modes$/.test(n)) continue;
        const { fets, mans, toca } = banc(mapa), abans = JSON.stringify(mans.mode);
        toca(t.toc(n));
        if (/mode$/.test(n)) assert.notEqual(JSON.stringify(mans.mode), abans, n); else assert.ok(fets.length, `${n} no fa res`);
        if (mena(n) === 'mando') { const [q, v] = fets.at(-1); assert.equal(q, n); assert.ok(v > .97, `${n} al màxim val ${v}`); }
    }
    const { fets, toca } = banc(mapa);
    toca(t.toc('llista')); assert.deepEqual(fets[0], ['llista.mou', 1]);
});

test('el plat: tocat a sobre fa scratch, i una volta de debò és una volta de disc', () => {
    const t = taula(), { mapa } = apren(t), { fets, toca } = banc(mapa);
    toca(t.toc('b.roda'));
    assert.deepEqual(fets[0], ['b.ma', true]); assert.deepEqual(fets.at(-1), ['b.ma', false]);
    assert.ok(Math.abs(fets.filter(f => f[0] === 'b.gir').reduce((s, f) => s + f[1], 0) - 1.8) < .001);
    const v = banc(mapa); v.toca(t.toc('a.roda').slice(1, -1));
    assert.ok(v.fets.every(f => f[0] === 'a.empeny'));
});

test('un fader que la pantalla ha mogut no fa cap salt: l\'agafa quan hi passa', () => {
    const { mapa } = apren(taula()), { fets, toca, valors } = banc(mapa, { valors: { 'a.vol': 1 } });
    toca([[0xB0, 28, 20], [0xB0, 28, 40]]); assert.equal(fets.length, 0);
    toca([[0xB0, 28, 126], [0xB0, 28, 100]]); assert.equal(fets.length, 2);
    valors['a.vol'] = .2;                                 // AUTO l'ha baixat
    toca([[0xB0, 28, 96]]); assert.equal(fets.length, 2);
    toca([[0xB0, 28, 10]]); assert.equal(fets.length, 3); // ha passat per sobre
});

test('TEMPO avall és més ràpid, com a la taula, i al mig és exactament zero', () => {
    const { mapa } = apren(taula()), { fets, toca } = banc(mapa);
    toca([[0xB0, 9, 127], [0xB0, 9, 64], [0xB0, 9, 0]]);
    assert.deepEqual(fets.map(f => f[1]), [1, 0, -1]);
});

test('MODE: un toc canvia els pads; aguantat és SHIFT i no canvia res', () => {
    const { mapa } = apren(taula()), { fets, mans, toca } = banc(mapa), mode = on => [on ? 0x90 : 0x80, 7, on ? 127 : 0], prem = (s, n) => toca([[0x90 | s, n, 127], [0x80 | s, n, 0]]);
    const vistos = []; for (let i = 0; i < 5; i++) { prem(0, 7); vistos.push(mans.mode[0]); }
    assert.deepEqual(vistos, ['bucle', 'fx', 'mostra', 'mata', 'cue']);
    toca([mode(true)]); prem(4, 22); prem(0, 30); prem(0, 31); prem(15, 5); prem(15, 0); prem(15, 1); prem(1, 27); toca([mode(false)]);
    assert.deepEqual(fets.map(f => f[0]), ['a.treuPunt', 'a.slip', 'a.reves', 'auto', 'energia', 'llista.obre', 'quantitza']);
    assert.equal(mans.mode[0], 'cue');
    prem(15, 5); assert.equal(fets.at(-1)[0], 'automix');
});

test('els llums de la taula són els de la pantalla, i només s\'envia el que canvia', () => {
    const { mapa } = apren(taula()), { tau, motor } = banc(mapa);
    const primer = tau.llums(), de = n => primer.find(m => m[0] === 0x90 && m[1] === n);
    assert.equal(de(0)[2], 127); assert.equal(de(2)[2], 127); assert.equal(de(27)[2], 1);
    assert.deepEqual(tau.llums(), []);
    motor.plats[0].cascos = true;
    assert.deepEqual(tau.llums(), [[0x90, 27, 127]]);
    assert.equal(primer.find(m => m[0] === 0x9F && m[1] === 5)[2], 1, 'FADE FX només s\'encén mesclant');
    motor.mesclant = () => true; assert.deepEqual(tau.llums(), [[0x9F, 5, 127]]);
});

test('desendollada amb un botó premut, res no es queda premut', () => {
    const { mapa } = apren(taula()), { tau, fets, toca } = banc(mapa, { toca: [false, false] });
    toca([[0x90, 1, 127], [0x91, 6, 127]]); tau.deixa();
    assert.deepEqual(fets.slice(2), [['a.cueMesa', false], ['b.ma', false]]);
});

test('una peça que no coneix ho diu, i una de tocada dos cops no n\'aprèn dues', () => {
    const { mapa } = apren(taula()), { tau } = banc(mapa);
    assert.equal(tau.entra([0x9A, 99, 127]), false);
    let pas; const a = creaAprenent({ onPas: x => { pas = x; } });
    a.comenca(); a.entra([0x90, 0, 127]); a.entra([0x90, 0, 0]); a.entra([0x90, 0, 127]);
    assert.equal(pas.nom, 'a.cue'); assert.equal(pas.avis, 'a.play');
});

test('enrere, saltar i triar una peça a la pantalla; i refer-ne una sola sense perdre la resta', () => {
    const { mapa } = apren(taula()); let pas, fi;
    const a = creaAprenent({ previ: mapa, onPas: x => { pas = x; }, onFi: m => { fi = m; } });
    a.comenca(); a.salta(); assert.equal(pas.nom, 'a.cue'); a.enrere(); assert.equal(pas.nom, 'a.play');
    a.ves('mixa'); a.entra([0x9F, 77, 127]); a.acaba();
    assert.equal(fi.de['n15:77'], 'mixa'); assert.equal(fi.de['n15:5'], undefined); assert.equal(fi.de['n0:0'], 'a.play');
});

test('el mapa es desa amb el nom de la taula, i un d\'espatllat no compta', () => {
    const m = {}, mem = { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }, { mapa } = apren(taula());
    assert.ok(desaMapa(mem, 'Party Mix III', mapa));
    assert.deepEqual(llegeixMapa(mem, 'Party Mix  III'), mapa);
    m.radioDJmidi = '{"party mix iii":{"de":{"n0:1":"res"}}}'; assert.equal(llegeixMapa(mem, 'Party Mix III'), null);
    m.radioDJmidi = 'x'; assert.equal(llegeixMapa(mem, 'Party Mix III'), null);
});

test('totes les llengües diuen què s\'ha de fer en cada peça', () => {
    const claus = Object.keys(TEXTOS.ca).sort().join();
    assert.equal(Object.keys(TEXTOS).length, 9);
    for (const l of Object.keys(TEXTOS)) { assert.equal(Object.keys(TEXTOS[l]).sort().join(), claus, l); for (const nom of PASSOS) { const x = diu({ nom, mena: mena(nom), n: 1, tots: 54 }, l); assert.ok(x.nom && x.que && !/undefined/.test(x.nom + x.que), l + ' ' + nom); } }
});

test('el cable: pel navegador, per l\'app del Mac i per la d\'Android arriba el mateix', async () => {
    for (const via of ['web', 'mac', 'android']) {
        const vist = [], enviat = [], w = {};
        let rep;
        if (via === 'web') {
            const p = { type: 'input', name: 'Party Mix III', state: 'connected' }, s = { name: 'Party Mix III', state: 'connected', send: m => enviat.push(m) };
            w.navigator = { permissions: { query: async () => ({ state: 'granted' }) }, requestMIDIAccess: async () => ({ inputs: new Map([[1, p]]), outputs: new Map([[1, s]]) }) };
            rep = () => p.onmidimessage({ data: new Uint8Array([0x90, 1, 127]) });
        } else if (via === 'mac') { w.webkit = { messageHandlers: { midi: { postMessage: async x => { if (x.fes === 'envia') enviat.push([0x90, 1, 127]); } } } }; rep = () => { w.radioMidi({ nom: 'Party Mix III', hi: true }); w.radioMidi({ nom: 'Party Mix III', dades: '90017f' }); }; }
        else { let f; w.Capacitor = { isPluginAvailable: n => n === 'Midi', Plugins: { Midi: { addListener: (_, g) => { f = g; }, obre: async () => {}, envia: async () => enviat.push([0x90, 1, 127]) } } }; rep = () => { f({ nom: 'Party Mix III', hi: true }); f({ nom: 'Party Mix III', dades: '90017f' }); }; }
        const c = creaCable({ finestra: w, onAparell: e => vist.push(e.nom + e.hi), onEntra: b => vist.push([...b].join()) });
        assert.ok(c.hiHa); await c.obre(true); rep(); c.envia([0x90, 1, 127], 'Party Mix III');
        assert.deepEqual(vist, ['Party Mix IIItrue', '144,1,127'], via); assert.equal(enviat.length, 1, via);
    }
});
