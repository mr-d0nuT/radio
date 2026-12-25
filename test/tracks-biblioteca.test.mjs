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
        async importa(url) {
            quadre.value = url;
            await formulari.onsubmit({ preventDefault() {} });
            await espera();
        },
        cerca: value => cercador.oninput({ target: { value, selectionStart: value.length } }),
        _html: '',
        classList: { contains: () => false },
        get innerHTML() { return p._html; },
        set innerHTML(v) { p._html = v; botons = new Map(); },
        // Només el cercador de la Biblioteca: la resta de camps no fan falta aquí
        querySelector: sel => (p._html.includes('id="trk-sp-form"') && { '#trk-sp-form': formulari, '#trk-sp-url': quadre }[sel]) || (sel === '#trk-lib-filter' && p._html.includes('id="trk-lib-filter"') ? cercador : null),
        querySelectorAll(sel) {
            const attr = /^\[(data-[a-z-]+)\]$/.exec(sel)?.[1];
            if (!attr) return [];
            const clau = attr.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
            const els = [...p._html.matchAll(new RegExp(` ${attr}="([^"]*)"`, 'g'))]
                .map(m => ({ dataset: { [clau]: m[1] }, style: {} }));
            botons.set(attr, els);
            return els;
        },
        async prem(attr, valor) {
            const el = (botons.get(attr) || []).find(e => e.dataset[Object.keys(e.dataset)[0]] === valor);
            assert.ok(el, `hi ha d'haver un botó ${attr}="${valor}"`);
            await el.onclick({ stopPropagation() {}, preventDefault() {}, target: null });
            await espera();
        },
        /** Esborrar: el primer toc arma el botó i el segon confirma. */
        async esborra(attr, valor) {
            await p.prem(attr, valor);
            rellotge += 1000;
            await p.prem(attr, valor);
        },
        te: (attr, valor) => p._html.includes(` ${attr}="${valor}"`),
    };
    return p;
}

let desat, esborrades, aturades, represes, engegades, rellotge = 1e6;
Date.now = () => rellotge;
beforeEach(() => {
    represes = [];
    engegades = [];
    desat = new Map();
    esborrades = [];
    aturades = 0;
    globalThis.localStorage = {
        getItem: k => desat.get(k) ?? null, setItem: (k, v) => desat.set(k, String(v)), removeItem: k => desat.delete(k),
    };
    globalThis.location = { href: 'https://radio.example/', origin: 'https://radio.example', search: '' };
});

async function obre({ cancons, llistes, falla = new Set() }) {
    const motor = {
        items: [...cancons],
        avisa: () => {},
        status: async () => ({ status: 'connected' }),
        config: async () => ({}),
        downloads: async () => ({ downloads: [] }),
        library: async () => ({ items: [...motor.items] }),
        wishlist: async () => ({ wishlist: [] }),
        friends: async () => ({ friends: [] }),
        addListener: (_, fn) => { motor.avisa = (event, data) => fn({ event, data }); },
        deleteLibrary: async ({ id }) => {
            if (falla.has(id)) throw new Error('no es pot');
            esborrades.push(id);
            motor.items = motor.items.filter(x => x.id !== id);
        },
    };
    globalThis.window = { Capacitor: { isNativePlatform: () => true, Plugins: { Tracks: motor } } };
    if (llistes) desat.set('radioTracksPlaylist', JSON.stringify(llistes));
    const p = pantalla();
    const ui = Tracks.createUI({ onPlayTrack(x) { engegades.push(x.stationuuid); }, onStopTrack() { aturades++; },
        onResumeTrack(id) { represes.push(id); return true; }, getLang: () => 'ca', toast() {} });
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

test('la llista hi surt amb títol i logo, plegada, i es desplega amb les seves cançons', async () => {
    const { p } = await obre({ cancons: CANCONS, llistes: LLISTES });
    assert.ok(p.innerHTML.includes('Estiu al Port'));
    assert.ok(p.innerHTML.includes('src="https://portades.example/pl1.jpg"'));
    assert.ok(!p.te('data-trk-lib-del', 'a'), 'plegada no ensenya les cançons');
    assert.ok(p.te('data-trk-lib-del', 'c'), 'les soltes es veuen sempre');
    await p.prem('data-trk-lib-toggle', 'pl1');
    assert.ok(p.te('data-trk-lib-del', 'a') && p.te('data-trk-lib-del', 'b'));
    await p.prem('data-trk-lib-toggle', 'pl1');
    assert.ok(!p.te('data-trk-lib-del', 'a'));
});

test('sense cap llista, la Biblioteca queda com sempre', async () => {
    const { p } = await obre({ cancons: CANCONS });
    for (const x of ['a', 'b', 'c']) assert.ok(p.te('data-trk-lib-del', x));
    assert.ok(!p.innerHTML.includes(t.libLoose));
});

test('en buscar una cançó, la seva llista s\'obre sola; en buscar la llista, no', async () => {
    const farcit = ['d', 'e', 'f'].map(x => can(x, 'Altra ' + x));
    const una = llista('pl9', 'Una de Sola', [{ title: 'Himne', artist: 'Cor del Poble' }]);
    const { p } = await obre({ cancons: [...CANCONS, ...farcit], llistes: [...LLISTES, una] });
    p.cerca('himne');
    assert.ok(p.te('data-trk-lib-del', 'c'));
    assert.ok(!p.innerHTML.includes('Estiu al Port') && !p.te('data-trk-lib-del', 'd'));
    p.cerca('estiu');
    assert.ok(p.te('data-trk-lib-toggle', 'pl1') && !p.te('data-trk-lib-del', 'a'));
});

test('esborrar una cançó només treu aquella', async () => {
    const { p } = await obre({ cancons: CANCONS, llistes: LLISTES });
    await p.prem('data-trk-lib-toggle', 'pl1');
    await p.prem('data-trk-lib-del', 'a');
    assert.deepEqual(esborrades, [], 'el primer toc no esborra');
    rellotge += 1000;
    await p.prem('data-trk-lib-del', 'a');
    assert.deepEqual(esborrades, ['a']);
    assert.ok(!p.te('data-trk-lib-del', 'a') && p.te('data-trk-lib-del', 'b'));
});

test('esborrar la llista ho pregunta abans, i deixa en pau les altres cançons', async () => {
    const { p } = await obre({ cancons: CANCONS, llistes: LLISTES });
    await p.prem('data-trk-lib-del-list', 'pl1');
    assert.deepEqual(esborrades, [], 'el primer toc només pregunta');
    assert.ok(p.innerHTML.includes(Tracks.esc(t.libAsk.replace('{n}', 2))), 'i diu quantes n\'hi ha');
    rellotge += 1000;
    await p.prem('data-trk-lib-del-list', 'pl1');
    assert.deepEqual(esborrades, ['a', 'b']);
    assert.ok(!p.innerHTML.includes('Estiu al Port'), 'ja no hi és a la Biblioteca');
    assert.ok(p.te('data-trk-lib-del', 'c'));
    await p.prem('data-trk-tab', 'transfers');
    assert.ok(!p.innerHTML.includes('Estiu al Port'), 'ni a Descàrregues: la llista també s\'ha esborrat');
});

test('abans d\'esborrar una llista avisa de les cançons que també són en una altra', async () => {
    const altra = llista('pl2', 'Compartida', [{ title: 'Nit Clara', artist: 'Banda Blava' }]);
    const { p } = await obre({ cancons: CANCONS, llistes: [...LLISTES, altra] });
    await p.prem('data-trk-lib-del-list', 'pl1');
    assert.ok(p.innerHTML.includes(t.libShared.replace('{n}', 1)));
});

test('si una no es pot esborrar, es queda a la llista i les altres se\'n van', async () => {
    const { p } = await obre({ cancons: CANCONS, llistes: LLISTES, falla: new Set(['a']) });
    await p.prem('data-trk-lib-toggle', 'pl1');
    await p.esborra('data-trk-lib-del-list', 'pl1');
    assert.ok(p.te('data-trk-lib-del', 'a') && !p.te('data-trk-lib-del', 'b'));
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
    for (const x of ['data-trk-lib-order', 'data-trk-lib-shuffle', 'data-trk-pl-all', 'data-trk-lib-del-list']) assert.ok(p.te(x, 'pl1'), x);
    assert.ok(p.innerHTML.includes(t.libOf.replace('{n}', 0).replace('{total}', 3)));
    await p.prem('data-trk-lib-del-list', 'pl1');
    assert.ok(p.innerHTML.includes('Estiu al Port'), 'el primer toc només pregunta');
    rellotge += 1000;
    await p.prem('data-trk-lib-del-list', 'pl1');
    assert.ok(!p.innerHTML.includes('Estiu al Port'));
});

test('a Descàrregues no hi ha cap icona: només el progrés, i tocant la fila sona', async () => {
    const { p, motor } = await obreBaixades({ cancons: CANCONS.slice(0, 1), llistes: LLISTES });
    for (const [id, state] of [['s1', 'downloading'], ['s2', 'failed'], ['s3', 'queued'], ['s4', 'cancelled']])
        motor.avisa('download', { id, title: 'Solta ' + id, filename: id + '.mp3', username: 'veina', size: 8e6, state, downloaded: 1e6, progress: .1 });
    await new Promise(r => setTimeout(r, 120));
    const dins = p.innerHTML.slice(p.innerHTML.indexOf('data-fila="transfers"'));
    assert.ok(dins.includes('Solta s1') && dins.includes('Solta s2') && dins.includes('Solta s3') && !dins.includes('Solta s4'));
    assert.ok(!/<svg|btn-led|[▾▸♪✓✗↓🔍🔀]/u.test(dins));
    assert.ok(p.te('data-trk-retry', 's2') && dins.includes(Tracks.esc(t.tapRetry)));
    await p.prem('data-trk-stream', 's1');
    assert.deepEqual(engegades, ['trk-s1']);
});

test('«següent» al cotxe passa de cançó dins la llista, i fora de Spoty no hi fa res', async () => {
    const { p, ui } = await obre({ cancons: CANCONS, llistes: LLISTES });
    assert.equal(ui.saltaCua(EN('a'), 1), false, 'sense llista en marxa');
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

test('ja no hi ha pestanya Llistes: s\'importa sota el cercador i les cançons surten a Descàrregues', async () => {
    const { p, motor } = await obre({ cancons: [] });
    assert.ok(!p.te('data-trk-tab', 'spotify'));
    await p.prem('data-trk-tab', 'search');
    const html = p.innerHTML;
    assert.ok(html.indexOf('id="trk-search-form"') < html.indexOf('id="trk-sp-form"'), 'sota el quadre de cerca');
    motor.spotifyParse = async () => ({ name: 'Estiu al Port', tracks: LLISTES[0].tracks });
    await p.importa('https://open.spotify.com/playlist/37i9dQZF1DX0000000000x');
    assert.ok(p.innerHTML.includes('Estiu al Port') && p.innerHTML.includes(' data-trk-lib-order="'), 'a la Biblioteca, amb els botons');
    await p.prem('data-trk-tab', 'transfers');
    assert.ok(p.te('data-trk-sp-play', p.innerHTML.match(/data-trk-sp-play="([^"]+:0)"/)?.[1]), 'és a Descàrregues, amb les cançons');
    assert.ok(!p.innerHTML.includes('id="trk-sp-form"'));
});

test('si la importació falla, l\'error surt al mateix lloc', async () => {
    const { p, motor } = await obre({ cancons: [] });
    await p.prem('data-trk-tab', 'search');
    motor.spotifyParse = async () => { throw new Error('llista privada'); };
    await p.importa('https://open.spotify.com/playlist/37i9dQZF1DX0000000000x');
    assert.ok(p.innerHTML.includes('llista privada') && p.innerHTML.includes('id="trk-sp-form"'));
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
