// Les carpetes de cançons de qui escolta: a la Biblioteca i al DJ.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const { crea, manera, fitxaDe, esFora, resumFora } = createRequire(import.meta.url)('../carpeta.js');
const fitxer = name => ({ kind: 'file', name, getFile: async () => new Blob([name]) });
const dir = (name, dins, permis = 'granted') => ({ kind: 'directory', name, async *values() { yield* dins; },
    queryPermission: async () => permis, requestPermission: async () => (permis = 'granted'),
    async isSameEntry(x) { return x === this; } });
const TRANCE = () => dir('Trance', [fitxer('10 - Boira.mp3'), fitxer('portada.jpg'), fitxer('._2 - Gel.flac'), fitxer('2 - Gel.flac'), dir('Vells', [fitxer('Ona.WAV')]), dir('.ocult', [fitxer('x.mp3')])]);
const chrome = (tria, desat = {}) => ({ desat, memoria: { llegeix: async k => desat[k], desa: async (k, v) => { desat[k] = v; } },
    win: { document: { createElement: () => ({ canPlayType: () => '' }) }, showDirectoryPicker: async () => tria() } });
const titols = g => g.items.map(x => x.titol);

test('només hi surten les cançons, també les de dins, ben ordenades', async () => {
    const o = chrome(TRANCE), c = crea(o);
    assert.deepEqual(c.grups(), [], 'sense triar res, cap grup nou');
    assert.deepEqual(await c.tria(), { estat: 'be', k: '', nova: true });
    assert.deepEqual([c.grups(), c.te('carpeta:2 - Gel.flac')], [[], false], 'encara no és a la Biblioteca');
    await c.posa('');
    const [g] = c.grups();
    assert.deepEqual([g.nom, g.arrel, titols(g)], ['Trance', 'dir:', ['2 - Gel', '10 - Boira', 'Ona']]);
    assert.deepEqual(fitxaDe('Vells/Ona.WAV'), { id: 'carpeta:Vells/Ona.WAV', titol: 'Ona', sub: 'Vells · WAV', portada: '' });
    assert.equal(new TextDecoder().decode(await c.llegeix('carpeta:2 - Gel.flac')), '2 - Gel.flac');
    assert.ok(!c.te('qualsevol'));
    assert.deepEqual(o.desat.dirs.map(x => [x.k, x.nom, x.fora, x.quantes]), [['', 'Trance', [], 3]]);
});

test('deixar-ho córrer o triar-ne una sense cançons no treu les que hi havia', async () => {
    let que = TRANCE;
    const c = crea(chrome(() => que()));
    await c.tria(); await c.posa('');
    que = () => { throw Object.assign(new Error('no'), { name: 'AbortError' }); };
    assert.deepEqual(await c.tria(), { estat: 'res' });
    que = () => dir('Fotos', [fitxer('a.jpg')]);
    assert.deepEqual(await c.tria(), { estat: 'buida' });
    assert.deepEqual(c.grups().map(g => g.nom), ['Trance']);
});

test('l\'endemà hi torna a ser; si el navegador demana permís, s\'obre amb un toc', async () => {
    const o = chrome(null, { dir: TRANCE() }), c = crea(o);       // la que es va desar quan només n'hi podia haver una
    assert.equal(await c.recorda(), true);
    assert.equal(c.grups()[0].items.length, 3);
    assert.deepEqual([o.desat.dir, o.desat.dirs.length], [undefined, 1]);
    const d = crea(chrome(null, { dirs: [{ k: '3', nom: 'Trance', ref: dir('Trance', [fitxer('a.mp3'), fitxer('b.mp3')], 'prompt'), fora: ['b.mp3'], quantes: 1 }] }));
    assert.equal(await d.recorda(), true);
    assert.deepEqual([d.grups()[0].tancada, d.grups()[0].quantes, d.grups()[0].items.length], [true, 1, 0]);
    assert.deepEqual(await d.obre('3'), { estat: 'be', k: '3', nova: false });
    assert.deepEqual([d.grups()[0].tancada, d.grups()[0].items.map(x => x.id)], [false, ['carpeta3:a.mp3']]);
    assert.equal(await crea(chrome(null)).recorda(), false, 'el primer dia no hi ha res');
});

test('el que se\'n treu queda fora, i una carpeta de dins sencera s\'apunta un sol cop', () => {
    const camins = ['a.mp3', 'V/b.mp3', 'V/c.mp3', 'V/90/d.mp3', 'W/e.mp3', 'W/f.mp3'];
    assert.deepEqual([...resumFora(camins, new Set(['V/b.mp3', 'V/c.mp3', 'V/90/d.mp3', 'W/e.mp3']))], ['V/', 'W/e.mp3']);
    assert.deepEqual([...resumFora(camins, new Set(camins))].sort(), ['V/', 'W/', 'a.mp3']);
    assert.deepEqual([...resumFora(camins, new Set())], []);
    assert.ok(esFora(new Set(['V/']), 'V/90/nova.mp3') && !esFora(new Set(['V/']), 'VV/x.mp3') && !esFora(new Set(['V/b.mp3']), 'V/c.mp3'));
});

test('esborrar demana permís per escriure; si es diu que no, no s\'esborra res', async () => {
    const tretes = [], d = { ...dir('Trance', [fitxer('a.mp3'), fitxer('b.mp3')]), removeEntry: async n => { if (n === 'b.mp3') throw new Error('oberta'); tretes.push(n); } }, demanat = [];
    let resposta = 'denied';
    d.requestPermission = async x => { demanat.push(x.mode); return resposta; };
    const c = crea(chrome(() => d));
    await c.tria(); await c.posa('');
    assert.deepEqual([await c.esborra('', ['carpeta:a.mp3']), tretes, demanat], [[], [], ['readwrite']]);
    resposta = 'granted';
    assert.deepEqual(await c.esborra('', ['carpeta:a.mp3', 'carpeta:b.mp3', 'carpeta:no-hi-es.mp3']), ['carpeta:a.mp3']);
    assert.deepEqual([tretes, titols(c.grups()[0]), c.pot()], [['a.mp3'], ['b'], 'si']);
});

test('sense el selector de Chrome: la carpeta sencera a Safari, i les cançons a l\'app d\'Android d\'abans', async () => {
    const nav = userAgent => ({ navigator: { userAgent } });
    assert.equal(manera(nav('Mac OS X Version/18 Safari')), 'sencera');
    assert.equal(manera({ ...nav('Linux; Android 14; wv'), showDirectoryPicker() {} }), 'fitxers');
    assert.equal(manera({ ...nav('Linux; Android 14) Chrome/140 Mobile'), showDirectoryPicker() {} }), 'chrome');
    assert.equal(manera({ ...nav('Safari'), __TRACKS_BOOTSTRAP__: {} }), 'fitxers', 'l\'app per a Mac 1.1 no en deixa triar cap');
    let camp, camins = ['Casa/Sub/U.aiff', 'Casa/Dos.mp3'];
    const desat = {}, win = { ...nav('Safari'), document: { createElement: q => (q === 'audio' ? { canPlayType: () => 'maybe' } : (camp = { addEventListener(k, fn) { this[k] = fn; },
        click() { this.files = camins.map(webkitRelativePath => Object.assign(new Blob(['1']), { name: webkitRelativePath.split('/').pop(), webkitRelativePath })); this.change(); } })) } };
    const memoria = { llegeix: async k => desat[k], desa: async (k, v) => { desat[k] = v; } }, c = crea({ win, memoria });
    assert.equal((await c.tria()).estat, 'be');
    assert.ok(camp.webkitdirectory);
    await c.posa('', new Set(['carpeta:Dos.mp3']));
    assert.deepEqual([c.grups()[0].nom, c.grups()[0].items[0].sub, c.pot()], ['Casa', 'Sub · AIFF', '']);
    // L'endemà surt tancada; triant la mateixa, torna com era
    const d = crea({ win, memoria });
    await d.recorda();
    assert.deepEqual([d.grups()[0].tancada, d.grups()[0].quantes], [true, 1]);
    camins.push('Casa/Tres.mp3');
    assert.deepEqual(await d.obre(''), { estat: 'be', k: '', nova: false });
    assert.deepEqual(titols(d.grups()[0]), ['Tres', 'U']);
});

test('a l\'app d\'Android 1.8, el permís el guarda el telèfon i la cançó la serveix l\'app', async () => {
    const crides = [], P = { tria: async () => ({ uri: 'content://arbre/Musica', nom: 'Música' }), llista: async x => { crides.push(['llista', x.uri]); return { cancons: [{ cami: 'Vells/Ona.mp3', doc: 'p:Vells/Ona.mp3' }, { cami: 'Gel.mp3', doc: 'p:Gel.mp3' }] }; },
        esborra: async x => ({ fets: x.docs.slice(0, 1) }), oblida: async x => { crides.push(['oblida', x.uri]); } };
    const win = { Capacitor: { isPluginAvailable: x => x === 'Carpeta', Plugins: { Carpeta: P } }, location: { href: 'https://radio.example/app/' }, document: { createElement: () => ({ canPlayType: () => '' }) } }, desat = {};
    assert.equal(manera(win), 'android');
    const memoria = { llegeix: async k => desat[k], desa: async (k, v) => { desat[k] = structuredClone(v); } }, c = crea({ win, memoria });
    await c.tria(); await c.posa('');
    assert.deepEqual(await c.adreca('carpeta:Vells/Ona.mp3'), { url: 'https://radio.example/app/__carpeta__/?t=content%3A%2F%2Farbre%2FMusica&d=p%3AVells%2FOna.mp3', blob: false });
    const d = crea({ win, memoria });
    await d.recorda();
    assert.deepEqual([d.grups()[0].tancada, titols(d.grups()[0])], [false, ['Gel', 'Ona']], 'l\'endemà s\'obre sola');
    assert.deepEqual(await d.esborra('', ['carpeta:Vells/Ona.mp3', 'carpeta:Gel.mp3']), ['carpeta:Vells/Ona.mp3']);
    await d.treu('');
    assert.deepEqual([crides.at(-1), desat.dirs], [['oblida', 'content://arbre/Musica'], []]);
});

test('a l\'app per a Mac 1.2, la llegeix el motor i el que s\'esborra va a la Paperera', async () => {
    const demanat = [], win = { __RADIO_MAC__: true, __TRACKS_BOOTSTRAP__: { token: 'prova' }, location: { origin: 'http://127.0.0.1:8765' }, document: { createElement: () => ({ canPlayType: () => 'maybe' }) },
        webkit: { messageHandlers: { carpeta: { postMessage: async x => { demanat.push(x); return x.fes === 'tria' ? '/Users/algu/Música/Trance' : x.fes === 'esborra' ? x.camins : true; } } } },
        fetch: async u => ({ ok: true, json: async () => ({ cancons: ['Vells/Ona.aiff', 'Gel.mp3'] }), u }) }, desat = {};
    assert.equal(manera(win), 'mac');
    const c = crea({ win, memoria: { llegeix: async k => desat[k], desa: async (k, v) => { desat[k] = v; } } });
    await c.tria(); await c.posa('');
    assert.deepEqual([c.grups()[0].nom, titols(c.grups()[0]), c.pot()], ['Trance', ['Gel', 'Ona'], 'paperera']);
    assert.equal((await c.adreca('carpeta:Vells/Ona.aiff')).url, 'http://127.0.0.1:8765/api/carpeta/fitxer?dir=%2FUsers%2Falgu%2FM%C3%BAsica%2FTrance&cami=Vells%2FOna.aiff&token=prova');
    assert.deepEqual(await c.esborra('', ['carpeta:Gel.mp3']), ['carpeta:Gel.mp3']);
    assert.deepEqual(demanat.at(-1), { fes: 'esborra', dir: '/Users/algu/Música/Trance', camins: ['Gel.mp3'] });
});

test('si no s\'ha pogut llegir no es diu que sigui buida, i es distingeix un motor d\'abans', async () => {
    for (const [status, estat] of [[404, 'vella'], [500, 'error']]) {
        const win = { __RADIO_MAC__: true, __TRACKS_BOOTSTRAP__: { token: 'prova' }, location: { origin: 'http://127.0.0.1:8765' }, document: { createElement: () => ({ canPlayType: () => '' }) },
            webkit: { messageHandlers: { carpeta: { postMessage: async () => '/Users/algu/Downloads' } } }, fetch: async () => ({ ok: false, status }) };
        const c = crea({ win, memoria: { llegeix: async () => undefined, desa: async () => {} } });
        assert.deepEqual([await c.tria(), c.grups()], [{ estat }, []]);
    }
    const c = crea(chrome(() => { throw new Error('no s\'hi pot entrar'); }));
    assert.deepEqual(await c.tria(), { estat: 'error' });
});

test('va amb l\'app: s\'hi carrega, es desa per a quan no hi ha xarxa i té els textos en tots els idiomes', () => {
    const f = n => readFileSync(new URL('../' + n, import.meta.url), 'utf8');
    assert.ok(f('sw.js').includes("'./carpeta.js'") && f('index.html').indexOf('carpeta.js') < f('index.html').indexOf('src="dj.js"'));
    const { TEXTOS } = createRequire(import.meta.url)('../dj.js');
    for (const [l, t] of Object.entries(TEXTOS)) for (const k of ['carpeta', 'carpetaBuida', 'carpetaError', 'carpetaVella', 'carpetaNom', 'carpetaObre', 'tancada', 'obreApp', 'mes']) assert.ok(t[k], l + '.' + k);
});
