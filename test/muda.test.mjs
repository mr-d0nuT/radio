import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { StateStore } from '../tracks-engine/state.mjs';
import { execFileSync } from 'node:child_process';
import { creaMuda, nomArxiu, TAULER } from '../tracks-engine/muda.mjs';
import { createTracksServer } from '../tracks-engine/server.mjs';

delete process.env.TRACKS_DOWNLOAD_DIR;
const dorm = ms => new Promise(r => setTimeout(r, ms));

/** Una casa de mentida, amb cançons a Música/Soulseek i un motor que no es connecta enlloc. */
function casa(t, noms = ['A.mp3', 'B.mp3', 'Disc/C.flac'], mes = {}) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'trk-muda-'))), dades = path.join(home, '.tracks-engine'), vella = path.join(home, 'Music', 'Soulseek');
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const posa = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
  fs.mkdirSync(vella, { recursive: true });
  posa(path.join(dades, 'config.json'), JSON.stringify({ apiToken: 'x', downloadDir: vella, sharedDirs: [vella, '/altra'], username: 'u' }));
  posa(path.join(dades, 'library.json'), JSON.stringify(noms.map((n, i) => ({ id: 'id' + i, title: n, localPath: posa(path.join(vella, n), 'so de ' + n), size: 3 }))));
  const c = { home, dades, vella, posa, dir: n => { const p = path.join(home, n); fs.mkdirSync(p, { recursive: true }); return p; } };
  c.obre = () => {
    c.store = new StateStore(dades, { plataforma: 'darwin', home });
    c.engine = Object.assign(new EventEmitter(), { downloads: new Map(), rescans: 0, rescanShares() { c.engine.rescans++; } });
    return c;
  };
  c.obre();
  c.muda = (dir, opcions = {}) => (c.m = creaMuda({ store: c.store, engine: c.engine, tria: async (...a) => { c.tauler = a; return dir; }, reposa: 5, ...mes, ...opcions }));
  c.fi = async () => { for (let i = 0; i < 400 && ['tria', 'va'].includes(c.m.estat().estat); i++) await dorm(5); await dorm(5); return c.m.estat(); };
  c.desada = () => JSON.parse(fs.readFileSync(path.join(dades, 'library.json'), 'utf8'));
  c.config = () => JSON.parse(fs.readFileSync(path.join(dades, 'config.json'), 'utf8'));
  return c;
}
/** Un altre disc: el sistema no deixa canviar-hi de lloc, s'ha de copiar. */
const altreDisc = { rename() { throw Object.assign(new Error('EXDEV'), { code: 'EXDEV' }); } };
const bones = (c, dir) => {
  for (const x of c.store.getLibrary()) { assert.ok(x.localPath.startsWith(dir + path.sep), x.localPath); assert.equal(fs.readFileSync(x.localPath, 'utf8'), 'so de ' + x.title); }
};

/** Fins que ha acabat d'endreçar: tornar a mirar els compartits és el darrer que fa. */
const repassada = async (c, n) => { for (let i = 0; i < 300 && c.engine.rescans < n; i++) await dorm(10); assert.equal(c.engine.rescans, n); };
for (const [on, opcions] of [['al mateix disc', {}], ['a un altre disc', altreDisc]]) {
  test(`tota la Biblioteca va a la carpeta nova, ${on}: mateixos identificadors, i les noves també hi aniran`, async t => {
    const c = casa(t), nova = c.dir('Discos/Meva');
    c.muda(nova, opcions).tria('ca');
    const r = await c.fi();
    assert.equal(r.estat, 'fet'); assert.equal(r.nom, 'Meva'); assert.equal(r.falten, 0);
    assert.match(c.tauler[0], /3 cançons/); assert.equal(c.tauler[2], path.dirname(c.vella));
    bones(c, nova);
    assert.deepEqual(c.desada().map(x => x.id).sort(), ['id0', 'id1', 'id2']);
    assert.ok(fs.existsSync(path.join(nova, 'Disc', 'C.flac')), 'amb les carpetes de dins');
    assert.equal(c.config().downloadDir, nova); assert.deepEqual(c.config().sharedDirs, [nova, '/altra']); assert.equal(c.config().mudaDe, undefined);
    assert.ok(!fs.existsSync(c.vella), 'la vella, buida, ja no hi és');
    assert.ok(!fs.readdirSync(nova).some(n => n.startsWith('.muda')));
    assert.ok(c.engine.rescans);
    c.obre(); bones(c, nova);
  });
}
test('les llistes no se\'n toquen', async t => {
  const c = casa(t), llistes = [{ id: 'l', name: 'Festa', tracks: [{ title: 'A', dlId: 'id0' }] }];
  c.store.saveLlistes(llistes, 0);
  c.muda(c.dir('Nova')).tria('ca'); await c.fi();
  assert.deepEqual(c.obre().store.getLlistes().llistes, llistes);
  assert.ok(c.store.getLibraryItem('id0'));
});
const LLISTES = [{ id: 'favs', tracks: [{ dlId: 'id1' }] }, { id: 'l1', name: 'Festa: "Estiu"/90s?', tracks: [{ dlId: 'id0' }, { title: 'sense baixar' }] }, { id: 'l2', name: 'Calma', tracks: [{ dlId: 'id0' }, { dlId: 'id1' }] }];
const arbre = (dir, dins = '') => fs.readdirSync(path.join(dir, dins), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? arbre(dir, path.join(dins, e.name)) : [path.join(dins, e.name).split(path.sep).join('/')])).sort();
const FESTA = "Festa - 'Estiu'-90s";

for (const [on, opcions] of [['al mateix disc', {}], ['a un altre disc', altreDisc]]) {
  test(`una carpeta per a cada llista, amb els noms de la Biblioteca, ${on}; i si en canvien, també al disc`, async t => {
    const c = casa(t), nova = c.dir('Nova');
    c.store.saveLlistes(LLISTES, 0);
    // Un altre disc ho és per anar-hi, no per canviar de nom a dins
    c.muda(nova, opcions.rename ? { rename: (a, b) => (a.startsWith(c.vella) ? opcions.rename() : fs.renameSync(a, b)) } : {}).tria('ca', { id0: 'Banda Blava - Mar/Cel', id1: 'Nit' }); assert.equal((await c.fi()).estat, 'fet');
    assert.deepEqual(arbre(nova), ['Calma/Nit.mp3', 'Disc/C.flac', FESTA + '/Banda Blava - Mar-Cel.mp3']); bones(c, nova);
    // Un altre nom de llista, i una cançó que deixa de ser-ne
    const mes = JSON.parse(JSON.stringify(LLISTES)); mes[1].name = 'Hivern'; mes[2].tracks.pop();
    c.store.saveLlistes(mes, 1); c.m.ordena(0); await repassada(c, 2);
    assert.deepEqual(arbre(nova), ['Disc/C.flac', 'Hivern/Banda Blava - Mar-Cel.mp3', 'Nit.mp3']);
    assert.ok(!fs.existsSync(path.join(nova, FESTA)) && !fs.existsSync(path.join(nova, 'Calma')), 'les buides, fora');
    // Un altre nom de cançó: també si només canvia una majúscula, i mai no surt de la carpeta
    c.store.posaNoms({ id0: 'banda blava - Mar-Cel', id1: '../../fora' }); c.m.ordena(0); await repassada(c, 3);
    assert.deepEqual(arbre(nova), ['Disc/C.flac', 'Hivern/banda blava - Mar-Cel.mp3', '-..-fora.mp3'].sort()); bones(c, nova);
    const abans = c.engine.rescans; c.m.ordena(0); await dorm(60); assert.equal(c.engine.rescans, abans, 'si tot és al seu lloc, res');
    c.obre(); bones(c, nova); assert.equal(c.store.data.ordenada, true); assert.equal(c.store.getLibraryItem('id1').nom, '../../fora');
  });
}
test('triant la carpeta on ja és, s\'ordena allà mateix; un segon cop ja no hi ha res a fer', async t => {
  const c = casa(t); c.store.saveLlistes(LLISTES, 0);
  c.muda(c.vella).tria('ca', { id0: 'Igual', id1: 'Igual' }); assert.equal((await c.fi()).estat, 'fet');
  assert.deepEqual(arbre(c.vella), ['Calma/Igual.mp3', 'Disc/C.flac', FESTA + '/Igual.mp3']);
  c.m.tria('ca'); assert.equal((await c.fi()).estat, 'mateixa');
});
test('dues que es diuen igual conviuen, i no ballen de nom cada vegada', async t => {
  const c = casa(t); c.store.saveLlistes([{ id: 'l', name: 'Una', tracks: [{ dlId: 'id0' }, { dlId: 'id1' }] }], 0);
  c.muda(c.vella).tria('ca', { id0: 'Igual', id1: 'Igual' }); assert.equal((await c.fi()).estat, 'fet');
  const ara = arbre(c.vella); assert.deepEqual(ara, ['Disc/C.flac', 'Una/Igual (1).mp3', 'Una/Igual.mp3']); bones(c, c.vella);
  c.m.ordena(0); await dorm(60); assert.deepEqual(arbre(c.vella), ara); assert.equal(c.engine.rescans, 1);
});
test('si dues fitxes són del mateix arxiu, totes dues el segueixen', async t => {
  const c = casa(t); c.store.library.push({ ...c.store.getLibraryItem('id0'), id: 'bis' });
  c.store.saveLlistes([{ id: 'l', name: 'Una', tracks: [{ dlId: 'id0' }] }, { id: 'm', name: 'Dues', tracks: [{ dlId: 'bis' }] }], 0);
  c.muda(c.vella).tria('ca'); await c.fi();
  for (let i = 0; i < 3; i++) { c.m.ordena(0); await dorm(40); }
  assert.equal(c.store.getLibrary().length, 4); assert.equal(c.store.getLibraryItem('id0').localPath, c.store.getLibraryItem('bis').localPath);
  assert.ok(c.engine.rescans <= 1, 'i no el van passant d\'una carpeta a l\'altra');
});
test('sense haver-la ordenada, un canvi de llista no mou res, i un nom de cançó només canvia el seu arxiu', async t => {
  const c = casa(t); c.store.saveLlistes(LLISTES, 0); c.muda('');
  c.store.posaNoms({ id2: 'Nou' }); c.m.ordena(0); await dorm(60);
  assert.deepEqual(arbre(c.vella), ['A.mp3', 'B.mp3', 'Disc/Nou.flac']);
});
test('nomArxiu: val a qualsevol disc', () => {
  for (const [a, b] of [['AC/DC: T.N.T.', 'AC-DC - T.N.T'], ['..', ''], ['  a \\ b?* ', 'a - b'], ['nul', 'nul_'], ['é'.repeat(200), 'é'.repeat(90)], [undefined, '']]) assert.equal(nomArxiu(a), b);
});
test('mai no trepitja res del que ja hi havia, i el que no és de la Biblioteca es queda on era', async t => {
  const c = casa(t), nova = c.dir('Nova');
  c.posa(path.join(nova, 'A.mp3'), 'una altra'); c.posa(path.join(c.vella, 'a mitges.flac'), 'x');
  c.muda(nova).tria('es');
  const r = await c.fi();
  assert.equal(r.queden, 1); assert.equal(r.de, 'Soulseek');
  assert.equal(fs.readFileSync(path.join(nova, 'A.mp3'), 'utf8'), 'una altra');
  assert.equal(c.store.getLibraryItem('id0').localPath, path.join(nova, 'A (1).mp3'));
  assert.ok(fs.existsSync(path.join(c.vella, 'a mitges.flac')));
  bones(c, nova);
});
test('a la carpeta de sobre, i a una de dins, també', async t => {
  const c = casa(t), sobre = path.dirname(c.vella);
  c.muda(sobre).tria('ca'); assert.equal((await c.fi()).estat, 'fet');
  assert.equal(c.store.getLibraryItem('id0').localPath, path.join(sobre, 'A.mp3')); bones(c, sobre);
  const d = casa(t), endins = path.join(d.vella, 'Nova'); fs.mkdirSync(endins);
  d.muda(endins).tria('ca'); assert.equal((await d.fi()).estat, 'fet');
  assert.equal(d.store.getLibraryItem('id2').localPath, path.join(endins, 'Disc', 'C.flac')); bones(d, endins);
});
test('si es deixa córrer, si és la mateixa o si no pot ser, no es mou res', async t => {
  const c = casa(t), abans = fs.readFileSync(path.join(c.dades, 'library.json'), 'utf8');
  for (const [dir, estat] of [['', 'res'], [c.vella, 'mateixa'], [c.home, 'no'], [c.dades, 'no'], [path.join(c.home, 'no hi es'), 'no'], [path.parse(c.home).root, 'no']]) {
    c.muda(dir).tria('ca'); assert.equal((await c.fi()).estat, estat, dir);
  }
  assert.equal(fs.readFileSync(path.join(c.dades, 'library.json'), 'utf8'), abans);
  assert.equal(c.config().downloadDir, c.vella);
});
test('si una falla, les altres van i aquella segueix sonant on era; tornant-hi, s\'acaba', async t => {
  const c = casa(t), nova = c.dir('Nova');
  c.muda(nova, { rename(a, b) { if (a.endsWith('B.mp3')) throw Object.assign(new Error('x'), { code: 'EPERM' }); fs.renameSync(a, b); } }).tria('ca');
  const r = await c.fi();
  assert.equal(r.estat, 'mig'); assert.equal(r.falten, 1);
  assert.equal(c.store.getLibrary().length, 3); assert.equal(c.store.getLibraryItem('id1').localPath, path.join(c.vella, 'B.mp3'));
  c.muda(nova).tria('ca'); assert.equal((await c.fi()).estat, 'fet'); bones(c, nova);
  assert.equal(c.config().mudaDe, undefined);
});
test('si no hi cap, es diu abans de començar i no es mou res; i el que diu que cal és més del que hi ha', async t => {
  const c = casa(t), nova = c.dir('Nova'), stat = fs.statSync, statfs = fs.statfsSync;
  fs.statSync = (p, ...a) => { const s = stat(p, ...a); if (String(p) === nova) s.dev = -1; return s; };
  fs.statfsSync = () => ({ bavail: 40, bsize: 1e6 });
  t.after(() => { fs.statSync = stat; fs.statfsSync = statfs; });
  c.muda(nova).tria('ca');
  const r = await c.fi();
  assert.equal(r.estat, 'espai'); assert.ok(parseFloat(r.cal) > parseFloat(r.hiHa), r.cal + ' / ' + r.hiHa);
  assert.equal(c.config().downloadDir, c.vella); assert.deepEqual(fs.readdirSync(nova), []);
});
test('si el disc nou s\'omple a mig copiar, s\'atura i no es perd cap cançó', async t => {
  const c = casa(t), nova = c.dir('Nova'), copia = fs.promises.copyFile;
  let n = 0;
  fs.promises.copyFile = async (a, b) => { if (++n > 1) { fs.writeFileSync(b, 'mig'); throw Object.assign(new Error('ple'), { code: 'ENOSPC' }); } return copia(a, b); };
  t.after(() => { fs.promises.copyFile = copia; });
  c.muda(nova, altreDisc).tria('ca');
  const r = await c.fi();
  assert.equal(r.estat, 'mig'); assert.equal(r.motiu, 'espai'); assert.equal(r.falten, 2);
  assert.equal(c.store.getLibrary().length, 3);
  for (const x of c.store.getLibrary()) assert.equal(fs.readFileSync(x.localPath, 'utf8'), 'so de ' + x.title);
  assert.ok(!fs.readdirSync(nova).some(x => x.startsWith('.muda')));
});
test('si es tanca a mig fer, en tornar a obrir hi són totes i es continua', async t => {
  const c = casa(t), nova = c.dir('Nova');
  // Tallat just després de moure la primera, sense haver-ho desat
  c.store.posaCarpeta({ downloadDir: nova, sharedDirs: [nova, c.vella], mudaDe: c.vella });
  fs.renameSync(path.join(c.vella, 'A.mp3'), path.join(nova, 'A.mp3'));
  c.obre();
  assert.equal(c.store.getLibrary().length, 3);
  c.muda('').continua(); assert.equal((await c.fi()).estat, 'fet');
  bones(c, nova); assert.deepEqual(c.config().sharedDirs, [nova]);
});
test('el que s\'estava baixant hi va quan acaba, i el que feia cua ja s\'hi baixa', async t => {
  const c = casa(t), nova = c.dir('Nova'), mig = c.posa(path.join(c.vella, 'D.mp3'), 'so de');
  c.engine.downloads.set('d', { id: 'd', state: 'downloading', localPath: mig }); c.engine.downloads.set('e', { id: 'e', state: 'queued', localPath: path.join(c.vella, 'E.mp3') });
  c.muda(nova).tria('ca'); await c.fi();
  assert.equal(c.engine.downloads.get('e').localPath, path.join(nova, 'E.mp3'));
  assert.equal(c.engine.downloads.get('d').localPath, mig, 'mentre s\'escriu, no es toca');
  fs.writeFileSync(mig, 'so de D'); c.engine.downloads.get('d').state = 'completed';
  c.store.addLibraryItem({ id: 'd', title: 'D', localPath: mig }); c.engine.emit('library', []);
  await dorm(40);
  bones(c, nova); assert.equal(c.engine.downloads.get('d').localPath, path.join(nova, 'D.mp3'));
});
test('amb el disc de les cançons desendollat, el motor engega i les cançons tornen quan torna', t => {
  const c = casa(t), disc = path.join(c.home, 'Disc');
  fs.writeFileSync(disc, 'aquí no es pot crear cap carpeta');
  c.store.posaCarpeta({ downloadDir: path.join(disc, 'Meva') });
  const err = console.error; console.error = () => {}; t.after(() => { console.error = err; });
  assert.doesNotThrow(() => { c.obre(); c.store.saveConfig({ username: 'v' }); });
  assert.equal(c.store.data.downloadDir, path.join(disc, 'Meva'));
});
test('el servidor: només des del mateix ordinador, amb el token, i mai diu la web a quina carpeta', async t => {
  const c = casa(t), nova = c.dir('Nova'); let cops = 0;
  const engine = Object.assign(c.engine, { getStatus: () => ({}), listDownloads: () => [] });
  const { server, close } = createTracksServer({ engine, store: c.store, triaCarpeta: async () => { cops++; await dorm(20); return nova; } });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(close);
  const crida = (cami, o = {}) => fetch(`http://127.0.0.1:${server.address().port}${cami}`, { ...o, headers: { ...(o.sense ? {} : { Authorization: 'Bearer x' }), 'Content-Type': 'application/json' } });
  assert.equal((await crida('/api/muda', { method: 'POST', sense: true })).status, 401);
  assert.equal((await (await crida('/api/config')).json()).muda, true);
  const cos = JSON.stringify({ lang: 'ca', dir: '/tmp/una-altra' });
  assert.equal((await (await crida('/api/muda', { method: 'POST', body: cos })).json()).estat, 'tria');
  await crida('/api/muda', { method: 'POST', body: cos });
  let r; for (let i = 0; i < 100; i++) { r = await (await crida('/api/muda')).json(); if (r.estat === 'fet') break; await dorm(10); }
  assert.equal(r.estat, 'fet'); assert.equal(cops, 1, 'un sol tauler'); bones(c, nova);
});

test('el tauler de debò: amb «Moure-la aquí» torna la carpeta, i si es deixa córrer, res', { skip: process.platform !== 'darwin' }, () => {
  // El mateix guió, sense obrir la finestra: macOS dona la resposta del tauler com a text («1»), com qualsevol enter llarg
  const dir = fs.realpathSync(os.tmpdir());
  const prem = n => { assert.ok(TAULER.includes('p.runModal'));
    return execFileSync('/usr/bin/osascript', ['-l', 'JavaScript', '-e', TAULER.replace('p.runModal', `$(${n}).integerValue`).replace('p.URL.path', 'p.directoryURL.path').replace('app.activateIgnoringOtherApps(true);', ''), 'Tria', 'Aquí', dir], { encoding: 'utf8' }).trim(); };
  assert.equal(prem(1), dir);
  assert.equal(prem(0), '');
});
