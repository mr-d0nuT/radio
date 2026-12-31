// Saltar a un punt exacte d'un FLAC o d'un MP3 de qualitat variable al reproductor d'Apple (salt.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const Salt = createRequire(import.meta.url)('../salt.js');
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

// ---------- Fitxers de mentida, amb les capçaleres de debò ----------
const crc8 = xs => xs.reduce((c, x) => { c ^= x; for (let i = 0; i < 8; i++) c = c & 128 ? (c << 1 ^ 7) & 255 : c << 1; return c; }, 0);
/** Trames FLAC de 4096 mostres, cadascuna de `mida` bytes; dins del so n'hi ha una de falsa, amb un altre número. */
function unFlac(quantes, mida = i => 60 + i % 7, total = quantes * 4096) {
    const info = [16, 0, 16, 0, 0, 0, 40, 0, 0, 90, 0x0a, 0xc4, 0x42, 0xf0, total >>> 24, total >>> 16 & 255, total >>> 8 & 255, total & 255, ...Array(16).fill(0)];
    const trama = (n, m) => { const c = [0xff, 0xf8, 0xc9, 0x18, n]; c.push(crc8(c)); while (c.length < m) c.push(n * 31 % 251); return c; };
    const trames = Array.from({ length: quantes }, (_, i) => trama(i, mida(i)));
    trames[1].splice(45, 6, ...trama(99, 6));
    return new Uint8Array([...Buffer.from('fLaC'), 0, 0, 0, 34, ...info, 0x81, 0, 0, 3, 1, 2, 3, ...trames.flat()]);
}
/** Trames MP3 (44,1 kHz): 128 kbps fan 417 bytes, i 192, 626. */
const tramaMp3 = k => { const b = new Uint8Array(k === 192 ? 626 : 417); b.set([0xff, 0xfb, k === 192 ? 0xb0 : 0x90, 0]); return b; };
const unMp3 = (...ks) => Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 5, 9, 9, 9, 9, 9]), ...ks.map(tramaMp3)]);

/** Les mides que diu el MP4, i el so que hi ha on diu que comença. */
async function llegeix(r) {
    const b = Buffer.from(await r.tros.arrayBuffer()), on = n => b.indexOf(n) + 4;
    const quantes = b.readUInt32BE(on('stsz') + 8), mides = Array.from({ length: quantes }, (_, i) => b.readUInt32BE(on('stsz') + 12 + i * 4));
    const inici = b.readUInt32BE(on('stco') + 8);
    return { b, mides, so: b.subarray(inici), inici, mdat: b.readUInt32BE(b.indexOf('mdat') - 4) };
}

test('un FLAC: cada trama a la seva mida, sense confondre-la amb els bytes del so, i ni un byte canviat', async () => {
    const f = unFlac(20), r = await Salt.precis(new Blob([f])), x = await llegeix(r);
    assert.deepEqual(x.mides, Array.from({ length: 20 }, (_, i) => 60 + i % 7));
    assert.ok(Math.abs(r.durada - 20 * 4096 / 44100) < 1e-9);
    assert.ok(x.so.equals(Buffer.from(f.slice(-x.so.length))), 'el so, tal com era');
    assert.equal(x.mdat, x.so.length + 8);
    assert.equal(x.b.toString('latin1', x.inici - 4, x.inici), 'mdat');
    assert.ok(x.b.includes('dfLa'));
});

test('un FLAC tallat o malmès no es toca: val més el salt de sempre', async () => {
    assert.equal(await Salt.precis(new Blob([unFlac(20, undefined, 60 * 44100)])), null);
});

test('un MP3 de qualitat variable, sí; un de fixa ja salta bé, i cap altre format', async () => {
    const r = await Salt.precis(new Blob([unMp3(128, 192, 128, 192)])), x = await llegeix(r);
    assert.deepEqual(x.mides, [417, 626, 417, 626]);
    assert.ok(Math.abs(r.durada - 4 * 1152 / 44100) < 1e-9);
    assert.equal(await Salt.precis(new Blob([unMp3(128, 128, 128, 128)])), null);
    for (const res of ['', 'RIFF....WAVEfmt ', 'OggS....']) assert.equal(await Salt.precis(new Blob([res])), null);
});

test('l\'índex del davant d\'un MP3 no és so', async () => {
    const xing = tramaMp3(128); xing.set(Buffer.from('Xing'), 36);
    const r = await Salt.precis(new Blob([xing, tramaMp3(128), tramaMp3(192), tramaMp3(128)]));
    assert.deepEqual((await llegeix(r)).mides, [417, 626, 417]);
});

// ---------- A la pàgina ----------
const cos = nom => { const i = html.search(new RegExp(`(?:async )?function ${nom}\\(`)); assert.ok(i > 0, nom); return html.slice(i, html.indexOf('\n        }\n', i) + 10); };
const linia = re => re.exec(html)[0];

/** Una cançó de 300 s que sona, i el que en fa la pàgina. */
function pagina({ esApple = true, precis = { tros: 'mp4', durada: 300 }, airplayActiu = false, falla = false } = {}) {
    const st = { stationuuid: 'trk-1', episodi: true, url_resolved: 'http://127.0.0.1:8765/api/stream/1' };
    const c = { esApple, airplayActiu, currentStation: st, desti: null, isFinite, Math, Error, carregues: 0, baixades: 0,
        audio: { currentTime: 7, duration: 300, paused: false, currentSrc: st.url_resolved }, tracksUI: { estatFitxer: () => ({ sencera: true, viu: false }) }, esAppNativa: () => false, toast() {},
        candidates: [st.url_resolved], candIdx: 0, candAutoplay: false, chainFailed: false,
        Salt: { precis: async () => precis }, URL: { createObjectURL: () => 'blob:nou', revokeObjectURL() {} },
        fetch: async () => { c.baixades++; if (falla) throw new Error('xarxa'); return { ok: true, status: 200, blob: async () => ({ size: 9 }) }; },
        loadCandidate() { c.carregues++; } };
    vm.createContext(c);
    vm.runInContext([linia(/let saltPendent = null.*/).replace('let', 'var'), linia(/const esCanco = .*/), linia(/const onVa = .*/), cos('vesA'), cos('carregaSencera'), cos('mouEpisodi')].join('\n').replace(/^const /gm, 'var '), c);
    return c;
}
const espera = () => new Promise(r => setTimeout(r, 10));

test('al reproductor d\'Apple, el salt es fa amb la cançó preparada, i la barra ja hi és mentrestant', async () => {
    const c = pagina();
    c.vesA(287);
    assert.equal(vm.runInContext('onVa()', c), 287);
    assert.equal(c.audio.currentTime, 7, 'l\'altra segueix sonant fins que la nova és a punt');
    await espera();
    assert.deepEqual([c.carregues, c.candidates[0], c.saltPendent.on, c.candAutoplay], [1, 'blob:nou', 287, true]);
    // Un cop preparada, salta de seguida
    c.saltPendent = null; c.audio.currentSrc = 'blob:nou';
    c.vesA(40);
    assert.deepEqual([c.audio.currentTime, c.baixades], [40, 1]);
});

test('dos «+30» seguits en fan seixanta', async () => {
    const c = pagina();
    c.mouEpisodi(30); c.mouEpisodi(30);
    await espera();
    assert.deepEqual([c.saltPendent.on, c.carregues], [67, 1]);
});

test('si ja hi salta bé, si no es pot llegir, per AirPlay o en un altre navegador: el salt de sempre', async () => {
    for (const [cas, baixades] of [[{ precis: null }, 1], [{ falla: true }, 1], [{ airplayActiu: true }, 0], [{ esApple: false }, 0]]) {
        const c = pagina(cas);
        c.vesA(100); await espera();
        assert.deepEqual([c.audio.currentTime, c.carregues, c.baixades, c.saltPendent], [100, 0, baixades, null], JSON.stringify(cas));
    }
    const c = pagina({ precis: null });
    c.vesA(100); await espera(); c.vesA(50); await espera();
    assert.deepEqual([c.audio.currentTime, c.baixades], [50, 1], 'no la torna a llegir a cada salt');
});

test('la durada que el reproductor s\'inventava no mou el punt de la barra', async () => {
    const c = pagina(); c.audio.duration = 600;
    c.vesA(300); await espera();
    assert.equal(c.saltPendent.on, 150);
});

test('la pàgina i la memòria fora de línia porten salt.js', () => {
    assert.match(html, /<script src="salt\.js"><\/script>/);
    assert.match(fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), /'\.\/salt\.js'/);
});
