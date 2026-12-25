import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    ByteWriter,
    ByteReader,
    FrameDecoder,
    loginHash,
    ipFromU32LE,
    ipToU32,
    encodeLogin,
    encodeFileSearchResponse,
    encodeSharesReply,
    encodePeerInit,
    encodePierceFirewall,
    encodeTransferRequest,
    encodeTransferReply,
    decodeServerMessage,
    decodePeerInit,
    decodePeerMessage,
    SERVER_MSG,
    TRANSFER_DIR,
} from '../tracks-engine/protocol.mjs';

test('ByteWriter/ByteReader roundtrip covers ints, bools, and UTF-8 strings', () => {
    const w = new ByteWriter()
        .u8(255)
        .bool(true)
        .bool(false)
        .u16(54321)
        .u32(0xdeadbeef)
        .u64(9876543210123)
        .str('Ràdio Tracks — 🎵');
    const r = new ByteReader(w.build());
    assert.equal(r.u8(), 255);
    assert.equal(r.bool(), true);
    assert.equal(r.bool(), false);
    assert.equal(r.u16(), 54321);
    assert.equal(r.u32(), 0xdeadbeef);
    assert.equal(r.u64(), 9876543210123);
    assert.equal(r.str(), 'Ràdio Tracks — 🎵');
    assert.equal(r.remaining, 0);
});

test('FrameDecoder handles split chunks and coalesced frames', () => {
    const f1 = encodePeerInit('alice', 'P', 12345);
    const f2 = encodePierceFirewall(67890);
    const joined = Buffer.concat([f1, f2]);
    const dec = new FrameDecoder();

    const out = [];
    for (let i = 0; i < joined.length; i += 3) {
        out.push(...dec.push(joined.subarray(i, i + 3)));
    }
    assert.equal(out.length, 2);
    assert.deepEqual(decodePeerInit(out[0]), { code: 1, type: 'PEER_INIT', username: 'alice', connType: 'P', token: 12345 });
    assert.deepEqual(decodePeerInit(out[1]), { code: 0, type: 'PIERCE_FIREWALL', token: 67890 });
});

test('loginHash matches Soulseek MD5(username+password) and login frame decodes', () => {
    const frame = encodeLogin('donut', 'secret123');
    const decoded = new FrameDecoder().push(frame)[0];
    const r = new ByteReader(decoded);
    assert.equal(r.u32(), SERVER_MSG.LOGIN);
    assert.equal(r.str(), 'donut');
    assert.equal(r.str(), 'secret123');
    assert.equal(r.u32(), 160);
    assert.equal(r.str(), loginHash('donut', 'secret123'));
    assert.equal(r.u32(), 1);
});

test('IPv4 conversion roundtrips cleanly', () => {
    assert.equal(ipFromU32LE(ipToU32('127.0.0.1')), '127.0.0.1');
    assert.equal(ipFromU32LE(ipToU32('192.168.1.42')), '192.168.1.42');
});

test('decodeServerMessage decodes login success and failure', () => {
    const okFrame = new ByteWriter()
        .bool(true).str('Welcome!').u32(ipToU32('1.2.3.4')).str('abc').bool(false)
        .frame32(SERVER_MSG.LOGIN);
    const okMsg = decodeServerMessage(new FrameDecoder().push(okFrame)[0]);
    assert.equal(okMsg.success, true);
    assert.equal(okMsg.greeting, 'Welcome!');
    assert.equal(okMsg.ip, '1.2.3.4');

    const errFrame = new ByteWriter().bool(false).str('INVALIDPASS').frame32(SERVER_MSG.LOGIN);
    const errMsg = decodeServerMessage(new FrameDecoder().push(errFrame)[0]);
    assert.equal(errMsg.success, false);
    assert.equal(errMsg.reason, 'INVALIDPASS');
});

test('zlib FileSearchResponse roundtrips files and audio attributes', () => {
    const pkt = encodeFileSearchResponse({
        username: 'dj_bcn',
        token: 4242,
        slotFree: true,
        avgSpeed: 512000,
        queueLen: 2,
        files: [{
            filename: 'Music\\Daft Punk\\01 - One More Time.flac',
            size: 38000000,
            ext: 'flac',
            bitrate: 1024,
            duration: 320,
            vbr: false,
            sampleRate: 44100,
            bitDepth: 16,
        }],
    });
    const msg = decodePeerMessage(new FrameDecoder().push(pkt)[0]);
    assert.equal(msg.type, 'FILE_SEARCH_RESPONSE');
    assert.equal(msg.username, 'dj_bcn');
    assert.equal(msg.token, 4242);
    assert.equal(msg.slotFree, true);
    assert.equal(msg.avgSpeed, 512000);
    assert.equal(msg.queueLen, 2);
    assert.equal(msg.files.length, 1);
    assert.equal(msg.files[0].bitrate, 1024);
    assert.equal(msg.files[0].duration, 320);
    assert.equal(msg.files[0].bitDepth, 16);
});

test('zlib SharesReply roundtrips directory trees', () => {
    const pkt = encodeSharesReply([{
        name: 'Music\\Jazz',
        files: [{ filename: 'Kind of Blue.flac', size: 42000000, ext: 'flac', duration: 540 }],
    }]);
    const msg = decodePeerMessage(new FrameDecoder().push(pkt)[0]);
    assert.equal(msg.type, 'SHARES_REPLY');
    assert.equal(msg.dirs.length, 1);
    assert.equal(msg.dirs[0].name, 'Music\\Jazz');
    assert.equal(msg.dirs[0].files[0].filename, 'Kind of Blue.flac');
});

test('TransferRequest and TransferReply roundtrip cleanly', () => {
    const req = encodeTransferRequest(TRANSFER_DIR.DOWNLOAD, 99, 'a\\b.mp3');
    const reqMsg = decodePeerMessage(new FrameDecoder().push(req)[0]);
    assert.equal(reqMsg.direction, TRANSFER_DIR.DOWNLOAD);
    assert.equal(reqMsg.token, 99);
    assert.equal(reqMsg.filename, 'a\\b.mp3');

    const rep = encodeTransferReply(99, true, 123456);
    const repMsg = decodePeerMessage(new FrameDecoder().push(rep)[0]);
    assert.equal(repMsg.allowed, true);
    assert.equal(repMsg.size, 123456);
});
