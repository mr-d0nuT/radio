import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const Directe = createRequire(import.meta.url)('../directe.js');

// ---------- La cançó que sona ----------

test('artista y título; comas con espacio', () => {
  assert.deepEqual(Directe.parteixTitol('David Bisbal,Tini - Todo es posible', 'Cadena Dial'),
    { artista: 'David Bisbal, Tini', titol: 'Todo es posible', text: 'David Bisbal, Tini – Todo es posible' });
  assert.deepEqual(Directe.parteixTitol('Loca URBAN', 'LOCA FM'), { artista: '', titol: 'Loca URBAN', text: 'Loca URBAN' });
});

test('lo que no es una canción no se enseña', () => {
  assert.equal(Directe.parteixTitol('Flaix FM', 'Flaix FM'), null);
  assert.equal(Directe.parteixTitol('LOCA FM', 'Loca FM'), null);
  assert.equal(Directe.parteixTitol('shopify.com - Ein bisschen Verbraucherinformationen ...', '__80 EXITOS'), null);
  assert.equal(Directe.parteixTitol('Escucha http://radio.example', 'X'), null);
  assert.equal(Directe.parteixTitol('  ', 'X'), null);
  assert.equal(Directe.parteixTitol(' - ', 'X'), null);
  assert.equal(Directe.parteixTitol(null, 'X'), null);
});

test('StreamTheWorld: el nombre que pide la API de Triton', () => {
  assert.equal(Directe.muntatgeTriton('https://playerservices.streamtheworld.com/api/livestream-redirect/RADIOLEAAC_SC.mp3'), 'RADIOLEAAC');
  assert.equal(Directe.muntatgeTriton('https://20103.live.streamtheworld.com/LOS40_SC'), 'LOS40');
  assert.equal(Directe.muntatgeTriton('https://27323.live.streamtheworld.com:443/CADENADIAL.mp3'), 'CADENADIAL');
  assert.equal(Directe.muntatgeTriton('https://icecast.example.com/LOS40'), null);
});

test('Triton: artista, título y portada (respuesta real de LOS40)', () => {
  const xml = readFileSync(new URL('./fixtures/triton-los40.xml', import.meta.url), 'utf8');
  assert.deepEqual(Directe.llegeixTriton(xml), {
    artista: 'Marc Seguí, Pol Granch, Rauw Alejandro', titol: 'Tiroteo',
    portada: 'https://recursosweb.prisaradio.com/fotos/dest/010002902587.jpg'
  });
  assert.equal(Directe.llegeixTriton('<nowplaying-info-list></nowplaying-info-list>'), null);
});

test('Icecast status-json: la fuente que corresponde al stream', () => {
  const j = { icestats: { source: [
    { listenurl: 'http://x.example:8000/a', title: 'A - B' },
    { listenurl: 'http://x.example:8000/b', title: 'C - D' }] } };
  assert.equal(Directe.llegeixStatusJson(j, 'https://x.example:8000/b'), 'C - D');
  assert.equal(Directe.llegeixStatusJson({ icestats: { source: { listenurl: 'http://y/z', yp_currently_playing: 'E - F' } } }, 'https://y/other'), 'E - F');
  assert.equal(Directe.llegeixStatusJson(j, 'https://x.example:8000/c'), null);
  assert.equal(Directe.llegeixStatusJson({}, 'https://x/a'), null);
});

function id3(versio, frames) {
  const cos = Buffer.concat(frames.map(([id, dades]) => {
    const h = Buffer.alloc(10);
    h.write(id, 0, 'latin1');
    const n = dades.length;
    if (versio === 4) { h[4] = (n >> 21) & 0x7f; h[5] = (n >> 14) & 0x7f; h[6] = (n >> 7) & 0x7f; h[7] = n & 0x7f; }
    else h.writeUInt32BE(n, 4);
    return Buffer.concat([h, dades]);
  }));
  const cap = Buffer.from([0x49, 0x44, 0x33, versio, 0, 0, 0, 0, 0, 0]);
  const n = cos.length;
  cap[6] = (n >> 21) & 0x7f; cap[7] = (n >> 14) & 0x7f; cap[8] = (n >> 7) & 0x7f; cap[9] = n & 0x7f;
  return new Uint8Array(Buffer.concat([cap, cos]));
}

test('ID3 de los HLS: TPE1 y TIT2 en UTF-8, UTF-16 y latin1', () => {
  const tit = Buffer.concat([Buffer.from([3]), Buffer.from('Vencer al amor', 'utf8')]);
  const art = Buffer.concat([Buffer.from([1, 0xff, 0xfe]), Buffer.from('India Martínez', 'utf16le')]);
  assert.equal(Directe.llegeixId3(id3(3, [['TIT2', tit], ['TPE1', art]])), 'India Martínez - Vencer al amor');
  const tit4 = Buffer.concat([Buffer.from([0]), Buffer.from('Cançó', 'latin1')]);
  assert.equal(Directe.llegeixId3(id3(4, [['TIT2', tit4]])), 'Cançó');
  assert.equal(Directe.llegeixId3(id3(4, [['PRIV', Buffer.from('com.apple.streaming')]])), null);
  assert.equal(Directe.llegeixId3(new Uint8Array([1, 2, 3])), null);
});

test('portada de Apple a 600 px', () => {
  assert.equal(Directe.urlPortada({ results: [{ artworkUrl100: 'https://is1-ssl.mzstatic.com/a/b/100x100bb.jpg' }] }),
    'https://is1-ssl.mzstatic.com/a/b/600x600bb.jpg');
  assert.equal(Directe.urlPortada({ results: [] }), null);
  assert.equal(Directe.urlPortada(null), null);
});
