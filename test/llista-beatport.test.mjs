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

test('Beatport: la pàgina original manté els cent llocs, les versions i les imatges sense barrejar recomanacions', () => {
    const { paginaBeatport } = req('../llista-fitxer.js');
    const url = 'https://www.beatport.com/chart/curation-best-of-2026-top100/912278';
    const pistes = Array.from({ length: 100 }, (_, i) => ({
        name: 'Tema ' + i, artists: [{ name: 'Pi' }, { name: 'Molsa' }], mix_name: 'Extended Mix',
        length_ms: 317000, release: { image: { dynamic_uri: IMG + '{w}x{h}/tema-' + i + '.jpg' } },
    }));
    const pagina = n => {
        const queries = [
            { queryKey: ['chart', 912278], state: { data: { id: 912278, name: 'Bosc', image: { uri: IMG + '95x95/bosc.jpg' }, track_count: 100 } } },
            { queryKey: ['chart-tracks', 1], state: { data: { results: pistes.slice().reverse() } } },
            { queryKey: ['chart-tracks', 912278], state: { data: { results: pistes.slice(0, n) } } },
        ];
        return '<script id="__NEXT_DATA__" type="application/json">' + JSON.stringify({ props: { pageProps: { dehydratedState: { queries } } } }) + '</script>';
    };
    assert.equal(paginaBeatport(pagina(50), url), null);
    const x = paginaBeatport(pagina(100), url);
    assert.deepEqual([x.name, x.cover, x.tracks.length], ['Bosc', IMG + '500x500/bosc.jpg', 100]);
    assert.deepEqual(x.tracks[0], { title: 'Tema 0 (Extended Mix)', artist: 'Pi, Molsa', query: 'Pi Tema 0 (Extended Mix)', duration: 317, durationMs: 317000, cover: IMG + '500x500/tema-0.jpg' });
    assert.equal(x.tracks[99].title, 'Tema 99 (Extended Mix)');
});

test('Beatport: sense dades estructurades llegeix les files del cos, mai el reproductor', () => {
    const { paginaBeatport } = req('../llista-fitxer.js'), url = 'https://www.beatport.com/chart/bosc-top3/77';
    const html = '<main>' + pagina(TRES) + '</main>' + fila('', 999, 'Fora', '', ['Pi'], '4:03');
    assert.equal(paginaBeatport(html, url).tracks.length, 3);
    assert.equal(paginaBeatport(html, url.replace('top3', 'top100')), null);
    assert.equal(paginaBeatport('<title>Just a moment...</title>', url), null);
});

test('un Top 100 de Beatport es coneix per l\'enllaç: el general i el de cada gènere', () => {
    const n = x => Tracks.topBeatport('https://www.beatport.com/' + x);
    assert.deepEqual(n('top-100'), { genere: '', nom: 'Beatport Top 100' });
    assert.deepEqual(n('genre/tech-house/11/top-100'), { genere: 'tech house', nom: 'Beatport Top 100: Tech House' });
    assert.deepEqual(['genre/tech-house/11', 'genre/tech-house/11/hype-100', 'top-100-releases', 'chart/bosc-top-100/7', 'playlists/share/1'].map(n), [null, null, null, null, null]);
});

test('d\'un Top 100, la còpia més nova del mateix gènere, i cap altra', () => {
    const c = (id, title, mod_date, nb_tracks = 98) => ({ id, title, mod_date, nb_tracks });
    const ll = [c(1, 'Beatport Top 100', '2026-10-17 02:39:30'), c(2, 'Beatport Top 100     (Daily updated)', '2026-12-29 10:00:00'), c(3, 'Beatport - Top 100 Techno', '2026-12-30 10:00:00'),
        c(4, 'Beatport Top 100 - Techno (Peak Time / Driving)', '2026-12-31 09:00:00'), c(5, 'Beatport Top 100 Psy Trance Tracks (Auto Generated', '2026-12-30 12:00:00'), c(6, 'Beatport Top 100 – Psy-Trance', '2026-12-19 12:00:00'),
        c(7, 'Beatport Top 100', '2026-12-31 10:00:00', 12), c(8, "Beatport Top 100's", '2026-12-31 10:00:00', 542), c(9, 'Top 100 Tech House', '2026-12-31 10:00:00'), c(10, 'Beatport Top 100 Tech House 2024', '2026-12-31 10:00:00'),
        c(11, 'Beatport Top 100 – Melodic House & Techno', '2026-12-10 10:00:00'), c(12, 'Beatport Top 100 Drum & Bass Tracks (Auto Generate', '2026-12-02 10:00:00')];
    const tria = g => (Tracks.triaTop100(ll, g) || {}).id;
    assert.equal(tria(''), 2);
    assert.equal(tria('techno'), 3);
    assert.equal(tria('techno peak time driving'), 4);
    assert.equal(tria('psy trance'), 5);
    assert.equal(tria('melodic house techno'), 11);
    assert.equal(tria('drum bass'), 12);
    assert.equal(tria('tech house'), undefined, 'ni la que no diu Beatport ni la d\'un altre any');
    ll.push(c(13, 'Beatport Top 100 Melodic House & Techno Tracks (Au', '2026-12-14 10:00:00', 55));
    assert.equal(tria('melodic house techno'), 11, 'de la mateixa setmana, la més sencera');
    assert.equal(Tracks.triaTop100(undefined, ''), null);
});
