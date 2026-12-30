import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { StateStore } from '../tracks-engine/state.mjs';

delete process.env.TRACKS_DOWNLOAD_DIR;

/** Una casa d'usuari de mentida: cap prova no toca la música de debò. */
function casa(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-casa-')), dades = path.join(home, '.tracks-engine');
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const nova = path.join(home, 'Music', 'Soulseek');
  return {
    home, dades, nova,
    obre: (plataforma = 'darwin') => new StateStore(dades, { plataforma, home }),
    config: c => { fs.mkdirSync(dades, { recursive: true }); fs.writeFileSync(path.join(dades, 'config.json'), JSON.stringify({ apiToken: 'x', ...c })); },
    biblioteca: xs => { fs.mkdirSync(dades, { recursive: true }); fs.writeFileSync(path.join(dades, 'library.json'), JSON.stringify(xs)); },
    desada: () => JSON.parse(fs.readFileSync(path.join(dades, 'library.json'), 'utf8')),
    canco: (dir, nom, text = 'so') => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, nom), text); return path.join(dir, nom); },
  };
}

test('en un Mac, las canciones van a Música/Soulseek, y la carpeta se crea la primera vez', t => {
  const c = casa(t);
  assert.ok(!fs.existsSync(c.nova));
  const s = c.obre();
  assert.equal(s.data.downloadDir, c.nova);
  assert.deepEqual(s.data.sharedDirs, [c.nova]);
  assert.ok(fs.statSync(c.nova).isDirectory());
});

test('fuera del Mac sigue como estaba', t => {
  const c = casa(t);
  assert.equal(c.obre('linux').data.downloadDir, path.join(c.home, 'Music', 'DonutTracks'));
});

test('quien tenía la carpeta de antes pasa a la nueva; la vieja se sigue mirando solo si aún tiene canciones', t => {
  const c = casa(t), vella = path.join(c.dades, 'downloads');
  c.canco(vella, '.DS_Store');
  c.config({ downloadDir: vella, sharedDirs: [vella], username: 'u' });
  const s = c.obre();
  assert.equal(s.data.downloadDir, c.nova);
  assert.deepEqual(s.data.sharedDirs, [c.nova]);
  assert.equal(s.data.username, 'u');
  assert.equal(c.obre().data.downloadDir, c.nova, 'queda guardado');

  const d = casa(t), amb = path.join(d.home, 'Music', 'DonutTracks');
  d.canco(amb, 'A.mp3');
  d.config({ downloadDir: amb, sharedDirs: [amb, '/altra'] });
  assert.deepEqual(d.obre().data.sharedDirs, [d.nova, '/altra', amb]);
});

test('la carpeta que ha escogido uno mismo no se toca, ni que sea la vieja', t => {
  const c = casa(t), meva = path.join(c.home, 'meva'), vella = path.join(c.dades, 'downloads');
  c.config({ downloadDir: meva, sharedDirs: [meva] });
  assert.equal(c.obre().data.downloadDir, meva);
  const d = casa(t);
  d.obre().saveConfig({ downloadDir: path.join(d.dades, 'downloads') });
  assert.equal(d.obre().data.downloadDir, path.join(d.dades, 'downloads'), 'ya había pasado a la nueva y ha vuelto');
  assert.ok(vella);
});

test('las canciones movidas a la carpeta se vuelven a encontrar, con su id, aunque el nombre lleve acentos', t => {
  const c = casa(t);
  c.canco(c.nova, 'Camí.mp3'.normalize('NFD'));
  c.canco(path.join(c.nova, 'disc'), 'B.mp3');
  c.biblioteca([
    { id: 'a', title: 'Camí', localPath: '/antiga/' + 'Camí.mp3'.normalize('NFC'), addedAt: 3 },
    { id: 'b', title: 'B', localPath: '/antiga/B.mp3', addedAt: 2 }]);
  const xs = c.obre().getLibrary();
  assert.deepEqual(xs.map(x => x.id), ['a', 'b']);
  assert.ok(xs.every(x => fs.existsSync(x.localPath)));
  assert.ok(c.desada().every(x => x.localPath.startsWith(c.nova)), 'queda guardado');
});

test('una canción que no está no sale, pero no se olvida: si vuelve, vuelve con sus datos', t => {
  const c = casa(t);
  c.biblioteca([{ id: 'a', title: 'Tema', localPath: path.join(c.home, 'disc', 'A.mp3'), addedAt: 1 }]);
  const s = c.obre();
  assert.deepEqual(s.getLibrary(), []);
  s.addLibraryItem({ id: 'n', title: 'Nova', localPath: c.canco(c.nova, 'N.mp3'), addedAt: 2 });
  assert.deepEqual(c.desada().map(x => x.id).sort(), ['a', 'n']);
  c.canco(c.nova, 'A.mp3');
  assert.deepEqual(c.obre().getLibrary().map(x => x.id), ['n', 'a']);
});

test('mover las canciones con la app abierta tampoco las pierde', t => {
  const c = casa(t), p = c.canco(path.join(c.home, 'x'), 'A.mp3');
  c.biblioteca([{ id: 'a', title: 'Tema', localPath: p, addedAt: 1 }]);
  const s = c.obre();
  assert.equal(s.getLibrary().length, 1);
  fs.mkdirSync(c.nova, { recursive: true });
  fs.renameSync(p, path.join(c.nova, 'A.mp3'));
  assert.equal(s.getLibrary()[0].localPath, path.join(c.nova, 'A.mp3'));
  assert.ok(s.getLibraryItem('a') && s.removeLibraryItem('a'));
  assert.deepEqual(c.desada(), []);
});
