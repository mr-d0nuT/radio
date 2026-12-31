// Els botons de tota l'app: un sol estil, i un mateix botó que canvia de feina.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Botons = require('../botons.js');
const llegeix = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const html = llegeix('index.html'), tracks = llegeix('tracks.js'), sw = llegeix('sw.js');

test('cap botó d\'acció es queda sense l\'estil comú', () => {
    // Fora: les banderes, les pestanyes grans, i les capçaleres que despleguen o obren una llista o una carpeta, i les files que es trien senceres (i el seu títol i la seva imatge)
    const exclos = /data-region=|class="mode-btn"|data-trk-pl-toggle|class="bib-(plega|fletxa)"|data-trk-lib-toggle|data-trk-fav-obre|data-trk-pl-nom|data-trk-pl-foto|data-trk-ves=|data-trk-bloc=|class="bib-fila' \+ classe/;
    for (const [nom, codi] of [['index.html', html], ['tracks.js', tracks]]) {
        for (const l of codi.split('\n')) {
            for (const m of l.matchAll(/<button\b.*?(?=<button\b|$)/g)) {
                if (exclos.test(m[0])) continue;
                assert.match(m[0], /btn-led/, nom + ': ' + m[0].slice(0, 140));
            }
        }
    }
    assert.ok(!html.includes('btn-q-glass'), 'el cristall antic ja no hi és');
});

test('botons.js es carrega abans de tracks.js i també sense connexió', () => {
    const b = html.indexOf('<script src="botons.js"></script>');
    assert.ok(b > 0 && b < html.indexOf('<script src="tracks.js"></script>'));
    assert.ok(sw.includes("'./botons.js'"));
});

test('html(): el que arriba de fora hi va escapat', () => {
    const b = Botons.html({ led: 'verd', ico: 'play', titol: 'Un "títol" <b>', dades: { 'trk-x': 'a"b' }, clau: 'k' });
    assert.ok(b.includes('title="Un &quot;títol&quot; &lt;b&gt;"') && b.includes(' data-trk-x="a&quot;b"'));
    assert.ok(b.includes('btn-led') && b.includes('led-verd') && b.includes('<svg'));
});

test('html(): amb text, el botó no porta icona', () => {
    const b = Botons.html({ text: 'Cancel·lar <', dades: { 'trk-x': '1' } });
    assert.ok(b.includes('>Cancel·lar &lt;</button>') && b.includes('led-text') && b.includes('title="Cancel·lar &lt;"') && !b.includes('<svg'));
});

test('dos tocs: el primer arma, el segon confirma, i un doble toc sense voler no esborra', () => {
    let ara = 1000, caduca = null, canvis = 0;
    const a = Botons.creaArmat({ ara: () => ara, programa: fn => { caduca = fn; return 1; }, anulla: () => { caduca = null; }, onCanvi: () => canvis++ });
    assert.equal(a.toca('x'), false);
    assert.ok(a.es('x') && !a.es('y'));
    ara += 200;
    assert.equal(a.toca('x'), false, 'massa ràpid: és un doble toc');
    assert.ok(a.es('x'));
    ara += 600;
    assert.equal(a.toca('x'), true);
    assert.ok(!a.es('x'));
    a.toca('x'); ara += 1000;
    assert.equal(a.toca('y'), false, 'armar-ne un altre desarma el primer');
    assert.ok(!a.es('x') && a.es('y'));
    caduca();
    assert.ok(!a.es('y'), 'caduca sol');
    assert.ok(canvis >= 4);
});

test('el cristall del play gran, en petit: verd per sonar, taronja per aturar o mentre es prepara', () => {
    const peces = ico => Botons.html({ cristall: true, ico, titol: 'x', dades: { a: 1 } });
    assert.match(peces('play'), /class="btn-led btn-3d mini btn-so-play"/);
    for (const ico of ['pausa', 'gira']) assert.match(peces(ico), /btn-so-pause/);
    for (const p of ['so-anell', 'so-cos', 'so-vidre', 'glif']) assert.ok(peces('play').includes(p), p);
    assert.ok(!Botons.html({ ico: 'play', titol: 'x' }).includes('btn-3d'));
});
