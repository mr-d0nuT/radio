import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    scoreResult,
    groupAndRankResults,
    nextFallbackPeer,
    normalizeTrackKey,
    analyzeSearchQuery,
    matchQueryLevel,
} from '../tracks-engine/ranking.mjs';
import { ShareIndex } from '../tracks-engine/shares.mjs';
import { StateStore } from '../tracks-engine/state.mjs';
import { TracksEngine } from '../tracks-engine/client.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Les baixades de prova, mai a la música de debò de qui les passa
process.env.TRACKS_DOWNLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-baixades-'));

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

test('nextFallbackPeer prioritizes free slots and shorter upload queues over deep-queued lossless peers', () => {
    const candidates = [
        { username: 'deep_flac', filename: 'x\\Song.flac', bitrate: 980, slotFree: false, queueLen: 45, avgSpeed: 900000 },
        { username: 'short_mp3', filename: 'x\\Song.mp3', bitrate: 320, slotFree: false, queueLen: 2, avgSpeed: 400000 },
        { username: 'free_mp3', filename: 'x\\Song.mp3', bitrate: 256, slotFree: true, queueLen: 0, avgSpeed: 300000 },
    ];
    const tried = new Set();
    const first = nextFallbackPeer(candidates, tried);
    assert.equal(first.username, 'free_mp3');
    tried.add('free_mp3\0x\\Song.mp3');
    const second = nextFallbackPeer(candidates, tried);
    assert.equal(second.username, 'short_mp3');
});

test('TracksEngine switches away from deep queues to free peers, and holds living queue spots instead of failing', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-queue-smart-'));
    const store = new StateStore(tmp);
    const engine = new TracksEngine(store);
    engine.queueProbeMs = 30;
    engine.queuePollMs = 200;
    engine._kickDownload = dl => { dl._queuedSince = 0; engine._setDownloadState(dl, 'connecting', { reason: '' }); };

    try {
        // 1. Deep queue (#12) with an untried free-slot fallback -> switches immediately to free_peer!
        const pub1 = engine.enqueueDownload({
            username: 'busy_peer',
            filename: 'Music\\Song1.flac',
            size: 1000,
            fallbacks: [
                { username: 'busy_peer', filename: 'Music\\Song1.flac', slotFree: false, queueLen: 12 },
                { username: 'free_peer', filename: 'Music\\Song1.mp3', bitrate: 320, slotFree: true, queueLen: 0 },
            ],
        });
        const dl1 = engine.downloads.get(pub1.id);
        engine._onDownloadQueued(dl1, 12, 'Queued');
        assert.equal(dl1.username, 'free_peer', 'immediately jumps from queue #12 to free-slot fallback');

        // 2. Short queue (#2) probes untried peer after queueProbeMs; if untried peer fails ("File not shared"),
        // engine returns to living queued peer #2 and holds the spot instead of marking failed!
        const pub2 = engine.enqueueDownload({
            username: 'queued_alive',
            filename: 'Music\\Song2.flac',
            size: 1000,
            fallbacks: [
                { username: 'queued_alive', filename: 'Music\\Song2.flac', slotFree: false, queueLen: 2 },
                { username: 'dead_peer', filename: 'Music\\Song2.flac', slotFree: true, queueLen: 0 },
            ],
        });
        const dl2 = engine.downloads.get(pub2.id);
        engine._onDownloadQueued(dl2, 2, 'Queued');
        assert.equal(dl2.state, 'queued');
        await new Promise(r => setTimeout(r, 50));
        assert.equal(dl2.username, 'dead_peer', 'probes untried free peer after probe window');
        engine._handleDownloadFailure(dl2, 'File not shared.');
        assert.equal(dl2.username, 'queued_alive', 'returns to living queued peer when other peer fails');
        assert.notEqual(dl2.state, 'failed');
        engine._onDownloadQueued(dl2, 2, 'Queued');
        await new Promise(r => setTimeout(r, 60));
        assert.equal(dl2.state, 'queued', 'holds queue spot patiently without self-destructing');
    } finally {
        engine.shutdown();
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('Rules 1-5: normalization (with/without parens), version priority + track fallback, folder+filename match, peer tie-breaking, and generic strict search', () => {
    const variants = [
        'Chicane - Saltwater (chicane club edit)',
        'Chicane - Saltwater chicane club edit',
        'Chicane - Saltwater [chicane club edit]',
        'CHICANE_-_SALTWATER_(CHICANE_CLUB_EDIT)',
        'Chicane - Saltwater - Chicane Club Edit',
    ];
    for (const q of variants) {
        const info = analyzeSearchQuery(q);
        assert.equal(info.hasVersion, true, q);
        assert.equal(info.isGenericVersion, false, q);
        assert.equal(info.baseQuery, 'chicane saltwater', q);
        assert.equal(info.exactQuery, 'chicane saltwater club edit', q);
    }

    // Rule 3: full virtual path (folder + filename) matching
    assert.equal(matchQueryLevel('Music\\Chicane\\01-saltwater.flac', 'Chicane - Saltwater (chicane club edit)'), 1);
    assert.equal(matchQueryLevel('Music\\Chicane\\01-saltwater.flac', 'Chicane - Saltwater chicane club edit'), 1);
    assert.equal(matchQueryLevel('Music\\Chicane\\02-saltwater (chicane club edit).flac', 'Chicane - Saltwater chicane club edit'), 2);
    assert.equal(matchQueryLevel('Music\\Chicane\\03-offshore.flac', 'Chicane - Saltwater (chicane club edit)'), 0);
    assert.equal(matchQueryLevel('Music\\OtherArtist\\01-saltwater.flac', 'Chicane - Saltwater (chicane club edit)'), 0);

    // Rules 2 & 4: gather all versions across peers, exact version first, then other versions, broken by slotFree -> bitrate/format -> queueLen
    const swarm = [
        { username: 'other_song', filename: 'Music\\Chicane\\03-offshore.flac', bitrate: 980, slotFree: true, queueLen: 0, size: 28e6 },
        { username: 'wrong_artist', filename: 'Music\\Other\\01-saltwater.flac', bitrate: 980, slotFree: true, queueLen: 0, size: 28e6 },
        { username: 'radio_deep_q', filename: 'Shared\\Chicane - Saltwater (Radio Edit).mp3', bitrate: 192, slotFree: false, queueLen: 24, size: 6e6 },
        { username: 'orig_short_q', filename: 'Shared\\Chicane - Saltwater (Original Mix).flac', bitrate: 950, slotFree: false, queueLen: 4, size: 32e6 },
        { username: 'tomski_free_320', filename: 'Shared\\Chicane - Saltwater (Tomski Remix).mp3', bitrate: 320, slotFree: true, queueLen: 0, size: 14e6 },
        { username: 'folder_free_flac', filename: 'Music\\Chicane\\01-saltwater.flac', bitrate: 960, slotFree: true, queueLen: 0, size: 30e6 },
        { username: 'exact_queued_flac', filename: 'Shared\\Chicane - Saltwater (Chicane Club Edit).flac', bitrate: 970, slotFree: false, queueLen: 8, size: 34e6 },
        { username: 'exact_free_320_brk', filename: 'Shared\\Chicane - Saltwater [Chicane Club Edit].mp3', bitrate: 320, slotFree: true, queueLen: 0, size: 12e6 },
        { username: 'exact_folder_flac', filename: 'Music\\Chicane\\02-saltwater (chicane club edit).flac', bitrate: 990, slotFree: true, queueLen: 0, size: 35e6 },
    ];

    const rankedParens = groupAndRankResults(swarm, { query: 'Chicane - Saltwater (chicane club edit)' });
    const rankedNoParens = groupAndRankResults(swarm, { query: 'Chicane - Saltwater chicane club edit' });
    assert.deepEqual(
        rankedParens.map(g => g.best.username),
        rankedNoParens.map(g => g.best.username),
        'query with or without parentheses produces identical ranking'
    );

    // Exact version groups (matchLevel === 2) must all precede other versions of Saltwater (matchLevel === 1)
    assert.deepEqual(
        rankedParens.map(g => [g.matchLevel, g.best.username]),
        [
            [2, 'exact_folder_flac'],   // Tier 2: folder+file match, free slot + FLAC
            [2, 'exact_free_320_brk'],  // Tier 2: [Chicane Club Edit] grouped with (Chicane Club Edit), free slot 320 beats queued FLAC
            [1, 'folder_free_flac'],    // Tier 1: folder Chicane + 01-saltwater.flac, free slot + FLAC
            [1, 'tomski_free_320'],     // Tier 1: other mix, free slot + 320 kbps
            [1, 'orig_short_q'],        // Tier 1: other version, shorter queue (#4)
            [1, 'radio_deep_q'],        // Tier 1: Radio Edit preserved as distinct version, longer queue (#24)
        ]
    );
    // And inside the grouped [Chicane Club Edit] / (Chicane Club Edit) row, free-slot 320k peer beats queued FLAC peer
    const clubGroup = rankedParens.find(g => g.best.username === 'exact_free_320_brk');
    assert.deepEqual(clubGroup.peers.map(p => p.username), ['exact_free_320_brk', 'exact_queued_flac']);

    // Rule 5: generic mix/version-only query performs strict whole-word match with zero fallback/expansion
    for (const gq of ['club mix', '(club mix)', '[CLUB_MIX]']) {
        const gInfo = analyzeSearchQuery(gq);
        assert.equal(gInfo.isGenericVersion, true, gq);
        assert.equal(gInfo.hasVersion, false, gq);
        const strictHits = groupAndRankResults([
            ...swarm,
            { username: 'false_sub', filename: 'Music\\Nightclub\\Mixtape.mp3', bitrate: 320, slotFree: true, queueLen: 0, size: 9e6 },
            { username: 'true_club_mix', filename: 'Music\\Various\\ Anthem (Club Mix).flac', bitrate: 950, slotFree: true, queueLen: 0, size: 28e6 },
        ], { query: gq });
        assert.deepEqual(strictHits.map(g => g.best.username), ['true_club_mix']);
    }
});

test('TracksEngine filters non-audio files on _onSearchResponse and ranks base-token sessions against full target query', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-search-targetq-'));
    const store = new StateStore(tmp);
    const engine = new TracksEngine(store);
    try {
        engine.status = 'connected';
        engine.serverSocket = { destroyed: false, write() {} };
        const { token } = engine.startSearch('chicane saltwater');
        engine._onSearchResponse({
            token,
            username: 'peer_orig_flac',
            slotFree: true,
            avgSpeed: 600000,
            queueLen: 0,
            files: [
                { filename: 'Music\\Chicane\\cover.jpg', size: 80000, ext: 'jpg' },
                { filename: 'Music\\Chicane\\01-saltwater.flac', size: 30e6, ext: 'flac', bitrate: 960 },
            ],
        });
        engine._onSearchResponse({
            token,
            username: 'peer_club_320',
            slotFree: false,
            avgSpeed: 300000,
            queueLen: 5,
            files: [
                { filename: 'Shared\\Chicane - Saltwater (Chicane Club Edit).mp3', size: 11e6, ext: 'mp3', bitrate: 320 },
            ],
        });
        const res = engine.getSearchResults(token, { query: 'Chicane - Saltwater (chicane club edit)' });
        assert.equal(res.totalRaw, 2, 'cover.jpg ignored on ingestion');
        assert.deepEqual(res.groups.map(g => g.best.username), ['peer_club_320', 'peer_orig_flac']);
    } finally {
        engine.shutdown();
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});
