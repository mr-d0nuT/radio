import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Com la pàgina connecta escolta.js i directe.js a la interfície.
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function cos(nom) {
  const i = html.indexOf(`function ${nom}(`);
  assert.ok(i > 0, `falta ${nom}`);
  return html.slice(i, html.indexOf('\n        }\n', i) + 10);
}

const textos = clau => (html.match(new RegExp(`\\b${clau}: '`, 'g')) || []).length;

// ---------- Temporitzador per dormir ----------

test('escolta.js se carga después de salut.js y antes del código de la página', () => {
  const s = html.indexOf('<script src="salut.js"></script>');
  const e = html.indexOf('<script src="escolta.js"></script>');
  assert.ok(e > s && s > 0, 'escolta.js tiene que ir después de salut.js');
  assert.ok(e < html.indexOf('<script>\n'), 'y antes del código de la página');
});

test('hay un botón de temporizador en el reproductor', () => {
  assert.match(html, /id="btn-dormir"/);
  assert.match(html, /id="dormir-panel"/);
});

test('al acabar el tiempo se para donde esté sonando: altavoz, ventana aparte o aquí', () => {
  const a = cos('aturaTot');
  assert.match(a, /desti/);
  assert.match(a, /togglePlayRemot\(\)/);
  assert.match(a, /externaSona\(\)/);
  assert.match(a, /audio\.pause\(\)/);
});

test('el último minuto baja el volumen y después lo deja como estaba', () => {
  const t = cos('tickDormir');
  assert.match(t, /Escolta\.volumFosa\(/);
  assert.match(t, /aturaTot\(\)/);
  assert.match(t, /audio\.volume = /);
});

test('"al final del episodio" se para cuando el episodio termina', () => {
  assert.match(cos('programaDormir'), /'episodi'/);
  const i = html.indexOf("el.addEventListener('ended'");
  assert.ok(html.slice(i, i + 900).includes('dormirFiEpisodi('));
});

test('los textos del temporizador están en los diez idiomas', () => {
  assert.equal(textos('dormir'), 10);
  assert.equal(textos('dormirOn'), 10);
});

// ---------- Podcasts: velocitat i silencis ----------

test('hay un botón de velocidad con su panel', () => {
  assert.match(html, /id="btn-velocitat"/);
  assert.match(html, /id="velocitat-panel"/);
});

test('la velocidad se aplica al episodio, y las emisoras van siempre a 1', () => {
  const a = cos('aplicaVelocitat');
  assert.match(a, /playbackRate/);
  assert.match(a, /esPodcast\(\) \? velPod : 1/);
  const i = html.indexOf("el.addEventListener('playing'");
  assert.ok(html.slice(i, i + 1200).includes('aplicaVelocitat()'));
});

test('saltar silencios solo con el sonido legible (CORS) y sonando aquí', () => {
  const s = cos('tickSilencis');
  assert.match(s, /audioCors/);
  assert.match(s, /desti/);
  assert.match(s, /Escolta\.rms\(/);
});

test('los textos de velocidad y silencios están en los diez idiomas', () => {
  assert.equal(textos('velocitat'), 10);
  assert.equal(textos('silencis'), 10);
  assert.equal(textos('estalviat'), 10);
});

// ---------- La cançó que sona ----------

test('directe.js se carga antes del código de la página', () => {
  const d = html.indexOf('<script src="directe.js"></script>');
  assert.ok(d > html.indexOf('<script src="salut.js"></script>') && d < html.indexOf('<script>\n'));
});

test('fuentes del título: Triton (StreamTheWorld), Icecast y ID3 de los HLS', () => {
  const c = cos('consultaCanco');
  assert.match(c, /Directe\.muntatgeTriton\(/);
  assert.match(html, /const TRITON = 'https:\/\/np\.tritondigital\.com\/public\/nowplaying/);
  assert.match(c, /fetch\(TRITON/);
  assert.match(c, /status-json\.xsl/);
  assert.match(cos('loadCandidate'), /FRAG_PARSING_METADATA[\s\S]*Directe\.llegeixId3\(/);
});

test('lo que llega se filtra antes de enseñarlo', () => {
  assert.match(cos('posaCanco'), /Directe\.parteixTitol\(/);
});

test('la canción sale en la barra y en la pantalla de bloqueo', () => {
  assert.match(cos('setStatus'), /cancoActual/);
  assert.match(cos('pintaCanco'), /MediaMetadata/);
});

test('al cambiar de emisora se olvida la canción de la anterior', () => {
  assert.match(cos('playStation'), /cancoActual = null/);
});

test('ya no se guardan canciones: ni ♡ junto al título, ni lista, ni sus textos', () => {
  // Iba mal i s'ha tret. El títol de la cançó que sona es queda.
  for (const id of ['btn-canco-fav', 'btn-cansons', 'cansons-panel', 'cansons-titol', 'cansons-llista'])
    assert.doesNotMatch(html, new RegExp(`id="${id}"|#${id}\\b`), `encara hi ha ${id}`);
  for (const nom of ['desaCanco', 'treuCanco', 'pintaCansons', 'obreCansons', 'tancaCansons', 'pintaBotoCanco', 'desaLlistaCansons'])
    assert.doesNotMatch(html, new RegExp(`\\b${nom}\\(`), `encara hi ha ${nom}`);
  assert.doesNotMatch(html, /cansonsDesades|cancoEsDesada/);
  for (const clau of ['cansons', 'desaCanco', 'cancoDesada', 'cancoTreta', 'capCanco', 'esborraCanco'])
    assert.equal(textos(clau), 0, `encara hi ha el text ${clau}`);
});

// ---------- Les emissores no es rebobinen; els episodis, −15 i +30 ----------

test('las emisoras no se rebobinan: ni motor del directo ni botón "Directo"', () => {
  for (const x of ['creaMotor', 'finestraDirecte', 'btn-directe', 'senseMotor', 'backBufferLength', 'anarDirecte'])
    assert.ok(!html.includes(x), `encara hi ha ${x}`);
});

test('los episodios tienen −15 y +30, también en la pantalla de bloqueo', () => {
  const s = cos('syncSeek');
  assert.match(s, /currentStation\.episodi/);
  assert.match(s, /byId\('btn-enrere'\)\.classList\.toggle\('hidden', !te\)/);
  assert.match(s, /botonsSalt\(te\)/);
  assert.match(cos('botoEnrere'), /mouEpisodi\(-\(s \|\| 15\)\)/);
  assert.match(cos('botoEndavant'), /mouEpisodi\(s \|\| 30\)/);
  assert.match(cos('botonsSalt'), /seekbackward/);
});

test('los textos de −15 y +30 están en los diez idiomas', () => {
  assert.equal(textos('enrere'), 10);
  assert.equal(textos('endavant'), 10);
});

test('móvil en vertical: los botones secundarios viven bajo las banderas y el título tiene sitio', () => {
  const i = html.indexOf('@media (max-width: 520px)');
  assert.ok(i > 0, 'falta el bloque del móvil en vertical');
  const b = html.slice(i, html.indexOf('\n        }\n', i));
  assert.match(b, /#player-bar\s*\{[^}]*flex-wrap:\s*wrap/);
  assert.match(b, /#player-controls,\s*#player-controls > \.flex\s*\{\s*display:\s*contents/);
  assert.match(b, /#player-bar::after\s*\{[^}]*flex-basis:\s*100%/);
  const hu = html.indexOf('id="header-utils"');
  assert.ok(hu > 0, 'falta #header-utils bajo las banderas');
  const utilsBlock = html.slice(hu, html.indexOf('</div>', hu));
  for (const id of ['btn-pantalla', 'btn-altaveus', 'btn-velocitat', 'btn-dormir', 'btn-copy-link'])
    assert.ok(utilsBlock.includes(`id="${id}"`), `${id} tiene que estar en #header-utils`);
});

// Les cançons de Spoty també porten `episodi` (per la barra), però no són podcasts.
test('la velocitat i els silencis només són dels podcasts, i el botó només surt al seu apartat', () => {
  const troba = n => new RegExp(`function ${n}\\([^)]*\\) \\{[\\s\\S]*?\\n        \\}`).exec(html)[0];
  const EPISODI = { stationuuid: 'pod-1', episodi: true }, CANCO = { stationuuid: 'trk-1', episodi: true }, EMISSORA = { stationuuid: 'u1' };
  const prova = (currentStation, mode) => {
    const classes = new Set(), boto = { classList: { toggle: (c, v) => (v ? classes.add(c) : classes.delete(c)) } };
    const audio = {};
    new Function('currentStation', 'mode', 'audio', 'boto', `
      const desti = null, velPod = 1.5, silencisOn = false, enSilenci = false, t = () => ({}), fmtVel = v => v + '×';
      const byId = id => id === 'btn-velocitat' ? boto : { classList: { contains: () => true } };
      const tancaVelocitat = () => {}, pintaOpcionsVelocitat = () => {};
      ${/const esCanco = .*/.exec(html)[0]}
      ${/const esPodcast = .*/.exec(html)?.[0] || ''}
      ${troba('pintaVelocitat')}
      ${troba('aplicaVelocitat')}
      aplicaVelocitat();`)(currentStation, mode, audio, boto);
    return [audio.playbackRate, !classes.has('hidden')];
  };
  assert.deepEqual(prova(EPISODI, 'podcasts'), [1.5, true]);
  assert.deepEqual(prova(EPISODI, 'tracks'), [1.5, false], 'el podcast segueix a la seva velocitat');
  assert.deepEqual(prova(EPISODI, 'radio'), [1.5, false]);
  assert.deepEqual(prova(CANCO, 'tracks'), [1, false]);
  assert.deepEqual(prova(CANCO, 'podcasts'), [1, false]);
  assert.deepEqual(prova(EMISSORA, 'radio'), [1, false]);
  assert.match(troba('setMode'), /pintaVelocitat\(\)/, 'en canviar d\'apartat es repinta');
  assert.match(troba('tickSilencis'), /esPodcast\(\)/);
});

test('la pantalla completa: a l\'app no surt el botó (ja l\'ocupa tota); al navegador, sí', () => {
  const i = html.indexOf("// El botó només existeix on serveix d'alguna cosa");
  const bloc = html.slice(i, html.indexOf('/** Tanca la finestra de fora', i));
  const surt = natiu => { let vist = false; new Function('potPantalla', 'esAppNativa', 'byId', bloc)(() => true, () => natiu, () => ({ classList: { remove: () => { vist = true; } } })); return vist; };
  assert.equal(surt(true), false);
  assert.equal(surt(false), true);
});

test('sense connexió, a Spoty s\'hi queda; i si només hi ha cançons, hi porta', async () => {
  const i = html.indexOf('// Sense connexió les emissores no sonen');
  const bloc = html.slice(i, html.indexOf('})();', i));
  const prova = async (mode, baixades, cancons, natiu = true) => {
    const anades = [];
    new Function('navigator', 'mode', 'toast', 't', 'baixador', 'baixades', 'setMode', 'toggleBaixPanel', 'esAppNativa', 'ensureTracksUI', 'tracksUI', bloc)(
      { onLine: false }, mode, () => {}, () => ({}), {}, baixades, m => anades.push(m), () => {}, () => natiu, () => true, { hiHaDesades: async () => cancons });
    await new Promise(r => setImmediate(r));
    return anades;
  };
  assert.deepEqual(await prova('tracks', [1], true), []);
  assert.deepEqual(await prova('radio', [1], true), ['podcasts']);
  assert.deepEqual(await prova('radio', [], true), ['tracks']);
  assert.deepEqual(await prova('radio', [], false), []);
});
