import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

// Que el que es mostra soni: la prova d'un stream, el registre i la cua.
const require = createRequire(import.meta.url);
const S = require('../salut.js');

const H = 3600e3, DIA = 24 * H;
const ARA = Date.UTC(2026, 11, 5, 12);

// ---------- StreamTheWorld ----------

test('StreamTheWorld: del servidor numerado al redirector oficial', () => {
  const R = 'https://playerservices.streamtheworld.com/api/livestream-redirect/';
  assert.equal(S.redireccioStw('https://20103.live.streamtheworld.com/LOS40_SC'), R + 'LOS40_SC');
  assert.equal(S.redireccioStw('http://27833.live.streamtheworld.com/RADIOLEAAC_SC'), R + 'RADIOLEAAC_SC');
  assert.equal(S.redireccioStw('https://20043.live.streamtheworld.com/RADIOLE.mp3'), R + 'RADIOLE.mp3');
  assert.equal(S.redireccioStw('https://22183.live.streamtheworld.com/LOS40_SANTANDERAAC.aac'), R + 'LOS40_SANTANDERAAC.aac');
  // HLS: el redirector no en fa; el mateix punt en AAC sí.
  assert.equal(S.redireccioStw('https://28563.live.streamtheworld.com/OC_MURCIAAAC/HLS/playlist.m3u8?dist=x'), R + 'OC_MURCIAAAC.aac');
  // Un punt sense extensió ni _SC dona FLV: cal posar-n'hi una.
  assert.equal(S.redireccioStw('https://1.live.streamtheworld.com:3690/CADENASER'), R + 'CADENASER.mp3');
});

// ---------- 3Cat ----------

test('3Cat: los episodios antiguos pasan del servidor muerto al que sigue vivo', () => {
  // audios.ccma.cat ja no existeix (ni tan sols té adreça). El mateix fitxer
  // és a audios.3catvideos.cat, que a més deixa llegir-ne el so.
  const V = 'https://audios.3catvideos.cat/multimedia/mp3/7/0/1711036506307.mp3';
  assert.equal(S.redireccio3Cat('https://audios.ccma.cat/multimedia/mp3/7/0/1711036506307.mp3'), V);
  assert.equal(S.redireccio3Cat('http://audios.ccma.cat/multimedia/mp3/7/0/1711036506307.mp3'), V);
  assert.equal(S.redireccio3Cat('https://AUDIOS.CCMA.CAT/multimedia/mp3/7/0/1711036506307.mp3?x=1'), V + '?x=1');
});

test('3Cat: lo que no es del servidor muerto no se toca', () => {
  assert.equal(S.redireccio3Cat('https://audios.3catvideos.cat/multimedia/mp3/0/9/1796638247490.mp3'), null);
  assert.equal(S.redireccio3Cat('https://www.ccma.cat/multimedia/mp3/7/0/1.mp3'), null);
  assert.equal(S.redireccio3Cat('https://audios.ccma.cat.example.com/a.mp3'), null);
  assert.equal(S.redireccio3Cat(''), null);
  assert.equal(S.redireccio3Cat(undefined), null);
});

test('3Cat: la dirección viva se usa al sonar, al descargar y al enviar a un altavoz', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const cos = nom => {
    const i = html.indexOf('function ' + nom + '(');
    assert.ok(i >= 0, 'falta ' + nom);
    return html.slice(i, html.indexOf('\n        }\n', i));
  };
  assert.match(cos('streamCandidates'), /Salut\.redireccio3Cat\(/);
  assert.match(cos('urlsPerAltaveu'), /Salut\.redireccio3Cat\(/);
  assert.match(cos('engegaBaixada'), /Salut\.redireccio3Cat\(/);
});

test('StreamTheWorld: lo que no es un servidor numerado no se toca', () => {
  assert.equal(S.redireccioStw('https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40.mp3'), null);
  assert.equal(S.redireccioStw('https://icecast.example.com/stream'), null);
  assert.equal(S.redireccioStw(''), null);
  assert.equal(S.redireccioStw(undefined), null);
});

test('StreamTheWorld en Safari: la misma emisora en HLS, que es la que no corta', () => {
  // Triton només deixa baixar 32 KB (dos segons) al reproductor de Safari, i
  // l'HLS només aguanta amb el tdsdk del seu reproductor. L'HLS el fa el
  // punt en AAC de la mateixa emissora.
  const R = 'https://playerservices.streamtheworld.com/api/livestream-redirect/';
  const Q = '.m3u8?tdsdk=js-2.9';
  assert.equal(S.hlsStw(R + 'LOS40_CLASSIC.mp3'), R + 'LOS40_CLASSICAAC' + Q);
  assert.equal(S.hlsStw(R + 'LOS40_DANCE_SC'), R + 'LOS40_DANCEAAC' + Q);
  assert.equal(S.hlsStw('https://20103.live.streamtheworld.com/LOS40_SC'), R + 'LOS40AAC' + Q);
  assert.equal(S.hlsStw('http://27833.live.streamtheworld.com/RADIOLEAAC_SC'), R + 'RADIOLEAAC' + Q);
  assert.equal(S.hlsStw('https://27953.live.streamtheworld.com/CADENASER_ALT1AAC.aac'), R + 'CADENASER_ALT1AAC' + Q);
  assert.equal(S.hlsStw('https://28563.live.streamtheworld.com/OC_MURCIAAAC/HLS/playlist.m3u8?dist=x'), R + 'OC_MURCIAAAC' + Q);
  assert.equal(S.hlsStw('https://1.live.streamtheworld.com:3690/CADENASER'), R + 'CADENASERAAC' + Q);
});

test('StreamTheWorld en Safari: lo que no es de StreamTheWorld no tiene HLS de recambio', () => {
  assert.equal(S.hlsStw('https://icecast.example.com/stream.mp3'), null);
  assert.equal(S.hlsStw('https://example.com/streamtheworld.com/LOS40.mp3'), null);
  assert.equal(S.hlsStw(''), null);
  assert.equal(S.hlsStw(undefined), null);
});

// ---------- Registre ----------

test('una emisora nueva se prueba; una buena, al cabo de un día', () => {
  assert.equal(S.calProvar(undefined, ARA), true);
  const ok = S.anota(undefined, 'ok', ARA);
  assert.deepEqual(ok, { e: 'ok', t: ARA, n: 0 });
  assert.equal(S.calProvar(ok, ARA + 23 * H), false);
  assert.equal(S.calProvar(ok, ARA + 25 * H), true);
  assert.equal(S.amagada(ok, ARA), false);
});

test('una caída se esconde y se reintenta a la 1 h, a las 6 h y cada día', () => {
  const ko1 = S.anota(undefined, 'ko', ARA);
  assert.deepEqual(ko1, { e: 'ko', t: ARA, n: 1 });
  assert.equal(S.amagada(ko1, ARA), true);
  assert.equal(S.calProvar(ko1, ARA + 59 * 60e3), false);
  assert.equal(S.calProvar(ko1, ARA + H), true);
  const ko2 = S.anota(ko1, 'ko', ARA + H);
  assert.equal(ko2.n, 2);
  assert.equal(S.calProvar(ko2, ARA + H + 5 * H), false);
  assert.equal(S.calProvar(ko2, ARA + H + 6 * H), true);
  const ko3 = S.anota(ko2, 'ko', ARA + 7 * H);
  assert.equal(S.calProvar(ko3, ARA + 7 * H + 23 * H), false);
  assert.equal(S.calProvar(ko3, ARA + 7 * H + DIA), true);
});

test('mientras se reintenta sigue escondida, pero como mucho una semana', () => {
  const ko = S.anota(undefined, 'ko', ARA);
  assert.equal(S.amagada(ko, ARA + 3 * DIA), true);
  assert.equal(S.amagada(ko, ARA + 7 * DIA + 1), false);
});

test('si vuelve a sonar, vuelve a salir', () => {
  const ko = S.anota(S.anota(undefined, 'ko', ARA), 'ko', ARA + H);
  const ok = S.anota(ko, 'ok', ARA + 2 * H);
  assert.deepEqual(ok, { e: 'ok', t: ARA + 2 * H, n: 0 });
  assert.equal(S.amagada(ok, ARA + 2 * H), false);
});

test('la duda no esconde nada ni borra un resultado anterior', () => {
  const d = S.anota(undefined, 'dubte', ARA);
  assert.equal(S.amagada(d, ARA), false);
  assert.equal(S.calProvar(d, ARA + 5 * H), false);
  assert.equal(S.calProvar(d, ARA + 6 * H), true);
  const ko = S.anota(undefined, 'ko', ARA);
  assert.deepEqual(S.anota(ko, 'dubte', ARA + H), ko);
});

test('el registro no crece sin fin: fuera lo de hace más de una semana', () => {
  const reg = { a: S.anota(undefined, 'ok', ARA - 8 * DIA), b: S.anota(undefined, 'ko', ARA - DIA), c: S.anota(undefined, 'ok', ARA) };
  assert.deepEqual(Object.keys(S.neteja(reg, ARA)).sort(), ['b', 'c']);
});

// ---------- Prova d'un stream ----------

function resposta({ status = 200, ct = 'audio/mpeg', cos = 'ID3abc' } = {}) {
  let llegit = false;
  return {
    ok: status >= 200 && status < 300, status,
    headers: { get: k => (k.toLowerCase() === 'content-type' ? ct : null) },
    body: { getReader: () => ({ read: async () => (llegit ? { done: true } : (llegit = true, { done: false, value: new TextEncoder().encode(cos) })), cancel: async () => {} }) }
  };
}
const err = nom => Object.assign(new Error(nom), { name: nom });

function fetchFals({ cors, nocors }) {
  const crides = [];
  const f = async (url, opts = {}) => {
    crides.push(opts.mode || 'cors');
    const r = opts.mode === 'no-cors' ? nocors : cors;
    if (r instanceof Error) throw r;
    return r;
  };
  f.crides = crides;
  return f;
}

test('con CORS y audio: suena, sin más pruebas', async () => {
  const fetch = fetchFals({ cors: resposta() });
  let audio = 0;
  assert.equal(await S.prova('https://x/s', { fetch, audio: async () => { audio++; return 'ok'; } }), 'ok');
  assert.deepEqual(fetch.crides, ['cors']);
  assert.equal(audio, 0);
});

test('con CORS: un 404 o una página web no son una emisora', async () => {
  assert.equal(await S.prova('https://x/s', { fetch: fetchFals({ cors: resposta({ status: 404, ct: 'text/html' }) }) }), 'ko');
  assert.equal(await S.prova('https://x/s', { fetch: fetchFals({ cors: resposta({ ct: 'text/html; charset=utf-8', cos: '<!doctype html>' }) }) }), 'ko');
});

test('una lista HLS legible cuenta como que suena', async () => {
  const fetch = fetchFals({ cors: resposta({ ct: 'application/vnd.apple.mpegurl', cos: '#EXTM3U\n#EXT-X-VERSION:3' }) });
  assert.equal(await S.prova('https://x/live.m3u8', { fetch }), 'ok');
});

test('si el servidor no contesta en el tiempo, está caída', async () => {
  const fetch = fetchFals({ cors: err('AbortError'), nocors: err('AbortError') });
  assert.equal(await S.prova('https://x/s', { fetch, audio: async () => 'ok' }), 'ko');
  assert.deepEqual(fetch.crides, ['cors']);
});

test('sin CORS y sin respuesta (certificado, DNS...): caída', async () => {
  const fetch = fetchFals({ cors: err('TypeError'), nocors: err('TypeError') });
  assert.equal(await S.prova('https://x/s', { fetch, audio: async () => 'ok' }), 'ko');
});

test('sin CORS pero contesta: decide el elemento de audio', async () => {
  const fetch = fetchFals({ cors: err('TypeError'), nocors: { type: 'opaque' } });
  assert.equal(await S.prova('https://x/s', { fetch, audio: async () => 'ok' }), 'ok');
  assert.equal(await S.prova('https://x/s', { fetch, audio: async () => 'ko' }), 'ko');
  assert.equal(await S.prova('https://x/s', { fetch, audio: async () => 'dubte' }), 'dubte');
  assert.equal(await S.prova('https://x/s', { fetch }), 'dubte');
});

test('la prueba con <audio>: canplay suena, error no, nada es duda', async () => {
  function audioFals(quin) {
    const ev = {};
    const a = {
      muted: false, preload: '', src: '',
      addEventListener: (n, f) => { ev[n] = f; },
      removeAttribute: () => { a.src = ''; }, load: () => { if (a.src && quin) setTimeout(() => ev[quin] && ev[quin](), 1); }
    };
    return a;
  }
  assert.equal(await S.provaAmbAudio(() => audioFals('canplay'), 200)('https://x/s'), 'ok');
  assert.equal(await S.provaAmbAudio(() => audioFals('error'), 200)('https://x/s'), 'ko');
  assert.equal(await S.provaAmbAudio(() => audioFals(null), 30)('https://x/s'), 'dubte');
});

// ---------- Cua ----------

const espera = ms => new Promise(r => setTimeout(r, ms));
/** Fins que passi (2 s com a molt), i una mica més per si en vingués de sobres: amb l'ordinador carregat, un temps fix no arribava. */
const fins = async cond => { for (let i = 0; i < 200 && !cond(); i++) await espera(10); await espera(15); };

test('la cola no pasa de la concurrencia y lo prueba todo una vez', async () => {
  let ara = 0, maxim = 0;
  const fets = [];
  const cua = S.creaCua({
    concurrencia: 2,
    prova: async it => { ara++; maxim = Math.max(maxim, ara); await espera(5); ara--; return 'ok'; },
    enResultat: (it, r) => fets.push(it.clau + ':' + r)
  });
  cua.posa([{ clau: 'a' }, { clau: 'b' }, { clau: 'c' }, { clau: 'a' }]);
  await fins(() => fets.length >= 3);
  assert.equal(maxim, 2);
  assert.deepEqual(fets.sort(), ['a:ok', 'b:ok', 'c:ok']);
});

test('las de delante pasan primero', async () => {
  const ordre = [];
  const cua = S.creaCua({ concurrencia: 1, prova: async it => { ordre.push(it.clau); await espera(2); return 'ok'; }, enResultat: () => {} });
  cua.posa([{ clau: 'a' }, { clau: 'b' }, { clau: 'c' }]);
  cua.posa([{ clau: 'fav' }], true);
  await fins(() => ordre.length >= 4);
  assert.deepEqual(ordre, ['a', 'fav', 'b', 'c']);
});

test('seis caídas seguidas sin red: no se apunta ninguna y la cola se para', async () => {
  const fets = [];
  let caiguda = 0;
  const cua = S.creaCua({
    concurrencia: 3, prova: async () => 'ko', control: async () => false,
    enResultat: (it, r) => fets.push(r), enXarxaCaiguda: () => caiguda++
  });
  cua.posa(Array.from({ length: 12 }, (_, i) => ({ clau: 'k' + i })));
  await fins(() => caiguda);
  assert.deepEqual(fets, []);
  assert.equal(caiguda, 1);
});

test('seis caídas seguidas con red: son caídas de verdad', async () => {
  const fets = [];
  const cua = S.creaCua({ concurrencia: 3, prova: async () => 'ko', control: async () => true, enResultat: (it, r) => fets.push(r) });
  cua.posa(Array.from({ length: 7 }, (_, i) => ({ clau: 'k' + i })));
  await fins(() => fets.length >= 7);
  assert.equal(fets.length, 7);
  assert.ok(fets.every(r => r === 'ko'));
});

test('una caída suelta entre emisoras que suenan se apunta', async () => {
  const fets = [];
  const cua = S.creaCua({ concurrencia: 1, prova: async it => (it.clau === 'b' ? 'ko' : 'ok'), control: async () => false, enResultat: (it, r) => fets.push(it.clau + ':' + r) });
  cua.posa([{ clau: 'a' }, { clau: 'b' }, { clau: 'c' }]);
  await fins(() => fets.length >= 3);
  assert.deepEqual(fets.sort(), ['a:ok', 'b:ko', 'c:ok']);
});

test('parar la cola deja las pendientes sin probar', async () => {
  const fets = [];
  const cua = S.creaCua({ concurrencia: 1, prova: async () => { await espera(5); return 'ok'; }, enResultat: (it) => fets.push(it.clau) });
  cua.posa([{ clau: 'a' }, { clau: 'b' }, { clau: 'c' }]);
  cua.atura();
  await espera(30);
  assert.ok(fets.length <= 1);
});

// ---------- Podcasts: els episodis d'Apple ----------

test('episodios de Apple: solo los que tienen audio, del más nuevo al más viejo', () => {
  const json = { results: [
    { wrapperType: 'track', kind: 'podcast', collectionName: 'El podcast' },
    { wrapperType: 'podcastEpisode', trackName: 'Vell', releaseDate: '2026-11-01T10:00:00Z', trackTimeMillis: 65000, episodeUrl: 'https://a/1.mp3' },
    { wrapperType: 'podcastEpisode', trackName: 'Nou', releaseDate: '2026-12-03T18:15:00Z', trackTimeMillis: 4646000, episodeUrl: 'https://a/2.mp3' },
    { wrapperType: 'podcastEpisode', trackName: 'Sense àudio', releaseDate: '2026-12-04T00:00:00Z' }
  ] };
  assert.deepEqual(S.episodisApple(json), [
    { title: 'Nou', date: '2026-12-03T18:15:00Z', dur: '1:17:26', url: 'https://a/2.mp3' },
    { title: 'Vell', date: '2026-11-01T10:00:00Z', dur: '1:05', url: 'https://a/1.mp3' }
  ]);
  assert.deepEqual(S.episodisApple(null), []);
});

// ---------- HLS: quin motor ----------

test('HLS en Chrome: primero hls.js (el "quizá" nativo de Chrome falla), luego el nativo', () => {
  const chrome = { natiu: true, hlsJs: true, apple: false, airplay: false };
  assert.equal(S.motorHls({ ...chrome, mode: 0 }), 'hlsjs');
  assert.equal(S.motorHls({ ...chrome, mode: 1 }), 'natiu');
});

test('HLS en Firefox: hls.js en los dos intentos', () => {
  const ff = { natiu: false, hlsJs: true, apple: false, airplay: false };
  assert.equal(S.motorHls({ ...ff, mode: 0 }), 'hlsjs');
  assert.equal(S.motorHls({ ...ff, mode: 1 }), 'hlsjs');
});

test('HLS en Safari e iPhone: el nativo, como siempre (con CORS y luego sin)', () => {
  assert.equal(S.motorHls({ natiu: true, hlsJs: true, apple: true, airplay: false, mode: 0 }), 'natiu');
  assert.equal(S.motorHls({ natiu: true, hlsJs: true, apple: true, airplay: false, mode: 1 }), 'natiu');
  assert.equal(S.motorHls({ natiu: true, hlsJs: false, apple: true, airplay: false, mode: 1 }), 'natiu');
});

test('HLS con AirPlay: solo el nativo sale por el altavoz', () => {
  assert.equal(S.motorHls({ natiu: true, hlsJs: true, apple: false, airplay: true, mode: 0 }), 'natiu');
  assert.equal(S.motorHls({ natiu: true, hlsJs: true, apple: true, airplay: true, mode: 1 }), 'natiu');
});

// Al Mac, Safari sona StreamTheWorld des de la nostra baixada (MediaSource):
// així l'equalitzador analitza exactament el que sona (sincro.js).
const mac = { url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40_CAT_SC',
              apple: true, mac: true, mse: true, mode: 0, airplay: false };

test('StreamTheWorld en Safari del Mac suena desde nuestra descarga', () => {
  assert.equal(S.fluxPropi(mac), true);
  assert.equal(S.fluxPropi({ ...mac, url: 'https://27873.live.streamtheworld.com/LOS40_CAT_SC' }), true);
  assert.equal(S.fluxPropi({ ...mac, url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/CADENADIAL.mp3' }), true);
});

test('fuera de eso, el reproductor de siempre', () => {
  assert.equal(S.fluxPropi({ ...mac, mac: false }), false, "a l'iPhone i l'iPad, el natiu (pantalla bloquejada)");
  assert.equal(S.fluxPropi({ ...mac, apple: false }), false, 'Chrome analitza el seu reproductor');
  assert.equal(S.fluxPropi({ ...mac, mse: false }), false);
  assert.equal(S.fluxPropi({ ...mac, mode: 1 }), false, 'el segon intent és el natiu');
  assert.equal(S.fluxPropi({ ...mac, airplay: true }), false, 'AirPlay només surt del natiu');
  assert.equal(S.fluxPropi({ ...mac, url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40AAC.m3u8?tdsdk=js-2.9' }), false, "l'HLS ja va bé");
});

test('les altres emissores MP3/AAC també: la Web Audio de Safari espetega', () => {
  assert.equal(S.fluxPropi({ ...mac, url: 'https://dhits.frilab.com:8443/dhits' }), true);
  assert.equal(S.fluxPropi({ ...mac, url: 'https://icecast.example.cat/radio.mp3' }), true);
  assert.equal(S.fluxPropi({ ...mac, url: 'https://icecast.example.cat/radio.aac?x=1' }), true);
});

test('el que no és un directe MP3/AAC es queda amb el reproductor', () => {
  for (const u of ['https://x.cat/llista.m3u', 'https://x.cat/llista.pls', 'https://x.cat/so.ogg', 'https://x.cat/so.opus?a=1',
                   'https://x.cat/so.flac', 'https://x.cat/so.oga', 'https://x.cat/l.xspf', 'ftp://x.cat/so.mp3', ''])
    assert.equal(S.fluxPropi({ ...mac, url: u }), false, u);
  assert.equal(S.fluxPropi({ ...mac, url: 'https://dhits.frilab.com:8443/dhits', vetat: true }), false, 'ja ha fallat per aquest camí');
});

test('formatPropi: només el que el MediaSource sap sonar', () => {
  for (const t of ['audio/mpeg', 'audio/mp3', 'audio/x-mpeg', 'audio/aac', 'audio/aacp', 'audio/x-aac', 'application/octet-stream', '', 'audio/mpeg; charset=x'])
    assert.equal(S.formatPropi(t), true, t);
  for (const t of ['application/ogg', 'audio/ogg', 'audio/opus', 'audio/flac', 'audio/x-mpegurl', 'audio/x-scpls', 'text/html', 'audio/mp4', 'audio/webm', 'audio/wav'])
    assert.equal(S.formatPropi(t), false, t);
});

test('hlsPropi: el HLS en Safari del Mac suena con hls.js (menos StreamTheWorld, que ya cuadra con el nativo)', () => {
  const m = { url: 'https://directes-radio-int.3catdirectes.cat/live-content/catalunya-informacio-hls/master.m3u8', apple: true, mac: true, mse: true, hlsJs: true, mode: 0, airplay: false };
  assert.equal(S.hlsPropi(m), true);
  assert.equal(S.hlsPropi({ ...m, url: 'https://x.cat/radio/playlist.m3u8?token=1' }), true);
  assert.equal(S.hlsPropi({ ...m, url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40AAC.m3u8' }), false);
  assert.equal(S.hlsPropi({ ...m, url: 'https://x.cat/radio.mp3' }), false, 'no és HLS');
  assert.equal(S.hlsPropi({ ...m, mac: false }), false, "a l'iPhone, el natiu (pantalla bloquejada)");
  assert.equal(S.hlsPropi({ ...m, apple: false }), false, 'Chrome ja ho fa amb hls.js i la Web Audio');
  assert.equal(S.hlsPropi({ ...m, mse: false }), false);
  assert.equal(S.hlsPropi({ ...m, hlsJs: false }), false);
  assert.equal(S.hlsPropi({ ...m, mode: 1 }), false, 'el segon intent és el natiu');
  assert.equal(S.hlsPropi({ ...m, airplay: true }), false, 'AirPlay només surt del natiu');
});
