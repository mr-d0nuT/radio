// El guardià de Tailwind: només torna a mirar la pàgina si hi ha una classe que no havia vist mai.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { creaFiltre, posa } = createRequire(import.meta.url)('../estils.js');

const node = (classes = '', fills = [], mes = {}) => ({ nodeType: 1, tagName: 'DIV', isConnected: true, classList: classes.split(' ').filter(Boolean), querySelectorAll: () => fills, ...mes });
const canvi = target => ({ type: 'attributes', target, addedNodes: [], removedNodes: [] });
const entra = (...addedNodes) => ({ type: 'childList', target: node(), addedNodes, removedNodes: [] });

test('un llum que s\'encén i s\'apaga només compta el primer cop', () => {
    const cal = creaFiltre({ body: {} });
    assert.equal(cal([canvi(node('led on'))]), true);
    assert.equal(cal([canvi(node('led'))]), false);
    assert.equal(cal([canvi(node('on led')), canvi(node('led'))]), false);
    assert.equal(cal([canvi(node('led')), canvi(node('led mig'))]), true);
});

test('el que entra a la pàgina es mira fins al fons', () => {
    const cal = creaFiltre({ body: {} });
    cal([entra(node('fila'))]);
    assert.equal(cal([entra(node('fila'), { nodeType: 3 })]), false);
    assert.equal(cal([entra(node('fila', [node('px-4')]))]), true);
    assert.equal(cal([entra(node('fila', [node('px-4')]))]), false);
});

test('davant del dubte, que ho miri: fulls d\'estil que entren o surten, i abans que hi hagi pàgina', () => {
    const doc = { body: null }, cal = creaFiltre(doc);
    assert.equal(cal([canvi(node('a'))]), true); assert.equal(cal([canvi(node('a'))]), true, 'sense body, Tailwind tampoc no se\'n queda res');
    doc.body = {}; assert.equal(cal([canvi(node('a'))]), true); assert.equal(cal([canvi(node('a'))]), false);
    assert.equal(cal([entra(node('', [], { tagName: 'STYLE' }))]), true);
    assert.equal(cal([{ type: 'childList', target: node(), addedNodes: [], removedNodes: [node('', [], { tagName: 'STYLE' })] }]), true);
});

test('una classe d\'un element que ja no hi és no es dona per vista', () => {
    const cal = creaFiltre({ body: {} });
    assert.equal(cal([entra(node('rara', [], { isConnected: false }))]), false);
    assert.equal(cal([entra(node('rara'))]), true);
});

test('només el vigilant de Tailwind hi passa; els altres, com sempre', () => {
    const fets = [];
    class Natiu { constructor(cb) { this.cb = cb; fets.push(this); } }
    const root = { MutationObserver: Natiu, document: { body: {} } }, treu = posa(root); let cops = 0;
    const seu = new root.MutationObserver(() => cops++);
    treu(); assert.equal(root.MutationObserver, Natiu); assert.ok(seu instanceof Natiu);
    seu.cb([canvi(node('x'))], seu); seu.cb([canvi(node('x'))], seu); assert.equal(cops, 1);
});
