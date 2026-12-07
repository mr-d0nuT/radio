import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const Sincro = createRequire(import.meta.url)('../sincro.js');

// ---------- Trossos de prova ----------

// Fotograma ADTS (AAC) de `len` bytes, 44,1 kHz, estèreo.
function adts(len = 300, srIdx = 4) {
  const f = new Uint8Array(len).fill(0x11);
  f[0] = 0xFF; f[1] = 0xF1; f[2] = (1 << 6) | (srIdx << 2); f[3] = (2 << 6) | ((len >> 11) & 3);
  f[4] = (len >> 3) & 0xFF; f[5] = ((len & 7) << 5) | 0x1F; f[6] = 0xFC;
  return f;
}
// Fotograma MP3 (MPEG-1 capa III, 128 kbps, 44,1 kHz): 417 bytes.
function mp3() {
  const f = new Uint8Array(417).fill(0x22);
  f[0] = 0xFF; f[1] = 0xFB; f[2] = 0x90; f[3] = 0x64;
  return f;
}
const junta = (...ps) => { const n = ps.reduce((s, p) => s + p.length, 0); const o = new Uint8Array(n); let i = 0; for (const p of ps) { o.set(p, i); i += p.length; } return o; };
const repeteix = (fer, n) => junta(...Array.from({ length: n }, fer));

// ---------- Quin format és ----------

test('un MP3 es reconoce como MP3 aunque su cabecera se parezca a la de AAC', () => {
  // FF FB: abans es prenia per AAC i s'analitzava a trossos de dos segons.
  assert.equal(Sincro.formatDelFlux('', repeteix(mp3, 4)), 'mp3');
  assert.equal(Sincro.formatDelFlux('audio/mpeg', repeteix(mp3, 4)), 'mp3');
});

test('manda lo que dicen los bytes, no la etiqueta del servidor', () => {
  assert.equal(Sincro.formatDelFlux('audio/mpeg', repeteix(() => adts(), 4)), 'aac');
  assert.equal(Sincro.formatDelFlux('audio/aacp', repeteix(mp3, 4)), 'mp3');
  assert.equal(Sincro.formatDelFlux('', junta(new Uint8Array([1, 2, 0xFF, 0xF1, 9]), repeteix(() => adts(), 4))), 'aac');
});

test('si aún no se ve claro espera, y con muchos bytes dudosos se fía de la etiqueta', () => {
  assert.equal(Sincro.formatDelFlux('audio/aac', new Uint8Array(100)), null);
  assert.equal(Sincro.formatDelFlux('audio/aac', new Uint8Array(20000)), 'aac');
  assert.equal(Sincro.formatDelFlux('', new Uint8Array(20000)), 'mp3');
});

// ---------- Tallar l'AAC a trossos per durada ----------

test('el AAC se corta en fotogramas enteros cuando hay medio segundo, y dice cuánto dura', () => {
  const n = 30, mig = Math.ceil(0.5 * 44100 / 1024);            // 22 fotogrames
  const bytes = junta(new Uint8Array([7, 7, 0xFF, 0xF1, 3]), repeteix(() => adts(), n));
  const r = Sincro.tallaAdts(bytes, 0.5);
  assert.equal(r.tros.length, mig * 300);
  assert.equal(r.tros[0], 0xFF);
  assert.ok(Math.abs(r.durada - mig * 1024 / 44100) < 1e-9);
  assert.equal(r.resta.length, (n - mig) * 300);
  assert.equal(r.resta[0], 0xFF);
});

test('con poco AAC no corta nada y guarda lo que hay desde el primer fotograma', () => {
  const r = Sincro.tallaAdts(junta(new Uint8Array([5, 5, 5]), repeteix(() => adts(), 5)), 0.5);
  assert.equal(r.tros, null);
  assert.equal(r.resta.length, 5 * 300);
  assert.equal(r.resta[0], 0xFF);
});

test('si en medio del AAC hay basura, corta lo bueno de antes y luego se recupera (no se queda atascado)', () => {
  const brossa = new Uint8Array(50).fill(0x33);
  const bytes = junta(repeteix(() => adts(), 5), brossa, repeteix(() => adts(), 30));
  const r1 = Sincro.tallaAdts(bytes, 0.5);
  assert.equal(r1.tros.length, 5 * 300, 'els cinc d\'abans de la brossa');
  assert.ok(Math.abs(r1.durada - 5 * 1024 / 44100) < 1e-9);
  const r2 = Sincro.tallaAdts(r1.resta, 0.5);
  assert.equal(r2.tros[0], 0xFF);
  assert.equal(r2.tros.length, 22 * 300, 'i després continua amb els bons');
});

test('al final de un segmento HLS, lo que queda también sale aunque no llegue a medio segundo', () => {
  // Un segment no continua: si s'esperés més so, cada deu segons es
  // perdria el darrer mig segon i les barres s'aturarien.
  const r = Sincro.tallaAdts(repeteix(() => adts(), 5), 0.5, true);
  assert.equal(r.tros.length, 5 * 300);
  assert.ok(Math.abs(r.durada - 5 * 1024 / 44100) < 1e-9);
  assert.equal(r.resta.length, 0);
  assert.equal(Sincro.tallaAdts(new Uint8Array(0), 0.5, true).tros, null, 'sense res, res');
  assert.equal(Sincro.tallaAdts(repeteix(() => adts(), 5), 0.5).tros, null, 'en directe sí que s\'espera');
});

test('el AAC a 22 kHz (HE-AAC) cuenta el doble por fotograma', () => {
  const r = Sincro.tallaAdts(repeteix(() => adts(300, 7), 30), 0.5);
  assert.ok(Math.abs(r.durada - 11 * 1024 / 22050) < 1e-9, `durada ${r.durada}`);
});

// ---------- On cau el nostre so respecte del reproductor ----------

test('el desfase sale de cuándo se conectó cada uno: el reproductor al tener los datos de la emisora y nosotros al pedirla', () => {
  // A Safari, loadedmetadata arriba just quan obre la connexió que sona
  // (loadstart pot anar un segon abans). Mesurat amb el seu motor.
  assert.equal(Sincro.desfaseInicial({ iniciReproductor: 1000, peticio: 2500 }), 1.5);
  assert.equal(Sincro.desfaseInicial({ iniciReproductor: 3000, peticio: 2500 }), -0.5);
  assert.equal(Sincro.desfaseInicial({ iniciReproductor: null, peticio: 2500 }), null);
  assert.equal(Sincro.desfaseInicial({ iniciReproductor: undefined, peticio: 2500 }), null);
});

test('en Safari se adelanta lo que su sonido va por delante de su currentTime', () => {
  // Mesurat contra el seu propi analitzador: el so surt 84 ms abans del que
  // diu currentTime, i l'anàlisi en suma uns 40; es veia 123 ms tard.
  assert.equal(Sincro.AVANC_APPLE, 0.12);
  assert.ok(Math.abs(Sincro.desfaseInicial({ iniciReproductor: 1000, peticio: 2500, avanc: Sincro.AVANC_APPLE }) - 1.38) < 1e-9);
});

test('la página aplica ese adelanto solo en Safari y el iPhone', () => {
  assert.match(cos('programaApart'), /avanc: esApple \? Sincro\.AVANC_APPLE : 0/);
});

test('ya no hay límite con lo que el reproductor dice tener guardado: en AAC Safari se lo inventa', () => {
  assert.equal(Sincro.corregeixDesfase, undefined);
});

test('cada trozo suena cuando el reproductor llega a él', () => {
  // Tros que comença al segon 2 del nostre flux; el reproductor va 1,5 s per darrere.
  assert.deepEqual(Sincro.quanSona({ tau: 2, dur: 0.5, D: 1.5, ct: 3, ara: 10 }), { quan: 10.5, offset: 0, fi: 11 });
});

test('si el trozo ya ha empezado a sonar se programa desde donde va', () => {
  const r = Sincro.quanSona({ tau: 0, dur: 0.5, D: 1, ct: 1.2, ara: 10 });
  assert.equal(r.quan, 10);
  assert.ok(Math.abs(r.offset - 0.2) < 1e-9);
  assert.ok(Math.abs(r.fi - 10.3) < 1e-9);
  assert.equal(Sincro.quanSona({ tau: 0, dur: 0.1, D: 1, ct: 1.2, ara: 10 }), null, 'ja ha passat sencer');
});

test('trozos seguidos no dejan agujeros por un temblor pequeño del reproductor', () => {
  assert.equal(Sincro.quanSona({ tau: 2, dur: 0.5, D: 1.5, ct: 3, ara: 10, seguent: 10.52 }).quan, 10.52);
  assert.equal(Sincro.quanSona({ tau: 2, dur: 0.5, D: 1.5, ct: 3, ara: 10, seguent: 10.9 }).quan, 10.5, 'un salt gran sí que es corregeix');
});

test('a velocidad doble el trozo llega antes y dura la mitad', () => {
  assert.deepEqual(Sincro.quanSona({ tau: 2, dur: 0.5, D: 1.5, ct: 2.5, ara: 10, rate: 2 }), { quan: 10.5, offset: 0, fi: 10.75 });
});

// ---------- HLS (StreamTheWorld a Safari) ----------

const LLISTA = '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:10\n#EXT-X-MEDIA-SEQUENCE:3\n'
  + '#EXTINF:9.98458,Paulina Rubio - Ni una sola palabra\n3.aac\n#EXTINF:9.93800,\n4.aac\n';
const BASE = 'https://1.live.streamtheworld.com/LOS40_CLASSICAAC/HLS/abc/0/playlist.m3u8';

test('una lista HLS: cada segmento con su número, su duración y su dirección entera', () => {
  const l = Sincro.llegeixLlista(LLISTA, BASE);
  assert.deepEqual(l.variants, []);
  assert.deepEqual(l.segs, [
    { seq: 3, dur: 9.98458, uri: 'https://1.live.streamtheworld.com/LOS40_CLASSICAAC/HLS/abc/0/3.aac' },
    { seq: 4, dur: 9.938, uri: 'https://1.live.streamtheworld.com/LOS40_CLASSICAAC/HLS/abc/0/4.aac' }]);
  assert.equal(l.objectiu, 10);
});

test('una lista maestra da las variantes, y lo que no es HLS no es nada', () => {
  const m = '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-STREAM-INF:BANDWIDTH=56000,CODECS="mp4a.40.5"\nhttps://2.live.streamtheworld.com:443/X/HLS/s1/0/playlist.m3u8\n';
  const l = Sincro.llegeixLlista(m, 'https://playerservices.streamtheworld.com/api/livestream-redirect/X.m3u8');
  assert.deepEqual(l.variants, ['https://2.live.streamtheworld.com/X/HLS/s1/0/playlist.m3u8']);
  assert.deepEqual(l.segs, []);
  assert.equal(Sincro.llegeixLlista('<html>410 Gone</html>', BASE), null);
  assert.equal(Sincro.llegeixLlista('', BASE), null);
});

// Etiqueta ID3 (v2.4) amb el PRIV d'Apple que diu el PTS del segment.
function id3(pts) {
  const owner = new TextEncoder().encode('com.apple.streaming.transportStreamTimestamp\0');
  const dades = new Uint8Array(8);
  dades[3] = Math.floor(pts / 2 ** 32) & 1;
  new DataView(dades.buffer).setUint32(4, pts % 2 ** 32);
  const cos = junta(new TextEncoder().encode('PRIV'), new Uint8Array([0, 0, 0, owner.length + 8, 0, 0]), owner, dades,
    new TextEncoder().encode('TIT2'), new Uint8Array([0, 0, 0, 3, 0, 0, 3, 0x41, 0x42]));
  const n = cos.length;
  return junta(new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, (n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127]), cos);
}

test('cada segmento dice al principio, en su ID3, en qué punto del reloj del reproductor empieza', () => {
  const r = Sincro.treuId3(junta(id3(1797224), repeteix(() => adts(), 3)));
  assert.ok(Math.abs(r.pts - 1797224 / 90000) < 1e-9, `pts ${r.pts}`);
  assert.equal(r.cos.length, 900);
  assert.equal(r.cos[0], 0xFF);
  // 33 bits: el bit de dalt també compta.
  assert.ok(Math.abs(Sincro.treuId3(id3(2 ** 32 + 90000)).pts - (2 ** 32 + 90000) / 90000) < 1e-9);
});

test('sin ID3 no hay PTS, y el sonido queda igual', () => {
  const b = repeteix(() => adts(), 2);
  const r = Sincro.treuId3(b);
  assert.equal(r.pts, null);
  assert.equal(r.cos.length, b.length);
});

test('el ancla sale de la mayoría: cuando la lista cambia, el reproductor tarda un poco y una lectura sale un segmento desviada', () => {
  // Mesurat a WebKit: PTS del primer segment de la nostra llista − on comença
  // el que el reproductor deixa buscar. 19,97 s sempre, menys un instant a
  // cada canvi de llista, que surt un segment (9,98 s) més.
  assert.ok(Math.abs(Sincro.ancoraHls([19.969, 19.974, 29.954, 19.968, 19.973]) - 19.971) < 0.003);
  assert.equal(Sincro.ancoraHls([19.969]), null, 'una lectura sola encara no és prou');
  assert.equal(Sincro.ancoraHls([19.969, 29.954]), null, 'empat: no se sap');
  assert.equal(Sincro.ancoraHls([19.969, 29.954], 19.97), 19.97, 'si no és clar, es manté la que hi havia');
  assert.equal(Sincro.ancoraHls([], 19.97), 19.97);
});

// ---------- A la pàgina ----------

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function cos(nom) {
  const i = html.indexOf(`function ${nom}(`);
  assert.ok(i > 0, `falta ${nom}`);
  return html.slice(i, html.indexOf('\n        }\n', i) + 10);
}

test('sincro.js se carga antes del código de la página', () => {
  const s = html.indexOf('<script src="sincro.js"></script>');
  assert.ok(s > 0 && s < html.indexOf('<script>\n'));
});

test('el análisis aparte coloca cada trozo según el reproductor, no según lo que tiene guardado', () => {
  const a = cos('analitzaApart');
  assert.match(a, /Sincro\.formatDelFlux\(/);
  assert.match(a, /Sincro\.tallaAdts\(/);
  assert.doesNotMatch(a, /endarreriment\(\)/);
  assert.match(cos('programaApart'), /Sincro\.quanSona\(/);
});

test('cada motor marca su conexión con un aviso distinto: Safari con loadedmetadata, los demás con loadstart', () => {
  // Safari: loadstart pot anar un segon abans de la connexió que sona.
  // Chrome amb AAC: loadedmetadata arriba dos segons després (llegeix abans).
  assert.equal(Sincro.iniciReproductor({ apple: true, loadstart: 100, loadedmetadata: 900 }), 900);
  assert.equal(Sincro.iniciReproductor({ apple: false, loadstart: 100, loadedmetadata: 900 }), 100);
  assert.equal(Sincro.iniciReproductor({ apple: true, loadstart: 100, loadedmetadata: null }), null, 'Safari espera les metadades');
});

test('el reproductor apunta los dos avisos de cada conexión, y la página elige con Sincro', () => {
  assert.match(html, /addEventListener\('loadstart'[^\n]*iniciCarrega/);
  assert.match(html, /addEventListener\('loadedmetadata'[^\n]*metaCarrega/);
  assert.match(cos('programaApart'), /Sincro\.iniciReproductor\(/);
});

test('si el reproductor aún no tiene los datos, el desfase se calcula cuando lleguen', () => {
  const p = cos('programaApart');
  assert.match(p, /Sincro\.desfaseInicial\(/);
});

test('en Apple, StreamTheWorld se prueba primero en HLS', () => {
  const c = cos('streamCandidates');
  assert.match(c, /esApple/);
  assert.match(c, /Salut\.hlsStw\(/);
});

test('la sesión HLS de StreamTheWorld la abre la página y el reproductor suena la misma que se analiza', () => {
  // Cada sessió de Triton té el seu propi rellotge: si l'anàlisi n'obrís una
  // altra, no hi hauria manera de saber on és el reproductor.
  const l = cos('loadCandidate');
  assert.match(l, /Sincro\.llegeixLlista\(/);
  assert.match(l, /\.variants\[0\]/);
});

test('el análisis aparte de una lista HLS va por segmentos y se ancla al reproductor', () => {
  assert.match(cos('analitzaApart'), /analitzaHls\(/);
  const h = cos('analitzaHls');
  for (const f of ['llegeixLlista', 'treuId3', 'ancoraHls', 'tallaAdts']) assert.match(h, new RegExp('Sincro\\.' + f + '\\('));
  assert.match(h, /seekable\.start\(0\)/);
  // Una llista mestra (no és la que sona) no es pot ancorar: no s'hi insisteix.
  assert.match(h, /apartInutil =/);
});

// ---------- Flux que el servidor talla (StreamTheWorld) ----------
//
// Triton dona 32 KB al navegador i tanca; si se li demana la resta amb Range,
// continua (206) i ja no talla. És el que fa el reproductor de Safari, i el
// que ha de fer l'anàlisi a part perquè l'equalitzador segueixi la música.

/** Una resposta falsa que dona aquests trossos i s'acaba. */
function resposta(trossos, { status = 200, url = 'https://1.live.exemple/PUNT' } = {}) {
  const cua = trossos.map(t => new Uint8Array(t));
  const lector = { cancel: async () => { lector.cancelat = true; },
                   read: async () => (cua.length ? { done: false, value: cua.shift() } : { done: true }) };
  return { status, url, body: { getReader: () => lector }, lector };
}

async function llegeixTot(l) {
  const out = [];
  for (;;) { const { done, value } = await l.read(); if (done) return out; out.push(...value); }
}

test('si el servidor corta el flujo, se retoma donde iba con Range', async () => {
  const demanats = [];
  const seguents = [resposta([[3, 4]], { status: 206 }), resposta([[5]], { status: 206 })];
  const l = Sincro.lectorAmbRepresa(resposta([[1], [2]]), async (url, des) => { demanats.push([url, des]); return seguents.shift() || resposta([], { status: 206 }); });
  assert.deepEqual(await llegeixTot(l), [1, 2, 3, 4, 5]);
  // Sempre al mateix servidor, i des del primer byte que encara no teníem.
  assert.deepEqual(demanats.slice(0, 2), [['https://1.live.exemple/PUNT', 2], ['https://1.live.exemple/PUNT', 4]]);
  // Una represa que no porta res vol dir que el servidor ja no en dona més: prou.
  assert.equal(demanats.length, 3);
});

test('no se retoma si el servidor no hace caso del Range, si falla o si aún no había llegado nada', async () => {
  // Un 200 seria el flux des del principi, enganxat a continuació: no.
  assert.deepEqual(await llegeixTot(Sincro.lectorAmbRepresa(resposta([[1]]), async () => resposta([[9]], { status: 200 }))), [1]);
  assert.deepEqual(await llegeixTot(Sincro.lectorAmbRepresa(resposta([[1]]), async () => { throw new Error('xarxa'); })), [1]);
  let cridat = false;
  assert.deepEqual(await llegeixTot(Sincro.lectorAmbRepresa(resposta([]), async () => { cridat = true; return resposta([[9]], { status: 206 }); })), []);
  assert.equal(cridat, false);
});

test('las reanudaciones tienen tope, y cancelar corta la que está en curso', async () => {
  let n = 0;
  const l = Sincro.lectorAmbRepresa(resposta([[1]]), async () => { n++; return resposta([[1]], { status: 206 }); }, { maxRepreses: 3 });
  assert.equal((await llegeixTot(l)).length, 4);
  assert.equal(n, 3);

  const segona = resposta([[2], [3]], { status: 206 });
  const c = Sincro.lectorAmbRepresa(resposta([[1]]), async () => segona);
  await c.read(); await c.read();
  await c.cancel();
  assert.equal(segona.lector.cancelat, true);
});

// Triton no continua on ho havia deixat: el 206 torna a començar uns
// segons enrere, i aquell tros ja el teníem (mateix servidor, mateixos
// bytes). Enganxat tal qual, l'anàlisi feia un salt enrere que el
// reproductor no fa, i l'equalitzador anava 1,6 s tard (mesurat).
test('al retomar, el trozo repetido se descarta y el flujo sigue sin salto', async () => {
  const l = Sincro.lectorAmbRepresa(resposta([[1, 2, 3, 4], [5, 6, 7, 8]]),
    async () => resposta([[5, 6], [7, 8, 9, 10], [11]], { status: 206 }), { minCoincidencia: 3, maxRepreses: 1 });
  assert.deepEqual(await llegeixTot(l), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
});

test('si la reanudación no repite nada, entra entera; y si es más corta que la muestra, no se busca', async () => {
  const nova = () => Sincro.lectorAmbRepresa(resposta([[1, 2, 3, 4]]),
    async () => resposta([[9, 10, 11, 12]], { status: 206 }), { minCoincidencia: 3, maxRepreses: 1 });
  assert.deepEqual(await llegeixTot(nova()), [1, 2, 3, 4, 9, 10, 11, 12]);
  const curta = Sincro.lectorAmbRepresa(resposta([[1, 2, 3, 4]]),
    async () => resposta([[3, 4]], { status: 206 }), { minCoincidencia: 3, maxRepreses: 1 });
  assert.deepEqual(await llegeixTot(curta), [1, 2, 3, 4, 3, 4]);
});

test('el trozo repetido puede ser más largo que lo primero que llega de la reanudación', async () => {
  const l = Sincro.lectorAmbRepresa(resposta([[1, 2, 3, 4, 5, 6, 7, 8]]),
    async () => resposta([[3, 4, 5], [6, 7], [8, 9]], { status: 206 }), { minCoincidencia: 3, maxRepreses: 1 });
  assert.deepEqual(await llegeixTot(l), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('el análisis aparte de un flujo lo retoma con Range cuando el servidor lo corta', () => {
  const a = cos('analitzaApart');
  assert.match(a, /Sincro\.lectorAmbRepresa\(/);
  assert.match(a, /Range: 'bytes=' \+/);
});

// ---------- Que Safari soni el que analitzem (MediaSource) ----------
//
// Amb Triton, cada connexió comença en un punt del directe que no es pot
// saber des de fora (a blocs d'un segon, i sovint en servidors diferents):
// el reproductor i l'anàlisi, cadascun amb la seva baixada, es duien entre
// 0 i 1 s, i a Safari no hi ha manera de mirar què sona. Al Mac, el
// reproductor sona la nostra baixada (MediaSource) i l'anàlisi llegeix els
// mateixos bytes, cadascun amb el seu segon: el desfase és zero per força.

const F = 1152 / 44100;   // un fotograma MP3 (mp3(): 417 bytes, 44,1 kHz)
const prop = (a, b) => Math.abs(a - b) < 1e-9;

test('el MP3 se corta en fotogramas enteros cuando hay un cuarto de segundo, y dice cuánto dura', () => {
  const bytes = junta(new Uint8Array([7, 7, 0xFF, 0xFB, 3]), repeteix(mp3, 30));
  const r = Sincro.tallaMp3(bytes, 0.25);
  assert.equal(r.tros.length, 10 * 417);
  assert.equal(r.tros[0], 0xFF);
  assert.ok(prop(r.durada, 10 * F), `durada ${r.durada}`);
  assert.equal(r.resta.length, 20 * 417);
  assert.equal(r.resta[0], 0xFF);
});

test('con poco MP3 no corta, guarda desde el primer fotograma, y al final sale lo que haya', () => {
  const r = Sincro.tallaMp3(junta(new Uint8Array([5, 5, 5]), repeteix(mp3, 5)), 0.25);
  assert.equal(r.tros, null);
  assert.equal(r.resta.length, 5 * 417);
  const f = Sincro.tallaMp3(junta(repeteix(mp3, 5), mp3().slice(0, 100)), 0.25, true);
  assert.equal(f.tros.length, 5 * 417, 'el fotograma a mitges no és so');
  assert.ok(prop(f.durada, 5 * F));
  assert.equal(Sincro.tallaMp3(new Uint8Array(0), 0.25, true).tros, null);
});

test('si en medio del MP3 hay basura, corta lo bueno de antes y luego se recupera', () => {
  const bytes = junta(repeteix(mp3, 5), new Uint8Array(50).fill(0x33), repeteix(mp3, 30));
  const r1 = Sincro.tallaMp3(bytes, 0.25);
  assert.equal(r1.tros.length, 5 * 417);
  const r2 = Sincro.tallaMp3(r1.resta, 0.25);
  assert.equal(r2.tros[0], 0xFF);
  assert.equal(r2.tros.length, 10 * 417);
});

test('el repartidor corta el flujo en trozos con su segundo, y quien llega tarde empieza por lo que aún no ha sonado', async () => {
  const r = Sincro.repartidor({ minSegons: 0.25 });
  const nous = r.posa(repeteix(mp3, 25), 'audio/mpeg');
  assert.equal(r.format, 'mp3');
  assert.deepEqual(nous.map(t => t.bytes.length), [10 * 417, 10 * 417]);
  assert.ok(prop(nous[0].tau, 0) && prop(nous[1].tau, 10 * F));
  assert.ok(prop(r.tau, 20 * F), 'els cinc que sobren esperen');
  r.posa(repeteix(mp3, 10), 'audio/mpeg');
  const l = r.lector(15 * F);
  assert.ok(prop(l.inici, 10 * F), 'des del tros que sona a 15F');
  const a = await l.read(), b = await l.read();
  assert.ok(prop(a.tau, 10 * F) && prop(b.tau, 20 * F));
  assert.equal(a.value.length, 10 * 417);
});

test('lo que llega después despierta al lector que espera, y al acabar se le dice', async () => {
  const r = Sincro.repartidor({ minSegons: 0.25 });
  const l = r.lector(0);
  assert.equal(l.inici, 0);
  const p = l.read();
  r.posa(repeteix(mp3, 12), '');
  const x = await p;
  assert.equal(x.done, false);
  assert.equal(x.value.length, 10 * 417);
  r.fi();
  const y = await l.read();
  assert.equal(y.value.length, 2 * 417, 'el que quedava surt en acabar');
  assert.equal((await l.read()).done, true);
});

test('cancelar suelta solo a ese lector', async () => {
  const r = Sincro.repartidor({ minSegons: 0.25 });
  const l1 = r.lector(0), l2 = r.lector(0);
  const p1 = l1.read();
  await l1.cancel();
  assert.equal((await p1).done, true);
  r.posa(repeteix(mp3, 10), '');
  assert.equal((await l2.read()).value.length, 10 * 417);
});

test('el repartidor olvida lo que ya ha sonado, y sin formato aún no reparte', () => {
  const r = Sincro.repartidor({ minSegons: 0.25 });
  assert.deepEqual(r.posa(new Uint8Array(100), ''), []);
  assert.equal(r.format, null);
  r.posa(repeteix(mp3, 40), '');
  r.oblida(25 * F);
  assert.ok(prop(r.lector(0).inici, 20 * F));
});

// Un SourceBuffer de mentida: com el de debò, no deixa fer res mentre treballa.
function sbFals({ falla } = {}) {
  const fets = [], escoltes = {};
  const sb = {
    updating: false, fets,
    addEventListener: (n, f) => { (escoltes[n] = escoltes[n] || new Set()).add(f); },
    removeEventListener: (n, f) => { escoltes[n] && escoltes[n].delete(f); },
    feina(nom) {
      if (sb.updating) throw new Error('InvalidStateError');
      if (falla === nom) throw new Error('QuotaExceededError');
      sb.updating = true; fets.push(nom);
      setTimeout(() => { sb.updating = false; [...(escoltes.updateend || [])].forEach(f => f()); }, 1);
    },
    appendBuffer: b => sb.feina('afegeix ' + b.length),
    remove: (a, b) => sb.feina('treu ' + a + '-' + b)
  };
  return sb;
}

test('las piezas van al SourceBuffer de una en una y en orden', async () => {
  const sb = sbFals(), q = Sincro.cuaMse(sb);
  await Promise.all([q.afegeix(new Uint8Array(3)), q.afegeix(new Uint8Array(5)), q.retalla(0, 7)]);
  assert.deepEqual(sb.fets, ['afegeix 3', 'afegeix 5', 'treu 0-7']);
});

test('si el SourceBuffer falla, la cola lo dice y no se queda colgada', async () => {
  const q = Sincro.cuaMse(sbFals({ falla: 'afegeix 3' }));
  await assert.rejects(q.afegeix(new Uint8Array(3)));
  await assert.rejects(q.afegeix(new Uint8Array(4)), 'el que ve darrere tampoc no entra');
});

test('en el Mac, StreamTheWorld suena desde nuestra propia descarga y el análisis lee esos mismos bytes', () => {
  const l = cos('loadCandidate');
  assert.match(l, /Salut\.fluxPropi\(/);
  assert.match(l, /sonaPropi\(/);
  const s = cos('sonaPropi');
  for (const x of [/new MediaSource\(/, /Sincro\.lectorAmbRepresa\(/, /Sincro\.repartidor\(/, /Sincro\.cuaMse\(/, /endOfStream\(/])
    assert.match(s, x);
  const a = cos('analitzaApart');
  assert.match(a, /__propi/);
  assert.match(a, /\.lector\(/);
  assert.match(a, /-Sincro\.AVANC_APPLE/);
});

test('si nuestra descarga no sabe sonar esa emisora, la misma URL vuelve al reproductor de siempre', () => {
  const s = cos('sonaPropi');
  assert.match(s, /Salut\.formatPropi\(/, 'un Ogg o una llista no entren al MediaSource');
  assert.match(s, /tornaAlReproductor\(/);
  const t = cos('tornaAlReproductor');
  assert.match(t, /sensePropi\.add\(/);
  assert.match(t, /loadCandidate\(\)/);
  assert.match(cos('loadCandidate'), /vetat: sensePropi\.has\(url\)/);
});

test('en pausa se deja de bajar, y al volver a darle suena el directo otra vez', () => {
  assert.match(cos('sonaPropi'), /'pause'/);
  const t = cos('togglePlay');
  assert.match(t, /__propi/);
  assert.match(t, /loadCandidate\(\)/);
  // Una baixada vella no ha de quedar viva quan se'n carrega una altra.
  assert.match(cos('loadCandidate'), /aturaPropi\(\)/);
});

test('si suena nuestra descarga, el análisis aparte arranca sin esperar a que el reproductor dé ceros', () => {
  // L'element de la baixada pròpia no va lligat a la Web Audio: el camí
  // directe no diu mai res, ni zeros, i l'anàlisi no arrencava (mesurat).
  const d = cos('drawViz');
  assert.match(d, /audio\.__propi && !audio\.__propi\.aturat/);
  assert.match(d, /propiViu \|\| \(vizMutDes/);
});

test('con nuestra descarga, el contexto de audio se prepara al sonar, aunque se haya puesto con las teclas de música', () => {
  // Sense context no hi ha anàlisi. El mode CORS el crea en sonar
  // (connectAnalyser); la baixada pròpia no hi va lligada i, sense un clic
  // a la pàgina, l'equalitzador no arrencava mai (mesurat).
  assert.match(html, /if \(audioCors\) connectAnalyser\(\);\s*else if \(el\.__propi\) despertaContext\(\);/);
});

test('al tocar AirPlay, si suena nuestra descarga se pasa al reproductor de siempre', () => {
  // Pel MediaSource no surt res per AirPlay. La baixada pròpia no va en mode
  // CORS, i només es recarregava en mode CORS.
  const a = cos('mostraAirPlay');
  assert.match(a, /audio\.__propi/);
  assert.match(a, /candMode = 1/);
});

// ---------- HLS en trossos TS (3CatInfo, RNE, À Punt...) ----------

// Un tros MPEG-TS de prova: PAT, PMT (àudio al PID 0x100, del tipus `tipus`) i
// els PES de l'àudio, partits en paquets de 188 bytes. `pes`: [{ pts, dades }].
function trosTs(pes, { tipus = 0x0F, pidAudio = 0x100, ambAdaptacio = false } = {}) {
  const paquets = [];
  const cc = {};
  const paquet = (pid, inici, cos) => {
    const p = new Uint8Array(188).fill(0xFF);
    p[0] = 0x47; p[1] = (inici ? 0x40 : 0) | (pid >> 8); p[2] = pid & 0xFF;
    cc[pid] = ((cc[pid] ?? -1) + 1) & 15;
    let i = 4;
    const lliure = 184;
    if (cos.length < lliure || ambAdaptacio) {
      // Camp d'adaptació per omplir (o, amb ambAdaptacio, un de 7 bytes amb PCR).
      const omplir = ambAdaptacio ? Math.max(7, lliure - cos.length - 1) : lliure - cos.length - 1;
      p[3] = 0x30 | cc[pid];
      p[4] = omplir;
      if (omplir > 0) p[5] = ambAdaptacio ? 0x10 : 0x00;
      i = 5 + omplir;
    } else p[3] = 0x10 | cc[pid];
    p.set(cos.subarray(0, 188 - i), i);
    paquets.push(p);
    return 188 - i;
  };
  const seccio = (pid, cos) => paquet(pid, true, junta(new Uint8Array([0]), cos));
  // PAT: programa 1 → PMT al PID 0x1000.
  seccio(0, new Uint8Array([0x00, 0xB0, 0x0D, 0x00, 0x01, 0xC1, 0x00, 0x00, 0x00, 0x01, 0xF0, 0x00, 0, 0, 0, 0]));
  // PMT: un sol flux, del tipus i el PID donats.
  seccio(0x1000, new Uint8Array([0x02, 0xB0, 0x12, 0x00, 0x01, 0xC1, 0x00, 0x00, 0xE1, 0x00, 0xF0, 0x00,
    tipus, 0xE0 | (pidAudio >> 8), pidAudio & 0xFF, 0xF0, 0x00, 0, 0, 0, 0]));
  for (const { pts, dades } of pes) {
    const p5 = [((pts / 2 ** 30) & 7) << 1 | 0x21, (pts >> 22) & 0xFF, ((pts >> 15) & 0x7F) << 1 | 1, (pts >> 7) & 0xFF, (pts & 0x7F) << 1 | 1];
    let resta = junta(new Uint8Array([0, 0, 1, 0xC0, 0, 0, 0x80, 0x80, 5, ...p5]), dades);
    let primer = true;
    while (resta.length) { const n = paquet(pidAudio, primer, resta); resta = resta.subarray(n); primer = false; }
  }
  return junta(...paquets);
}

test('un trozo TS da el AAC tal cual y el PTS de su primer PES', () => {
  const so = repeteix(() => adts(), 40);
  const r = Sincro.trosHls(trosTs([{ pts: 900000, dades: so.subarray(0, 6000) }, { pts: 902090, dades: so.subarray(6000) }]));
  assert.equal(r.format, 'aac');
  assert.ok(Math.abs(r.pts - 10) < 1e-9, `pts ${r.pts}`);
  assert.deepEqual([...r.cos], [...so], "l'àudio sencer, en ordre, sense capçaleres");
});

test('con campos de adaptación (PCR) en medio, el sonido sale igual', () => {
  const so = repeteix(() => adts(), 12);
  const r = Sincro.trosHls(trosTs([{ pts: 90000, dades: so }], { ambAdaptacio: true }));
  assert.deepEqual([...r.cos], [...so]);
});

test('el PID del audio sale de la PMT, sea cual sea', () => {
  const so = repeteix(() => adts(), 5);
  assert.deepEqual([...Sincro.trosHls(trosTs([{ pts: 0, dades: so }], { pidAudio: 0x1E1 })).cos], [...so]);
});

test('MP3 dentro de TS también; un TS sin audio que sepamos leer, nada', () => {
  const so = repeteix(mp3, 4);
  const r = Sincro.trosHls(trosTs([{ pts: 0, dades: so }], { tipus: 0x03 }));
  assert.equal(r.format, 'mp3');
  assert.deepEqual([...r.cos], [...so]);
  assert.equal(Sincro.trosHls(trosTs([{ pts: 0, dades: so }], { tipus: 0x1B })), null, 'només vídeo');
});

test('un trozo de audio empaquetado (ID3 + ADTS) también vale', () => {
  const r = Sincro.trosHls(junta(id3(1797224), repeteix(() => adts(), 3)));
  assert.equal(r.format, 'aac');
  assert.equal(r.cos.length, 900);
  assert.ok(Math.abs(r.pts - 1797224 / 90000) < 1e-9);
});

test('el repartidor coloca cada trozo HLS en el segundo que le dice el reproductor', () => {
  const rep = Sincro.repartidor();
  const F = 1024 / 44100;
  const a = rep.posa(repeteix(() => adts(), 43), 'audio/aac', 100);
  assert.ok(Math.abs(a[0].tau - 100) < 1e-9, 'comença on diu');
  assert.ok(Math.abs(rep.tau - (100 + 43 * F)) < 1e-9);
  // El següent, encara que no enganxi del tot (hls.js hi deixa un forat o salta), on diu.
  const b = rep.posa(repeteix(() => adts(), 43), 'audio/aac', 101.5);
  assert.ok(Math.abs(b[0].tau - 101.5) < 1e-9);
  // Sense segon, continua on anava (com un flux).
  const c = rep.posa(repeteix(() => adts(), 43), 'audio/aac');
  assert.ok(Math.abs(c[0].tau - (101.5 + 43 * F)) < 1e-9);
});

test('en Safari del Mac, el HLS (no StreamTheWorld) suena con hls.js y el análisis lee los mismos trozos', () => {
  const l = cos('loadCandidate');
  assert.match(l, /Salut\.hlsPropi\(/);
  assert.match(l, /useAudioMode\(candMode === 0 && !propi && !hlsPropi\)/, 'sense Web Audio: a Safari espetega');
  assert.match(l, /propiHls\(/);
  const p = cos('propiHls');
  assert.match(l, /fLoader: p\.carregador/, 'una còpia de cada tros, tal com arriba');
  assert.match(p, /Hls\.DefaultConfig\.loader/);
  assert.match(p, /res\.data\.slice\(0\)/, 'hls.js buida les dades en passar-les al seu worker');
  assert.match(l, /FRAG_BUFFERED, p\.trosPosat/, 'i al repartidor, al segon on hls.js el posa');
  assert.match(p, /startPTS/);
  assert.match(p, /Sincro\.trosHls\(/);
  assert.match(p, /__propi = /);
  const a = cos('analitzaApart');
  assert.match(a, /!propi && \/\\\.m3u8/, 'amb la baixada pròpia no va per segments');
  assert.match(a, /r\.tau/, 'si el repartidor salta, l\'anàlisi també');
});
