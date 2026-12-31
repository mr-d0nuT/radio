#!/usr/bin/env node
/**
 * CLI entrypoint for tracks-engine (clean-room Soulseek daemon for Radio's Tracks tab).
 * Usage:
 *   node tracks-engine/index.mjs [--port 8765] [--host 127.0.0.1] [--serve-radio]
 */
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { StateStore } from './state.mjs';
import { TracksEngine } from './client.mjs';
import { createTracksServer } from './server.mjs';

const args = process.argv.slice(2);
const getArg = (flag, fallback) => {
    const idx = args.indexOf(flag);
    return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
};

const PORT = Number(process.env.TRACKS_PORT || getArg('--port', 8765));
const HOST = process.env.TRACKS_HOST || getArg('--host', '127.0.0.1');
const SERVE_RADIO = args.includes('--serve-radio');
const RADIO_ROOT = process.env.TRACKS_WEB_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const store = new StateStore();
const engine = new TracksEngine(store);
const pc = process.env.RADIO_PC_VERSIO ? { versio: process.env.RADIO_PC_VERSIO, plega: () => shutdown() } : null;
const { server, muda, ws, close } = createTracksServer({
    engine,
    store,
    staticDir: SERVE_RADIO ? RADIO_ROOT : null,
    pc,
});

server.on('error', e => {
    console.error(e.code === 'EADDRINUSE' ? `  El puerto ${PORT} ya está en uso.` : `  ${e.message}`);
    process.exit(e.code === 'EADDRINUSE' ? 3 : 1);
});

server.listen(PORT, HOST, () => {
    const ips = Object.values(os.networkInterfaces())
        .flat()
        .filter(i => i && i.family === 'IPv4' && !i.internal)
        .map(i => i.address);

    console.log('');
    console.log('  Tracks Engine (Soulseek P2P · sin dependencias)');
    const uiUrl = `http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/`;
    if (SERVE_RADIO) {
        console.log(`  Abre en tu navegador : ${uiUrl}`);
        if (HOST === '0.0.0.0') {
            ips.forEach(ip => console.log(`  Desde el móvil WiFi  : http://${ip}:${PORT}/`));
        }
        console.log('  (Auto-emparejado: solo necesitas tu usuario y contraseña de Soulseek.)');
    } else {
        console.log(`  API / WS             : http://${HOST}:${PORT}`);
        if (HOST === '0.0.0.0') {
            ips.forEach(ip => console.log(`  Emparejar móvil      : https://mr-d0nut.github.io/radio/?tracksUrl=${encodeURIComponent(`http://${ip}:${PORT}`)}&tracksToken=${store.data.apiToken}`));
        }
        console.log(`  API Token            : ${store.data.apiToken}`);
    }
    console.log(`  Carpeta descargas    : ${store.data.downloadDir}`);
    muda.continua();
    console.log('');

    if (store.data.username && store.data.password) {
        engine.connect().then(
            s => console.log(`  [Soulseek] Conectado como ${s.username} (puerto P2P ${s.listenPort})`),
            e => console.error(`  [Soulseek] No se pudo conectar: ${e.message}`)
        );
    } else {
        console.log('  [Soulseek] Configura tu usuario/contraseña desde la pestaña Tracks.');
    }
});

const shutdown = async () => {
    console.log('\n  Cerrando Tracks Engine...');
    engine.shutdown();
    await close();
    process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

export { engine, muda, ws, shutdown };
