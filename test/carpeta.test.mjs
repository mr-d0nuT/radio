// DJ: les cançons d'una carpeta triada per qui punxa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const { crea, manera, fitxaDe } = createRequire(import.meta.url)('../carpeta.js');
const fitxer = name => ({ kind: 'file', name, getFile: async () => new Blob([name]) });
const dir = (name, dins, permis = 'granted') => ({ kind: 'directory', name, async *values() { yield* dins; },
    queryPermission: async () => permis, requestPermission: async () => (permis = 'granted') });
const TRANCE = () => dir('Trance', [fitxer('10 - Boira.mp3'), fitxer('portada.jpg'), fitxer('._2 - Gel.flac'), fitxer('2 - Gel.flac'), dir('Vells', [fitxer('Ona.WAV')]), dir('.ocult', [fitxer('x.mp3')])]);
const chrome = (tria, desat = null) => ({ memoria: { llegeix: async () => desat, desa: async d => { desat = d; } }, desat: () => desat,
    win: { document: { createElement: () => ({ canPlayType: () => '' }) }, showDirectoryPicker: async () => tria() } });

test('només hi surten les cançons, també les de dins, ben ordenades', async () => {
    const o = chrome(TRANCE), c = crea(o);
    assert.equal(c.grup(), null, 'sense triar res, cap grup nou');
    assert.equal(await c.tria(), 'be');
    const g = c.grup();
    assert.deepEqual([g.nom, g.items.map(x => x.titol)], ['Trance', ['2 - Gel', '10 - Boira', 'Ona']]);
    assert.deepEqual(fitxaDe('Vells/Ona.WAV'), { id: 'carpeta:Vells/Ona.WAV', titol: 'Ona', sub: 'Vells · WAV', portada: '' });
    assert.equal(new TextDecoder().decode(await c.llegeix('carpeta:2 - Gel.flac')), '2 - Gel.flac');
    assert.ok(!c.te('qualsevol'));
    assert.equal(o.desat().name, 'Trance');
});

test('deixar-ho córrer o triar-ne una sense cançons no treu la que hi havia', async () => {
    let que = TRANCE;
    const c = crea(chrome(() => que()));
    await c.tria();
    que = () => { throw Object.assign(new Error('no'), { name: 'AbortError' }); };
    assert.equal(await c.tria(), 'res');
    que = () => dir('Fotos', [fitxer('a.jpg')]);
    assert.equal(await c.tria(), 'buida');
    assert.equal(c.grup().nom, 'Trance');
});

test('l\'endemà hi torna a ser; si el navegador demana permís, s\'obre amb un toc', async () => {
    const c = crea(chrome(null, TRANCE()));
    assert.equal(await c.recorda(), true);
    assert.equal(c.grup().items.length, 3);
    const tancada = dir('Trance', [fitxer('a.mp3')], 'prompt'), d = crea(chrome(null, tancada));
    assert.equal(await d.recorda(), true);
    assert.deepEqual([d.grup().tancada, d.grup().items.length], [true, 0]);
    assert.equal(await d.obre(), 'be');
    assert.deepEqual([d.grup().tancada, d.grup().items.length], [false, 1]);
    assert.equal(await crea(chrome(null)).recorda(), false, 'el primer dia no hi ha res');
});

test('sense el selector de Chrome: la carpeta sencera a Safari, i les cançons a l\'app d\'Android', async () => {
    const nav = userAgent => ({ navigator: { userAgent } });
    assert.equal(manera(nav('Mac OS X Version/18 Safari')), 'sencera');
    assert.equal(manera(nav('Linux; Android 14; wv')), 'fitxers');
    assert.equal(manera({ ...nav('Safari'), __TRACKS_BOOTSTRAP__: {} }), 'fitxers', 'l\'app per a Mac 1.1 no en deixa triar cap');
    assert.equal(manera({ ...nav('Safari'), __TRACKS_BOOTSTRAP__: {}, __RADIO_MAC__: true }), 'sencera');
    let camp;
    const win = { ...nav('Safari'), document: { createElement: q => (q === 'audio' ? { canPlayType: () => 'maybe' } : (camp = { addEventListener(k, fn) { this[k] = fn; },
        click() { this.files = [Object.assign(new Blob(['1']), { name: 'U.aiff', webkitRelativePath: 'Casa/Sub/U.aiff' })]; this.change(); } })) } };
    const c = crea({ win, memoria: {} });
    assert.equal(await c.tria(), 'be');
    assert.ok(camp.webkitdirectory);
    assert.deepEqual([c.grup().nom, c.grup().items[0].sub], ['Casa', 'Sub · AIFF']);
});

test('va amb l\'app: s\'hi carrega, es desa per a quan no hi ha xarxa i té els textos en tots els idiomes', () => {
    const f = n => readFileSync(new URL('../' + n, import.meta.url), 'utf8');
    assert.ok(f('sw.js').includes("'./carpeta.js'") && f('index.html').indexOf('carpeta.js') < f('index.html').indexOf('src="dj.js"'));
    const { TEXTOS } = createRequire(import.meta.url)('../dj.js');
    for (const [l, t] of Object.entries(TEXTOS)) for (const k of ['carpeta', 'carpetaBuida', 'carpetaNom', 'carpetaObre', 'tancada', 'obreApp', 'mes']) assert.ok(t[k], l + '.' + k);
});
