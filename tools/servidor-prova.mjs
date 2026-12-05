#!/usr/bin/env node
// Servidor de proves: serveix la carpeta del repo a la WiFi (0.0.0.0:8642).
//
//   node tools/servidor-prova.mjs           només fitxers
//   node tools/servidor-prova.mjs --pont    + pont cap als altaveus
//
// Amb --pont, la pàgina oberta amb ?pont=1 pot buscar i manar altaveus des
// del navegador del Mac, com ho farà l'app d'Android amb el seu connector:
//   POST /__pont/ssdp  { targets, timeoutMs }            → { respostes }
//   POST /__pont/http  { url, method, headers, body, timeoutMs } → { status, body }
// El pont només deixa passar adreces de la xarxa local: no és un proxy obert.
// També és el que carrega l'APK de proves (server.url = http://<IP del Mac>:8642).
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { ssdp, http as httpNode } from './transport-node.mjs';

const ARREL = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT || 8642);
const PONT = process.argv.includes('--pont');
const TIPUS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.m3u': 'audio/x-mpegurl', '.css': 'text/css'
};

/** 10/8, 172.16/12, 192.168/16, 169.254/16: res de fora de casa. */
export function esLocal(url) {
  let h;
  try { h = new URL(url).hostname; } catch (e) { return false; }
  const p = h.split('.').map(Number);
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  return p[0] === 10 || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || (p[0] === 169 && p[1] === 254);
}

const llegeixCos = req => new Promise((res, rej) => {
  let d = '';
  req.on('data', c => { d += c; if (d.length > 1e6) req.destroy(); });
  req.on('end', () => { try { res(JSON.parse(d || '{}')); } catch (e) { rej(e); } });
});

const json = (res, codi, obj) => { res.writeHead(codi, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

const servidor = http.createServer(async (req, res) => {
  const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);

  if (ruta.startsWith('/__pont/')) {
    if (!PONT) return json(res, 404, { error: 'pont desactivat' });
    try {
      const cos = await llegeixCos(req);
      if (ruta === '/__pont/ssdp') return json(res, 200, { respostes: await ssdp(cos.targets || [], Math.min(cos.timeoutMs || 3000, 10000)) });
      if (ruta === '/__pont/http') {
        if (!esLocal(cos.url)) return json(res, 403, { error: 'només adreces locals' });
        return json(res, 200, await httpNode(cos));
      }
    } catch (e) {
      return json(res, 502, { error: String(e && e.message || e) });
    }
    return json(res, 404, { error: 'no existeix' });
  }

  const fitxer = normalize(join(ARREL, ruta.endsWith('/') ? ruta + 'index.html' : ruta));
  if (!fitxer.startsWith(ARREL) || fitxer.split(sep).some(x => x.startsWith('.') && x.length > 1)) { res.writeHead(403); return res.end(); }
  try {
    if (!(await stat(fitxer)).isFile()) throw new Error();
    res.writeHead(200, { 'Content-Type': TIPUS[extname(fitxer)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(await readFile(fitxer));
  } catch (e) {
    res.writeHead(404); res.end('No trobat');
  }
});

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  servidor.listen(PORT, '0.0.0.0', () => {
    const ips = Object.values(networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
    console.log(`Servint ${ARREL} ${PONT ? '(amb pont cap als altaveus)' : ''}`);
    console.log(`  http://localhost:${PORT}/${PONT ? '?pont=1' : ''}`);
    ips.forEach(ip => console.log(`  http://${ip}:${PORT}/`));
  });
}
