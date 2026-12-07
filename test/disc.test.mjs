import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// El disc de la barra: tocant-lo s'amplia al mig de la pantalla, per damunt
// de l'equalitzador, i continua girant. Tocant-lo un altre cop, torna al seu lloc.
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function cos(nom) {
  const i = html.indexOf(`function ${nom}(`);
  assert.ok(i > 0, `falta ${nom}`);
  return html.slice(i, html.indexOf('\n        }\n', i) + 10);
}
const funcio = nom => new Function(cos(nom) + `; return ${nom};`)();

// Prou element de mentida per a copiaDisc: classes, atributs i text.
class ElFals {
  constructor(classes = [], atributs = {}, text = '') {
    this.cl = new Set(classes); this.atributs = { ...atributs }; this.textContent = text;
  }
  get classList() {
    const s = this.cl;
    return {
      contains: c => s.has(c), add: c => s.add(c), remove: c => s.delete(c),
      toggle: (c, forca) => { const on = forca === undefined ? !s.has(c) : !!forca; if (on) s.add(c); else s.delete(c); return on; }
    };
  }
  getAttribute(n) { return n in this.atributs ? this.atributs[n] : null; }
  setAttribute(n, v) { this.atributs[n] = String(v); }
}
const gran = () => ({ img: new ElFals(['hidden-app']), ini: new ElFals(['disc', 'hidden-app']), cos: new ElFals() });

test('el disco de la barra se puede pulsar (y con el teclado)', () => {
  const m = html.match(/<div [^>]*id="player-artwork-container"[^>]*>/);
  assert.ok(m, 'falta el disco de la barra');
  assert.match(m[0], /onclick="commutaDiscGran\(\)"/);
  assert.match(m[0], /role="button"/);
  assert.match(m[0], /tabindex="0"/);
  assert.match(m[0], /aria-expanded="false"/);
  assert.match(m[0], /onkeydown="[^"]*Enter[^"]*commutaDiscGran\(\)/);
});

test('el disco grande vive en la ventana principal, antes del ecualizador', () => {
  const vista = html.indexOf('id="main-view"'), gran = html.indexOf('id="disc-gran"'), eq = html.indexOf('<canvas id="viz-main"');
  assert.ok(vista > 0 && gran > vista && gran < eq, 'el disco grande tiene que ir dentro de main-view y antes de viz-main');
  const m = html.match(/<div id="disc-gran"[^>]*>/);
  assert.match(m[0], /class="hidden-app"/, 'empieza escondido');
  assert.match(m[0], /onclick="commutaDiscGran\(\)"/, 'pulsarlo lo devuelve a su sitio');
  assert.match(html, /<img id="disc-gran-img"/);
  assert.match(html, /<span id="disc-gran-ini" class="disc[ "]/);
});

test('copia la carátula del disco pequeño, y gira si el pequeño gira', () => {
  const copiaDisc = funcio('copiaDisc');
  const g = gran();
  copiaDisc({ img: new ElFals(['vinyl-spin'], { src: 'https://x/portada600.jpg' }), ini: new ElFals(['hidden'], {}, 'L') }, g);
  assert.equal(g.img.getAttribute('src'), 'https://x/portada600.jpg');
  assert.ok(!g.img.cl.has('hidden-app'), 'la carátula se ve');
  assert.ok(g.ini.cl.has('hidden-app'), 'la inicial no');
  assert.ok(g.cos.cl.has('gira'));
});

test('sin logo copia la inicial; parado no gira', () => {
  const copiaDisc = funcio('copiaDisc');
  const g = gran();
  copiaDisc({ img: new ElFals(['hidden'], { src: '' }), ini: new ElFals(['disc'], {}, 'C') }, g);
  assert.ok(g.img.cl.has('hidden-app'));
  assert.ok(!g.ini.cl.has('hidden-app'));
  assert.equal(g.ini.textContent, 'C');
  assert.ok(!g.cos.cl.has('gira'));

  copiaDisc({ img: new ElFals(['hidden'], { src: '' }), ini: new ElFals(['disc', 'gira'], {}, 'C') }, g);
  assert.ok(g.cos.cl.has('gira'), 'la inicial también gira cuando suena');
});

test('cuando cambia la canción, el disco grande cambia de carátula', () => {
  const copiaDisc = funcio('copiaDisc');
  const g = gran();
  const petit = { img: new ElFals(['vinyl-spin'], { src: 'https://x/emissora.png' }), ini: new ElFals(['hidden'], {}, 'D') };
  copiaDisc(petit, g);
  petit.img.setAttribute('src', 'https://x/canco600.jpg');
  copiaDisc(petit, g);
  assert.equal(g.img.getAttribute('src'), 'https://x/canco600.jpg');
});

test('sale del sitio del disco pequeño y vuelve allí (de centro a centro)', () => {
  const poseDelPetit = funcio('poseDelPetit');
  const petit = { left: 24, top: 600, width: 48, height: 48 };
  const gros = { left: 300, top: 100, width: 300, height: 300 };
  assert.equal(poseDelPetit(petit, gros), 'translate(-402px, 374px) scale(0.16)');
  assert.equal(poseDelPetit(petit, { left: 0, top: 0, width: 0, height: 0 }), '', 'sin medida, sin animación');
});

test('mientras está abierto sigue al pequeño: emisora, carátula y si gira', () => {
  const obre = cos('obreDiscGran'), tanca = cos('tancaDiscGran');
  assert.match(obre, /!currentStation/, 'sin emisora no se abre');
  assert.match(obre, /new MutationObserver\(/);
  assert.match(obre, /\.observe\(petit, \{[^}]*subtree: true[^}]*attributes: true/);
  assert.match(obre, /new ResizeObserver\(/, 'se recoloca si la ventana cambia de tamaño');
  assert.match(tanca, /discGranVigia\.disconnect\(\)/);
  assert.match(tanca, /discGranMida\.disconnect\(\)/);
  assert.match(tanca, /prefers-reduced-motion: reduce/);
});

test('llega por abajo justo hasta el ecualizador; de lado, hasta la barra', () => {
  const baix = cos('baixDiscGran');
  assert.match(baix, /byId\('content-area'\)/);
  assert.match(baix, /byId\('player-bar'\)/);
  assert.match(html, /#main-view > #disc-gran \{[^}]*position: absolute;[^}]*bottom: var\(--disc-gran-baix, 0px\);/);
});

test('ocupa casi todo el centro y gira igual que el pequeño', () => {
  assert.match(html, /#disc-gran-cos \{[^}]*width: min\(86cqw, 86cqh\);[^}]*height: min\(86cqw, 86cqh\);/);
  assert.match(html, /#disc-gran-cos\.gira > \* \{ animation: spin-slow 4s linear infinite; \}/);
  assert.match(html, /@media \(prefers-reduced-motion: reduce\) \{[^}]*#disc-gran-cos[^}]*transition: none;/);
});

test('Escape también lo devuelve a su sitio', () => {
  assert.match(cos('onKeyShortcut'), /case 'Escape':\s*if \(discGranObert\) \{ tancaDiscGran\(\); break; \}/);
});
