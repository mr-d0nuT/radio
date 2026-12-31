/**
 * Ràdio per a Windows: la posa al seu lloc, l'engega i n'obre la finestra.
 *
 *   node engega.mjs instala   el que fa Radio.cmd: la copia a %LOCALAPPDATA%\Radio, hi fa les dreceres i l'obre
 *   node engega.mjs           el que fan les dreceres
 *   node engega.mjs vigila    el que queda al darrere: el motor, i si cau el torna a engegar
 *
 * Cap permís d'administrador, i el Node és l'oficial tal com ve, amb la seva signatura.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { defaultDataDir } from './tracks-engine/state.mjs';
import { powershell } from './tracks-engine/muda.mjs';

const AQUI = import.meta.dirname, PORT = process.env.TRACKS_PORT || '8765', BASE = `http://127.0.0.1:${PORT}`;
const espera = ms => new Promise(r => setTimeout(r, ms));
const hiEs = p => { try { return fs.statSync(p).isFile(); } catch { return false; } };

/** On viu: una carpeta per versió, perquè la d'abans pot estar en marxa i Windows no la deixaria canviar. */
export const casa = (env = process.env) => path.join(env.RADIO_CASA || path.join(env.LOCALAPPDATA || path.join(env.USERPROFILE || '', 'AppData', 'Local'), 'Radio'));

/** Copia sense la marca «ve d'Internet» que duen els fitxers baixats: amb ella, Windows ho preguntaria cada cop que s'obre. */
export function copia(de, a) {
    fs.mkdirSync(a, { recursive: true });
    for (const x of fs.readdirSync(de, { withFileTypes: true })) {
        const p = path.join(de, x.name), q = path.join(a, x.name);
        if (x.isDirectory()) copia(p, q); else if (x.isFile()) fs.writeFileSync(q, fs.readFileSync(p), { mode: fs.statSync(p).mode });
    }
}

/** Deixa `de` a `arrel`/app-<versió> i torna on ha quedat. `fet.txt` s'escriu l'últim: si no hi és, la còpia es va quedar a mitges. */
export function posa(de, arrel, versio) {
    const nom = 'app-' + versio, desti = path.join(arrel, nom), senya = path.join(desti, 'fet.txt');
    const quina = fs.readFileSync(path.join(de, 'motor', 'compilat.txt'), 'utf8');
    if (path.resolve(de) !== path.resolve(desti) && (!hiEs(senya) || fs.readFileSync(senya, 'utf8') !== quina)) {
        fs.rmSync(desti, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
        copia(de, desti);
        fs.writeFileSync(senya, quina);
    }
    // Les d'abans, fora: només carpetes nostres, i si alguna encara s'aguanta, ja hi anirà la propera
    for (const x of fs.readdirSync(arrel, { withFileTypes: true })) if (x.isDirectory() && x.name !== nom && /^app-\d+(\.\d+)*$/.test(x.name)) {
        try { fs.rmSync(path.join(arrel, x.name), { recursive: true, force: true, maxRetries: 4, retryDelay: 250 }); } catch {}
    }
    return desti;
}

/** El navegador que pot fer una finestra neta, sense barra d'adreces. L'Edge ve amb Windows. */
export function navegador(env = process.env, existeix = hiEs) {
    const arrels = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean);
    for (const cua of [['Google', 'Chrome', 'Application', 'chrome.exe'], ['Microsoft', 'Edge', 'Application', 'msedge.exe']])
        for (const a of arrels) { const p = path.win32.join(a, ...cua); if (existeix(p)) return p; }
    return null;
}

/** L'escriptori i el menú Inici els diu Windows: n'hi ha que els tenen a l'OneDrive. */
export const DRECERES = `$ErrorActionPreference = 'Stop'
foreach ($on in 'Desktop', 'Programs') {
    $s = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath($on)) 'Radio.lnk'))
    $s.TargetPath = $env:RADIO_NODE; $s.Arguments = [char]34 + $env:RADIO_ENGEGA + [char]34; $s.WorkingDirectory = $env:RADIO_DIR
    $s.IconLocation = $env:RADIO_ICONA; $s.WindowStyle = 7; $s.Description = 'Radio'
    $s.Save()
}`;
function dreceres(app) {
    execFileSync(powershell(), ['-NoProfile', '-NonInteractive', '-Command', DRECERES], { windowsHide: true, stdio: 'ignore', timeout: 30_000,
        env: { ...process.env, RADIO_NODE: path.join(app, 'node.exe'), RADIO_ENGEGA: path.join(app, 'motor', 'engega.mjs'), RADIO_DIR: app, RADIO_ICONA: path.join(app, 'motor', 'Radio.ico') } });
}

/** Des de la drecera no hi ha cap consola on llegir què ha passat: surt una finestreta. */
export const AVIS = `Add-Type -AssemblyName System.Windows.Forms
[void][System.Windows.Forms.MessageBox]::Show($env:RADIO_DIU, 'Radio')`;
const avisa = diu => execFileSync(powershell(), ['-NoProfile', '-STA', '-Command', AVIS], { windowsHide: true, stdio: 'ignore', env: { ...process.env, RADIO_DIU: diu } });

/** Qui hi ha al port: 'nostre', 'altre' o '' si ningú. */
export async function qui(base = BASE) {
    try { const r = await fetch(base + '/health', { signal: AbortSignal.timeout(4000) }); return (await r.json()).service === 'tracks-engine' ? 'nostre' : 'altre'; } catch (e) { return e.cause && e.cause.code === 'ECONNREFUSED' ? '' : 'altre'; }
}

/** Demana a la que ja és oberta que plegui, i s'espera que ho hagi fet. */
export async function plega(base = BASE, ms = 15_000) {
    if (await qui(base) !== 'nostre') return;
    try { await fetch(base + '/api/plega', { method: 'POST', headers: { Origin: base }, signal: AbortSignal.timeout(3000) }); } catch {}
    for (const fins = Date.now() + ms; Date.now() < fins && await qui(base);) await espera(200);
}

const finestra = app => {
    const n = navegador(), args = n ? [`--app=${BASE}/`, '--window-size=1100,780'] : [BASE + '/'];
    if (process.env.RADIO_SENSE_FINESTRA) return console.log('finestra:', n, app);
    spawn(n || path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'explorer.exe'), args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
};

async function obre(app) {
    if (await qui() !== 'nostre') {
        spawn(path.join(app, path.basename(process.execPath)), [path.join(app, 'motor', 'engega.mjs'), 'vigila'], { cwd: app, detached: true, windowsHide: true, stdio: 'ignore' }).unref();
        for (let i = 0; await qui() !== 'nostre'; i++) {
            if (i > 150) throw new Error(`El motor no respon. Potser un altre programa fa servir el port ${PORT}.\nEl motor no responde. Quizá otro programa usa el puerto ${PORT}.\nThe engine does not respond. Another program may be using port ${PORT}.`);
            await espera(200);
        }
    }
    finestra(app);
}

/** El motor, i per què ha caigut si cau: .tracks-engine\motor.log, que comença de nou a cada mega. */
async function vigila() {
    const dades = defaultDataDir(), f = path.join(dades, 'motor.log');
    fs.mkdirSync(dades, { recursive: true });
    for (let caigudes = 0; caigudes <= 5;) {
        let mida = 0; try { mida = fs.statSync(f).size; } catch {}
        const log = fs.openSync(f, mida > 1e6 ? 'w' : 'a'), inici = Date.now();
        fs.writeSync(log, `--- ${new Date().toISOString()}\n`);
        const codi = await new Promise(r => spawn(process.execPath, [path.join(AQUI, 'motor.mjs')], { windowsHide: true, stdio: ['ignore', 'ignore', log] }).on('error', () => r(1)).on('exit', r));
        fs.closeSync(log);
        // 0: ha plegat ell. 3: ja n'hi ha un altre en marxa
        if (codi === 0 || codi === 3) return;
        caigudes = Date.now() - inici > 60_000 ? 1 : caigudes + 1;
        await espera(500);
    }
}

// Pel nom i no pel camí: el mateix lloc pot arribar escrit de maneres diferents (majúscules, dreceres, noms curts)
if (path.basename(process.argv[1] || '') === 'engega.mjs') {
    const fes = process.argv[2] || 'obre';
    try {
        if (fes === 'vigila') await vigila();
        else if (fes === 'instala') {
            const { versio } = JSON.parse(fs.readFileSync(path.join(AQUI, 'versio.json'), 'utf8'));
            await plega();
            const app = posa(path.dirname(AQUI), casa(), versio);
            if (process.platform === 'win32') try { dreceres(app); } catch { console.log('No s\'han pogut fer les dreceres. / No se han podido crear los accesos directos.'); }
            await obre(app);
        } else await obre(path.dirname(AQUI));
    } catch (e) {
        console.error(`\n${e.message}\n`);
        if (process.platform === 'win32' && fes === 'obre') try { avisa(e.message); } catch {}
        process.exitCode = 1;
    }
}
