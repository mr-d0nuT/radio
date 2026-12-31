import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { TracksEngine } from '../tracks-engine/client.mjs';
import { StateStore } from '../tracks-engine/state.mjs';
import { ByteReader, ByteWriter, FrameDecoder, SERVER_MSG, TRANSFER_DIR, decodePeerInit, decodePeerMessage, decodeTransferOffset, encodeTransferReply, ipToU32 } from '../tracks-engine/protocol.mjs';

const SO = Buffer.from(Array.from({ length: 60000 }, (_, i) => (i * 7) % 251));
const dorm = ms => new Promise(r => setTimeout(r, ms));
async function fins(f, que, ms = 6000) { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) assert.fail('no passa: ' + (typeof que === 'function' ? que() : que)); await dorm(10); } }

/** Un Soulseek de mentida: un servidor que es pot tallar o deixar mut, i un usuari que envia el fitxer fins a `x.para`. */
async function xarxa(t, opcions = {}) {
    const x = { obert: true, mut: false, para: Infinity, offsets: [], demanats: [], connexions: 0, servidor: new Set(), veins: new Set(), ...opcions };
    const apunta = (conjunt, s) => { conjunt.add(s); s.on('error', () => {}); s.on('close', () => conjunt.delete(s)); };
    const vei = net.createServer(sock => {
        apunta(x.veins, sock);
        const dec = new FrameDecoder(); let tipus = '';
        sock.on('data', c => {
            if (!tipus) {
                const f = dec.popOne(c); if (!f) return;
                tipus = decodePeerInit(f).connType;
                if (tipus === 'P') x.connexions++;
                c = dec.buffer; dec.buffer = Buffer.alloc(0);
                if (tipus === 'F') {
                    let b = Buffer.from(c), fet = false; sock.removeAllListeners('data');
                    const mira = () => { if (fet || b.length < 12) return; fet = true; const de = decodeTransferOffset(b.subarray(4, 12)); x.offsets.push(de); const fi = Math.min(SO.length, x.para); if (fi > de) sock.write(SO.subarray(de, fi)); };
                    sock.on('data', d => { b = Buffer.concat([b, d]); mira(); }); return mira();
                }
            }
            for (const f of dec.push(c)) { const m = decodePeerMessage(f); if (m.type === 'TRANSFER_REQUEST' && m.direction === TRANSFER_DIR.DOWNLOAD) { x.demanats.push(m.filename); if (!x.callat) sock.write(encodeTransferReply(m.token, true, SO.length)); } }
        });
    });
    const srv = net.createServer(sock => {
        if (!x.obert) return sock.destroy();
        apunta(x.servidor, sock);
        const dec = new FrameDecoder();
        sock.on('data', c => { for (const f of dec.push(c)) {
            const r = new ByteReader(f), codi = r.u32();
            if (x.mut) continue;
            if (codi === SERVER_MSG.LOGIN) sock.write(new ByteWriter().bool(true).str('Hola').u32(ipToU32('127.0.0.1')).str('h').bool(false).frame32(SERVER_MSG.LOGIN));
            else if (codi === SERVER_MSG.GET_PEER_ADDRESS) sock.write(new ByteWriter().str(r.str()).u32(ipToU32('127.0.0.1')).u32(vei.address().port).u32(0).u16(0).frame32(SERVER_MSG.GET_PEER_ADDRESS));
        } });
    });
    for (const s of [vei, srv]) await new Promise(r => s.listen(0, '127.0.0.1', r));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-cont-')), store = new StateStore(tmp, { home: tmp });
    store.saveConfig({ serverHost: '127.0.0.1', serverPort: srv.address().port, username: 'veina', password: 'secret', downloadDir: path.join(tmp, 'd') });
    const e = x.e = new TracksEngine(store, { openSources: false });
    x.talla = () => { x.obert = false; for (const s of x.servidor) s.destroy(); };
    x.torna = async () => { x.obert = true; x.mut = false; await e.connect(); };
    x.tallaVeins = () => { for (const s of x.veins) s.destroy(); };
    x.demana = (n, fallbacks = []) => e.downloads.get(e.enqueueDownload({ username: 'amic', filename: 'M\\' + n + '.mp3', size: SO.length, fallbacks }).id);
    x.sencera = dl => assert.ok(fs.readFileSync(dl.localPath).equals(SO), 'el fitxer és idèntic');
    t.after(() => { e.shutdown(); x.obert = false; for (const s of [...x.servidor, ...x.veins]) s.destroy(); vei.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); });
    await e.connect();
    return x;
}
const ALTRA = n => [{ username: 'altre', filename: 'M\\' + n + '.mp3', size: SO.length }];

test('es talla tot a mitja cançó: s\'espera amb el que té, i en tornar continua on era', async t => {
    const x = await xarxa(t, { para: 25000 }), dl = x.demana('A', ALTRA('A'));
    await fins(() => dl.downloaded === 25000, 'el primer tros');
    x.talla(); x.tallaVeins();
    await fins(() => dl.espera, () => dl.state + ' ' + dl.reason);
    assert.equal(x.e.publicDownload(dl).state, 'queued'); assert.equal(x.e.publicDownload(dl).espera, true);
    assert.equal(dl.username, 'amic', 'no ha gastat cap altra font'); assert.equal(fs.statSync(dl.localPath).size, 25000);
    await dorm(300); assert.equal(dl.espera, true);
    x.para = Infinity; await x.torna();
    await fins(() => dl.state === 'completed', () => dl.state + ' ' + dl.reason);
    assert.deepEqual(x.offsets, [0, 25000]); x.sencera(dl); assert.equal(dl.espera, false);
    assert.equal(x.e.store.getLibrary().length, 1);
});
test('totes: les que es baixaven, les que feien cua i les que s\'hi afegeixen mentre no hi ha Soulseek', async t => {
    const x = await xarxa(t, { callat: true }), dls = ['A', 'B', 'C', 'D'].map(n => x.demana(n, ALTRA(n)));
    await fins(() => x.demanats.length === 4, 'demanades');
    x.e._onDownloadQueued(dls[1], 1, 'Queued');
    x.talla(); await fins(() => dls.every(d => d.espera), 'totes esperen');
    dls.push(x.demana('E')); assert.equal(dls[4].espera, true);
    x.e.cancelDownload(dls[2].id);
    x.callat = false; await x.torna();
    await fins(() => dls.every((d, i) => i === 2 || d.state === 'completed'), () => dls.map(d => d.state + ' ' + d.reason).join());
    assert.equal(dls[2].state, 'cancelled', 'la cancel·lada no ressuscita');
    dls.forEach((d, i) => { if (i !== 2) { x.sencera(d); assert.equal(d.username, 'amic'); } });
});
test('si només es talla el servidor, la que ja rebia el fitxer no s\'atura', async t => {
    const x = await xarxa(t, { para: 20000 }), dl = x.demana('A');
    await fins(() => dl.downloaded === 20000, 'el primer tros');
    x.talla(); await dorm(100);
    assert.equal(dl.state, 'downloading');
    for (const s of x.veins) s.write(SO.subarray(20000));
    await fins(() => dl.state === 'completed', () => dl.state); x.sencera(dl);
});
test('si la xarxa cau sense avisar, se n\'adona, es dona per desconnectat i no gasta les fonts', async t => {
    const x = await xarxa(t, { para: 25000 }), dl = x.demana('A', ALTRA('A'));
    x.e.silenciMs = 50; x.e.respostaMs = 200;
    await fins(() => dl.downloaded === 25000, 'el primer tros');
    x.mut = true; await dorm(80); x.tallaVeins();
    await fins(() => dl.espera && x.e.status === 'disconnected', () => dl.state + ' ' + x.e.status);
    assert.equal(dl.username, 'amic');
    x.para = Infinity; await x.torna();
    await fins(() => dl.state === 'completed', () => dl.state + ' ' + dl.reason); x.sencera(dl);
});
test('si el servidor hi és i qui falla és l\'altre, tot com sempre: canvia de font', async t => {
    const x = await xarxa(t, { callat: true }), dl = x.demana('A', ALTRA('A'));
    x.e.silenciMs = 50; x.e.respostaMs = 100;
    await fins(() => x.demanats.length === 1, 'demanada'); await dorm(80);
    x.callat = false; x.e._handleDownloadFailure(dl, 'Peer unreachable');
    await fins(() => dl.state === 'completed', () => dl.state + ' ' + dl.reason);
    assert.equal(dl.username, 'altre'); assert.equal(x.e.status, 'connected');
});
test('dos talls seguits, i un error que no és de la xarxa', async t => {
    const x = await xarxa(t, { para: 10000 }), dl = x.demana('A');
    for (const n of [10000, 30000]) { x.para = n; if (n > 10000) await x.torna(); await fins(() => dl.downloaded === n, () => n + ' ' + dl.downloaded); x.talla(); x.tallaVeins(); await fins(() => dl.espera, 'espera'); }
    x.para = Infinity; await x.torna(); await fins(() => dl.state === 'completed', () => dl.state); x.sencera(dl);
    assert.deepEqual(x.offsets, [0, 10000, 30000]);
    x.callat = true; const altra = x.demana('B'); x.talla(); await fins(() => altra.espera, 'espera');
    x.e.retryDownload(altra.id); assert.equal(altra.espera, true, 'tornar-ho a provar sense Soulseek també s\'espera');
    altra.espera = false; altra.state = 'downloading'; x.e._handleDownloadFailure(altra, 'ENOSPC: no space left on device');
    assert.equal(altra.state, 'failed');
});

// Una carpeta sencera es demana de cop. Cada cançó obria la seva connexió, i la nova tancava l'anterior amb el que s'hi havia demanat.
test('moltes de cop a la mateixa persona van per una sola connexió, i no se\'n perd cap', async t => {
    const x = await xarxa(t, { callat: true }), noms = Array.from({ length: 12 }, (_, i) => 'Pista ' + i);
    noms.forEach(n => x.demana(n));
    await fins(() => new Set(x.demanats).size === x.e.downloads.size, 'demanades: ' + x.demanats.length, 3000);
    assert.equal(x.connexions, 1);
});
