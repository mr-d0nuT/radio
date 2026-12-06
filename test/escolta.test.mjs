import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const Escolta = createRequire(import.meta.url)('../escolta.js');

// ---------- Temporitzador per dormir ----------

test('lo que queda nunca es negativo', () => {
  assert.equal(Escolta.restant(10000, 4000), 6000);
  assert.equal(Escolta.restant(10000, 12000), 0);
});

test('el último minuto el volumen baja poco a poco hasta cero', () => {
  assert.equal(Escolta.volumFosa(120000, 0.8), 0.8);
  assert.equal(Escolta.volumFosa(60000, 0.8), 0.8);
  assert.ok(Math.abs(Escolta.volumFosa(30000, 0.8) - 0.4) < 1e-9);
  assert.equal(Escolta.volumFosa(0, 0.8), 0);
});

test('el botón enseña los minutos que quedan, redondeando hacia arriba', () => {
  assert.equal(Escolta.minutsQueden(61000), 2);
  assert.equal(Escolta.minutsQueden(60000), 1);
  assert.equal(Escolta.minutsQueden(1), 1);
  assert.equal(Escolta.minutsQueden(0), 0);
});

test('las opciones del temporizador', () => {
  assert.deepEqual(Escolta.MINUTS_DORMIR, [15, 30, 45, 60, 90]);
});

// ---------- Podcasts: velocitat i silencis ----------

test('velocidades posibles; una que no está en la lista vuelve a 1', () => {
  assert.deepEqual(Escolta.VELOCITATS, [0.8, 1, 1.25, 1.5, 1.75, 2]);
  assert.equal(Escolta.velocitatValida(1.5), 1.5);
  assert.equal(Escolta.velocitatValida('1.25'), 1.25);
  assert.equal(Escolta.velocitatValida(7), 1);
  assert.equal(Escolta.velocitatValida(null), 1);
});

test('rms de una señal', () => {
  assert.equal(Escolta.rms(new Float32Array([0.5, -0.5, 0.5, -0.5])), 0.5);
  assert.equal(Escolta.rms(new Float32Array(8)), 0);
});

test('silencio: hace falta un rato seguido sin voz, y se acaba al volver el sonido', () => {
  const d = Escolta.creaDetectorSilencis({ llindar: 0.01, minMs: 300 });
  assert.equal(d.mostra(0.2, 0, 1), false);
  assert.equal(d.mostra(0.001, 100, 1), false);
  assert.equal(d.mostra(0.001, 300, 1), false);   // 200 ms
  assert.equal(d.mostra(0.001, 500, 1), true);    // 400 ms
  assert.equal(d.mostra(0.3, 550, 1), false);
});

test('cuenta el tiempo ahorrado: a 3x, un segundo de silencio a velocidad 1 ahorra 2', () => {
  const d = Escolta.creaDetectorSilencis({ llindar: 0.01, minMs: 0, rapid: 3 });
  d.mostra(0.001, 0, 1);
  for (let t = 100; t <= 1000; t += 100) d.mostra(0.001, t, 1);
  assert.ok(Math.abs(d.estalviat() - 2) < 1e-9, String(d.estalviat()));
  d.reinicia();
  assert.equal(d.estalviat(), 0);
});

test('ceros exactos durante mucho rato: no se puede leer el sonido, no es silencio', () => {
  const d = Escolta.creaDetectorSilencis({ llindar: 0.01, minMs: 300 });
  let r;
  for (let t = 0; t <= 6000; t += 100) r = d.mostra(0, t, 1);
  assert.equal(r, false);
});
