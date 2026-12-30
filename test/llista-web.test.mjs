// Les cançons d'una pàgina qualsevol. Noms inventats.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { llegeix, adreca, gira, barrada } = createRequire(import.meta.url)('../llista-web.js');
const U = 'https://exemple.cat/llista', TRES = [['Farigola', 'Pluja'], ['Pi', 'Romaní'], ['Alzina', 'Molsa']];
const parelles = (html, u = U) => { const r = llegeix(html, u); return r && r.tracks.map(x => [x.artist, x.title]); };

test('les dades per als cercadors (JSON-LD), amb nom, portada i durada', () => {
    const ld = { '@context': 'https://schema.org', '@type': 'MusicPlaylist', track: { '@type': 'ItemList', itemListElement: TRES.map(([a, t], i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'MusicRecording', name: t, byArtist: { '@type': 'MusicGroup', name: a }, duration: 'PT3M2' + i + 'S' } })) } };
    const r = llegeix(`<head><title>x</title><meta property="og:title" content="El bosc &amp; el mar"><meta property="og:image" content="/p.jpg"><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body>Hola</body>`, U);
    assert.equal(r.name, 'El bosc & el mar');
    assert.equal(r.cover, 'https://exemple.cat/p.jpg');
    assert.deepEqual(r.tracks.map(x => [x.artist, x.title, x.duration]), [['Farigola', 'Pluja', 200], ['Pi', 'Romaní', 201], ['Alzina', 'Molsa', 202]]);
});

test('un disc marcat: les cançons són del seu artista', () => {
    const ld = { '@context': 'https://schema.org', '@type': 'MusicAlbum', name: 'Bosc', byArtist: { name: 'Pi' }, track: TRES.map(x => ({ '@type': 'MusicRecording', name: x[1] })) };
    assert.deepEqual(parelles(`<script type="application/ld+json">${JSON.stringify(ld)}</script>`), TRES.map(x => ['Pi', x[1]]));
});

test('les dades amb què la pàgina es pinta', () => {
    const d = { props: { menu: [{ title: 'Inici' }, { title: 'Ajuda' }], results: TRES.map(([a, t]) => ({ id: 1, name: t, mix_name: t === 'Molsa' ? 'Dub' : 'Original Mix', artists: [{ name: a }, { name: 'Roure' }] })) } };
    assert.deepEqual(parelles(`<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(d)}</script>`), [['Farigola, Roure', 'Pluja'], ['Pi, Roure', 'Romaní'], ['Alzina, Roure', 'Molsa (Dub)']]);
});

test('marques itemprop, amb l\'artista repetit al nom', () => {
    assert.deepEqual(parelles(TRES.map(([a, t]) => `<div itemprop="tracks" itemscope itemtype="http://schema.org/MusicRecording"><meta itemprop="name" content="${a} - ${t}"><meta itemprop="byArtist" content="${a}"></div>`).join('')), TRES);
});

test('una taula, amb cel·les de més d\'una fila, notes al peu i sense tancar', () => {
    assert.deepEqual(parelles('<table><tr><th>Nº<th>Título<th>Artista(s)<th>Setmanes</tr><tr><td>1<td>«Pluja»<sup>[1]</sup><td rowspan="2">Farigola<td>3<tr><td>2<td>“Boira”<td>1<tr><td>3<td><a href="/x">Molsa</a><td>Alzina<td>2</table>'), [['Farigola', 'Pluja'], ['Farigola', 'Boira'], ['Alzina', 'Molsa']]);
});

test('files amb l\'artista i el títol marcats, amb la portada de cadascuna', () => {
    const r = llegeix('<ul>' + TRES.map(([a, t], i) => `<li class="fila"><img src="/c${i}.jpg"><div><h3 class="chart__title">${t}</h3><span class="chart__artist">${a}</span></div></li>`).join('') + '</ul>', U);
    assert.deepEqual(r.tracks.map(x => [x.artist, x.title, x.cover]), TRES.map((x, i) => [...x, `https://exemple.cat/c${i}.jpg`]));
    assert.deepEqual(parelles(TRES.map(([a, t]) => `<div><a href="/track/x/1">${t}</a><a href="/artist/y/2">${a}</a></div>`).join('')), TRES);
});

test('línies: números, hores, segells, cometes, i el menú i les frases a fora', () => {
    assert.deepEqual(parelles('<nav>Inici - Portada<br>Ajuda - Contacte<br>A - B</nav><p>Dissabte - una nit molt llarga que vam passar tots junts al bosc.</p><p>[00:00] 1. Farigola - Pluja [Segell 01]<br>[04:10] 2. Pi &amp; Roure – Romaní (Extended Mix)<br>[1:09:55] 3. ID - ID<br>w/ Alzina - Molsa (3:20)</p>').slice(0, 2), [['Farigola', 'Pluja'], ['Pi & Roure', 'Romaní (Extended Mix)']]);
    assert.deepEqual(parelles('<ol><li>“Pluja” by Farigola<li>"Romaní" – Pi<li>Alzina: «Molsa»</ol>'), TRES);
    assert.equal(llegeix('<ol><li>Farigola - Pluja<li>Pi - Romaní<li>Alzina - Molsa</ol>').dubte, true);
    assert.deepEqual(gira(llegeix('<ol><li>Pluja - Farigola<li>Romaní - Pi<li>Molsa - Alzina</ol>').tracks).map(x => [x.artist, x.title, x.query]), TRES.map(x => [...x, x.join(' ')]));
});

test('taules partides, la capçalera repetida i les lletres amb nom', () => {
    const t = f => '<table><tr><th>Artista<th>Can&ccedil;&oacute;' + f + '</table>';
    assert.deepEqual(parelles(t('<tr><td>Farigola<td>Pluja') + t('<tr><td>Artista<td>Can&ccedil;&oacute;<tr><td>Pi<td>Roman&iacute;') + t('<tr><td>Alzina<td>Molsa &dagger;')), TRES);
});

test('un disc: l\'artista només és a la capçalera', () => {
    assert.deepEqual(parelles('<table><tr><th>Studio album by Pi</table><table><tr><th>No.<th>Title<th>Writer(s)<th>Length' + TRES.map((x, i) => `<tr><td>${i + 1}.<td>"${x[1]}" (amb Roure)<td>Algú<td>3:2${i}`).join('') + '<tr><td>Total length:<td>Total<td><td></table>'), TRES.map(x => ['Pi', x[1]]));
    assert.equal(parelles('<table><tr><th>Title<th>Length<tr><td>Pluja<td>3:20<tr><td>Molsa<td>3:10</table>'), null, 'sense saber de qui és, no');
});

test('ni agendes, ni titulars; i una pàgina barrada es reconeix', () => {
    assert.equal(llegeix(TRES.map(x => `<li>${x[0]} - Dec 30, 2026`).join('')), null);
    assert.equal(llegeix(TRES.map(x => `<h2>${x[0]} parla del disc: “${x[1]}, ha estat dur”</h2>`).join('')), null);
    assert.equal(barrada('<title>Just a moment...</title>'), true);
    assert.equal(barrada('<p>Hola</p>'), false);
});

test('sense cançons, res; i una pàgina trencada no el penja', () => {
    for (const x of ['', null, '<p>Hola</p>', '<p>A - B</p>', '<table><tr><td>1</table>', '<script type="application/json">{mal</script>']) assert.equal(llegeix(x, U), null);
    const t0 = Date.now();
    llegeix('<div class="'.repeat(40000), U); llegeix('<div class=artist>x'.repeat(20000), U); llegeix('<li>a - b'.repeat(20000), U);
    assert.ok(Date.now() - t0 < 4000, 'en ' + (Date.now() - t0) + ' ms');
});

test('només adreces de fora', () => {
    assert.equal(adreca('mira www.exemple.cat/a?b=1#c'), 'https://www.exemple.cat/a?b=1');
    for (const x of ['hola', 'https://', 'https://exemple', 'http://localhost:8765/', 'http://127.0.0.1/', 'http://192.168.1.1/a', 'https://a:b@exemple.cat/', 'http://nas.local/', 'http://[::1]/', 'ftp://exemple.cat/']) assert.equal(adreca(x), '', x);
});
