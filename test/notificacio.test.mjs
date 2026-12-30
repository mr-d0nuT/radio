import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { dadesNotificacio, dadesNotificacioDJ, volumPerTecla, accioBotoMedia, accioBotoDJ } = require('../altaveus.js');

const textos = { live: 'En directo', altOn: 'Suena en {sala}' };

test('notificación de una emisora en el móvil', () => {
  const estacio = { name: 'Ràdio Sant Boi & Co', country: 'Spain', favicon: 'https://x/logo.png' };
  assert.deepEqual(dadesNotificacio({ estacio, sona: true, sala: '', textos }),
    { titol: 'Ràdio Sant Boi & Co', subtitol: 'Spain', logo: 'https://x/logo.png', sona: true, remot: false });
});

test('notificación con altavoz: subtítulo con la sala y remot', () => {
  const estacio = { name: 'SER', country: '', favicon: '' };
  assert.deepEqual(dadesNotificacio({ estacio, sona: false, sala: 'Altafulla', textos }),
    { titol: 'SER', subtitol: 'Suena en Altafulla', logo: '', sona: false, remot: true });
});

test('sin país, el subtítulo es "en directo"; sin emisora, nada', () => {
  assert.equal(dadesNotificacio({ estacio: { name: 'X' }, sona: true, sala: '', textos }).subtitol, 'En directo');
  assert.equal(dadesNotificacio({ estacio: null, sona: true, sala: '', textos }), null);
});

test('teclas de volumen: pasos de 5 entre 0 y 100', () => {
  assert.equal(volumPerTecla(22, 1), 27);
  assert.equal(volumPerTecla(22, -1), 17);
  assert.equal(volumPerTecla(98, 1), 100);
  assert.equal(volumPerTecla(3, -1), 0);
  // Volumen aún sin leer: no se inventa uno.
  assert.equal(volumPerTecla(null, 1), null);
});

test('botones multimedia: play y pausa no se pisan', () => {
  assert.equal(accioBotoMedia('play', false), 'commuta');
  assert.equal(accioBotoMedia('play', true), null);
  assert.equal(accioBotoMedia('pausa', true), 'commuta');
  assert.equal(accioBotoMedia('pausa', false), null);
  assert.equal(accioBotoMedia('seguent', true), 'seguent');
  assert.equal(accioBotoMedia('anterior', false), 'anterior');
  assert.equal(accioBotoMedia('res', false), null);
});

test('el DJ també avisa el mòbil: sense això, Android el pot aturar amb la pantalla apagada', () => {
  assert.deepEqual(dadesNotificacioDJ({ canco: { id: '7', titol: 'Tema', sub: 'Algú' }, sona: true }),
    { titol: 'Tema', subtitol: 'DJ · Algú', logo: '', canco: '', emissora: null, sona: true, remot: false });
  assert.deepEqual(dadesNotificacioDJ({ canco: { id: '7', titol: 'Tema' }, sona: false }).subtitol, 'DJ');
  assert.equal(dadesNotificacioDJ({ canco: null, sona: true }).titol, 'DJ');
});

test('amb el DJ, els botons de la notificació manen el DJ i no engeguen la ràdio', () => {
  assert.equal(accioBotoDJ('pausa', true), 'calla');
  assert.equal(accioBotoDJ('pausa', false), null);
  assert.equal(accioBotoDJ('play', false), 'segueix');
  assert.equal(accioBotoDJ('play', true), null);
  assert.equal(accioBotoDJ('seguent', true), 'seguent');
  assert.equal(accioBotoDJ('seguent', false), null);
  assert.equal(accioBotoDJ('anterior', true), null);
});

// ---------- La pàgina, amb un mòbil de mentida ----------
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function pagina() {
  const i = html.indexOf('let notificacioViva = false'), f = html.indexOf('// ---------- Android Auto ----------', i);
  assert.ok(i > 0 && f > i);
  const oients = {}, enviades = [], fets = [], P = { notificacio: async d => { enviades.push(d); }, addListener: (k, g) => { oients[k] = g; } };
  const p = new Function('pluginNatiu', 'window', 'Altaveus', 't', 'baixadaDe', 'streamCandidates', 'togglePlay', 'playNext', 'playPrev', 'djUI', 'avisaCotxe', 'setTimeout', 'clearTimeout',
    `let currentStation = { name: 'Ràdio X', country: 'Spain', favicon: '' }, desti = null, cancoActual = null, favorites = [], cotxeMusica = false;
     const esCanco = () => false;
     ${html.slice(i, f)}
     return { avisaNatiu, avisaDJ, escoltaNatiu };`)(
    () => P, { Altaveus: true }, { ...require('../altaveus.js'), emissoraCotxe: () => ({ id: 'x' }) }, () => textos, () => null, () => [],
    () => fets.push('commuta'), () => fets.push('seguent'), () => fets.push('anterior'), { fes: o => fets.push('dj ' + o) }, () => {}, g => { g(); return 0; }, () => {});
  p.escoltaNatiu();
  return { ...p, enviades, fets, boto: accio => oients.mediaBoto({ accio }) };
}

test('comença el DJ i la ràdio calla: el mòbil segueix veient que sona, i què', () => {
  const p = pagina();
  p.avisaNatiu(true);
  p.avisaDJ(true, { titol: 'Un', sub: 'Algú' });
  p.avisaNatiu(false);                      // la ràdio, que s'atura perquè sona el DJ
  assert.deepEqual([p.enviades.at(-1).titol, p.enviades.at(-1).sona, p.enviades.at(-1).emissora], ['Un', true, null]);
  assert.equal(p.enviades.at(-1).dj, true);   // al cotxe, el seu DJ en pot agafar el relleu
  p.avisaDJ(true, { titol: 'Dos', sub: '' });
  assert.equal(p.enviades.at(-1).titol, 'Dos');
  p.boto('pausa'); p.boto('seguent');
  p.avisaDJ(false, { titol: 'Dos' });
  assert.equal(p.enviades.at(-1).sona, false);
  p.boto('play');
  assert.deepEqual(p.fets, ['dj calla', 'dj seguent', 'dj segueix']);
});

test('torna la ràdio: la notificació i els botons tornen a ser seus', () => {
  const p = pagina();
  p.avisaDJ(true, { titol: 'Un' });
  p.avisaDJ(false, { titol: 'Un' });
  p.avisaNatiu(true);
  assert.equal(p.enviades.at(-1).titol, 'Ràdio X');
  p.boto('pausa');
  assert.deepEqual(p.fets, ['commuta']);
});

test('si la ràdio arrenca abans que el DJ acabi de callar, no es queda dient que està en pausa', () => {
  const p = pagina();
  p.avisaDJ(true, { titol: 'Un' });
  p.avisaNatiu(true);
  p.avisaDJ(false, { titol: 'Un' });
  assert.deepEqual([p.enviades.at(-1).titol, p.enviades.at(-1).sona], ['Ràdio X', true]);
});
