/**
 * Fa pc/build/Radio-Windows.zip: el Node oficial per a Windows, el motor i la web. Es pot fer des del Mac o des de Windows.
 *   node pc/compila.mjs <node-vX-win-x64.zip>
 * El Node es baixa a mà de https://nodejs.org/dist/, i aquí es comprova que sigui exactament aquell.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fitxersDe } from '../tracks-engine/web.mjs';

export const NODE = { nom: 'node-v24.14.0-win-x64', sha256: '313fa40c0d7b18575821de8cb17483031fe07d95de5994f6f435f3b345f85c66' };
const ARREL = path.resolve(import.meta.dirname, '..');

/** El motor i la web, a la carpeta `motor` de l'app. */
export function munta(motor) {
    const web = path.join(motor, 'web');
    fs.mkdirSync(web, { recursive: true });
    for (const f of ['engega.mjs', 'motor.mjs', 'us.mjs', 'versio.json', 'Radio.ico']) fs.copyFileSync(path.join(ARREL, 'pc', f), path.join(motor, f));
    fs.cpSync(path.join(ARREL, 'tracks-engine'), path.join(motor, 'tracks-engine'), { recursive: true, filter: p => !path.basename(p).startsWith('.') });
    for (const f of new Set([...fitxersDe(fs.readFileSync(path.join(ARREL, 'sw.js'), 'utf8')), 'sw.js'])) fs.copyFileSync(path.join(ARREL, f), path.join(web, f));
    fs.writeFileSync(path.join(motor, 'compilat.txt'), new Date().toISOString());
}

function compila(zip) {
    // El tar de Mac i de Windows també sap de zips; a Linux fem servir unzip/zip
    const esLinux = process.platform === 'linux';
    const tar = (...a) => execFileSync(process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : '/usr/bin/tar', a, { stdio: 'inherit', env: { ...process.env, COPYFILE_DISABLE: '1' } });
    if (!zip) throw new Error('Falta el zip del Node per a Windows');
    if (crypto.createHash('sha256').update(fs.readFileSync(zip)).digest('hex') !== NODE.sha256) throw new Error('Aquest zip no és el ' + NODE.nom + ' oficial');
    const FET = path.join(ARREL, 'pc', 'build'), app = path.join(FET, 'Radio', 'app'), fet = path.join(FET, 'Radio-Windows.zip');
    fs.rmSync(FET, { recursive: true, force: true });
    munta(path.join(app, 'motor'));
    if (esLinux) {
        execFileSync('unzip', ['-q', path.resolve(zip), `${NODE.nom}/node.exe`, `${NODE.nom}/LICENSE`, '-d', FET], { stdio: 'inherit' });
    } else {
        tar('-xf', path.resolve(zip), '-C', FET, `${NODE.nom}/node.exe`, `${NODE.nom}/LICENSE`);
    }
    fs.renameSync(path.join(FET, NODE.nom, 'node.exe'), path.join(app, 'node.exe'));
    fs.renameSync(path.join(FET, NODE.nom, 'LICENSE'), path.join(app, 'LLICENCIA-node.txt'));
    fs.rmdirSync(path.join(FET, NODE.nom));
    for (const f of ['Radio.cmd', 'LLEGEIX-ME.txt']) fs.copyFileSync(path.join(ARREL, 'pc', f), path.join(FET, 'Radio', f));
    if (esLinux) {
        execFileSync('zip', ['-rq', fet, 'Radio'], { cwd: FET, stdio: 'inherit' });
    } else {
        tar('-a', '-cf', fet, '-C', FET, 'Radio');
    }
    console.log(fet, (fs.statSync(fet).size / 1e6).toFixed(1) + ' MB');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) compila(process.argv[2]);
