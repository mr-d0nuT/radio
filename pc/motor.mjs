/**
 * El motor dins de l'app per a Windows: posa la web al dia, arrenca, i plega quan ja no el fa servir ningú.
 *
 * La finestra és del navegador, i tancar-la no avisa ningú: es mira si encara hi ha alguna pàgina connectada.
 */
import fs from 'node:fs';
import path from 'node:path';
import { defaultDataDir } from './tracks-engine/state.mjs';
import { actualitzaWeb, triaWeb } from './tracks-engine/web.mjs';
import { vigilaUs } from './us.mjs';

const desti = path.join(defaultDataDir(), 'web');
// Fins a 5 s per tenir la darrera; amb mala xarxa, obre ja amb la que hi ha.
await Promise.race([actualitzaWeb({ desti, ...(process.env.RADIO_WEB && { base: process.env.RADIO_WEB }) }), new Promise(r => setTimeout(r, 5000))]);
process.env.TRACKS_WEB_DIR = triaWeb({ desti, dins: path.join(import.meta.dirname, 'web') });
process.env.RADIO_PC_VERSIO = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'versio.json'), 'utf8')).versio;
process.argv.push('--serve-radio');
const { engine, muda, ws, shutdown } = await import('./tracks-engine/index.mjs');
vigilaUs({ pagines: () => ws.clients.size, feina: () => [...engine.listDownloads(), ...engine.listUploads(), { state: muda.estat().estat }], plega: shutdown });
