import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const req = createRequire(import.meta.url);
const { gest, platSota, lloc, lletra, creaPorta } = req('../dj-porta.js');
const Skins = req('../dj-skins.js');
const llegeix = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('de costat se l\'emporta; amunt i avall, la llista corre; per la portada o amb el ratolí, sempre se l\'emporta', () => {
    assert.equal(gest(4, 4, false), null); assert.equal(gest(14, 3, false), 'porta'); assert.equal(gest(-14, 3, false), 'porta');
    assert.equal(gest(3, 14, false), 'corre'); assert.equal(gest(3, -14, true), 'porta'); assert.equal(gest(2, 2, true), null);
});

test('la cançó cau al plat que té a sota, o just al costat; més lluny, enlloc', () => {
    const plats = [{ left: 0, right: 400, top: 200, bottom: 800 }, { left: 800, right: 1200, top: 200, bottom: 800 }];
    assert.equal(platSota(plats, 100, 500), 0); assert.equal(platSota(plats, 1000, 500), 1); assert.equal(platSota(plats, 600, 500), -1);
    assert.equal(platSota(plats, 780, 500), 1); assert.equal(platSota(plats, 1000, 180), 1); assert.equal(platSota(plats, 1000, 100), -1);
});

test('la llista ocupa exactament el lloc de la mescla; si no s\'hi pot triar creix, i amb el teclat a sobre puja, sempre dins de la pantalla', () => {
    for (const [x, y, w, h, W, H] of [[480, 130, 320, 600, 1280, 740], [296, 88, 209, 276, 800, 369], [251, 88, 165, 238, 667, 331], [338, 88, 239, 319, 915, 412]]) assert.deepEqual(lloc({ x, y, w, h }, W, H), { x, y, w, h });
    const petita = lloc({ x: 342, y: 107, w: 116, h: 238 }, 800, 369);
    assert.deepEqual(petita, { x: 331, y: 107, w: 138, h: 238 }, 'només el que cal, i centrada');
    const teclat = lloc({ x: 6, y: 560, w: 400, h: 260 }, 412, 820, 480);
    assert.ok(teclat.y >= 0 && teclat.y + teclat.h <= 480, JSON.stringify(teclat));
    for (const m of [{ x: 0, y: 0, w: 50, h: 50 }, { x: 390, y: 790, w: 20, h: 20 }]) { const q = lloc(m, 412, 820); assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.w <= 412 && q.y + q.h <= 820); }
});

/** Una pàgina de mentida: prou per agafar una fila i deixar-la. */
function escena({ mou = false, no = [false, false] } = {}) {
    const oients = {}, fet = [], rellotges = [];
    const node = () => { const n = { style: { setProperty() {} }, dataset: {}, fills: [], classList: { add() {}, toggle() {} }, appendChild(x) { n.fills.push(x); }, remove() { n.tret = true; }, querySelector: () => node() }; return n; };
    const nous = [], doc = { createElement: () => { const n = node(); nous.push(n); return n; }, body: node() };
    const win = { navigator: {}, setTimeout: (f, ms) => rellotges.push({ f, ms }), clearTimeout: i => { if (rellotges[i - 1]) rellotges[i - 1].f = () => {}; }, addEventListener: (k, f) => { (oients[k] = oients[k] || []).push(f); } };
    const el = { addEventListener: (k, f) => { (oients[k] = oients[k] || []).push(f); } };
    const fila = { dataset: mou ? { trkMou: 'x' } : {}, querySelector: () => null };
    const R = (left, top, w, h) => ({ left, top, width: w, height: h, right: left + w, bottom: top + h });
    const porta = creaPorta(el, { doc, win, canco: () => ({ id: 'x', titol: 'Una' }), colors: [[1, 1, 1], [2, 2, 2]],
        plats: () => [{ r: R(0, 0, 300, 600), disc: R(10, 10, 200, 200), no: no[0] }, { r: R(700, 0, 300, 600), disc: R(710, 10, 200, 200), no: no[1] }],
        agafa: c => fet.push('agafa ' + c.id), deixa: (d, c) => fet.push('deixa ' + d + ' ' + c.id) });
    const fa = (k, x, y, sobre = '') => { const t = { identifier: 3, clientX: x, clientY: y }, e = { cancelable: true, aturat: false, preventDefault() { e.aturat = true; }, changedTouches: [t], target: { closest: s => (s === '.dj-fila' ? fila : sobre && s.includes(sobre) ? {} : null) } }; oients[k].forEach(f => f(e)); return e; };
    return { porta, fa, fet, nous, rellotges, fila };
}

test('arrossegada fins a un plat, hi va; en agafar-la tornen els mandos, i no queda res pel mig', () => {
    const { porta, fa, fet, nous } = escena();
    fa('touchstart', 500, 300); assert.equal(fa('touchmove', 520, 302).aturat, true); assert.deepEqual(fet, ['agafa x']); assert.equal(porta.movent(), true);
    fa('touchmove', 850, 300); fa('touchend', 850, 300);
    assert.deepEqual(fet, ['agafa x', 'deixa 1 x']); assert.equal(porta.movent(), false);
    assert.ok(nous.filter(n => /dj-zona/.test(n.className)).every(n => n.tret));
});

test('deixada enlloc, o si el telèfon talla el gest, no va a cap plat', () => {
    for (const fi of ['touchend', 'touchcancel']) {
        const { fa, fet } = escena();
        fa('touchstart', 500, 300); fa('touchmove', 520, 300); if (fi === 'touchcancel') fa('touchmove', 100, 300);
        fa(fi, 0, 0); assert.deepEqual(fet, ['agafa x', 'deixa -1 x']);
    }
});

test('fent córrer la llista o tocant un botó no s\'agafa res; mantenint-la premuda, sí', () => {
    let e = escena(); e.fa('touchstart', 500, 300); assert.equal(e.fa('touchmove', 501, 330).aturat, false); e.fa('touchmove', 700, 330); e.fa('touchend', 700, 330); assert.deepEqual(e.fet, []);
    e = escena(); e.fa('touchstart', 500, 300, 'button'); e.fa('touchmove', 700, 300); assert.deepEqual(e.fet, []);
    e = escena(); e.fa('touchstart', 500, 300); e.rellotges[0].f(); assert.deepEqual(e.fet, ['agafa x']);
    // Les que es poden canviar de lloc ja tenen la seva premuda llarga
    e = escena({ mou: true }); e.fa('touchstart', 500, 300); e.rellotges[0].f(); assert.deepEqual(e.fet, []);
});

test('la pàgina té el lloc del cercador i carrega el mòdul, també sense xarxa', () => {
    const html = llegeix('index.html');
    assert.ok(html.indexOf('dj-porta.js') < html.indexOf('src="dj.js"')); assert.match(llegeix('sw.js'), /dj-porta\.js/);
});

test('amb AUTO punxant, ni cercador ni llista; en treure\'l, tornen', () => {
    const css = req('../dj-porta.js').ESTIL, dj = llegeix('dj.js');
    assert.match(css, /#dj\.punxa:not\(\.tria\):not\(\.gran\):not\(\.costat\) \.dj-llista\{display:none\}/);
    assert.match(dj, /autoPunxa = \(\) => Boolean\(motor && motor\.taula\.auto && motor\.sona\(\)\)/);
});

test('el botó que engega AUTO és la joia de la taula, en verd i només amb la paraula: parat va d\'apagat a encès, i mentre punxa és fix i serveix per aturar-lo', () => {
    const dj = llegeix('dj.js'), html = dj.match(/const htmlComenca[\s\S]*?<\/button>/)[0];
    assert.match(html, /<b data-t="AUTO">AUTO<\/b>/); assert.doesNotMatch(html, /ICO/); assert.match(html, /aj-metall[\s\S]*aj-leds[\s\S]*aj-cupula/);
    assert.match(dj, /:is\(#dj,\.bib-cap,\.bib-fila\) \.dj-comenca\{--s:40px;--led:60,255,140;/); assert.match(dj, /\.aj-halo,\.aj-cupula::before,\.dj-comenca>b::after\{animation:ajPols/);
    assert.match(dj, /posaClasse\(comenca, 'ences', autoPunxa\(\)\)/); assert.match(dj, /\.dj-comenca\.ences :is\(i,b\)::before[^}]*\{animation:none\}/);
    assert.match(dj, /x\.djComenca && autoPunxa\(\)\) motor\.fes\('auto', false\)/);
});

test('la portada que arriba es posa a la seva fila, sense tornar a pintar la llista, i les que es veuen van primer', () => {
    const dj = llegeix('dj.js'), index = llegeix('index.html');
    assert.match(index, /imatge: tr\.perDJ\.imatge, mira: tr\.perDJ\.mira/);
    assert.match(index, /onPortada: \(id, url\) => \{\s*if \(djUI\) djUI\.portada\(id, url\)/);
    assert.match(dj, /const u = imatge\(x\.id\)/, 'les de carpeta també en duen');
    const arriba = dj.match(/portada\(id, url[\s\S]*?\n            \},/)[0];
    assert.ok(!arriba.includes('llistaBruta')); assert.match(arriba, /posaImatge/);
});

test('el cercador només hi és amb la llista, que tapa els comandaments, i a dalt de tot; el botó d\'AUTO, quan hi ha alguna cosa triada', () => {
    const dj = llegeix('dj.js'), css = llegeix('dj-porta.js');
    for (const f of ['dj.js', 'dj-porta.js', 'dj-aspecte.js', 'index.html']) assert.ok(!/dj-busca|amb-busca/.test(llegeix(f)), f + ': cap cercador a fora');
    assert.match(css, /#dj\.tria:not\(\.gran\) \.prisma\{order:-1;flex-basis:100%\}/);
    assert.match(dj, /posaClasse\(comenca, 'res', !n\)/); assert.match(dj, /\.dj-comenca\.res:not\(\.ences\)\{display:none\}/);
});

test('el camp de cerca canvia de lloc: ningú no el busca dins de la llista, que en obrir una carpeta ja no hi és', () => {
    assert.equal(llegeix('dj.js').split("querySelector('.dj-cerca input')").length - 1, 1, 'només en muntar-la');
});

test('dret i amb prou amplada: els comandaments a la dreta, sense estirar, i la llista a tot el que queda, a dues columnes', () => {
    const tros = (w, h) => ({ dataset: { w, h }, style: { setProperty() {} } }), posa = (w, h) => {
        const parts = [tros(410, 640), tros(282, 640), tros(410, 640)];
        return { r: Skins.encaixa({ children: parts, classList: { toggle() {} } }, w, h, true, 290).raco, m: parseFloat(parts[1].style.width), alt: parseFloat(parts[1].style.height) };
    };
    const { r, m, alt } = posa(784, 1060); assert.ok(r && Math.abs(r.w + m + 6 - 784) < 1 && r.w > 490 && Math.abs(r.h - alt) < 1);
    assert.ok(m / alt < 282 / 640 * 1.26, 'sense estirar'); assert.equal(posa(396, 700).r, null, 'en un telèfon no hi cap');
    const css = llegeix('dj-aspecte.js') + llegeix('dj-porta.js');
    assert.match(css, /#dj\.hw\.costat \.dj-files\{grid-template-columns:repeat\(auto-fill,minmax\(min\(100%,240px\),1fr\)\)\}/);
    assert.match(css, /#dj\.punxa:not\(\.tria\):not\(\.gran\):not\(\.costat\) \.dj-llista\{display:none\}/);
});

test('la llista del mig només tria: la carpeta i el + són a pantalla completa, i l\'ampliar, a l\'esquerra dels comandaments', () => {
    const css = llegeix('dj-porta.js'), dj = llegeix('dj.js');
    assert.match(css, /\n#dj\.tria:not\(\.gran\) :is\(\.dj-carpeta,\.dj-mes\)\{display:none\}/);
    assert.match(dj, /'dj-gran': '1' \}, classe: 'led-m dj-gran' \}\)\}\$\{boto\(\{ ico: 'comandaments'/);
    assert.equal(dj.match(/classe: 'led-m dj-gran'/g).length, 1);
});

test('sense AUTO la llista s\'hi queda, i el botó dels comandaments, a l\'esquerra de l\'ordre, hi torna', () => {
    const dj = llegeix('dj.js');
    assert.match(dj, /ico: 'comandaments'[^}]*\}, classe: 'led-m dj-tanca' \}\)\}\$\{boto\(\{ ico: 'ordre', titol: '', led: 'blau', dades: \{ 'dj-ordre': '1' \}, classe: 'led-m dj-ordre' \}\)\}\$\{htmlComenca\(\)\}/);
    assert.match(dj, /if \(autoPunxa\(\)\) obreLlista\(false\);\n\s*\/\/ Amb una de sonant/);
    assert.match(dj, /x\.djTanca\) vullComandaments\(\)/); assert.match(dj, /perObrir = !punxava;\n\s*encaixaTaula\(\)/);
    assert.equal(dj.match(/comandaments: '/g).length, 9);
});

test('AUTO des de la Biblioteca: comença per la cançó tocada, i si ja sona no se la salta', () => {
    const dj = llegeix('dj.js'), punxa = dj.match(/async punxa\([\s\S]*?\n            \},/)[0], seguent = dj.match(/function seguent\([\s\S]*?\n        \}/)[0];
    assert.match(punxa, /obligada = primera/); assert.match(punxa, /ara\.id === primera\) obligada = ''; else if \(ara\) m\.fes\('seguent'\)/);
    assert.ok(seguent.indexOf('return demanada') < seguent.indexOf('queda > 90'), 'passa davant de tot');
    assert.match(llegeix('index.html'), /onAuto: \(ids, primera\) => \{\s*setMode\('dj'\);[\s\S]{0,120}dj\.punxa\(ids, undefined, primera\)/);
    assert.match(dj, /:is\(#dj,\.bib-cap,\.bib-fila\) \.dj-comenca:not\(\[data-dj-comenca\]\)\{--s:34px/);
});

test('tota la fila tria o destria, sense botó de marcar; la fletxa obre la llista, i des d\'un plat la cançó hi va', () => {
    const dj = llegeix('dj.js'), css = req('../dj-porta.js').ESTIL, i = dj.indexOf('function tocaFila(e)'), cos = dj.slice(i, dj.indexOf('\n        }\n', i));
    const prova = ({ cap, triades = [], desti = -1, x = 50, detail = 1, boto = false, ordre = false }) => {
        const fet = [], f = { dataset: { i: 0 }, getBoundingClientRect: () => ({ right: 200 }), querySelector: () => (ordre ? null : {}) };
        const e = { detail, clientX: x, target: { closest: q => (q.includes('button,input') ? (boto ? {} : null) : f) } };
        const fes = new Function('el', 'motor', 'brut', 'vista', 'desti', 'posa', 'marca', 'plega', 'trobades', 'seccio', 'return ' + cos + '\n}')(
            null, null, false, [cap ? { cap } : { id: 'c1' }], desti, (d, c) => fet.push(['posa', d, c.id]), xs => fet.push(['marca', ...xs.map(c => c.id)]), k => fet.push(['plega', k]), s => s, () => triades);
        return [fes(e), fet];
    };
    assert.deepEqual(prova({}), [true, [['marca', 'c1']]]);
    assert.deepEqual(prova({ desti: 1 }), [true, [['posa', 1, 'c1']]]);
    assert.deepEqual(prova({ cap: 'l1', triades: [{ id: 'a' }, { id: 'b' }] }), [true, [['marca', 'a', 'b']]]);
    assert.deepEqual(prova({ cap: 'l1', triades: [{ id: 'a' }], x: 185 }), [true, [['plega', 'l1']]], 'la fletxa');
    assert.deepEqual(prova({ cap: 'l1' }), [true, [['plega', 'l1']]], 'buida o tancada, s\'obre');
    for (const x of [{ detail: 0 }, { boto: true }, { ordre: true }]) assert.deepEqual(prova(x), [false, []], JSON.stringify(x));
    assert.match(css, /#dj \.dj-files \.dj-marca\{position:absolute;width:1px/);
});

test('la lletra de la llista segueix l\'ample de la columna, i sempre es pot llegir', () => {
    const mides = [100, 138, 197, 253, 290, 374, 480, 900].map(lletra);
    assert.deepEqual(mides, [...mides].sort((a, b) => a - b));
    assert.equal(mides[0], 11.5); assert.equal(mides.at(-1), 16); assert.ok(lletra(197) >= 12 && lletra(197) <= 12.6 && lletra(330) >= 13.5 && lletra(330) <= 14.5);
    const css = req('../dj-porta.js').ESTIL;
    assert.ok(!/estreta[^}]*\.dj-(plega|fila|ordre)[^{]*\{[^}]*font-size:\d/.test(css), 'cap mida fixa que la trepitgi');
});
