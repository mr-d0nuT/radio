// Un sol mode a la capçalera; els altres tres cauen en tocar-lo. I tots, a tota la pantalla.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const tros = (de, fins) => html.slice(html.indexOf(de), html.indexOf(fins, html.indexOf(de)));

function munta(mode) {
    const crea = id => {
        const c = new Set(id.startsWith('modes-') ? ['hidden-app'] : []);
        return { id, dataset: {}, attrs: {}, innerHTML: `<svg/><span id="${id}-text">${id}</span>`, offsetWidth: 1, mou: [],
            style: { setProperty(k, v) { this[k] = v; } },
            classList: { add: (...x) => x.forEach(y => c.add(y)), remove: (...x) => x.forEach(y => c.delete(y)), contains: x => c.has(x), toggle: (x, v) => v ? c.add(x) : c.delete(x) },
            setAttribute(k, v) { this.attrs[k] = v; }, getAnimations: () => [], animate(...a) { this.mou.push(a); },
            getBoundingClientRect: () => ({ left: 50, top: 10, bottom: 52, width: 120, height: 42 }) };
    };
    const els = {}, posats = [], cua = [], nop = () => {};
    const ctx = vm.createContext({ mode, byId: id => els[id] || (els[id] = crea(id)), tancaAltaveus: nop, tancaDormir: nop, tancaVelocitat: nop, tancaBanderes: nop,
        getComputedStyle: () => ({ getPropertyValue: () => '1, 2, 3' }), matchMedia: () => ({ matches: false }), window: { innerWidth: 360, addEventListener: nop },
        setTimeout: f => cua.push(f), clearTimeout: n => { if (n) cua[n - 1] = nop; }, setMode: m => { posats.push(m); ctx.mode = m; ctx.pintaModeActual(); } });
    vm.runInContext(tros("const MODES = ['radio'", 'function paintMode()'), ctx);
    ctx.pintaModeActual();
    return { ctx, els, posats, passaTemps: () => { while (cua.length) cua.shift()(); } };
}

test('a la capçalera només hi ha un botó de mode, i diu el que hi ha posat', () => {
    const cap = tros('id="header-bar"', 'APP D\'ANDROID');
    assert.ok(cap.includes('id="btn-mode"') && !cap.includes('id="mode-'));
    const { els } = munta('tracks');
    assert.equal(els['btn-mode'].dataset.mode, 'tracks');
    assert.match(els['btn-mode'].innerHTML, /<span>mode-tracks<\/span>/);      // sense repetir l'id
});

test('en tocar-lo surten els altres tres dins de la pantalla; fora o un altre cop, es tanca', () => {
    const { ctx, els, passaTemps } = munta('radio');
    ctx.obreModes();
    assert.ok(els['modes-panel'].classList.contains('obert') && !els['modes-panel'].classList.contains('hidden-app'));
    assert.deepEqual(['podcasts', 'tracks', 'dj'].map(m => els['mode-' + m].style['--i']), [0, 1, 2]);
    // Igual d'amples que el de dalt, i just a sota
    assert.deepEqual([els['modes-panel'].style.left, els['modes-panel'].style.width], ['50px', '120px']);
    ctx.obreModes(); passaTemps();
    assert.ok(els['modes-panel'].classList.contains('hidden-app') && els['modes-vel'].classList.contains('hidden-app'));
    assert.equal(els['btn-mode'].attrs['aria-expanded'], 'false');
});

test('el triat vola cap al botó i es posa un sol cop, encara que s\'hi toqui dues vegades', () => {
    const { ctx, els, posats, passaTemps } = munta('radio');
    ctx.obreModes(); ctx.triaMode('dj'); ctx.triaMode('tracks'); passaTemps();
    assert.deepEqual(posats, ['dj']);
    assert.ok(els['mode-dj'].mou.length === 1 && els['mode-podcasts'].mou.length === 1 && !els['mode-radio']?.mou.length);
    assert.equal(els['btn-mode'].dataset.mode, 'dj');
    assert.ok(els['modes-panel'].classList.contains('hidden-app'));
});

test('els del desplegable fan la mateixa mida que el de dalt, a qualsevol pantalla', () => {
    const css = html.slice(0, html.indexOf('</style>'));
    // Alt, lletra, icona i marges s'escriuen un sol cop per a tots dos; i cap regla no els en dona uns altres només als de baix
    assert.match(css, /#btn-mode, #modes-panel \.mode-btn \{[^}]*height: 42px;[^}]*font-size: 15px/);
    for (const [, dins] of css.matchAll(/(?<!, )#modes-panel \.mode-btn \{([^}]*)\}/g)) assert.doesNotMatch(dins, /(^|[ ;])(height|font-size|padding|gap|border-radius|letter-spacing):/, dins);
    for (const [r] of css.matchAll(/^ *#btn-mode(?: \.mode-ico)? \{[^}]*(?:font-size|height|padding)[^}]*\}/gm)) assert.fail('només al de dalt: ' + r);
});

test('cap mode deixa marc buit al voltant', () => {
    const v = /<div id="main-view" class="([^"]*)"/.exec(html)[1];
    assert.match(v, /w-full h-full/);
    assert.doesNotMatch(v, /max-|rounded/);
});

test('s\'obre sempre en mode ràdio, encara que l\'última vegada es quedés en un altre', () => {
    const ctx = vm.createContext({ localStorage: { getItem: () => 'dj', setItem() {} } });
    assert.equal(vm.runInContext(tros('let mode = ', 'let tracksUI') + ';mode', ctx), 'radio');
});
