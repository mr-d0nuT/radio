// El DJ per AirPlay: surt com una emissora de dins del Mac (antena.js i tracks-engine/emissora.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { createTracksServer } from '../tracks-engine/server.mjs';

const Antena = createRequire(import.meta.url)('../antena.js');
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const cos = nom => { const i = html.search(new RegExp(`(async )?function ${nom}\\(`)); assert.ok(i > 0, 'falta ' + nom); return html.slice(i, html.indexOf('\n        }\n', i) + 10); };
const dorm = ms => new Promise(r => setTimeout(r, ms));

test('la capçalera de cada tros diu la mida, la freqüència i els canals', () => {
    const c = Antena.capAdts(300, 44100, 2);
    assert.deepEqual([c.length, c[0], c[1]], [7, 0xFF, 0xF1]);
    assert.equal(((c[3] & 3) << 11) | (c[4] << 3) | (c[5] >> 5), 307, 'la mida inclou la capçalera');
    assert.equal((c[2] >> 2) & 15, 4);
    assert.equal((Antena.capAdts(300, 48000, 2)[2] >> 2) & 15, 3);
    assert.equal(((c[2] & 1) << 2) | (c[3] >> 6), 2);
    assert.equal(Antena.capAdts(300, 12345, 2), null);
});

/** Un codificador de mentida: cada bloc en fa un tros de deu bytes. */
function fals() {
    const temps = [];
    return { temps, AudioData: class { constructor(o) { Object.assign(this, o); } close() {} }, AudioEncoder: class {
        constructor({ output }) { this.o = output; this.state = 'configured'; }
        configure() {} close() { this.state = 'closed'; }
        encode(d) { temps.push(d.timestamp); this.o({ byteLength: 10, copyTo: x => x.fill(7) }); }
    } };
}

test('els trossos arriben sencers, en ordre i d\'un en un, encara que la xarxa sigui lenta', async () => {
    const f = fals(), rebut = [];
    let alhora = 0, max = 0;
    const a = Antena.creaAntena({ ...f, hz: 44100, envia: async b => { max = Math.max(max, ++alhora); await dorm(5); rebut.push(b.length); alhora--; } });
    for (let i = 0; i < 6; i++) a.rep(new Float32Array(2048));
    for (let i = 0; i < 200 && rebut.length < 6; i++) await dorm(10);     // amb el Mac carregat triga més
    assert.equal(max, 1);
    assert.equal(rebut.reduce((x, y) => x + y, 0), 6 * 17);
    assert.ok(f.temps.every((t, i) => Math.abs(t - i * 1024 / 44100 * 1e6) <= 1));
    a.tanca(); a.rep(new Float32Array(2048));
    assert.equal(f.temps.length, 6);
});

test('si el motor no contesta, avisa un sol cop i no s\'acumula', async () => {
    const f = fals(); let fallades = 0;
    const a = Antena.creaAntena({ ...f, hz: 44100, envia: async () => { throw new Error('no'); }, onFalla: () => fallades++ });
    for (let i = 0; i < 5; i++) { a.rep(new Float32Array(2048)); await dorm(2); }
    assert.equal(fallades, 1);
});

const ambMotor = async fes => {
    const { server, close } = createTracksServer({ engine: { on() {}, status: 'offline' }, store: { dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'antena-')), data: { apiToken: 'prova' }, getLibrary: () => [] } });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    try { await fes(`http://127.0.0.1:${server.address().port}`); } finally { server.closeAllConnections(); if (close) await close(); else server.close(); }
};

test('el motor reparteix el que rep, amb una mica del que ja ha passat, i només amb la clau', () => ambMotor(async base => {
    const u = base + '/api/emissora?token=prova', posa = t => fetch(u, { method: 'POST', body: t });
    assert.equal((await (await fetch(base + '/health')).json()).emissora, true);
    assert.equal((await fetch(base + '/api/emissora')).status, 401);
    assert.equal((await fetch(base + '/api/emissora', { method: 'POST', body: 'x' })).status, 401);
    assert.equal((await posa('abans-')).status, 204);
    const talla = new AbortController(), r = await fetch(u, { signal: talla.signal, headers: { Range: 'bytes=0-1' } });
    assert.deepEqual([r.status, r.headers.get('content-type')], [200, 'audio/aac'], 'com una emissora: sense trossos ni final');
    const l = r.body.getReader(); let text = '';
    await posa('ara');
    while (!text.includes('ara')) { const { value, done } = await l.read(); assert.ok(!done); text += Buffer.from(value).toString(); }
    assert.equal(text, 'abans-ara');
    talla.abort();
}));

// ---------- A la pàgina ----------

test('la pàgina i la memòria fora de línia porten antena.js', () => {
    assert.match(html, /<script src="antena\.js"><\/script>/);
    assert.match(fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), /'\.\/antena\.js'/);
});

/** Un <audio> de mentida: `llest` diu si ja té metadades. */
const element = llest => ({ obert: 0, oients: {}, readyState: llest ? 1 : 0, paused: false, currentTime: 0, src: 'x',
    addEventListener(k, f) { (this.oients[k] = this.oients[k] || []).push(f); }, webkitShowPlaybackTargetPicker() { if (this.readyState < 1) return; this.obert++; } });

function obre({ audio, nou = null, mode = 'tracks', sona = false, ...mes }) {
    const c = { audio, mode, djUI: { sona: () => sona }, dj: 0, saltPendent: null, blobCanco: '', candidates: ['x'], preferNatiu: false, candMode: 0, candAutoplay: true, audioCors: Boolean(nou), currentStation: { episodi: true, url_resolved: 'http://127.0.0.1:8765/api/stream/1' }, ...mes };
    c.djPerAirPlay = () => { c.dj++; }; c.loadCandidate = () => { c.audio = nou; };
    vm.createContext(c); vm.runInContext(cos('obreSelectorDe') + cos('mostraAirPlay') + 'mostraAirPlay();', c);
    return c;
}

test('una cançó preparada per saltar-hi (salt.js) torna a la seva adreça: l\'altaveu no llegeix la memòria de la pàgina', () => {
    const c = obre({ audio: element(true), nou: element(true), blobCanco: 'blob:nou', candidates: ['blob:nou'] });
    assert.deepEqual([...c.candidates], ['http://127.0.0.1:8765/api/stream/1']);
});

test('el primer toc ja obre el selector: espera que el reproductor nou estigui a punt', () => {
    const nou = element(false), vell = element(true); vell.currentTime = 83;
    const c = obre({ audio: vell, nou });
    assert.equal(nou.obert, 0);
    nou.readyState = 1; nou.oients.loadedmetadata.forEach(f => f());
    assert.equal(nou.obert, 1);
    assert.equal(c.saltPendent.on, 83, 'i la cançó continua on era');
    const llest = element(true); obre({ audio: llest });
    assert.equal(llest.obert, 1);
});

test('amb el DJ a la vista o sonant, el que va a l\'altaveu és el DJ', () => {
    for (const x of [{ mode: 'dj' }, { sona: true }]) { const a = element(true), c = obre({ audio: a, ...x }); assert.deepEqual([c.dj, a.obert], [1, 0]); }
});

test('si torna a sonar la ràdio, l\'antena del DJ es tanca', () => assert.match(cos('attachAudioListeners'), /djUI\.calla\(\); apagaAntenaDJ\(\)/));
