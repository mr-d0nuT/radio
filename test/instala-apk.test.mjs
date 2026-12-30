import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// A Android, l'app nativa fa més que la web (Sonos, DLNA, pantalla de
// bloqueig): qui la vol instal·lar des del navegador ha de rebre l'APK.
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function extreu(nom) {
  const i = html.indexOf(`function ${nom}(`);
  assert.ok(i > 0, `falta ${nom}`);
  const fi = html.indexOf('\n        }\n', i);
  return new Function(`${html.slice(i, fi + 10)}; return ${nom};`)();
}

const CHROME_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const WEBVIEW = 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const DIA = 24 * 3600 * 1000;
const ARA = Date.UTC(2026, 11, 5);

test('a Android, al navegador, ofrece la APK', () => {
  const ofereixApk = extreu('ofereixApk');
  assert.equal(ofereixApk({ ua: CHROME_ANDROID, natiu: false, descartat: 0, ara: ARA }), true);
});

test('dentro de la app, no', () => {
  const ofereixApk = extreu('ofereixApk');
  assert.equal(ofereixApk({ ua: CHROME_ANDROID, natiu: true, descartat: 0, ara: ARA }), false);
  assert.equal(ofereixApk({ ua: WEBVIEW, natiu: false, descartat: 0, ara: ARA }), false);
});

test('en iPhone y en Mac, no', () => {
  const ofereixApk = extreu('ofereixApk');
  assert.equal(ofereixApk({ ua: IPHONE, natiu: false, descartat: 0, ara: ARA }), false);
  assert.equal(ofereixApk({ ua: MAC, natiu: false, descartat: 0, ara: ARA }), false);
});

test('si lo ha cerrado, no vuelve hasta dentro de 30 días', () => {
  const ofereixApk = extreu('ofereixApk');
  const v = { versio: '1.1', versioDescartada: '1.1' };
  assert.equal(ofereixApk({ ua: CHROME_ANDROID, natiu: false, descartat: ARA - DIA, ara: ARA, ...v }), false);
  assert.equal(ofereixApk({ ua: CHROME_ANDROID, natiu: false, descartat: ARA - 31 * DIA, ara: ARA, ...v }), true);
});

test('si lo cerró para una versión anterior (o sin versión), con una nueva vuelve a salir', () => {
  const ofereixApk = extreu('ofereixApk');
  assert.equal(ofereixApk({ ua: CHROME_ANDROID, natiu: false, descartat: ARA - DIA, ara: ARA, versio: '1.1', versioDescartada: '1.0' }), true);
  assert.equal(ofereixApk({ ua: CHROME_ANDROID, natiu: false, descartat: ARA - DIA, ara: ARA, versio: '1.1', versioDescartada: null }), true);
});

test('al cerrarlo se apunta la versión, y la de la página es la de la app de Android', () => {
  const gradle = readFileSync(new URL('../app-android/android/app/build.gradle', import.meta.url), 'utf8');
  const app = gradle.match(/versionName "([^"]+)"/)[1];
  assert.match(html, new RegExp(`const APK_VERSIO = '${app.replace('.', '\\.')}';`), `APK_VERSIO ha de ser ${app}`);
  assert.match(html, /localStorage\.setItem\('apkDescartatVersio', APK_VERSIO\)/);
  assert.match(html, /versioDescartada: localStorage\.getItem\('apkDescartatVersio'\)/);
});

test('el botón baja la última APK publicada', () => {
  assert.ok(html.includes('https://github.com/mr-d0nuT/radio/releases/latest/download/radio.apk'));
});

test('el aviso está en los diez idiomas', () => {
  for (const clau of ['apkTitol', 'apkSub', 'apkInstal', 'apkTanca', 'apkAjuda']) {
    assert.equal((html.match(new RegExp(`\\b${clau}: '`, 'g')) || []).length, 10, clau);
  }
});

test('a Android, Chrome no ofrece la web en lugar de la APK', () => {
  const i = html.indexOf("'beforeinstallprompt'");
  assert.ok(i > 0, 'no se escucha beforeinstallprompt');
  assert.ok(html.slice(i, i + 400).includes('preventDefault()'));
});

// ---------- Dins l'app: avís d'una versió nova ----------
// L'app carrega la web publicada, que sempre és l'última: la web sap quina APK
// hi ha (APK_VERSIO) i li pregunta a l'app quina és la seva.

test('dentro de la app, con una versión nueva publicada, avisa', () => {
  const avisa = extreu('avisaActualitzacio');
  assert.equal(avisa({ natiu: true, instal: '1.2', darrera: '1.3', ara: ARA }), true);
  assert.equal(avisa({ natiu: true, instal: '1.9', darrera: '1.10', ara: ARA }), true);
  // Les de la 1.2 enrere no saben dir quina són: són d'abans.
  assert.equal(avisa({ natiu: true, instal: '', darrera: '1.3', ara: ARA }), true);
});

test('con la última, con una más nueva o fuera de la app, no', () => {
  const avisa = extreu('avisaActualitzacio');
  assert.equal(avisa({ natiu: true, instal: '1.3', darrera: '1.3', ara: ARA }), false);
  assert.equal(avisa({ natiu: true, instal: '1.4', darrera: '1.3', ara: ARA }), false);
  assert.equal(avisa({ natiu: true, instal: '1.10', darrera: '1.9', ara: ARA }), false);
  assert.equal(avisa({ natiu: false, instal: '', darrera: '1.3', ara: ARA }), false);
});

test('«Ahora no»: no vuelve a preguntar por esa versión hasta el día siguiente', () => {
  const avisa = extreu('avisaActualitzacio');
  assert.equal(avisa({ natiu: true, instal: '1.2', darrera: '1.3', ara: ARA, descartada: '1.3', descartat: ARA - DIA / 2 }), false);
  assert.equal(avisa({ natiu: true, instal: '1.2', darrera: '1.3', ara: ARA, descartada: '1.3', descartat: ARA - DIA - 1 }), true);
  // Si n'hi ha una de més nova, torna a avisar de seguida.
  assert.equal(avisa({ natiu: true, instal: '1.2', darrera: '1.4', ara: ARA, descartada: '1.3', descartat: ARA - 1000 }), true);
});

test('al abrir la app pregunta su versión, y el botón descarga e instala (o, en las viejas, abre la descarga)', () => {
  assert.match(html, /typeof P\.versio === 'function'/);
  assert.match(html, /typeof P\.actualitza === 'function'/);
  assert.match(html, /P\.actualitza\(\{ url: APK_URL \}\)/);
  assert.match(html, /const APK_URL = 'https:\/\/github\.com\/mr-d0nuT\/radio\/releases\/latest\/download\/radio\.apk'/);
  assert.match(html, /localStorage\.setItem\('actDescartada', laApp\.darrera\)/);
  for (const id of ['act-dialeg', 'act-titol', 'act-text', 'act-instal', 'act-ara-no']) assert.match(html, new RegExp(`id="${id}"`), id);
});

test('el aviso de actualización está en los diez idiomas', () => {
  for (const clau of ['actTitol', 'actText', 'actInstal', 'actAraNo', 'actBaixant', 'actPermis', 'actError', 'actMac']) {
    assert.equal((html.match(new RegExp(`\\b${clau}: '`, 'g')) || []).length, 10, clau);
  }
});

// ---------- L'app per a Mac ----------
test('en el Mac, sabe qué app es: la 1.2 lo dice, las de antes se reconocen, y un navegador no lo es', () => {
  const versioMac = extreu('versioMac');
  const APP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
  assert.equal(versioMac({ radioMac: { versio: '1.2' }, motorPropi: true, ua: APP }), '1.2');
  assert.equal(versioMac({ motorPropi: true, ua: APP }), '', 'la 1.0 y la 1.1');
  assert.equal(versioMac({ motorPropi: false, ua: APP }), null, 'Safari en la web publicada');
  assert.equal(versioMac({ motorPropi: true, ua: APP.replace('18.0', '26.1') }), null);
  assert.equal(versioMac({ motorPropi: true, ua: MAC.replace(/$/, ' Chrome/140.0 Safari/537.36') }), null);
});

test('la versión del Mac es la misma en la app, en el aviso y en el botón de descargar', () => {
  const f = n => readFileSync(new URL('../' + n, import.meta.url), 'utf8');
  const app = f('mac/Info.plist').match(/CFBundleShortVersionString<\/key><string>([^<]+)</)[1];
  assert.ok(html.includes(`const MAC_VERSIO = '${app}';`), `MAC_VERSIO ha de ser ${app}`);
  assert.ok(f('tracks.js').includes(`releases/download/mac-v${app}/Radio-Mac.zip`));
  assert.match(f('mac/main.swift'), /__RADIO_MAC__ = \{ versio:/);
});

test('la ficha del donut dice la versión: la app instalada y la fecha de la web', () => {
  const textVersio = extreu('textVersio');
  const ara = new Date('12/30/2026 12:30:00').getTime(), modificada = '12/30/2026 11:58:11';
  assert.equal(textVersio({ app: null, modificada, ara }), 'Web 30.12.2026 11:58');
  assert.equal(textVersio({ app: { instal: '2.2', mac: false }, modificada, ara }), 'Android 2.2 · Web 30.12.2026 11:58');
  assert.equal(textVersio({ app: { instal: '1.5', mac: true }, modificada, ara }), 'Mac 1.5 · Web 30.12.2026 11:58');
  assert.equal(textVersio({ app: { instal: '1.5', mac: true }, modificada: '12/30/2026 12:30:00', ara }), 'Mac 1.5',
    'sin fecha del servidor, el navegador da la hora de ahora: no es ninguna versión');
  assert.equal(textVersio({ app: { instal: '', mac: true }, modificada: '', ara }), 'Mac');
  assert.equal(textVersio({ app: null, modificada: '', ara }), '');
  assert.match(html, /id="about-versio"/);
});
