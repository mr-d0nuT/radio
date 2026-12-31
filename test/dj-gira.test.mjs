// Amb el telèfon o la tauleta drets, el DJ demana que es girin; a l'ordinador no.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { DRET, ESTIL, html, textos, potGirar } = createRequire(import.meta.url)('../dj-gira.js');
const f = x => readFileSync(new URL('../' + x, import.meta.url), 'utf8');

test('només en pantalles tàctils dretes, i fora d\'allà no es veu ni es mou res', () => {
    assert.match(DRET, /portrait/); assert.match(DRET, /max-device-aspect-ratio:1\/1/); assert.doesNotMatch(DRET, /max-width/); assert.match(DRET, /pointer:coarse/);
    const [fora, dins] = ESTIL.split('@media ' + DRET);
    assert.match(fora, /\.dj-gira\{[^}]*visibility:hidden/); assert.doesNotMatch(fora, /[{;]animation:/);
    assert.match(dins, /\.dj-gira\{opacity:1;visibility:visible\}/); assert.match(ESTIL, /prefers-reduced-motion/);
});

test('l\'animació es mou només amb transform, opacity i el traç: res que faci tornar a col·locar la pàgina', () => {
    for (const k of ESTIL.match(/@keyframes \w+\{(?:[^{}]+\{[^{}]*\})+\}/g)) assert.doesNotMatch(k, /[;{](width|height|left|top|filter|box-shadow|margin):/);
});

test('el toc per girar-lo només s\'ofereix on pot anar', () => {
    const t = { gira: 'Gira', giraSub: 'sota', giraToca: 'toca' };
    assert.ok(!html(t, false).includes('toca')); assert.ok(html(t, true).includes('data-pot="1"') && html(t, true).includes('<em>toca</em>'));
    assert.equal(potGirar(false), false);          // sense navegador
    const dj = f('dj.js'); for (const k of ['gira', 'giraSub', 'giraToca']) assert.equal(dj.match(new RegExp(` ${k}: '`, 'g')).length, 9);
    for (const x of ['index.html', 'cotxe.html', 'sw.js']) assert.ok(f(x).includes('dj-gira.js'), x);
});

test('en canviar d\'idioma, la pantalla de girar també canvia', () => {
    const e = { b: {}, small: {}, em: null }, el = { querySelector: q => e[q.split('>')[1]] };
    textos(el, { gira: 'Gira la pantalla', giraSub: 'en horizontal', giraToca: 'toca' });
    assert.equal(e.b.textContent, 'Gira la pantalla'); assert.equal(e.small.textContent, 'en horizontal');
    const dj = f('dj.js'), i = dj.indexOf('function textos() {'); assert.match(dj.slice(i, i + 400), /Gira\.textos\(el, x\)/);
});
