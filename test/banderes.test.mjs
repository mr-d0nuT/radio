// Una sola bandera a la capçalera; les altres, en un desplegable amb el nom del país.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const tros = (de, fins) => html.slice(html.indexOf(de), html.indexOf(fins, html.indexOf(de)));

function munta(currentLang, pais) {
    const el = () => { const c = new Set(['hidden-app']); return { dataset: {}, style: {}, attrs: {}, innerHTML: '', value: '',
        classList: { add: x => c.add(x), remove: x => c.delete(x), contains: x => c.has(x) }, setAttribute(k, v) { this.attrs[k] = v; },
        offsetWidth: 352, getBoundingClientRect: () => ({ bottom: 40, right: 280 }), querySelector() { return this.dins || (this.dins = el()); } }; };
    const els = {}, canvis = [], nop = () => {};
    const ctx = vm.createContext({ currentLang, byId: id => els[id] || (els[id] = el()), canvis, changeLanguage: (...a) => canvis.push(a),
        tancaAltaveus: nop, tancaDormir: nop, tancaVelocitat: nop, document: { addEventListener: nop }, window: { addEventListener: nop, innerWidth: 390, innerHeight: 844 } });
    ctx.byId('country-select').value = pais;
    vm.runInContext(tros('const REGIONS = [', 'function paintRegions()'), ctx);
    return { ctx, els, canvis };
}

test('a la capçalera només hi ha la bandera del país que s\'escolta', () => {
    assert.ok(!html.includes('flags-row') && html.split('id="btn-bandera"').length === 2);
    const { ctx, els } = munta('it', 'IT');
    ctx.paintFlags();
    assert.equal(els['btn-bandera'].title, 'Italia');
    assert.match(els['btn-bandera'].dins.innerHTML, /it\.png/);
});

test('en tocar-la surten les altres catorze amb el nom, i en triar-ne una es tanca i canvia', () => {
    const { ctx, els, canvis } = munta('es', 'ES');
    ctx.paintFlags(); ctx.obreBanderes();
    const p = els['banderes-panel'], noms = [...p.innerHTML.matchAll(/<span>([^<]+)<\/span>/g)].map(m => m[1]);
    assert.equal(noms.length, 14);
    assert.equal(p.style.right, '30px');      // penja del botó (110) però sense sortir per l'esquerra
    assert.ok(noms[0] === 'Catalunya' && noms.includes('Alemania') && !noms.includes('España'));
    assert.equal(els['btn-bandera'].attrs['aria-expanded'], 'true');
    ctx.triaBandera('BR');
    assert.ok(p.classList.contains('hidden-app'));
    assert.deepEqual(canvis.map(x => [...x]), [['pt', 'BR']]);
});

test('si l\'app parla un altre idioma, la del país actual també es pot triar', () => {
    const { ctx, els } = munta('ca', 'DE');
    ctx.paintFlags(); ctx.obreBanderes();
    assert.match(els['banderes-panel'].innerHTML, /triaBandera\('DE'\)/);
});

test('cada país té nom en tots els idiomes i un idioma propi', () => {
    const { ctx } = munta('ca', 'ES');
    const buits = vm.runInContext(`REGIONS.flatMap(r => [...Object.keys(REGION_NOMS).filter(l => !REGION_NOMS[l][r]).map(l => l + '.' + r), ...(REGION_NOMS[REGION_IDIOMA[r]] ? [] : [r])]).join()`, ctx);
    assert.equal(buits, '');
});

test('és un botó com els altres, l\'últim de la seva fila', () => {
    const fila = tros('id="header-utils"', '</div>'), ids = [...fila.matchAll(/id="(btn-[a-z]+)"/g)].map(m => m[1]);
    assert.equal(ids.at(-1), 'btn-bandera');
    assert.match(fila, /id="btn-bandera" class="btn-led led-m"/);
});

test('amb els plats i el mòbil de costat, l\'app amaga l\'hora i la barra de gestos, i després tornen', () => {
    const fets = [], cos = new Set(), costat = { matches: false, addEventListener: (_, f) => { costat.gira = f; } };
    const ctx = vm.createContext({ esAppNativa: () => true, Promise, Boolean, document: { body: { classList: { contains: x => cos.has(x) } } },
        window: { matchMedia: () => costat, Capacitor: { Plugins: { SystemBars: { hide: async () => fets.push('amaga'), show: async () => fets.push('mostra') } } } } });
    vm.runInContext(tros('const deCostat =', 'function esAppNativa()'), ctx);
    const gira = v => { costat.matches = v; costat.gira(); };
    gira(true); assert.deepEqual(fets, []);              // fora dels plats no toca res
    cos.add('al-dj'); gira(true); gira(true); assert.deepEqual(fets, ['amaga']);
    gira(false); assert.deepEqual(fets, ['amaga', 'mostra']);
    gira(true); cos.delete('al-dj'); vm.runInContext('barresDelMobil()', ctx);
    assert.deepEqual(fets, ['amaga', 'mostra', 'amaga', 'mostra']);
});
