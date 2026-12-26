import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    scoreResult,
    groupAndRankResults,
    nextFallbackPeer,
    normalizeTrackKey,
} from '../tracks-engine/ranking.mjs';
import { ShareIndex } from '../tracks-engine/shares.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('normalizeTrackKey groups identical tracks across peers, accents, apostrophes, and remaster tags', () => {
    assert.equal(
        normalizeTrackKey('Music\\Artist\\01 - Song Name [FLAC].flac'),
        normalizeTrackKey('Shared\\Artist\\Song Name (320).mp3')
    );
    assert.equal(
        normalizeTrackKey('Music\\Beyoncé\\01 - Déjà Vu - Remastered 2011.flac'),
        normalizeTrackKey('Shared\\Beyonce\\2-01 - Deja Vu (Original Mix).mp3')
    );
    assert.equal(
        normalizeTrackKey("Music\\Journey\\Don't Stop.flac"),
        normalizeTrackKey('Shared\\Journey\\Dont_Stop.mp3')
    );
    assert.equal(normalizeTrackKey('Music\\Кино\\01 - Группа крови.flac'), 'группа крови');
});

test('scoreResult matches accented filenames with unaccented queries and prioritizes title-track filename over folder name', () => {
    const introInSameAlbum = {
        filename: 'Music\\Banda Blava\\Mar Endins\\01 - Intro.flac',
        bitrate: 950,
        slotFree: true,
        queueLen: 0,
        avgSpeed: 500000,
        size: 15e6,
    };
    const actualTitleTrack = {
        filename: 'Music\\Banda Blava\\Mar Endins\\03 - Mar Endins.flac',
        bitrate: 950,
        slotFree: true,
        queueLen: 0,
        avgSpeed: 500000,
        size: 25e6,
    };
    assert.ok(
        scoreResult(actualTitleTrack, 'banda blava mar endins') > scoreResult(introInSameAlbum, 'banda blava mar endins'),
        'title track must score higher than another song inside an album folder of the same name'
    );

    const accented = { filename: "Music\\Beyoncé\\Don't Stop Déjà Vu.flac", bitrate: 950, slotFree: true, size: 25e6 };
    const unrelated = { filename: 'Music\\Other\\Something Else.flac', bitrate: 950, slotFree: true, size: 25e6 };
    assert.ok(scoreResult(accented, 'beyonce dont stop deja vu') > scoreResult(unrelated, 'beyonce dont stop deja vu') + 14);
});

test('scoreResult prioritizes FLAC and free slots over slow queued MP3s', () => {
    const flacFree = {
        filename: 'A\\B\\Track.flac',
        bitrate: 950,
        slotFree: true,
        queueLen: 0,
        avgSpeed: 800000,
    };
    const mp3Queued = {
        filename: 'A\\B\\Track.mp3',
        bitrate: 128,
        slotFree: false,
        queueLen: 50,
        avgSpeed: 40000,
    };
    assert.ok(scoreResult(flacFree, 'track') > scoreResult(mp3Queued, 'track') + 40);
});

test('groupAndRankResults deduplicates, filters, and orders alternatives', () => {
    const raw = [
        { username: 'slow_user', filename: 'x\\01 - Midnight City.mp3', bitrate: 128, slotFree: false, queueLen: 10, avgSpeed: 10000, size: 3e6 },
        { username: 'fast_flac', filename: 'y\\Midnight City [FLAC].flac', bitrate: 980, slotFree: true, queueLen: 0, avgSpeed: 900000, size: 28e6 },
        { username: 'cover_jpg', filename: 'y\\cover.jpg', size: 50000 },
        { username: 'mp3_320', filename: 'z\\Midnight City.mp3', bitrate: 320, slotFree: true, queueLen: 0, avgSpeed: 400000, size: 9e6 },
    ];
    const all = groupAndRankResults(raw, { query: 'midnight city' });
    assert.equal(all.length, 1); // cover.jpg skipped, 3 audio grouped into 1
    assert.equal(all[0].peerCount, 3);
    assert.equal(all[0].best.username, 'fast_flac');
    assert.equal(all[0].freeSlotCount, 2);

    const lossless = groupAndRankResults(raw, { format: 'lossless' });
    assert.equal(lossless[0].peerCount, 1);

    const onlyFree = groupAndRankResults(raw, { freeSlotOnly: true });
    assert.equal(onlyFree[0].peerCount, 2);
});

test('nextFallbackPeer picks best untried peer', () => {
    const candidates = [
        { username: 'p1', filename: 'a.flac', slotFree: true, queueLen: 0, avgSpeed: 500000 },
        { username: 'p2', filename: 'a.mp3', bitrate: 320, slotFree: true, queueLen: 0, avgSpeed: 400000 },
        { username: 'p3', filename: 'a.mp3', bitrate: 128, slotFree: false, queueLen: 30, avgSpeed: 10000 },
    ];
    const tried = new Set(['p1\0a.flac']);
    const next = nextFallbackPeer(candidates, tried);
    assert.equal(next.username, 'p2');
    tried.add('p2\0a.mp3');
    tried.add('p3\0a.mp3');
    assert.equal(nextFallbackPeer(candidates, tried), null);
});

test('browser-unplayable formats (wma/aiff) and tiny stubs rank below playable tracks', () => {
    const raw = [
        { username: 'aiff_peer', filename: 'x\\Track.aiff', bitrate: 1411, slotFree: true, queueLen: 0, avgSpeed: 900000, size: 30e6 },
        { username: 'wma_peer', filename: 'x\\Track.wma', bitrate: 320, slotFree: true, queueLen: 0, avgSpeed: 900000, size: 8e6 },
        { username: 'stub_peer', filename: 'x\\Track.flac', bitrate: 900, slotFree: true, queueLen: 0, avgSpeed: 900000, size: 12000 },
        { username: 'mp3_ok', filename: 'x\\Track.mp3', bitrate: 320, slotFree: true, queueLen: 0, avgSpeed: 500000, size: 9e6 },
    ];
    const ranked = groupAndRankResults(raw, { query: 'track' });
    assert.equal(ranked.length, 1);
    assert.equal(ranked[0].best.username, 'mp3_ok');
    assert.equal(ranked[0].best.playable, true);
    const aiff = ranked[0].peers.find(p => p.username === 'aiff_peer');
    assert.equal(aiff.playable, false);

    // 128k data-saver filter (maxBitrate: 192) keeps lightweight lossy and excludes FLAC & 320k
    const mixed = [
        { username: 'u_flac', filename: 'x\\Song.flac', bitrate: 950, slotFree: true, size: 35e6 },
        { username: 'u_320', filename: 'x\\Song.mp3', bitrate: 320, slotFree: true, size: 9e6 },
        { username: 'u_128', filename: 'x\\Song.mp3', bitrate: 128, slotFree: true, size: 3.5e6 },
    ];
    const dataSaver = groupAndRankResults(mixed, { maxBitrate: 192 });
    assert.equal(dataSaver.length, 1);
    assert.equal(dataSaver[0].peerCount, 1);
    assert.equal(dataSaver[0].best.username, 'u_128');
});

test('ShareIndex.search matches across accents, apostrophes, and exclusions', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-share-norm-'));
    try {
        const dir = path.join(tmp, 'Beyoncé');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "01 - Don't Stop Déjà Vu.flac"), Buffer.alloc(512, 1));
        fs.writeFileSync(path.join(dir, '02 - Déjà Vu (Remix).mp3'), Buffer.alloc(512, 2));
        const idx = new ShareIndex([tmp]);
        idx.scan();
        const hits = idx.search('beyonce dont deja -remix');
        assert.equal(hits.length, 1);
        assert.match(hits[0].filename, /Don't Stop/);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});
