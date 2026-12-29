import test from 'node:test';
import assert from 'node:assert/strict';
import '../dj-lletres.js';
const { quina, llegeixLrc, tria, quadra, hiEs, creaLletres } = globalThis.DJLletres;

// Una lletra inventada: vint línies, una cada quatre segons
const MOTS = 'gat lluna taronja cadira blau muntanya sabata finestra rellotge camell tambor nevera cullera avió pirata barret coixí llimona tigre fanal'.split(' ');
const linies = MOTS.map((m, i) => ({ t: 10 + i * 4, text: `${m} salta ${MOTS[(i + 7) % 20]} corre` }));
const marca = t => `[${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(2).padStart(5, '0')}]`;
const lrc = (xs = linies, mou = 0) => '[ar:Ningú]\n' + xs.map(l => marca(l.t + mou) + ' ' + l.text).join('\n');
const sentides = (mou, xs = linies) => xs.flatMap(l => l.text.split(' ').map((w, i) => [w, l.t + mou + i * .5, l.t + mou + i * .5 + .4, .9]));

test('del nom en surt què es demana, sense mescles ni convidats', () => {
    assert.deepEqual(quina('Banda Inventada feat. Algú - Cançó de Prova (Radio Edit)'), { artista: 'Banda Inventada', titol: 'Cançó de Prova' });
    assert.equal(quina('Sense artista'), null);
});

test('un LRC: temps, línies repetides i pauses', () => {
    assert.deepEqual(llegeixLrc('[ar:X]\n[00:05.50][01:05.50]hola <00:06.00>món\n[00:08.00]\n'), [{ t: 5.5, text: 'hola món' }, { t: 8, text: '' }, { t: 65.5, text: 'hola món' }]);
});

test('només les d\'aquesta cançó, i la que dura semblant davant', () => {
    const r = (artistName, trackName, duration, k) => ({ artistName, trackName, duration, syncedLyrics: lrc() + k, instrumental: false });
    const xs = tria([r('Banda', 'Prova (Live)', 300, '\n[03:00.00]a'), r('Una altra', 'Prova', 200, ''), { ...r('Banda', 'Prova', 200, ''), syncedLyrics: null }, { ...r('Banda', 'Prova', 201, ''), syncedLyrics: 'x' + lrc() }], { artista: 'Banda', titol: 'Prova', durada: 200 });
    assert.deepEqual(xs.map(x => x.duration), [201, 300]);
});

test('sense escoltar-la: si dura el mateix, tal com és; si no, cap', () => {
    const r = quadra([{ durada: 100, lrc: lrc() }], 101);
    assert.equal(r.com, 'mida'); assert.equal(r.frases.length, 20); assert.equal(r.frases[0].a, 10);
    assert.equal(quadra([{ durada: 130, lrc: lrc() }], 101), null);
});

test('escoltant-la, una versió que comença més tard es posa a lloc, i una altra lletra es rebutja', () => {
    const r = quadra([{ durada: 130, lrc: lrc() }], 101, sentides(6.3));
    assert.equal(r.com, 'sentida');
    for (const [i, f] of r.frases.entries()) assert.ok(Math.abs(f.a - (linies[i].t + 6.3)) < .4, `${i}: ${f.a}`);
    assert.equal(quadra([{ durada: 100, lrc: lrc() }], 101, Array.from({ length: 80 }, (_, i) => ['zzz' + i, i, i + .5, .9])), null);
});

test('les frases no es trepitgen, i les llargues es parteixen', () => {
    const xs = [{ t: 1, text: 'una línia molt llarga, que no hi cap de cap manera en una pantalla de mòbil' }, { t: 9, text: 'dos' }, { t: 12, text: 'tres' }, { t: 15, text: 'quatre' }], { frases } = quadra([{ durada: 30, lrc: lrc(xs) }], 30);
    assert.ok(frases.length > 4 && frases.every(f => f.text.length <= 44));
    frases.reduce((a, b) => { assert.ok(b.a >= a.z - .01); return b; });
});

test('una paraula sentida que no és escrita allà es descarta', () => {
    const { frases } = quadra([{ durada: 100, lrc: lrc() }], 100, sentides(0));
    assert.equal(hiEs(frases, ['gat', 'salta'], 10), true);
    assert.equal(hiEs(frases, ['gat', 'corre'], 10), false);
    assert.equal(hiEs(frases, ['gat'], 60), false);
});

const calaixDe = m => ({ llegeix: async k => m.get(k) || null, desa: async (k, x) => { m.set(k, x); } });
const bona = () => ({ ok: true, status: 200, json: async () => [{ artistName: 'Banda', trackName: 'Prova', duration: 100, syncedLyrics: lrc() }] });

test('es demana un sol cop, es desa, i només hi van l\'artista i el títol', async () => {
    const urls = [], m = new Map(), fes = () => creaLletres({ demana: async u => { urls.push(u); return bona(); }, calaix: calaixDe(m), espera: async () => {} });
    const L = fes();
    assert.equal(L.versos('Banda - Prova', 100), null);
    assert.equal((await L.porta('Banda - Prova', 100)).frases.length, 20);
    assert.equal(L.versos('Banda - Prova', 100), L.versos('Banda - Prova', 100), 'la mateixa, sense refer-la a cada fotograma');
    await fes().porta('Banda - Prova', 100);
    assert.deepEqual(urls, ['https://lrclib.net/api/search?track_name=Prova&artist_name=Banda']);
});

test('si demanen esperar, s\'espera; i sense internet no es desa que no n\'hi ha', async () => {
    const esperes = [], m = new Map(); let n = 0, hora = 1000, cau = true;
    const L = creaLletres({ demana: async () => (n++ ? bona() : { ok: false, status: 429, headers: { get: () => '2' } }), calaix: calaixDe(m), espera: async ms => { esperes.push(ms); } });
    assert.ok(await L.porta('Banda - Prova', 100)); assert.equal(esperes[0], 2000);
    const q = new Map(), K = creaLletres({ demana: async () => { if (cau) throw new Error('fetch'); return bona(); }, calaix: calaixDe(q), ara: () => hora, espera: async () => {} });
    assert.equal(await K.porta('Banda - Prova', 100), null); assert.equal(q.size, 0);
    cau = false; hora += 61000;
    assert.ok(await K.porta('Banda - Prova', 100));
});
