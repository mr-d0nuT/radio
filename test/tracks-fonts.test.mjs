import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
    esUrlAudioSegura,
    cercaArchiveOrg,
    cercaHearThis,
    cercaWikimedia,
    cercaFontsObertes,
} from '../tracks-engine/fonts.mjs';
import {
    parseSpotifyEmbedHtml,
    parseBandcampUrl,
    parseBandcampHtml,
    parseMusicBrainzUrl,
    parseMusicBrainzJson,
    cleanVideoTrackMeta,
    fetchPublicMusicLink,
} from '../tracks-engine/spotify.mjs';
import { StateStore } from '../tracks-engine/state.mjs';
import { TracksEngine } from '../tracks-engine/client.mjs';

// Les baixades de prova, mai a la música de debò de qui les passa
process.env.TRACKS_DOWNLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-baixades-'));

const require = createRequire(import.meta.url);
const Tracks = require('../tracks.js');
const LlistaFitxer = require('../llista-fitxer.js');

const CASA = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-fonts-home-'));
process.env.HOME = CASA;
process.on('exit', () => fs.rmSync(CASA, { recursive: true, force: true }));

test('esUrlAudioSegura bloqueja HTTP pla i IPs privades/locals però admet HTTPS públic', () => {
    assert.equal(esUrlAudioSegura('https://archive.org/download/item1/01%20Song.flac'), true);
    assert.equal(esUrlAudioSegura('https://upload.wikimedia.org/wikipedia/commons/a/ab/piece.ogg'), true);
    assert.equal(esUrlAudioSegura('http://archive.org/download/item1/01.mp3'), false);
    assert.equal(esUrlAudioSegura('https://127.0.0.1/secret.mp3'), false);
    assert.equal(esUrlAudioSegura('https://localhost/secret.mp3'), false);
    assert.equal(esUrlAudioSegura('https://192.168.1.25/a.mp3'), false);
    assert.equal(esUrlAudioSegura('https://10.0.0.5/a.mp3'), false);
    assert.equal(esUrlAudioSegura('https://172.20.1.1/a.mp3'), false);
    assert.equal(esUrlAudioSegura('https://169.254.169.254/latest/meta-data'), false);
    assert.equal(esUrlAudioSegura('https://[::1]/a.mp3'), false);
    assert.equal(esUrlAudioSegura('https://user:pass@archive.org/a.mp3'), false);
    assert.equal(esUrlAudioSegura('http://127.0.0.1:9999/test.mp3', { allowLoopback: true }), true);
});

test('cercaFontsObertes consulta Archive.org, HearThis.at i Wikimedia Commons i descarta derivats de baixa qualitat', async () => {
    const fetchMock = async (rawUrl) => {
        const u = String(rawUrl);
        if (u.includes('archive.org/advancedsearch.php')) {
            return {
                ok: true,
                json: async () => ({ response: { docs: [{ identifier: 'banda-blava-live', title: 'Concert al Port', creator: 'Banda Blava' }] } }),
            };
        }
        if (u.includes('archive.org/metadata/banda-blava-live')) {
            return {
                ok: true,
                json: async () => ({
                    metadata: { title: 'Concert al Port', creator: 'Banda Blava' },
                    files: [
                        { name: '01_mar_endins.flac', format: 'Flac', size: '24500000', length: '03:30', title: 'Mar Endins' },
                        { name: '01_mar_endins_vbr.mp3', original: '01_mar_endins.flac', format: 'VBR MP3', size: '6100000', length: '210', title: 'Mar Endins' },
                        { name: '01_mar_endins_64kb.mp3', original: '01_mar_endins.flac', format: '64Kbps MP3', size: '1600000', length: '210' },
                        { name: 'preview.mp3', format: 'Sample', size: '25000', length: '15' },
                    ],
                }),
            };
        }
        if (u.includes('api-v2.hearthis.at/search/')) {
            return {
                ok: true,
                json: async () => ([{
                    title: 'Mar Endins (Club Session)',
                    duration: '245',
                    genre: 'Synthwave',
                    downloadable: '1',
                    download_url: 'https://hearthis.at/bandablava/mar-endins/download.mp3',
                    stream_url: 'https://hearthis.at/bandablava/mar-endins/listen.mp3',
                    user: { username: 'Banda Blava' },
                }]),
            };
        }
        if (u.includes('commons.wikimedia.org/w/api.php')) {
            return {
                ok: true,
                json: async () => ({
                    query: {
                        pages: {
                            101: {
                                title: 'File:Banda Blava - Mar Endins.ogg',
                                imageinfo: [{ url: 'https://upload.wikimedia.org/wikipedia/commons/1/12/Mar_Endins.ogg', size: 4200000 }],
                            },
                        },
                    },
                }),
            };
        }
        return { ok: false, status: 404 };
    };

    const arch = await cercaArchiveOrg('Banda Blava Mar Endins', { fetchImpl: fetchMock });
    assert.equal(arch.length, 1, 'es queda el FLAC i descarta el 64kb i la mostra');
    assert.equal(arch[0].username, '@archive.org');
    assert.equal(arch[0].ext, 'flac');
    assert.equal(arch[0].duration, 210);
    assert.equal(arch[0].url, 'https://archive.org/download/banda-blava-live/01_mar_endins.flac');

    const ht = await cercaHearThis('Banda Blava', { fetchImpl: fetchMock });
    assert.equal(ht.length, 1);
    assert.equal(ht[0].username, '@hearthis.at');

    const wm = await cercaWikimedia('Banda Blava', { fetchImpl: fetchMock });
    assert.equal(wm.length, 1);
    assert.equal(wm[0].username, '@wikimedia.org');

    const totes = await cercaFontsObertes('Banda Blava Mar Endins', { fetchImpl: fetchMock });
    assert.equal(totes.length, 3);
});

test('TracksEngine integra fonts obertes a la cerca i baixa per HTTPS amb fallback P2P -> HTTPS', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trk-open-dl-'));
    const audioBytes = Buffer.alloc(96_000, 0x42);

    const fetchMock = async (rawUrl) => {
        const u = String(rawUrl);
        if (u.includes('archive.org/advancedsearch.php')) {
            return { ok: true, json: async () => ({ response: { docs: [{ identifier: 'synth-1', title: 'Synth', creator: 'Kavinsky' }] } }) };
        }
        if (u.includes('archive.org/metadata/synth-1')) {
            return {
                ok: true,
                json: async () => ({
                    metadata: { title: 'OutRun', creator: 'Kavinsky' },
                    files: [{ name: 'Nightcall.mp3', format: 'VBR MP3', size: String(audioBytes.length), length: '258', title: 'Nightcall' }],
                }),
            };
        }
        if (u.includes('archive.org/download/synth-1/Nightcall.mp3')) {
            const cos = new ReadableStream({
                start(ctrl) {
                    ctrl.enqueue(audioBytes.subarray(0, 20_000));
                    ctrl.enqueue(audioBytes.subarray(20_000));
                    ctrl.close();
                },
            });
            return {
                ok: true,
                status: 200,
                url: 'https://archive.org/download/synth-1/Nightcall.mp3',
                headers: new Map([['content-length', String(audioBytes.length)]]),
                body: cos,
            };
        }
        return { ok: true, json: async () => ([]) };
    };

    const store = new StateStore(tmp);
    const engine = new TracksEngine(store, { openSources: true, fetchImpl: fetchMock });
    try {
        // 1. Cerca en fonts obertes (fins i tot si Soulseek P2P no està connectat)
        const cercaFeta = new Promise(resolve => engine.once('search_results', resolve));
        const { token } = engine.startSearch('Kavinsky Nightcall');
        await cercaFeta;
        const res = engine.getSearchResults(token);
        assert.equal(res.groups.length, 1);
        assert.equal(res.groups[0].best.username, '@archive.org');
        assert.equal(res.groups[0].best.url, 'https://archive.org/download/synth-1/Nightcall.mp3');

        // 2. Fallback automàtic: el peer P2P falla -> salta a @archive.org per HTTPS i desa a la Biblioteca
        const completada = new Promise(resolve => {
            engine.on('download', d => { if (d.state === 'completed') resolve(d); });
        });
        engine.enqueueDownload({
            username: 'peer_caigut',
            filename: 'Music\\OutRun\\Kavinsky - Nightcall.mp3',
            size: audioBytes.length,
            bitrate: 320,
            fallbacks: [res.groups[0].best],
        });
        const final = await completada;
        assert.equal(final.username, '@archive.org');
        assert.equal(final.downloaded, audioBytes.length);
        const lib = store.getLibrary();
        assert.equal(lib.length, 1);
        assert.equal(fs.readFileSync(lib[0].localPath).length, audioBytes.length);
    } finally {
        engine.shutdown();
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('lectors d\'enllaços públics: Spotify initial-state, Bandcamp, MusicBrainz, YouTube, SoundCloud, Deezer i Apple Music', async () => {
    // Spotify initial-state (base64 fallback)
    const initObj = {
        entities: {
            items: {
                'spotify:album:abc': {
                    type: 'album',
                    name: 'alba',
                    coverArt: { sources: [{ url: 'https://i.scdn.co/image/alba.jpg' }] },
                    trackList: [{ title: 'Llum', subtitle: 'Banda Blava', duration: 195000 }],
                },
            },
        },
    };
    const b64 = Buffer.from(JSON.stringify(initObj)).toString('base64');
    const sp = parseSpotifyEmbedHtml(`<html><body><script id="initial-state" type="text/plain">${b64}</script></body></html>`, 'album');
    assert.equal(sp.name, 'alba');
    assert.equal(sp.tracks[0].query, 'Banda Blava Llum');

    // Bandcamp JSON-LD
    assert.equal(parseBandcampUrl('https://bandablava.bandcamp.com/album/mar-endins').type, 'album');
    const bcHtml = `<html><head><script type="application/ld+json">${JSON.stringify({
        '@type': 'MusicAlbum',
        name: 'Mar Endins',
        image: 'https://f4.bcbits.com/img/a123_10.jpg',
        byArtist: { name: 'Banda Blava' },
        track: {
            itemListElement: [
                { position: 1, item: { name: 'Port Vell', duration: 'P00H03M25S' } },
                { position: 2, item: { name: 'Boira', duration: 'PT04M10S', byArtist: { name: 'Banda Blava, Coral' } } },
            ],
        },
    })}</script></head></html>`;
    const bc = parseBandcampHtml(bcHtml);
    assert.equal(bc.source, 'Bandcamp');
    assert.equal(bc.tracks.length, 2);
    assert.deepEqual([bc.tracks[0].title, bc.tracks[0].duration, bc.tracks[0].query], ['Port Vell', 205, 'Banda Blava Port Vell']);
    assert.equal(bc.tracks[1].query, 'Banda Blava Boira');

    // MusicBrainz release
    const mbUrl = 'https://musicbrainz.org/release/123e4567-e89b-12d3-a456-426614174000';
    assert.equal(parseMusicBrainzUrl(mbUrl).kind, 'release');
    const mb = parseMusicBrainzJson({
        title: 'Nits del Nord',
        'artist-credit': [{ name: 'Gel', joinphrase: ' & ' }, { name: 'Vent' }],
        media: [{ tracks: [{ title: ' Tramuntana ', length: 212000 }] }],
    }, 'release', '123e4567-e89b-12d3-a456-426614174000');
    assert.equal(mb.name, 'Nits del Nord');
    assert.equal(mb.tracks[0].duration, 212);
    assert.match(mb.cover, /coverartarchive\.org/);

    // YouTube / VEVO / Topic cleaning
    const ytMeta = cleanVideoTrackMeta('Daft Punk - One More Time (Official Video) [4K Remaster]', 'DaftPunkVEVO');
    assert.equal(ytMeta.query, 'Daft Punk One More Time');
    const topicMeta = cleanVideoTrackMeta('Midnight City (Official Audio)', 'M83 - Topic');
    assert.equal(topicMeta.query, 'M83 Midnight City');
    assert.equal(Tracks.netejaTitolVideo('Kavinsky - Nightcall (Official Music Video) [HD]', 'Kavinsky - Topic'), 'Kavinsky Nightcall');

    const ytLink = await fetchPublicMusicLink('https://youtu.be/FGBhQbmPwH8', {
        fetchImpl: async () => ({
            ok: true,
            json: async () => ({ title: 'One More Time (Official Video)', author_name: 'Daft Punk - Topic', thumbnail_url: 'https://i.ytimg.com/vi/x/hq.jpg' }),
        }),
    });
    assert.equal(ytLink.type, 'track');
    assert.equal(ytLink.name, 'Daft Punk One More Time');

    // Tracks.llegeixEnllac multiplataforma (mantenint compatibilitat exacta amb Spotify)
    assert.deepEqual(Tracks.llegeixEnllac('spotify:album:37i9dQZF1DXcBWIGoYBM5M'), { tipus: 'album', url: 'https://open.spotify.com/album/37i9dQZF1DXcBWIGoYBM5M' });
    assert.equal(Tracks.llegeixEnllac('https://www.deezer.com/es/playlist/908622995').font, 'Deezer');
    assert.equal(Tracks.llegeixEnllac('https://music.apple.com/es/album/discovery/697194953').tipus, 'album');
    assert.deepEqual(
        [Tracks.llegeixEnllac('https://music.apple.com/es/album/discovery/697194953?i=697195787').tipus, Tracks.llegeixEnllac('https://music.apple.com/es/album/discovery/697194953?i=697195787').id],
        ['track', '697195787']
    );
    assert.equal(Tracks.llegeixEnllac('https://bandablava.bandcamp.com/album/sal').font, 'Bandcamp');
    assert.equal(Tracks.llegeixEnllac(mbUrl).font, 'MusicBrainz');
    assert.equal(Tracks.llegeixEnllac('https://music.youtube.com/watch?v=FGBhQbmPwH8&list=RD').font, 'YouTube');
    assert.equal(Tracks.llegeixEnllac('https://soundcloud.com/kavinsky/nightcall').font, 'SoundCloud');
});

test('LlistaFitxer llegeix fitxers PLS, XSPF, JSPF/JSON i enllaços multiplataforma', () => {
    const plsRes = LlistaFitxer.llegeix('[playlist]\nPlaylistName=Ruta Nocturna\nFile1=/music/01.mp3\nTitle1=Kavinsky - Nightcall\nLength1=258\nTitle2=M83 - Midnight City\nLength2=243\nNumberOfEntries=2\n', 'ruta.pls');
    assert.equal(plsRes.name, 'Ruta Nocturna');
    assert.deepEqual(plsRes.tracks.map(t => [t.artist, t.title, t.duration]), [
        ['Kavinsky', 'Nightcall', 258],
        ['M83', 'Midnight City', 243],
    ]);

    const xspfRes = LlistaFitxer.llegeix(
        '<?xml version="1.0" encoding="UTF-8"?><playlist version="1"><title> Tardor &amp; Mar </title><trackList>' +
        '<track><creator>Banda Blava</creator><title>Mar Endins</title><duration>210000</duration></track>' +
        '<track><title><![CDATA[Gel - Boira]]></title><duration>180000</duration></track>' +
        '</trackList></playlist>',
        'llista.xspf'
    );
    assert.equal(xspfRes.name, 'Tardor & Mar');
    assert.deepEqual(xspfRes.tracks.map(t => [t.artist, t.title, t.duration]), [
        ['Banda Blava', 'Mar Endins', 210],
        ['Gel', 'Boira', 180],
    ]);

    const jspfRes = LlistaFitxer.llegeix(JSON.stringify({
        playlist: {
            title: 'Sessió JSPF',
            track: [
                { title: 'One More Time', creator: 'Daft Punk', duration: 320000 },
                { title: 'Veridis Quo', creator: 'Daft Punk', duration: 345 },
            ],
        },
    }), 'sessio.jspf');
    assert.equal(jspfRes.name, 'Sessió JSPF');
    assert.equal(jspfRes.tracks.length, 2);
    assert.equal(jspfRes.tracks[0].duration, 320);

    assert.deepEqual(
        LlistaFitxer.llegeix('https://www.deezer.com/es/playlist/123456\n', 'dz.txt'),
        { enllac: 'https://www.deezer.com/es/playlist/123456' }
    );
    assert.deepEqual(
        LlistaFitxer.llegeix('https://bandablava.bandcamp.com/album/mar-endins\n', 'bc.txt'),
        { enllac: 'https://bandablava.bandcamp.com/album/mar-endins' }
    );
});

test('reputació de peers i exploració de carpeta veïna recuperen pistes d\'àlbum que no surten a la cerca global', async () => {
    // 1. Reputació a pickFreshCandidate
    const g = [{
        best: { username: 'fallador', filename: 'M\\Banda Blava - Mar Endins.flac', slotFree: true, playable: true, score: 90 },
        peers: [
            { username: 'fallador', filename: 'M\\Banda Blava - Mar Endins.flac', slotFree: true, playable: true, score: 90 },
            { username: 'fiable', filename: 'M\\Banda Blava - Mar Endins.mp3', slotFree: true, playable: true, score: 80 },
            { username: 'bloquejat', filename: 'M\\Banda Blava - Mar Endins.flac', slotFree: true, playable: true, score: 99 },
        ],
    }];
    const stats = new Map([
        ['fallador', { ok: 0, fail: 2, blocked: false }],
        ['fiable', { ok: 2, fail: 0, blocked: false }],
        ['bloquejat', { ok: 0, fail: 1, blocked: true }],
    ]);
    const triat = Tracks.pickFreshCandidate(g, new Set(), { title: 'Mar Endins', artist: 'Banda Blava' }, null, stats);
    assert.equal(triat.best.username, 'fiable');
    assert.ok(!triat.peers.some(p => p.username === 'bloquejat'));

    // 2. UI completa: àlbum d'Apple Music + portada fallback d'iTunes + recuperació per browse del peer de la pista 1
    let seq = 0;
    const browseCalls = [];
    const desat = new Map();
    globalThis.localStorage = {
        getItem: k => desat.get(k) ?? null,
        setItem: (k, v) => desat.set(k, String(v)),
        removeItem: k => desat.delete(k),
    };
    globalThis.location = { href: 'https://radio.example/', origin: 'https://radio.example', search: '' };

    const motor = {
        items: [],
        avisa: () => {},
        status: async () => ({ status: 'connected' }),
        config: async () => ({}),
        downloads: async () => ({ downloads: [] }),
        library: async () => ({ items: [...motor.items] }),
        wishlist: async () => ({ wishlist: [] }),
        friends: async () => ({ friends: [] }),
        addListener: (_, fn) => { motor.avisa = (event, data) => fn({ event, data }); },
        search: async ({ query }) => {
            const token = ++seq;
            motor._q = motor._q || new Map();
            motor._q.set(token, query);
            return { token };
        },
        searchResults: async ({ token }) => {
            const q = (motor._q.get(token) || '').toLowerCase();
            // Pista 1 surt a la cerca global; Pista 2 («Boira») NO surt a la cerca global (només és a la carpeta de veina_album!)
            if (!q.includes('mar')) return { groups: [], totalRaw: 0 };
            const peer = {
                username: 'veina_album',
                filename: 'Music\\Banda Blava - Sal (2024)\\01 - Mar Endins.flac',
                title: '01 - Mar Endins',
                size: 18_000_000,
                ext: 'flac',
                lossless: true,
                slotFree: true,
                playable: true,
                score: 95,
            };
            return { groups: [{ key: 'g1', title: '01 - Mar Endins', album: 'Banda Blava - Sal (2024)', peerCount: 1, best: peer, peers: [peer] }], totalRaw: 1 };
        },
        browse: async ({ username }) => {
            browseCalls.push(username);
            return {
                username,
                dirs: [{
                    name: 'Music\\Banda Blava - Sal (2024)',
                    files: [
                        { filename: '01 - Mar Endins.flac', size: 18_000_000, ext: 'flac', duration: 200 },
                        { filename: '02 - Boira.flac', size: 19_000_000, ext: 'flac', duration: 215 },
                    ],
                }],
            };
        },
        enqueueDownload: async body => {
            const id = 'dl-' + (++seq);
            const item = {
                id,
                title: body.filename.split('\\').pop().replace('.flac', ''),
                album: 'Sal',
                username: body.username,
                filename: body.filename,
                size: body.size,
                bitrate: 0,
            };
            setTimeout(() => {
                motor.items.push(item);
                motor.avisa('download', { id, ...body, state: 'completed', downloaded: body.size, progress: 1 });
                motor.avisa('library', [...motor.items]);
            }, 8);
            return { id, ...body, state: 'downloading', downloaded: 0, progress: 0 };
        },
    };

    globalThis.window = { Capacitor: { isNativePlatform: () => true, Plugins: { Tracks: motor } } };

    let botons = new Map();
    const quadre = { value: '' }, formulari = {};
    const p = {
        _html: '',
        classList: { contains: () => false },
        get innerHTML() { return p._html; },
        set innerHTML(v) { p._html = v; botons = new Map(); },
        querySelector: sel => (p._html.includes('id="trk-search-form"') && { '#trk-search-form': formulari, '#trk-q': quadre }[sel]) || null,
        querySelectorAll(sel) {
            const attr = /^\[(data-[a-z-]+)\]$/.exec(sel)?.[1];
            if (!attr) return [];
            const clau = attr.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
            const els = [...p._html.matchAll(new RegExp(` ${attr}="([^"]*)"`, 'g'))]
                .map(m => ({ dataset: { [clau]: m[1] }, style: {}, getAttribute: () => m[1] }));
            botons.set(attr, els);
            return els;
        },
        async escriu(v) { quadre.value = v; quadre.oninput({ target: quadre }); await new Promise(r => setTimeout(r, 15)); },
        async prem(attr, val) {
            const el = (botons.get(attr) || []).find(e => e.dataset[Object.keys(e.dataset)[0]] === val);
            assert.ok(el, `falta botó ${attr}="${val}"`);
            await el.onclick({ stopPropagation() {}, preventDefault() {}, target: null });
            await new Promise(r => setTimeout(r, 15));
        },
    };

    const portades = [];
    const ui = Tracks.createUI({
        onPlayTrack() {},
        onStopTrack() {},
        demanaDeezer: async () => ({ data: [] }), // Deezer buit o bloquejat!
        demanaItunes: async cami => {
            if (cami.startsWith('lookup?id=999111')) {
                return {
                    results: [
                        { wrapperType: 'collection', collectionId: 999111, collectionName: 'Sal', artistName: 'Banda Blava', artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Music/100x100bb.jpg' },
                        { wrapperType: 'track', trackId: 1, trackName: 'Mar Endins', artistName: 'Banda Blava', trackTimeMillis: 200000 },
                        { wrapperType: 'track', trackId: 2, trackName: 'Boira', artistName: 'Banda Blava', trackTimeMillis: 215000 },
                    ],
                };
            }
            if (cami.includes('entity=song')) {
                return {
                    results: [{ trackName: 'Mar Endins', artistName: 'Banda Blava', artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Music/100x100bb.jpg' }],
                };
            }
            return { results: [] };
        },
        onPortada: (id, url) => portades.push([id, url]),
        cercaCadaMs: 5,
        pollCercaMs: 5,
        reintentLlistaMs: 25,
        portadesCadaMs: 5,
        getLang: () => 'ca',
        toast() {},
    });
    ui.mount(p);
    await new Promise(r => setTimeout(r, 25));

    // Enganxem un enllaç d'àlbum d'Apple Music al cercador
    await p.escriu('https://music.apple.com/es/album/sal/999111');
    assert.ok(p._html.includes('Apple Music') && p._html.includes('Mar Endins') && p._html.includes('Boira'));
    await p.prem('data-trk-enllac-afegeix', '1');

    const plId = JSON.parse(desat.get('radioTracksPlaylist'))[0].id;
    await p.prem('data-trk-pl-all', plId);

    for (let i = 0; i < 60 && motor.items.length < 2; i++) {
        await new Promise(r => setTimeout(r, 20));
    }
    assert.equal(motor.items.length, 2, 'descarrega tant la pista de cerca com la descoberta a la carpeta del mateix peer');
    assert.deepEqual(browseCalls, ['veina_album']);
    assert.ok(motor.items.some(x => x.filename.includes('02 - Boira.flac')));
});
