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
