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
const RADIO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const store = new StateStore();
const engine = new TracksEngine(store);
const { server, close } = createTracksServer({
    engine,
    store,
    staticDir: SERVE_RADIO ? RADIO_ROOT : null,
});

server.listen(PORT, HOST, () => {
    const ips = Object.values(os.networkInterfaces())
        .flat()
        .filter(i => i && i.family === 'IPv4' && !i.internal)
        .map(i => i.address);

    console.log('');
    console.log('  Tracks Engine (clean-room Soulseek daemon · zero dependencies)');
    console.log(`  API / WS : http://${HOST}:${PORT}`);
    if (HOST === '0.0.0.0') {
        ips.forEach(ip => console.log(`  LAN      : http://${ip}:${PORT}`));
    }
    if (SERVE_RADIO) {
        console.log(`  Radio UI : http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/`);
    }
    console.log(`  Data dir : ${store.dataDir}`);
    console.log(`  Downloads: ${store.data.downloadDir}`);
    console.log(`  API Token: ${store.data.apiToken}`);
    console.log('');
    console.log('  Pega esta URL y API Token en la pestaña "Tracks" de Ràdio.');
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
