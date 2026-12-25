// Entrar sol a Spoty: amb l'usuari i la contrasenya ja desats no s'ha de tocar res.
import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const Tracks = createRequire(import.meta.url)('../tracks.js');
const t = Tracks.tr('ca');
const DESAT = { username: 'veina', hasPassword: true };
const FORMULARI = 'id="trk-onboard-form"';
const buida = async () => { for (let i = 0; i < 30; i++) await new Promise(r => setImmediate(r)); };
const passen = async s => { mock.timers.tick(s * 1000); await buida(); };

beforeEach(() => {
    mock.timers.enable({ apis: ['setTimeout'] });
    globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    globalThis.location = { href: 'https://radio.example/', origin: 'https://radio.example', search: '' };
});
afterEach(() => { mock.timers.reset(); delete globalThis.document; });

/** `respon(n)`: què passa a l'intent n (1, 2...): 'ok', 'penjat' o el text de l'error. */
async function obre({ config = DESAT, status = 'disconnected', lastError = '', respon = () => 'ok', cancons = [], espatlla = [] } = {}) {
    const escolten = {};
    globalThis.document = { visibilityState: 'visible', addEventListener: (n, f) => { escolten[n] = f; } };
    const m = {
        st: { status, lastError }, intents: 0, avisa() {}, escolten,
        posa(st, err = '') { m.st = { status: st, lastError: err }; m.avisa('status', { ...m.st }); },
        status: async () => ({ ...m.st }), config: async () => ({ ...config }),
        connect: async () => {
            const r = respon(++m.intents);
            m.posa('disconnected'); m.posa('connecting');
            if (r === 'penjat') return new Promise(() => {});
            if (r === 'ok') { m.posa('connected'); return { ...m.st }; }
            m.posa('error', r);
            throw new Error(r);
        },
        disconnect: async () => { m.posa('disconnected'); return { ...m.st }; },
        downloads: async () => ({ downloads: [] }), library: async () => ({ items: cancons.map(x => ({ ...x })) }),
        wishlist: async () => ({ wishlist: [] }), friends: async () => ({ friends: [] }),
        addListener: (_, f) => { m.avisa = (event, data) => f({ event, data }); },
    };
    for (const k of espatlla) m[k] = async () => { throw new Error('espatllat'); };
    globalThis.window = { addEventListener() {}, Capacitor: { isNativePlatform: () => true, Plugins: { Tracks: m } } };
    const camps = { '#trk-btn-connect': {} };
    m.html = '';
    const p = {
        classList: { contains: () => false }, get innerHTML() { return m.html; }, set innerHTML(v) { m.html = v; },
        querySelector: s => (m.html.includes(`id="${s.slice(1)}"`) && camps[s]) || null,
        querySelectorAll: s => {
            const a = /^\[(data-[a-z-]+)\]$/.exec(s)?.[1];
            if (a !== 'data-trk-tab') return [];
            return m.tabs = [...m.html.matchAll(/ data-trk-tab="([^"]*)"/g)].map(x => ({ dataset: { trkTab: x[1] }, style: {}, getAttribute: () => x[1] }));
        },
    };
    m.camps = camps;
    m.ui = Tracks.createUI({ onPlayTrack() {}, onStopTrack() {}, onResumeTrack() {}, getLang: () => 'ca', toast() {} });
    m.ui.mount(p);
    await buida();
    return m;
}

test('amb les dades desades entra sol, sense ensenyar el formulari', async () => {
    const m = await obre();
    assert.equal(m.intents, 1);
    assert.ok(!m.html.includes(FORMULARI));
    assert.ok(m.html.includes('id="trk-search-form"'));
});

test('mentre l\'app ja s\'està connectant ho diu, no demana les dades ni hi torna a trucar', async () => {
    const m = await obre({ status: 'connecting' });
    assert.equal(m.intents, 0);
    assert.ok(!m.html.includes(FORMULARI));
    assert.ok(m.html.includes(t.connecting) && m.html.includes('veina'));
    m.posa('connected');
    assert.ok(m.html.includes('id="trk-search-form"'));
});

test('si el primer intent ja havia fallat en arrencar, ho torna a provar fins que entra', async () => {
    const m = await obre({ status: 'error', lastError: 'Network is unreachable', respon: n => (n < 3 ? 'timeout' : 'ok') });
    assert.equal(m.intents, 1);
    assert.ok(!m.html.includes(FORMULARI));
    await passen(6); await passen(12);
    assert.equal(m.intents, 3);
    assert.equal(m.st.status, 'connected');
    await passen(300);
    assert.equal(m.intents, 3, 'un cop a dins, para');
});

test('si es talla, hi torna sol; i en tornar a l\'app, a l\'instant', async () => {
    const m = await obre();
    m.posa('error', 'Software caused connection abort');
    await passen(6);
    assert.equal(m.intents, 2);
    m.posa('error', 'Software caused connection abort');
    m.escolten.visibilitychange();
    await buida();
    assert.equal(m.intents, 3);
});

test('una connexió que es queda penjada no s\'espera per sempre', async () => {
    const m = await obre({ respon: n => (n === 1 ? 'penjat' : 'ok') });
    assert.equal(m.intents, 1);
    await passen(60);
    assert.equal(m.intents, 2);
    assert.equal(m.st.status, 'connected');
});

test('contrasenya dolenta: ensenya el formulari amb el motiu i no insisteix', async () => {
    const m = await obre({ respon: () => 'INVALIDPASS' });
    assert.ok(m.html.includes(FORMULARI));
    assert.ok(m.html.includes(t.errBadPass));
    await passen(300);
    m.escolten.visibilitychange();
    await buida();
    assert.equal(m.intents, 1);
});

test('sense dades desades, el formulari de sempre i cap intent', async () => {
    const m = await obre({ config: { username: '', hasPassword: false } });
    await passen(300);
    assert.equal(m.intents, 0);
    assert.ok(m.html.includes(FORMULARI));
});

test('si es desconnecta a mà, no hi torna sol', async () => {
    const m = await obre();
    m.tabs.find(b => b.dataset.trkTab === 'settings').onclick();
    await m.camps['#trk-btn-connect'].onclick();
    await buida();
    await passen(300);
    m.escolten.visibilitychange();
    await buida();
    assert.equal(m.intents, 1);
});

test('si s\'hi entra des d\'un altre aparell, no s\'hi baralla; en tornar a l\'app, sí que hi entra', async () => {
    const m = await obre();
    m.posa('error', 'RELOGGED');
    await passen(300);
    assert.equal(m.intents, 1);
    m.escolten.visibilitychange();
    await buida();
    assert.equal(m.intents, 2);
});

// ---------- Sense cobertura o sense compte: la música desada, sempre a mà ----------
const CANCO = { id: 'a', title: 'Banda Blava - Mar Endins', filename: 'a.mp3', size: 8e6, bitrate: 320, username: 'veina' };
const senseXarxa = t => { const abans = Object.getOwnPropertyDescriptor(globalThis, 'navigator'); Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true }); t.after(() => Object.defineProperty(globalThis, 'navigator', abans)); };

test('sense cobertura s\'obre directament a la Biblioteca, amb les cançons', async t => {
    senseXarxa(t);
    const m = await obre({ cancons: [CANCO], respon: () => 'No route to host' });
    assert.ok(m.html.includes('Mar Endins'));
    assert.ok(!m.html.includes(FORMULARI));
});

test('sense compte també s\'obre a la Biblioteca si hi ha cançons; si no n\'hi ha, a entrar-hi', async () => {
    const amb = await obre({ config: { username: '', hasPassword: false }, cancons: [CANCO] });
    assert.ok(amb.html.includes('Mar Endins'));
    const sense = await obre({ config: { username: '', hasPassword: false } });
    assert.ok(sense.html.includes(FORMULARI));
});

test('amb cobertura dolenta, si no aconsegueix entrar porta a la Biblioteca; si ha triat pestanya, no el mou', async () => {
    const m = await obre({ cancons: [CANCO], respon: () => 'timeout' });
    await passen(2); await passen(5);
    assert.ok(m.html.includes('Mar Endins'));
    const n = await obre({ cancons: [CANCO], respon: () => 'timeout' });
    n.tabs.find(x => x.dataset.trkTab === 'search').onclick();
    await passen(2); await passen(5);
    assert.ok(!n.html.includes('Mar Endins'));
});

test('amb connexió i compte s\'obre a la lupa, com sempre', async () => {
    const m = await obre({ cancons: [CANCO] });
    assert.ok(m.html.includes('id="trk-search-form"'));
});

test('si falla qualsevol altra dada, les cançons desades hi són igualment', async () => {
    const m = await obre({ cancons: [CANCO], espatlla: ['friends', 'wishlist'] });
    m.tabs.find(x => x.dataset.trkTab === 'library').onclick();
    assert.ok(m.html.includes('Mar Endins'));
    assert.equal(await m.ui.hiHaDesades(), true);
});
