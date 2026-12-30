import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

// Android Auto: la web passa a l'app les preferides, la graella, els podcasts
// i el que sona, perquè el cotxe ho pugui mostrar i fer sonar encara que la
// web no hi sigui. I el que es fa al cotxe torna cap a la web.
const require = createRequire(import.meta.url);
const { emissoraCotxe, podcastCotxe, podcastsCotxe, baixadaCotxe, estacioDeCotxe, aplicaPendentsCotxe, cancoCotxe, musicaCotxe } = require('../altaveus.js');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

const SANT_BOI = {
  stationuuid: 'seed-santboi', name: 'Ràdio Sant Boi', url_resolved: 'https://enacast.com/radiosantboi/streams/HD',
  country: 'Catalunya', favicon: 'https://x/logo.png'
};
const MP3 = 'https://exemple.com/podcasts/un-programa-molt-llarg/episodi-numero-123.mp3';
const ID_EP = 'ep-' + MP3.slice(-40);

test('una emisora, tal como la quiere el coche', () => {
  const fonts = ['https://directe/santboi', 'https://enacast.com/radiosantboi/streams/HD'];
  assert.deepEqual(emissoraCotxe(SANT_BOI, fonts), {
    tipus: 'e', id: 'seed-santboi', nom: 'Ràdio Sant Boi', logo: 'https://x/logo.png', subtitol: 'Catalunya',
    url: 'https://enacast.com/radiosantboi/streams/HD', baixada: '', fonts
  });
});

test('sin lista de fuentes, la url de siempre; las que no son http, fuera', () => {
  assert.deepEqual(emissoraCotxe(SANT_BOI).fonts, ['https://enacast.com/radiosantboi/streams/HD']);
  assert.deepEqual(emissoraCotxe(SANT_BOI, ['blob:abc', 'https://a', '', null, 'http://b']).fonts, ['https://a', 'http://b']);
  // Sin país ni logo, cadenas vacías: el lado nativo no quiere nulls.
  const nua = emissoraCotxe({ stationuuid: 'x', name: 'X', url_resolved: 'http://x' });
  assert.equal(nua.logo, '');
  assert.equal(nua.subtitol, '');
});

test('un episodio que suena también va al coche, con su descarga si la hay', () => {
  const ep = { stationuuid: ID_EP, name: 'Episodi 123', url_resolved: MP3, country: 'El programa', favicon: 'https://art', episodi: true };
  const e = emissoraCotxe(ep, [MP3], '0123456789abcdef');
  assert.equal(e.tipus, 'p');
  assert.equal(e.id, ID_EP);
  assert.equal(e.baixada, '0123456789abcdef');
  // La descarga es un nombre de fichero: o 16 hex, o nada.
  assert.equal(emissoraCotxe(ep, [MP3], '../x').baixada, '');
});

test('sin id o sin sonido, nada', () => {
  assert.equal(emissoraCotxe({ ...SANT_BOI, stationuuid: '' }), null);
  assert.equal(emissoraCotxe(null), null);
  assert.equal(emissoraCotxe({ ...SANT_BOI, url_resolved: '' }), null);
});

test('los podcasts preferidos: canales que se abren y episodios sueltos', () => {
  const pod = { id: 'ap-123', name: 'El programa', art: 'https://art', feed: 'https://feed', artist: 'Autor' };
  assert.deepEqual(podcastCotxe(pod), {
    tipus: 'c', id: 'ap-123', nom: 'El programa', logo: 'https://art', subtitol: 'Autor', url: 'https://feed', baixada: '', fonts: []
  });
  const favEp = { id: 'ep:' + MP3, name: 'Episodi 123', artist: 'El programa', art: 'https://art', feed: 'https://feed', url: MP3, episodi: true };
  const e = podcastCotxe(favEp, '0123456789abcdef');
  // El mismo id que pone la web al episodio cuando suena (playEpisode).
  assert.equal(e.id, ID_EP);
  assert.equal(e.tipus, 'p');
  assert.equal(e.subtitol, 'El programa');
  assert.equal(e.baixada, '0123456789abcdef');
  assert.equal(podcastCotxe({ id: 'x', name: 'X', feed: '' }), null);
  assert.equal(podcastCotxe(null), null);
});

test('pódcasts en el coche: primero los ♥ y después la lista de la app', () => {
  // Sense cap ♥, la pestanya del cotxe només tenia "Descargados" (7-12-2026).
  const fav = { id: 'ap-1', name: 'Preferit', art: 'https://art', feed: 'https://f1', artist: 'A' };
  const repetit = { id: 'ap-1', name: 'Preferit (al rànquing)', feed: 'https://f1' };
  const c2 = { id: 'ap-2', name: 'Del rànquing', feed: 'https://f2' };
  const senseCanal = { id: 'ap-3', name: 'Sense canal', feed: '' };
  const l = podcastsCotxe({ preferits: [fav], cataleg: [repetit, c2, senseCanal] });
  assert.deepEqual(l.map(x => x.id), ['ap-1', 'ap-2']);
  assert.equal(l[0].nom, 'Preferit');
  assert.equal(l[1].tipus, 'c');
  // Sense ♥, la llista de l'app.
  assert.deepEqual(podcastsCotxe({ preferits: [], cataleg: [c2] }).map(x => x.id), ['ap-2']);
  // Un episodi preferit, amb la seva baixada.
  const favEp = { id: 'ep:' + MP3, name: 'Episodi 123', url: MP3, episodi: true };
  const ep = podcastsCotxe({ preferits: [favEp], cataleg: [c2], baixadaId: x => (x.episodi ? '0123456789abcdef' : '') });
  assert.deepEqual(ep.map(x => [x.id, x.baixada]), [[ID_EP, '0123456789abcdef'], ['ap-2', '']]);
  // Com a molt 100: és el que el cotxe desa.
  const molts = Array.from({ length: 150 }, (_, i) => ({ id: 'p' + i, name: 'P' + i, feed: 'https://f/' + i }));
  assert.equal(podcastsCotxe({ preferits: [], cataleg: molts }).length, 100);
  assert.deepEqual(podcastsCotxe({}), []);
});

test('la página manda al coche la lista de pódcasts, aunque esté en modo radio', () => {
  assert.match(html, /podcasts: Altaveus\.podcastsCotxe\(\{ preferits: favPods, cataleg: await podcastsPerCotxe\(\)/);
  // La mateixa llista que la pestanya de podcasts: la desada o, si no n'hi ha, d'internet.
  assert.match(html, /async function catalegPodsDesat\(region\)/);
  assert.match(html, /async function baixaCatalegPods\(region, progres\)/);
  const cos = nom => html.slice(html.indexOf('async function ' + nom + '('), html.indexOf('\n        }\n', html.indexOf('async function ' + nom + '(')));
  assert.match(cos('fetchPodcasts'), /catalegPodsDesat\(region\)/);
  assert.match(cos('fetchPodcasts'), /baixaCatalegPods\(region, /);
  assert.match(cos('podcastsPerCotxe'), /catalegPodsDesat\(/);
  assert.match(cos('podcastsPerCotxe'), /baixaCatalegPods\(/);
});

test('los episodios descargados', () => {
  const b = { id: '0123456789abcdef', url: MP3, titol: 'Episodi 123', podcast: 'El programa', art: 'https://art' };
  const e = baixadaCotxe(b);
  assert.equal(e.id, ID_EP);
  assert.equal(e.tipus, 'p');
  assert.equal(e.nom, 'Episodi 123');
  assert.equal(e.baixada, '0123456789abcdef');
  assert.deepEqual(e.fonts, [MP3]);
});

test('lo que elige el coche se vuelve una emisora de la web', () => {
  const triada = { tipus: 'e', id: 'seed-santboi', nom: 'Ràdio Sant Boi', logo: 'https://x/logo.png', subtitol: 'Catalunya', url: SANT_BOI.url_resolved };
  // Si es una preferida, la misma de la web (con todo lo que sabe de ella).
  assert.equal(estacioDeCotxe(triada, [SANT_BOI]), SANT_BOI);
  // Si no (una reciente), una hecha con lo que manda el coche.
  assert.deepEqual(estacioDeCotxe(triada, []), {
    stationuuid: 'seed-santboi', name: 'Ràdio Sant Boi', favicon: 'https://x/logo.png',
    country: 'Catalunya', url_resolved: SANT_BOI.url_resolved
  });
  assert.equal(estacioDeCotxe({ id: 'x', nom: 'X', url: '' }, []), null);
  assert.equal(estacioDeCotxe(null, []), null);
});

test('un episodio elegido en el coche suena como un episodio de la web', () => {
  const d = { tipus: 'p', id: ID_EP, nom: 'Episodi 123', logo: 'https://art', subtitol: 'El programa', url: MP3 };
  assert.deepEqual(estacioDeCotxe(d, [SANT_BOI]), {
    stationuuid: ID_EP, name: 'Episodi 123', url_resolved: MP3, country: 'El programa', favicon: 'https://art', episodi: true
  });
});

test('el corazón tocado en el coche con la web cerrada se aplica al volver', () => {
  const A = { stationuuid: 'a', name: 'A', url_resolved: 'https://a' };
  const B = { tipus: 'e', id: 'b', nom: 'B', logo: '', subtitol: '', url: 'https://b' };
  const r = aplicaPendentsCotxe([A], { afegir: [B], treure: [{ id: 'a' }] }, 10);
  assert.deepEqual(r.map(s => s.stationuuid), ['b']);
  assert.equal(r[0].name, 'B');
  // Ya estaba, o no cabe: no se duplica ni se pasa del máximo.
  assert.deepEqual(aplicaPendentsCotxe([A], { afegir: [{ id: 'a', nom: 'A', url: 'https://a' }], treure: [] }, 10).length, 1);
  assert.deepEqual(aplicaPendentsCotxe([A], { afegir: [B], treure: [] }, 1).length, 1);
  // Nada pendiente (o una APK sin coche): igual que antes.
  assert.deepEqual(aplicaPendentsCotxe([A], null, 10), [A]);
});

test('la página avisa al coche y escucha lo que se hace en él', () => {
  // Cada vez que cambian las preferidas, la graella o las descargas, y al arrancar.
  assert.match(html, /function saveFavs\(\) \{[^}]*avisaCotxe\(\);/);
  assert.match(html, /function avisaCotxe\(\)/);
  assert.match(html, /const desaBaixades = \(\) => \{[^}]*avisaCotxe\(\);/);
  assert.match(html, /function paint\(list, region\) \{[^}]*avisaCotxe\(\);/);
  // Las APK antiguas no tienen el método: no se llama.
  assert.match(html, /typeof P\.cotxe !== 'function'/);
  assert.match(html, /emissoraCotxe\(s, streamCandidates\(s\)\)/);
  // Antes de mandar nada, lo que se tocó en el coche con la web cerrada.
  assert.match(html, /P\.cotxePendents\(\)/);
  assert.match(html, /aplicaPendentsCotxe\(/);
  // Lo que suena viaja con la notificación (para las recientes), con la canción.
  assert.match(html, /dades\.emissora = [^;]*Altaveus\.emissoraCotxe\(currentStation, streamCandidates\(currentStation\)/);
  assert.match(html, /dades\.canco = cancoActual \? cancoActual\.text : ''/);
  // Lo que elige el coche suena en la web; el corazón del coche, también.
  assert.match(html, /P\.addListener\('mediaTria'/);
  assert.match(html, /P\.addListener\('mediaPreferida'/);
  assert.match(html, /estacioDeCotxe\(/);
});

test('el coche tiene los mismos países que las banderas de la app', () => {
  const java = readFileSync(new URL('../app-android/android/app/src/main/java/cat/mrdonut/radio/Paisos.java', import.meta.url), 'utf8');
  const delCotxe = JSON.parse('[' + /static final String\[\] CODIS = \{([^}]*)\}/.exec(java)[1] + ']');
  const deLaWeb = JSON.parse(/const REGIONS = (\[[^\]]*\])/.exec(html)[1].replace(/'/g, '"'));
  assert.deepEqual(delCotxe, deLaWeb);
});

test('la página dice al coche de qué país es la lista de emisoras', () => {
  // Cada lista que se pinta sabe de qué país es.
  assert.match(html, /function paint\(list, region\) \{[^}]*regioEmissores = region;/);
  assert.equal((html.match(/paint\(prepare\([^;]*, region\), region\)/g) || []).length, 3);
  assert.match(html, /regio: allStations\.length \? regioEmissores : undefined/);
});

// ---------- Spotyseek i el DJ al cotxe ----------

const TRK = id => 'https://radio/__tracks__/' + id;

test('una canción que suena llega al coche como canción, no como episodio', () => {
  const st = { stationuuid: 'trk-00000000000000aa', name: 'Els Provadors - Primera (Club Mix)', url_resolved: TRK('00000000000000aa'), favicon: 'blob:x', country: '', episodi: true };
  assert.deepEqual(emissoraCotxe(st), {
    tipus: 's', id: '00000000000000aa', nom: 'Primera (Club Mix)', subtitol: 'Els Provadors', logo: '', url: TRK('00000000000000aa'), baixada: '', fonts: []
  });
  assert.equal(cancoCotxe({ id: 'a', titol: 'Sense artista', url: TRK('a') }).nom, 'Sense artista');
  assert.equal(cancoCotxe({ id: 'a', titol: 'x', url: 'blob:x' }), null);
});

test('la Biblioteca va al coche con cada canción una sola vez y las listas por ids', () => {
  const c = (id, titol, portada = '') => ({ id, titol, portada });
  const m = musicaCotxe({
    grups: [
      { id: 'totes', nom: '', items: [c('a', 'U - Ona'), c('b', 'Dos')] },
      { id: 'preferides', nom: '', items: [c('b', 'Dos')] },
      { id: 'pl1', nom: 'Festa', portada: 'https://x/p.jpg', items: [c('b', 'Dos'), c('a', 'U - Ona')] },
      { id: 'pl2', nom: 'Buida', items: [] },
    ],
    carpetes: [{ arrel: 'dir:', nom: 'Casa', items: [{ id: 'carpeta:x.mp3', titol: 'De casa', url: 'https://radio/__carpeta__/?t=1&d=2' }] }],
    marcades: ['a', 'ja-no-hi-es'], url: TRK,
  });
  assert.deepEqual(m.cancons.map(x => [x.id, x.nom, x.subtitol, x.url]), [
    ['a', 'Ona', 'U', TRK('a')], ['b', 'Dos', '', TRK('b')], ['carpeta:x.mp3', 'De casa', '', 'https://radio/__carpeta__/?t=1&d=2']]);
  assert.deepEqual(m.llistes, [
    { id: 'preferides', nom: '', logo: '', ids: ['b'] }, { id: 'pl1', nom: 'Festa', logo: 'https://x/p.jpg', ids: ['b', 'a'] },
    { id: 'dir:', nom: 'Casa', logo: '', ids: ['carpeta:x.mp3'] }, { id: 'marcades', nom: '', logo: '', ids: ['a'] }]);
});

test('un corazón tocado a una canción en el coche no acaba entre las emisoras', () => {
  assert.deepEqual(aplicaPendentsCotxe([], { afegir: [{ tipus: 's', id: 'a', nom: 'A', url: TRK('a') }], treure: [] }, 10), []);
});

test('la app solo recibe la Biblioteca si dice que la entiende y si se ha podido leer', () => {
  assert.match(html, /if \(r && r\.musica && !cotxeMusica\)/);
  assert.match(html, /!tr\.llesta\(\)/);
  assert.match(html, /esCanco\(currentStation\) && !cotxeMusica \? null/);
});
