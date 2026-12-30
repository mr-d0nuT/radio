import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Com la pàgina connecta baixades.js a la interfície.
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function cos(nom) {
  const i = html.indexOf(`function ${nom}(`);
  assert.ok(i > 0, `falta ${nom}`);
  return html.slice(i, html.indexOf('\n        }\n', i) + 10);
}
const textos = clau => (html.match(new RegExp(`\\b${clau}: '`, 'g')) || []).length;

test('baixades.js se carga después de directe.js y antes del código de la página', () => {
  const d = html.indexOf('<script src="directe.js"></script>');
  const b = html.indexOf('<script src="baixades.js"></script>');
  assert.ok(b > d && d > 0);
  assert.ok(b < html.indexOf('<script>\n'));
});

test('en la app con el conector, descarga el móvil; si no, el navegador (solo en contexto seguro)', () => {
  assert.match(cos('connectorBaixades'), /isPluginAvailable\('Baixades'\)/);
  const i = html.indexOf('const baixador = ');
  const tros = html.slice(i, i + 700);
  assert.match(tros, /Baixades\.creaBaixadorNatiu\(/);
  assert.match(tros, /Baixades\.creaBaixadorWeb\(/);
  assert.match(tros, /isSecureContext/);
  assert.match(tros, /'caches' in window/);
});

test('cada episodio tiene su botón de descarga (si se puede descargar algo)', () => {
  const p = cos('paintEpisodes');
  assert.match(p, /baixador \?/);
  assert.match(p, /class="baix-btn/);
  assert.match(p, /data-baix="\$\{/);
  assert.match(p, /closest\('\.fav-btn, \.baix-btn'\)/);
  const c = cos('clickBaixada');
  assert.match(c, /cancelaBaixada\(id\)/);
  assert.match(c, /esborraBaixada\(id\)/);
  assert.match(c, /baixaEpisodi\(pod, ep\)/);
});

test('"Descargados": botón junto a las preferidas, desplegable y lista escapada', () => {
  for (const id of ['baix-bar', 'baix-toggle', 'baix-panel', 'baix-list', 'lbl-baixades', 'fav-wrap'])
    assert.match(html, new RegExp(`id="${id}"`), id);
  const l = cos('pintaLlistaBaixades');
  assert.match(l, /escapaText\(/);
  assert.match(l, /urlImatge\(/);
  assert.match(l, /esborraTotesBaixades/);
  assert.match(l, /baixador\.lliure\(\)/);
  assert.match(cos('pintaBarraFav'), /veuBaixades\(\)/);
  assert.match(cos('renderFavorites'), /pintaBarraFav\(\)/);
});

test('borrar pide dos toques, uno o todos', () => {
  assert.match(cos('clickBaixada'), /Botons\.dosTocs\(boto, \(\) => esborraBaixada\(id\), t\(\)\.esborrarBaixada\)/);
  assert.match(cos('pintaLlistaBaixades'), /Botons\.dosTocs\(this, esborraTotesBaixades, t\(\)\.confirmaTot\)/);
  assert.match(html, /Botons\.dosTocs\(del, \(\) => esborraBaixada\(del\.dataset\.esborra\)/);
  assert.equal((html.match(/esborraBaixada\(/g) || []).length, 3, 'nadie más borra sin preguntar');
});

test('un episodio descargado suena desde el aparato, y con un altavoz, desde internet', () => {
  const p = cos('playStation');
  const alt = p.indexOf('if (desti)');
  const loc = p.indexOf('baixador.urlLocal(');
  assert.ok(alt > 0 && loc > alt, 'el local, només quan no hi ha altaveu');
  assert.match(p, /candidates\.unshift\(u\)/);
  assert.ok(!/station\.local/.test(p), 'el que es desa a radioLast no porta el fitxer local');
});

test('los errores se explican: iVoox en el navegador, app vieja, sin sitio', () => {
  const f = cos('fallaBaixada');
  for (const x of ["'cancel'", "'cors'", "'espai'", 'nomesApp', 'actualitzaApp', 'senseEspai', 'errorBaixada', 'navigator.onLine'])
    assert.ok(f.includes(x), x);
});

test('al arrancar: la lista contra lo guardado, y las descargas de la app que seguían', () => {
  const c = cos('conciliaBaixades');
  assert.match(c, /Baixades\.concilia\(/);
  assert.match(c, /baixador\.segueix\(/);
  assert.match(c, /baixador\.esborra\(/);   // el que no és a la llista no ocupa lloc
  assert.match(cos('baixaEpisodi'), /navigator\.storage\.persist\(\)/);
});

test('si la red se corta: en pausa, y sigue sola al volver, al reabrir o con un toque', () => {
  assert.ok(html.indexOf('<script src="represa.js"></script>') < html.indexOf('<script src="baixades.js"></script>'));
  const f = cos('fallaBaixada');
  assert.match(f, /codi === 'xarxa' && era/);
  assert.match(f, /aturada = true/);
  assert.match(html, /addEventListener\('online', continuaTotes\)/);
  assert.match(cos('clickBaixada'), /continuaBaixada\(id\)/);
  assert.match(cos('pintaLlistaBaixades'), /continua: id/);
  const c = cos('conciliaBaixades');
  assert.match(c, /'perduda' \? engegaBaixada\(fitxa\)/);
  assert.match(c, /baixador\.neteja\(/);
  assert.ok(!/removeItem\('baixadesEnCurs'\)/.test(html), 'recarregar ja no la perd');
  assert.match(cos('esborraBaixada'), /desaPendent\(id, null\)/);
});

test('sin conexión se abre en los podcasts con "Descargados" abierto', () => {
  const i = html.indexOf('(function init()');
  const init = html.slice(i, html.indexOf('})();', i));
  assert.match(init, /conciliaBaixades\(\)/);
  assert.match(init, /navigator\.onLine === false/);
  assert.match(init, /toggleBaixPanel\(false\)/);
  assert.match(init, /t\(\)\.senseConnexio/);
});

test('los textos de las descargas están en los diez idiomas', () => {
  for (const k of ['continuaBaixada', 'baixadaAturada', 'baixar', 'baixat', 'cancelaBaixada', 'esborrarBaixada', 'descarregats', 'esborrarTot', 'confirmaTot',
                   'nomesApp', 'actualitzaApp', 'errorBaixada', 'senseEspai', 'lliure', 'senseBaixades', 'senseConnexio'])
    assert.equal(textos(k), 10, k);
});
