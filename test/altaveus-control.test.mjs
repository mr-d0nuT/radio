import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Altaveus = require('../altaveus.js');
const fx = f => readFileSync(new URL('./fixtures/' + f, import.meta.url), 'utf8');

const BEAM_LOC = 'http://192.168.1.24:1400/xml/device_description.xml';
const TV_LOC = 'http://192.168.1.60:9197/dmr';
const AV = 'http://192.168.1.24:1400/MediaRenderer/AVTransport/Control';

const resposta = (accio, cos = '') => ({
  status: 200,
  body: `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><u:${accio}Response xmlns:u="urn:x">${cos}</u:${accio}Response></s:Body></s:Envelope>`
});
const falla = codi => ({
  status: 500,
  body: `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><s:Fault><faultcode>s:Client</faultcode><faultstring>UPnPError</faultstring><detail><UPnPError xmlns="urn:schemas-upnp-org:control-1-0"><errorCode>${codi}</errorCode></UPnPError></detail></s:Fault></s:Body></s:Envelope>`
});

/**
 * Transport fals: respon per acció SOAP (o per URL en els GET) i apunta cada
 * petició. `accions[nom]` és una funció (peticio, n) → resposta, on n compta
 * quantes vegades s'ha demanat aquella acció.
 */
function transportFals({ accions = {}, gets = {}, ssdp = [] } = {}) {
  const peticions = [];
  const comptes = {};
  return {
    peticions,
    accio: nom => peticions.filter(p => p.accio === nom),
    async ssdp() { return ssdp; },
    async http(p) {
      const accio = ((p.headers && (p.headers.SOAPACTION || p.headers.SOAPAction)) || '').replace(/.*#|"/g, '');
      peticions.push({ ...p, accio });
      if (!accio) {
        if (gets[p.url] === undefined) throw new Error('sense resposta');
        return { status: 200, body: gets[p.url] };
      }
      comptes[accio] = (comptes[accio] || 0) + 1;
      const f = accions[accio];
      if (!f) return resposta(accio);
      const r = f(p, comptes[accio]);
      if (r instanceof Error) throw r;
      return r;
    }
  };
}

const sonaSempre = { GetTransportInfo: () => resposta('GetTransportInfo', '<CurrentTransportState>PLAYING</CurrentTransportState>') };
const beam = () => ({
  id: 'RINCON_A1B2C3D4E5F601400', nom: 'Altafulla', model: 'Sonos Beam', tipus: 'sonos', membres: ['Altafulla'],
  serveis: {
    avTransport: AV,
    rendering: 'http://192.168.1.24:1400/MediaRenderer/RenderingControl/Control',
    grupRendering: 'http://192.168.1.24:1400/MediaRenderer/GroupRenderingControl/Control',
    topologia: 'http://192.168.1.24:1400/ZoneGroupTopology/Control'
  }
});
const rapid = { interval: 1, esperaMax: 30 };
const valor = (cos, nom) => (new RegExp('<' + nom + '>([\\s\\S]*?)</' + nom + '>').exec(cos) || [])[1];

test('reprodueix manda SetAVTransportURI y Play al coordinador', async () => {
  const t = transportFals({ accions: sonaSempre });
  const api = Altaveus.crea(t, rapid);
  const r = await api.reprodueix(beam(), { urls: ['https://a.b/c.mp3'], titol: 'Ràdio', logo: '', episodi: false });
  assert.deepEqual(r, { ok: true, uri: 'x-rincon-mp3radio://https://a.b/c.mp3' });
  const set = t.accio('SetAVTransportURI')[0];
  assert.equal(set.url, AV);
  assert.equal(set.method, 'POST');
  assert.equal(set.headers.SOAPACTION, '"urn:schemas-upnp-org:service:AVTransport:1#SetAVTransportURI"');
  assert.equal(valor(set.body, 'CurrentURI'), 'x-rincon-mp3radio://https://a.b/c.mp3');
  assert.equal(t.accio('Play').length, 1);
  assert.equal(valor(t.accio('Play')[0].body, 'Speed'), '1');
});

test('reprodueix pasa a la siguiente variante tras 714', async () => {
  const t = transportFals({ accions: { ...sonaSempre, SetAVTransportURI: (p, n) => (n === 1 ? falla(714) : resposta('SetAVTransportURI')) } });
  const r = await Altaveus.crea(t, rapid).reprodueix(beam(), { urls: ['https://a.b/c.mp3'], titol: 'X', episodi: false });
  assert.deepEqual(r, { ok: true, uri: 'https://a.b/c.mp3' });
});

test('reprodueix pasa a la siguiente variante si no llega a sonar', async () => {
  let n = 0;
  const t = transportFals({ accions: {
    SetAVTransportURI: () => { n++; return resposta('SetAVTransportURI'); },
    GetTransportInfo: () => resposta('GetTransportInfo', `<CurrentTransportState>${n >= 2 ? 'PLAYING' : 'STOPPED'}</CurrentTransportState>`)
  } });
  const r = await Altaveus.crea(t, rapid).reprodueix(beam(), { urls: ['https://a.b/c.mp3'], titol: 'X', episodi: false });
  assert.deepEqual(r, { ok: true, uri: 'https://a.b/c.mp3' });
});

test('reprodueix devuelve rebutjat si todas fallan', async () => {
  const t = transportFals({ accions: { ...sonaSempre, SetAVTransportURI: () => falla(714) } });
  const r = await Altaveus.crea(t, rapid).reprodueix(beam(), { urls: ['https://a.b/c.m3u8', 'https://d.e/f.m3u8'], titol: 'X', episodi: false });
  assert.deepEqual(r, { ok: false, motiu: 'rebutjat' });
  assert.ok(t.accio('SetAVTransportURI').length >= 4);
});

test('reprodueix devuelve inabastable si el transporte lanza', async () => {
  const t = transportFals({ accions: { SetAVTransportURI: () => new Error('ETIMEDOUT') } });
  const r = await Altaveus.crea(t, rapid).reprodueix(beam(), { urls: ['https://a.b/c.mp3'], titol: 'X', episodi: false });
  assert.deepEqual(r, { ok: false, motiu: 'inabastable' });
  assert.equal(t.accio('SetAVTransportURI').length, 1);
});

test('reprodueix se detiene si esCancelat', async () => {
  let cancelat = false;
  const t = transportFals({ accions: { SetAVTransportURI: () => { cancelat = true; return falla(714); } } });
  const r = await Altaveus.crea(t, rapid).reprodueix(beam(), { urls: ['https://a.b/c.mp3'], titol: 'X', episodi: false, esCancelat: () => cancelat });
  assert.deepEqual(r, { ok: false, motiu: 'cancelat' });
  assert.equal(t.accio('SetAVTransportURI').length, 1);
});

test('reprodueix de episodio salta a inici', async () => {
  const t = transportFals({ accions: sonaSempre });
  await Altaveus.crea(t, rapid).reprodueix(beam(), { urls: ['https://cdn/e.mp3'], titol: 'Ep', episodi: true, inici: 3725 });
  const seek = t.accio('Seek')[0];
  assert.equal(valor(seek.body, 'Unit'), 'REL_TIME');
  assert.equal(valor(seek.body, 'Target'), '1:02:05');
});

test('reprodueix tras 800 relee la topologia y habla con el nuevo coordinador', async () => {
  // Algú ha afegit l'Altafulla al grup de la Cocina, i ara mana la Cocina.
  const topo = fx('topologia-grup.xml')
    .replace('Coordinator=&quot;RINCON_A&quot;', 'Coordinator=&quot;RINCON_COC&quot;')
    .replace(/RINCON_B\b/g, 'RINCON_COC')
    .replace(/RINCON_A\b/g, 'RINCON_A1B2C3D4E5F601400');
  const nouCoord = 'http://192.168.1.40:1400/MediaRenderer/AVTransport/Control';
  const a = beam();
  const t = transportFals({ accions: {
    ...sonaSempre,
    SetAVTransportURI: p => (p.url === AV ? falla(800) : resposta('SetAVTransportURI')),
    GetZoneGroupState: () => ({ status: 200, body: topo })
  } });
  const r = await Altaveus.crea(t, rapid).reprodueix(a, { urls: ['https://a.b/c.mp3'], titol: 'X', episodi: false });
  assert.equal(r.ok, true);
  assert.equal(t.accio('SetAVTransportURI').at(-1).url, nouCoord);
  assert.equal(a.id, 'RINCON_COC');
  assert.equal(a.nom, 'Cocina + Altafulla');
});

test('SOAP doble escape', async () => {
  const t = transportFals({ accions: sonaSempre });
  await Altaveus.crea(t, rapid).reprodueix(beam(), { urls: ['https://a/b?x=1&y=2'], titol: 'Ràdio <Sant> Boi', episodi: true });
  const body = t.accio('SetAVTransportURI')[0].body;
  assert.match(body, /<CurrentURI>https:\/\/a\/b\?x=1&amp;y=2<\/CurrentURI>/);
  assert.match(body, /&amp;lt;Sant&amp;gt;/);
  assert.ok(!/<CurrentURIMetaData>[^<]*<DIDL/.test(body));
});

test('cerca agrupa Sonos y añade DLNA', async () => {
  const t = transportFals({
    ssdp: [
      { ip: '192.168.1.24', location: BEAM_LOC, st: 'urn:schemas-upnp-org:device:ZonePlayer:1' },
      { ip: '192.168.1.24', location: BEAM_LOC, st: 'urn:schemas-upnp-org:device:MediaRenderer:1' },
      { ip: '192.168.1.60', location: TV_LOC, st: 'urn:schemas-upnp-org:device:MediaRenderer:1' }
    ],
    gets: { [BEAM_LOC]: fx('beam-descripcio.xml'), [TV_LOC]: fx('dlna-descripcio.xml') },
    accions: { GetZoneGroupState: () => ({ status: 200, body: fx('beam-topologia.xml') }) }
  });
  const llista = await Altaveus.crea(t, rapid).cerca({ timeoutMs: 10 });
  assert.deepEqual(llista.map(a => [a.nom, a.tipus]), [['Altafulla', 'sonos'], ['[TV] Samsung & Co', 'dlna']]);
  assert.equal(llista[0].serveis.avTransport, AV);
  assert.equal(llista[0].model, 'Sonos Beam');
  assert.equal(llista[1].serveis.avTransport, 'http://192.168.1.60:9197/upnp/control/AVTransport1');
  assert.equal(t.peticions.filter(p => p.url === BEAM_LOC).length, 1);
});

test('cerca sobrevive a un aparato que no responde', async () => {
  const t = transportFals({
    ssdp: [{ ip: '192.168.1.77', location: 'http://192.168.1.77:80/desc.xml', st: 'x' }, { ip: '192.168.1.60', location: TV_LOC, st: 'x' }],
    gets: { [TV_LOC]: fx('dlna-descripcio.xml') }
  });
  const llista = await Altaveus.crea(t, rapid).cerca({ timeoutMs: 10 });
  assert.deepEqual(llista.map(a => a.nom), ['[TV] Samsung & Co']);
});

test('posaVolum limita a 0..100', async () => {
  const t = transportFals();
  const api = Altaveus.crea(t, rapid);
  await api.posaVolum(beam(), 140);
  await api.posaVolum(beam(), -3);
  const v = t.accio('SetVolume').map(p => valor(p.body, 'DesiredVolume'));
  assert.deepEqual(v, ['100', '0']);
  assert.equal(valor(t.accio('SetVolume')[0].body, 'Channel'), 'Master');
});

test('volum de un grupo usa GroupRenderingControl', async () => {
  const t = transportFals({ accions: { GetGroupVolume: () => resposta('GetGroupVolume', '<CurrentVolume>23</CurrentVolume>') } });
  const a = { ...beam(), membres: ['Altafulla', 'Cocina'] };
  assert.equal(await Altaveus.crea(t, rapid).volum(a), 23);
  assert.equal(t.accio('GetGroupVolume')[0].url, a.serveis.grupRendering);
});

test('estat junta transporte, URI y posición', async () => {
  const t = transportFals({ accions: {
    GetTransportInfo: () => resposta('GetTransportInfo', '<CurrentTransportState>PAUSED_PLAYBACK</CurrentTransportState>'),
    GetMediaInfo: () => resposta('GetMediaInfo', '<CurrentURI>x-rincon-mp3radio://a.b/c.mp3</CurrentURI>'),
    GetPositionInfo: () => resposta('GetPositionInfo', '<RelTime>0:01:10</RelTime><TrackDuration>1:00:00</TrackDuration>')
  } });
  assert.deepEqual(await Altaveus.crea(t, rapid).estat(beam()),
    { estat: 'PAUSED_PLAYBACK', uri: 'x-rincon-mp3radio://a.b/c.mp3', posicio: 70, durada: 3600 });
});

test('pausa, continua y atura', async () => {
  const t = transportFals();
  const api = Altaveus.crea(t, rapid);
  await api.pausa(beam()); await api.continua(beam()); await api.atura(beam());
  assert.deepEqual(t.peticions.map(p => p.accio), ['Pause', 'Play', 'Stop']);
});

test('un fault se convierte en AltaveuError con su código', async () => {
  const t = transportFals({ accions: { Pause: () => falla(701) } });
  await assert.rejects(Altaveus.crea(t, rapid).pausa(beam()), e => e.codi === 'upnp' && e.upnp === 701);
});

test('un DLNA no recibe las variantes propias de Sonos', async () => {
  const t = transportFals({ accions: { ...sonaSempre, SetAVTransportURI: () => falla(714) } });
  const tv = { id: 'tv', nom: 'TV', tipus: 'dlna', membres: ['TV'], serveis: { avTransport: 'http://192.168.1.60:9197/upnp/control/AVTransport1' } };
  await Altaveus.crea(t, rapid).reprodueix(tv, { urls: ['https://x.y/s.aac'], titol: 'X', episodi: false });
  const uris = t.accio('SetAVTransportURI').map(p => valor(p.body, 'CurrentURI'));
  assert.deepEqual(uris, ['https://x.y/s.aac', 'http://x.y/s.aac']);
});

test('reprodueix no espera de más cuando el altavoz se rinde (TRANSITIONING → STOPPED)', async () => {
  const estats = {};
  const t = transportFals({ accions: {
    SetAVTransportURI: p => { estats.n = 0; estats.uri = valor(p.body, 'CurrentURI'); return resposta('SetAVTransportURI'); },
    GetTransportInfo: () => {
      estats.n++;
      const ok = estats.uri.startsWith('https://');
      const e = ok ? 'PLAYING' : (estats.n < 3 ? 'TRANSITIONING' : 'STOPPED');
      return resposta('GetTransportInfo', `<CurrentTransportState>${e}</CurrentTransportState>`);
    }
  } });
  const t0 = Date.now();
  const r = await Altaveus.crea(t, { interval: 5, esperaMax: 5000 }).reprodueix(beam(), { urls: ['https://a.b/c.mp3'], titol: 'X', episodi: false });
  assert.deepEqual(r, { ok: true, uri: 'https://a.b/c.mp3' });
  assert.ok(Date.now() - t0 < 1000, 'ha esperat ' + (Date.now() - t0) + 'ms');
});

test('reprodueix no repite una URI ya probada en la misma cadena', async () => {
  const t = transportFals({ accions: { SetAVTransportURI: () => falla(714) } });
  await Altaveus.crea(t, rapid).reprodueix(beam(), { urls: ['http://x.y/a.mp3', 'https://x.y/a.mp3'], titol: 'X', episodi: false });
  const enviades = t.accio('SetAVTransportURI').map(p => valor(p.body, 'CurrentURI'));
  assert.ok(enviades.length > 0);
  assert.equal(new Set(enviades).size, enviades.length, 'URIs repetides: ' + enviades.join(' | '));
});

test('reprodueix se rinde al pasar el límite total', async () => {
  // Un altaveu que es queda en TRANSITIONING per sempre.
  const t = transportFals({ accions: { GetTransportInfo: () => resposta('GetTransportInfo', '<CurrentTransportState>TRANSITIONING</CurrentTransportState>') } });
  const urls = Array.from({ length: 10 }, (_, i) => `https://e${i}.cat/s.mp3`);
  const r = await Altaveus.crea(t, { interval: 1, esperaMax: 30, limitTotal: 80 }).reprodueix(beam(), { urls, titol: 'X', episodi: false });
  assert.deepEqual(r, { ok: false, motiu: 'rebutjat' });
  assert.ok(t.accio('SetAVTransportURI').length <= 4, 'ha provat ' + t.accio('SetAVTransportURI').length + ' variants');
});

test('reprodueix cancelado mientras espera no salta en el episodio nuevo', async () => {
  let cancelat = false;
  const t = transportFals({ accions: { GetTransportInfo: () => { cancelat = true; return resposta('GetTransportInfo', '<CurrentTransportState>PLAYING</CurrentTransportState>'); } } });
  const r = await Altaveus.crea(t, rapid).reprodueix(beam(), { urls: ['https://cdn/e.mp3'], titol: 'Ep', episodi: true, inici: 600, esCancelat: () => cancelat });
  assert.deepEqual(r, { ok: false, motiu: 'cancelat' });
  assert.equal(t.accio('Seek').length, 0);
});
