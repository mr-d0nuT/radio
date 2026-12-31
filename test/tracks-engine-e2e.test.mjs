import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import {
    FrameDecoder,
    ByteWriter,
    ByteReader,
    ipToU32,
    loginHash,
    SERVER_MSG,
    TRANSFER_DIR,
    encodeFileSearchResponse,
    encodeSharesReply,
    encodeFolderContentsReply,
    encodeTransferRequest,
    encodeTransferReply,
    encodePeerInit,
    decodePeerInit,
    decodePeerMessage,
    decodeTransferOffset,
} from '../tracks-engine/protocol.mjs';
import { ShareIndex } from '../tracks-engine/shares.mjs';
import { StateStore } from '../tracks-engine/state.mjs';
import { TracksEngine } from '../tracks-engine/client.mjs';
import { createTracksServer } from '../tracks-engine/server.mjs';
import { computeAcceptKey, WsFrameParser, encodeWsFrame } from '../tracks-engine/ws.mjs';

// Les baixades de prova, mai a la música de debò de qui les passa
process.env.TRACKS_DOWNLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-baixades-'));

// La carpeta de descàrregues per defecte penja de HOME: que cap prova escrigui a la Música de debò
const CASA = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-casa-'));
process.env.HOME = CASA;
process.on('exit', () => fs.rmSync(CASA, { recursive: true, force: true }));

test('ShareIndex indexes audio, matches include/exclude queries, and prevents traversal', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-share-'));
    try {
        const album = path.join(tmp, 'Daft Punk', 'Discovery');
        fs.mkdirSync(album, { recursive: true });
        fs.writeFileSync(path.join(album, '01 - One More Time.mp3'), Buffer.alloc(1024, 1));
        fs.writeFileSync(path.join(album, '02 - Aerodynamic.flac'), Buffer.alloc(2048, 2));
        fs.writeFileSync(path.join(album, 'cover.jpg'), Buffer.alloc(100, 3));

        const idx = new ShareIndex([tmp]);
        const stats = idx.scan();
        assert.equal(stats.files, 2);
        assert.equal(stats.folders, 1);

        const hits = idx.search('daft -aerodynamic');
        assert.equal(hits.length, 1);
        assert.match(hits[0].filename, /One More Time\.mp3$/);

        assert.equal(idx.resolveVirtual('..\\..\\etc\\passwd'), null);
        assert.ok(idx.resolveVirtual(hits[0].filename));
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('WsFrameParser decodes masked client frames and computeAcceptKey matches RFC 6455', () => {
    assert.equal(
        computeAcceptKey('dGhlIHNhbXBsZSBub25jZQ=='),
        's3pPLMBiTxaQ9kYGzzhZRbK+xOo='
    );
    const payload = Buffer.from('{"hello":"tracks"}');
    const mask = Buffer.from([1, 2, 3, 4]);
    const masked = Buffer.from(payload);
    for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i & 3];
    const wire = Buffer.concat([Buffer.from([0x81, 0x80 | payload.length]), mask, masked]);
    const parsed = new WsFrameParser().push(wire);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].payload.toString('utf8'), '{"hello":"tracks"}');

    const serverFrame = encodeWsFrame('ok');
    assert.equal(serverFrame[0], 0x81);
    assert.equal(serverFrame[1], 2);
});

test('Full loopback E2E: login → search → browse → download (w/ fallback) → HTTP Range stream', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-e2e-'));
    const audioPayload = Buffer.from('ID3-FAKE-AUDIO-BYTES-0123456789-ABCDEFGHIJKLMNOPQRSTUVWXYZ');

    const mockSockets = new Set();
    const track = s => { mockSockets.add(s); s.on('close', () => mockSockets.delete(s)); };

    // Mock Peer TCP server ('good_peer')
    const peerServer = net.createServer(sock => {
        track(sock);
        const dec = new FrameDecoder();
        let mode = null;
        let peerToken = 0;
        let fileMode = false;

        sock.on('data', chunk => {
            if (!mode) {
                const first = dec.popOne(chunk);
                if (!first) return;
                const init = decodePeerInit(first);
                mode = init.connType;
                peerToken = init.token;
                if (mode === 'F') {
                    fileMode = true;
                    sock.removeAllListeners('data');
                    let buf = Buffer.from(dec.buffer);
                    const check = () => {
                        if (buf.length >= 12) {
                            const off = decodeTransferOffset(buf.subarray(4, 12));
                            sock.end(audioPayload.subarray(off || 0));
                        }
                    };
                    sock.on('data', c => { buf = Buffer.concat([buf, c]); check(); });
                    check();
                    return;
                }
                // Handle any remaining framed messages bundled with PeerInit
                chunk = dec.buffer;
                dec.buffer = Buffer.alloc(0);
            }
            for (const f of dec.push(chunk)) {
                const msg = decodePeerMessage(f);
                if (msg.type === 'SHARES_REQUEST') {
                    sock.write(encodeSharesReply([{
                        name: 'Music\\Synth',
                        files: [{ filename: 'Nightcall.mp3', size: audioPayload.length, ext: 'mp3', bitrate: 320 }],
                    }]));
                } else if (msg.type === 'FOLDER_CONTENTS_REQUEST') {
                    if (msg.folder === 'Muda') return;
                    const f = n => ({ filename: n, size: 9, ext: 'mp3', bitrate: 320 });
                    sock.write(encodeFolderContentsReply(msg.token + 1, msg.folder, [{ name: msg.folder, files: [f('dolent.mp3')] }]));
                    sock.write(encodeFolderContentsReply(msg.token, msg.folder, [{ name: msg.folder + '\\CD 2', files: [f('x.mp3')] }, { name: msg.folder, files: [f('01 - Nit.mp3'), f('02 - Dia.mp3')] }]));
                } else if (msg.type === 'TRANSFER_REQUEST' && msg.direction === TRANSFER_DIR.DOWNLOAD) {
                    sock.write(encodeTransferReply(msg.token, true, audioPayload.length));
                }
            }
        });
    });

    // Mock Soulseek Peer ('bad_peer' that denies transfer to verify auto-fallback!)
    const badPeer = net.createServer(sock => {
        track(sock);
        const dec = new FrameDecoder();
        let initDone = false;
        sock.on('data', chunk => {
            for (const f of dec.push(chunk)) {
                if (!initDone) { initDone = true; continue; }
                const msg = decodePeerMessage(f);
                if (msg.type === 'TRANSFER_REQUEST') {
                    sock.write(encodeTransferReply(msg.token, false, 'File not shared.'));
                }
            }
        });
    });

    await new Promise(r => peerServer.listen(0, '127.0.0.1', r));
    await new Promise(r => badPeer.listen(0, '127.0.0.1', r));
    const peerPort = peerServer.address().port;
    const badPort = badPeer.address().port;

    // Mock Soulseek Central Server
    const slskServer = net.createServer(sock => {
        track(sock);
        const dec = new FrameDecoder();
        let loggedUser = '';
        sock.on('data', chunk => {
            for (const f of dec.push(chunk)) {
                const r = new ByteReader(f);
                const code = r.u32();
                if (code === SERVER_MSG.LOGIN) {
                    const user = r.str();
                    const pw = r.str();
                    const ver = r.u32();
                    const hash = r.str();
                    assert.equal(user, 'tester');
                    assert.equal(ver, 160);
                    assert.equal(hash, loginHash(user, pw));
                    loggedUser = user;
                    sock.write(
                        new ByteWriter().bool(true).str('Mock Soulseek').u32(ipToU32('127.0.0.1')).str('h').bool(false)
                            .frame32(SERVER_MSG.LOGIN)
                    );
                } else if (code === SERVER_MSG.GET_PEER_ADDRESS) {
                    const username = r.str();
                    const port = username === 'bad_peer' ? badPort : peerPort;
                    sock.write(
                        new ByteWriter().str(username).u32(ipToU32('127.0.0.1')).u32(port).u32(0).u16(0)
                            .frame32(SERVER_MSG.GET_PEER_ADDRESS)
                    );
                } else if (code === SERVER_MSG.FILE_SEARCH) {
                    const token = r.u32();
                    const query = r.str();
                    assert.equal(query, 'nightcall');
                    // Simulate good_peer responding directly over P socket
                    const peerSock = net.createConnection({ host: '127.0.0.1', port: engine.listenPort }, () => {
                        track(peerSock);
                        peerSock.write(encodePeerInit('good_peer', 'P', 777));
                        peerSock.write(encodeFileSearchResponse({
                            username: 'good_peer',
                            token,
                            slotFree: true,
                            avgSpeed: 900000,
                            queueLen: 0,
                            files: [{
                                filename: 'Music\\Synth\\Nightcall.mp3',
                                size: audioPayload.length,
                                ext: 'mp3',
                                bitrate: 320,
                                duration: 258,
                            }],
                        }), () => peerSock.end());
                    });
                    peerSock.on('error', () => {});
                    assert.equal(loggedUser, 'tester');
                }
            }
        });
    });
    await new Promise(r => slskServer.listen(0, '127.0.0.1', r));
    const slskPort = slskServer.address().port;

    const store = new StateStore(tmp);
    store.saveConfig({
        serverHost: '127.0.0.1',
        serverPort: slskPort,
        listenPort: 0,
        username: 'tester',
        password: 'pw',
        autoFallback: true,
    });
    const engine = new TracksEngine(store);
    const { server, close } = createTracksServer({ engine, store });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const apiBase = `http://127.0.0.1:${server.address().port}`;
    const authHeaders = { Authorization: `Bearer ${store.data.apiToken}`, 'Content-Type': 'application/json' };

    try {
        // 1. Auth guard
        const unauth = await fetch(`${apiBase}/api/status`);
        assert.equal(unauth.status, 401);

        // 2. Connect to mock Soulseek server
        const connRes = await fetch(`${apiBase}/api/connect`, { method: 'POST', headers: authHeaders });
        assert.equal(connRes.status, 200);
        const connJson = await connRes.json();
        assert.equal(connJson.status, 'connected');

        // 3. Search & receive zlib FileSearchResponse from good_peer
        const srchRes = await fetch(`${apiBase}/api/search`, {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({ query: 'nightcall' }),
        });
        const { token } = await srchRes.json();
        await new Promise(r => setTimeout(r, 150));
        const resJson = await (await fetch(`${apiBase}/api/search/${token}`, { headers: authHeaders })).json();
        assert.equal(resJson.groups.length, 1);
        assert.equal(resJson.groups[0].best.username, 'good_peer');

        // 4. Browse good_peer shares
        const browseJson = await (await fetch(`${apiBase}/api/browse/good_peer`, { headers: authHeaders })).json();
        assert.equal(browseJson.dirs.length, 1);
        assert.equal(browseJson.dirs[0].files[0].filename, 'Nightcall.mp3');

        // Una sola carpeta: els seus fitxers i no els de dins, i sense fer cas d'una resposta que no s'ha demanat
        const carpeta = await fetch(`${apiBase}/api/folder/good_peer?dir=${encodeURIComponent('Música\\Àlbum & més')}`, { headers: authHeaders });
        assert.deepEqual((await carpeta.json()).files.map(f => f.filename), ['01 - Nit.mp3', '02 - Dia.mp3']);
        assert.equal((await fetch(`${apiBase}/api/folder/good_peer`, { headers: authHeaders })).status, 400);
        await assert.rejects(engine.browseFolder('good_peer', 'Muda', 50), /timeout/);
        assert.equal(engine.folderWaiters.size, 0);

        // 5. Enqueue download starting with bad_peer -> auto-fallback to good_peer!
        const dlDone = new Promise(resolve => {
            engine.on('download', d => { if (d.state === 'completed') resolve(d); });
        });
        const dlStart = await (await fetch(`${apiBase}/api/downloads`, {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({
                username: 'bad_peer',
                filename: 'Music\\Synth\\Nightcall.mp3',
                size: audioPayload.length,
                bitrate: 320,
                fallbacks: [
                    { username: 'bad_peer', filename: 'Music\\Synth\\Nightcall.mp3', size: audioPayload.length },
                    { username: 'good_peer', filename: 'Music\\Synth\\Nightcall.mp3', size: audioPayload.length, bitrate: 320, slotFree: true },
                ],
            }),
        })).json();
        const completed = await dlDone;
        assert.equal(completed.id, dlStart.id);
        assert.equal(completed.username, 'good_peer');
        assert.equal(completed.downloaded, audioPayload.length);

        // 6. Stream via HTTP with Range header & CORS (for radio equalizer + seeking!)
        const streamRes = await fetch(`${apiBase}/api/stream/${completed.id}?token=${store.data.apiToken}`, {
            headers: { Range: 'bytes=0-15', Origin: 'https://mr-d0nut.github.io' },
        });
        assert.equal(streamRes.status, 206);
        assert.equal(streamRes.headers.get('access-control-allow-origin'), 'https://mr-d0nut.github.io');
        assert.equal(streamRes.headers.get('content-range'), `bytes 0-15/${audioPayload.length}`);
        const slice = Buffer.from(await streamRes.arrayBuffer());
        assert.deepEqual(slice, audioPayload.subarray(0, 16));
    } finally {
        engine.shutdown();
        for (const s of mockSockets) { try { s.destroy(); } catch {} }
        await close();
        slskServer.close();
        peerServer.close();
        badPeer.close();
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('static serving works inside dot-prefixed parent dirs and blocks hidden repo files', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-static-'));
    const hiddenParent = path.join(tmp, '.gemini', 'radio');
    fs.mkdirSync(path.join(hiddenParent, '.git'), { recursive: true });
    fs.writeFileSync(path.join(hiddenParent, 'index.html'), '<html><head></head><body><h1>ok</h1></body></html>');
    fs.writeFileSync(path.join(hiddenParent, '.git', 'config'), 'secret');

    const store = new StateStore(path.join(tmp, 'data'));
    assert.equal(store.data.downloadDir, process.env.TRACKS_DOWNLOAD_DIR);
    assert.deepEqual(store.data.sharedDirs, [store.data.downloadDir]);

    const engine = new TracksEngine(store);
    const { server, close } = createTracksServer({ engine, store, staticDir: hiddenParent });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
        const okRes = await fetch(`${base}/`);
        assert.equal(okRes.status, 200);
        const body = await okRes.text();
        assert.ok(body.includes('<h1>ok</h1>'));
        assert.ok(body.includes('window.__TRACKS_BOOTSTRAP__='));
        assert.ok(body.includes(store.data.apiToken));

        // Un domini forà que apunti a 127.0.0.1 no s'emporta el token
        const fora = await new Promise((ok, ko) => http.get(`${base}/`, { headers: { Host: 'fora.example' } }, r => {
            let t = ''; r.on('data', d => { t += d; }).on('end', () => ok(t));
        }).on('error', ko));
        assert.ok(!fora.includes(store.data.apiToken));

        const blockedRes = await fetch(`${base}/.git/config`);
        assert.equal(blockedRes.status, 403);
    } finally {
        engine.shutdown();
        await close();
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('progressive streaming tails growing downloads without early EOF and deduplicates active downloads', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-prog-'));
    const store = new StateStore(tmp);
    const engine = new TracksEngine(store);
    const { server, close } = createTracksServer({ engine, store });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}`;

    try {
        engine._kickDownload = () => {};
        // Deduplication check
        const d1 = engine.enqueueDownload({ username: 'alice', filename: 'Music\\Track.mp3', size: 100 });
        const d2 = engine.enqueueDownload({ username: 'alice', filename: 'Music\\Track.mp3', size: 100 });
        assert.equal(d1.id, d2.id);
        assert.equal(engine.listDownloads().length, 1);

        // Simulate in-progress download writing two chunks over time
        const entry = engine.downloads.get(d1.id);
        entry.state = 'downloading';
        entry.reason = 'Queued';
        engine._setDownloadState(entry, 'downloading', { reason: '', queuePlace: 0 });
        assert.equal(entry.reason, '');
        fs.writeFileSync(entry.localPath, Buffer.from('CHUNK1-'));

        const fetchPromise = fetch(`${base}/api/stream/${d1.id}?token=${store.data.apiToken}`);
        await new Promise(r => setTimeout(r, 200));
        fs.appendFileSync(entry.localPath, Buffer.from('CHUNK2-END'));
        entry.state = 'completed';

        const res = await fetchPromise;
        assert.equal(res.status, 200);
        const body = await res.text();
        assert.equal(body, 'CHUNK1-CHUNK2-END');

        // Anti-share-block fallback skips peers that reject for 0 shares/leech
        assert.equal(engine._isShareBlockReason('Banned: not sharing any files'), true);
        assert.equal(engine._isShareBlockReason('User is a leech'), true);
        const d3 = engine.enqueueDownload({
            username: 'strict1',
            filename: 'Music\\Hit.mp3',
            size: 100,
            fallbacks: [
                { username: 'strict1', filename: 'Music\\Hit.mp3', size: 100 },
                { username: 'strict2', filename: 'Music\\Hit.mp3', size: 100 },
                { username: 'friendly', filename: 'Music\\Hit.mp3', size: 100, slotFree: true },
            ],
        });
        const dl3 = engine.downloads.get(d3.id);
        engine.shareDeniedPeers.set('strict2', Date.now());
        engine._handleDownloadFailure(dl3, 'Please share files');
        assert.equal(dl3.username, 'friendly');

        // Fallback to a different peer MUST delete the old peer's partial file (never send stale resume offset!)
        const d4 = engine.enqueueDownload({
            username: 'peer_flac',
            filename: 'Music\\Song.flac',
            size: 50000,
            fallbacks: [
                { username: 'peer_flac', filename: 'Music\\Song.flac', size: 50000 },
                { username: 'peer_mp3', filename: 'Music\\Song.mp3', size: 9000, bitrate: 320, slotFree: true },
            ],
        });
        const dl4 = engine.downloads.get(d4.id);
        const oldPartialPath = dl4.localPath;
        fs.writeFileSync(oldPartialPath, Buffer.alloc(4096, 7));
        dl4.downloaded = 4096;
        dl4.samePeerRetries = 2; // exhausted same-peer retries -> must fall back cleanly
        engine._handleDownloadFailure(dl4, 'Upload failed');
        assert.equal(dl4.username, 'peer_mp3');
        assert.equal(dl4.downloaded, 0);
        assert.equal(dl4.mime, 'audio/mpeg');
        assert.equal(fs.existsSync(oldPartialPath), false);
    } finally {
        engine.shutdown();
        await close();
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

// Un error que no agafa ningú tanca el motor, i amb ell totes les cançons del Mac
test('el que arribi malament de fora no tomba el motor', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-dur-'));
    const store = new StateStore(tmp), engine = new TracksEngine(store);
    const { server, close } = createTracksServer({ engine, store });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}`;
    const perduts = [], apunta = e => perduts.push(e.message);
    process.on('uncaughtException', apunta); process.on('unhandledRejection', apunta);
    // Un servidor de Soulseek que deixa entrar i després envia un missatge tallat
    const slsk = net.createServer(s => s.on('error', () => {}).once('data', () => {
        const ok = new ByteWriter().u32(SERVER_MSG.LOGIN).u8(1).str('hola').u32(ipToU32('127.0.0.1')).build();
        const tallat = Buffer.alloc(8); tallat.writeUInt32LE(4, 0); tallat.writeUInt32LE(SERVER_MSG.CONNECT_TO_PEER, 4);
        const llarg = Buffer.alloc(4); llarg.writeUInt32LE(ok.length, 0);
        s.write(Buffer.concat([llarg, ok, tallat]));
    }));
    await new Promise(r => slsk.listen(0, '127.0.0.1', r));
    try {
        // Un port que no existeix
        await engine._handleConnectToPeer({ username: 'x', connType: 'P', ip: '127.0.0.1', port: 70000, token: 1 });
        // La cançó ja no es pot llegir quan es demana
        fs.mkdirSync(path.join(tmp, 'no-es-un-fitxer'));
        store.addLibraryItem({ id: 'mala', title: 'x', localPath: path.join(tmp, 'no-es-un-fitxer'), mime: 'audio/mpeg', size: 1 });
        for (const headers of [{}, { Range: 'bytes=0-' }]) await fetch(`${base}/api/stream/mala?token=${store.data.apiToken}`, { headers }).then(r => r.arrayBuffer()).catch(() => {});
        // El disc no deixa escriure la baixada
        engine._kickDownload = () => {};
        const dl = engine.downloads.get(engine.enqueueDownload({ username: 'a', filename: 'M\\T.mp3', size: 9 }).id);
        dl.localPath = path.join(tmp, 'no', 'hi', 'es.mp3');
        const falles = []; engine._handleDownloadFailure = (_, r) => falles.push(r);
        engine._receiveFileOnSocket(dl, new net.Socket().on('error', () => {}), 1, Buffer.from('abc'), true);
        Object.assign(store.data, { username: 'u', password: 'p', serverHost: '127.0.0.1', serverPort: slsk.address().port, listenPort: 0 });
        await engine.connect();
        await new Promise(r => setTimeout(r, 150));
        assert.deepEqual(perduts, []);
        assert.equal(falles.length, 1, 'la baixada diu que ha fallat');
        assert.equal((await fetch(`${base}/api/library?token=${store.data.apiToken}`)).status, 200);
    } finally {
        process.off('uncaughtException', apunta); process.off('unhandledRejection', apunta);
        engine.shutdown(); slsk.close();
        await close();
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('si es rebutja el port habitual, el motor entra per l’alternatiu només abans del login', { timeout: 4000 }, async t => {
    const store = new StateStore(fs.mkdtempSync(path.join(os.tmpdir(), 'radio-ports-')));
    Object.assign(store.data, { username: 'prova', password: 'prova', listenPort: 0 });
    const motor = new TracksEngine(store);
    const ports = [], connecta = net.createConnection;
    let talla = false;
    const servidor = net.createServer(s => s.on('error', () => {}).once('data', () => {
        if (talla) return s.end();
        const ok = new ByteWriter().u32(SERVER_MSG.LOGIN).u8(1).str('hola').u32(ipToU32('127.0.0.1')).build();
        const mida = Buffer.alloc(4);
        mida.writeUInt32LE(ok.length);
        s.write(Buffer.concat([mida, ok]));
    }));
    await new Promise(r => servidor.listen(0, '127.0.0.1', r));
    t.mock.method(net, 'createConnection', ({ port }) => {
        ports.push(port);
        if (!talla && port === 2242) {
            const s = new net.Socket();
            queueMicrotask(() => s.destroy(Object.assign(new Error('refusat'), { code: 'ECONNREFUSED' })));
            return s;
        }
        return connecta({ host: '127.0.0.1', port: servidor.address().port });
    });
    try {
        assert.equal((await motor.connect()).status, 'connected');
        assert.deepEqual(ports, [2242, 2416]);
        talla = true;
        await assert.rejects(motor.connect(), /Connection closed/);
        assert.deepEqual(ports, [2242, 2416, 2242]);
        assert.equal(motor.status, 'error');
    } finally { motor.shutdown(); servidor.close(); }
});
