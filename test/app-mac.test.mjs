// L'app per a Mac: el motor i la web van a dins, i la web s'actualitza sola.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fitxersDe, actualitzaWeb, triaWeb } from '../tracks-engine/web.mjs';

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
