import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { dadesNotificacio, volumPerTecla, accioBotoMedia } = require('../altaveus.js');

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
