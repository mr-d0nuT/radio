// Biblioteca: les cançons baixades, agrupades per llista, i com s'esborren.
// S'hi premen els botons de debò, contra un motor de mentida i sense xarxa.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Tracks = require('../tracks.js');
const t = Tracks.tr('ca');
const espera = () => new Promise(r => setTimeout(r, 15));

const can = (id, title, extra = {}) => ({
    id, title, album: '', username: 'veina', filename: `Musica\\${title}.mp3`, size: 4_000_000, bitrate: 320, ...extra,
});
const llista = (id, name, tracks) => ({ id, name, cover: `https://portades.example/${id}.jpg`, type: 'playlist', tracks });

/** Prou DOM per pintar, trobar els data-* i prémer-los. */
function pantalla() {
    let botons = new Map();
    const cercador = { focus() {}, setSelectionRange() {} };
    const quadre = { value: '' }, formulari = {};
    const p = {
        /** Escriu (o enganxa) al quadre únic de Spoty. */
        async escriu(value) { quadre.value = value; quadre.oninput({ target: quadre }); await espera(); },
        async retorn() { await formulari.onsubmit({ preventDefault() {} }); await espera(); },
        async importa(url) {
            await p.escriu(url);
            if (p._html.includes('data-trk-enllac-afegeix')) await p.prem('data-trk-enllac-afegeix', '1');
        },
        cerca: value => cercador.oninput({ target: { value, selectionStart: value.length } }),
        _html: '',
        classList: { contains: () => false },
        get innerHTML() { return p._html; },
        set innerHTML(v) { p._html = v; botons = new Map(); },
        // Només el cercador de la Biblioteca: la resta de camps no fan falta aquí
        querySelector: sel => (p._html.includes('id="trk-search-form"') && { '#trk-search-form': formulari, '#trk-q': quadre }[sel]) || (sel === '#trk-lib-filter' && p._html.includes('id="trk-lib-filter"') ? cercador : null),
        querySelectorAll(sel) {
            const attr = /^\[(data-[a-z-]+)\]$/.exec(sel)?.[1];
            if (!attr) return [];
            if (botons.has(attr)) return botons.get(attr);
            const clau = attr.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
            const els = [...p._html.matchAll(new RegExp(` ${attr}="([^"]*)"`, 'g'))]
                .map(m => ({ dataset: { [clau]: m[1] }, style: {}, getBoundingClientRect: () => ({ top: 0, bottom: 30, height: 30 }),
                    getAttribute: a => (a === 'aria-expanded' ? (/aria-expanded="(\w+)"/.exec(p._html.slice(m.index, p._html.indexOf('>', m.index))) || [])[1] : m[1]) }));
            botons.set(attr, els);
            return els;
        },
        async prem(attr, valor) {
            const el = (botons.get(attr) || []).find(e => e.dataset[Object.keys(e.dataset)[0]] === valor);
            assert.ok(el, `hi ha d'haver un botó ${attr}="${valor}"`);
            await el.onclick({ stopPropagation() {}, preventDefault() {}, target: null });
            await espera();
        },
        /** La fila d'una cançó, que duu el seu menú. */
        fila: id => p.clauFila(id) !== '',
        clauFila: id => ([...p._html.matchAll(/ data-trk-menu="((?:canco\|[^"|]*|dirc)\|([^"]*))"/g)].find(m => m[2] === id) || ['', ''])[1],
        /** Obre el menú on hi ha aquell botó, si no ho és. */
        async obreMenu(attr, valor) {
            if (!p.te(attr, valor)) await p.prem('data-trk-menu', /-soltes$/.test(attr) ? 'soltes' : /-list$/.test(attr) ? 'llista|' + valor : /-dir-(del|treu)$/.test(attr) ? 'dir|' + valor : p.clauFila(valor));
        },
        /** Esborrar: s'obre el menú, el primer toc arma el botó i el segon confirma. */
        async esborra(attr, valor) {
            await p.obreMenu(attr, valor);
            await p.prem(attr, valor);
            rellotge += 1000;
            await p.prem(attr, valor);
        },
        te: (attr, valor) => p._html.includes(` ${attr}="${valor}"`),
    };
    return p;
}

let desat, tretes, esborrades, aturades, represes, engegades, rellotge = 1e6;
Date.now = () => rellotge;
beforeEach(() => {
    deezer = async () => ({ data: [] });
    arribades = [];
    logos = [];
    represes = [];
    engegades = [];
    desat = new Map();
    esborrades = [];
    tretes = [];
    aturades = 0;
    globalThis.localStorage = {
        getItem: k => desat.get(k) ?? null, setItem: (k, v) => desat.set(k, String(v)), removeItem: k => desat.delete(k),
    };
    globalThis.location = { href: 'https://radio.example/', origin: 'https://radio.example', search: '' };
});

let deezer = async () => ({ data: [] }), arribades = [], logos = [];
async function obre({ cancons, llistes, baixades = [], falla = new Set(), ...mes }) {
    const motor = {
        items: [...cancons],
        avisa: () => {},
        status: async () => ({ status: 'connected' }),
        config: async () => ({}),
        downloads: async () => ({ downloads: [...baixades] }),
        library: async () => ({ items: [...motor.items] }),
        wishlist: async () => ({ wishlist: [] }),
        friends: async () => ({ friends: [] }),
        addListener: (_, fn) => { motor.avisa = (event, data) => fn({ event, data }); },
        cancelDownload: async ({ id }) => {
            if (falla.has(id)) throw new Error('no es pot');
            tretes.push(id);
        },
        deleteLibrary: async ({ id }) => {
            if (falla.has(id)) throw new Error('no es pot');
            esborrades.push(id);
            motor.items = motor.items.filter(x => x.id !== id);
        },
    };
    globalThis.window = { Capacitor: { isNativePlatform: () => true, Plugins: { Tracks: motor } } };
    if (llistes) desat.set('radioTracksPlaylist', JSON.stringify(llistes));
    const p = pantalla();
    const ui = Tracks.createUI({ onPlayTrack(x) { engegades.push(x.stationuuid); logos.push(x.favicon); }, onStopTrack() { aturades++; },
        demanaDeezer: cami => deezer(cami), tornaEnMs: 300, portadesCadaMs: 5, onPortada: (id, url) => arribades.push([id, url]),
        onResumeTrack(id) { represes.push(id); return true; }, getLang: () => 'ca', toast() {}, ...mes });
    ui.mount(p);
    await espera();
    await p.prem('data-trk-tab', 'library');
    return { p, ui, motor };
}

const CANCONS = [can('a', 'Banda Blava - Mar Endins'), can('b', 'Banda Blava - Nit Clara'), can('c', 'Cor del Poble - Himne')];
const LLISTES = [llista('pl1', 'Estiu al Port', [
    { title: 'Mar Endins', artist: 'Banda Blava' },
    { title: 'Nit Clara', artist: 'Banda Blava' },
    { title: 'Sense Baixar', artist: 'Banda Blava' },
])];

test('una cançó només és d\'una llista si el títol hi surt sencer, no com a tros d\'una altra paraula', () => {
    const lib = [can('x', 'Coral Nova - Everyone Sings'), can('y', 'U2 - One')];
    assert.equal(Tracks.findLibraryMatch(lib, { title: 'One', artist: 'U2' }).id, 'y');
    assert.equal(Tracks.findLibraryMatch(lib.slice(0, 1), { title: 'One', artist: 'U2' }), null);
    assert.equal(Tracks.findLibraryMatch([can('z', 'Beyonce - Deja Vu')], { title: 'Déjà Vu', artist: 'Beyoncé' }).id, 'z');
});

test('groupLibrary: cada llista amb les seves, en ordre i sense repetir, i la resta soltes', () => {
    const pls = [
        { id: '1', name: 'U', tracks: [{ dlId: 'b' }, { dlId: 'a' }, { dlId: 'b' }, { dlId: null }, { dlId: 'ja-no-hi-es' }] },
        { id: '2', name: 'Buida', tracks: [{ dlId: null }] },
    ];
    const { groups, loose } = Tracks.groupLibrary(CANCONS, pls);
    assert.deepEqual(groups.map(g => [g.playlist.id, g.items.map(x => x.id)]), [['1', ['b', 'a']]]);
    assert.deepEqual(loose.map(x => x.id), ['c']);
});

test('groupLibrary: la fitxa vella d\'un arxiu que s\'ha tornat a baixar no surt com a solta', () => {
    // Esborrada al Finder i baixada un altre cop: dues fitxes, un sol arxiu (al Mac, el nom pot venir amb els accents separats)
    const nova = { id: 'n', localPath: '/m/Cançó.mp3' }, vella = { id: 'v', localPath: '/m/Cançó.mp3'.normalize('NFD') };
    const s = { id: 's', localPath: '/m/S.mp3' }, s2 = { id: 's2', localPath: '/m/S.mp3' }, mobil = [{ id: 'x' }, { id: 'y' }];
    const { groups, loose } = Tracks.groupLibrary([nova, s, vella, s2, ...mobil], [{ id: '1', tracks: [{ dlId: 'n' }] }]);
    assert.deepEqual(groups[0].items.map(x => x.id), ['n']);
    assert.deepEqual(loose.map(x => x.id), ['s', 'x', 'y'], 'i dues de soltes, un sol cop; sense camí, com sempre');
});

test('la llista hi surt amb títol i logo, plegada, i es desplega amb les seves cançons', async () => {
    const { p } = await obre({ cancons: CANCONS, llistes: LLISTES });
    assert.ok(p.innerHTML.includes('Estiu al Port'));
    assert.ok(p.innerHTML.includes('src="https://portades.example/pl1.jpg"'));
    assert.ok(!p.fila('a'), 'plegada no ensenya les cançons');
    assert.ok(p.fila('c'), 'les soltes es veuen sempre');
    await p.prem('data-trk-lib-toggle', 'pl1');
    assert.ok(p.fila('a') && p.fila('b'));
    await p.prem('data-trk-lib-toggle', 'pl1');
    assert.ok(!p.fila('a'));
});

test('sense cap llista, la Biblioteca queda com sempre', async () => {
    const { p } = await obre({ cancons: CANCONS });
    for (const x of ['a', 'b', 'c']) assert.ok(p.fila(x));
    assert.ok(!p.innerHTML.includes(t.libLoose));
});

test('en buscar una cançó, la seva llista s\'obre sola; en buscar la llista, no', async () => {
    const farcit = ['d', 'e', 'f'].map(x => can(x, 'Altra ' + x));
    const una = llista('pl9', 'Una de Sola', [{ title: 'Himne', artist: 'Cor del Poble' }]);
    const { p } = await obre({ cancons: [...CANCONS, ...farcit], llistes: [...LLISTES, una] });
    p.cerca('himne');
    assert.ok(p.fila('c'));
    assert.ok(!p.innerHTML.includes('Estiu al Port') && !p.fila('d'));
    p.cerca('estiu');
    assert.ok(p.te('data-trk-lib-toggle', 'pl1') && !p.fila('a'));
});

test('esborrar una cançó només treu aquella', async () => {
    const { p } = await obre({ cancons: CANCONS, llistes: LLISTES });
    await p.prem('data-trk-lib-toggle', 'pl1');
    await p.obreMenu('data-trk-lib-del', 'a');
    assert.ok(!p._html.includes(Tracks.esc(t.esbAvis1)));
    await p.prem('data-trk-lib-del', 'a');
    assert.deepEqual(esborrades, [], 'el primer toc no esborra');
    assert.ok(p._html.includes(Tracks.esc(t.esbAvis1)), 'i diu què passarà');
    rellotge += 1000;
    await p.prem('data-trk-lib-del', 'a');
    assert.deepEqual(esborrades, ['a']);
    assert.ok(!p.fila('a') && p.fila('b'));
});

test('esborrar la llista ho pregunta abans, i deixa en pau les altres cançons', async () => {
    const { p } = await obre({ cancons: CANCONS, llistes: LLISTES });
    await p.obreMenu('data-trk-lib-del-list', 'pl1');
    await p.prem('data-trk-lib-del-list', 'pl1');
    assert.deepEqual(esborrades, [], 'el primer toc només pregunta');
    assert.ok(p.innerHTML.includes(Tracks.esc(t.esbAvis.replace('{n}', 2))), 'i diu quantes n\'hi ha');
    rellotge += 1000;
    await p.prem('data-trk-lib-del-list', 'pl1');
    assert.deepEqual(esborrades, ['a', 'b']);
    assert.ok(!p.innerHTML.includes('Estiu al Port'), 'ja no hi és a la Biblioteca');
    assert.ok(p.fila('c'));
    await p.prem('data-trk-tab', 'transfers');
    assert.ok(!p.innerHTML.includes('Estiu al Port'), 'ni a Descàrregues: la llista també s\'ha esborrat');
});

test('en esborrar una llista amb els fitxers, el que també és en una altra es queda al disc i a l\'altra', async () => {
    const altra = llista('pl2', 'Compartida', [{ title: 'Nit Clara', artist: 'Banda Blava' }]);
    const { p } = await obre({ cancons: CANCONS, llistes: [...LLISTES, altra] });
    await p.obreMenu('data-trk-lib-del-list', 'pl1');
    assert.ok(p.innerHTML.includes(Tracks.esc(t.esbLlista1)), 'el botó només compta el que s\'esborrarà');
    await p.prem('data-trk-lib-del-list', 'pl1');
    assert.ok(p.innerHTML.includes(Tracks.esc(t.esbAvis1)) && p.innerHTML.includes(Tracks.esc(t.libQueda1)), 'i diu què es queda');
    rellotge += 1000;
    await p.prem('data-trk-lib-del-list', 'pl1');
    assert.equal(esborrades.length, 1); assert.ok(!p.innerHTML.includes('Estiu al Port'), 'la llista se\'n va');
    const queda = ['a', 'b'].find(id => !esborrades.includes(id));
    await p.prem('data-trk-lib-toggle', 'pl2'); assert.ok(p.fila(queda), 'i l\'altra llista la segueix tenint');
});

test('si totes són també en una altra llista, no hi ha cap fitxer per esborrar: es treu i prou', async () => {
    const altra = llista('pl2', 'Compartida', [{ title: 'Nit Clara', artist: 'Banda Blava' }, { title: 'Mar Endins', artist: 'Banda Blava' }]);
    const { p } = await obre({ cancons: CANCONS, llistes: [...LLISTES, altra] });
    await p.obreMenu('data-trk-lib-treu-list', 'pl1');
    assert.ok(!p.te('data-trk-lib-del-list', 'pl1')); assert.ok(p.innerHTML.includes(Tracks.esc(t.libQueda.replace('{n}', 2))));
});

test('si una no es pot esborrar, es queda a la llista i les altres se\'n van', async () => {
    const { p } = await obre({ cancons: CANCONS, llistes: LLISTES, falla: new Set(['a']) });
    await p.prem('data-trk-lib-toggle', 'pl1');
    await p.esborra('data-trk-lib-del-list', 'pl1');
    assert.ok(p.fila('a') && !p.fila('b'));
});

test('esborrar la cançó que sona l\'atura', async () => {
    const { p } = await obre({ cancons: CANCONS });
    await p.prem('data-trk-lib-play', 'c');
    await p.esborra('data-trk-lib-del', 'a');
    assert.equal(aturades, 0, 'esborrar-ne una altra no atura res');
    await p.esborra('data-trk-lib-del', 'c');
    assert.equal(aturades, 1);
});

test('en tornar a obrir, cada cançó recorda la seva llista encara que l\'arxiu es digui d\'una altra manera', async () => {
    const rara = can('r', 'pista_07_final');
    const llistes = [llista('pl1', 'Estiu al Port', [{ title: 'Mar Endins', artist: 'Banda Blava', dlId: 'r' }])];
    const { p, ui, motor } = await obre({ cancons: [rara], llistes });
    assert.ok(p.innerHTML.includes('Estiu al Port'));
    motor.avisa('library', [rara]);
    ui.render();
    assert.equal(JSON.parse(desat.get('radioTracksPlaylist'))[0].tracks[0].dlId, 'r');
});

test('al Mac també s\'esborra l\'arxiu, com a Android', async () => {
    const crides = [];
    const res = d => ({ ok: true, status: 200, json: async () => d });
    globalThis.window = {};
    globalThis.WebSocket = class {};
    globalThis.fetch = async (url, o = {}) => {
        const u = new URL(url);
        if (o.method === 'DELETE') { crides.push(u.pathname + u.search); return res({}); }
        return res({ '/api/library': { items: CANCONS }, '/api/status': { status: 'connected' }, '/api/bootstrap': { token: 'prova' } }[u.pathname] || {});
    };
    const p = pantalla();
    Tracks.createUI({ onStopTrack() {}, getLang: () => 'ca', toast() {} }).mount(p);
    await espera();
    await p.prem('data-trk-tab', 'library');
    await p.esborra('data-trk-lib-del', 'a');
    assert.deepEqual(crides, ['/api/library/a?deleteFile=1']);
});

for (const deCop of [true, false]) test('esborrar moltes cançons no repassa ni repinta la Biblioteca per cadascuna' + (deCop ? '' : ', tampoc amb un motor d\'abans'), async () => {
    const res = d => ({ ok: true, status: 200, json: async () => d }), crides = [];
    desat.set('radioTracksPlaylist', JSON.stringify([llista('pl1', 'Estiu al Port', [{ title: 'No Hi És', artist: 'Ningú' }])]));
    let ws = null, hi = Array.from({ length: 40 }, (_, i) => can('x' + i, 'Banda Blava - Tema ' + i));
    const avisa = () => ws.onmessage({ data: JSON.stringify({ event: 'library', data: hi }) });
    globalThis.window = {}; globalThis.WebSocket = class { constructor() { ws = this; } };
    globalThis.fetch = async (url, o = {}) => {
        const u = new URL(url);
        if (o.method === 'DELETE') { crides.push(u.pathname); hi = hi.filter(x => !u.pathname.endsWith('/' + x.id)); avisa(); return res({}); }
        if (u.pathname === '/api/library/esborra') { const { ids } = JSON.parse(o.body); crides.push(ids.length); hi = hi.filter(x => !ids.includes(x.id)); avisa(); return res({ ids }); }
        return res({ '/api/library': { items: hi }, '/api/status': { status: 'connected' }, '/api/config': { esborra: deCop }, '/api/bootstrap': { token: 'prova' } }[u.pathname] || {});
    };
    const p = pantalla();
    Tracks.createUI({ onStopTrack() {}, getLang: () => 'ca', toast() {} }).mount(p);
    await espera();
    await p.prem('data-trk-tab', 'library');
    let pintades = 0, html = p._html;
    Object.defineProperty(p, '_html', { get: () => html, set: v => { html = v; pintades++; } });
    await p.esborra('data-trk-del-soltes', '1');
    await espera(); await espera();
    assert.equal(hi.length, 0); assert.equal(crides.length, deCop ? 1 : 40);
    assert.ok(pintades < 10, pintades + ' vegades repintat');
});

test('al Mac, si Soulseek es talla: s\'hi torna sol de seguida, i les baixades diuen que s\'esperen', async () => {
    const res = d => ({ ok: true, status: 200, json: async () => d });
    let ws = null, trucades = 0, st = { status: 'connected' };
    const avisa = (event, data) => ws.onmessage({ data: JSON.stringify({ event, data }) }), debo = globalThis.setTimeout;
    const baixada = { id: 'd1', title: 'Tema', username: 'amic', filename: 'M\\Tema.mp3', state: 'downloading', downloaded: 4e6, size: 8e6 };
    globalThis.window = { addEventListener() {} }; globalThis.WebSocket = class { constructor() { ws = this; } };
    globalThis.fetch = async (url) => {
        const u = new URL(url);
        if (u.pathname === '/api/connect') { trucades++; return res(st = { status: 'connected' }); }
        return res({ '/api/library': { items: CANCONS }, '/api/status': st, '/api/downloads': { downloads: [baixada] }, '/api/config': { username: 'veina', hasPassword: true }, '/api/bootstrap': { token: 'prova' } }[u.pathname] || {});
    };
    const p = pantalla(), esperes = [];
    Tracks.createUI({ onStopTrack() {}, getLang: () => 'ca', toast() {} }).mount(p);
    await espera(); await espera();
    try {
        // Els segons que s'espera, apuntats i cent cops més curts
        globalThis.setTimeout = (f, ms, ...a) => { if (ms >= 5000) esperes.push(ms); return debo(f, ms >= 5000 ? ms / 100 : ms, ...a); };
        await p.prem('data-trk-tab', 'transfers');
        st = { status: 'disconnected' }; avisa('status', st);
        avisa('download', { ...baixada, state: 'queued', espera: true });
        await new Promise(r => debo(r, 30));
        assert.equal(trucades, 0);
        await new Promise(r => debo(r, 250));
        assert.equal(trucades, 1, 'hi torna sol'); assert.equal(esperes[0], 5000);
    } finally { globalThis.setTimeout = debo; }
    assert.ok(p.innerHTML.includes(Tracks.esc(t.esperaXarxa)), 'ho diu a Descàrregues');
});

test('moure la Biblioteca: el botó només hi és si el motor en sap, diu com va i com ha acabat', async () => {
    const res = d => ({ ok: true, status: 200, json: async () => d });
    let muda = false, estat = { estat: 'res' }; const cossos = [], avisos = [];
    globalThis.window = {}; globalThis.WebSocket = class {};
    globalThis.fetch = async (url, o = {}) => {
        const u = new URL(url);
        if (u.pathname === '/api/muda' && o.method === 'POST') { cossos.push(JSON.parse(o.body)); return res(estat = { estat: 'tria' }); }
        return res({ '/api/library': { items: CANCONS }, '/api/status': { status: 'connected' }, '/api/config': { muda, downloadDir: '/Users/veina/Music/Soulseek' }, '/api/muda': estat, '/api/bootstrap': { token: 'prova' } }[u.pathname] || {});
    };
    const munta = async () => { const p = pantalla(); Tracks.createUI({ onStopTrack() {}, getLang: () => 'ca', toast: x => avisos.push(x) }).mount(p); await espera(); await p.prem('data-trk-tab', 'library'); return p; };
    assert.ok(!(await munta()).te('data-trk-muda', '1'));
    muda = true;
    const p = await munta();
    assert.ok(p.te('data-trk-muda', '1') && p.innerHTML.includes('~/Music/Soulseek'));
    await p.prem('data-trk-muda', '1'); await p.prem('data-trk-muda', '1');
    assert.equal(cossos.length, 1, 'un sol tauler'); assert.equal(cossos[0].lang, 'ca');
    assert.deepEqual(Object.keys(cossos[0].noms).sort(), CANCONS.map(x => x.id).sort(), 'i els noms que es veuen, per als arxius');
    estat = { estat: 'va', nom: 'Discos <Meus>', pct: 43 };
    await pausa(700);
    assert.ok(p.innerHTML.includes(Tracks.esc(t.mudaVa.replace('{on}', 'Discos <Meus>'))) && p.innerHTML.includes('43 %'));
    estat = { estat: 'fet', nom: 'Discos', de: 'Soulseek', queden: 33 };
    await pausa(700);
    assert.ok(!p.innerHTML.includes('bib-muda'));
    assert.equal(avisos.length, 1); assert.match(avisos[0], /«Discos»/); assert.match(avisos[0], /33/);
});

test('al Mac, si la xarxa no deixa arribar a Soulseek: ho diu, obre la Biblioteca i hi entra sol quan canvia', async () => {
    const tancada = 'connect ECONNREFUSED 208.76.170.59:2242', res = (d, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => d });
    for (const [com, cancons] of [['disconnected', CANCONS], ['error', CANCONS], ['error', []]]) {
        const escolten = {}; let oberta = false, trucades = 0;
        globalThis.window = { addEventListener: (n, f) => { escolten[n] = f; } };
        globalThis.WebSocket = class {};
        globalThis.fetch = async url => {
            const u = new URL(url);
            if (u.pathname === '/api/connect') { trucades++; return oberta ? res({ status: 'connected' }) : res({ error: tancada }, false); }
            return res({ '/api/library': { items: cancons }, '/api/status': com === 'error' ? { status: 'error', lastError: tancada } : { status: com }, '/api/config': { username: 'veina', hasPassword: true }, '/api/bootstrap': { token: 'prova' } }[u.pathname] || {});
        };
        const p = pantalla();
        Tracks.createUI({ onStopTrack() {}, getLang: () => 'ca', toast() {} }).mount(p);
        await espera(); await espera();
        assert.equal(p.te('data-trk-lib-play', 'a'), cancons.length > 0, com + ': la Biblioteca, si hi ha res');
        await p.prem('data-trk-tab', 'search');
        assert.ok(p.innerHTML.includes(Tracks.esc(t.errXarxa)), com + ': diu que és la xarxa');
        assert.ok(!p.innerHTML.includes(Tracks.esc(t.errEngineOffline)));
        oberta = true; const abans = trucades;
        await escolten.online(); await espera();
        assert.equal(trucades, abans + 1);
        assert.ok(p.innerHTML.includes('id="trk-search-form"'), com + ': ja és a dins');
    }
});

const EN = id => ({ stationuuid: 'trk-' + id });

test('el mateix botó: play, pausa i continuar on era, sense tornar a començar', async () => {
    const { p, ui } = await obre({ cancons: CANCONS });
    await p.prem('data-trk-lib-play', 'c');
    ui.onPlaybackState(EN('c'), true);
    await new Promise(r => setTimeout(r, 120));
    assert.ok(!p.te('data-trk-lib-play', 'c') || p.te('data-trk-pausa', 'c'), 'mentre sona, el botó és pausa');
    await p.prem('data-trk-pausa', 'c');
    assert.equal(aturades, 1);
    ui.onPlaybackState(EN('c'), false);
    await new Promise(r => setTimeout(r, 120));
    await p.prem('data-trk-lib-play', 'c');
    assert.deepEqual(represes, ['c']);
    assert.deepEqual(engegades, ['trk-c'], 'no la torna a engegar des de zero');
});

test('si mentrestant ha sonat una emissora, play torna a engegar la cançó', async () => {
    const { p, ui } = await obre({ cancons: CANCONS });
    await p.prem('data-trk-lib-play', 'c');
    ui.onPlaybackState(EN('c'), true);
    ui.onPlaybackState(EN('c'), false);
    ui.onPlaybackState({ stationuuid: 'emissora' }, true);
    await new Promise(r => setTimeout(r, 120));
    await p.prem('data-trk-lib-play', 'c');
    assert.deepEqual(represes, []);
    assert.deepEqual(engegades, ['trk-c', 'trk-c']);
});

test('una llista sense cap cançó baixada també surt a la Biblioteca, amb els seus botons', async () => {
    const { p } = await obre({ cancons: [], llistes: LLISTES });
    for (const x of ['data-trk-lib-order', 'data-trk-lib-shuffle', 'data-trk-pl-all']) assert.ok(p.te(x, 'pl1'), x);
    assert.ok(p.innerHTML.includes(t.libOf.replace('{n}', 0).replace('{total}', 3)));
    await p.obreMenu('data-trk-lib-treu-list', 'pl1');
    assert.ok(!p.te('data-trk-lib-del-list', 'pl1'), 'no té cap fitxer per esborrar');
    await p.prem('data-trk-lib-treu-list', 'pl1');
    assert.ok(!p.innerHTML.includes('Estiu al Port'));
});

test('a Descàrregues l\'única icona és la de tornar-ho a provar: el progrés i botons de text, i tocant la fila sona', async () => {
    const { p, motor } = await obreBaixades({ cancons: CANCONS.slice(0, 1), llistes: LLISTES });
    for (const [id, state] of [['s1', 'downloading'], ['s2', 'failed'], ['s3', 'queued'], ['s4', 'cancelled']])
        motor.avisa('download', { id, title: 'Solta ' + id, filename: id + '.mp3', username: 'veina', size: 8e6, state, downloaded: 1e6, progress: .1 });
    await new Promise(r => setTimeout(r, 120));
    const dins = p.innerHTML.slice(p.innerHTML.indexOf('data-fila="transfers"'));
    assert.ok(dins.includes('Solta s1') && dins.includes('Solta s2') && dins.includes('Solta s3') && !dins.includes('Solta s4'));
    assert.ok(!/<svg|[▾▸♪✓✗↓🔍🔀]/u.test(dins.replace(/<button[^>]*data-trk-pl-torna=.*?<\/button>/s, '')));
    assert.ok(p.te('data-trk-retry', 's2') && dins.includes(Tracks.esc(t.tapRetry)));
    await p.prem('data-trk-stream', 's1');
    assert.deepEqual(engegades, ['trk-s1']);
});

test('«següent» al cotxe passa de cançó dins la llista, i fora de Spoty no hi fa res', async () => {
    const { p, ui } = await obre({ cancons: CANCONS, llistes: LLISTES });
    await p.prem('data-trk-lib-order', 'pl1');
    assert.equal(ui.saltaCua({ stationuuid: 'emissora' }, 1), false);
    assert.equal(ui.saltaCua(EN('a'), 1), true);
    await espera();
    assert.equal(ui.saltaCua(EN('b'), -1), true);
    await espera();
    assert.deepEqual(engegades, ['trk-a', 'trk-b', 'trk-a']);
});

const obreBaixades = async o => { const r = await obre(o); await r.p.prem('data-trk-tab', 'transfers'); return r; };

test('a Descàrregues, de cada llista només hi ha les que falten: les baixades ja són a la Biblioteca', async () => {
    const { p, motor } = await obreBaixades({ cancons: CANCONS.slice(0, 1), llistes: LLISTES });
    assert.ok(!p.te('data-trk-sp-play', 'pl1:0'), 'Mar Endins ja és a la Biblioteca');
    assert.ok(p.te('data-trk-sp-play', 'pl1:1') && p.te('data-trk-sp-play', 'pl1:2'), 'les altres conserven el seu lloc a la llista');
    assert.ok(p.innerHTML.includes(t.libOf.replace('{n}', 1).replace('{total}', 3)));
    motor.avisa('library', CANCONS);
    await espera();
    assert.ok(!p.te('data-trk-sp-play', 'pl1:1'), 'en acabar de baixar-se, marxa de Descàrregues');
    assert.ok(p.te('data-trk-sp-play', 'pl1:2'));
});

test('quan hi és tota, la llista marxa de Descàrregues i es reprodueix des de la Biblioteca', async () => {
    const totes = [...CANCONS, can('d', 'Banda Blava - Sense Baixar')];
    const { p, motor } = await obreBaixades({ cancons: totes, llistes: LLISTES });
    assert.ok(!p.innerHTML.includes('Estiu al Port'));
    assert.ok(p.innerHTML.includes(Tracks.esc(t.noTransfers)));
    await p.prem('data-trk-tab', 'library');
    assert.ok(p.te('data-trk-lib-order', 'pl1') && p.te('data-trk-lib-shuffle', 'pl1'));
    motor.avisa('library', CANCONS); // se n'esborra una: torna a faltar
    await p.prem('data-trk-tab', 'transfers');
    assert.ok(p.te('data-trk-sp-play', 'pl1:2'));
});

test('sense connexió, des de la Biblioteca sonen en ordre les baixades, sense buscar-ne cap més', async () => {
    const { p, ui, motor } = await obre({ cancons: CANCONS, llistes: LLISTES });
    motor.avisa('status', { status: 'disconnected' });
    let cerques = 0;
    motor.search = async () => { cerques++; throw new Error('no'); };
    await p.prem('data-trk-lib-order', 'pl1');
    assert.deepEqual(engegades, ['trk-a']);
    assert.equal(ui.onTrackEnded(EN('a')), true);
    await espera();
    assert.deepEqual(engegades, ['trk-a', 'trk-b']);
    assert.equal(ui.onTrackEnded(EN('b')), false, 'Sense Baixar no hi és: s\'acaba');
    assert.equal(cerques, 0);
});

test('amb connexió, el play de la Biblioteca també busca les que falten', async () => {
    const { p, motor } = await obre({ cancons: CANCONS, llistes: LLISTES });
    let cerques = 0;
    motor.search = async () => { cerques++; throw new Error('no'); };
    await p.prem('data-trk-lib-order', 'pl1');
    assert.deepEqual(engegades, ['trk-a']);
    assert.ok(cerques > 0);
});

test('ja no hi ha pestanya Llistes: s\'importa al mateix cercador i les cançons surten a Descàrregues', async () => {
    const { p, motor } = await obre({ cancons: [] });
    assert.ok(!p.te('data-trk-tab', 'spotify'));
    await p.prem('data-trk-tab', 'search');
    assert.equal([...p.innerHTML.matchAll(/<input /g)].length, 1, 'un sol quadre');
    motor.spotifyParse = async () => ({ name: 'Estiu al Port', tracks: LLISTES[0].tracks });
    await p.importa('https://open.spotify.com/playlist/37i9dQZF1DX0000000000x');
    assert.ok(p.innerHTML.includes('Estiu al Port') && p.innerHTML.includes(' data-trk-lib-order="'), 'a la Biblioteca, amb els botons');
    await p.prem('data-trk-tab', 'transfers');
    assert.ok(p.te('data-trk-sp-play', p.innerHTML.match(/data-trk-sp-play="([^"]+:0)"/)?.[1]), 'és a Descàrregues, amb les cançons');
});

test('si la importació falla, l\'error surt al mateix lloc', async () => {
    const { p, motor } = await obre({ cancons: [] });
    await p.prem('data-trk-tab', 'search');
    motor.spotifyParse = async () => { throw new Error('llista privada'); };
    await p.importa('https://open.spotify.com/playlist/37i9dQZF1DX0000000000x');
    assert.ok(p.innerHTML.includes('llista privada') && p.innerHTML.includes('id="trk-q"'));
});

test('una cançó que falla a mig baixar no es torna a engegar fins que és sencera (abans, parpelleig)', async () => {
    const { p, ui, motor } = await obre({ cancons: [] });
    const dl = (state, downloaded) => ({ id: 'z', title: 'Banda Blava - Boira', filename: 'Boira.mp3', username: 'veina', size: 8e6, state, downloaded, progress: downloaded / 8e6 });
    motor.avisa('download', dl('downloading', 1e6));
    await p.prem('data-trk-tab', 'transfers');
    await p.prem('data-trk-stream', 'z');
    assert.equal(engegades.length, 1);
    assert.equal(ui.onTrackError(EN('z')), true);
    for (let i = 2; i < 8; i++) motor.avisa('download', dl('downloading', i * 1e6));
    assert.equal(engegades.length, 1, 'cap intent mentre baixa');
    motor.avisa('download', dl('completed', 8e6));
    assert.equal(engegades.length, 2, 'i un quan ja hi és tota');
});

const DL = (id, state, extra = {}) => ({ id, title: 'Solta ' + id, filename: id + '.mp3', username: 'veina', size: 8e6, state, downloaded: 1e6, progress: .1, ...extra });
const pinta = () => new Promise(r => setTimeout(r, 120));
/** Una llista amb tres cançons que es baixen del motor de mentida, sense esperar la cerca. */
async function llistaBaixant(o = {}) {
    const r = await obreBaixades({ cancons: [], llistes: [llista('pl1', 'Estiu al Port', LLISTES[0].tracks.map((x, i) => ({ ...x, dlId: 'x' + i })))], ...o });
    for (let i = 0; i < 3; i++) r.motor.avisa('download', DL('x' + i, 'downloading'));
    await pinta();
    return r;
}

test('una descàrrega en marxa es cancel·la, i cancel·lada o en error s\'elimina', async () => {
    const { p, motor } = await obreBaixades({ cancons: [] });
    for (const [id, st] of [['q', 'queued'], ['d', 'downloading'], ['e', 'failed']]) motor.avisa('download', DL(id, st));
    await pinta();
    assert.ok(p.te('data-trk-cancel', 'q') && p.te('data-trk-cancel', 'd') && !p.te('data-trk-cancel', 'e'));
    await p.prem('data-trk-cancel', 'd');
    motor.avisa('download', DL('d', 'cancelled'));
    await pinta();
    assert.deepEqual(tretes, ['d']);
    assert.ok(p.te('data-trk-dl-treu', 'd') && !p.te('data-trk-cancel', 'd'), 'es queda, dient que està cancel·lada');
    for (const id of ['d', 'e']) await p.prem('data-trk-dl-treu', id);
    for (const id of ['d', 'e']) motor.avisa('download', DL(id, 'cancelled')); // l'eco del motor
    await pinta();
    assert.ok(!p.innerHTML.includes('Solta d') && !p.innerHTML.includes('Solta e') && p.innerHTML.includes('Solta q'));
    assert.deepEqual(engegades, [], 'tocar el botó no toca la fila');
});

test('si el motor no la pot cancel·lar, continua sortint en marxa', async () => {
    const { p, motor } = await obreBaixades({ cancons: [], falla: new Set(['d']) });
    motor.avisa('download', DL('d', 'downloading'));
    await pinta();
    await p.prem('data-trk-cancel', 'd');
    assert.ok(p.te('data-trk-cancel', 'd'));
});

test('una cançó de llista: cancel·lar, eliminar, i les altres conserven el seu lloc', async () => {
    const { p, motor } = await llistaBaixant();
    await p.prem('data-trk-sp-cancel', 'pl1:0');
    motor.avisa('download', DL('x0', 'downloading', { downloaded: 2e6 })); // un avís que arriba tard
    await pinta();
    assert.deepEqual(tretes, ['x0']);
    assert.ok(p.te('data-trk-sp-treu', 'pl1:0') && p.te('data-trk-sp-cancel', 'pl1:1'));
    await p.prem('data-trk-sp-treu', 'pl1:0');
    assert.ok(!p.innerHTML.includes('Mar Endins') && !p.innerHTML.includes('Solta x0'), 'ni a la llista ni com a solta');
    assert.ok(p.te('data-trk-sp-cancel', 'pl1:0') && !p.te('data-trk-sp-play', 'pl1:2'));
    assert.equal(JSON.parse(desat.get('radioTracksPlaylist'))[0].tracks.length, 2);
});

test('la llista entera: cancel·lar-la ho atura tot, i eliminar-la ho pregunta abans', async () => {
    const { p } = await llistaBaixant();
    await p.prem('data-trk-pl-cancel', 'pl1');
    assert.deepEqual(tretes, ['x0', 'x1', 'x2']);
    assert.ok(!p.te('data-trk-pl-cancel', 'pl1'));
    await p.prem('data-trk-menu', 'pendents|pl1');
    assert.ok(p.innerHTML.includes('Estiu al Port') && p.innerHTML.includes(t.baixTreu));
    assert.ok(!p.te('data-trk-lib-del-list', 'pl1'), 'sense cap de baixada, no hi ha res per esborrar del disc');
    await p.prem('data-trk-pl-treu', 'pl1');
    assert.ok(!p.innerHTML.includes('Estiu al Port') && !p.innerHTML.includes('Solta'));
});

test('eliminar una llista de Descàrregues no toca les cançons que ja hi són', async () => {
    const { p } = await obreBaixades({ cancons: CANCONS, llistes: LLISTES });
    await p.prem('data-trk-menu', 'pendents|pl1');
    await p.prem('data-trk-pl-treu', 'pl1');
    assert.ok(!p.innerHTML.includes('Estiu al Port'));
    await p.prem('data-trk-tab', 'library');
    assert.ok(p.innerHTML.includes('<small>' + t.enllacN.replace('{n}', 2) + '</small>'), 'ja hi són totes');
    assert.deepEqual(esborrades, []);
});

test('des de Descàrregues també es pot esborrar tot: la llista, la Biblioteca i el disc, amb un segon toc', async () => {
    const { p } = await obreBaixades({ cancons: CANCONS, llistes: LLISTES });
    await p.prem('data-trk-menu', 'pendents|pl1');
    assert.ok(p.te('data-trk-pl-treu', 'pl1') && p.innerHTML.includes(Tracks.esc(t.baixTot.replace('{n}', 2))), 'les dues opcions, i quants fitxers');
    await p.prem('data-trk-lib-del-list', 'pl1');
    assert.deepEqual(esborrades, [], 'el primer toc només avisa');
    assert.ok(p.innerHTML.includes(Tracks.esc(t.esbAvis.replace('{n}', 2))));
    rellotge += 1000;
    await p.prem('data-trk-lib-del-list', 'pl1');
    assert.deepEqual(esborrades, ['a', 'b']);
    assert.ok(!p.innerHTML.includes('Estiu al Port'));
    await p.prem('data-trk-tab', 'library');
    assert.ok(!p.innerHTML.includes('Estiu al Port') && p.fila('c'), 'les altres cançons, intactes');
});

test('si només alguna és també en una altra llista, es diu d\'entrada: el nombre de fitxers no quadraria', async () => {
    const altra = llista('pl2', 'Compartida', [{ title: 'Nit Clara', artist: 'Banda Blava' }]);
    const { p } = await obreBaixades({ cancons: CANCONS, llistes: [...LLISTES, altra] });
    await p.prem('data-trk-menu', 'pendents|pl1');
    assert.ok(p.innerHTML.includes(Tracks.esc(t.baixTot.replace('{n}', 1))) && p.innerHTML.includes(Tracks.esc(t.libQueda1)));
});

test('des de Descàrregues, el que també és en una altra llista no s\'esborra del disc', async () => {
    const altra = llista('pl2', 'Compartida', [{ title: 'Nit Clara', artist: 'Banda Blava' }, { title: 'Mar Endins', artist: 'Banda Blava' }]);
    const { p } = await obreBaixades({ cancons: CANCONS, llistes: [...LLISTES, altra] });
    await p.prem('data-trk-menu', 'pendents|pl1');
    assert.ok(!p.te('data-trk-lib-del-list', 'pl1') && p.te('data-trk-lib-treu-list', 'pl1'));
    assert.ok(p.innerHTML.includes(Tracks.esc(t.libQueda.replace('{n}', 2))));
    await p.prem('data-trk-lib-treu-list', 'pl1');
    assert.ok(!p.innerHTML.includes('Estiu al Port'));
    assert.deepEqual(esborrades, []);
});

test('cancel·lar la que sona passa a la següent una sola vegada', async () => {
    const { p, ui, motor } = await llistaBaixant();
    motor.downloads = async () => ({ downloads: [] });
    await p.prem('data-trk-sp-play', 'pl1:0');
    assert.deepEqual(engegades, ['trk-x0']);
    ui.onPlaybackState(EN('x0'), true);
    await pinta();
    await p.prem('data-trk-sp-cancel', 'pl1:0');
    motor.avisa('download', DL('x0', 'cancelled'));
    await pinta();
    assert.deepEqual(engegades, ['trk-x0', 'trk-x1']);
});

// Tal com es veu: la llista (a, b) i a sota la solta (c)
test('a la Biblioteca, en acabar una cançó ve la de sota, fins a l\'última', async () => {
    const { p, ui } = await obre({ cancons: CANCONS, llistes: LLISTES });
    await p.prem('data-trk-lib-toggle', 'pl1');
    await p.prem('data-trk-lib-play', 'a');
    for (const id of ['a', 'b']) { assert.equal(ui.onTrackEnded(EN(id)), true); await espera(); }
    assert.equal(ui.onTrackEnded(EN('c')), false, 'no n\'hi ha cap més');
    assert.deepEqual(engegades, ['trk-a', 'trk-b', 'trk-c']);
});

test('el play de baix, a la Biblioteca: continua la cançó que hi ha, i si no n\'hi ha cap comença per la primera', async () => {
    const { p, ui } = await obre({ cancons: CANCONS, llistes: LLISTES });
    assert.equal(ui.playDeBaix(EN('b'), false), false, 'la que ja hi ha la continua el reproductor');
    assert.equal(ui.onTrackEnded(EN('b')), true);
    assert.deepEqual(engegades, ['trk-c']);
    assert.equal(ui.playDeBaix({ stationuuid: 'emissora' }, true), false, 'si la ràdio sona, el botó l\'atura');
    assert.equal(ui.playDeBaix({ stationuuid: 'emissora' }, false), true);
    assert.equal(ui.playDeBaix(null, false), true);
    assert.deepEqual(engegades, ['trk-c', 'trk-a', 'trk-a']);
    await p.prem('data-trk-tab', 'search');
    assert.equal(ui.playDeBaix({ stationuuid: 'emissora' }, false), false, 'fora de la Biblioteca, com sempre');
});

test('el play de baix no treu del mig la llista que sona, i en acabar-se la llista s\'atura', async () => {
    const { p, ui } = await obre({ cancons: CANCONS, llistes: LLISTES.map(l => ({ ...l, tracks: l.tracks.slice(0, 2) })) });
    await p.prem('data-trk-lib-order', 'pl1');
    assert.equal(ui.playDeBaix(EN('a'), false), false);
    ui.onTrackEnded(EN('a')); await espera();
    assert.equal(ui.onTrackEnded(EN('b')), false);
    assert.deepEqual(engegades, ['trk-a', 'trk-b']);
});

test('tocant una cançó de les preferides, segueixen les preferides', async () => {
    const { p, ui } = await obre({ cancons: CANCONS, llistes: LLISTES });
    ui.commutaPreferida({ stationuuid: 'trk-a', name: 'a' });
    ui.commutaPreferida({ stationuuid: 'trk-c', name: 'c' });      // la darrera, a dalt
    await p.prem('data-trk-tab', 'favs');
    await p.prem('data-trk-lib-play', 'c');
    assert.equal(ui.onTrackEnded(EN('c')), true); await espera();
    assert.equal(ui.onTrackEnded(EN('a')), false);
    assert.deepEqual(engegades, ['trk-c', 'trk-a']);
});

test('«següent» i «anterior» també passen de cançó sense cap llista en marxa, i no salten a la ràdio', async () => {
    const { p, ui } = await obre({ cancons: CANCONS });
    const ids = files(p);
    await p.prem('data-trk-lib-play', ids[1]);
    assert.equal(ui.saltaCua(EN(ids[1]), 1), true);
    assert.equal(ui.saltaCua(EN(ids[2]), 1), true, 'al final es queda on és');
    assert.equal(ui.saltaCua(EN(ids[2]), -1), true);
    assert.deepEqual(engegades, [ids[1], ids[2], ids[1]].map(x => 'trk-' + x));
});

test('una cançó de la Biblioteca que falla en sonar NO s\'esborra; només es descarta si el fitxer no hi és', async () => {
    const { p, ui } = await obre({ cancons: CANCONS });
    await p.prem('data-trk-lib-play', 'c');
    assert.equal(ui.onTrackError(EN('c')), false);
    await pinta();
    assert.deepEqual(esborrades, []);
    assert.ok(p.fila('c'), 'continua a la Biblioteca');
    ui.onTrackError(EN('c'), true);
    await espera();
    assert.deepEqual(esborrades, ['c'], 'aquesta sí: el fitxer no hi era');
});

test('en una llista, la que falla deixa pas a la següent i es queda', async () => {
    const { p, ui } = await obre({ cancons: CANCONS, llistes: LLISTES });
    await p.prem('data-trk-lib-order', 'pl1');
    assert.equal(ui.onTrackError(EN('a')), true);
    await espera();
    assert.deepEqual([engegades, esborrades], [['trk-a', 'trk-b'], []]);
});

test('se sap si el que sona va començar a mig baixar i si ja hi és tot', async () => {
    const { p, ui, motor } = await obreBaixades({ cancons: CANCONS });
    motor.avisa('download', DL('v', 'downloading'));
    await pinta();
    await p.prem('data-trk-stream', 'v');
    assert.deepEqual(ui.estatFitxer(EN('v')), { sencera: false, viu: true });
    motor.avisa('download', DL('v', 'completed', { progress: 1 }));
    assert.deepEqual(ui.estatFitxer(EN('v')), { sencera: true, viu: true });
    await p.prem('data-trk-tab', 'library');
    await p.prem('data-trk-lib-play', 'c');
    assert.deepEqual(ui.estatFitxer(EN('c')), { sencera: true, viu: false });
});

// ---------- Moure cançons dins la llista ----------
const titols = p => [...p._html.matchAll(/ data-trk-mou="([^"]*)"/g)].map(m => m[1]);
const desades = () => JSON.parse(desat.get('radioTracksPlaylist'))[0].tracks.map(x => x.title);
const TRES = [can('a', 'Banda Blava - Mar Endins'), can('b', 'Banda Blava - Nit Clara'), can('d', 'Banda Blava - Boira')];
const LLISTA4 = () => [llista('pl1', 'Estiu al Port', ['Mar Endins', 'Sense Baixar', 'Nit Clara', 'Boira'].map(title => ({ title, artist: 'Banda Blava' })))];

test('moure una cançó amunt o avall canvia l\'ordre, i es desa', async () => {
    const { p, ui } = await obre({ cancons: TRES, llistes: LLISTA4() });
    await p.prem('data-trk-lib-toggle', 'pl1');
    assert.deepEqual(titols(p), ['a', 'b', 'd']);
    ui.mouCanco('pl1', 'd', 'a');              // la darrera, al davant de tot
    assert.deepEqual(titols(p), ['d', 'a', 'b']);
    ui.mouCanco('pl1', 'd', null);             // i al final
    assert.deepEqual(titols(p), ['a', 'b', 'd']);
    ui.mouCanco('pl1', 'a', 'd');              // entre les altres dues
    assert.deepEqual(titols(p), ['b', 'a', 'd']);
    assert.deepEqual(desades(), ['Sense Baixar', 'Nit Clara', 'Mar Endins', 'Boira'], 'les que falten no es perden');
});

test('la llista sona en l\'ordre que s\'ha posat', async () => {
    const { p, ui } = await obre({ cancons: TRES, llistes: LLISTA4().map(l => ({ ...l, tracks: l.tracks.filter(x => x.title !== 'Sense Baixar') })) });
    ui.mouCanco('pl1', 'd', 'a');
    await p.prem('data-trk-lib-order', 'pl1');
    ui.onTrackEnded(EN('d')); await espera();
    ui.onTrackEnded(EN('a')); await espera();
    assert.deepEqual(engegades, ['trk-d', 'trk-a', 'trk-b']);
});

test('moure mentre sona no la talla, i la següent és la del nou ordre', async () => {
    const { p, ui } = await obre({ cancons: TRES, llistes: LLISTA4().map(l => ({ ...l, tracks: l.tracks.filter(x => x.title !== 'Sense Baixar') })) });
    await p.prem('data-trk-lib-order', 'pl1');
    ui.mouCanco('pl1', 'd', 'b');              // a, d, b: sonant la a
    assert.deepEqual([engegades, aturades], [['trk-a'], 0]);
    ui.onTrackEnded(EN('a')); await espera();
    assert.deepEqual(engegades, ['trk-a', 'trk-d']);
    ui.mouCanco('pl1', 'd', null);             // la que sona, al final: després no n'hi ha cap
    assert.equal(ui.onTrackEnded(EN('d')), false);
    assert.deepEqual(engegades, ['trk-a', 'trk-d']);
});

test('amb l\'aleatori en marxa, moure no canvia el que ha de venir', async () => {
    const { p, ui } = await obre({ cancons: TRES, llistes: LLISTA4().map(l => ({ ...l, tracks: l.tracks.filter(x => x.title !== 'Sense Baixar') })) });
    const atzar = Math.random;
    Math.random = () => 0;                     // a, b, d -> b, d, a
    try { await p.prem('data-trk-lib-shuffle', 'pl1'); } finally { Math.random = atzar; }
    ui.mouCanco('pl1', 'd', 'a');
    ui.onTrackEnded(EN('b')); await espera();
    ui.onTrackEnded(EN('d')); await espera();
    assert.deepEqual(engegades, ['trk-b', 'trk-d', 'trk-a']);
});

test('una cançó repetida a la llista es mou sencera; i moure el que no hi és no fa res', async () => {
    const { p, ui } = await obre({ cancons: TRES.slice(0, 2), llistes: [llista('pl1', 'Estiu', ['Mar Endins', 'Nit Clara', 'Mar Endins'].map(title => ({ title, artist: 'Banda Blava' })))] });
    await p.prem('data-trk-lib-toggle', 'pl1');
    ui.mouCanco('pl1', 'a', null);
    assert.deepEqual(titols(p), ['b', 'a']);
    ui.mouCanco('pl1', 'zzz', 'a'); ui.mouCanco('cap', 'a', 'b'); ui.mouCanco('pl1', 'a', 'a');
    assert.deepEqual(titols(p), ['b', 'a']);
});

// ---------- El disc en gran ----------
test('el play i l\'aleatori d\'una llista treuen el disc en gran; una cançó sola, no', async () => {
    let discs = 0;
    const SENCERA = () => LLISTA4().map(l => ({ ...l, tracks: l.tracks.filter(x => x.title !== 'Sense Baixar') }));
    const { p, ui } = await obre({ cancons: TRES, llistes: SENCERA(), onDisc: () => { discs++; } });
    await p.prem('data-trk-lib-toggle', 'pl1');
    await p.prem('data-trk-lib-play', 'a');
    assert.deepEqual([engegades.length, discs], [1, 0]);
    await p.prem('data-trk-lib-order', 'pl1');
    assert.deepEqual([engegades.length, discs], [2, 1]);
    ui.onTrackEnded({ stationuuid: engegades[1] }); await espera();
    assert.deepEqual([engegades.length, discs], [3, 1], 'la següent no el torna a obrir si l\'han tancat');
    const nova = await obre({ cancons: TRES, llistes: SENCERA(), onDisc: () => { discs++; } });
    await nova.p.prem('data-trk-lib-shuffle', 'pl1');
    assert.equal(discs, 2);
});

// ---------- El play d'una llista sona en l'ordre que es veu a sota ----------
const AMB_FORATS = () => [llista('pl1', 'Estiu al Port', ['Falta Una', 'Mar Endins', 'Falta Dues', 'Nit Clara', 'Boira'].map(title => ({ title, artist: 'Banda Blava', query: title })))];
const compta = motor => { const c = []; motor.search = async ({ query }) => { c.push(query); throw new Error('no hi és'); }; return c; };

test('el play comença per la primera que es veu, encara que en falti una abans', async () => {
    const { p, ui, motor } = await obre({ cancons: TRES, llistes: AMB_FORATS() });
    const cerques = compta(motor);
    await p.prem('data-trk-lib-toggle', 'pl1');
    ui.mouCanco('pl1', 'd', 'a');
    assert.deepEqual(titols(p), ['d', 'a', 'b']);
    await p.prem('data-trk-lib-order', 'pl1');
    assert.deepEqual(engegades, ['trk-d']);
    for (const id of ['d', 'a']) { ui.onTrackEnded(EN(id)); await espera(); }
    assert.deepEqual(engegades, ['trk-d', 'trk-a', 'trk-b']);
    assert.ok(!cerques.length || cerques[0].startsWith('Falta'), 'les que falten, després');
});

test('sonant, moure una cançó segueix l\'ordre que es veu', async () => {
    const { p, ui, motor } = await obre({ cancons: TRES, llistes: AMB_FORATS() });
    compta(motor);
    await p.prem('data-trk-lib-toggle', 'pl1');
    await p.prem('data-trk-lib-order', 'pl1');
    ui.mouCanco('pl1', 'd', 'b');              // es veu: a, d, b
    assert.deepEqual(titols(p), ['a', 'd', 'b']);
    for (const id of ['a', 'd']) { ui.onTrackEnded(EN(id)); await espera(); }
    assert.deepEqual(engegades, ['trk-a', 'trk-d', 'trk-b']);
});

test('el play no va a buscar res abans d\'engegar la primera', async () => {
    const { p, motor } = await obre({ cancons: TRES, llistes: AMB_FORATS() });
    const cerques = compta(motor);
    p.prem('data-trk-lib-order', 'pl1');
    await Promise.resolve();
    assert.deepEqual(cerques, []);
    await espera();
    assert.deepEqual(engegades, ['trk-a']);
});

// ---------- Moure entre llistes, treure'n i ficar-hi les soltes ----------
/** El que es veu, per zones: { pl1: [...], '': [soltes] }. */
const zones = p => Object.fromEntries([...p._html.matchAll(/data-trk-mou-pl="([^"]*)"([\s\S]*?)(?=data-trk-mou-pl=|$)/g)].map(m => [m[1], [...m[2].matchAll(/ data-trk-mou="([^"]*)"/g)].map(x => x[1])]));
const QUATRE = [...TRES, can('s', 'Trio Nord - Gel'), can('z', 'Cor del Poble - Himne')];
const DUES = () => [llista('pl1', 'Estiu', ['Mar Endins', 'Nit Clara'].map(title => ({ title, artist: 'Banda Blava' }))), llista('pl2', 'Hivern', [{ title: 'Boira', artist: 'Banda Blava' }])];
const obreDues = async () => { const x = await obre({ cancons: QUATRE, llistes: DUES() }); await x.p.prem('data-trk-lib-toggle', 'pl1'); await x.p.prem('data-trk-lib-toggle', 'pl2'); return x; };

test('d\'una llista a una altra, a la posició triada; i es desa', async () => {
    const { p, ui } = await obreDues();
    assert.deepEqual(zones(p), { pl1: ['a', 'b'], pl2: ['d'], '': ['s', 'z'] });
    ui.mouCanco('pl1', 'a', 'd', 'pl2');
    assert.deepEqual(zones(p), { pl1: ['b'], pl2: ['a', 'd'], '': ['s', 'z'] });
    const [u, dos] = JSON.parse(desat.get('radioTracksPlaylist'));
    assert.deepEqual([u.tracks.map(x => x.title), dos.tracks.map(x => x.title)], [['Nit Clara'], ['Mar Endins', 'Boira']]);
});

test('treure-la de la llista la deixa solta, on s\'ha deixat anar, sense esborrar-la', async () => {
    const { p, ui, motor } = await obreDues();
    ui.mouCanco('pl1', 'a', 'z', null);
    assert.deepEqual(zones(p), { pl1: ['b'], pl2: ['d'], '': ['s', 'a', 'z'] });
    assert.ok(motor.items.some(x => x.id === 'a'));
    ui.mouCanco(null, 'z', 's', null);         // i les soltes també s'ordenen
    assert.deepEqual(zones(p)[''], ['z', 's', 'a']);
    const altre = await obre({ cancons: QUATRE, llistes: JSON.parse(desat.get('radioTracksPlaylist')) });
    assert.deepEqual(zones(altre.p)[''], ['z', 's', 'a'], 'en tornar a obrir, igual');
});

test('una de solta entra a la llista on es vol, i hi sona', async () => {
    const { p, ui } = await obreDues();
    ui.mouCanco(null, 's', 'b', 'pl1');
    assert.deepEqual(zones(p), { pl1: ['a', 's', 'b'], pl2: ['d'], '': ['z'] });
    const nova = JSON.parse(desat.get('radioTracksPlaylist'))[0].tracks[1];
    assert.deepEqual([nova.title, nova.artist, nova.dlId], ['Gel', 'Trio Nord', 's']);
    await p.prem('data-trk-lib-order', 'pl1');
    for (const id of ['a', 's']) { ui.onTrackEnded(EN(id)); await espera(); }
    assert.deepEqual(engegades, ['trk-a', 'trk-s', 'trk-b']);
});

test('sonant: treure la que sona no la talla i segueix per la que toca; ficar-n\'hi una, sona al seu torn', async () => {
    const { p, ui } = await obreDues();
    await p.prem('data-trk-lib-order', 'pl1');
    ui.mouCanco('pl1', 'a', null, 'pl2');      // sonava la primera
    ui.mouCanco(null, 's', 'b', 'pl1');
    assert.deepEqual([engegades, aturades], [['trk-a'], 0]);
    ui.onTrackEnded(EN('a')); await espera();
    ui.onTrackEnded(EN('s')); await espera();
    assert.deepEqual(engegades, ['trk-a', 'trk-s', 'trk-b']);
});

test('si ja hi era, no es repeteix; i una llista buida es queda, també en tornar a obrir', async () => {
    const { p, ui } = await obre({ cancons: QUATRE, llistes: [...DUES(), llista('pl3', 'Repetida', [{ title: 'Boira', artist: 'Banda Blava' }, { title: 'Mar Endins', artist: 'Banda Blava' }])] });
    for (const id of ['pl1', 'pl2', 'pl3']) await p.prem('data-trk-lib-toggle', id);
    ui.mouCanco('pl2', 'd', null, 'pl3');
    assert.deepEqual(zones(p).pl3, ['a', 'd']);
    const altre = await obre({ cancons: QUATRE, llistes: JSON.parse(desat.get('radioTracksPlaylist')) });
    assert.ok(altre.p._html.includes('Hivern'), 'la llista buida hi és');
    altre.ui.mouCanco('pl3', 'd', null, 'pl2');      // les que s'havien deixat obertes ho segueixen sent
    assert.deepEqual(zones(altre.p).pl2, ['d']);
});

test('el botó de descarregar desapareix en prémer-lo, només en aquella llista; si es cancel·la, torna', async () => {
    const falta = (id, nom) => llista(id, nom, [{ title: 'Falta ' + nom, artist: 'Ningú', query: nom }]);
    const { p, motor } = await obre({ cancons: [], llistes: [falta('pl1', 'Estiu'), falta('pl2', 'Hivern')] });
    motor.search = () => new Promise(() => {});
    p.prem('data-trk-pl-all', 'pl1');
    await espera();
    assert.deepEqual([p.te('data-trk-pl-all', 'pl1'), p.te('data-trk-pl-all', 'pl2')].map(Boolean), [false, true]);
    await p.prem('data-trk-tab', 'transfers');
    await p.prem('data-trk-pl-cancel', 'pl1');
    await p.prem('data-trk-tab', 'library');
    assert.ok(p.te('data-trk-pl-all', 'pl1'));
});

test('es pot demanar més d\'una llista: baixen alhora, per torns, i amb el mateix límit que una de sola', async () => {
    const deu = (id, nom) => llista(id, nom, Array.from({ length: 7 }, (_, i) => ({ title: nom + ' ' + 'abcdefg'[i].repeat(4), artist: 'Ningú' })));
    const { p, motor } = await obre({ cancons: [], llistes: [deu('pl1', 'Estiu'), deu('pl2', 'Hivern'), deu('pl3', 'Tardor')], cercaCadaMs: 1, pollCercaMs: 2, reintentLlistaMs: 60000 });
    const buscades = [], ordre = [], vives = new Map(); let n = 0, maxim = 0;
    motor.search = async ({ query }) => ({ token: buscades.push(query) });
    motor.searchResults = async ({ token }) => { const q = buscades[token - 1], best = { username: 'veina' + token, filename: q + '.mp3', title: q, size: 9, bitrate: 320, slotFree: true }; return { groups: [{ best, peers: [best] }], totalRaw: 1 }; };
    motor.enqueueDownload = async x => {
        const d = { id: 'n' + n++, username: x.username, filename: x.filename, title: x.filename, state: 'downloading', progress: 0 };
        ordre.push(/Estiu|Hivern|Tardor/.exec(x.filename)[0]); vives.set(d.id, d); maxim = Math.max(maxim, vives.size);
        setTimeout(() => { vives.delete(d.id); motor.items.push({ id: d.id, title: x.filename, size: 9 }); motor.avisa('download', { ...d, state: 'completed', progress: 1 }); motor.avisa('library', [...motor.items]); }, 25);
        return d;
    };
    for (const id of ['pl1', 'pl2', 'pl3']) p.prem('data-trk-pl-all', id);
    await espera();
    assert.deepEqual(['pl1', 'pl2', 'pl3'].map(id => p.te('data-trk-pl-all', id)).map(Boolean), [false, false, false], 'totes tres ho diuen');
    for (let i = 0; i < 400 && ordre.length < 21; i++) await new Promise(r => setTimeout(r, 25));
    assert.equal(ordre.length, 21, 'i baixen senceres');
    assert.equal(new Set(ordre.slice(0, 9)).size, 3, 'sense esperar que acabi la primera: ' + ordre.join(' '));
    assert.ok(maxim <= 5, 'alhora n\'hi havia ' + maxim);
});

test('si en acabar encara en falta alguna, el botó de descarregar torna a sortir', async () => {
    const { p, motor } = await obre({ cancons: CANCONS, llistes: LLISTES });
    let falla;
    motor.search = () => new Promise((_, no) => { falla = no; });
    p.prem('data-trk-pl-all', 'pl1');
    await espera();
    assert.ok(!p.te('data-trk-pl-all', 'pl1'), 'mentre la busca, no hi és');
    for (let i = 0; i < 60 && !p.te('data-trk-pl-all', 'pl1'); i++) { if (falla) falla(new Error('no hi és')); await new Promise(r => setTimeout(r, 100)); }
    assert.ok(p.te('data-trk-pl-all', 'pl1'), '2 de 3: es pot tornar a provar');
});

// ---------- Preferides de Spoty: cançons i llistes ----------
const PREF = { stationuuid: 'trk-b', name: 'Banda Blava - Nit Clara' };
const files = p => [...p._html.matchAll(/<div data-trk-lib-play="([^"]*)"/g)].map(m => m[1]);

test('el cor desa la cançó que sona a la pestanya del cor, i es recorda', async () => {
    const { p, ui } = await obre({ cancons: CANCONS, llistes: LLISTES });
    assert.equal(ui.esPreferida('trk-b'), false);
    assert.equal(ui.commutaPreferida(PREF), true);
    ui.commutaPreferida({ stationuuid: 'trk-c', name: 'Cor del Poble - Himne' });
    await p.prem('data-trk-tab', 'favs');
    assert.deepEqual(files(p), ['c', 'b'], 'la darrera, al davant');
    const altre = await obre({ cancons: CANCONS, llistes: LLISTES });
    await altre.p.prem('data-trk-tab', 'favs');
    assert.deepEqual(files(altre.p), ['c', 'b']);
    await altre.p.prem('data-trk-fav', 'c');
    assert.deepEqual([files(altre.p), esborrades], [['b'], []], 'treure-la no esborra el fitxer');
});

test('les preferides no tenen límit, i sonen seguides', async () => {
    const moltes = Array.from({ length: 25 }, (_, i) => can('m' + i, 'Grup - Tema ' + i));
    const { p, ui } = await obre({ cancons: moltes });
    for (const x of moltes) ui.commutaPreferida({ stationuuid: 'trk-' + x.id, name: x.title });
    await p.prem('data-trk-tab', 'favs');
    assert.equal(files(p).length, 25);
    await p.prem('data-trk-lib-order', 'preferides');
    ui.commutaPreferida({ stationuuid: 'trk-m24' });      // treta mentre sona: no es talla
    assert.equal(aturades, 0);
    ui.onTrackEnded(EN('m24')); await espera();
    ui.onTrackEnded(EN('m23')); await espera();
    assert.deepEqual(engegades, ['trk-m24', 'trk-m23', 'trk-m22']);
});

test('una llista sencera també es pot guardar amb el cor, i s\'hi obre i hi sona', async () => {
    const { p } = await obre({ cancons: CANCONS, llistes: LLISTES });
    await p.prem('data-trk-pl-fav', 'pl1');
    await p.prem('data-trk-tab', 'favs');
    assert.ok(p.te('data-trk-fav-obre', 'pl1') && !p.te('data-trk-menu', 'llista|pl1'), 'aquí no s\'esborra res');
    assert.deepEqual(files(p), [], 'les seves cançons només són a la Biblioteca');
    await p.prem('data-trk-fav-obre', 'pl1');
    assert.deepEqual(files(p), ['a', 'b', 'c'], 'hi porta, amb la llista oberta');
    const altre = await obre({ cancons: CANCONS, llistes: JSON.parse(desat.get('radioTracksPlaylist')) });
    await altre.p.prem('data-trk-tab', 'favs');
    await altre.p.prem('data-trk-lib-order', 'pl1');
    assert.deepEqual(engegades, ['trk-a']);
    await altre.p.prem('data-trk-pl-fav', 'pl1');
    assert.ok(!altre.p.te('data-trk-fav-obre', 'pl1') && altre.p._html.includes(Tracks.esc(t.noFavs)));
});

test('esborrar una preferida la treu; tornada a baixar amb un altre codi, torna a ser-ho', async () => {
    const { p, ui, motor } = await obre({ cancons: CANCONS });
    ui.commutaPreferida(PREF);
    await p.esborra('data-trk-lib-del', 'b');
    await p.prem('data-trk-tab', 'favs');
    assert.deepEqual(files(p), []);
    motor.items.push(can('nou', 'Banda Blava - Nit Clara'));
    await ui.loadAll();
    assert.deepEqual([files(p), ui.esPreferida('trk-nou')], [['nou'], true]);
});

test('la barra: lupa, biblioteca i cor a l\'esquerra; descàrregues al costat de l\'engranatge', async () => {
    const { p } = await obre({ cancons: CANCONS });
    const barra = p._html.slice(0, p._html.indexOf('data-trk-tab="settings"') + 30);
    assert.deepEqual([...barra.matchAll(/data-trk-tab="([^"]*)"/g)].map(m => m[1]), ['search', 'library', 'favs', 'transfers', 'settings']);
    assert.ok(!barra.includes('>' + t.subLibrary) && barra.includes('aria-label="' + t.subLibrary + '"'));
});

test('a la Biblioteca, cada cançó té el cor entre el play i el menú', async () => {
    const { p, ui } = await obre({ cancons: CANCONS });
    const fila = p._html.slice(p._html.indexOf('data-fila="b"'));
    const lloc = a => fila.indexOf(a);
    assert.ok(lloc('<button type="button" data-trk-lib-play="b"') < lloc('data-trk-fav="b"') && lloc('data-trk-fav="b"') < lloc('data-trk-menu="canco||b"'));
    await p.prem('data-trk-fav', 'b');
    assert.equal(ui.esPreferida('trk-b'), true);
    assert.match(p._html, /data-trk-fav="b" aria-pressed="true"/);
    await p.prem('data-trk-tab', 'favs');
    assert.deepEqual(files(p), ['b']);
});

// ---------- Un sol quadre: cançó, enllaç de cançó o enllaç de llista ----------
const LLISTA_SP = 'https://open.spotify.com/intl-es/playlist/37i9dQZF1DX0000000000x?si=abc';
const CANCO_SP = 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=x';
const pausa = ms => new Promise(r => setTimeout(r, ms));
const trobat = (key, title) => ({ key, title, peerCount: 1, peers: [], best: { username: 'veina', filename: title + '.mp3', size: 5e6, bitrate: 320, slotFree: true } });
const obreCerca = async () => {
    const x = await obre({ cancons: CANCONS });
    x.cerques = [];
    x.motor.search = async ({ query }) => { x.cerques.push(query); return { token: x.cerques.length }; };
    x.motor.searchResults = async () => ({ groups: [trobat('g1', 'Trobada')], totalRaw: 1 });
    await x.p.prem('data-trk-tab', 'search');
    return x;
};

test('escrivint, busca sola quan es fa una pausa: una cerca, no una per lletra', async () => {
    const { p, cerques } = await obreCerca();
    for (const v of ['ba', 'banda', 'banda ', 'banda blava ']) await p.escriu(v);
    assert.deepEqual(cerques, []);
    assert.ok(p._html.includes('value="banda blava "'), 'el que s\'escriu no es toca');
    await pausa(1300);
    assert.deepEqual(cerques, ['banda blava']);
    assert.ok(p._html.includes('Trobada') && p._html.includes('value="banda blava "'));
    await p.escriu('');
    assert.ok(!p._html.includes('Trobada'));
});

test('amb Retorn busca de seguida, i no es repeteix en acabar la pausa', async () => {
    const { p, cerques } = await obreCerca();
    await p.escriu('nit clara');
    await p.retorn();
    assert.deepEqual(cerques, ['nit clara']);
    await pausa(750);
    assert.equal(cerques.length, 1);
});

test('escriure sense parar no fa que Soulseek ens bloquegi: hi ha un topall de cerques', async () => {
    const { p, cerques } = await obreCerca();
    for (let i = 0; i < 28; i++) { await p.escriu('tema ' + i); await p.retorn(); }
    await p.escriu('una altra cosa');
    await pausa(750);
    assert.equal(cerques.length, 28, 's\'espera');
    await p.retorn();
    assert.equal(cerques.at(-1), 'una altra cosa', 'però si es demana, es fa');
});

// ---------- Soulseek: només les seves, i les carpetes de qui les comparteix ----------
const ARREL = '@@abc\\Música', CASA = [
    { name: ARREL + '\\Trance\\Mar', files: [{ filename: '02 - Gel.mp3', size: 9e6, bitrate: 320, duration: 200 }, { filename: '10 - Zero <b>.flac', size: 3e7 }, { filename: '1 - Trobada.mp3', size: 5e6, bitrate: 320 }, { filename: 'portada.jpg', size: 9 }] },
    { name: ARREL + '\\Trance', files: [] }, { name: ARREL + '\\Rock', files: [{ filename: 'Pedra.mp3', size: 5e6 }] }, { name: ARREL + '\\Fotos', files: [{ filename: 'a.jpg', size: 1 }] },
];
const browseDe = (u, f = '') => encodeURIComponent(u) + '|' + encodeURIComponent(f);

test('arbreCarpetes: les carpetes de dins, en ordre, amb quantes cançons hi ha, i sense les que no en tenen', () => {
    const x = Tracks.arbreCarpetes(CASA), m = x.get(ARREL);
    assert.deepEqual([m.total, m.dins.map(d => [d.nom, d.total])], [4, [['Rock', 1], ['Trance', 3]]]);
    assert.deepEqual(x.get(ARREL + '\\Trance\\Mar').fitxers.map(f => f.filename), ['1 - Trobada.mp3', '02 - Gel.mp3', '10 - Zero <b>.flac']);
    assert.equal(x.get('').total, 4); assert.ok(!x.has(ARREL + '\\Fotos'));
    assert.equal(Tracks.arbreCarpetes([]).get('').total, 0);
});

test('les cançons que es busquen són de Soulseek, i ho diuen; les d\'altres fonts no hi surten', async () => {
    const { p, motor } = await obreCerca(), so = (username, title) => ({ username, title, filename: ARREL + '\\' + title + '.mp3', size: 5e6, bitrate: 320, slotFree: true });
    const altra = so('@archive.org', 'Aliena'), seva = so('veí & co', 'Barrejada');
    motor.searchResults = async () => ({ totalRaw: 3, groups: [{ key: 'g1', title: 'Aliena', peers: [altra], peerCount: 1, best: altra }, { key: 'g2', title: 'Barrejada', peers: [altra, seva], peerCount: 2, best: altra }] });
    const baixades = []; motor.enqueueDownload = async x => { baixades.push(x); return { id: 'n1', ...x, state: 'queued', progress: 0 }; };
    await p.escriu('barrejada'); await p.retorn(); await pausa(700);
    assert.ok(p._html.includes('Barrejada') && !p._html.includes('Aliena') && !p._html.includes('archive.org'));
    assert.match(p._html, /class="etiqueta"[^>]*>Soulseek</);
    assert.ok(p.te('data-trk-browse', browseDe('veí & co', seva.filename)));
    assert.match(p._html, /class="fila-cerca lliure /, 'verda: sense cua'); assert.ok(p._html.includes(t.senseCua));
    Object.assign(seva, { slotFree: false, queueLen: 12 }); await p.retorn(); await pausa(700);
    assert.match(p._html, /class="fila-cerca amb-cua /, 'taronja: amb cua'); assert.ok(p._html.includes(t.ambCua.replace('{n}', 12)));
    await p.prem('data-trk-grab', 'g2');
    assert.equal(baixades[0].username, 'veí & co');
});

test('des d\'una cançó s\'obre la carpeta de l\'usuari, s\'hi navega i se\'n baixa', async () => {
    const { p, motor } = await obreCerca(), baixades = []; let vegades = 0, tancat = true;
    const b = { username: 'veina', title: 'Trobada', filename: CASA[0].name + '\\1 - Trobada.mp3', size: 5e6, bitrate: 320, slotFree: true };
    motor.searchResults = async () => ({ totalRaw: 1, groups: [{ key: 'g1', title: 'Trobada', peers: [b], peerCount: 1, best: b }] });
    motor.browse = async ({ username }) => { vegades++; if (tancat) throw new Error('Browse timeout'); return { username, dirs: CASA }; };
    motor.enqueueDownload = async x => { baixades.push(x.filename); return { id: 'n' + baixades.length, ...x, state: 'downloading', progress: 0 }; };
    await p.escriu('trobada'); await p.retorn(); await pausa(700);
    const des = browseDe('veina', b.filename);
    await p.prem('data-trk-browse', des);
    assert.ok(p._html.includes(Tracks.esc(t.errCarpetes.replace('{u}', 'veina'))), 'si no s\'hi arriba, ho diu'); tancat = false;
    await p.prem('data-trk-browse', des);
    assert.ok(p._html.includes('<b>Mar</b>') && !p._html.includes('@@abc</') && p._html.includes('02 - Gel') && !p._html.includes('portada'), 'a la carpeta d\'on és la cançó');
    await p.prem('data-trk-grab-file', '1');
    assert.deepEqual(baixades, [CASA[0].name + '\\02 - Gel.mp3']);
    await p.prem('data-trk-grab-dir', '1'); await espera();
    assert.equal(baixades.length, 3, 'la carpeta, sense repetir la que ja es baixa');
    await p.prem('data-trk-ves', ARREL);
    assert.ok(p.te('data-trk-ves', ARREL + '\\Rock') && !p._html.includes('Fotos'));
    await p.prem('data-trk-ves', ARREL + '\\Trance\\Mar');          // Trance només té aquesta: hi va de dret
    assert.ok(p._html.includes('10 - Zero &lt;b&gt;'));
    await p.prem('data-trk-tab', 'search');
    assert.ok(p._html.includes('Trobada') && p.te('data-trk-browse', des), 'i la cerca hi continua sent');
    await p.prem('data-trk-browse', des);
    assert.equal(vegades, 2, 'el que ja s\'ha vist no es torna a demanar');
});

test('buscaDisc: el nom d\'un disc sí, el d\'un artista tot sol no', () => {
    const al = (nom, de) => ({ type: 'album', nom, de }), xs = [al('sorra a les butxaques', 'joan mar'), al('gel', 'altres')];
    const casos = [['Sorra a les butxaques', true], ['joan mar sorra a les butxaques', true], ['joan mar', false], ['sorra', false], ['sorra a les butxaques remix', false], ['', false]];
    for (const [q, val] of casos) assert.equal(Tracks.buscaDisc(xs, q), val, q);
    assert.equal(Tracks.buscaDisc([al('siloe', 'un altre'), al('veritat', 'siloe')], 'siloé'), false);
});

test('triaCarpetes: ajunta el que ve de la mateixa carpeta, i primer la que es diu com el que es busca i no fa cua', () => {
    const f = (username, cami, n, extra = {}) => Array.from({ length: n }, (_, i) => ({ username, filename: cami + '\\0' + i + '.mp3', slotFree: true, ...extra }));
    const peers = [...f('a', '@@x\\Pop\\Barreja', 9), ...f('b', '@@x\\Joan Mar\\Sorra', 5, { slotFree: false, queueLen: 3 }), ...f('c', '@@x\\Joan Mar\\Sorra', 4), ...f('d', '@@x\\Joan Mar - Sorra\\CD 2', 3), ...f('e', 'Dos', 2), ...f('f', '', 4)];
    const xs = Tracks.triaCarpetes(peers.map(p => ({ peers: [p], best: p })), 'joan mar sorra');
    assert.deepEqual(xs.map(x => [x.username, x.titol, x.fitxers.length]), [['c', 'Sorra', 4], ['d', 'Joan Mar - Sorra › CD 2', 3], ['b', 'Sorra', 5], ['a', 'Barreja', 9]]);
});

/** Una cerca amb una carpeta de quatre cançons, i el motor que en sap demanar una de sola. */
async function ambCarpeta(quantes = 5, folder) {
    const x = await obreCerca(), DIR = '@@abc\\Mar & Sol\\Gel', demanades = [], baixades = [];
    const peers = Array.from({ length: 4 }, (_, i) => ({ username: 'veí', title: 'Tema ' + i, filename: DIR + '\\Tema ' + i + '.mp3', size: 5e6, bitrate: 320, slotFree: true }));
    x.motor.searchResults = async () => ({ totalRaw: 4, groups: peers.map((b, i) => ({ key: 'g' + i, title: b.title, peers: [b], peerCount: 1, best: b })) });
    x.motor.folder = folder || (async q => { demanades.push(q); return { files: [...Array.from({ length: quantes }, (_, i) => ({ filename: 'Tema ' + i + '.mp3', size: 5e6 })), { filename: 'portada.jpg', size: 1 }] }; });
    x.motor.enqueueDownload = async y => { baixades.push(y); return { id: 'n' + baixades.length, ...y, state: 'downloading', progress: 0 }; };
    await x.p.escriu('gel'); await x.p.retorn(); await pausa(700);
    return { ...x, DIR, demanades, baixades, clau: ['veí', DIR].map(encodeURIComponent).join('|') };
}

test('cada resultat diu quantes cançons té la seva carpeta i la baixa sencera d\'un toc', async () => {
    const { p, DIR, demanades, baixades, clau } = await ambCarpeta();
    await pausa(600);
    assert.deepEqual(demanades, [{ username: 'veí', dir: DIR }], 'la mateixa carpeta es demana un sol cop');
    assert.ok(p._html.includes('<b class="compta">5</b>'));
    assert.ok(p.te('data-trk-bloc', 'c') && p.te('data-trk-bloc', 's'));
    await p.prem('data-trk-dir', clau); await espera();
    assert.deepEqual([baixades.length, baixades[4].username, baixades[4].filename], [5, 'veí', DIR + '\\Tema 4.mp3']);
    await p.prem('data-trk-dir', clau); await espera();
    assert.equal(baixades.length, 5, 'les que ja es baixen no es repeteixen');
    assert.ok(!p._html.includes('cerca-carpetes')); await p.prem('data-trk-bloc', 'c');
    assert.ok(p._html.includes('cerca-carpetes') && p._html.includes('>Gel</div>'));
});

test('una carpeta baixada sencera és una llista: agrupada a Descàrregues i a la Biblioteca, i sempre del mateix usuari', async () => {
    const { p, motor, baixades, clau } = await ambCarpeta();
    let cerques = 0; const cerca = motor.search; motor.search = async (...a) => { cerques++; return cerca && cerca(...a); };
    await p.prem('data-trk-dir', clau); await espera();
    const id = () => /data-trk-pl-toggle="([^"]+)"/.exec(p._html);
    await p.prem('data-trk-tab', 'transfers');
    assert.ok(id() && p._html.includes('>Gel</div>'), 'el grup, amb el nom de la carpeta');
    assert.ok(!p.te('data-trk-cancel', 'n1') && p.te('data-trk-pl-cancel', id()[1]), 'i cap de solta');
    assert.ok(p._html.includes('class="baixant-ara"') && !p.te('data-trk-pl-torna', id()[1]), 'mentre arriba, la fletxa que cau');
    for (const [i, x] of baixades.entries()) motor.avisa('download', { ...x, id: 'n' + (i + 1), state: 'queued' });
    await pausa(300);
    assert.ok(p._html.includes('class="baixant-ara espera"'), 'fent cua no diu que baixi');
    // Una que falla no se'n va a buscar una altra versió a un altre lloc
    motor.avisa('download', { ...baixades[1], id: 'n2', state: 'failed', reason: 'x' }); await pausa(60);
    assert.equal(cerques, 0);
    // Amb les altres quatre ja baixades, tornar-hi demana només la que falta, i al mateix grup
    motor.avisa('library', [0, 2, 3, 4].map(i => ({ ...can('n' + (i + 1), 'Tema ' + i), username: 'veí', filename: baixades[i].filename })));
    motor.downloads = async () => ({ downloads: [] });
    await p.prem('data-trk-pl-torna', id()[1]); await espera(); await espera();
    assert.deepEqual(baixades.slice(5).map(x => x.filename), [baixades[1].filename]);
    await p.prem('data-trk-tab', 'library');
    assert.equal((p._html.match(/class="bib-sec/g) || []).length, 2, 'el grup i el lloc de les soltes, buit'); assert.ok(p._html.includes('<b>Gel</b>'));
    assert.ok(JSON.parse(desat.get('radioTracksPlaylist') || '[]').some(x => x.name === 'Gel' && x.origen && x.tracks.length === 5), 'i es recorda');
    // En tornar a obrir l'app encara sap d'on ve
    const nou = await obre({ cancons: [] });
    await nou.p.prem('data-trk-tab', 'transfers');
    assert.ok(nou.p._html.includes('>Gel</div>'));
    assert.ok(JSON.parse(desat.get('radioTracksPlaylist')).some(x => x.origen === 'veí|@@abc\\Mar & Sol\\Gel' && x.tracks.every(y => y.fitxer)));
});

test('nomCarpeta: el del disc, encara que les cançons siguin a CD 1', () => {
    for (const [a, b] of [['@@x\\Joan Mar\\Sorra_als_peus', 'Sorra als peus'], ['Joan Mar - Sorra\\CD 2', 'Joan Mar - Sorra › CD 2'], ['Disc1', 'Disc1'], ['', '']]) assert.equal(Tracks.nomCarpeta(a), b);
});

test('totes les soltes s\'esborren de cop, amb dos tocs, i cap de les que són en una llista', async () => {
    const llista = { id: 'l', name: 'Meva', type: 'propia', tracks: [{ title: 'U', artist: 'x', dlId: 'a' }] };
    const { p } = await obre({ cancons: [can('a', 'U'), can('b', 'Dos'), can('c', 'Tres')], llistes: [llista] }), fora = esborrades; fora.length = 0;
    await p.obreMenu('data-trk-del-soltes', '1');
    await p.prem('data-trk-del-soltes', '1'); assert.deepEqual(fora, []);
    assert.ok(p._html.includes(Tracks.esc(t.esbAvis.replace('{n}', 2))), 'diu quants fitxers se\'n van');
    rellotge += 1000;
    await p.prem('data-trk-del-soltes', '1'); await espera();
    assert.deepEqual(fora.sort(), ['b', 'c']); assert.ok(p.fila('a') || p._html.includes('Meva'));
});

test('una carpeta de centenars de cançons demana un segon toc', async () => {
    const { p, baixades, clau } = await ambCarpeta(150);
    await p.prem('data-trk-dir', clau); assert.equal(baixades.length, 0);
    rellotge += 1000;
    await p.prem('data-trk-dir', clau); await pausa(100); assert.equal(baixades.length, 150);
});

test('amb un motor d\'abans, que no sap demanar una carpeta sola, també es baixa', async () => {
    let vegades = 0;
    const { p, motor, DIR, baixades, clau } = await ambCarpeta(0, async () => { vegades++; throw new Error('"Tracks.folder()" is not implemented on android'); });
    motor.browse = async () => ({ dirs: [{ name: DIR, files: [{ filename: 'Tema 0.mp3', size: 5 }, { filename: 'Tema 9.mp3', size: 5 }] }] });
    await pausa(900);
    assert.equal(vegades, 1, 'no hi insisteix');
    await p.prem('data-trk-dir', clau); await espera();
    assert.equal(baixades.length, 2);
    motor.browse = async () => { throw new Error('Browse timeout'); };
});

test('amb llistes baixant, el que s\'escriu es busca de seguida', async t => {
    // La cua de cerques s'espera minuts, i fa bé; però que no tingui el procés de les proves obert
    const abans = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => { const x = abans(f, ms, ...a); return ms > 5000 ? x.unref() : x; }; t.after(() => { globalThis.setTimeout = abans; });
    const { p, motor } = await obre({ cancons: [], cercaCadaMs: 0, pollCercaMs: 1, reintentLlistaMs: 60000, llistes: [llista('pl1', 'Llarga', Array.from({ length: 40 }, (_, i) => ({ title: 'Tema ' + 'abcdefghijklmnopqrstuvwxyz'[i % 26].repeat(3 + (i > 25)), artist: 'Ningú' })))] });
    const cerques = []; motor.search = async ({ query }) => ({ token: cerques.push(query) }); motor.searchResults = async () => ({ groups: [], totalRaw: 0 });
    p.prem('data-trk-pl-all', 'pl1');
    for (let i = 0, n = -1; i < 40 && n !== cerques.length; i++) { n = cerques.length; await pausa(250); }
    const gastades = cerques.length; assert.ok(gastades >= 15 && gastades <= 21, 'la llista n\'ha fet ' + gastades);
    await p.prem('data-trk-tab', 'search'); await p.escriu('la meva'); await pausa(800);
    assert.ok(cerques.includes('la meva'));
});

test('un enllaç de llista ensenya què hi ha, i només s\'afegeix si es tria', async () => {
    const { p, motor, cerques } = await obreCerca();
    let url = '';
    motor.spotifyParse = async x => { url = x.url; return { name: 'Estiu al Port', cover: '', tracks: LLISTES[0].tracks }; };
    await p.escriu('Mira: ' + LLISTA_SP);
    assert.equal(url, 'https://open.spotify.com/playlist/37i9dQZF1DX0000000000x');
    assert.ok(p._html.includes('Estiu al Port') && p._html.includes('Mar Endins') && !desat.get('radioTracksPlaylist')?.includes('Estiu'));
    await p.prem('data-trk-enllac-afegeix', '1');
    assert.ok(desat.get('radioTracksPlaylist').includes('Estiu al Port') && p._html.includes(' data-trk-lib-order="'));
    await p.prem('data-trk-tab', 'search');
    assert.ok(p._html.includes('id="trk-q" type="search" value=""'), 'el quadre queda net');
    assert.deepEqual(cerques, []);
});

/** El que fa el navegador en triar un fitxer: el camp surt, i torna amb el que s'hi ha triat. */
async function triaFitxer(p, nom, cos) {
    const abans = globalThis.document, camp = { style: {}, remove() {}, click() {} };
    globalThis.document = { ...abans, createElement: () => camp, body: { appendChild() {} } };
    try {
        await p.prem('data-trk-fitxer', '1');
        camp.files = [{ name: nom, size: cos.length, arrayBuffer: async () => new TextEncoder().encode(cos).buffer }];
        await camp.onchange(); await espera();
    } finally { globalThis.document = abans; }
    return camp;
}

test('a la lupa també s\'hi pot carregar un fitxer: ensenya què hi ha i, si es vol, s\'afegeix', async () => {
    const { p, cerques } = await obreCerca();
    assert.ok(p.te('data-trk-fitxer', '1') && p._html.includes(Tracks.esc(t.cercaFitxer)));
    const camp = await triaFitxer(p, 'Les <meves>.csv', 'Track Name,Artist Name(s),Duration\nMar Endins,Banda Blava,3:20\nBoira,Gel,4:00\n');
    assert.ok(camp.type === 'file' && /\.csv/.test(camp.accept) && /\.m3u8/.test(camp.accept) && /\.txt/.test(camp.accept));
    assert.ok(p._html.includes('Les &lt;meves&gt;') && p._html.includes('Mar Endins') && p._html.includes(t.enllacN.replace('{n}', 2)));
    assert.ok(!p._html.includes(' Spotify</span>') && !desat.get('radioTracksPlaylist')?.includes('meves'), 'encara no s\'ha afegit');
    await p.escriu('Les <meves>.csv');
    await p.retorn();
    const desada = JSON.parse(desat.get('radioTracksPlaylist'))[0];
    assert.deepEqual([desada.name, desada.type, desada.tracks.map(x => [x.artist, x.title, x.duration])], ['Les <meves>', 'fitxer', [['Banda Blava', 'Mar Endins', 200], ['Gel', 'Boira', 240]]]);
    assert.ok(p._html.includes(' data-trk-lib-order="'));
    await p.prem('data-trk-pl-enllac', desada.id);
    assert.ok(p.te('data-trk-pl-csv', desada.id) && !p.te('data-trk-pl-url', desada.id), 'no té cap enllaç per copiar, però es pot exportar');
    assert.deepEqual(cerques, [], 'el nom del fitxer no es busca');
});

test('un fitxer que no es pot llegir ho diu, i el d\'un enllaç de llista l\'obre', async () => {
    const { p, motor } = await obreCerca();
    await triaFitxer(p, 'foto.csv', '\u0000\u0001');
    assert.ok(p._html.includes(Tracks.esc(t.fitxerNo)));
    await p.escriu('');
    await triaFitxer(p, 'enllacos.txt', 'spotify:track:0cpTGII2PF7IjiWGy4TCWW\n');
    assert.ok(p._html.includes(Tracks.esc(t.fitxerEnllacos)));
    await p.escriu('');
    motor.spotifyParse = async () => ({ name: 'Estiu al Port', cover: '', tracks: LLISTES[0].tracks });
    await triaFitxer(p, 'una.txt', 'https://open.spotify.com/playlist/37i9dQZF1DX0000000000x\n');
    assert.ok(p._html.includes('Estiu al Port'));
});

test('un enllaç de cançó en llegeix el nom i la busca', async () => {
    const { p, cerques } = await obreCerca();
    const abans = globalThis.fetch;
    let demanat = '';
    globalThis.fetch = async u => { demanat = String(u); return { ok: true, json: async () => ({ title: 'Nit <Clara>', thumbnail_url: 'https://i.example/x' }) }; };
    try {
        await p.escriu(CANCO_SP);
        assert.equal(demanat, 'https://open.spotify.com/oembed?url=' + encodeURIComponent('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT'));
        assert.deepEqual(cerques, ['nit clara']);
        await pausa(600);
        assert.ok(p._html.includes('Trobada') && p._html.includes('Nit &lt;Clara&gt;') && !p._html.includes('<Clara>'));
        globalThis.fetch = async () => { throw new TypeError('sense xarxa'); };
        await p.escriu(CANCO_SP.replace('4cOd', '5cOd'));
        assert.ok(p._html.includes(Tracks.esc(t.enllacCancoNo)));
    } finally { globalThis.fetch = abans; }
});

test('un enllaç d\'una altra cosa no es busca: es diu', async () => {
    const { p, cerques } = await obreCerca();
    await p.escriu('https://open.spotify.com/artist/0gxyHStUsqpMadRV0Di1Qt');
    await pausa(750);
    assert.deepEqual(cerques, []);
    assert.ok(p._html.includes(Tracks.esc(t.enllacNo)));
});

// ---------- Qualsevol web, i AUTO ----------
test('una web qualsevol: s\'espera que s\'acabi d\'escriure, es baixa sola i surten totes les seves cançons', async () => {
    const { p, cerques } = await obreCerca(), demanat = [];
    const files = Array.from({ length: 30 }, (_, i) => `<tr><td>Banda ${i}<td>Tema ${i}`).join('');
    window.Capacitor.Plugins.CapacitorHttp = { get: async o => { demanat.push(o.url); return o.url.includes('tancada') ? { status: 403, data: '' } : { status: 200, url: o.url, data: o.url.includes('buida') ? '<p>Hola</p>' : '<title>Les &lt;millors&gt;</title><table><tr><th>Artista<th>Títol' + files + '</table>' }; } };
    await p.escriu('https://exemple.ca');
    await p.escriu('https://exemple.cat/llista');
    assert.deepEqual(demanat, []);
    await pausa(750);
    assert.deepEqual(demanat, ['https://exemple.cat/llista']);
    assert.ok(p._html.includes('Tema 29') && p._html.includes('Les &lt;millors&gt;') && p._html.includes('exemple.cat'));
    await p.prem('data-trk-enllac-afegeix', '1');
    const pl = JSON.parse(desat.get('radioTracksPlaylist'))[0];
    assert.deepEqual([pl.name, pl.tracks.length, pl.tracks[3].artist, pl.tracks[3].title], ['Les <millors>', 30, 'Banda 3', 'Tema 3']);
    for (const [u, k] of [['https://exemple.cat/tancada', 'webTancada'], ['https://exemple.cat/buida', 'webRes']]) {
        await p.prem('data-trk-tab', 'search');
        await p.escriu(u); await pausa(750);
        assert.ok(p._html.includes(Tracks.esc(t[k])), k);
    }
    const n = demanat.length;
    for (const u of ['http://192.168.1.1/a', 'http://localhost/a', 'https://www.beatport.com/es/my-beatport', 'https://www.youtube.com/@algu']) { await p.escriu(u); await pausa(750); assert.ok(p._html.includes(Tracks.esc(t.enllacNo)), u); }
    assert.equal(demanat.length, n); assert.deepEqual(cerques, []);
});

test('el botó AUTO, al costat del play: una llista porta les seves cançons al DJ; una cançó comença ella i segueix amb les d\'on és', async () => {
    globalThis.DJ = { htmlComenca: d => '<button ' + d + '></button>', ESTIL_AUTO: '' };
    try {
        const dits = [], { p } = await obre({ cancons: CANCONS, llistes: LLISTES, onAuto: (ids, primera) => dits.push([ids, primera]) });
        await p.prem('data-trk-auto', 'llista|pl1');
        await p.prem('data-trk-lib-toggle', 'pl1');
        await p.prem('data-trk-auto', 'canco|pl1|b');
        await p.prem('data-trk-auto', 'canco||c');
        assert.deepEqual(dits, [[['a', 'b'], ''], [['a', 'b'], 'b'], [[], 'c']]);
        assert.match(p._html, /data-trk-lib-order="pl1"[\s\S]*?data-trk-auto="llista\|pl1"[\s\S]*?estiu al port/i);
    } finally { delete globalThis.DJ; }
});

// ---------- Llistes per nom (Deezer) i etiquetes ----------
const dz = (id, title, nb_tracks, extra = {}) => ({ id, title, nb_tracks, picture_medium: 'https://i.example/' + id, user: { name: 'Marta' }, ...extra });
const ambDeezer = async (llistes, cancons = [{ title: 'Mar Endins', artist: { name: 'Banda Blava' }, duration: 200 }, { title: '' }], albums = []) => {
    const camins = [];
    deezer = async cami => { if (cami.startsWith('search/track')) return { data: [] }; camins.push(cami); return { data: cami.startsWith('search/album') ? albums : cami.startsWith('search') ? llistes : cancons }; };
    return camins;
};

test('els noms de llista també es busquen, i surten les que s\'assemblen, sense repetir', async () => {
    const camins = await ambDeezer([dz(1, 'Cent per cent pop', 60), dz(2, 'Mix Nits d\'Estiu', 80), dz(3, 'NITS D\'ESTIU', 40), dz(4, 'nits d\'estiu', 40), dz(5, 'Nits d\'estiu', 1), dz('6"><b>', 'Nits d\'estiu', 30)]);
    const { p } = await obreCerca();
    await p.escriu('nits d\'estiu');
    await p.retorn();
    assert.ok(camins.includes('search/playlist?limit=50&q=' + encodeURIComponent('nits d\'estiu')));
    assert.deepEqual([...p._html.matchAll(/data-trk-llista="([^"]*)"/g)].map(m => m[1]), ['l3', 'l2']);
    assert.ok(p._html.includes('>' + t.etLlista + ' Deezer<'));
    await pausa(600);
    assert.ok(p._html.indexOf('data-trk-llista="l3"') < p._html.indexOf('Trobada'), 'i a sota, les cançons');
});

test('una llista de Deezer s\'obre per veure què té i s\'afegeix a la Biblioteca', async () => {
    const camins = await ambDeezer([dz(3, 'Nits <b>', 40)]);
    const { p } = await obreCerca();
    await p.escriu('nits');
    await p.retorn();
    assert.ok(!p._html.includes('Nits <b>') && !p._html.includes('data-trk-llista='), 'plegades, però hi són');
    await p.prem('data-trk-bloc', 'd');
    await p.prem('data-trk-llista', 'l3');
    assert.equal(camins.at(-1), 'playlist/3/tracks?limit=400');
    assert.ok(p._html.includes('Mar Endins') && !desat.get('radioTracksPlaylist')?.includes('Nits'));
    await p.prem('data-trk-llista-afegeix', 'l3');
    const pl = JSON.parse(desat.get('radioTracksPlaylist'))[0];
    assert.deepEqual([pl.name, pl.tracks.map(x => [x.title, x.artist, x.query, x.duration])], ['Nits <b>', [['Mar Endins', 'Banda Blava', 'Banda Blava Mar Endins', 200]]]);
    assert.ok(p.te('data-trk-lib-order', pl.id));
});

test('si Deezer falla o arriba tard, les cançons surten igual', async () => {
    deezer = async () => { throw new Error('caigut'); };
    const { p } = await obreCerca();
    await p.escriu('nits');
    await p.retorn();
    await pausa(600);
    assert.ok(p._html.includes('Trobada') && !p._html.includes('data-trk-llista='));
    let tard;
    deezer = () => new Promise(ok => { tard = ok; });
    await p.escriu('nits');
    await p.retorn();
    await p.escriu('');
    tard({ data: [dz(3, 'Nits', 40)] });
    await espera();
    assert.ok(!p._html.includes('data-trk-llista='));
});

test('cada resultat diu de quin tipus és', () => {
    assert.equal(Tracks.etiquetaSo({ ext: 'flac', lossless: true }), 'FLAC');
    assert.equal(Tracks.etiquetaSo({ ext: 'mp3', bitrate: 320 }), 'MP3 · 320 kbps');
    assert.equal(Tracks.etiquetaSo({ filename: 'a\\b.m4a', bitrate: 256, vbr: true }), 'M4A · ~256 kbps');
    assert.equal(Tracks.etiquetaSo({ filename: 'sense' }), 'AUDIO');
});

test('els discos i les llistes no s\'amaguen quan arriben les cançons: són un bloc que s\'obre i es plega', async () => {
    await ambDeezer([dz(3, 'Marea', 40), dz(4, 'Marea Viva', 20)]);
    const { p } = await obreCerca();
    const surten = () => ['l3', 'l4'].filter(x => p.te('data-trk-llista', x)).length;
    await p.escriu('marea'); await p.retorn();
    assert.equal(surten(), 2, 'és el nom d\'una llista: oberta');
    await pausa(700);
    assert.ok(p._html.includes('Trobada') && surten() === 2, 'i amb les cançons continua igual');
    await p.prem('data-trk-bloc', 'd'); assert.equal(surten(), 0);
    await p.prem('data-trk-bloc', 's'); assert.ok(!p._html.includes('Trobada') && p.te('data-trk-bloc', 'd'));
    await p.retorn(); await pausa(700); assert.equal(surten(), 0, 'el que es plega queda plegat');
    await p.escriu('mar'); await p.retorn(); await pausa(700);
    assert.ok(p._html.includes('Trobada') && surten() === 0, 'mig nom: plegades, i les cançons a la vista');
});

test('els àlbums es busquen pel títol o per l\'artista, sense senzills, i s\'afegeixen', async () => {
    const al = (id, title, artist, nb_tracks, record_type = 'album') => ({ id, title, nb_tracks, record_type, cover_medium: '', artist: { name: artist } });
    const tots = [al(1, 'Tribut a la Marea', 'Els Altres', 9), al(2, 'Marea Alta', 'Banda Blava', 1, 'single'), al(3, 'Marea', 'Banda Blava', 10), al(4, 'MAREA', 'Banda Blava', 11), al(5, 'Gel', 'Marea', 8)];
    const camins = await ambDeezer([dz(3, 'Marea', 40)], undefined, tots);
    const { p } = await obreCerca();
    const surten = () => [...p._html.matchAll(/data-trk-llista="([^"]*)"/g)].map(m => m[1]);
    await p.escriu('marea');
    await p.retorn();
    assert.ok(camins.includes('search/album?limit=50&q=marea'));
    await p.prem('data-trk-bloc', 'd');                    // també hi ha un artista que se'n diu: plegat
    assert.deepEqual(surten(), ['a3', 'a5', 'l3']);
    assert.ok(p._html.includes('>' + t.etAlbum + ' Deezer<'));
    await p.prem('data-trk-llistes-totes', 'a');
    assert.deepEqual(surten(), ['a3', 'a5', 'a1', 'l3']);
    await p.escriu('marea banda blava');
    await p.retorn();
    assert.deepEqual(surten(), ['a3'], 'títol i artista alhora');
    await p.prem('data-trk-llista', 'a3');
    assert.equal(camins.at(-1), 'album/3/tracks?limit=400');
    await p.prem('data-trk-llista-afegeix', 'a3');
    const pl = JSON.parse(desat.get('radioTracksPlaylist'))[0];
    assert.deepEqual([pl.name, pl.type, pl.tracks.length], ['Marea', 'album', 1]);
});

test('si el que s\'escriu és un artista, no li passa al davant un disc d\'un altre que es titula igual', async () => {
    const al = (id, title, artist) => ({ id, title, nb_tracks: 10, record_type: 'album', artist: { name: artist } });
    await ambDeezer([], undefined, [al(1, 'La Veritat', 'Siloé'), al(2, 'Siloé', 'Un Altre')]);
    const { p } = await obreCerca();
    await p.escriu('siloe');
    await p.retorn();
    await p.prem('data-trk-bloc', 'd');
    assert.deepEqual([...p._html.matchAll(/data-trk-llista="([^"]*)"/g)].map(m => m[1]), ['a1', 'a2']);
});

test('la cançó que sona duu el contorn de colors; en pausa s\'atura, i les altres no en tenen', async () => {
    const { ui, p } = await obre({ cancons: [can('a', 'U'), can('b', 'Dos'), can('solta', 'Solta')] });
    const arcs = () => [...p._html.matchAll(/data-fila="([^"]*)"(?:(?!data-fila=).)*?class="arc-sona([^"]*)"/gs)].map(m => m[1] + m[2]);
    assert.deepEqual(arcs(), []);
    await p.prem('data-trk-lib-play', 'b');
    ui.onPlaybackState(EN('b'), true);
    await pausa(120);
    assert.deepEqual(arcs(), ['b']);
    ui.onPlaybackState(EN('b'), false);
    await pausa(120);
    assert.deepEqual(arcs(), ['b quiet']);
    ui.onPlaybackState({ stationuuid: 'emissora' }, true);
    await pausa(120);
    assert.deepEqual(arcs(), []);
});

test('la llista segueix la que sona; si la remenen, hi torna quan fa estona que no toquen res', async () => {
    const cancons = Array.from({ length: 40 }, (_, i) => can('c' + i, 'Tema ' + i));
    const { ui, p } = await obre({ cancons });
    // Una pantalla de 400 px amb files de 40
    const oients = {}, base = p.querySelectorAll;
    const salts = [];
    Object.assign(p, {
        __mou: true, clientHeight: 400, scrollTop: 0, contains: () => false,
        addEventListener: (e, fn) => { (oients[e] ||= []).push(fn); },
        getBoundingClientRect: () => ({ top: 0, bottom: 400, height: 400 }),
        scrollTo({ top }) { p.scrollTop = top; salts.push(top); (oients.scroll || []).forEach(f => f()); },
        querySelectorAll(sel) {
            if (sel !== '.fila-sona') return base(sel);
            const files = [...p._html.matchAll(/data-trk-mou="[^"]*" class="([^"]*)"/g)], i = files.findIndex(m => m[1].includes('fila-sona'));
            return i < 0 ? [] : [{ getBoundingClientRect: () => ({ top: i * 40 - p.scrollTop, bottom: i * 40 + 40 - p.scrollTop, height: 40 }) }];
        },
    });
    const toca = e => (oients[e] || []).forEach(f => f({ touches: [], target: { closest: () => null } }));
    ui.mount(p);
    await espera();
    const sona = async id => { ui.onPlaybackState(EN(id), true); await pausa(130); };
    const ordre = [...p._html.matchAll(/data-trk-mou="([^"]*)"/g)].map(m => m[1]);
    await sona(ordre[2]);
    assert.deepEqual(salts, [], 'si ja es veu, no es mou');
    await sona(ordre[20]);
    assert.deepEqual(salts, [620], 'i si no, al mig de la pantalla');
    await pausa(300);
    // Algú se\'n va a dalt de tot
    toca('wheel'); p.scrollTop = 0; toca('scroll');
    await sona(ordre[21]);
    assert.equal(salts.length, 1, 'no l\'arrossega mentre mira');
    await pausa(400);
    assert.deepEqual(salts, [620, 660], 'hi torna sola');
    // En pausa no estira ningú
    await pausa(300);
    ui.onPlaybackState(EN(ordre[21]), false);
    toca('wheel'); p.scrollTop = 0; toca('scroll');
    await pausa(450);
    assert.equal(salts.length, 2);
});

// ---------- Portades ----------
const pista = (title, artist, cover) => ({ title, artist: { name: artist }, album: { cover_big: cover } });

test('la portada és la d\'aquesta cançó, i no la d\'una que s\'hi assembla', () => {
    const data = [pista('Mar Endins (Karaoke)', 'Altres Veus', 'https://i.example/no.jpg'), pista('Mar Endins (Remasterizado)', 'Banda Blava', 'https://i.example/si.jpg')];
    assert.equal(Tracks.triaPortada(data, 'Banda Blava, Convidada Mar Endins'), 'https://i.example/si.jpg');
    assert.equal(Tracks.triaPortada(data, 'Banda Blava Nit Clara'), '');
    assert.equal(Tracks.triaPortada([pista('Mar', 'Banda', 'http://i.example/x.jpg'), {}, null], 'Banda Mar'), '');
});

test('cada cançó baixada es queda la portada; sense la seva, la de la llista', async () => {
    const pl = llista('pl1', 'Mix', [{ title: 'Mar Endins', artist: 'Banda Blava', dlId: 'a' }, { title: 'Rara', artist: 'Ningú', dlId: 'b' }]);
    const demanades = [];
    deezer = async cami => { demanades.push(cami); return { data: [pista('Mar Endins', 'Banda Blava', 'https://i.example/mar.jpg')] }; };
    const { p, ui } = await obre({ cancons: [can('a', 'x'), can('b', 'y')], llistes: [pl] });
    await pausa(80);
    assert.deepEqual(JSON.parse(desat.get('radioTracksPortades')), { a: 'https://i.example/mar.jpg', b: '' });
    assert.deepEqual(arribades, [['a', 'https://i.example/mar.jpg']]);
    assert.equal(demanades.length, 2, 'una vegada per cançó');
    await p.prem('data-trk-lib-toggle', 'pl1');
    await p.prem('data-trk-lib-play', 'a');
    ui.onPlaybackState({ stationuuid: 'emissora' }, true);
    await pausa(120);
    await p.prem('data-trk-lib-play', 'b');
    assert.deepEqual(logos, ['https://i.example/mar.jpg', pl.cover]);
    await p.esborra('data-trk-lib-del', 'a');
    await pausa(60);
    assert.ok(!('a' in JSON.parse(desat.get('radioTracksPortades'))));
});

test('sense xarxa la portada queda pendent, i les cançons d\'un àlbum duen la de l\'àlbum', async () => {
    deezer = async () => { throw new Error('sense xarxa'); };
    const pl = { ...llista('pl1', 'Disc', [{ title: 'U', artist: 'Banda', dlId: 'a' }]), type: 'album' };
    await obre({ cancons: [can('a', 'x'), can('solta', 'Banda - Dos')], llistes: [pl] });
    await pausa(80);
    assert.deepEqual(JSON.parse(desat.get('radioTracksPortades')), { a: pl.cover });
});

test('la imatge que porta el fitxer passa davant de la de la xarxa; als altaveus, que volen una adreça, hi va l\'altra', async t => {
    const foto = Buffer.alloc(300, 7); foto.set([255, 216, 255]);
    const cos = Buffer.concat([Buffer.from([0]), Buffer.from('image/jpeg'), Buffer.from([0, 3, 0]), foto]), mida = n => [0, 0, n >> 7, n & 127];
    const mp3 = Buffer.concat([Buffer.from('ID3'), Buffer.from([3, 0, 0, ...mida(cos.length + 10)]), Buffer.from('APIC'), Buffer.from([0, 0, cos.length >> 8, cos.length & 255, 0, 0]), cos, Buffer.alloc(900)]);
    const calaix = new Map(), abans = [globalThis.fetch, globalThis.caches, globalThis.location], demanats = [];
    t.after(() => { [globalThis.fetch, globalThis.caches, globalThis.location] = abans; });
    globalThis.location = { href: 'http://localhost/' };
    globalThis.caches = { open: async () => ({ match: async u => (calaix.has(u) ? new Response(calaix.get(u)) : undefined), put: async (u, r) => { calaix.set(u, await r.arrayBuffer()); }, delete: async u => calaix.delete(u) }) };
    globalThis.fetch = async u => { const id = String(u).split('/').pop(); demanats.push(id); return String(u).includes('i.example') ? new Response('de la xarxa') : new Response(id === 'a' ? mp3 : 'res'); };
    deezer = async () => ({ data: [pista('Mar Endins', 'Banda Blava', 'https://i.example/mar.jpg')] });
    const propies = [], { p, ui } = await obre({ cancons: [can('a', 'Banda Blava - Mar Endins'), can('b', 'Ningú - Rara')], llistes: [], onPropia: id => propies.push(id) });
    await pausa(500);
    assert.deepEqual(propies, ['a']);
    const url = await ui.perDJ.portada('a');
    assert.ok(url.startsWith('blob:'));
    assert.deepEqual(Buffer.from(await (await (await import('node:buffer')).resolveObjectURL(url)).arrayBuffer()), foto);
    ui.render();
    assert.equal((p._html.match(/src="blob:/g) || []).length, 1, 'i a la llista, també');
    await p.prem('data-trk-lib-play', 'a');
    assert.deepEqual(logos, ['https://i.example/mar.jpg']);
    // Un sol cop: en tornar a obrir no es rellegeix cap fitxer
    const n = demanats.filter(x => x === 'b').length;
    await obre({ cancons: [can('a', 'Banda Blava - Mar Endins'), can('b', 'Ningú - Rara')], llistes: [] });
    await pausa(200);
    assert.equal(demanats.filter(x => x === 'b').length, n);
    // I se'n va amb la cançó
    const q = await obre({ cancons: [can('a', 'Banda Blava - Mar Endins')], llistes: [] });
    await pausa(100); await q.p.esborra('data-trk-lib-del', 'a'); await pausa(60);
    assert.ok(![...calaix.keys()].some(u => u.includes('propia')));
});

test('una solta sense portada es torna a mirar quan entra en una llista, que ja diu de qui és', async () => {
    deezer = async () => ({ data: [pista('Mar Endins', 'Banda Blava', 'https://i.example/mar.jpg')] });
    const pl = llista('pl1', 'Mix', [{ title: 'Mar Endins', artist: 'Banda Blava', dlId: 'a' }]);
    desat.set('radioTracksPortades', JSON.stringify({ a: '' }));
    await obre({ cancons: [can('a', 'Mar Endins')], llistes: [pl] });
    await pausa(80);
    assert.deepEqual(JSON.parse(desat.get('radioTracksPortades')), { a: 'https://i.example/mar.jpg' });
});

// ---------- Reconèixer el que ja es té ----------

test('una llista reconeix una cançó de la Biblioteca encara que el títol dugui afegits que no canvien la cançó', () => {
    const lib = [can('r', 'Banda Blava - Mar Endins'), can('d', "Cor del Poble - Dont Stop"), can('g', 'Moby - Go'), can('k', 'Кино - Группа крови')];
    const troba = (title, artist) => (Tracks.findLibraryMatch(lib, { title, artist }) || {}).id;
    assert.equal(troba('Mar Endins - Remastered 2011', 'Banda Blava'), 'r');
    assert.equal(troba('Mar Endins - 2011 Remaster', 'Banda Blava'), 'r');
    assert.equal(troba('Mar Endins (feat. Algú Més)', 'Banda Blava, Algú Més'), 'r');
    assert.equal(troba('Mar Endins - Original Mix', 'Banda Blava'), 'r');
    assert.equal(troba('Don’t Stop', 'Cor del Poble'), 'd', "l'apòstrof no compta");
    assert.equal(troba('Go', 'Moby'), 'g', 'títols de dues lletres');
    assert.equal(troba('Группа крови', 'Кино'), 'k', 'altres alfabets');
});

test('però una altra versió, un altre artista o una altra cançó no són la mateixa', () => {
    const lib = [can('r', 'Banda Blava - Mar Endins'), can('g', 'Moby - Go')];
    const troba = (title, artist) => Tracks.findLibraryMatch(lib, { title, artist });
    assert.equal(troba('Mar Endins - Extended Remix', 'Banda Blava'), null);
    assert.equal(troba('Mar Endins', 'Cor del Poble'), null);
    assert.equal(troba('Mar', 'Go'), null);
    assert.equal(troba('Go', 'Mobyland'), null);
    assert.equal(troba('Remastered 2011', 'Banda Blava'), null, 'un títol fet només d\'afegits no val per a tot');
});

test('la versió exacta passa davant de la que només s\'hi assembla', () => {
    const lib = [can('a', 'Banda Blava - Mar Endins'), can('b', 'Banda Blava - Mar Endins (Remastered 2011)')];
    assert.equal(Tracks.findLibraryMatch(lib, { title: 'Mar Endins - Remastered 2011', artist: 'Banda Blava' }).id, 'b');
});

test('el filtre de la Biblioteca troba les paraules en qualsevol ordre, sense accents ni signes', () => {
    const x = { title: '17. Desigual Vol 9 - Different', album: 'CD12', filename: 'Música\\CD12\\17. Desigual Vol 9 - Different.mp3' };
    for (const q of ['different', 'desigual different', 'Different Desigual', 'musica cd12', 'vol.9', 'differ', ' ', '']) assert.ok(Tracks.teParaules(x, q), q);
    for (const q of ['different altra', 'xyz']) assert.ok(!Tracks.teParaules(x, q), q);
    assert.ok(Tracks.teParaules({ title: "Don't Stop" }, 'dont stop'));
    assert.ok(Tracks.teParaules({ title: 'Dont Stop' }, 'don’t'));
    assert.ok(Tracks.teParaules({ title: 'Don_t_Stop' }, "don't"));
    assert.ok(Tracks.teParaules({ title: "Don't Stop" }, 'don t'));
    assert.ok(Tracks.teParaules({ title: "Gigi D'Agostino - L'Amour Toujours" }, 'toujours amour gigi'));
    assert.ok(Tracks.teParaules({ title: 'Gigi D Agostino - L Amour Toujours' }, "l'amour d'agostino"));
    assert.ok(Tracks.teParaules({ title: 'Gigi - Amour Toujours' }, "l'amour"));
    assert.ok(Tracks.teParaules({ title: 'Banda Blava - Il·lusió' }, 'illusio blava'));
    assert.ok(Tracks.teParaules({ title: 'Trentemøller & Röyksopp - Straße' }, 'royksopp strasse and trentemoller'));
    assert.ok(Tracks.teParaules({ title: 'AC/DC - T.N.T.' }, 'tnt acdc'));
});

test('el filtre de la Biblioteca també troba la cançó si s\'hi enganxa un títol amb «Remastered», «feat.» o «Radio Edit»', () => {
    const neta = { title: 'Banda Blava - Mar Endins', filename: 'Mar Endins.mp3' };
    const rem = { title: 'Banda Blava - Mar Endins (Remastered 2011)', filename: 'Mar Endins.flac' };
    for (const q of [
        'Mar Endins - Remastered 2011',
        'Endins Blava (2009 - Remaster)',
        'Mar Endins (Remasterizado 2015)',
        'Mar Endins (feat. Algú Més)',
        'Banda Blava - Mar Endins - Original Mix',
        'Mar Endins [Radio Edit] (feat. Algú)',
    ]) assert.ok(Tracks.teParaules(neta, q), q);
    assert.ok(!Tracks.teParaules(neta, 'Remastered 2011'), 'buscar només «Remastered» no les ensenya totes');
    assert.ok(Tracks.teParaules(rem, 'Remastered 2011'), 'però sí les que ho duen de debò');
});

test('findLibraryMatch reconeix variants amb guions, elisions, sigles, «Remasterizado», «with» i evita confondre grups per «The»', () => {
    const lib = [
        can('u', 'Cor_del_Poble - Don_t_Stop'),
        can('l', 'Gigi D Agostino - L Amour Toujours'),
        can('i', 'Banda Blava - Il·lusió'),
        can('t', 'ACDC - TNT'),
        can('m', 'Spoiled & Zigo - More & More'),
        can('c', 'The Killers - Nit Clara'),
        can('w', 'Banda Blava - Better (With You)'),
    ];
    const troba = (title, artist) => (Tracks.findLibraryMatch(lib, { title, artist }) || {}).id || null;
    assert.equal(troba('Don’t Stop - 2009 - Remaster', 'Cor del Poble'), 'u');
    assert.equal(troba("L'Amour Toujours (Radio Edit)", "Gigi D'Agostino"), 'l');
    assert.equal(troba('Illusio (Remasterizado)', 'Banda Blava'), 'i');
    assert.equal(troba('T.N.T. (with Bon Scott) - Live', 'AC/DC'), null, 'un directe que no tenim no és la d\'estudi');
    assert.equal(troba('T.N.T. - Remastered', 'AC/DC'), 't');
    assert.equal(troba('More and More - Single Version', 'Spoiled and Zigo'), 'm');
    assert.equal(troba('Nit Clara', 'The Cure'), null, '«The» no fa que dos grups siguin el mateix');
    assert.equal(troba('Better', 'Banda Blava'), 'w');
    assert.equal(troba('Better (With You)', 'Banda Blava'), 'w');
});

// ---------- Cerca automàtica a Soulseek per a les llistes ----------

test('consultesSoulseek neteja «Remastered», «feat.», cometes, guions i apòstrofs corbats, i prepara alternatives', () => {
    const q1 = Tracks.consultesSoulseek({
        artist: 'Daft Punk, Pharrell Williams',
        title: 'Get Lucky (feat. Pharrell Williams & Nile Rodgers) - Radio Edit',
    });
    assert.equal(q1[0], 'Daft Punk Get Lucky');

    const q2 = Tracks.consultesSoulseek({
        artist: 'Imagine Dragons, JID',
        title: 'Enemy (with JID) - from the series Arcane League of Legends',
    });
    assert.equal(q2[0], 'Imagine Dragons Enemy');

    const q3 = Tracks.consultesSoulseek({
        artist: 'Journey',
        title: 'Don’t Stop Believin’ - 2022 Remaster',
    });
    assert.equal(q3[0], "Journey Don't Stop Believin");
    assert.ok(q3.includes('Journey Dont Stop Believin'));

    const q4 = Tracks.consultesSoulseek({
        artist: 'Beyoncé',
        title: 'Déjà Vu (feat. Jay-Z) - Remastered',
    });
    assert.equal(q4[0], 'Beyonce Deja Vu');
    assert.ok(q4.includes('Beyoncé Déjà Vu'));

    const q5 = Tracks.consultesSoulseek({
        artist: 'Мумий Тролль',
        title: 'Владивосток 2000 - Remastered',
    });
    assert.equal(q5[0], 'Мумий Тролль Владивосток 2000', 'el ciríl·lic «й» es conserva intacte');
});

test('pickFreshCandidate amb pista descarta altres cançons de la mateixa carpeta, karaokes i remescles no demanades', () => {
    const mk = (username, filename, score, slotFree = true, duration = 210) => ({
        username, filename, title: filename.split('\\').pop().replace(/\.\w+$/, ''),
        album: 'Mar Endins', score, slotFree, playable: true, duration,
    });
    const groups = [
        { best: mk('p_intro', 'Music\\Banda Blava\\Mar Endins\\01 - Intro.flac', 98), peers: [mk('p_intro', 'Music\\Banda Blava\\Mar Endins\\01 - Intro.flac', 98)] },
        { best: mk('p_karaoke', 'Music\\Karaoke\\Banda Blava - Mar Endins (Karaoke Version).flac', 96), peers: [mk('p_karaoke', 'Music\\Karaoke\\Banda Blava - Mar Endins (Karaoke Version).flac', 96)] },
        { best: mk('p_remix', 'Music\\DJ\\Banda Blava - Mar Endins (Hardstyle Remix).flac', 95), peers: [mk('p_remix', 'Music\\DJ\\Banda Blava - Mar Endins (Hardstyle Remix).flac', 95)] },
        { best: mk('p_bona', 'Music\\Banda Blava\\Mar Endins\\03 - Mar Endins.mp3', 80), peers: [mk('p_bona', 'Music\\Banda Blava\\Mar Endins\\03 - Mar Endins.mp3', 80)] },
    ];
    const triat = Tracks.pickFreshCandidate(groups, new Set(), { title: 'Mar Endins - Remastered 2011', artist: 'Banda Blava', duration: 210 });
    assert.equal(triat.best.username, 'p_bona');

    // Títol curt d'una sola paraula: exigeix l'artista correcte
    const curtes = [
        { best: mk('p_met', 'Music\\Metallica\\04 - One.flac', 95), peers: [mk('p_met', 'Music\\Metallica\\04 - One.flac', 95)] },
    ];
    assert.equal(Tracks.pickFreshCandidate(curtes, new Set(), { title: 'One', artist: 'U2' }), null);
});

test('baixar una llista troba a Soulseek cançons amb «Remastered», «feat.», accents i apòstrofs que abans sortien «No trobada»', async () => {
    // Simulem Soulseek real: cada paraula de la consulta ha de ser literalment al camí de l'arxiu compartit
    const compartits = [
        'Music\\Banda Blava\\Disc\\01 - Mar Endins.flac',
        'Music\\Cor del Poble\\Singles\\Dont Stop.mp3',
        'Music\\Beyonce\\BDay\\01 - Deja Vu.flac',
    ];
    const cerquesFetes = [];
    const perToken = new Map();
    const baixades = [];

    const motor = {
        items: [],
        avisa: () => {},
        status: async () => ({ status: 'connected' }),
        config: async () => ({}),
        downloads: async () => ({ downloads: [] }),
        library: async () => ({ items: [] }),
        wishlist: async () => ({ wishlist: [] }),
        friends: async () => ({ friends: [] }),
        addListener: (_, fn) => { motor.avisa = (event, data) => fn({ event, data }); },
        search: async ({ query }) => {
            cerquesFetes.push(query);
            const token = cerquesFetes.length;
            const mots = query.toLowerCase().split(/\s+/).filter(Boolean);
            const hits = compartits.filter(f => mots.every(m => f.toLowerCase().includes(m)));
            perToken.set(token, hits.map((f, i) => ({
                key: 'g' + token + '_' + i,
                title: f.split('\\').pop().replace(/\.\w+$/, ''),
                album: 'Disc',
                peerCount: 1,
                best: { username: 'veina', filename: f, title: f.split('\\').pop().replace(/\.\w+$/, ''), size: 6e6, bitrate: 320, slotFree: true, playable: true, score: 85 },
                peers: [{ username: 'veina', filename: f, title: f.split('\\').pop().replace(/\.\w+$/, ''), size: 6e6, bitrate: 320, slotFree: true, playable: true, score: 85 }],
            })));
            return { token };
        },
        searchResults: async ({ token }) => {
            const groups = perToken.get(token) || [];
            return { groups, totalRaw: groups.length };
        },
        enqueueDownload: async body => {
            baixades.push(body.filename);
            return { id: 'dl-' + baixades.length, ...body, state: 'downloading', downloaded: 0, progress: 0 };
        },
    };

    globalThis.window = { Capacitor: { isNativePlatform: () => true, Plugins: { Tracks: motor } } };
    desat.set('radioTracksPlaylist', JSON.stringify([llista('pl1', 'Llista Difícil', [
        { title: 'Mar Endins - Remastered 2011', artist: 'Banda Blava', query: 'Banda Blava Mar Endins - Remastered 2011' },
        { title: 'Don’t Stop (feat. Algú)', artist: 'Cor del Poble, Algú', query: 'Cor del Poble Don’t Stop (feat. Algú)' },
        { title: 'Déjà Vu (feat. Jay-Z) - Radio Edit', artist: 'Beyoncé, Jay-Z', query: 'Beyoncé Déjà Vu (feat. Jay-Z) - Radio Edit' },
    ])]));

    const p = pantalla();
    Tracks.createUI({
        onPlayTrack() {}, onStopTrack() {}, demanaDeezer: cami => deezer(cami),
        cercaCadaMs: 5, pollCercaMs: 5, portadesCadaMs: 5, getLang: () => 'es', toast() {},
    }).mount(p);
    await espera();
    await p.prem('data-trk-tab', 'library');
    await p.prem('data-trk-pl-all', 'pl1');
    for (let i = 0; i < 40 && baixades.length < 3; i++) await pausa(15);

    assert.equal(baixades.length, 3, 'totes tres s\'han trobat i posat a baixar: ' + JSON.stringify({ cerquesFetes, baixades }));
    assert.deepEqual(new Set(baixades), new Set(compartits));
    await p.prem('data-trk-tab', 'transfers');
    assert.ok(!p.innerHTML.includes('No encontrada'), 'cap no queda com a «No encontrada»');
});

// ---------- Llistes pròpies, noms, imatges i enllaços ----------
/** Obre i dona accés als camps d'escriure, que la pantalla de mentida no té. */
async function obreAmbCamps(o) {
    const x = await obre(o), camps = {}, abans = x.p.querySelector;
    x.p.querySelector = sel => (['#trk-nova-nom', '#trk-pl-nom'].includes(sel) ? (x.p._html.includes(`id="${sel.slice(1)}"`) ? (camps[sel] ||= { focus() {}, select() {} }) : null) : abans(sel));
    x.ui.render();
    x.escriu = async (sel, v) => { const c = camps[sel]; c.value = v; c.oninput(); c.onkeydown({ key: 'Enter', preventDefault() {} }); await new Promise(r => setTimeout(r, 120)); };
    x.desades = () => JSON.parse(desat.get('radioTracksPlaylist'));
    return x;
}

test('el «+» de la Biblioteca crea una llista amb el nom que se li posa, i s\'hi deixen cançons', async () => {
    const { p, ui, escriu, desades } = await obreAmbCamps({ cancons: QUATRE, llistes: DUES() });
    assert.ok(p._html.indexOf('data-trk-nova="1"') < p._html.indexOf('data-trk-tab="transfers"'), 'a l\'esquerra de Descàrregues');
    await p.prem('data-trk-nova', '1');
    await escriu('#trk-nova-nom', '   ');
    assert.equal(desades().length, 2, 'sense nom no es crea');
    await escriu('#trk-nova-nom', ' Festa <b> ');
    const [nova] = desades();
    assert.deepEqual([nova.name, nova.type, nova.tracks], ['Festa <b>', 'propia', []]);
    assert.ok(p._html.includes('Festa &lt;b&gt;') && p._html.includes(t.novaBuida) && !p.te('data-trk-nova-crea', '1'));
    ui.mouCanco(null, 's', null, nova.id);
    ui.mouCanco('pl1', 'a', 's', nova.id);
    await p.prem('data-trk-lib-toggle', 'pl1');
    assert.deepEqual([zones(p)[nova.id], zones(p).pl1], [['a', 's'], ['a', 'b']], 'de la importada, s\'hi copia');
    await p.prem('data-trk-lib-order', nova.id);
    ui.onTrackEnded(EN('a')); await espera();
    assert.deepEqual(engegades, ['trk-a', 'trk-s']);
    const altre = await obre({ cancons: QUATRE, llistes: desades() });
    assert.deepEqual(zones(altre.p)[nova.id], ['a', 's'], 'en tornar a obrir, igual');
});

test('treure una llista pròpia no esborra cap cançó; entre dues de pròpies, es mou', async () => {
    const propia = (id, ids) => ({ ...llista(id, id, ids.map(dlId => ({ title: 'x', artist: '', dlId }))), cover: '', type: 'propia' });
    const { p, ui, desades } = await obreAmbCamps({ cancons: QUATRE, llistes: [propia('u', ['s', 'z']), propia('dos', ['a'])] });
    for (const id of ['u', 'dos']) await p.prem('data-trk-lib-toggle', id);
    ui.mouCanco('u', 's', null, 'dos');
    assert.deepEqual([zones(p).u, zones(p).dos], [['z'], ['a', 's']]);
    await p.obreMenu('data-trk-lib-treu-list', 'dos');
    await p.prem('data-trk-lib-treu-list', 'dos');
    assert.deepEqual([esborrades, desades().map(x => x.id)], [[], ['u']]);
    assert.ok(zones(p)[''].includes('a') && zones(p)[''].includes('s'), 'queden soltes');
});

test('amb el llapis es canvia el nom; Escape i buit el deixen com era', async () => {
    const { p, escriu, desades } = await obreAmbCamps({ cancons: QUATRE, llistes: DUES() });
    await p.prem('data-trk-pl-nom', 'pl1');
    assert.ok(p._html.includes('value="Estiu"') && p.te('data-trk-pl-foto', 'pl1'));
    await escriu('#trk-pl-nom', 'Agost');
    assert.ok(p._html.includes('<b>Agost</b>') && !p._html.includes('trk-pl-nom"'));
    assert.equal(desades()[0].name, 'Agost');
    await p.prem('data-trk-pl-nom', 'pl1');
    await escriu('#trk-pl-nom', '  ');
    assert.equal(desades()[0].name, 'Agost');
});

test('la imatge posada a mà no surt mai cap a l\'altaveu: la cançó duu la que venia amb la llista', async () => {
    const pls = DUES();
    Object.assign(pls[0], { cover: 'data:image/jpeg;base64,AAAA', cover0: 'https://portades.example/pl1.jpg' });
    const { p } = await obre({ cancons: QUATRE, llistes: pls });
    assert.ok(p._html.includes('src="data:image/jpeg;base64,AAAA"'));
    await p.prem('data-trk-lib-order', 'pl1');
    assert.deepEqual(logos, ['https://portades.example/pl1.jpg']);
    pls[0].cover0 = '';
    const sense = await obre({ cancons: QUATRE, llistes: pls });
    logos = [];
    await sense.p.prem('data-trk-lib-order', 'pl1');
    assert.ok(!String(logos[0]).startsWith('data:'));
});

test('copiar l\'enllaç: el d\'importar-la; d\'una d\'abans, el de Deezer es retroba i el de Spotify es recorda en llegir-lo', async () => {
    const copiats = [], nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async x => { copiats.push(x); } } } });
    try {
        const foto = 'https://cdn-images.dzcdn.net/images/playlist/' + 'a1'.repeat(16) + '/250x250.jpg', U = 'https://open.spotify.com/playlist/' + 'b'.repeat(22);
        const pls = [...DUES(), { ...llista('pl3', 'Del Deezer', [{ title: 'Gel', artist: 'Trio Nord' }]), cover: foto }];
        const { p, motor, desades } = await obreAmbCamps({ cancons: QUATRE, llistes: pls });
        deezer = async cami => ({ data: cami.startsWith('search/playlist') ? [{ id: 7, picture_medium: 'https://x/images/playlist/' + 'c2'.repeat(16) + '/2.jpg' }, { id: 42, picture_medium: foto }] : [] });
        const copia = async id => { await p.prem('data-trk-pl-enllac', id); await p.prem('data-trk-pl-url', id); };
        await copia('pl3');
        assert.deepEqual([copiats, desades()[2].url], [['https://www.deezer.com/playlist/42'], 'https://www.deezer.com/playlist/42']);
        await copia('pl1');
        assert.equal(copiats.length, 1, 'encara no se sap');
        motor.spotifyParse = async () => ({ name: 'Estiu', type: 'playlist', cover: '', tracks: DUES()[0].tracks });
        await p.prem('data-trk-tab', 'search');
        await p.escriu(U);
        await p.prem('data-trk-tab', 'library');
        await copia('pl1');
        assert.deepEqual([copiats[1], desades()[1].url], [U, undefined], 'només la que té les mateixes cançons');
        await p.prem('data-trk-tab', 'search');
        await p.importa(U);
        assert.equal(desades()[0].url, U, 'les noves ja el duen');
    } finally { if (nav) Object.defineProperty(globalThis, 'navigator', nav); else delete globalThis.navigator; }
});

test('la icona de copiar ensenya dues opcions: la URL i el CSV, que es pot tornar a carregar', async () => {
    const { llegeix } = require('../llista-fitxer.js'), fets = [], dits = [];
    const pl = { ...llista('pl1', 'Estiu: "90s" / Port', [{ title: 'Mar, Endins', artist: 'Banda "Blava"', durationMs: 200000 }, { title: 'Boira', artist: '', duration: 61 }]), url: 'https://open.spotify.com/playlist/x' };
    const { p } = await obre({ cancons: QUATRE, llistes: [pl], desaFitxer: async (nom, text) => { fets.push([nom, text]); return true; }, toast: x => dits.push(x) });
    assert.ok(!p.te('data-trk-pl-csv', 'pl1'));
    await p.prem('data-trk-pl-enllac', 'pl1');
    assert.ok(p.te('data-trk-pl-url', 'pl1') && p.te('data-trk-pl-csv', 'pl1') && p._html.includes(t.copiaUrl) && p._html.includes(t.copiaCsv));
    await p.prem('data-trk-pl-enllac', 'pl1');
    assert.ok(!p.te('data-trk-pl-csv', 'pl1'), 'un segon toc el tanca');
    await p.prem('data-trk-pl-enllac', 'pl1');
    await p.prem('data-trk-pl-csv', 'pl1');
    assert.ok(!p.te('data-trk-pl-csv', 'pl1') && dits.some(x => x.includes(t.csvFet)));
    const [[nom, text]] = fets;
    assert.equal(nom, 'Estiu 90s Port.csv', 'sense res que un ordinador no vulgui en un nom de fitxer');
    assert.ok(text.startsWith('\ufeffTrack Name,Artist Name(s),Track Duration (ms)\r\n"Mar, Endins","Banda ""Blava""",200000\r\nBoira,,61000'));
    assert.deepEqual(llegeix(text, nom).tracks.map(x => [x.title, x.artist, x.duration]), [['Mar, Endins', 'Banda "Blava"', 200], ['Boira', '', 61]]);
});

test('a l\'app d\'Android el fitxer el desa ella; una de vella diu que s\'ha d\'actualitzar, i deixar-ho córrer no diu res', async () => {
    const dits = [], { p, motor } = await obre({ cancons: QUATRE, llistes: DUES(), toast: x => dits.push(x) });
    const exporta = async () => { await p.prem('data-trk-pl-enllac', 'pl1'); await p.prem('data-trk-pl-csv', 'pl1'); };
    let vist = null;
    motor.desaFitxer = async x => { vist = x; return { desat: true }; };
    await exporta();
    assert.deepEqual([vist.nom, vist.tipus, dits.pop()], ['Estiu.csv', 'text/csv', '✓ ' + t.csvFet]);
    motor.desaFitxer = async () => ({ desat: false });
    await exporta();
    assert.deepEqual(dits, []);
    motor.desaFitxer = async () => { throw Object.assign(new Error(), { code: 'UNIMPLEMENTED' }); };
    await exporta();
    assert.ok(dits.pop().includes(t.csvApp));
    motor.desaFitxer = async () => { throw new Error('ple'); };
    await exporta();
    assert.ok(dits.pop().includes(t.csvNo));
});

// ---------- Com la llista «Cançons» del DJ ----------
test('les seccions es pleguen, també les soltes, i en tornar a obrir segueixen com estaven', async () => {
    const { p } = await obreDues();
    assert.ok(p._html.includes('class="bib-cap obert"') && p.te('data-trk-lib-toggle', 'soltes') && p.fila('s'));
    await p.prem('data-trk-lib-toggle', 'soltes');
    await p.prem('data-trk-lib-toggle', 'pl2');
    const altre = await obre({ cancons: QUATRE, llistes: DUES() });
    assert.deepEqual(zones(altre.p), { pl1: ['a', 'b'] });
});

const { crea: creaCarpetes } = require('../carpeta.js');
/** Una carpeta de debò de carpeta.js, amb uns fitxers de mentida: { 'Vells/Ona.wav': 1, … }. */
function carpetaChrome(nom, camins, permis = 'granted') {
    const fitxers = new Set(camins), dir = on => ({
        kind: 'directory', name: on ? on.split('/').at(-2) : nom,
        async *values() {
            const vistos = new Set();
            for (const c of [...fitxers]) if (c.startsWith(on)) {
                const [cap, ...resta] = c.slice(on.length).split('/');
                if (vistos.has(cap)) continue;
                vistos.add(cap);
                yield resta.length ? dir(on + cap + '/') : { kind: 'file', name: cap, getFile: async () => { if (!fitxers.has(c)) throw new Error('ja no hi és'); return c; } };
            }
        },
        removeEntry: async x => { fitxers.delete(on + x); },
        isSameEntry: async x => x === arrel, queryPermission: async () => permis, requestPermission: async () => (permis = 'granted'),
    }), arrel = dir('');
    return { arrel, fitxers };
}
function ambCarpetes(tria, desat = {}) {
    const memoria = { llegeix: async k => desat[k], desa: async (k, v) => { desat[k] = v; } };
    return { desat, carpeta: creaCarpetes({ memoria, win: { showDirectoryPicker: async () => tria(), document: { createElement: () => ({ canPlayType: () => '' }) } } }) };
}
async function ambBlobs(fes) {
    const crea = URL.createObjectURL, treu = URL.revokeObjectURL, adreces = [];
    URL.createObjectURL = x => 'blob:' + x; URL.revokeObjectURL = x => adreces.push(x);
    try { await fes(adreces); } finally { URL.createObjectURL = crea; URL.revokeObjectURL = treu; }
}
const TRANCE = () => carpetaChrome('Trance', ['Vells/Ona.wav', 'Gel.mp3', 'Zero.mp3', 'portada.jpg']);
/** Tria la carpeta i la posa sencera a la Biblioteca. */
async function posaCarpeta(p) { await p.prem('data-trk-carpeta', 'tria'); await p.prem('data-trk-tria-fet', '1'); }

test('les cançons d\'una carpeta teva: amb les de dins, i sonen una darrere l\'altra', () => ambBlobs(async adreces => {
    const T = TRANCE(), dits = [], { carpeta } = ambCarpetes(() => T.arrel);
    const { p, ui } = await obre({ cancons: QUATRE, llistes: DUES(), carpeta, toast: x => dits.push(x) });
    assert.ok(!p.te('data-trk-lib-toggle', 'dir:'));
    await posaCarpeta(p);
    assert.ok(p._html.includes('<b>Trance</b>') && p.te('data-trk-lib-toggle', 'dir:Vells/') && p.te('data-trk-lib-play', 'carpeta:Gel.mp3') && !p._html.includes('<b>Ona</b>'));
    await p.prem('data-trk-lib-play', 'carpeta:Vells/Ona.wav');
    assert.deepEqual(engegades, ['trk-carpeta:Vells/Ona.wav'], 'el play de la carpeta comença per dalt de tot');
    assert.ok(ui.estatFitxer({ stationuuid: 'trk-carpeta:Vells/Ona.wav' }).sencera);
    ui.onTrackEnded(EN('carpeta:Vells/Ona.wav')); await espera();
    assert.deepEqual([engegades.at(-1), adreces], ['trk-carpeta:Gel.mp3', ['blob:Vells/Ona.wav']], 'i deixa anar la que ja no sona');
    T.fitxers.delete('Zero.mp3');
    ui.onTrackEnded(EN('carpeta:Gel.mp3')); await espera();
    assert.ok(engegades.length === 2 && dits.at(-1).includes(t.playFail));
    assert.equal(ui.commutaPreferida({ stationuuid: 'trk-carpeta:Gel.mp3', name: 'Gel' }), false);
    assert.ok(dits.at(-1).includes(t.carpetaCor) && !desat.get('radioTracksFavs')?.includes('carpeta'));
    assert.equal(ui.onTrackError({ stationuuid: 'trk-carpeta:Gel.mp3', name: 'Gel' }, true), false);
    assert.deepEqual(esborrades, []);
}));

test('en triar una carpeta surt tota marcada, i se\'n pot desmarcar el que no es vol', async () => {
    const T = TRANCE(), { carpeta, desat: c } = ambCarpetes(() => T.arrel), { p } = await obre({ cancons: QUATRE, carpeta });
    await p.prem('data-trk-carpeta', 'tria');
    assert.ok(p._html.includes(Tracks.esc(t.triaSencera.replace('{n}', 3))) && !p.te('data-trk-lib-toggle', 'dir:'), 'encara no hi és');
    await p.prem('data-trk-tria-dir', 'tria:Vells/');
    assert.ok(p._html.includes(Tracks.esc(t.triaUnes.replace('{n}', 2))));
    await p.prem('data-trk-tria-fet', '1');
    assert.ok(p.fila('carpeta:Gel.mp3') && p.fila('carpeta:Zero.mp3') && !p.te('data-trk-lib-toggle', 'dir:Vells/'));
    assert.deepEqual(c.dirs.map(x => x.fora), [['Vells/']], 'el que hi arribi demà a Vells tampoc no hi sortirà');
    await p.prem('data-trk-dir-tria', '');                       // el llapis: tornar a triar
    await p.prem('data-trk-tria-dir', 'tria:Vells/');
    await p.prem('data-trk-tria-canco', 'carpeta:Zero.mp3');
    await p.prem('data-trk-tria-fet', '1');
    assert.ok(p.te('data-trk-lib-toggle', 'dir:Vells/') && !p.fila('carpeta:Zero.mp3'));
    await p.prem('data-trk-dir-tria', '');
    await p.prem('data-trk-tria-dir', 'tria:');
    await p.prem('data-trk-tria-no', '1');
    assert.ok(!p.fila('carpeta:Zero.mp3') && p.fila('carpeta:Gel.mp3'), 'cancel·lar ho deixa com era');
});

test('cancel·lar una carpeta nova no la posa; se n\'hi poden tenir unes quantes, cadascuna amb les seves', async () => {
    const T = TRANCE(), A = carpetaChrome('Pop', ['Gel.mp3']);
    let ara = T;
    const { carpeta } = ambCarpetes(() => ara.arrel), { p } = await obre({ cancons: QUATRE, carpeta });
    await p.prem('data-trk-carpeta', 'tria');
    await p.prem('data-trk-tria-no', '1');
    assert.ok(!p._html.includes('Trance'));
    await posaCarpeta(p);
    ara = A;
    await posaCarpeta(p);
    assert.ok(p.fila('carpeta:Gel.mp3') && p.fila('carpeta2:Gel.mp3'));
    ara = T;
    await p.prem('data-trk-carpeta', 'tria');
    assert.ok(p._html.includes(Tracks.esc(t.triaDesa.replace('{n}', 3))), 'la que ja hi era no es repeteix');
});

test('de la Biblioteca es treu una cançó o la carpeta sense tocar cap fitxer', async () => {
    const T = TRANCE(), { carpeta, desat: c } = ambCarpetes(() => T.arrel), { p } = await obre({ cancons: QUATRE, carpeta });
    await posaCarpeta(p);
    await p.obreMenu('data-trk-dir-treu-canco', 'carpeta:Gel.mp3');
    await p.prem('data-trk-dir-treu-canco', 'carpeta:Gel.mp3');
    assert.ok(!p.fila('carpeta:Gel.mp3') && p.fila('carpeta:Zero.mp3'));
    await p.obreMenu('data-trk-dir-treu', '');
    await p.prem('data-trk-dir-treu', '');
    assert.ok(!p._html.includes('<b>Trance</b>'));
    assert.deepEqual([T.fitxers.size, c.dirs], [4, []]);
});

test('i si es demana, s\'esborren els fitxers: un, o tots els de la carpeta, i res més', () => ambBlobs(async () => {
    const T = TRANCE(), { carpeta } = ambCarpetes(() => T.arrel), { p } = await obre({ cancons: QUATRE, carpeta });
    await posaCarpeta(p);
    await p.prem('data-trk-lib-play', 'carpeta:Gel.mp3');
    await p.obreMenu('data-trk-dir-del-canco', 'carpeta:Gel.mp3');
    await p.prem('data-trk-dir-del-canco', 'carpeta:Gel.mp3');
    assert.equal(T.fitxers.size, 4, 'el primer toc només pregunta');
    rellotge += 1000;
    await p.prem('data-trk-dir-del-canco', 'carpeta:Gel.mp3');
    assert.deepEqual([[...T.fitxers], aturades], [['Vells/Ona.wav', 'Zero.mp3', 'portada.jpg'], 1]);
    await p.esborra('data-trk-dir-del', '');
    assert.deepEqual([...T.fitxers], ['portada.jpg'], 'el que no és una cançó s\'hi queda');
    assert.ok(!p._html.includes('<b>Trance</b>'));
}));

test('el que se n\'ha tret de la vista no s\'esborra mai amb la carpeta', async () => {
    const T = TRANCE(), { carpeta } = ambCarpetes(() => T.arrel), { p } = await obre({ cancons: QUATRE, carpeta });
    await p.prem('data-trk-carpeta', 'tria');
    await p.prem('data-trk-tria-canco', 'carpeta:Zero.mp3');
    await p.prem('data-trk-tria-fet', '1');
    await p.esborra('data-trk-dir-del', '');
    assert.deepEqual([...T.fitxers], ['Zero.mp3', 'portada.jpg']);
});

test('una carpeta que el navegador ha tancat s\'obre amb un toc, amb el que se n\'havia tret', async () => {
    const T = carpetaChrome('Trance', ['Gel.mp3', 'Zero.mp3'], 'prompt'), { carpeta } = ambCarpetes(() => null, { dirs: [{ k: '', nom: 'Trance', ref: T.arrel, fora: ['Zero.mp3'], quantes: 1 }] });
    const { p } = await obre({ cancons: QUATRE, carpeta });
    assert.ok(p._html.includes(Tracks.esc(t.carpetaObre)));
    await p.prem('data-trk-carpeta', 'obre|');
    assert.ok(p.fila('carpeta:Gel.mp3') && !p.fila('carpeta:Zero.mp3') && !p.te('data-trk-tria-fet', '1'));
});

test('una carpeta a l\'atzar: passa per totes un sol cop', () => ambBlobs(async () => {
    const T = carpetaChrome('Trance', ['a.mp3', 'b.mp3', 'c.mp3', 'd.mp3']), { carpeta } = ambCarpetes(() => T.arrel), { p, ui } = await obre({ cancons: QUATRE, carpeta });
    await posaCarpeta(p);
    await p.prem('data-trk-dir-atzar', ''); await espera();
    for (let i = 0; i < 3; i++) { ui.onTrackEnded({ stationuuid: engegades.at(-1) }); await espera(); }
    assert.equal(new Set(engegades).size, 4);
    assert.equal(ui.onTrackEnded({ stationuuid: engegades.at(-1) }), false);
}));

// ---------- Treure o esborrar, i el títol ----------
test('d\'una llista es treu una cançó, i la llista mateixa, sense esborrar res', async () => {
    const { p } = await obre({ cancons: CANCONS, llistes: LLISTES });
    await p.prem('data-trk-lib-toggle', 'pl1');
    await p.obreMenu('data-trk-lib-del', 'a');
    await p.prem('data-trk-lib-treu', 'pl1|a');
    assert.equal(p.clauFila('a'), 'canco||a', 'queda solta');
    await p.obreMenu('data-trk-lib-treu-list', 'pl1');
    await p.prem('data-trk-lib-treu-list', 'pl1');
    assert.deepEqual([p.clauFila('b'), p.innerHTML.includes('Estiu al Port'), esborrades], ['canco||b', false, []]);
});

test('només hi ha un menú obert, i tornant a tocar-lo es tanca', async () => {
    const { p } = await obre({ cancons: CANCONS, llistes: LLISTES });
    const oberts = () => p._html.split('class="bib-menu"').length - 1;
    await p.prem('data-trk-menu', 'canco||c');
    await p.prem('data-trk-menu', 'llista|pl1');
    assert.equal(oberts(), 1);
    await p.prem('data-trk-pl-enllac', 'pl1');
    assert.ok(oberts() === 1 && p.te('data-trk-pl-csv', 'pl1'));
    await p.prem('data-trk-pl-enllac', 'pl1');
    assert.equal(oberts(), 0);
});

test('es canvia el títol d\'una cançó: a tot arreu, i en tornar a obrir; el fitxer i la seva llista no es toquen', async () => {
    const noms = [], obreAra = () => obre({ cancons: CANCONS, llistes: LLISTES, onNom: (...x) => noms.push(x) }), { p, ui } = await obreAra();
    await p.prem('data-trk-menu', 'canco||c');
    await p.prem('data-trk-titol', 'canco||c');
    assert.match(p._html, /id="trk-can-nom"[^>]*value="Cor del Poble - Himne"/);
    ui.perDJ.posaTitol('c', '  Cor del Poble -  L\'himne <3 ');
    ui.perDJ.posaTitol('a', 'Un altre nom');
    assert.deepEqual(noms, [['c', 'Cor del Poble - L\'himne <3'], ['a', 'Un altre nom']]);
    assert.deepEqual(ui.perDJ.grups()[0].items.map(x => x.titol).sort(), ['Banda Blava - Nit Clara', 'Cor del Poble - L\'himne <3', 'Un altre nom']);
    const altre = await obreAra();
    assert.ok(altre.p._html.includes('<b>' + Tracks.esc('Cor del Poble - L\'himne <3') + '</b>'));
    await altre.p.prem('data-trk-lib-toggle', 'pl1');
    assert.equal(altre.p.clauFila('a'), 'canco|pl1|a', 'segueix a la seva llista');
    altre.ui.perDJ.posaTitol('c', '');
    assert.ok(altre.p._html.includes('<b>Cor del Poble - Himne</b>'), 'buit, torna el de sempre');
    assert.deepEqual(JSON.parse(desat.get('radioTracksNoms')), { a: 'Un altre nom' });
});

test('totes les cançons surten «Artista - Títol (Mescla)»: es llegeix un sol cop què hi ha escrit a dins, i el títol posat a mà mana', async t => {
    const abans = globalThis.fetch, llegides = [], noms = []; t.after(() => { globalThis.fetch = abans; });
    const flac = (...cs) => { const le = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; }, c = Buffer.concat([le(0), le(cs.length), ...cs.flatMap(x => [le(Buffer.byteLength(x)), Buffer.from(x)])]); return Buffer.concat([Buffer.from('fLaC'), Buffer.from([0x84, 0, c.length >> 8, c.length & 255]), c]); };
    globalThis.fetch = async u => { const id = String(u).split('/').pop(); llegides.push(id); if (id === 'q') throw new Error('sense xarxa'); return new Response(id === 'n' ? flac('ARTIST=Banda Blava', 'TITLE=Mar Endins') : 'res'); };
    const cancons = [can('n', '02 - Mar Endins (club mix)'), can('m', '07_trio_-_nit_clara'), can('q', '03. Trio - Estiu'), ...['d', 'e', 'f'].map(x => can(x, 'Altra ' + x))], { p, ui } = await obre({ cancons, onNom: (...x) => noms.push(x) });
    for (let i = 0; i < 60 && llegides.length < 6; i++) await new Promise(ok => setTimeout(ok, 10));
    await new Promise(ok => setTimeout(ok, 150)); ui.render();
    for (const x of ['Banda Blava - Mar Endins (Club Mix)', 'Trio - Nit Clara', 'Trio - Estiu']) assert.ok(p._html.includes('<b>' + x + '</b>'), x);
    assert.deepEqual(noms, [['n', 'Banda Blava - Mar Endins (Club Mix)']], 'el reproductor i els plats també ho saben');
    p.cerca('banda blava'); assert.ok(p.fila('n') && !p.fila('m')); p.cerca('');
    ui.perDJ.posaTitol('n', 'Meva'); assert.ok(p._html.includes('<b>Meva</b>')); ui.perDJ.posaTitol('n', ''); assert.ok(p._html.includes('<b>Banda Blava - Mar Endins (Club Mix)</b>'));
    llegides.length = 0; await obre({ cancons }); await new Promise(ok => setTimeout(ok, 150));
    assert.deepEqual(llegides, ['q'], 'les que ja se saben no es tornen a llegir');
});

test('el títol nou es troba amb el cercador, surt al reproductor i s\'esborra amb la cançó', async () => {
    let sona = null;
    const { p, ui } = await obre({ cancons: [...CANCONS, ...['d', 'e', 'f'].map(x => can(x, 'Altra ' + x))], onPlayTrack: x => { sona = x.name; } });
    ui.perDJ.posaTitol('c', 'Rosella');
    p.cerca('rosella');
    assert.ok(p.fila('c') && !p.fila('a'));
    p.cerca('himne');
    assert.ok(p.fila('c'), 'i pel de sempre també');
    await p.prem('data-trk-lib-play', 'c');
    assert.equal(sona, 'Rosella');
    await p.esborra('data-trk-lib-del', 'c');
    assert.equal(desat.get('radioTracksNoms'), '{}');
});

// ---------- Les llistes, des del DJ ----------
test('el DJ veu totes les llistes, també les buides, i les soltes en el seu ordre', async () => {
    const { ui } = await obre({ cancons: [...TRES, can('z', 'Zeta - Solta')], llistes: [...LLISTA4(), llista('pl2', 'Buida', [])] });
    const g = ui.perDJ.grups();
    assert.deepEqual(g.map(x => x.id), ['totes', 'pl1', 'pl2']);
    assert.deepEqual(g[1].items.map(x => x.id), ['a', 'b', 'd']);
    assert.deepEqual(g[2].items, []);
    assert.equal(g[0].items.length, 4);
});

test('una llista feta des del DJ és a la Biblioteca, i s\'hi mouen cançons', async () => {
    const { ui } = await obre({ cancons: TRES, llistes: LLISTA4() });
    const id = ui.perDJ.llistes.crea('Sessió');
    assert.equal(JSON.parse(desat.get('radioTracksPlaylist'))[0].name, 'Sessió');
    ui.mouCanco('pl1', 'b', null, id);
    assert.deepEqual(ui.perDJ.grups().find(x => x.id === id).items.map(x => x.id), ['b']);
    assert.ok(Object.values(ui.perDJ.llistes.textos()).every(Boolean));
});

// ---------- Cues de Soulseek, canvi a font més ràpida i reintent fins a completar la llista ----------

test('pickFreshCandidate prioritza cues més curtes i reparteix les baixades entre diferents usuaris per no fer cua amb un mateix', () => {
    const mk = (username, filename, slotFree, queueLen, score = 85) => ({
        username, filename, title: '01 - Mar Endins', album: 'Disc', slotFree, queueLen, score, playable: true,
    });
    const nomesEnCua = [{
        peers: [
            mk('cua_llarga', 'Music\\Banda Blava\\01 - Mar Endins.flac', false, 35, 95),
            mk('cua_curta', 'Music\\Banda Blava\\01 - Mar Endins.mp3', false, 2, 80),
        ],
    }];
    assert.equal(
        Tracks.pickFreshCandidate(nomesEnCua, new Set(), { title: 'Mar Endins', artist: 'Banda Blava' }).best.username,
        'cua_curta'
    );

    const ambOcupat = [{
        peers: [
            mk('ja_ocupat', 'Music\\Banda Blava\\01 - Mar Endins.flac', true, 0, 95),
            mk('lliure_nou', 'Music\\Banda Blava\\01 - Mar Endins.mp3', true, 0, 82),
        ],
    }];
    const ocupats = new Map([['ja_ocupat', 1]]);
    assert.equal(
        Tracks.pickFreshCandidate(ambOcupat, new Set(), { title: 'Mar Endins', artist: 'Banda Blava' }, ocupats).best.username,
        'lliure_nou'
    );
});

test('una cançó en cua a Soulseek no surt «No encontrada»: si apareix una font sense cua hi salta, i si no, conserva el torn', async () => {
    let apareixLliure = false;
    const canceladesMotor = [];
    const encolades = [];
    let seq = 0;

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
        search: async () => ({ token: ++seq }),
        searchResults: async () => {
            const peers = [{
                username: 'peer_cua', filename: 'Music\\Banda Blava\\Mar Endins.flac', title: 'Mar Endins',
                size: 8e6, bitrate: 900, slotFree: false, queueLen: 9, playable: true, score: 80,
            }];
            if (apareixLliure) {
                peers.push({
                    username: 'peer_lliure', filename: 'Music\\Banda Blava\\Mar Endins.mp3', title: 'Mar Endins',
                    size: 6e6, bitrate: 320, slotFree: true, queueLen: 0, playable: true, score: 85,
                });
            }
            return { groups: [{ key: 'g1', title: 'Mar Endins', album: 'Disc', peerCount: peers.length, best: peers[0], peers }], totalRaw: peers.length };
        },
        enqueueDownload: async body => {
            const id = 'dl-' + (++seq);
            encolades.push({ id, ...body });
            const esCua = body.username === 'peer_cua';
            return { id, ...body, state: esCua ? 'queued' : 'downloading', queuePlace: esCua ? 9 : 0, downloaded: 0, progress: 0 };
        },
        cancelDownload: async ({ id }) => { canceladesMotor.push(id); },
    };

    globalThis.window = { Capacitor: { isNativePlatform: () => true, Plugins: { Tracks: motor } } };
    desat.set('radioTracksPlaylist', JSON.stringify([llista('pl1', 'Llista en Cua', [
        { title: 'Mar Endins', artist: 'Banda Blava', query: 'Banda Blava Mar Endins' },
    ])]));

    const p = pantalla();
    Tracks.createUI({
        onPlayTrack() {}, onStopTrack() {}, demanaDeezer: cami => deezer(cami),
        cercaCadaMs: 5, pollCercaMs: 5, cuaCanviMs: 25, reintentLlistaMs: 40, portadesCadaMs: 5, getLang: () => 'es', toast() {},
    }).mount(p);
    await espera();
    await p.prem('data-trk-tab', 'library');
    await p.prem('data-trk-pl-all', 'pl1');
    for (let i = 0; i < 30 && encolades.length < 1; i++) await pausa(10);
    assert.equal(encolades[0].username, 'peer_cua');

    await p.prem('data-trk-tab', 'transfers');
    assert.ok(p.innerHTML.includes('En cola #9'), 'mostra el lloc a la cua i no «No encontrada»');
    assert.ok(!p.innerHTML.includes('No encontrada'));

    // Mentre no hi ha ningú millor, conserva el seu lloc a peer_cua sense cancel·lar-lo
    await pausa(60);
    assert.equal(encolades.length, 1);
    assert.deepEqual(canceladesMotor, []);

    // Ara es connecta peer_lliure amb slot lliure -> canvia sol de font i cancel·la la cua antiga!
    apareixLliure = true;
    for (let i = 0; i < 40 && encolades.length < 2; i++) await pausa(15);
    assert.equal(encolades.length, 2);
    assert.equal(encolades[1].username, 'peer_lliure');
    assert.deepEqual(canceladesMotor, [encolades[0].id]);
});

test('baixar una llista va reintentant les que fallen o no hi eren fins a tenir tota la llista completa', async () => {
    let ronda = 0;
    const completades = [];
    let seq = 0;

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
            // «Nit Clara» no té cap usuari connectat a l'inici; apareix quan avança el reintent!
            if (q.includes('nit') && ronda < 2) return { groups: [], totalRaw: 0 };
            const title = q.includes('mar') ? 'Mar Endins' : 'Nit Clara';
            const peer = {
                username: 'veina_' + ronda,
                filename: `Music\\Banda Blava\\${title}.mp3`,
                title, size: 5e6, bitrate: 320, slotFree: true, queueLen: 0, playable: true, score: 88,
            };
            return { groups: [{ key: 'g' + token, title, album: 'Disc', peerCount: 1, best: peer, peers: [peer] }], totalRaw: 1 };
        },
        enqueueDownload: async body => {
            const id = 'dl-' + (++seq);
            const item = { id, title: 'Banda Blava - ' + body.filename.split('\\').pop().replace('.mp3', ''), album: 'Disc', username: body.username, filename: body.filename, size: body.size, bitrate: body.bitrate };
            setTimeout(() => {
                motor.items.push(item);
                completades.push(item.title);
                motor.avisa('download', { id, ...body, state: 'completed', downloaded: body.size, progress: 1 });
                motor.avisa('library', [...motor.items]);
            }, 10);
            return { id, ...body, state: 'downloading', downloaded: 0, progress: 0 };
        },
    };

    const timerRonda = setInterval(() => { ronda++; }, 45);
    try {
        globalThis.window = { Capacitor: { isNativePlatform: () => true, Plugins: { Tracks: motor } } };
        desat.set('radioTracksPlaylist', JSON.stringify([llista('pl1', 'Fins al Final', [
            { title: 'Mar Endins', artist: 'Banda Blava', query: 'Banda Blava Mar Endins' },
            { title: 'Nit Clara', artist: 'Banda Blava', query: 'Banda Blava Nit Clara' },
        ])]));

        const p = pantalla();
        Tracks.createUI({
            onPlayTrack() {}, onStopTrack() {}, demanaDeezer: cami => deezer(cami),
            cercaCadaMs: 5, pollCercaMs: 5, reintentLlistaMs: 30, portadesCadaMs: 5, getLang: () => 'ca', toast() {},
        }).mount(p);
        await espera();
        await p.prem('data-trk-tab', 'library');
        await p.prem('data-trk-pl-all', 'pl1');

        for (let i = 0; i < 60 && motor.items.length < 2; i++) await pausa(20);
        assert.equal(motor.items.length, 2, 'acaba descarregant tota la llista sola: ' + JSON.stringify(completades));
        await p.prem('data-trk-tab', 'transfers');
        assert.ok(!p.innerHTML.includes('Fins al Final'), 'quan ja hi és sencera, marxa de Descàrregues');
    } finally {
        clearInterval(timerRonda);
    }
});

test('en obrir una carpeta, les seves portades arriben soles: primer les que es veuen, i també sense haver entrat mai a la Biblioteca', async () => {
    const T = carpetaChrome('Trance', ['Banda Blava - Mar Endins.mp3', 'Cor del Poble - Himne.mp3', 'Grup Vell - Zenit.mp3']), { carpeta } = ambCarpetes(() => T.arrel);
    const demanades = [], arriben = [];
    const demanaDeezer = async cami => {
        const q = decodeURIComponent(cami.split('q=')[1]); demanades.push(q);
        return { data: [pista('Zenit', 'Grup Vell', 'https://i.example/zenit.jpg'), pista('Himne', 'Cor del Poble', 'https://i.example/himne.jpg'), pista('Mar Endins', 'Banda Blava', 'https://i.example/mar.jpg')].filter(x => q.includes(x.title)) };
    };
    globalThis.window = {};
    // Només el DJ: la pestanya de la Biblioteca no s'ha obert, i per això no hi ha cap `mount`
    const ui = Tracks.createUI({ carpeta, demanaDeezer, demanaItunes: async () => ({ results: [] }), portadesCadaMs: 5, onPortada: (id, url) => arriben.push([id, url]), getLang: () => 'ca', toast() {} });
    const { k } = await carpeta.tria(); await carpeta.posa(k);
    ui.perDJ.mira(['carpeta:Grup Vell - Zenit.mp3']);
    await pausa(400);
    assert.match(demanades[0], /Zenit/, 'la que es veu, primer');
    assert.equal(demanades.length, 3, 'i cadascuna, un sol cop');
    assert.deepEqual(arriben.map(x => x[1]).sort(), ['https://i.example/himne.jpg', 'https://i.example/mar.jpg', 'https://i.example/zenit.jpg']);
    assert.equal(ui.perDJ.imatge('carpeta:Cor del Poble - Himne.mp3'), 'https://i.example/himne.jpg');
    // I a la Biblioteca, a la fila de cada una
    const { p } = await obre({ cancons: [], llistes: [], carpeta, demanaDeezer });
    if (!p.te('data-trk-lib-play', 'carpeta:Grup Vell - Zenit.mp3')) await p.prem('data-trk-lib-toggle', 'dir:');
    assert.ok(p._html.includes('src="https://i.example/zenit.jpg"'));
});

test('si falla la lectura, no culpa els filtres i Retorn recupera la cerca', async () => {
    const { p, motor } = await obreCerca();
    const bo = motor.searchResults;
    motor.searchResults = async () => { throw new Error('Connection closed'); };
    await p.escriu('nit clara');
    await p.retorn();
    await pausa(6800);
    assert.ok(p._html.includes(t.errorCerca));
    assert.ok(!p._html.includes(t.noFilterMatches));
    motor.searchResults = bo;
    await p.retorn();
    await pausa(800);
    assert.ok(p._html.includes('Trobada') && !p._html.includes(t.errorCerca));
    await p.escriu('');
});

// ---------- Les llistes a mitges continuen soles, també l'altre dia ----------
const MITGES = () => [llista('pl1', 'Estiu al Port', ['Mar Endins', 'Nit Clara', 'Port Vell'].map(title => ({ title, artist: 'Banda Blava' }))), llista('pl2', 'Hivern', [{ title: 'Neu', artist: 'Ningú' }])];
/** Un motor on no es troba mai res: apunta què s'hi ha buscat. */
const buscador = async mes => {
    const x = await obre({ cancons: [CANCONS[0]], cercaCadaMs: 0, pollCercaMs: 1, reintentLlistaMs: 60000, ...mes }), buscades = [];
    x.motor.search = async ({ query }) => { const token = buscades.push(query); await pausa(40); return { token }; };
    x.motor.searchResults = async () => ({ groups: [], totalRaw: 0 });
    return { ...x, buscades };
};
const fins = async b => { for (let i = 0; i < 300 && !b(); i++) await pausa(20); };

test('a Descàrregues, una llista que s\'ha quedat a mitges es torna a provar amb un toc, i mentre espera es pot cancel·lar', async () => {
    const { p, buscades } = await buscador({ llistes: MITGES() });
    await p.prem('data-trk-tab', 'transfers');
    assert.ok(p.te('data-trk-pl-torna', 'pl1') && p.te('data-trk-menu', 'pendents|pl1'));
    p.prem('data-trk-pl-torna', 'pl1'); await espera();
    assert.ok(!p.te('data-trk-pl-torna', 'pl1'), 'mentre baixa, no cal');
    await fins(() => p.te('data-trk-pl-torna', 'pl1'));
    assert.ok(buscades.some(q => /Nit Clara/.test(q)) && !buscades.some(q => /Mar Endins|Neu/.test(q)), 'només les que falten d\'aquesta: ' + buscades);
    assert.ok(p.innerHTML.includes(t.llistaSola) && p.te('data-trk-pl-cancel', 'pl1'), 'espera la passada següent');
    await p.prem('data-trk-pl-cancel', 'pl1');
    assert.ok(!p.innerHTML.includes(t.llistaSola) && p.te('data-trk-menu', 'pendents|pl1') && p.te('data-trk-pl-torna', 'pl1'));
});

test('en tornar a obrir l\'app continua sola la llista demanada, però no la que no, ni el que s\'ha cancel·lat a mà', async () => {
    const un = await buscador({ llistes: MITGES() });
    await un.p.prem('data-trk-tab', 'transfers');
    un.p.prem('data-trk-pl-torna', 'pl1'); await espera();
    await fins(() => un.p.te('data-trk-sp-cancel', 'pl1:2'));
    await un.p.prem('data-trk-sp-cancel', 'pl1:2');
    await fins(() => un.p.te('data-trk-pl-torna', 'pl1'));
    const dos = await buscador({ reintentLlistaMs: 20 });
    await fins(() => dos.buscades.length > 2);
    assert.ok(dos.buscades.some(q => /Nit Clara/.test(q)), 'continua sola');
    assert.ok(!dos.buscades.some(q => /Port Vell|Neu|Mar Endins/.test(q)), 'i res més: ' + dos.buscades);
    await dos.p.prem('data-trk-tab', 'transfers');
    await fins(() => dos.p.te('data-trk-pl-cancel', 'pl1'));
    await dos.p.prem('data-trk-pl-cancel', 'pl1');
    const tres = await buscador({ reintentLlistaMs: 20 });
    await pausa(200);
    assert.deepEqual(tres.buscades, [], 'cancel·lada, no torna');
});

test('si en obrir l\'app el disc de les cançons no hi és, no es torna a baixar tot', async () => {
    const un = await buscador({ llistes: MITGES() });
    await un.p.prem('data-trk-tab', 'transfers');
    un.p.prem('data-trk-pl-torna', 'pl1'); await espera();
    await fins(() => un.p.te('data-trk-pl-torna', 'pl1'));
    const desada = JSON.parse(desat.get('radioTracksPlaylist'));
    desada[0].tracks[0].dlId = 'a'; desat.set('radioTracksPlaylist', JSON.stringify(desada));
    const { buscades } = await buscador({ cancons: [], reintentLlistaMs: 20 });
    await pausa(200);
    assert.deepEqual(buscades, []);
});

test('el que el motor ha continuat baixant amb la pàgina tancada no es demana un altre cop', async () => {
    const un = await buscador({ llistes: MITGES() });
    await un.p.prem('data-trk-tab', 'transfers');
    un.p.prem('data-trk-pl-torna', 'pl1'); await espera();
    await fins(() => un.p.te('data-trk-pl-torna', 'pl1'));
    const viva = { id: 'v', title: 'Banda Blava - Nit Clara', filename: 'Banda Blava - Nit Clara.mp3', state: 'downloading', progress: .4, downloaded: 4, size: 9 };
    const { p, buscades } = await buscador({ reintentLlistaMs: 20, baixades: [viva] });
    await fins(() => buscades.length > 1);
    assert.ok(buscades.some(q => /Port Vell/.test(q)) && !buscades.some(q => /Nit Clara/.test(q)), buscades.join(' · '));
});

test('Beatport a la lupa: importa la llista original i les portades sense cercar àudio', async () => {
    const { p, cerques } = await obreCerca(), peticions = [];
    const base = 'https://geo-media.beatport.com/image_size/';
    window.Capacitor.Plugins.CapacitorHttp = { get: async ({ url }) => {
        peticions.push(url);
        return { status: 200, url, data: '<main><img alt="Nit" src="' + base + '500x500/nit.jpg"><img src="' + base + '95x95/sol.jpg"><a href="/es/track/sol/22">Sol <span>Club Mix</span></a><a href="/es/artist/ona/1">Ona</a><div>5:17</div></main>' };
    } };
    await p.escriu('https://www.beatport.com/es/chart/nit/7');
    await pausa(750);
    assert.deepEqual(peticions, ['https://www.beatport.com/chart/nit/7']);
    assert.ok(p._html.includes('Sol (Club Mix)') && !p._html.includes(t.bpVia));
    await p.prem('data-trk-enllac-afegeix', '1');
    const pl = JSON.parse(desat.get('radioTracksPlaylist'))[0];
    assert.deepEqual([pl.name, pl.cover, pl.url, pl.tracks[0].cover], ['Nit', base + '500x500/nit.jpg', peticions[0], base + '500x500/sol.jpg']);
    assert.deepEqual(cerques, []);
});

test('Beatport a la lupa: el Top 100, que no es deixa llegir, surt sol i amb la data de la còpia', async () => {
    const { p } = await obreCerca(), abans = deezer, preguntes = [];
    window.Capacitor.Plugins.CapacitorHttp = { get: async ({ url }) => ({ status: 403, url, data: '' }) };
    deezer = async cami => {
        if (!cami.startsWith('search/playlist')) return /\/tracks/.test(cami) ? { data: cami.startsWith('playlist/8/') ? [{ title: 'Sol', artist: { name: 'Ona' }, duration: 200, album: {} }, { title: 'Nit', artist: { name: 'Pi' }, duration: 200, album: {} }] : [] } : { title: 'Beatport Top 100     (Daily updated)' };
        preguntes.push(cami);
        return { data: [{ id: 7, title: 'Beatport Top 100', nb_tracks: 99, mod_date: '2026-10-17 02:39:30' }, ...(/daily/.test(cami) ? [{ id: 8, title: 'Beatport Top 100     (Daily updated)', nb_tracks: 99, mod_date: '2026-12-29 10:00:00' }] : [])] };
    };
    try {
        await p.escriu('https://www.beatport.com/es/top-100');
        await pausa(750);
        assert.equal(preguntes.length, 3);
        assert.ok(!p.te('data-trk-copia-enganxa', '1'), 'no demana de copiar res');
        assert.ok(p._html.includes('Beatport Top 100<') && p._html.includes(t.bpVia + ' (29-12-2026)') && p._html.includes('Sol'));
        await p.prem('data-trk-enllac-afegeix', '1');
        const pl = JSON.parse(desat.get('radioTracksPlaylist'))[0];
        assert.deepEqual([pl.name, pl.url, pl.tracks.length], ['Beatport Top 100', 'https://www.beatport.com/top-100', 2]);
    } finally { deezer = abans; }
});

test('mentre una llista baixa, a la Biblioteca hi ha la fletxa que cau on hi havia el botó', async () => {
    const { p, motor } = await obre({ cancons: CANCONS, llistes: LLISTES });
    motor.search = () => new Promise(() => {});
    assert.ok(p.te('data-trk-pl-all', 'pl1') && !p._html.includes('baixant-ara'));
    p.prem('data-trk-pl-all', 'pl1'); await espera();
    assert.ok(!p.te('data-trk-pl-all', 'pl1') && p._html.includes('class="baixant-ara espera"'));
});

test('dues entrades de la mateixa cançó en una llista no fan dir que en falta una', async () => {
    const nit = { title: 'Nit Clara', artist: 'Banda Blava' };
    const { p } = await obre({ cancons: CANCONS, llistes: [llista('pl1', 'Estiu', [nit, { ...nit }])] });
    assert.ok(!p._html.includes(t.libOf.replace('{n}', 1).replace('{total}', 2)) && !p.te('data-trk-pl-all', 'pl1'));
});

test('la cançó esborrada a mà surt de totes les llistes: no torna a faltar; la que ja faltava, sí', async () => {
    const altra = llista('pl2', 'Compartida', [{ title: 'Nit Clara', artist: 'Banda Blava' }, { title: 'Mar Endins', artist: 'Banda Blava' }]);
    const { p } = await obre({ cancons: CANCONS, llistes: [...LLISTES, altra] });
    const id = CANCONS.find(x => /Nit Clara/.test(x.title + x.filename)).id;
    const noms = () => JSON.parse(desat.get('radioTracksPlaylist')).map(x => x.tracks.map(y => y.title));
    const abans = noms();
    await p.prem('data-trk-lib-toggle', 'pl1');
    await p.obreMenu('data-trk-lib-del', id);
    await p.prem('data-trk-lib-del', id);
    assert.ok(p._html.includes(Tracks.esc(t.esbSurt)), 'i es diu abans');
    rellotge += 1000;
    await p.prem('data-trk-lib-del', id);
    assert.deepEqual(noms(), abans.map(x => x.filter(y => y !== 'Nit Clara')));
    assert.ok(p._html.includes(t.libOf.replace('{n}', 1).replace('{total}', 2)), 'la que no s\'havia baixat mai encara hi falta');
    assert.ok(!p.te('data-trk-pl-all', 'pl2'), 'l\'altra llista és sencera');
});

test('amb una versió molt concreta surten totes les d\'aquella cançó, i la demanada, la primera', async () => {
    const r = (x, q) => Tracks.quantLliga(typeof x === 'string' ? { title: x } : x, q), q = 'Banda Blava - Mar Endins (banda blava club edit)';
    assert.equal(r('Banda Blava - Mar Endins (Banda Blava Club Edit)', q), 2);
    for (const x of ['Banda Blava - Mar Endins', 'Banda Blava - Mar Endins (Original Mix)', { title: '01-mar endins', filename: 'Musica\\Banda Blava\\01-mar endins.mp3' }]) assert.equal(r(x, q), 1, JSON.stringify(x));
    for (const x of ['Banda Blava - Nit Clara', 'Cor del Poble - Mar Endins']) assert.equal(r(x, q), 0, x);
    assert.equal(r('Banda Blava - Mar Endins', 'banda blava mar endins extended mix'), 1, 'també sense parèntesis');
    assert.equal(r('Banda Blava - Mar Endins', 'mar endins [Altre Remix]'), 1);
    assert.equal(r('Banda Blava - Mar Endins', 'club mix'), 0, 'una versió sola no les ensenya totes');
    assert.equal(r('Banda Blava - Mar Endins', '(club mix)'), 0);
    const { p } = await obre({ cancons: [...['e', 'f', 'g', 'h'].map(x => can(x, 'Altra ' + x)), can('n', 'Banda Blava - Nit Clara'), can('u', 'Banda Blava - Mar Endins'), can('d', 'Banda Blava - Mar Endins (Banda Blava Club Edit)')] });
    p.cerca(q);
    assert.ok(p.fila('u') && p.fila('d') && !p.fila('n'));
    assert.ok(p._html.indexOf('data-fila="d"') < p._html.indexOf('data-fila="u"'), 'la demanada, davant');
});

test('Soulseek cerca directa (regles 1-5): normalitza amb o sense parèntesis, busca base+versió, lliga carpeta+arxiu, desempata peers i és estricta en mescles genèriques', async () => {
    for (const q of [
        'Chicane - Saltwater (chicane club edit)',
        'Chicane - Saltwater chicane club edit',
        'Chicane - Saltwater [chicane club edit]',
        'CHICANE_-_SALTWATER_(CHICANE_CLUB_EDIT)',
    ]) {
        const a = Tracks.analitzaCerca(q);
        assert.equal(a.consulta, 'chicane saltwater', q);
        assert.equal(a.extra, 'chicane saltwater club edit', q);
        assert.equal(a.teVersio, true, q);
        assert.equal(a.esGenerica, false, q);
    }

    const { p, motor, cerques } = await obreCerca();
    const peer = (username, filename, { bitrate = 320, lossless = false, slotFree = true, queueLen = 0 } = {}) => ({
        username,
        filename,
        title: filename.split('\\').pop().replace(/\.\w+$/, ''),
        album: filename.split('\\').slice(-2, -1)[0] || '',
        ext: lossless ? 'flac' : 'mp3',
        lossless,
        playable: true,
        size: lossless ? 32e6 : 10e6,
        bitrate,
        slotFree,
        queueLen,
    });
    const perToken = new Map();
    motor.search = async ({ query }) => {
        cerques.push(query);
        const token = cerques.length;
        perToken.set(token, query);
        return { token };
    };
    motor.searchResults = async ({ token }) => {
        const q = perToken.get(token) || '';
        if (q === 'chicane saltwater') {
            const pOrig = peer('u_folder_flac', 'Music\\Chicane\\01-saltwater.flac', { bitrate: 960, lossless: true, slotFree: true, queueLen: 0 });
            const pTomski = peer('u_tomski_320', 'Shared\\Chicane - Saltwater (Tomski Remix).mp3', { bitrate: 320, slotFree: true, queueLen: 0 });
            const pQueued = peer('u_orig_cua', 'Shared\\Chicane - Saltwater (Original Mix).flac', { bitrate: 950, lossless: true, slotFree: false, queueLen: 11 });
            const pAltra = peer('u_offshore', 'Music\\Chicane\\03-offshore.flac', { bitrate: 980, lossless: true, slotFree: true, queueLen: 0 });
            return {
                totalRaw: 4,
                groups: [
                    { key: 'g_off', title: pAltra.title, album: pAltra.album, best: pAltra, peers: [pAltra], peerCount: 1 },
                    { key: 'g_cua', title: pQueued.title, album: pQueued.album, best: pQueued, peers: [pQueued], peerCount: 1 },
                    { key: 'g_tom', title: pTomski.title, album: pTomski.album, best: pTomski, peers: [pTomski], peerCount: 1 },
                    { key: 'g_fld', title: pOrig.title, album: pOrig.album, best: pOrig, peers: [pOrig], peerCount: 1 },
                ],
            };
        }
        if (q === 'chicane saltwater club edit') {
            const pClubCua = peer('u_club_cua', 'Shared\\Chicane - Saltwater (Chicane Club Edit).flac', { bitrate: 980, lossless: true, slotFree: false, queueLen: 7 });
            const pClubFree = peer('u_club_lliure', 'Music\\Chicane\\02-saltwater (chicane club edit).mp3', { bitrate: 320, slotFree: true, queueLen: 0 });
            return {
                totalRaw: 2,
                groups: [
                    { key: 'g_club', title: pClubCua.title, album: pClubCua.album, best: pClubCua, peers: [pClubCua, pClubFree], peerCount: 2 },
                ],
            };
        }
        if (q === 'club mix') {
            const pClubMix = peer('u_cm', 'Music\\House\\Anthem (Club Mix).flac', { bitrate: 950, lossless: true });
            const pNo = peer('u_no', 'Music\\Nightclub\\Mixtape.mp3', { bitrate: 320 });
            return {
                totalRaw: 2,
                groups: [
                    { key: 'g_no', title: pNo.title, album: pNo.album, best: pNo, peers: [pNo], peerCount: 1 },
                    { key: 'g_cm', title: pClubMix.title, album: pClubMix.album, best: pClubMix, peers: [pClubMix], peerCount: 1 },
                ],
            };
        }
        return { totalRaw: 0, groups: [] };
    };

    // Tant amb parèntesis com sense parèntesis: llança la base + l'específica normalitzades, reuneix tots els peers i ordena
    await p.escriu('Chicane - Saltwater chicane club edit');
    await p.retorn();
    await pausa(650);
    assert.deepEqual(cerques, ['chicane saltwater', 'chicane saltwater club edit']);
    const filesOrdre = [...p._html.matchAll(/data-fila="(g_[^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(filesOrdre, ['g_club', 'g_fld', 'g_tom', 'g_cua'], 'versió exacta davant, després resta de versions per slot -> qualitat -> cua, i sense 03-offshore');
    assert.ok(p._html.indexOf('u_club_lliure') < p._html.indexOf('g_fld'), 'dins la versió exacta mana el peer amb slot lliure');

    // Regla 5: cerca genèrica («(club mix)») sense expansió ni falsos positius
    cerques.length = 0;
    await p.escriu('(club mix)');
    await p.retorn();
    await pausa(650);
    assert.deepEqual(cerques, ['club mix']);
    const filesClub = [...p._html.matchAll(/data-fila="(g_[^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(filesClub, ['g_cm']);
});
