import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { svg, url, parteix, ratlles } = createRequire(import.meta.url)('../dj-caratula.js');

test('la mateixa cançó té sempre la mateixa caràtula, i una altra cançó en té una altra', () => {
    assert.equal(svg('Grup Inventat - Cançó Rodona'), svg('Grup Inventat - Cançó Rodona'));
    const cent = new Set(Array.from({ length: 100 }, (_, i) => svg('Tema ' + i).replace(/<text.*$/, '')));
    assert.equal(cent.size, 100);
});
test('del nom del fitxer en surten l\'artista i el títol, nets', () => {
    assert.deepEqual(parteix('07. Grup Inventat - Cançó Rodona (Extended Mix).mp3'), { qui: 'Grup Inventat', que: 'Cançó Rodona' });
    assert.deepEqual(parteix('Cançó Rodona', 'Grup Inventat'), { qui: 'Grup Inventat', que: 'Cançó Rodona' });
    assert.deepEqual(parteix('(Entre Parèntesis)'), { qui: '', que: '(Entre Parèntesis)' });
    assert.deepEqual(parteix(''), { qui: '', que: '' });
});
test('el títol es reparteix en ratlles curtes', () => {
    assert.deepEqual(ratlles('no limit'), ['NO LIMIT'].flatMap(x => (ratlles('no limit').length === 1 ? [x] : x.split(' '))));
    assert.ok(ratlles('una frase força llarga per dir').length > 1); assert.ok(ratlles('x'.repeat(60))[0].length <= 20);
});
test('un nom amb signes no trenca el dibuix ni hi cola res', () => {
    const s = svg('A & B - <script>alert("1")</script>');
    assert.ok(!s.includes('<script') && s.includes('&amp;')); assert.match(url('ç ñ 日本 🎵'), /^data:image\/svg\+xml/); assert.ok(!svg('').includes('NaN') && !svg('').includes('Infinity'));
});
test('a la llista, només colors: ni imatges ni filtres', () => {
    const { mini } = createRequire(import.meta.url)('../dj-caratula.js');
    assert.equal(mini('Tema 1'), mini('Tema 1')); assert.notEqual(mini('Tema 1'), mini('Tema 2')); assert.ok(mini('Tema 1').length < 220 && !/["<>;]/.test(mini('Tema "1')));
});
