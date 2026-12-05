import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Altaveus = require('../altaveus.js');
const { decideixEstat, potReenganxar } = Altaveus;

test('altavoz inabastable vuelve a local en pausa', () => {
  assert.equal(decideixEstat({ resultat: { ok: false, motiu: 'inabastable' } }), 'inabastable');
  // Una consulta d'estat que falla també ho és.
  assert.equal(decideixEstat({ estat: null, uriEnviada: 'x' }), 'inabastable');
});

test('resultados de reprodueix', () => {
  assert.equal(decideixEstat({ resultat: { ok: true, uri: 'x' } }), 'sona');
  assert.equal(decideixEstat({ resultat: { ok: false, motiu: 'rebutjat' } }), 'rebutjat');
  assert.equal(decideixEstat({ resultat: { ok: false, motiu: 'cancelat' } }), 'cancelat');
});

test('estados del sondeo', () => {
  const e = (estat, uri = 'x') => decideixEstat({ estat: { estat, uri, posicio: 0, durada: 0 }, uriEnviada: 'x' });
  assert.equal(e('PLAYING'), 'sona');
  assert.equal(e('TRANSITIONING'), 'sona');
  assert.equal(e('PAUSED_PLAYBACK'), 'pausa');
  assert.equal(e('STOPPED'), 'pausa');
});

test('otra URI en el altavoz = perdut', () => {
  assert.equal(decideixEstat({ estat: { estat: 'PLAYING', uri: 'y' }, uriEnviada: 'x' }), 'perdut');
  assert.equal(decideixEstat({ estat: { estat: 'NO_MEDIA_PRESENT', uri: '' }, uriEnviada: 'x' }), 'perdut');
});

test('en pausa, un altavoz que ha olvidado la URI sigue en pausa (DLNA y Cast tras Stop)', () => {
  const e = (estat, uri) => decideixEstat({ estat: { estat, uri, posicio: 0, durada: 0 }, uriEnviada: 'x', enPausa: true });
  assert.equal(e('STOPPED', ''), 'pausa');
  assert.equal(e('NO_MEDIA_PRESENT', ''), 'pausa');
  // Una altra URI de debò sí que vol dir que algú l'ha agafat.
  assert.equal(e('PLAYING', 'y'), 'perdut');
  assert.equal(e('PAUSED_PLAYBACK', 'x'), 'pausa');
});

test('reenganche solo si la URI coincide y suena', () => {
  assert.equal(potReenganxar({ uri: 'x' }, { estat: 'PLAYING', uri: 'x' }), true);
  assert.equal(potReenganxar({ uri: 'x' }, { estat: 'PAUSED_PLAYBACK', uri: 'x' }), false);
  assert.equal(potReenganxar({ uri: 'x' }, { estat: 'PLAYING', uri: 'y' }), false);
  assert.equal(potReenganxar({ uri: 'x' }, { estat: 'STOPPED', uri: 'x' }), false);
  assert.equal(potReenganxar(null, { estat: 'PLAYING', uri: 'x' }), false);
  assert.equal(potReenganxar({}, { estat: 'PLAYING', uri: '' }), false);
});

test('cadena antigua se descarta', async () => {
  // El mateix mecanisme que fa servir index.html: un comptador de generació.
  const enviades = [];
  const lent = {
    async ssdp() { return []; },
    async http(p) {
      const accio = (p.headers.SOAPACTION || '').replace(/.*#|"/g, '');
      if (accio === 'SetAVTransportURI') {
        enviades.push(/<CurrentURI>([^<]*)/.exec(p.body)[1]);
        await new Promise(r => setTimeout(r, 15));
      }
      const cos = accio === 'GetTransportInfo' ? '<CurrentTransportState>PLAYING</CurrentTransportState>' : '';
      return { status: 200, body: `<s:Envelope><s:Body><u:${accio}Response>${cos}</u:${accio}Response></s:Body></s:Envelope>` };
    }
  };
  const api = Altaveus.crea(lent, { interval: 1, esperaMax: 30 });
  const a = { id: 'b', nom: 'B', tipus: 'sonos', membres: ['B'], serveis: { avTransport: 'http://192.168.1.24:1400/av' } };
  let generacio = 1;
  const g1 = generacio;
  const p1 = api.reprodueix(a, { urls: ['https://primera/a.mp3'], titol: '1', episodi: false, esCancelat: () => g1 !== generacio });
  await new Promise(r => setTimeout(r, 5));
  const g2 = ++generacio;
  const p2 = api.reprodueix(a, { urls: ['https://segona/b.mp3'], titol: '2', episodi: false, esCancelat: () => g2 !== generacio });
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.deepEqual(r1, { ok: false, motiu: 'cancelat' });
  assert.equal(r2.ok, true);
  assert.equal(enviades.at(-1), 'x-rincon-mp3radio://https://segona/b.mp3');
  assert.equal(enviades.filter(u => u.includes('primera')).length, 1);
});

test('rechazo no llama a marcaOffline', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const i = html.indexOf('function altaveuNoPot(');
  assert.ok(i > 0, 'index.html ha de tenir altaveuNoPot()');
  const cos = html.slice(i, html.indexOf('\n        }\n', i));
  assert.ok(!cos.includes('marcaOffline'), 'un altaveu que no pot amb una emissora no la marca com a caiguda');
});
