import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const llegeix = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const MARC = '<span class="prisma-aura"></span><span class="prisma-aura dos"></span><span class="prisma-llum"></span>';

test('los tres buscadores de canciones llevan el mismo marco: portada, Biblioteca y DJ', () => {
  const tracks = llegeix('tracks.js'), dj = llegeix('dj.js');
  assert.ok(tracks.includes(`const PRISMA = '${MARC}'`));
  for (const camp of ['trk-q', 'trk-lib-filter']) {
    const abans = tracks.slice(0, tracks.indexOf(`<input id="${camp}"`)).slice(-420);
    assert.match(abans, /class="prisma[\s\S]*PRISMA \+[\s\S]*prisma-cos/, camp);
  }
  assert.ok(dj.includes(`<div class="prisma">${MARC}<label class="prisma-cos">`));
});

test('en el DJ el marco está quieto si no se escribe: las animaciones son para los platos', () => {
  assert.match(llegeix('dj.js'), /#dj \.prisma:not\(:focus-within\)[^{]*\{animation:none\}/);
});
