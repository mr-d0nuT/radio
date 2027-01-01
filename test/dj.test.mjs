// DJ: la pantalla dels plats i com conviu amb la resta de l'app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { creaMemoria, triaSeguent, aCegues, filtra, TEXTOS, llegeixCanco, creaBucle, htmlHW, htmlBuida, senseRes } = createRequire(import.meta.url)('../dj.js');
const Taules = createRequire(import.meta.url)('../dj-skins.js');
const llegeix = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const html = llegeix('index.html');
const L = ['a', 'b', 'c', 'd'].map(id => ({ id, titol: 'Cançó ' + id, sub: 'Màquina' }));

test('la següent és la que ve a la llista, sense repetir ni posar la que ja sona', () => {
    const posades = new Set(['a']);
    assert.equal(triaSeguent(L, 'a', ['a'], posades).id, 'b');
    assert.equal(triaSeguent(L, 'a', ['a', 'b'], posades).id, 'c');
    posades.add('b').add('c').add('d');
    assert.equal(triaSeguent(L, 'd', ['c', 'd'], posades).id, 'a', 'quan han sonat totes, torna a començar');
    assert.equal(triaSeguent(L.slice(0, 1), 'a', ['a'], new Set()), null);
    assert.equal(triaSeguent([], '', [], new Set()), null);
});

test('AUTO: entre les que vindrien, passa al davant la que lliga amb el tempo que sona', () => {
    const vist = { b: 90, c: 139, d: 140 }, bpmDe = id => vist[id];
    assert.equal(triaSeguent(L, 'a', ['a'], new Set(['a']), 140, bpmDe).id, 'c', 'la de 90 espera; entre 139 i 140, mana la llista');
    assert.equal(triaSeguent(L, 'a', ['a'], new Set(['a', 'c', 'd']), 140, bpmDe).id, 'b', 'si només queda ella, li toca');
    assert.equal(triaSeguent(L, 'a', ['a'], new Set(['a']), 140, () => 0).id, 'b', 'si no se\'n sap el tempo, l\'ordre de la llista');
    assert.equal(triaSeguent(L, 'a', ['a'], new Set(['a']), 140, id => ({ b: 70 })[id]).id, 'b', '70 i 140 van junts');
});

test('la cerca no mira accents, apòstrofs, l\'ordre de les paraules ni afegits com «Remastered» o «feat.»', () => {
    assert.deepEqual(filtra(L, 'maquina CANCO b').map(c => c.id), ['b']);
    assert.equal(filtra(L, '  ').length, 4);
    const extra = [
        { id: '1', titol: "Cor del Poble - Don't Stop", sub: 'FLAC' },
        { id: '2', titol: 'Gigi D Agostino - L Amour Toujours', sub: '320k' },
        { id: '3', titol: 'Banda Blava - Il·lusió', sub: 'Disc' },
        { id: '4', titol: 'AC/DC - T.N.T.', sub: 'Rock' },
    ];
    assert.deepEqual(filtra(extra, 'stop dont poble').map(c => c.id), ['1']);
    assert.deepEqual(filtra(extra, 'don’t stop - remastered 2011').map(c => c.id), ['1']);
    assert.deepEqual(filtra(extra, "toujours l'amour (feat. algú)").map(c => c.id), ['2']);
    assert.deepEqual(filtra(extra, 'illusio blava').map(c => c.id), ['3']);
    assert.deepEqual(filtra(extra, 'tnt acdc').map(c => c.id), ['4']);
    assert.deepEqual(filtra(extra, 'Remastered 2011').map(c => c.id), []);
});

test('de cada cançó recorda CUE i punts, i no creix sense fi', () => {
    let desat = null;
    const ls = { getItem: () => desat, setItem: (_, v) => { desat = v; } };
    const m = creaMemoria(ls, 'k', 3);
    m.desa('x', { cue: 4 }); m.desa('x', { vist: 120 });
    assert.deepEqual(creaMemoria(ls, 'k', 3).llegeix('x'), { cue: 4, vist: 120 });
    ['1', '2', '3'].forEach(i => m.desa('s' + i, { cue: 1 }));
    assert.equal(m.llegeix('x'), null);
    assert.equal(Object.keys(JSON.parse(desat)).length, 3);
});

test('tots els idiomes diuen el mateix', () => {
    for (const [k, v] of Object.entries(TEXTOS)) assert.deepEqual(Object.keys(v).sort(), Object.keys(TEXTOS.ca).sort(), k);
});

test('es carrega abans que Spotyseek, i també sense connexió', () => {
    const lloc = f => html.indexOf(`<script src="${f}"></script>`);
    assert.ok(lloc('botons.js') < lloc('dj-motor.js') && lloc('dj-motor.js') < lloc('dj.js') && lloc('dj.js') < lloc('tracks.js') && lloc('dj-motor.js') > 0);
    const ordre = ['dj-ritme.js', 'dj-veu.js', 'dj-generes.js', 'dj-frases.js', 'dj-estructura.js', 'dj-sencera.js', 'dj-patrons.js', 'dj-pastis.js', 'dj-mostres.js', 'dj-moments.js', 'dj-rutines.js', 'dj-motor.js', 'dj-cabina.js', 'dj.js'].map(lloc);
    assert.ok(ordre[0] > 0 && ordre.every((v, i) => !i || v > ordre[i - 1]), `${ordre}`);
    assert.ok(lloc('dj-sessio.js') > 0 && lloc('dj-sessio.js') < lloc('dj.js'));
    assert.ok(lloc('mesa.js') > 0 && lloc('mesa.js') < lloc('dj.js'));
    for (const f of ['dj-skins.js', 'dj-aspecte.js']) assert.ok(lloc(f) > 0 && lloc(f) < lloc('dj.js'), f);
    for (const f of ['./dj-ritme.js', './dj-veu.js', './dj-generes.js', './dj-frases.js', './dj-estructura.js', './dj-sencera.js', './dj-patrons.js', './dj-pastis.js', './dj-mostres.js', './dj-moments.js', './dj-cabina.js', './dj-rutines.js', './dj-sessio.js', './dj-motor.js', './dj-skins.js', './dj-aspecte.js', './mesa.js', './dj.js']) assert.ok(llegeix('sw.js').includes(`'${f}'`), f);
});

test('la ràdio i els plats no sonen mai alhora', () => {
    assert.match(html, /onSona: sona => \{[^}]*if \(sona\) aturaTot\(\)/);
    assert.match(html, /addEventListener\('play', \(\) => \{ if \(djUI\) djUI\.calla\(\);/);
    assert.match(html, /queda <= 0\) \{\s*aturaTot\(\);\s*if \(djUI\) djUI\.calla\(\);/, 'el temporitzador per dormir també els para');
});

test('si el motor del Mac és tancat, el plat el desperta i carrega; si no torna, diu què passa', async () => {
    let viu = false, cops = 0;
    const demana = async () => { if (!viu) throw new TypeError('Failed to fetch'); return new Response('abc'); };
    assert.equal((await llegeixCanco(demana, async () => { cops++; return (viu = true); })).byteLength, 3);
    await llegeixCanco(demana, async () => { cops++; });
    assert.equal(cops, 1, 'si respon, no es desperta res');
    viu = false;
    await assert.rejects(llegeixCanco(demana, async () => false), { codi: 'djMotorNo' });
    await assert.rejects(llegeixCanco(demana, null), TypeError);          // a Android no hi ha app per obrir
    await assert.rejects(llegeixCanco(async () => new Response('', { status: 404 }), async () => assert.fail('el motor hi és')), /404/);
});

test('sense cap cançó, primer es pot triar una carpeta: l\'app del Mac és una opció, i no una condició', () => {
    const t = TEXTOS.ca, diu = o => htmlBuida(t, { ambCarpeta: true, tancada: false, despertant: false, ...o });
    const mac = diu({ tancada: true });
    assert.ok(mac.includes('data-dj-carpeta="tria"') && mac.includes('data-dj-desperta="1"'));
    assert.ok(mac.indexOf('data-dj-carpeta') < mac.indexOf('data-dj-desperta'), 'la carpeta va al davant');
    assert.ok(!diu({}).includes('data-dj-desperta') && diu({}).includes('data-dj-carpeta="tria"'), 'fora del Mac, o amb l\'app oberta, només la carpeta');
    assert.ok(!diu({ tancada: true, ambCarpeta: false }).includes('data-dj-carpeta'));
    assert.match(diu({ tancada: true, despertant: true }), /data-dj-desperta="1"[^>]*disabled|disabled[^>]*data-dj-desperta="1"/);
});

test('amb llistes però sense cap cançó també es diu d\'on en poden venir; amb una carpeta per tornar a obrir, no cal', () => {
    const c = (secs, ids = []) => ({ secs, perId: new Map(ids.map(id => [id, {}])) });
    assert.equal(senseRes(c([])), true);
    assert.equal(senseRes(c([{ id: 'pl1', items: [] }])), true);
    assert.equal(senseRes(c([{ id: 'dir:', items: [], tancada: true }])), false);
    assert.equal(senseRes(c([{ id: 'pl1', items: [{}] }], ['a'])), false);
});

/** Un navegador de mentida: els fotogrames els dona qui prova, i es poden perdre. */
function pantalla() {
    const p = { ara: 0, hiHa: true, pintats: 0, cua: new Map(), n: 0, falla: false };
    p.desperta = creaBucle(() => { p.pintats++; if (p.falla) throw new Error('no puc pintar'); }, () => p.hiHa, {
        demana: f => { p.cua.set(++p.n, f); return p.n; }, cancela: i => p.cua.delete(i), ara: () => p.ara });
    p.fotograma = () => { p.ara += 16; const c = [...p.cua.values()]; p.cua.clear(); for (const f of c) try { f(); } catch {} };
    return p;
}

test('la mesa torna a moure\'s després d\'un instant sense mida, com en entrar i sortir de la pantalla completa', () => {
    const p = pantalla();
    p.desperta(); p.fotograma(); p.fotograma();
    assert.equal(p.pintats, 2);
    p.hiHa = false; p.fotograma();
    assert.equal(p.pintats, 2, 'si no es veu, no pinta');
    assert.equal(p.cua.size, 0, 'ni gasta');
    p.hiHa = true; p.desperta(); p.fotograma(); p.fotograma();
    assert.equal(p.pintats, 4);
});

test('ni un error en pintar ni un fotograma que no arriba mai no deixen la mesa congelada', () => {
    const p = pantalla();
    p.desperta(); p.falla = true; p.fotograma(); p.falla = false; p.fotograma();
    assert.equal(p.pintats, 2, 'l\'error d\'un fotograma no s\'endú els següents');
    p.cua.clear(); p.desperta(); p.fotograma();
    assert.equal(p.pintats, 2, 'el navegador encara el pot donar: no se\'n demanen dos');
    p.ara += 1500; p.desperta(); p.desperta();
    assert.equal(p.cua.size, 1, 'perdut del tot: se\'n demana un altre, i només un');
    p.fotograma();
    assert.equal(p.pintats, 3);
});

test('el que fa el motor, la mida de la mesa i tornar a la finestra desperten el dibuix', () => {
    const codi = llegeix('dj.js');
    assert.match(codi, /onCanvi: \(\) => \{ brut = true; sona\(\); engegaBucle\(\); \}/);
    assert.match(codi, /new ResizeObserver\(\(\) => \{ encaixaTaula\(\); engegaBucle\(\); \}\)/);
    assert.match(codi, /mida\.observe\(el\.querySelector\('#dj'\)\)/);
    assert.doesNotMatch(codi, /if \(hw\(\)\) mida\.observe/, 'amb la mesa de sempre, també');
    assert.match(codi, /addEventListener\('visibilitychange', \(\) => engegaBucle\(\)\)/);
});

test('amb una taula de debò, la llista, AUTO i MIX són a la taula, i no pas repetits a la barra', () => {
    for (const t of Taules.TAULES) assert.doesNotMatch(htmlHW(t), /class="[^"]*dj-(obre|auto|ara)\b/, t.nom);
});

test('triar taula és a dalt, al costat de la pantalla completa, i només amb els plats', () => {
    const botons = [...html.slice(html.indexOf('id="header-utils"')).matchAll(/<button id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(botons[botons.indexOf('btn-pantalla') + 1], 'btn-taula');
    assert.match(html, /body:not\(\.al-dj\) #btn-taula/);
});

test('amb una taula de debò no hi ha cap tira a sota: la intensitat és un mando, i el que ve ho diu la pantalla', () => {
    const codi = readFileSync(new URL('../dj.js', import.meta.url), 'utf8');
    assert.match(codi, /if \(!hw\(\)\) el\.insertAdjacentHTML\('beforeend', Cabina\.html\(\)\)/);
    for (const t of Taules.TAULES) assert.match(htmlHW(t), /data-hw="energia"/, t.nom);
});

test('sense res marcat, AUTO posa el que es balla; el que no ha sentit, després; i les lentes, si no queda res més', () => {
    const O = { a: { b: 128, c: 1, p: .8, s: 240 }, b: { b: 90, c: 1, p: .7, s: 240 }, c: { b: 140, c: 1, p: .1, s: 240 }, d: { b: 145, c: 1, p: .8, s: 240 } }, xs = ['b', 'x', 'a', 'c', 'y', 'd'].map(id => ({ id }));
    const mena = l => l.map(x => ({ a: 'balla', d: 'balla', x: '?', y: '?', b: 'lenta', c: 'lenta' })[x.id]).join(' ');
    const ordres = new Set();
    for (let llavor = 1; llavor < 20; llavor++) { const l = aCegues(xs, id => O[id], llavor); assert.equal(mena(l), 'balla balla ? ? lenta lenta'); ordres.add(l.map(x => x.id).join('')); }
    assert.ok(ordres.size > 3, 'i no sempre la mateixa');
});

test('a cegues també es nota el mode: FESTIVAL comença per les ràpides que ja coneix; PRECÍS, per les lentes', () => {
    const xs = Array.from({ length: 20 }, (_, i) => ({ id: 'c' + i })), O = id => ({ b: 120 + Number(id.slice(1)) * 2, c: 1, p: .8, s: 240 });
    for (let llavor = 1; llavor < 15; llavor++) {
        const deu = d => aCegues(xs, O, llavor, d).slice(0, 10).map(x => O(x.id).b);
        assert.ok(Math.min(...deu(2)) >= 140); assert.ok(Math.max(...deu(0)) < 140);
        assert.deepEqual(deu(1), deu(undefined));
    }
});

test('Android: el compositor gira sol, el so corregeix els salts i la mà té prioritat', () => {
    const { giraDisc } = createRequire(import.meta.url)('../dj.js');
    let inicis = 0, aturades = 0, ajustos = 0;
    const node = { style: {}, animate() {
        inicis++;
        return { playbackRate: 1, cancel() { aturades++; },
            set currentTime(t) { ajustos++; this.t = t; }, get currentTime() { return this.t; } };
    } };
    const e = { toca: true, v: 1.04 };
    for (const canvi of [{ ma: true }, { grata: true }, { bucle: {} }, { toca: false }, { v: -1 }]) {
        giraDisc(node, 3, e, true);
        assert.equal(node._gir.playbackRate, 1.04);
        const n = ajustos;
        giraDisc(node, 3.01, e, true);
        assert.equal(ajustos, n);
        giraDisc(node, 8, e, true);
        assert.equal(node._gir.currentTime, 8000);
        giraDisc(node, .45, { ...e, ...canvi }, true);
        assert.equal(node.style.transform, 'rotate(90.00deg)');
        assert.equal(node._gir, null);
    }
    giraDisc(node, .9, e, false);
    assert.equal(inicis, 5);
    assert.equal(aturades, 5);
    assert.equal(node.style.transform, 'rotate(180.00deg)');
});

test('cercar una versió concreta ensenya totes les de la cançó, amb la demanada davant; i la carpeta també compta', () => {
    const L = [{ id: 'n', titol: 'Banda Blava - Nit Clara' }, { id: 'u', titol: 'Banda Blava - Mar Endins' }, { id: 'c', titol: '01-mar endins', cami: 'Musica\\Banda Blava\\01-mar endins.mp3' }, { id: 'd', titol: 'Banda Blava - Mar Endins (Club Edit)' }];
    assert.deepEqual(filtra(L, 'Banda Blava - Mar Endins (club edit)').map(x => x.id), ['d', 'u', 'c']);
    assert.deepEqual(filtra(L, 'banda blava mar endins club edit').map(x => x.id), ['d', 'u', 'c']);
    assert.deepEqual(filtra(L, 'club edit').map(x => x.id), ['d']);
    assert.deepEqual(filtra(L, 'Banda Blava - Mar Endins').map(x => x.id), ['u', 'c', 'd']);

    const S = [
        { id: 'off', titol: '03-offshore', cami: 'Music\\Chicane\\03-offshore.flac' },
        { id: 'fld', titol: '01-saltwater', cami: 'Music\\Chicane\\01-saltwater.flac' },
        { id: 'tom', titol: 'Chicane - Saltwater (Tomski Remix)' },
        { id: 'clb', titol: 'Chicane - Saltwater (Chicane Club Edit)' },
        { id: 'false_cm', titol: 'Nightclub - Mixtape' },
    ];
    assert.deepEqual(filtra(S, 'Chicane - Saltwater (chicane club edit)').map(x => x.id), ['clb', 'fld', 'tom']);
    assert.deepEqual(filtra(S, 'Chicane - Saltwater chicane club edit').map(x => x.id), ['clb', 'fld', 'tom']);
    assert.deepEqual(filtra(S, 'club mix').map(x => x.id), []);
});
