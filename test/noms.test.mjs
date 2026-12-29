// Com es diu cada cançó: «Artista - Títol (Mescla)», i res més.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { estandard, etiquetes, imatge } = createRequire(import.meta.url)('../noms.js');
const net = (nom, mes) => estandard({ nom, ...mes });

test('del nom del fitxer: fora números, guions baixos, qualitats i qui el va penjar', () => {
    for (const [de, a] of [
        ['20 - Banda Blava - Mar Endins.flac', 'Banda Blava - Mar Endins'],
        ['04_banda_blava_-_mar_endins_(club_mix).mp3', 'Banda Blava - Mar Endins (Club Mix)'],
        ['03-banda_blava-mar_endins_(original_extended_vocal_mix)', 'Banda Blava - Mar Endins (Original Extended Vocal Mix)'],
        ['117-Trio-Boom, Boom (Airplay Version)', 'Trio - Boom, Boom (Airplay Version)'],
        ['Banda Blava-Mar Endins', 'Banda Blava - Mar Endins'],
        ['A1. Mar Endins (Kalpa mix) [8m11s] [24bit 96KHz 2ch].flac', 'Mar Endins (Kalpa Mix)'],
        ['Banda Blava - Mar Endins - Radio Edit', 'Banda Blava - Mar Endins (Radio Edit)'],
        ['Banda Blava - Mar Endins [Nit Remix]', 'Banda Blava - Mar Endins (Nit Remix)'],
        ['2-04. Banda Blava - Mar Endins (original mix)', 'Banda Blava - Mar Endins (Original Mix)'],
        ['01 - 01 - Mar Endins', 'Mar Endins'],
        ['Banda Blava - Mar Endins @algu', 'Banda Blava - Mar Endins'],
        ['0777 - 666 - Mar-Endins (Radio Version) (2001)', '666 - Mar-Endins (Radio Version)'],
        ['CD 2 - 06 Banda Blava - Mar Endins', 'Banda Blava - Mar Endins'],
        ['201-banda_blava_-_mar_endins-zzzz', 'Banda Blava - Mar Endins'],
        ['Banda Blava \u200e– Mar Endins - 2016 Remaster', 'Banda Blava - Mar Endins (2016 Remaster)'],
        ['32-Banda Blava - Mar Endins-Top 100 de Ball Vol.2', 'Banda Blava - Mar Endins'],
    ]) assert.equal(net(de), a, de);
});

test('ni el recopilatori ni el disc no surten al nom', () => {
    assert.equal(net('Banda Blava - Estiu al Port (2005) - 06 - Mar Endins'), 'Banda Blava - Mar Endins');
    assert.equal(net('Banda Blava - Estiu al Port - 2023 - 01 - Mar Endins (radio edit)'), 'Banda Blava - Mar Endins (Radio Edit)');
    assert.equal(net('08_va_-_banda_blava_-_mar_endins'), 'Banda Blava - Mar Endins');
    assert.equal(net('Nit de Ball Vol 7 - Mar Endins (Acid mix)'), 'Mar Endins (Acid Mix)');
    assert.equal(net('Banda Blava - Estiu al Port - Mar Endins', { album: 'Estiu al Port' }), 'Banda Blava - Mar Endins');
    assert.equal(net('Various Artists - Banda Blava - Mar Endins'), 'Banda Blava - Mar Endins');
});

test('el que és nom de debò no es toca', () => {
    for (const nom of ['Jean-Luc & C-Bool - House Baby', '7 Years', '99 Globus', '1998', 'Banda Blava - 1998 (Nit Remix)', '50 Homes - A la Pista', 'MAR ENDINS', 'Blink-182', 'Banda Blava - Mar Endins (feat. Trio)', '¿Qué? - Ñandú', '北京 - 夜']) assert.equal(net(nom), nom);
    assert.equal(net(''), ''); assert.equal(net('01'), '01'); assert.equal(net('02 -'), '02 -');
});

test('mana el que porta escrit el fitxer a dins; si no hi és tot, la llista d\'on ve', () => {
    const e = { artista: 'Banda Blava', titol: 'Mar Endins' };
    assert.equal(net('02 - Mar Endins', { etiquetes: e }), 'Banda Blava - Mar Endins');
    assert.equal(net('02 - Mar Endins (Club Mix)', { etiquetes: e }), 'Banda Blava - Mar Endins (Club Mix)', 'la mescla que només diu el fitxer no es perd');
    assert.equal(net('x', { etiquetes: { artista: 'Banda Blava/Trio', titol: 'Banda Blava - Mar Endins - Nit Remix' } }), 'Banda Blava, Trio - Mar Endins (Nit Remix)');
    assert.equal(net('Banda Blava - Mar Endins', { etiquetes: { artista: 'Various Artists', titol: 'Track 01' } }), 'Banda Blava - Mar Endins');
    assert.equal(net('05-x', { etiquetes: { artista: '', titol: 'Nit_Vol.10_-_Mar_Endins_(Dub)' } }), 'Mar Endins (Dub)');
    for (const titol of ['10. Banda Blava - Mar Endins', 'A2 - Mar Endins', '03 - Mar Endins']) assert.equal(net('x', { etiquetes: { ...e, titol } }), 'Banda Blava - Mar Endins', titol);
    // El que hi ha escrit a dins tampoc no es creu a ulls clucs
    for (const [artista, titol, surt] of [
        ['A2. Banda Blava', 'Mar Endins', 'Banda Blava - Mar Endins'],
        ['Banda Blava', 'Mar Endins (Radio Edit) ⧸⧸ GOOD SOURCE ⧸⧸', 'Banda Blava - Mar Endins (Radio Edit)'],
        ['Banda Blava', 'Mar Endins - theme from the motion picture "Estiu"', 'Banda Blava - Mar Endins'],
        ['Banda Blava', 'Mar Endins (From "Estiu" Soundtrack)', 'Banda Blava - Mar Endins'],
        ['Banda Blava', 'Mar Endins Album Interfront 1 (Original Mix)', 'Banda Blava - Mar Endins (Original Mix)'],
        ['Trio', 'Banda Blava - Mar Endins (Trio Remix)', 'Banda Blava - Mar Endins (Trio Remix)'],
        ['Nit de Ball Vol. 3', 'Banda Blava - Mar Endins', 'Banda Blava - Mar Endins'],
        ['AC/DC', 'Mar Endins', 'AC/DC - Mar Endins'],
        ['Banda Blava', 'Nit de Ball Vol. 3 - Mar Endins', 'Banda Blava - Mar Endins'],
        ['www.musica.example', 'Mar Endins', 'Mar Endins'],
    ]) assert.equal(net('x', { etiquetes: { artista, titol } }), surt);
    assert.equal(net('01. Mar Endins (feat. Trio) - Radio Edit'), 'Mar Endins (feat. Trio) (Radio Edit)');
    const pista = { artist: 'Banda Blava', title: 'Mar Endins' };
    assert.equal(net('02 - Mar Endins (Club Mix)', { pista }), 'Banda Blava - Mar Endins (Club Mix)');
    assert.equal(net('02 - Mar Endins', { pista, etiquetes: { artista: 'Trio', titol: 'Mar Endins' } }), 'Trio - Mar Endins');
    // Normalitzar dues vegades no canvia res
    for (const nom of ['04_banda_blava_-_mar_endins_(club_mix)', 'Banda Blava - Mar Endins - Radio Edit']) assert.equal(net(net(nom)), net(nom));
});

const bytes = (...xs) => Uint8Array.from(xs.flatMap(x => (typeof x === 'string' ? [...Buffer.from(x, 'latin1')] : x instanceof Uint8Array ? [...x] : x)));
const n32 = n => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255], le = n => n32(n).reverse(), buf = x => x.buffer.slice(x.byteOffset, x.byteOffset + x.length);
test('l\'etiqueta de dins: MP3 (de les tres menes) i FLAC, i si està trencada no passa res', () => {
    const quadre = (id, cos, sync) => bytes(id, sync ? [0, 0, cos.length >> 7, cos.length & 127] : n32(cos.length), [0, 0], cos), id3 = (v, ...q) => { const c = bytes(...q); return buf(bytes('ID3', [v, 0, 0], [0, 0, c.length >> 7, c.length & 127], c, [255, 251, 0, 0])); };
    const u16 = s => bytes([1, 255, 254], new Uint8Array(Buffer.from(s, 'utf16le'))), u8 = s => bytes([3], new Uint8Array(Buffer.from(s)));
    assert.deepEqual(etiquetes(id3(3, quadre('TIT2', u16('Nit Ñu')), quadre('TPE1', bytes([0], 'Banda')))), { artista: 'Banda', titol: 'Nit Ñu' });
    assert.deepEqual(etiquetes(id3(4, quadre('TPE1', u8('Bandà\0Trio'), true), quadre('TIT2', u8('Nit'), true))), { artista: 'Bandà, Trio', titol: 'Nit' });
    const curt = (id, s) => bytes(id, [0, 0, s.length + 1], [0], s); assert.deepEqual(etiquetes(id3(2, curt('TT2', 'Nit'), curt('TP1', 'Banda'))), { artista: 'Banda', titol: 'Nit' });
    const cs = ['artist=Banda', 'ARTIST=Trio', 'Title=Nit'].map(s => bytes(le(s.length), s)), cos = bytes(le(3), 'ref', le(cs.length), ...cs), flac = bytes('fLaC', [0, 0, 0, 4], [1, 2, 3, 4], [0x84, 0, cos.length >> 8, cos.length & 255], cos);
    assert.deepEqual(etiquetes(buf(flac)), { artista: 'Banda, Trio', titol: 'Nit' });
    for (let i = 0; i < flac.length; i += 3) assert.doesNotThrow(() => etiquetes(buf(flac.slice(0, i))));
    assert.equal(etiquetes(new ArrayBuffer(0)), null); assert.equal(etiquetes(buf(bytes('RIFFxxxx'))), null);
});

test('la imatge de dins: la de la portada si n\'hi ha més d\'una, i quants bytes calen si encara no hi és tota', () => {
    const jpg = n => Uint8Array.from({ length: 400 }, (_, i) => (i < 3 ? [255, 216, 255][i] : (i * n) & 127)), tall = (b, n) => buf(b.slice(0, n));
    const quadre = (id, cos, sync) => bytes(id, sync ? [0, 0, cos.length >> 7, cos.length & 127] : n32(cos.length), [0, 0], cos), id3 = (v, ...q) => { const c = bytes(...q); return bytes('ID3', [v, 0, 0], [0, 0, c.length >> 7, c.length & 127], c, [255, 251]); };
    const apic = (mena, foto) => bytes([0], 'image/jpeg', [0, mena], 'nom', [0], foto), u16 = foto => bytes([1], 'image/png', [0, 3], [255, 254, 65, 0, 0, 0], foto);
    const mp3 = id3(3, quadre('TIT2', bytes([0], 'Nit')), quadre('APIC', apic(4, jpg(1))), quadre('APIC', apic(3, jpg(3))));
    assert.deepEqual(imatge(buf(mp3)), { mena: 'image/jpeg', dades: jpg(3) });
    assert.deepEqual(imatge(buf(id3(4, quadre('APIC', u16(jpg(5)), true)))), { mena: 'image/jpeg', dades: jpg(5) }, 'mana el que és, no el que diu que és');
    assert.deepEqual(imatge(buf(bytes('ID3', [2, 0, 0], [0, 0, 3, 28], 'PIC', [0, 1, 150], [0], 'JPG', [3], [0], jpg(7), [0]))), { mena: 'image/jpeg', dades: jpg(7) });
    assert.deepEqual(imatge(tall(mp3, 100)), { cal: mp3.length - 2 });
    const foto = (mena, f) => bytes(n32(mena), n32(10), 'image/jpeg', n32(0), n32(5), n32(5), n32(24), n32(0), n32(f.length), f), bloc = (k, c) => bytes([k, c.length >> 16, (c.length >> 8) & 255, c.length & 255], c);
    const flac = bytes('fLaC', bloc(0, [1, 2]), bloc(6, foto(4, jpg(1))), bloc(6, foto(3, jpg(9))), bloc(129, [0, 0]), [1, 2, 3]);
    assert.deepEqual(imatge(buf(flac)), { mena: 'image/jpeg', dades: jpg(9) });
    assert.ok(imatge(tall(flac, 300)).cal > 300);
    // Una sola que no és la portada, val més que cap
    assert.deepEqual(imatge(buf(bytes('fLaC', bloc(0x86, foto(0, jpg(2))))))?.dades, jpg(2));
    assert.equal(imatge(buf(bytes('fLaC', bloc(0x80, [1, 2])))), null); assert.equal(imatge(buf(bytes('RIFFxxxx'))), null);
    // Demana sempre més del que té, i mai no peta
    for (const x of [mp3, flac]) for (let i = 0; i < x.length; i += 7) { const r = imatge(tall(x, i)); if (r && r.cal) assert.ok(r.cal > i); }
});
