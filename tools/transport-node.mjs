// Transport d'altaveus.js per a Node: SSDP amb dgram i HTTP amb fetch.
// Serveix per provar contra altaveus de debò des del Mac i per al pont del
// servidor de proves (tools/servidor-prova.mjs).
import dgram from 'node:dgram';

export function ssdp(targets, timeoutMs = 3000) {
  return new Promise(resolve => {
    const s = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const out = [];
    const vistos = new Set();
    const cap = (t, nom) => ((t.match(new RegExp('^' + nom + ':\\s*(.+)$', 'im')) || [])[1] || '').trim();
    s.on('message', (m, r) => {
      const t = m.toString();
      const item = { ip: r.address, location: cap(t, 'location'), st: cap(t, 'st'), server: cap(t, 'server'), usn: cap(t, 'usn') };
      const clau = item.location + ' ' + item.st;
      if (!item.location || vistos.has(clau)) return;
      vistos.add(clau);
      out.push(item);
    });
    s.on('error', () => { try { s.close(); } catch (e) {} resolve(out); });
    s.bind(0, () => {
      const crida = st => s.send(Buffer.from(
        `M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ${st}\r\n\r\n`), 1900, '239.255.255.250');
      targets.forEach(crida);
      setTimeout(() => targets.forEach(crida), 400);
      setTimeout(() => { try { s.close(); } catch (e) {} resolve(out); }, timeoutMs);
    });
  });
}

export async function http({ url, method = 'GET', headers = {}, body, timeoutMs = 5000 }) {
  const r = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(timeoutMs) });
  return { status: r.status, body: await r.text() };
}

export const transportNode = { ssdp, http };
