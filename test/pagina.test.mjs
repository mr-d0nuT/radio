// El motor baixa la pàgina que s'ha enganxat a la lupa, i mai res de dins de casa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import zlib from 'node:zlib';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { llegeixPagina, ipDeFora } from '../tracks-engine/pagina.mjs';
import { createTracksServer } from '../tracks-engine/server.mjs';

const aCasa = (n, o, f) => (o.all ? f(null, [{ address: '127.0.0.1', family: 4 }]) : f(null, '127.0.0.1', 4));
async function amb(respon, fes) {
    const s = http.createServer(respon);
    await new Promise(r => s.listen(0, '127.0.0.1', r));
    try { return await fes('http://exemple.cat:' + s.address().port); } finally { s.closeAllConnections(); s.close(); }
}
const codi = (p, c) => assert.rejects(p, e => e.codi === c);

test('la llegeix comprimida, amb el seu joc de lletres i després d\'un salt', async () => {
    await amb((q, r) => {
        if (q.url === '/a') { r.writeHead(302, { location: '/b' }); return r.end(); }
        r.writeHead(200, { 'content-type': 'text/html; charset=iso-8859-1', 'content-encoding': 'gzip' });
        r.end(zlib.gzipSync(Buffer.from('Romaní', 'latin1')));
    }, async b => assert.deepEqual(await llegeixPagina(b + '/a', { lookup: aCasa }), { url: b + '/b', html: 'Romaní' }));
});

test('si la web no vol, o no és text, ho diu; i no volta per sempre', async () => {
    const casos = { '/403': [403], '/404': [404], '/mp3': [200, { 'content-type': 'audio/mpeg' }], '/volta': [302, { location: '/volta' }], '/ftp': [302, { location: 'ftp://exemple.cat/' }] };
    await amb((q, r) => { r.writeHead(...casos[q.url]); r.end('x'); }, async b => {
        for (const [u, c] of [['/403', 'tancada'], ['/404', 'no'], ['/mp3', 'tipus'], ['/volta', 'no'], ['/ftp', 'adreca']]) await codi(llegeixPagina(b + u, { lookup: aCasa }), c);
    });
});

test('la que no acaba de contestar no s\'espera', () => amb(() => {}, b => codi(llegeixPagina(b, { lookup: aCasa, timeoutMs: 150 }), 'no')));

test('de dins de casa, res: ni per IP, ni pel nom, ni amb un salt', async () => {
    for (const u of ['http://127.0.0.1:8765/', 'http://localhost/', 'http://192.168.1.1/', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://2130706433/', 'http://169.254.169.254/', 'file:///etc/hosts', 'https://a:b@exemple.cat/', '']) await codi(llegeixPagina(u), 'adreca');
    assert.deepEqual(['8.8.8.8', '2606:4700::1111', '10.0.0.1', '224.0.0.1', '::ffff:7f00:1', 'fd00::1', 'x'].map(ipDeFora), [true, true, false, false, false, false, false]);
});

test('el motor la dona a qui té la clau, i del que no pot diu per què', async () => {
    const { server, close } = createTracksServer({ engine: { on() {}, status: 'offline' }, store: { dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pagina-')), data: { apiToken: 'prova' }, getLibrary: () => [] } });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const demana = token => fetch(`http://127.0.0.1:${server.address().port}/api/pagina?token=${token}`, { method: 'POST', body: JSON.stringify({ url: 'http://127.0.0.1/' }) });
    try {
        assert.equal((await demana('dolent')).status, 401);
        const r = await demana('prova');
        assert.deepEqual([r.status, await r.json()], [422, { error: 'pagina-adreca' }]);
    } finally { await close(); }
});
