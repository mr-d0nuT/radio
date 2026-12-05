import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseDescripcio, parseTopologia, variantsUri, didl, escapaXml } = require('../altaveus.js');
const fx = f => readFileSync(new URL('./fixtures/' + f, import.meta.url), 'utf8');

test('parseDescripcio lee el Beam', () => {
  const d = parseDescripcio(fx('beam-descripcio.xml'), 'http://192.168.1.24:1400/xml/device_description.xml');
  assert.equal(d.esSonos, true);
  assert.equal(d.model, 'Sonos Beam');
  assert.equal(d.nom, 'Altafulla');
  assert.equal(d.udn, 'RINCON_A1B2C3D4E5F601400');
  assert.equal(d.serveis.avTransport, 'http://192.168.1.24:1400/MediaRenderer/AVTransport/Control');
  assert.equal(d.serveis.rendering, 'http://192.168.1.24:1400/MediaRenderer/RenderingControl/Control');
  assert.equal(d.serveis.grupRendering, 'http://192.168.1.24:1400/MediaRenderer/GroupRenderingControl/Control');
  assert.equal(d.serveis.topologia, 'http://192.168.1.24:1400/ZoneGroupTopology/Control');
});

test('parseDescripcio DLNA sin URLBase resuelve contra location', () => {
  const d = parseDescripcio(fx('dlna-descripcio.xml'), 'http://192.168.1.60:9197/dmr');
  assert.equal(d.esSonos, false);
  assert.equal(d.nom, '[TV] Samsung & Co');
  assert.equal(d.udn, '0aa1-samsung-tv');
  assert.equal(d.serveis.avTransport, 'http://192.168.1.60:9197/upnp/control/AVTransport1');
  assert.equal(d.serveis.rendering, 'http://192.168.1.60:9197/upnp/control/RenderingControl1');
  assert.equal(d.serveis.topologia, undefined);
});

test('parseTopologia del Beam real', () => {
  const g = parseTopologia(fx('beam-topologia.xml'));
  assert.deepEqual(g.map(x => x.nom), ['Altafulla']);
  assert.equal(g[0].id, 'RINCON_A1B2C3D4E5F601400');
  assert.equal(g[0].ipCoordinador, '192.168.1.24');
  assert.equal(g[0].locationCoordinador, 'http://192.168.1.24:1400/xml/device_description.xml');
});

test('parseTopologia agrupa y esconde satélites', () => {
  const g = parseTopologia(fx('topologia-grup.xml'));
  assert.equal(g.length, 1);
  assert.equal(g[0].nom, 'Altafulla + Cocina');
  assert.equal(g[0].id, 'RINCON_A');
  assert.equal(g[0].ipCoordinador, '192.168.1.24');
  assert.deepEqual(g[0].membres, ['Altafulla', 'Cocina']);
});

// Ordre comprovat en un Sonos Beam (S31, 97.1) el 2026-12-05.
test('variantsUri radio https: x-rincon-mp3radio conserva https', () => {
  assert.deepEqual(variantsUri('https://a.b/c.mp3', { episodi: false }).slice(0, 2),
    ['x-rincon-mp3radio://https://a.b/c.mp3', 'https://a.b/c.mp3']);
});

test('variantsUri radio http: x-rincon-mp3radio sin esquema', () => {
  assert.equal(variantsUri('http://a.b/c.mp3', { episodi: false })[0], 'x-rincon-mp3radio://a.b/c.mp3');
});

test('variantsUri AAC prueba aac:// en segundo lugar', () => {
  assert.deepEqual(variantsUri('https://x.y/s.aac', { episodi: false }).slice(0, 2),
    ['x-rincon-mp3radio://https://x.y/s.aac', 'aac://https://x.y/s.aac']);
});

test('variantsUri HLS no usa aac://', () => {
  const v = variantsUri('https://atres/live/aac/bitrate_1.m3u8', { episodi: false });
  assert.equal(v[0], 'x-rincon-mp3radio://https://atres/live/aac/bitrate_1.m3u8');
  assert.ok(v.every(u => !u.startsWith('aac://')));
});

test('variantsUri no repite', () => {
  const v = variantsUri('http://a.b/c', { episodi: false });
  assert.equal(new Set(v).size, v.length);
});

test('variantsUri episodio no usa x-rincon-mp3radio', () => {
  const v = variantsUri('https://cdn.x/ep1.mp3', { episodi: true });
  assert.equal(v[0], 'https://cdn.x/ep1.mp3');
  assert.ok(v.every(u => !u.startsWith('x-rincon-mp3radio:')));
});

test('didl escapa caracteres', () => {
  const x = didl({ titol: 'Ràdio <Sant> Boi & "Co"', logo: '', uri: 'https://a/b?x=1&y=2', episodi: false });
  assert.match(x, /Ràdio &lt;Sant&gt; Boi &amp; &quot;Co&quot;/);
  assert.match(x, /object\.item\.audioItem\.audioBroadcast/);
  assert.match(x, /x=1&amp;y=2/);
});

test('didl de episodio es musicTrack', () => {
  assert.match(didl({ titol: 'Ep', logo: 'https://l/x.png', uri: 'https://a/e.mp3', episodi: true }),
    /object\.item\.audioItem\.musicTrack/);
});

test('escapaXml', () => {
  assert.equal(escapaXml(`<a href="x">&'</a>`), '&lt;a href=&quot;x&quot;&gt;&amp;&apos;&lt;/a&gt;');
});

test('escapaXml quita los caracteres de control que el XML no admite', () => {
  // Títulos de feeds con caracteres de control hacían fallar todas las variantes.
  assert.equal(escapaXml('A\u0001B\u0008C\u000BD\u001FE\tF\nG\rH'), 'ABCDE\tF\nG\rH');
});
