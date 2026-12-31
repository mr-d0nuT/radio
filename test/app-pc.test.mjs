// L'app per a Windows: es posa sola, obre la finestra, i el motor plega quan ja no el fa servir ningú.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { posaAlLloc, defaultDownloadDir } from '../tracks-engine/state.mjs';
import { dins, esArrel, laCarpeta, mateixArxiu, powershell, TAULER_PC } from '../tracks-engine/muda.mjs';
import { vigilaUs } from '../pc/us.mjs';
import { munta } from '../pc/compila.mjs';

const ARREL = path.resolve(import.meta.dirname, '..');
const llegeix = f => fs.readFileSync(path.join(ARREL, f), 'utf8');
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'radio-pc-'));
const dorm = ms => new Promise(r => setTimeout(r, ms));
// Muntada com al paquet: allà el motor i la web hi són al costat
const PAQUET = path.join(temp(), 'Descàrregues i més', 'Radio', 'app');
munta(path.join(PAQUET, 'motor'));
const { AVIS, DRECERES, navegador, plega, posa, qui } = await import(pathToFileURL(path.join(PAQUET, 'motor', 'engega.mjs')));
const versio = JSON.parse(llegeix('pc/versio.json')).versio;

test('la versió de Windows és la mateixa a l\'app, a l\'avís i al botó de baixar', () => {
    const html = llegeix('index.html');
    assert.ok(html.includes(`const PC_VERSIO = '${versio}';`));
    const { bridgeButtons } = createRequire(import.meta.url)('../tracks.js');
    assert.deepEqual(bridgeButtons('windows').map(b => b.href), [`https://github.com/mr-d0nuT/radio/releases/download/win-v${versio}/Radio-Windows.zip`]);
    assert.equal(html.match(/\bactPc: '/g).length, 10);
    assert.equal(llegeix('tracks.js').match(/\bdownloadPcBtn: '/g).length, 3);
});

test('els camins de Windows: ni majúscules ni discos no enganyen', () => {
    const w = path.win32;
    assert.equal(dins('D:\\MUSICA\\Mix\\a.mp3', 'd:\\musica', w), true);
    assert.equal(dins('D:\\a.mp3', 'D:\\', w), true);
    assert.equal(dins('D:\\Musica2\\a.mp3', 'D:\\Musica', w), false);
    assert.equal(dins('E:\\a.mp3', 'D:\\', w), false);
    assert.equal(dins('D:\\Musica', 'D:\\Musica', w), false);
    assert.equal(dins('D:\\Musica\\..estrany\\a.mp3', 'D:\\Musica', w), true);
    assert.equal(esArrel('c:\\', 'C:\\Users\\prova', w), true);
    assert.equal(esArrel('D:\\', 'C:\\Users\\prova', w), false, 'un altre disc sencer, sí');
    assert.equal(esArrel('C:\\Musica', 'C:\\Users\\prova', w), false);
    assert.equal(esArrel('/', '/Users/prova', path.posix), true);
    assert.equal(esArrel('/Volumes', '/Users/prova', path.posix), true);
    assert.equal(laCarpeta('D:\\', 'C:\\Users\\prova', w), 'D:\\Soulseek', 'un disc sencer: a l\'arrel no s\'hi pot treballar');
    assert.equal(laCarpeta('D:\\Mix', 'C:\\Users\\prova', w), 'D:\\Mix');
    assert.equal(laCarpeta('C:\\', 'C:\\Users\\prova', w), 'C:\\');
    assert.equal(laCarpeta('/Volumes/Disc', '/Users/prova', path.posix), '/Volumes/Disc');
    assert.equal(powershell({ SystemRoot: 'C:\\Windows' }), 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe');
    assert.equal(defaultDownloadDir({ plataforma: 'win32', home: '/casa' }), path.join('/casa', 'Music', 'Soulseek'));
    for (const x of [TAULER_PC, DRECERES, AVIS]) assert.doesNotMatch(x, /"/, 'va a la línia d\'ordres: cap cometa que s\'hi pugui perdre');
});

test('dos noms del mateix arxiu són el mateix; dos arxius, no', () => {
    const d = temp(), a = path.join(d, 'a'), b = path.join(d, 'b'), c = path.join(d, 'c');
    fs.writeFileSync(a, 'x'); fs.linkSync(a, b); fs.writeFileSync(c, 'x');
    assert.equal(mateixArxiu(a, b), true);
    assert.equal(mateixArxiu(a, c), false);
    assert.equal(mateixArxiu(a, path.join(d, 'no-hi-es')), false);
});

test('si l\'antivirus té l\'arxiu agafat, desar hi torna; qualsevol altra errada surt de seguida', () => {
    const falla = (codi, n) => () => { if (n-- > 0) throw Object.assign(new Error(codi), { code: codi }); return 'fet'; };
    assert.equal(posaAlLloc('a', 'b', { rename: falla('EPERM', 3), cops: 5 }), 'fet');
    assert.throws(() => posaAlLloc('a', 'b', { rename: falla('EBUSY', 9), cops: 2 }), { code: 'EBUSY' });
    assert.throws(() => posaAlLloc('a', 'b', { rename: falla('ENOENT', 1), cops: 5 }), { code: 'ENOENT' });
});

test('el motor plega quan no hi ha cap pàgina ni res baixant, i no abans', async () => {
    let pagines = 1, feina = [], plegat = 0;
    const para = vigilaUs({ pagines: () => pagines, feina: () => feina, plega: () => plegat++, cada: 5, cops: 4 });
    await dorm(80); assert.equal(plegat, 0, 'hi ha una pàgina oberta');
    pagines = 0; feina = [{ state: 'downloading' }];
    await dorm(80); assert.equal(plegat, 0, 'encara baixa');
    feina = [{ state: 'completed' }, { state: 'failed' }];
    await dorm(120); assert.equal(plegat, 1, 'un sol cop');
    para();
});

test('posar-la: sencera, la d\'abans fora, i res que no sigui nostre no es toca', () => {
    const de = path.join(temp(), 'app'), arrel = temp();
    fs.mkdirSync(path.join(de, 'motor'), { recursive: true });
    fs.writeFileSync(path.join(de, 'motor', 'compilat.txt'), 'dilluns'); fs.writeFileSync(path.join(de, 'node.exe'), 'node');
    for (const f of ['app-0.9', 'app-meva', 'altres']) fs.mkdirSync(path.join(arrel, f));
    // Una còpia que es va quedar a mitges
    fs.mkdirSync(path.join(arrel, 'app-1.0')); fs.writeFileSync(path.join(arrel, 'app-1.0', 'brossa'), 'x');
    const app = posa(de, arrel, '1.0');
    assert.deepEqual(fs.readdirSync(arrel).sort(), ['altres', 'app-1.0', 'app-meva']);
    assert.deepEqual(fs.readdirSync(app).sort(), ['fet.txt', 'motor', 'node.exe']);
    // Ja hi és: no es torna a copiar. Una compilació nova amb el mateix número, sí
    fs.writeFileSync(path.join(app, 'senyal'), ''); posa(de, arrel, '1.0');
    assert.ok(fs.existsSync(path.join(app, 'senyal')));
    fs.writeFileSync(path.join(de, 'motor', 'compilat.txt'), 'dimarts'); posa(de, arrel, '1.0');
    assert.ok(!fs.existsSync(path.join(app, 'senyal')));
    assert.equal(posa(app, arrel, '1.0'), app, 'oberta des d\'on viu, no s\'esborra a ella mateixa');
    assert.ok(fs.existsSync(path.join(app, 'node.exe')));
});

test('la finestra: el Chrome si hi és, si no l\'Edge, i si no la del sistema', () => {
    const env = { ProgramFiles: 'C:\\PF', 'ProgramFiles(x86)': 'C:\\PF86', LOCALAPPDATA: 'C:\\L' };
    const chrome = 'C:\\L\\Google\\Chrome\\Application\\chrome.exe', edge = 'C:\\PF86\\Microsoft\\Edge\\Application\\msedge.exe';
    assert.equal(navegador(env, p => p === chrome || p === edge), chrome);
    assert.equal(navegador(env, p => p === edge), edge);
    assert.equal(navegador(env, () => false), null);
});

test('el .cmd és com el vol Windows, i avisa a qui l\'obre sense extreure el zip', () => {
    const b = fs.readFileSync(path.join(ARREL, 'pc', 'Radio.cmd'));
    assert.ok(b.every(x => x < 128), 'només ASCII');
    assert.doesNotMatch(b.toString(), /[^\r]\n/);
    assert.match(b.toString(), /if not exist "%~dp0app\\node\.exe" goto fora/);
});

test('de cap a peus: s\'instal·la, serveix la web, una de nova la fa plegar, i cap altra web no pot', { skip: process.platform === 'win32', timeout: 90_000 }, async () => {
    const d = temp();
    fs.writeFileSync(path.join(PAQUET, path.basename(process.execPath)), `#!/bin/sh\nexec "${process.execPath}" "$@"\n`, { mode: 0o755 });
    const port = await new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
    const base = `http://127.0.0.1:${port}`, casa = path.join(d, 'casa');
    const env = { ...process.env, TRACKS_PORT: String(port), TRACKS_DATA_DIR: path.join(d, 'dades'), TRACKS_DOWNLOAD_DIR: path.join(d, 'musica'), RADIO_CASA: casa, RADIO_WEB: 'http://127.0.0.1:9/', RADIO_SENSE_FINESTRA: '1' };
    const engega = (f, ...a) => new Promise(r => execFile(process.execPath, [f, ...a], { env }, (e, out, err) => r({ codi: e ? e.code : 0, out, err })));
    try {
        const un = await engega(path.join(PAQUET, 'motor', 'engega.mjs'), 'instala');
        assert.deepEqual([un.codi, un.err], [0, '']);
        assert.match(un.out, /^finestra:/m);
        assert.equal(await qui(base), 'nostre');
        const pagina = await (await fetch(base + '/')).text();
        assert.ok(pagina.includes(`window.__RADIO_PC__={"versio":"${versio}"}`));
        const token = JSON.parse(/__TRACKS_BOOTSTRAP__=(\{.*?\});/.exec(pagina)[1]).token;
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${encodeURIComponent(token)}`);
        await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; });

        // La drecera, amb el motor en marxa: només una altra finestra
        const drecera = path.join(casa, 'app-' + versio, 'motor', 'engega.mjs');
        assert.equal((await engega(drecera)).codi, 0);
        assert.equal((await fetch(base + '/api/plega', { method: 'POST', headers: { Origin: 'https://altra.example' } })).status, 401);
        assert.equal(await qui(base), 'nostre');

        await plega(base);
        assert.equal(await qui(base), '');
        await dorm(1200);
        assert.equal(await qui(base), '', 'ha plegat ell: ningú no el torna a engegar');
    } finally { await plega(base); }
});
