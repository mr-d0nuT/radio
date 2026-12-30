import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';

// El DJ d'Android Auto: una pàgina sense pantalla (cotxe.html) que l'app governa per un port.
const require = createRequire(import.meta.url);
const Cotxe = require('../cotxe.js');
const llegeix = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const BASE = 'https://exemple/radio/cotxe.html';
const CANCONS = ['a', 'b', 'c'].map(id => ({ id, titol: 'Tema ' + id, url: 'https://exemple/radio/__tracks__/' + id }));

function munta({ va = true } = {}) {
  const fet = [], rebut = [];
  let rep = null, opcions = null, sona = false, triga = null;
  const plats = [{ canco: { id: 'a' } }, {}];
  let proxima = null;
  const dj = {
    motor: () => ({ sona: () => sona, plats, mana: () => 0, proxima: () => proxima }),
    antena: async f => { rep = f; return { va, hz: 48000 }; }, aLaSala: si => fet.push('sala ' + si),
    punxa: async (ids, dosi) => { if (triga) await triga; fet.push(['punxa', ids, dosi]); sona = true; },
    fes: o => { fet.push(o); sona = o !== 'calla'; }, dosi: () => 1, posaDosi: d => fet.push('dosi ' + d),
  };
  const ctx = { resume: async () => fet.push('desperta'), suspend: async () => fet.push('dorm') };
  const ordre = Cotxe.crea({
    base: BASE, envia: x => rebut.push(x), DJ: { createUI: o => { opcions = o; return dj; } }, ls: { getItem: () => 'es' }, faContext: () => ctx,
  });
  return { fet, rebut, ordre: o => ordre(JSON.stringify(o)), cru: ordre, bloc: () => rep(new Float32Array(2048)), opcions: () => opcions,
           textos: () => rebut.filter(x => typeof x === 'string').map(x => JSON.parse(x)), posaProxima: p => { proxima = p; }, espera: p => { triga = p; } };
}

test('el sonido va en 16 bits, izquierda y derecha alternadas, y sin dar la vuelta si pasa de uno', () => {
  const b = new Float32Array(2048);
  b[0] = 1.5; b[1] = -1.5; b[1024] = .5; b[1025] = 0;
  const s = new Int16Array(Cotxe.pcm(b));
  assert.equal(s.length, 2048);
  assert.deepEqual([...s.slice(0, 4)], [32767, 16383, -32768, 0]);
});

test('solo se abren canciones de este teléfono', () => {
  assert.equal(Cotxe.adrecaBona('https://exemple/radio/__tracks__/aa', BASE), 'https://exemple/radio/__tracks__/aa');
  assert.equal(Cotxe.adrecaBona('https://exemple/radio/__carpeta__/?t=1&d=2', BASE), 'https://exemple/radio/__carpeta__/?t=1&d=2');
  for (const u of ['https://altre/radio/__tracks__/aa', 'https://exemple/__tracks__/aa', 'https://exemple/radio/index.html', 'blob:x', '', null]) assert.equal(Cotxe.adrecaBona(u, BASE), '', String(u));
});

test('empieza con las canciones elegidas; con toda la Biblioteca, sin elegir ninguna', async () => {
  const m = munta();
  await m.ordre({ fes: 'comenca', cancons: CANCONS, dosi: 2 });
  assert.deepEqual(m.fet.find(Array.isArray), ['punxa', ['a', 'b', 'c'], 2]);
  assert.ok(m.fet.includes('sala false'), 'el teléfono tiene que callar');
  assert.equal(m.opcions().sensePantalla, true);
  assert.equal(m.opcions().url('b'), CANCONS[1].url);
  assert.deepEqual(m.textos().at(-1), { linia: '', sona: true, dosi: 1, id: 'a' });
  const t = munta();
  await t.ordre({ fes: 'comenca', tot: true, cancons: CANCONS });
  assert.deepEqual(t.fet.find(Array.isArray), ['punxa', [], undefined]);
  assert.equal(t.opcions().grups()[0].items.length, 3);
});

test('mientras pincha, el sonido sale; en pausa, ni uno más, y el motor duerme', async () => {
  const m = munta();
  await m.ordre({ fes: 'comenca', cancons: CANCONS });
  m.bloc();
  assert.equal(m.rebut.filter(x => x instanceof ArrayBuffer).length, 1);
  await m.ordre({ fes: 'calla' });
  m.bloc();
  assert.equal(m.rebut.filter(x => x instanceof ArrayBuffer).length, 1);
  assert.equal(m.textos().at(-1).sona, false);
  await new Promise(r => setTimeout(r, 350));
  assert.equal(m.fet.at(-1), 'dorm');
  await m.ordre({ fes: 'segueix' });
  assert.deepEqual(m.fet.slice(-2), ['desperta', 'segueix']);
});

test('una pausa a media carga espera su turno y se queda en pausa', async () => {
  const m = munta();
  let obre;
  m.espera(new Promise(r => { obre = r; }));
  m.ordre({ fes: 'comenca', cancons: CANCONS });
  const fi = m.ordre({ fes: 'calla' });
  obre();
  await fi;
  assert.equal(m.fet.at(-1), 'calla');
  assert.equal(m.textos().at(-1).sona, false);
});

test('bajo el título dice qué viene y cómo se mezcla, y solo avisa cuando cambia', async () => {
  const m = munta();
  await m.ordre({ fes: 'comenca', cancons: CANCONS });
  m.posaProxima({ a: 'Tema b', rutina: 'capes', compassos: 9 });
  for (let i = 0; i < 48; i++) m.bloc();
  assert.equal(m.textos().at(-1).linia, 'A continuación: Tema b');
  const n = m.textos().length;
  m.posaProxima({ a: 'Tema b', rutina: 'capes', compassos: 3 });
  for (let i = 0; i < 48; i++) m.bloc();
  assert.equal(m.textos().length, n);
  m.posaProxima({ a: 'Tema b', rutina: 'capes', ara: true });
  for (let i = 0; i < 48; i++) m.bloc();
  assert.equal(m.textos().at(-1).linia, 'Mezclando: capas');
});

test('si no puede sonar, lo dice; y lo que no es una orden no hace nada', async () => {
  const m = munta({ va: false });
  await m.ordre({ fes: 'comenca', cancons: CANCONS });
  assert.deepEqual(m.textos(), [{ error: true }]);
  const una = munta();
  await una.ordre({ fes: 'comenca', cancons: CANCONS.slice(0, 1) });
  const b = munta();
  await b.cru('brossa'); await b.ordre({ fes: 'constructor' }); await b.ordre({ fes: 'seguent' });
  assert.deepEqual(b.rebut, []);
});

test('cotxe.html carga todo lo que el DJ necesita, en el mismo orden que la app', () => {
  const scripts = h => [...h.matchAll(/<script src="([\w-]+\.js)">/g)].map(x => x[1]);
  const seus = scripts(llegeix('cotxe.html')), app = scripts(llegeix('index.html'));
  for (const s of seus) assert.ok(existsSync(new URL('../' + s, import.meta.url)), s);
  assert.deepEqual(seus.slice(0, -1), app.filter(s => seus.includes(s)));
  assert.deepEqual(app.filter(s => /^dj/.test(s) && !seus.includes(s)), []);
  assert.equal(seus.at(-1), 'cotxe.js');
  const sw = llegeix('sw.js');
  for (const s of ['cotxe.html', ...seus]) assert.ok(sw.includes("'./" + s + "'"), s);
});

test('la frecuencia y los canales son los que espera la app', () => {
  const java = llegeix('app-android/android/app/src/main/java/cat/mrdonut/radio/DJCotxe.java');
  assert.equal(Number(/HZ = (\d+)/.exec(java)[1]), Cotxe.HZ);
  assert.match(java, /CANALS = 2/);
  for (const o of ['comenca', 'segueix', 'calla', 'seguent', 'dosi']) assert.ok(java.includes('ordre("' + o + '")'), o);
});
