// Una pàgina de Beatport copiada i enganxada a la lupa: els temes i les portades. Noms inventats.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const { beatport } = req('../llista-fitxer.js'), Tracks = req('../tracks.js');
const IMG = 'https://geo-media.beatport.com/image_size/';
const img = (id, alt, mida = '95x95') => `<img alt="${alt}" src="${IMG}${mida}/${id}.jpg" style="color: rgb(1, 2, 3);">`;
const fila = (n, id, titol, mix, artistes, durada, base = 'https://www.beatport.com/es') =>
    `<div><span>${n}</span>${img('a' + id, titol)}<span>Exclusivo</span><a title="${titol}" href="${base}/track/x-y/${id}">${titol} <span class="k"> ${mix}</span></a>`
    + artistes.map((a, i) => `<a href="${base}/artist/z/${i + 1}">${a}</a>`).join('<span>, </span>')
    + `<a href="${base}/label/s/1">Segell</a><a href="${base}/genre/house/5">House</a><div>Jul 31, 2026</div><div>128</div><div>A Min</div><div>${durada}</div><button>€1.39</button></div>`;
const pagina = files => '<meta charset="utf-8"><!--StartFragment--><a href="https://www.beatport.com/es/genre/house/5">House</a><a href="https://www.beatport.com/es/chart/el-millor-del-bosc-top3/77">.</a>'
    + img('portada', 'El Millor del Bosc: Top3', '500x500') + '<span>El Millor del Bosc: Top3</span><a href="https://www.beatport.com/es/artist/qui/45">' + img('cara', 'Qui') + '<span>Qui</span></a>' + files + '<a href="https://www.beatport.com/help">Ajuda</a><!--EndFragment-->';
const TRES = fila(1, 11, 'Pluja &amp; Vent', 'Extended Mix', ['Farigola'], '5:17') + fila(2, 12, 'Romaní', 'Original Mix', ['Pi', 'Alzina'], '1:02:09') + fila(3, 13, 'Molsa', "Roure's Dub", ['Pi'], '7:02');

test('la pàgina enganxada: nom, portada, enllaç i cada tema amb la seva', () => {
    const r = beatport(pagina(TRES));
    assert.equal(r.name, 'El Millor del Bosc: Top3');
    assert.equal(r.cover, IMG + '500x500/portada.jpg');
    assert.equal(r.url, 'https://www.beatport.com/chart/el-millor-del-bosc-top3/77');
    assert.deepEqual(r.tracks.map(x => [x.artist, x.title, x.duration, x.cover]), [
        ['Farigola', 'Pluja & Vent (Extended Mix)', 317, IMG + '500x500/a11.jpg'],
        ['Pi, Alzina', 'Romaní', 3729, IMG + '500x500/a12.jpg'],
        ['Pi', "Molsa (Roure's Dub)", 422, IMG + '500x500/a13.jpg']]);
    assert.equal(r.tracks[1].query, 'Pi Romaní');
});

test('enllaços relatius, portada dins de l\'enllaç i el mateix tema enllaçat dos cops', () => {
    const r = beatport(pagina(fila(1, 11, 'Pluja', 'Extended Mix', ['Farigola'], '5:17', '/es')
        + `<a href="/es/track/m/12">${img('a12', 'Molsa')}</a><a href="/es/track/m/12">Molsa <span>Dub</span></a><a href="/es/artist/p/1">Pi</a><p>4:00</p>`));
    assert.deepEqual(r.tracks.map(x => [x.artist, x.title, x.cover]), [['Farigola', 'Pluja (Extended Mix)', IMG + '500x500/a11.jpg'], ['Pi', 'Molsa (Dub)', IMG + '500x500/a12.jpg']]);
});

test('el reproductor de baix no afegeix el tema que sona un altre cop', () => {
    assert.equal(beatport(pagina(TRES + fila('', 99, 'Molsa', "Roure's Dub", ['Pi'], '7:02'))).tracks.length, 3);
});

test('el que no és de Beatport no ho és, encara que ho sembli', () => {
    for (const x of ['', null, '<p>Pi - Molsa</p>', '<a href="https://beatport.com.dolent.example/track/a/1">A</a>', '<a href="https://www.beatport.com/label/a/1">A</a>']) assert.equal(beatport(x), null);
    assert.equal(beatport(`<img alt="N" src="https://dolent.example/500x500/a.jpg"><a href="https://www.beatport.com/track/a/1">A</a>`).tracks[0].cover, undefined, 'cap imatge d\'un altre lloc');
});

test('un enllaç de Beatport es reconeix, en l\'idioma que sigui', () => {
    const l = Tracks.llegeixEnllac;
    assert.deepEqual(l('mira https://www.beatport.com/es/chart/el-millor-del-bosc-top3/77?x=1'), { tipus: 'playlist', font: 'Beatport', url: 'https://www.beatport.com/chart/el-millor-del-bosc-top3/77' });
    assert.deepEqual(['genre/tech-house/11/top-100', 'release/molsa/9', 'track/molsa/9'].map(x => l('https://www.beatport.com/' + x).tipus), ['playlist', 'album', 'track']);
    assert.equal(l('https://www.beatport.com/es/account'), null);
    for (const x of ['ca', 'es', 'en']) for (const k of ['bpTitol', 'bpVia', 'bpObre', 'bpEnganxa', 'bpNo', 'bpMa']) assert.ok(Tracks.tr(x)[k], x + ' ' + k);
});

test('el nom surt de l\'enllaç, si en porta', () => {
    const n = x => Tracks.nomBeatport('https://www.beatport.com/' + x);
    assert.equal(n('chart/el-millor-del-bosc-top3/77'), 'el millor del bosc top3');
    assert.equal(n('release/molsa/9'), 'molsa');
    assert.deepEqual(['playlists/share/123', 'genre/house/5/top-100', 'chart/77'].map(n), ['', '', '']);
});

test('només val la llista que es diu igual, no la que s\'hi assembla', () => {
    const ll = [{ id: 1, title: 'El Millor del Bosc: Top 30', nb_tracks: 30 }, { id: 2, title: 'El Millor del Bosc: Top3', nb_tracks: 1 }, { id: 3, title: 'Beatport - El millor del bosc (Top3)', nb_tracks: 3 }];
    assert.equal(Tracks.triaBeatport(ll, 'el millor del bosc top3').id, 3);
    assert.equal(Tracks.triaBeatport(ll, 'el millor del bosc'), null);
    assert.equal(Tracks.triaBeatport(undefined, 'x'), null);
    assert.equal(Tracks.triaBeatport([{ id: 1, title: 'Beatport', nb_tracks: 9 }], ''), null);
});
