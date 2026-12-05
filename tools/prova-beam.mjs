#!/usr/bin/env node
// Prova altaveus.js contra els altaveus de casa.
//   node tools/prova-beam.mjs cerca
//   node tools/prova-beam.mjs toca <url> [títol] [--episodi] [--inici=segons]
//   node tools/prova-beam.mjs uri <uri tal qual> [títol]     (sense variants: per provar formats)
//   node tools/prova-beam.mjs pausa | continua | atura | estat | volum [n]
//   --sala=<nom>  per triar altaveu (per defecte, el primer)
import { createRequire } from 'node:module';
import { transportNode } from './transport-node.mjs';
const Altaveus = createRequire(import.meta.url)('../altaveus.js');

const [ordre, ...resta] = process.argv.slice(2);
const flags = Object.fromEntries(resta.filter(x => x.startsWith('--')).map(x => { const [k, v] = x.slice(2).split('='); return [k, v ?? true]; }));
const args = resta.filter(x => !x.startsWith('--'));
const api = Altaveus.crea(transportNode);

const llista = await api.cerca({ timeoutMs: 2500 });
if (ordre === 'cerca') { console.log(JSON.stringify(llista, null, 2)); process.exit(0); }
const a = flags.sala ? llista.find(x => x.nom.toLowerCase().includes(String(flags.sala).toLowerCase())) : llista[0];
if (!a) { console.error('Cap altaveu trobat'); process.exit(1); }

const t0 = Date.now();
switch (ordre) {
  case 'toca': {
    const r = await api.reprodueix(a, { urls: [args[0]], titol: args[1] || 'Prova', episodi: !!flags.episodi, inici: Number(flags.inici || 0) });
    console.log(JSON.stringify(r), (Date.now() - t0) + 'ms');
    break;
  }
  case 'uri': {
    const uri = args[0];
    const env = (accio, cos) => '<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:' + accio + ' xmlns:u="urn:schemas-upnp-org:service:AVTransport:1"><InstanceID>0</InstanceID>' + cos + '</u:' + accio + '></s:Body></s:Envelope>';
    const crida = async (accio, cos) => {
      const r = await transportNode.http({ url: a.serveis.avTransport, method: 'POST', timeoutMs: 10000, body: env(accio, cos),
        headers: { 'Content-Type': 'text/xml; charset="utf-8"', SOAPACTION: '"urn:schemas-upnp-org:service:AVTransport:1#' + accio + '"' } });
      return r.status + ' ' + (r.body.match(/<errorCode>(\d+)/) || ['', 'ok'])[1];
    };
    const meta = Altaveus.escapaXml(Altaveus.didl({ titol: args[1] || 'Prova', logo: '', uri, episodi: false }));
    console.log('Set', await crida('SetAVTransportURI', '<CurrentURI>' + Altaveus.escapaXml(uri) + '</CurrentURI><CurrentURIMetaData>' + meta + '</CurrentURIMetaData>'));
    console.log('Play', await crida('Play', '<Speed>1</Speed>'));
    for (let i = 0; i < 12; i++) {
      await new Promise(r => setTimeout(r, 500));
      const e = await api.estat(a);
      if (e.estat !== 'TRANSITIONING') { console.log('estat', e.estat, (Date.now() - t0) + 'ms'); break; }
    }
    break;
  }
  case 'pausa': await api.pausa(a); break;
  case 'continua': await api.continua(a); break;
  case 'atura': await api.atura(a); break;
  case 'volum': if (args[0] !== undefined) await api.posaVolum(a, Number(args[0])); console.log('volum', await api.volum(a)); break;
  case 'estat': console.log(JSON.stringify(await api.estat(a))); break;
  default: console.error('Ordre desconeguda'); process.exit(1);
}
