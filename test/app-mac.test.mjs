// L'app per a Mac: el motor i la web van a dins, i la web s'actualitza sola.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fitxersDe, actualitzaWeb, triaWeb } from '../tracks-engine/web.mjs';
import { createTracksServer } from '../tracks-engine/server.mjs';
import { StateStore } from '../tracks-engine/state.mjs';

const ARREL = path.resolve(import.meta.dirname, '..');
const llegeix = f => fs.readFileSync(path.join(ARREL, f), 'utf8');
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'radio-web-'));
const REMOT = {
    'sw.js': "const CLOSCA = [\n './', './index.html', './a.js', './sw.js', './../../fora.js', './icona.png'\n];",
    'index.html': '<html><script src="a.js"></script></html>',
    'a.js': 'nou()', 'icona.png': 'png',
};
const xarxa = (fitxers = REMOT) => async url => {
    const f = new URL(url).pathname.split('/').pop();
    return f in fitxers ? new Response(fitxers[f]) : new Response('no', { status: 404 });
};

test('la llista de fitxers surt del sw.js, i cap no pot sortir de la carpeta', () => {
    assert.deepEqual(fitxersDe(REMOT['sw.js']), ['index.html', 'a.js', 'sw.js', 'icona.png']);
    const reals = fitxersDe(llegeix('sw.js'));
    for (const f of ['index.html', 'tracks.js', 'botons.js', 'altaveus.js']) assert.ok(reals.includes(f), f);
    for (const f of reals) assert.ok(fs.existsSync(path.join(ARREL, f)), f);
});

test('baixa la web sencera i a partir de llavors és la que es fa servir', async () => {
    const d = temp(), desti = path.join(d, 'web'), dins = path.join(d, 'dins');
    fs.mkdirSync(dins); fs.writeFileSync(path.join(dins, 'index.html'), 'vella</html>');
    assert.equal(triaWeb({ desti, dins }), dins);
    assert.equal(await actualitzaWeb({ desti, base: 'https://x.example/radio/', fetch: xarxa() }), true);
    assert.equal(triaWeb({ desti, dins }), desti);
    assert.equal(fs.readFileSync(path.join(desti, 'a.js'), 'utf8'), 'nou()');
});

test('si falta un fitxer, no hi ha xarxa o la pàgina ve tallada, es queda la que hi havia', async () => {
    const d = temp(), desti = path.join(d, 'web');
    fs.mkdirSync(desti); fs.writeFileSync(path.join(desti, 'index.html'), 'bona</html>');
    const { 'a.js': _, ...coix } = REMOT;
    for (const f of [xarxa(coix), async () => { throw new TypeError('sense xarxa'); }, xarxa({ ...REMOT, 'index.html': '<html><scr' })]) {
        assert.equal(await actualitzaWeb({ desti, base: 'https://x.example/radio/', fetch: f }), false);
        assert.equal(fs.readFileSync(path.join(desti, 'index.html'), 'utf8'), 'bona</html>');
    }
    assert.deepEqual(fs.readdirSync(d), ['web'], 'no deixa restes');
});

test("l'avís de la web: al Mac l'app, a Android l'apk, i cap ordre de terminal", () => {
    const { bridgeButtons } = createRequire(import.meta.url)('../tracks.js');
    const ids = p => bridgeButtons(p).map(b => b.id);
    assert.deepEqual(ids('mac'), ['obre-mac', 'baixa-mac']);
    assert.deepEqual(ids('android'), ['baixa-apk']);
    assert.deepEqual(ids('altres'), ['baixa-mac', 'baixa-apk']);
    const js = llegeix('tracks.js');
    assert.doesNotMatch(js, /index\.mjs --serve-radio/);
    assert.match(js, /donutradio:\/\/obre/);
    assert.match(llegeix('mac/Info.plist'), /<string>donutradio<\/string>/);
});

test('les carpetes de cançons: només les triades, només cançons, i cap camí no en surt', async () => {
    const dades = temp(), dir = path.join(temp(), 'Música'), fora = path.join(path.dirname(dir), 'secret.mp3');
    fs.mkdirSync(path.join(dir, 'Vells', '.amagada'), { recursive: true });
    fs.writeFileSync(fora, 'fora');
    for (const f of ['Gel.mp3', 'Vells/Ona.aiff', 'portada.jpg', '.ocult.mp3', 'Vells/.amagada/x.mp3']) fs.writeFileSync(path.join(dir, f), '0123456789');
    fs.symlinkSync(fora, path.join(dir, 'drecera.mp3'));
    const { server, close } = createTracksServer({ engine: { on() {}, status: 'offline' }, store: { dataDir: dades, data: { apiToken: 'prova' }, getLibrary: () => [] } });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const demana = (cami, q, mes = {}) => fetch(`http://127.0.0.1:${server.address().port}${cami}?` + new URLSearchParams({ dir, token: 'prova', ...q }), mes);
    try {
        assert.equal((await demana('/api/carpeta')).status, 403, 'encara no s\'ha triat');
        fs.writeFileSync(path.join(dades, 'carpetes.json'), JSON.stringify([dir]));
        assert.equal((await demana('/api/carpeta', { token: 'dolent' })).status, 401);
        assert.deepEqual(await (await demana('/api/carpeta')).json(), { cancons: ['Gel.mp3', 'Vells/Ona.aiff'] });
        assert.equal((await demana('/api/carpeta', { dir: path.dirname(dir) })).status, 403);
        const tros = await demana('/api/carpeta/fitxer', { cami: 'Vells/Ona.aiff' }, { headers: { Range: 'bytes=2-4' } });
        assert.deepEqual([tros.status, tros.headers.get('content-type'), await tros.text()], [206, 'audio/aiff', '234']);
        for (const cami of ['portada.jpg', '../secret.mp3', 'drecera.mp3', 'no-hi-es.mp3', '']) assert.equal((await demana('/api/carpeta/fitxer', { cami })).status, 404, cami);
    } finally { await close(); }
});

test('esborrar unes quantes cançons de cop: una sola escriptura i un sol avís, i només les demanades', async () => {
    const dades = temp(), cancons = ['a', 'b', 'c'].map(id => { const localPath = path.join(dades, id + '.mp3'); fs.writeFileSync(localPath, id); return { id, localPath, title: id }; });
    fs.writeFileSync(path.join(dades, 'library.json'), JSON.stringify(cancons));
    process.env.TRACKS_DOWNLOAD_DIR = path.join(dades, 'musica');
    const store = new StateStore(dades); delete process.env.TRACKS_DOWNLOAD_DIR;
    let desades = 0; const desa = store._desaLibrary; store._desaLibrary = function () { desades++; return desa.call(this); };
    const { server, ws, close } = createTracksServer({ engine: { on() {}, status: 'offline' }, store });
    let avisos = 0; const avisa = ws.broadcast; ws.broadcast = function (e, d) { if (e === 'library') avisos++; return avisa.call(this, e, d); };
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const demana = (cami, o) => fetch(`http://127.0.0.1:${server.address().port}${cami}?token=${store.data.apiToken}`, o);
    try {
        assert.equal((await (await demana('/api/config')).json()).esborra, true);
        const r = await demana('/api/library/esborra', { method: 'POST', body: JSON.stringify({ ids: ['a', 'c', 'no-hi-es', '../b'] }) });
        assert.deepEqual(await r.json(), { ids: ['a', 'c'] });
        assert.deepEqual(['a', 'b', 'c'].map(id => fs.existsSync(path.join(dades, id + '.mp3'))), [false, true, false]);
        assert.deepEqual(store.getLibrary().map(x => x.id), ['b']);
        assert.deepEqual([desades, avisos], [1, 1]);
        assert.equal((await demana('/api/library/esborra', { method: 'POST', body: '{"ids":"a"}' })).status, 400);
    } finally { await close(); }
});

test('la mateixa versió a tot arreu: quines són cançons ho saben igual la web, el motor i l\'app', () => {
    const swift = llegeix('mac/carpetes.swift').match(/Set<String> = \[([^\]]*)\]/)[1].match(/\w+/g).sort();
    const motor = [...llegeix('tracks-engine/carpetes.mjs').matchAll(/'\.(\w+)':/g)].map(m => m[1]).sort();
    assert.deepEqual(swift, motor);
    const java = llegeix('app-android/android/app/src/main/java/cat/mrdonut/radio/Baixada.java').match(/\(\?i\)\.\+\\\\\.\(([^)]*)\)/)[1].split('|').sort();
    assert.deepEqual([...java, 'aif', 'aiff'].sort(), motor);
    assert.ok(llegeix('carpeta.js').includes('/\\.(' + 'mp3|m4a|aac|flac|wav|ogg|oga|opus' + ')$/i'));
});
