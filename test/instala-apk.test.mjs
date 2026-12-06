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
