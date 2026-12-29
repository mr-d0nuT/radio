// L'app d'Android es va tancar sola: es diu un cop, i l'informe només surt si es comparteix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const TEXT = { avTitol: 'Sola', avMemoria: 'Memòria.', avError: 'Error.', avPenjada: 'Penjada.', avText: 'Comparteix.', avComparteix: 'Va', actAraNo: 'No' };

function pagina(plugin, actualitza = false) {
  const i = html.indexOf('let avaria = null;'), f = html.indexOf("// ---------- App d'Android: notificació", i), peces = {};
  assert.ok(i > 0 && f > i);
  const byId = id => peces[id] || (peces[id] = { textContent: '', oculta: id !== 'act-dialeg' || !actualitza, clic: null,
    classList: { contains: () => peces[id].oculta, add: () => { peces[id].oculta = true; }, remove: () => { peces[id].oculta = false; } }, addEventListener(_, g) { this.clic = g; } });
  const mira = new Function('byId', 'pluginNatiu', 't', `${html.slice(i, f)}; return miraAvaria;`)(byId, () => plugin, () => TEXT);
  byId('av-dialeg');
  return { mira, peces };
}
const mobil = (x, vistos = []) => ({ vistos, tancament: async () => x, tancamentVist: async d => { vistos.push(d); } });

test('diu per què es va tancar, i en compartir envia l\'informe', async () => {
  const P = mobil({ motiu: 'memoria', informe: 'detall' }), { mira, peces } = pagina(P);
  await mira();
  assert.equal(peces['av-dialeg'].oculta, false);
  assert.equal(peces['av-text'].textContent, 'Memòria. Comparteix.');
  peces['av-comparteix'].clic();
  assert.equal(peces['av-dialeg'].oculta, true);
  assert.deepEqual(P.vistos, [{ comparteix: 'detall' }]);
});

test('«ara no»: no surt res del mòbil i no s\'hi torna', async () => {
  const P = mobil({ motiu: 'error', informe: 'detall' }), { mira, peces } = pagina(P);
  await mira(); peces['av-ara-no'].clic();
  assert.deepEqual(P.vistos, [{}]);
});

test('si no va passar res, o l\'app és d\'abans, o ja hi ha un altre avís, calla', async () => {
  for (const [P, act] of [[mobil({}), false], [{}, false], [null, false], [mobil({ motiu: 'error', informe: '' }), true], [{ tancament: async () => { throw new Error('x'); } }, false]]) {
    const { mira, peces } = pagina(P, act);
    await mira();
    assert.equal(peces['av-dialeg'].oculta, true);
  }
});

test('en els deu idiomes', () => {
  const bloc = html.slice(html.indexOf('const AVARIA_TEXT = {'), html.indexOf('Object.keys(AVARIA_TEXT)')), x = new Function(bloc + '; return AVARIA_TEXT;')();
  assert.deepEqual(Object.keys(x).sort(), ['ar', 'ca', 'de', 'en', 'es', 'fr', 'it', 'ja', 'pt', 'zh']);
  for (const k in x) for (const q of ['avTitol', 'avMemoria', 'avError', 'avPenjada', 'avText', 'avComparteix']) assert.ok(x[k][q], k + '.' + q);
});
