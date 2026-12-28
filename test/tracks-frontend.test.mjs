import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Tracks = require('../tracks.js');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

test('tracks.js escaping neutralizes XSS vectors', () => {
    assert.equal(
        Tracks.esc('<img src=x onerror="alert(1)">\''),
        '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&#39;'
    );
});

test('tracks.js URL helpers sanitize schemes and append token', () => {
    assert.equal(Tracks.normalizeBaseUrl('javascript:alert(1)'), '');
    assert.equal(Tracks.normalizeBaseUrl('http://127.0.0.1:8765///'), 'http://127.0.0.1:8765');
    assert.equal(
        Tracks.streamUrlWithToken('http://127.0.0.1:8765', '/api/stream/abc', 'tok123'),
        'http://127.0.0.1:8765/api/stream/abc?token=tok123'
    );
    assert.equal(
        Tracks.wsUrlFromBase('https://my-host.example/engine', 'xyz'),
        'wss://my-host.example/engine/ws?token=xyz'
    );
    assert.deepEqual(
        Tracks.extractPairingParams('?tracksUrl=http%3A%2F%2F192.168.1.5%3A8765&tracksToken=abc'),
        { url: 'http://192.168.1.5:8765', token: 'abc' }
    );
    assert.deepEqual(
        Tracks.extractPairingParams('?tracksUrl=javascript%3Aalert(1)&tracksToken=abc'),
        { url: '', token: 'abc' }
    );
    assert.equal(Tracks.extractPairingParams(''), null);
});

test('tracks.js formatting helpers and i18n work cleanly', () => {
    assert.equal(Tracks.fmtSize(0), '0 B');
    assert.equal(Tracks.fmtSize(5240000), '5.2 MB');
    assert.equal(Tracks.fmtSpeed(2048000), '2.0 MB/s');
    assert.equal(Tracks.fmtDur(205), '3:25');
    assert.equal(Tracks.formatBadge({ ext: 'flac', lossless: true }), 'FLAC');
    assert.equal(Tracks.formatBadge({ ext: 'mp3', bitrate: 320 }), '320k');
    assert.equal(Tracks.tr('es').subSearch, 'Buscar');
    assert.equal(Tracks.tr('ca').subSearch, 'Cerca');
    assert.equal(Tracks.tr('ca').tab, 'Spotyseek');
    assert.equal(Tracks.tr('xx').subSearch, 'Search');
});

test('tracks.js validates login and create-account forms (password x2)', () => {
    const t = Tracks.tr('es');
    assert.equal(Tracks.validateAuthForm({ username: '', password: 'abc', isSignup: true }), 'MISSING_USER');
    assert.equal(Tracks.validateAuthForm({ username: 'u', password: 'abc', confirmPassword: 'xyz', isSignup: true }), 'PASS_MISMATCH');
    assert.equal(Tracks.validateAuthForm({ username: 'u', password: 'abc', confirmPassword: 'abc', isSignup: true }), null);
    assert.equal(Tracks.validateAuthForm({ username: 'u', password: '', hasSavedPassword: true, isSignup: false }), null);
    assert.equal(Tracks.validateAuthForm({ username: 'u', password: '', hasSavedPassword: false, isSignup: false }), 'MISSING_PASS');
    assert.equal(Tracks.friendlyAuthError('INVALIDPASS', true, t), t.errUserTaken);
    assert.equal(Tracks.friendlyAuthError('INVALIDPASS', false, t), t.errBadPass);
    // El motor hi és i contesta: qui no deixa passar és la xarxa, i no se n'ha de donar la culpa al navegador
    for (const l of ['ca', 'es', 'en']) for (const e of ['connect ECONNREFUSED 208.76.170.59:2242', 'getaddrinfo ENOTFOUND server.slsknet.org', 'connect ETIMEDOUT', 'Connection timeout', 'failed to connect to server.slsknet.org/208.76.170.59 (port 2242): connect failed: EHOSTUNREACH'])
        assert.equal(Tracks.friendlyAuthError(e, false, Tracks.tr(l)), Tracks.tr(l).errXarxa, l + ': ' + e);
    assert.match(Tracks.tr('es').errXarxa, /Soulseek.*Biblioteca/s);
    for (const e of ['Load failed', 'Failed to fetch']) assert.equal(Tracks.friendlyAuthError(e, false, t), t.errEngineOffline, e);
    const sug = Tracks.suggestUsername(() => 0.42);
    assert.match(sug, /^donut_[a-z]+\d{3,4}$/);
});

test('Tracks tab is wired into index.html and sw.js', () => {
    assert.ok(html.includes('<script src="tracks.js"></script>'));
    assert.ok(html.includes('id="mode-tracks"'));
    assert.ok(html.includes('id="tracks-panel"'));
    assert.ok(!html.includes('btn-q-'), 'a la barra, només play i cor');
    assert.ok(sw.includes("'./tracks.js'"));
});

test('streamStartThreshold and findLibraryMatchForFile handle formats and library reuse', () => {
    assert.equal(Tracks.streamStartThreshold({ ext: 'mp3' }), 131072);
    assert.equal(Tracks.streamStartThreshold({ filename: 'a\\b\\track.flac' }), 262144);
    assert.equal(Tracks.streamStartThreshold({ ext: 'm4a' }), 262144);

    const lib = [
        { id: '1', username: 'alice', filename: 'Music\\Daft Punk\\01 - One More Time.flac', title: '01 - One More Time' },
        { id: '2', username: 'bob', filename: 'Shared\\Nightcall.mp3', title: 'Nightcall' },
    ];
    assert.equal(Tracks.findLibraryMatchForFile(lib, { username: 'alice', filename: 'Music\\Daft Punk\\01 - One More Time.flac' }).id, '1');
    assert.equal(Tracks.findLibraryMatchForFile(lib, { username: 'carol', filename: 'Other\\Folder\\Nightcall.mp3' }).id, '2');
    assert.equal(Tracks.findLibraryMatchForFile(lib, { username: 'carol', filename: 'Other\\Unknown.mp3' }), null);
});
