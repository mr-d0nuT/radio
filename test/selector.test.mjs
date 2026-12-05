import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { selectorPerNavegador } = createRequire(import.meta.url)('../altaveus.js');

const UA = {
  chromeMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36',
  safariMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15',
  safariIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1',
  chromeIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0 Mobile/15E148 Safari/604.1',
  firefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0',
  electron: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Claude/1.0 Chrome/138.0.0.0 Electron/37.0.0 Safari/537.36',
  webview: 'Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/141.0.0.0 Mobile Safari/537.36'
};

test('Safari (Mac e iPhone) usa AirPlay', () => {
  assert.equal(selectorPerNavegador({ ua: UA.safariMac, airplay: true, chrome: false }), 'airplay');
  assert.equal(selectorPerNavegador({ ua: UA.safariIphone, airplay: true, chrome: false }), 'airplay');
  assert.equal(selectorPerNavegador({ ua: UA.chromeIphone, airplay: true, chrome: false }), 'airplay');
});

test('Chrome (Mac y Android) usa Chromecast', () => {
  assert.equal(selectorPerNavegador({ ua: UA.chromeMac, airplay: false, chrome: true }), 'cast');
  assert.equal(selectorPerNavegador({ ua: UA.chromeAndroid, airplay: false, chrome: true }), 'cast');
});

test('sin selector: Firefox, Edge, Electron, WebView', () => {
  assert.equal(selectorPerNavegador({ ua: UA.firefox, airplay: false, chrome: false }), null);
  assert.equal(selectorPerNavegador({ ua: UA.edge, airplay: false, chrome: true }), null);
  assert.equal(selectorPerNavegador({ ua: UA.electron, airplay: false, chrome: true }), null);
  assert.equal(selectorPerNavegador({ ua: UA.webview, airplay: false, chrome: true }), null);
});
