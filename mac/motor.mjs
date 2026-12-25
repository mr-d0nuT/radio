/** El motor dins de l'app per a Mac: posa la web al dia i arrenca. */
import path from 'node:path';
import { defaultDataDir } from './tracks-engine/state.mjs';
import { actualitzaWeb, triaWeb } from './tracks-engine/web.mjs';

// Si l'app es tanca, encara que sigui de cop, el motor se'n va amb ella.
process.stdin.on('end', () => process.kill(process.pid, 'SIGTERM')).resume();

const desti = path.join(defaultDataDir(), 'web');
// Fins a 5 s per tenir la darrera; amb mala xarxa, obre ja amb la que hi ha.
await Promise.race([actualitzaWeb({ desti }), new Promise(r => setTimeout(r, 5000))]);
process.env.TRACKS_WEB_DIR = triaWeb({ desti, dins: path.join(import.meta.dirname, 'web') });
process.argv.push('--serve-radio');
await import('./tracks-engine/index.mjs');
