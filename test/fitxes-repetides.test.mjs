// Una cançó esborrada al Finder i baixada un altre cop: un arxiu, una fitxa. I les llistes, intactes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { StateStore } from '../tracks-engine/state.mjs';

function casa(t) {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-rep-')), dir = path.join(home, 'Music', 'Soulseek'), dades = path.join(home, 'dades');
    t.after(() => fs.rmSync(home, { recursive: true, force: true }));
    const obre = () => new StateStore(dades, { plataforma: 'darwin', home }), store = obre();
    const baixa = (id, nom, addedAt) => { const localPath = path.join(dir, nom); fs.writeFileSync(localPath, 'so'); store.addLibraryItem({ id, title: nom, localPath, size: 2, addedAt }); return localPath; };
    return { store, baixa, obre, ids: s => s.getLibrary().map(x => x.id).sort() };
}
const llista = (...ids) => [{ id: 'l', name: 'L', tracks: ids.map(dlId => ({ title: dlId, dlId })) }];

test('en tornar-la a baixar, la fitxa vella se\'n va, i l\'arxiu no', t => {
    const { store, baixa, obre, ids } = casa(t), p = baixa('vella', 'A.mp3', 1);
    baixa('altra', 'B.mp3', 2);
    store.saveLlistes(llista('altra'), 0);
    fs.unlinkSync(p); assert.deepEqual(ids(store), ['altra']);
    baixa('nova', 'A.mp3', 3);
    assert.deepEqual(ids(store), ['altra', 'nova']); assert.ok(fs.existsSync(p));
    assert.deepEqual(ids(obre()), ['altra', 'nova'], 'ni en tornar a engegar');
});

test('les que ja estaven repetides es netegen soles; la que encara és en una llista es queda', t => {
    const { store, baixa, obre, ids } = casa(t), a = baixa('a2', 'A.mp3', 5), b = baixa('b2', 'B.mp3', 6);
    store.saveLlistes(llista('a2', 'b1', 'b2', 'perduda'), 0);
    const x = JSON.parse(fs.readFileSync(store.libraryPath, 'utf8'));
    fs.writeFileSync(store.libraryPath, JSON.stringify([...x, { id: 'a1', localPath: a, addedAt: 1 }, { id: 'b1', localPath: b, addedAt: 2 }]));
    const abans = fs.readFileSync(store.llistesPath, 'utf8');
    assert.deepEqual(ids(obre()), ['a2', 'b1', 'b2']);
    assert.equal(fs.readFileSync(store.llistesPath, 'utf8'), abans, 'les llistes no es toquen mai');
});

test('sense saber quines llistes hi ha, no es treu res', t => {
    const { store, baixa, ids } = casa(t); baixa('x1', 'X.mp3', 1); baixa('x2', 'X.mp3', 2);
    assert.deepEqual(ids(store), ['x1', 'x2']);
});
