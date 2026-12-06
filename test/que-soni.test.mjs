import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// La pàgina fa servir salut.js perquè el que es mostra soni.
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const Salut = createRequire(import.meta.url)('../salut.js');

function cos(nom) {
  const i = html.indexOf(`function ${nom}(`);
  assert.ok(i > 0, `falta ${nom}`);
  return html.slice(i, html.indexOf('\n        }\n', i) + 10);
}

test('salut.js se carga antes que el código de la página', () => {
  const s = html.indexOf('<script src="salut.js"></script>');
  assert.ok(s > 0, 'no se carga salut.js');
  assert.ok(s < html.indexOf('<script>\n'), 'salut.js tiene que ir antes');
});

test('StreamTheWorld: primero el redirector, luego lo que dice Radio Browser', () => {
  const amb = apple => new Function('Salut', 'ENACAST_DIRECT', 'needsWorkaround', 'esApple',
    cos('streamCandidates') + '; return streamCandidates;')(Salut, {}, () => false, apple);
  const streamCandidates = amb(false);
  assert.deepEqual(streamCandidates({ url_resolved: 'https://20103.live.streamtheworld.com/LOS40_SC' }), [
    'https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40_SC',
    'https://20103.live.streamtheworld.com/LOS40_SC'
  ]);
  assert.deepEqual(streamCandidates({ url_resolved: 'https://icecast.example.com/s' }), ['https://icecast.example.com/s']);
  // A Safari i l'iPhone, abans que res la mateixa emissora en HLS: el flux
  // de sempre, Triton només els en deixa sonar dos segons.
  assert.deepEqual(amb(true)({ url_resolved: 'https://20103.live.streamtheworld.com/LOS40_SC' }), [
    'https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40AAC.m3u8?tdsdk=js-2.9',
    'https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40_SC',
    'https://20103.live.streamtheworld.com/LOS40_SC'
  ]);
  assert.deepEqual(amb(true)({ url_resolved: 'https://icecast.example.com/s' }), ['https://icecast.example.com/s']);
});

test('Radio Browser: dos servidores, y nada pegado a uno solo', () => {
  assert.ok(html.includes("'https://de1.api.radio-browser.info'") && html.includes("'https://de2.api.radio-browser.info'"));
  assert.equal((html.match(/de1\.api\.radio-browser\.info\/json/g) || []).length, 0);
  assert.ok(cos('rbFetch').includes('for ('), 'rbFetch no prueba más de uno');
});

test('la lista guardada se renueva si tiene más de un día', () => {
  assert.match(cos('refreshIfChanged'), /Date\.now\(\) - \(cached\.savedAt \|\| 0\) > 24 \* 3600e3/);
});

test('lo que no suena no se pinta, salvo lo que es del usuario', () => {
  assert.match(cos('renderStations'), /\.filter\(visible\)/);
  assert.match(html, /const visible = s => !esOffline\(s\) \|\| esDeLUsuari\(s\)/);
  assert.match(cos('step'), /\.filter\(visible\)/);
});

test('al pintar, las que toca se prueban en segundo plano', () => {
  assert.match(cos('renderStations'), /provaSalut\(/);
  assert.match(cos('growStations'), /provaSalut\(/);
  assert.match(cos('provaSalut'), /Salut\.calProvar/);
  assert.match(cos('provaSalut'), /estalviDades\(\)/);
});

test('el registro nuevo sustituye al de tres horas', () => {
  assert.ok(!html.includes('OFFLINE_TTL'));
  assert.match(cos('marcaOffline'), /Salut\.anota/);
});

test('si una emisora que sonaba se corta, se reconecta antes de darla por caída', () => {
  const i = html.indexOf("el.addEventListener('error'");
  const tros = html.slice(i, i + 800);
  assert.ok(tros.indexOf('reconnecta(') > 0 && tros.indexOf('reconnecta(') < tros.indexOf('nextCandidate()'));
  assert.match(cos('reconnecta'), /navigator\.onLine/);
});

test('podcasts: si el canal no se deja leer, los episodios de Apple', () => {
  const o = cos('openEpisodes');
  assert.match(o, /entity=podcastEpisode/);
  assert.match(o, /Salut\.episodisApple/);
  assert.ok(o.indexOf('episodisApple') < o.indexOf('canalsAlternatius'), 'Apple va antes que los canales alternativos');
});

test('un podcast que no se puede abrir de ninguna manera se esconde', () => {
  assert.match(cos('openEpisodes'), /marcaPodcast\(/);
  assert.match(cos('paintPodcasts'), /podcastAmagat/);
});

test('el aviso de que se esconde está en los diez idiomas', () => {
  assert.equal((html.match(/\bamagada: '/g) || []).length, 10);
});

test('HLS: el reproductor elige motor con Salut.motorHls (3CatInfo no sonaba en Chrome)', () => {
  const l = cos('loadCandidate');
  assert.match(l, /Salut\.motorHls\(/);
  assert.ok(!/if \(audio\.canPlayType\('application\/vnd\.apple\.mpegurl'\)\)/.test(l), 'el "quizá" de Chrome ya no manda');
});

test('con datos móviles se prueban pocas (las favoritas y las primeras 30)', () => {
  assert.match(cos('provaSalut'), /cellular/);
  assert.match(cos('provaSalut'), /30/);
});

test('la que está sonando no se prueba ni se da por caída (servidores de un solo oyente)', () => {
  assert.match(cos('provaSalut'), /sonaAra\(\)/);
  const i = html.indexOf('enResultat: (it, r) => {');
  assert.ok(html.slice(i, i + 300).includes('sonaAra()'));
});

// ---------- App d'Android: les emissores només http sonen a dins ----------

function needsWorkaroundAmb(protocol, app) {
  const linia = /const needsWorkaround = [^\n]+/.exec(html);
  assert.ok(linia, 'falta needsWorkaround');
  return new Function('location', 'esAppNativa', linia[0] + '; return needsWorkaround;')({ protocol }, () => app);
}

test('en la web https, una emisora solo http necesita la ventana aparte', () => {
  const nw = needsWorkaroundAmb('https:', false);
  assert.equal(nw({ url_resolved: 'http://x:8000/s' }), true);
  assert.equal(nw({ url_resolved: 'https://x/s' }), false);
});

test('en la app de Android, no: el WebView deja cargar http (allowMixedContent)', () => {
  assert.equal(needsWorkaroundAmb('https:', true)({ url_resolved: 'http://x:8000/s' }), false);
  const conf = JSON.parse(readFileSync(new URL('../app-android/capacitor.config.json', import.meta.url), 'utf8'));
  assert.equal(conf.android.allowMixedContent, true);
});

test('en la app, una http se prueba tal cual y, de recambio, su variante https', () => {
  const streamCandidates = new Function('Salut', 'ENACAST_DIRECT', 'needsWorkaround', 'esApple',
    cos('streamCandidates') + '; return streamCandidates;')(Salut, {}, () => false, false);
  assert.deepEqual(streamCandidates({ url_resolved: 'http://x:8000/s' }), ['http://x:8000/s', 'https://x:8000/s']);
  const web = new Function('Salut', 'ENACAST_DIRECT', 'needsWorkaround', 'esApple',
    cos('streamCandidates') + '; return streamCandidates;')(Salut, {}, () => true, false);
  assert.deepEqual(web({ url_resolved: 'http://x:8000/s' }), ['https://x:8000/s']);
});

test('en la app, la comprobación en segundo plano también prueba las http', () => {
  assert.match(cos('provaSalut'), /esAppNativa\(\)/);
  assert.ok(html.includes('function esAppNativa('), 'esAppNativa tiene que estar disponible desde el principio');
});
