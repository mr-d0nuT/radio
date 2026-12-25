import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { parseSpotifyUrl, parseSpotifyEmbedHtml } from '../tracks-engine/spotify.mjs';

const require = createRequire(import.meta.url);
const Tracks = require('../tracks.js');

test('parseSpotifyUrl supports playlists, albums, intl paths, and URIs', () => {
    assert.deepEqual(
        parseSpotifyUrl('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc'),
        { type: 'playlist', id: '37i9dQZF1DXcBWIGoYBM5M' }
    );
    assert.deepEqual(
        parseSpotifyUrl('https://open.spotify.com/intl-es/album/4aawyAB9vmqN3uQ7FjRGTy'),
        { type: 'album', id: '4aawyAB9vmqN3uQ7FjRGTy' }
    );
    assert.deepEqual(
        parseSpotifyUrl('spotify:playlist:37i9dQZF1DXcBWIGoYBM5M'),
        { type: 'playlist', id: '37i9dQZF1DXcBWIGoYBM5M' }
    );
    assert.equal(parseSpotifyUrl('https://example.com/playlist/123'), null);
    assert.equal(parseSpotifyUrl('daft punk'), null);
});

test('parseSpotifyEmbedHtml extracts name, cover, and clean track queries', () => {
    const nextData = {
        props: {
            pageProps: {
                state: {
                    data: {
                        entity: {
                            type: 'playlist',
                            name: 'Late\u00a0Night Synth',
                            visualIdentity: { image: [{ url: 'https://i.scdn.co/image/cover.jpg' }] },
                            trackList: [
                                { title: 'Nightcall', subtitle: 'Kavinsky', duration: 258000 },
                                { title: 'Midnight City', subtitle: 'M83,\u00a0Anthony Gonzalez', duration: 243000 },
                            ],
                        },
                    },
                },
            },
        },
    };
    const html = `<html><head><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextData)}</script></head></html>`;
    const list = parseSpotifyEmbedHtml(html);
    assert.equal(list.name, 'Late Night Synth');
    assert.equal(list.cover, 'https://i.scdn.co/image/cover.jpg');
    assert.equal(list.tracks.length, 2);
    assert.equal(list.tracks[0].query, 'Kavinsky Nightcall');
    assert.equal(list.tracks[0].duration, 258);
    assert.equal(list.tracks[1].query, 'M83 Midnight City');
});

test('tracks.js Spotify detection and queue order helpers work cleanly', () => {
    assert.deepEqual(Tracks.llegeixEnllac('spotify:album:37i9dQZF1DXcBWIGoYBM5M'), { tipus: 'album', url: 'https://open.spotify.com/album/37i9dQZF1DXcBWIGoYBM5M' });
    assert.equal(Tracks.llegeixEnllac('milk ink'), null);
    assert.deepEqual(Tracks.buildQueueOrder(4, false), [0, 1, 2, 3]);
    const shuffled = Tracks.buildQueueOrder(5, true, () => 0.1);
    assert.equal(shuffled.length, 5);
    assert.deepEqual([...shuffled].sort(), [0, 1, 2, 3, 4]);
});

test('findLibraryMatch reuses already downloaded tracks without re-searching', () => {
    const lib = [
        { id: 'aaa', title: '2-07 - DJ Reche - Don\'t Work', filename: 'Rave\\Don\'t Work.mp3', bitrate: 320 },
        { id: 'bbb', title: 'More & More (Instrumental Mix)', filename: 'Spoiled and Zigo - More & More.flac', bitrate: 980 },
    ];
    assert.equal(Tracks.findLibraryMatch(lib, { title: "Don't Work", artist: 'DJ Reche' }).id, 'aaa');
    assert.equal(Tracks.findLibraryMatch(lib, { title: 'More & More', artist: 'Spoiled and Zigo' }).id, 'bbb');
    assert.equal(Tracks.findLibraryMatch(lib, { title: 'Nonexistent Song', artist: 'Nobody' }), null);
});

test('pickFreshCandidate skips failed/unshared users across result groups', () => {
    const groups = [
        { best: { username: 'bad1' }, peers: [{ username: 'bad1' }, { username: 'bad2' }] },
        { best: { username: 'hero' }, peers: [{ username: 'hero', slotFree: true }] },
    ];
    const picked = Tracks.pickFreshCandidate(groups, new Set(['bad1', 'bad2']));
    assert.equal(picked.best.username, 'hero');
    assert.equal(Tracks.pickFreshCandidate(groups, new Set(['bad1', 'bad2', 'hero'])), null);
});
