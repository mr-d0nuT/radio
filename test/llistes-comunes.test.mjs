// Les llistes de l'app i les de cada navegador són les mateixes: com s'ajunten, i el motor que les guarda.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { StateStore } from '../tracks-engine/state.mjs';
import { createTracksServer } from '../tracks-engine/server.mjs';
const { ajunta, petges } = createRequire(import.meta.url)('../llistes-comunes.js');

const can = title => ({ title, artist: 'Veïna', query: 'Veïna ' + title });
const pl = (id, titols, mes = {}) => ({ id, name: 'Llista ' + id, type: 'propia', tracks: titols.map(can), ...mes });
const noms = r => r.llistes.map(x => x.id + ':' + x.tracks.map(y => y.title).join('+')).join(' ');

test('un navegador buit rep les llistes de l\'app, i no n\'esborra cap', () => {
    const app = [pl('a', ['Sol', 'Lluna']), pl('b', ['Mar'])], r = ajunta([], app, {});
    assert.equal(noms(r), 'a:Sol+Lluna b:Mar'); assert.ok(r.canvia && !r.puja);
    const buit = ajunta([{ id: 'preferides', tracks: [] }], app, petges(app));      // li han esborrat les dades
    assert.equal(noms(buit), 'preferides: a:Sol+Lluna b:Mar');
});

test('la primera a arribar-hi hi puja les seves; si res no canvia, no es mou res', () => {
    const app = [pl('a', ['Sol'])], r = ajunta(app, [], {}); assert.ok(r.puja && !r.canvia);
    const ja = ajunta(app, app, petges(app)); assert.ok(!ja.puja && !ja.canvia);
});

test('esborrar, canviar i afegir passen a l\'altre costat', () => {
    const era = [pl('a', ['Sol']), pl('b', ['Mar'])], v = petges(era);
    assert.equal(noms(ajunta([era[1]], era, v)), 'b:Mar');                          // esborrada aquí
    assert.equal(noms(ajunta(era, [era[1]], v)), 'b:Mar');                          // esborrada allà
    assert.equal(noms(ajunta([pl('a', ['Sol', 'Neu']), era[1]], era, v)), 'a:Sol+Neu b:Mar');
    assert.equal(noms(ajunta(era, [pl('a', []), era[1]], v)), 'a: b:Mar');
    assert.equal(noms(ajunta([pl('c', ['Nou']), ...era], era, v)), 'c:Nou a:Sol b:Mar');
});

test('canviada als dos llocs alhora no perd cançons, i qui l\'esborra no guanya qui l\'ha canviada', () => {
    const era = [pl('a', ['Sol'])], v = petges(era);
    assert.equal(noms(ajunta([pl('a', ['Sol', 'Neu'])], [pl('a', ['Sol', 'Vent'])], v)), 'a:Sol+Vent+Neu');
    assert.equal(noms(ajunta([], [pl('a', ['Sol', 'Vent'])], v)), 'a:Sol+Vent');
});

test('la que un ja ha baixat i l\'altre encara no és la mateixa: no surt dos cops, i es queda baixada', () => {
    const era = [pl('a', ['Sol', 'Neu'])], v = petges(era), nua = titol => ({ artist: 'Pi', title: titol, query: 'Pi ' + titol }), feta = titol => ({ ...nua(titol), dlId: 'd' + titol });
    const a = [pl('a', [], { tracks: [feta('Sol'), nua('Neu')] })], b = [pl('a', [], { tracks: [nua('Sol'), feta('Neu'), nua('Vent')] })];
    for (const r of [ajunta(a, b, v), ajunta(b, a, v)]) assert.deepEqual(r.llistes[0].tracks.map(x => x.title + (x.dlId ? '!' : '')), ['Sol!', 'Neu!', 'Vent']);
});

test('la mateixa llista importada als dos llocs surt un sol cop', () => {
    const url = 'https://exemple.invalid/llista/1';
    assert.equal(noms(ajunta([pl('x', ['Sol'], { url })], [pl('y', ['Sol'], { url })], {})), 'y:Sol');
});

test('el motor les guarda, no deixa trepitjar una versió més nova i avisa els altres', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-comunes-'));
    process.env.TRACKS_DOWNLOAD_DIR = path.join(dir, 'musica');
    const store = new StateStore(dir), dits = [];
    const s = createTracksServer({ engine: new EventEmitter(), store }); s.ws.broadcast = (ev, d) => dits.push([ev, d]);
    await new Promise(r => s.server.listen(0, '127.0.0.1', r));
    const u = `http://127.0.0.1:${s.server.address().port}/api/llistes`, h = { Origin: 'https://mr-d0nut.github.io', 'Content-Type': 'application/json' };
    const posa = body => fetch(u, { method: 'PUT', headers: h, body: JSON.stringify(body) }).then(r => r.json());
    try {
        assert.equal((await fetch(u, { headers: { Origin: 'https://un-altre.invalid' } })).status, 401);
        assert.deepEqual(await (await fetch(u, { headers: h })).json(), { rev: 0, llistes: [] });
        assert.deepEqual(await posa({ base: 0, llistes: [pl('a', ['Sol'])] }), { rev: 1 });
        const vell = await posa({ base: 0, llistes: [] }); assert.ok(vell.conflicte && vell.rev === 1 && vell.llistes.length === 1);
        assert.deepEqual(dits, [['llistes', { rev: 1 }]]);
        assert.equal(new StateStore(dir).getLlistes().llistes[0].id, 'a');
    } finally { await s.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
