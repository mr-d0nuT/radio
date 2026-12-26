import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const Visuals = createRequire(import.meta.url)('../visuals.js');

const rgb = s => s.match(/\d+/g).map(Number);

// ---------- Colors ----------

test('el color va de verde abajo a amarillo en medio y rojo arriba', () => {
  const [r0, g0] = rgb(Visuals.colorAlcada(0));
  const [r5, g5] = rgb(Visuals.colorAlcada(0.5));
  const [r1, g1] = rgb(Visuals.colorAlcada(1));
  assert.ok(g0 > 150 && r0 < g0, 'abajo verde');
  assert.ok(r5 > 180 && g5 > 180, 'en medio amarillo');
  assert.ok(r1 > 180 && g1 < 100, 'arriba rojo');
});

// ---------- Pics ----------

test('el pico sube de golpe, se aguanta un momento y cae cada vez más deprisa', () => {
  let p = { v: 0.2, espera: 0, vel: 0 };
  p = Visuals.mouPic(p, 0.8, 16);
  assert.equal(p.v, 0.8);
  p = Visuals.mouPic(p, 0, 200);
  assert.equal(p.v, 0.8, 'aún aguanta');
  const passos = [];
  for (let i = 0; i < 40; i++) { p = Visuals.mouPic(p, 0, 16); passos.push(p.v); }
  assert.ok(p.v < 0.8, 'acaba cayendo');
  const caigudes = passos.slice(1).map((v, i) => passos[i] - v).filter(x => x > 0);
  const meitat = Math.floor(caigudes.length / 2);
  const suma = a => a.reduce((x, y) => x + y, 0);
  assert.ok(suma(caigudes.slice(meitat)) > suma(caigudes.slice(0, meitat)), 'acelera');
  assert.ok(p.v >= 0);
});

// ---------- Ona ----------

test('sin sonido la onda es plana; con sonido se mueve, dentro de 0..255 y sin azar', () => {
  const out = new Uint8Array(1024);
  Visuals.onaDeLEspectre(new Uint8Array(512), 1000, out);
  assert.ok(out.every(v => v === 128));

  const f = new Uint8Array(512).map((_, i) => (i * 37) % 200);
  const a = Visuals.onaDeLEspectre(f, 1000, new Uint8Array(1024));
  const b = Visuals.onaDeLEspectre(f, 1000, new Uint8Array(1024));
  const c = Visuals.onaDeLEspectre(f, 1500, new Uint8Array(1024));
  assert.ok(a.some(v => v !== 128));
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.ok(a.every(v => v >= 0 && v <= 255));
});

test('la voz baja se amplía hasta llenar la franja (hasta 4×) y la fuerte no se pasa', () => {
  const ona = amp => new Uint8Array(1024).map((_, i) => 128 + Math.round(amp * Math.sin(i / 7)));
  const fluix = {}, fort = {};
  let gf = 0, gF = 0;
  for (let k = 0; k < 120; k++) { gf = Visuals.guanyOna(fluix, ona(20)); gF = Visuals.guanyOna(fort, ona(120)); }
  assert.ok(gf > 3 && gf <= 4, `voz baja: ${gf}`);
  assert.ok(20 / 128 * gf <= 1, 'no se sale');
  assert.ok(gF <= 1, `fuerte: ${gF}`);
  assert.ok(Number.isFinite(Visuals.guanyOna({}, new Uint8Array(1024).fill(128))), 'sin sonido');
});

// ---------- Dibuix ----------

function ctxFals() {
  const crides = [];
  const grad = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(o, k) {
      if (k in o) return o[k];
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      if (typeof k === 'string') return (...a) => { crides.push(k); };
      return undefined;
    },
    set(o, k, v) { o[k] = v; return true; }
  });
  return { ctx, crides };
}

function dades({ w, h, petit, so }) {
  const ona = new Uint8Array(1024).fill(128);
  if (so) for (let i = 0; i < ona.length; i++) ona[i] = 128 + Math.round(100 * Math.sin(i / 9));
  const creats = [];
  return {
    creats,
    d: {
      w, h, petit, ara: 1000, bass: so ? 0.7 : 0,
      banda: (i, n) => (so ? 0.3 + 0.7 * ((i * 7) % n) / n : 0),
      ona, estat: {},
      creaCanvas: (cw, ch) => {
        const c = ctxFals();
        const cv = { width: cw, height: ch, getContext: () => c.ctx };
        creats.push(cv);
        return cv;
      }
    }
  };
}

const DIBUIX = ['fillRect', 'stroke', 'fill', 'arc', 'drawImage', 'lineTo'];

test('los cinco estilos dibujan a cualquier medida, con y sin sonido, sin romperse', () => {
  assert.deepEqual(Visuals.ESTILS, ['classic', 'foc', 'oscil', 'remoli', 'constel']);
  for (const estil of Visuals.ESTILS) {
    for (const [w, h, petit] of [[300, 44, true], [800, 74, false], [1600, 700, false]]) {
      for (const so of [false, true]) {
        const { ctx, crides } = ctxFals();
        const { d } = dades({ w, h, petit, so });
        for (let f = 0; f < 3; f++) { d.ara += 20; Visuals.dibuixa(estil, ctx, d); }
        if (so) assert.ok(crides.some(c => DIBUIX.includes(c)), `${estil} ${w}x${h} no dibuja nada`);
      }
    }
  }
});

test('el remolino rehace su memoria si cambia la medida', () => {
  const { ctx } = ctxFals();
  const { d, creats } = dades({ w: 800, h: 74, petit: false, so: true });
  Visuals.dibuixa('remoli', ctx, d);
  const abans = creats.length;
  d.w = 400;
  Visuals.dibuixa('remoli', ctx, d);
  assert.ok(creats.length > abans, 'no se ha rehecho');
  assert.equal(creats[creats.length - 1].width, 200, 'a media resolución');
});

test('en el fuego cada barra queda en su sitio y su punta es la del degradado (la roja)', () => {
  const crides = [];
  const ctx = new Proxy({}, {
    get(o, k) {
      if (k in o) return o[k];
      if (k === 'createLinearGradient') return (...a) => ({ a, addColorStop() {} });
      return (...a) => { crides.push([k, a]); };
    },
    set(o, k, v) { o[k] = v; return true; }
  });
  const { d } = dades({ w: 300, h: 74, petit: false, so: false });
  d.banda = () => 0.5;
  Visuals.dibuixa('foc', ctx, d);
  const base = 74 - 2, maxH = 74 - 4, alt = Math.round(0.5 * maxH);
  let dy = 0, barres = 0;
  for (const [k, a] of crides) {
    if (k === 'translate') dy = a[1];
    if (k === 'restore') dy = 0;
    if (k === 'fillRect' && dy !== 0) {
      barres++;
      assert.equal(a[1] + dy, base - alt, 'la barra empieza donde toca');
      assert.equal(a[1] + a[3] + dy, base, 'y llega abajo');
      assert.equal(base - maxH + dy, base - alt, 'el rojo del degradado cae en la punta');
    }
  }
  assert.ok(barres > 10);
});

// ---------- La constel·lació ----------

// Els punts que dibuixa: centre, mida i lluminositat de cadascun.
function puntsConstel(d) {
  const punts = [];
  const ctx = new Proxy({}, {
    get(o, k) {
      if (k in o) return o[k];
      if (k === 'arc') return (x, y, r) => punts.push({ x, y, r, llum: +String(o.fillStyle).match(/(\d+)%\)$/)[1] });
      return () => {};
    },
    set(o, k, v) { o[k] = v; return true; }
  });
  Visuals.dibuixa('constel', ctx, d);
  return punts;
}

function constelFixa(nivell, bass = 0) {
  return { w: 800, h: 74, petit: false, ara: 1000, bass, banda: () => nivell, ona: new Uint8Array(1024).fill(128), estat: {} };
}

// Fins on s'obre l'hèlix: amb totes les columnes igual, el punt més allunyat del centre.
const obertura = punts => Math.max(...punts.map(p => Math.abs(p.y - 74 / 2)));
const mitjana = a => a.reduce((x, y) => x + y, 0) / a.length;

test('en la constelación, una banda un poco por encima de lo normal se abre mucho más que una un poco por debajo', () => {
  // rangBanda deja el nivell de siempre a media altura: la música real va de 0,3 a 0,7.
  const radi = 74 / 2 - 5;
  const fluix = obertura(puntsConstel(constelFixa(0.3)));
  const fort = obertura(puntsConstel(constelFixa(0.7)));
  assert.ok(fort - fluix > 0.5 * radi, `recorrido de ${(fort - fluix).toFixed(1)} px sobre ${radi}`);
  assert.ok(fluix / fort < 0.4, `la floja abre ${(fluix / fort).toFixed(2)} de la fuerte`);
});

test('en la constelación, los puntos de las bandas fuertes son más grandes y más claros', () => {
  const fluix = puntsConstel(constelFixa(0.2));
  const fort = puntsConstel(constelFixa(0.9));
  const mida = ps => mitjana(ps.map(p => p.r));
  const llum = ps => mitjana(ps.map(p => p.llum));
  assert.ok(mida(fort) > mida(fluix) * 1.3, `mida ${mida(fluix).toFixed(2)} → ${mida(fort).toFixed(2)}`);
  assert.ok(llum(fort) > llum(fluix) + 8, `luz ${llum(fluix).toFixed(0)} → ${llum(fort).toFixed(0)}`);
});

// Uns quants fotogrames de 20 ms amb els greus a `bass`; torna els punts de l'últim.
function fotogrames(d, bass, quants) {
  let punts;
  for (let f = 0; f < quants; f++) { d.ara += 20; d.bass = bass; punts = puntsConstel(d); }
  return punts;
}

test('un golpe de bombo abre la hélice de golpe y luego vuelve a su sitio', () => {
  const d = constelFixa(0.5);
  const base = obertura(fotogrames(d, 0.3, 40));
  const cop = obertura(fotogrames(d, 0.8, 1));
  assert.ok(cop > base * 1.2, `golpe: ${base.toFixed(1)} → ${cop.toFixed(1)} px`);
  const despres = obertura(fotogrames(d, 0.3, 40));
  assert.ok(Math.abs(despres - base) < base * 0.05, `después: ${despres.toFixed(1)} px, antes ${base.toFixed(1)}`);
});

test('un bajo fuerte pero constante no deja la hélice abierta: lo que cuenta es el golpe', () => {
  const d = constelFixa(0.5);
  const base = obertura(fotogrames(d, 0.3, 40));
  const sostingut = obertura(fotogrames(d, 0.8, 75));
  assert.ok(Math.abs(sostingut - base) < base * 0.08, `con el bajo sostenido: ${sostingut.toFixed(1)} px, sin: ${base.toFixed(1)}`);
});

test('un golpe de bombo hace girar la hélice más deprisa un momento', () => {
  const d = constelFixa(0.5);
  fotogrames(d, 0.3, 40);
  const gira = (bassos) => {
    let suma = 0;
    for (const b of bassos) {
      const abans = d.estat.angle;
      fotogrames(d, b, 1);
      suma += (d.estat.angle - abans + 2 * Math.PI) % (2 * Math.PI);
    }
    return suma;
  };
  const calma = gira([0.3, 0.3, 0.3, 0.3, 0.3]);
  const ambCop = gira([0.8, 0.3, 0.3, 0.3, 0.3]);
  assert.ok(ambCop > calma * 2, `gira ${calma.toFixed(3)} rad sin golpe y ${ambCop.toFixed(3)} con golpe`);
});

// ---------- A la pàgina ----------

import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function cos(nom) {
  const i = html.indexOf(`function ${nom}(`);
  assert.ok(i > 0, `falta ${nom}`);
  return html.slice(i, html.indexOf('\n        }\n', i) + 10);
}

test('visuals.js se carga después de baixades.js y antes del código de la página', () => {
  const b = html.indexOf('<script src="baixades.js"></script>');
  const v = html.indexOf('<script src="visuals.js"></script>');
  assert.ok(b > 0 && v > b, 'después de baixades.js');
  assert.ok(v < html.indexOf('<script>\n'), 'antes del código de la página');
});

test('los cinco nuevos van al final del ciclo y los nueve de antes no se mueven', () => {
  const m = html.match(/const VIZ_STYLES = (\[[^\]]*\]);/);
  assert.ok(m, 'falta VIZ_STYLES');
  const estils = Function(`return ${m[1]}`)();
  assert.deepEqual(estils.slice(0, 9), ['blocs', 'matriu', 'linia', 'aurora', 'mirall', 'xarxa', 'ventall', 'estrella', 'tunel']);
  assert.deepEqual(estils.slice(9), Visuals.ESTILS);
});

test('drawViz les pasa la onda real si la hay y si no la hecha con el espectro', () => {
  const d = cos('drawViz');
  assert.match(d, /Visuals\.dibuixa\(/);
  assert.match(d, /getByteTimeDomainData\(/);
  assert.match(d, /Visuals\.onaDeLEspectre\(/);
});

test('la memoria del remolino se hace con el documento de la página: la de la ventana flotante muere al cerrarla', () => {
  const d = cos('drawViz');
  const i = d.indexOf('creaCanvas:');
  assert.ok(i > 0, 'falta creaCanvas');
  const tros = d.slice(i, d.indexOf('}', i));
  assert.match(tros, /(^|[^.\w])document\.createElement\('canvas'\)/);
});

test('al cambiar de estilo se olvida el estado de los visuales nuevos', () => {
  assert.match(cos('cycleViz'), /vizVisuals/);
});

// ---------- A pantalla completa ----------

/** Les barres (sense les ratlles dels segments ni els pics) que pinta un estil. */
function barresDe(estil, w, h = 74, petit = false) {
  const rects = [];
  const grad = { addColorStop() {} };
  const ctx = new Proxy({ globalCompositeOperation: 'source-over' }, {
    get(o, k) {
      if (k in o) return o[k];
      if (k === 'createLinearGradient') return () => grad;
      if (k === 'fillRect') return (x, y, a, b) => { if (o.globalCompositeOperation === 'source-over' && o.fillStyle === grad) rects.push({ x, w: a }); };
      return () => {};
    },
    set(o, k, v) { o[k] = v; return true; }
  });
  const { d } = dades({ w, h, petit, so: true });
  Visuals.dibuixa(estil, ctx, d);
  return rects;
}

test('el clásico y el fuego llenan todo el ancho en cualquier pantalla, con barras enteras y todas iguales', () => {
  for (const estil of ['classic', 'foc']) {
    for (const w of [320, 375, 768, 1024, 1280, 1470, 1920, 2560, 3840]) {
      const bs = barresDe(estil, w);
      const esq = bs[0].x, dre = w - (bs.at(-1).x + bs.at(-1).w);
      const pas = bs[1].x - bs[0].x;
      assert.ok(esq < 18 + pas && dre < 18 + pas, `${estil} a ${w}: márgenes de ${esq} y ${dre}`);
      assert.ok(Math.abs(esq - dre) <= 1.01, 'centrado');
      assert.ok(bs.length <= 160, `${bs.length} barras`);
      assert.ok(bs.every(b => b.w === bs[0].w && Number.isInteger(b.w)), 'barras enteras e iguales');
    }
  }
});

test('en pantallas pequeñas y en la ventana flotante las barras siguen siendo las de siempre', () => {
  assert.equal(barresDe('classic', 375)[0].w, 4);
  assert.equal(barresDe('classic', 300, 44, true)[0].w, 3);
});

test('el abanico: los rayos se reparten por todo el ancho y ninguno se sale ni se aplasta', () => {
  for (const [w, maxH] of [[375, 70], [1470, 70], [2560, 70], [800, 250], [120, 70]]) {
    const n = 60, mig = w / 2 - 18;
    const rs = Array.from({ length: n }, (_, i) => Visuals.raigVentall(i / (n - 1), mig, maxH, Math.PI, 0));
    const puntes = rs.map(r => r.x + r.dx * maxH);
    assert.ok(puntes[0] <= -mig + 1 || maxH > mig, `izquierda ${puntes[0]} de ${-mig}`);
    assert.ok(puntes.every(x => Math.abs(x) <= Math.max(mig, maxH) + 0.01), 'no se sale');
    assert.ok(rs.every(r => Math.abs(Math.hypot(r.dx, r.dy) - 1) < 1e-9), 'la misma escala a lo ancho y a lo alto');
    assert.ok(rs.every(r => r.dy <= 1e-9), 'siempre hacia arriba');
    for (let i = 1; i < n; i++) assert.ok(puntes[i] > puntes[i - 1], 'no se cruzan');
  }
});
