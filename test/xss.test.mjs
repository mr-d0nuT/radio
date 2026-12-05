import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Radio Browser i els canals de podcast els escriu qualsevol: el que en ve
// no pot entrar a l'HTML sense escapar.
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('las plantillas no meten datos de fuera sin escapar', () => {
  const crus = html.match(/\$\{(station|x|ep|pod|e\.fills\[0\])\.[a-zA-Z]+(\.charAt\(0\))?\}/g) || [];
  assert.deepEqual(crus, []);
  assert.ok(!/\$\{station\.country \|\|/.test(html), 'station.country sin escapar');
});

test('ninguna plantilla lleva un onerror en línea', () => {
  assert.ok(!/onerror="this\.outerHTML/.test(html));
});

test('netejaHtml no usa innerHTML (un <img onerror> se ejecutaría)', () => {
  const i = html.indexOf('function netejaHtml(');
  assert.ok(i > 0);
  const cos = html.slice(i, html.indexOf('\n        }\n', i));
  assert.ok(!cos.includes('innerHTML'), 'netejaHtml usa innerHTML');
  assert.ok(cos.includes('DOMParser'), 'netejaHtml no usa DOMParser');
});

test('hls.js con versión fija', () => {
  assert.ok(!html.includes('hls.js@latest'));
  assert.match(html, /hls\.js@\d+\.\d+\.\d+/);
});
