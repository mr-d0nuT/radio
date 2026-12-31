/*
 * SALT — anar a un punt exacte d'una cançó, al reproductor d'Apple
 *
 * Safari i l'app per a Mac no llegeixen on és cada segon d'un FLAC o d'un MP3 de qualitat variable: ho calculen a ull. En
 * saltar, el so queia fins a mig minut lluny del que deia la barra, i la cançó encara sonava quan ja marcava el final. El
 * mateix so dins d'un MP4, que porta escrit on comença cada tros, salta bé. Aquí s'hi posa, sense tocar-ne ni un byte.
 */
(function (root) {
    'use strict';
    const MASSA = 800e6;                        // més gran, no val la pena tenir-lo tot a la memòria
    const lletres = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));
    /** On s'acaba l'etiqueta ID3 del davant, si n'hi ha. */
    const desprésId3 = b => (lletres(b, 0, 3) === 'ID3' ? 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | b[9] & 127) + (b[5] & 16 ? 10 : 0) : 0);

    // ---------- FLAC ----------
    const CRC8 = Uint8Array.from({ length: 256 }, (_, x) => { for (let i = 0; i < 8; i++) x = x & 128 ? (x << 1 ^ 7) & 255 : x << 1; return x; });

    /** La capçalera d'una trama FLAC a `i`: { mostres, numero, variable }; null si allà no n'hi ha cap. */
    function tramaFlac(b, i) {
        if (b[i] !== 0xff || (b[i + 1] & 0xfe) !== 0xf8 || b[i + 3] & 1) return null;
        const mida = b[i + 2] >> 4, freq = b[i + 2] & 15;
        if (!mida || freq === 15 || b[i + 3] >> 4 > 10) return null;
        let p = i + 4, n = b[p++], mes = 0;
        if (n >= 0xc0) { while (n & 0x40 >> mes) mes++; n &= 0x3f >> mes; } else if (n >= 0x80) return null;
        for (; mes; mes--) { if ((b[p] & 0xc0) !== 0x80) return null; n = n * 64 + (b[p++] & 63); }
        let mostres = mida === 1 ? 192 : mida < 6 ? 576 << mida - 2 : 256 << mida - 8;
        if (mida === 6) mostres = b[p++] + 1; else if (mida === 7) { mostres = (b[p] << 8 | b[p + 1]) + 1; p += 2; }
        p += freq === 12 ? 1 : freq > 12 ? 2 : 0;
        let crc = 0;
        for (let k = i; k < p; k++) crc = CRC8[crc ^ b[k]];
        return crc === b[p] ? { mostres, numero: n, variable: b[i + 1] & 1 } : null;
    }

    function flac(b) {
        let i = desprésId3(b), info = null, ultim = false;
        if (lletres(b, i, 4) !== 'fLaC') return null;
        for (i += 4; !ultim && i < b.length; i += 4 + (b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3])) {
            ultim = b[i] > 127;
            if (!(b[i] & 127)) info = b.slice(i + 4, i + 38);
        }
        if (!info) return null;
        const freq = info[10] << 12 | info[11] << 4 | info[12] >> 4, total = (info[13] & 15) * 2 ** 32 + (info[14] << 24 | info[15] << 16 | info[16] << 8 | info[17]) * 1 + (info[14] > 127 ? 2 ** 32 : 0);
        const minim = Math.max(8, info[4] << 16 | info[5] << 8 | info[6]);
        const primera = tramaFlac(b, i);
        if (!primera || !freq) return null;
        const inici = i, mides = [], durades = [];
        let ara = primera, fetes = 0;
        for (;;) {
            // La següent és on n'hi ha una de ben feta i amb el número que toca: dins del so també hi pot haver aquests bytes
            const toca = ara.numero + (ara.variable ? ara.mostres : 1);
            let j = b.indexOf(0xff, i + minim), nova = null;
            while (j >= 0 && !((nova = tramaFlac(b, j)) && nova.numero === toca)) { nova = null; j = b.indexOf(0xff, j + 1); }
            mides.push((nova ? j : b.length) - i); durades.push(ara.mostres); fetes += ara.mostres;
            if (!nova) break;
            i = j; ara = nova;
        }
        if (total && Math.abs(total - fetes) > freq) return null;      // està malmès: més val no tocar-lo
        const canals = (info[12] >> 1 & 7) + 1, bits = ((info[12] & 1) << 4 | info[13] >> 4) + 1;
        return { marca: 'isom', freq, inici, mides, durades,
            entrada: caixa('fLaC', [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0], u16(canals), u16(bits), u32(0), u16(freq > 65535 ? 0 : freq), u16(0), caixa('dfLa', u32(0), [0x80, 0, 0, 34], info)) };
    }

    // ---------- MP3 ----------
    const K1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], K2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];

    /** La trama MP3 que hi ha a `i`: { mida, mostres, freq, kbps, canals }; null si no n'hi ha cap. */
    function tramaMp3(b, i) {
        if (b[i] !== 0xff || (b[i + 1] & 0xe6) !== 0xe2) return null;
        const v = b[i + 1] >> 3 & 3, k = b[i + 2] >> 4, f = b[i + 2] >> 2 & 3;
        if (v === 1 || !k || k === 15 || f === 3) return null;
        const kbps = (v === 3 ? K1 : K2)[k], freq = [44100, 48000, 32000][f] >> (v === 3 ? 0 : v === 2 ? 1 : 2), mostres = v === 3 ? 1152 : 576;
        return { mida: Math.floor(mostres / 8 * kbps * 1000 / freq) + (b[i + 2] >> 1 & 1), mostres, freq, kbps, canals: b[i + 3] >> 6 === 3 ? 1 : 2 };
    }

    function mp3(b) {
        let i = desprésId3(b), a = null;
        // La primera és de debò si al darrere n'hi ha una altra d'igual
        for (const fi = i + 262144; i < fi && i < b.length; i++) {
            a = tramaMp3(b, i);
            const c = a && tramaMp3(b, i + a.mida);
            if (c && c.freq === a.freq) break;
            a = null;
        }
        if (!a) return null;
        const cap = lletres(b, i, Math.min(a.mida, 200));
        if (/Xing|Info|VBRI/.test(cap)) i += a.mida;                   // no és so: és l'índex
        const inici = i, mides = [], durades = [], freq = a.freq, canals = a.canals;
        let igual = true, kbps = 0;
        while (i < b.length) {
            const x = tramaMp3(b, i);
            if (x && x.freq === freq) {
                if (i + x.mida > b.length) break;
                if (kbps && x.kbps !== kbps) igual = false;
                kbps = x.kbps; mides.push(x.mida); durades.push(x.mostres); i += x.mida;
                continue;
            }
            // Brossa pel mig: s'enganxa a la d'abans. Si ja no en ve cap més, és el final
            let j = i + 1;
            const fi = Math.min(b.length, i + 65536);
            for (let y; j < fi; j++) if ((y = tramaMp3(b, j)) && y.freq === freq && tramaMp3(b, j + y.mida)) break;
            if (j >= fi || !mides.length) break;
            mides[mides.length - 1] += j - i; i = j; igual = false;
        }
        if (igual || !mides.length) return null;                       // de qualitat fixa: ja salta bé tot sol
        return { marca: 'qt  ', freq, inici, mides, durades,
            entrada: caixa('.mp3', [0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0], u16(canals), u16(16), u16(65534), u16(0), u16(freq), u16(0), u32(durades[0]), u32(0), u32(0), u32(2)) };
    }

    // ---------- MP4 ----------
    const u16 = n => [n >> 8 & 255, n & 255], u32 = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255];
    const text = s => [...s].map(c => c.charCodeAt(0));
    function caixa(nom, ...parts) {
        const mida = parts.reduce((n, p) => n + p.length, 8), b = new Uint8Array(mida);
        b.set(u32(mida)); b.set(text(nom), 4);
        let p = 8;
        for (const x of parts) { b.set(x, p); p += x.length; }
        return b;
    }
    const enters = xs => { const v = new DataView(new ArrayBuffer(xs.length * 4)); xs.forEach((x, i) => v.setUint32(i * 4, x)); return new Uint8Array(v.buffer); };
    const MATRIU = [...u32(65536), ...u32(0), ...u32(0), ...u32(0), ...u32(65536), ...u32(0), ...u32(0), ...u32(0), ...u32(0x40000000)];

    /** Tot el que va davant del so: què és, quant dura i on comença cada tros. */
    function davant({ marca, freq, mides, durades, entrada }) {
        const total = durades.reduce((a, b) => a + b, 0), ms = Math.round(total / freq * 1000), bytes = mides.reduce((a, b) => a + b, 0);
        const seguides = [];
        for (const d of durades) { const u = seguides[seguides.length - 1]; if (u && u[1] === d) u[0]++; else seguides.push([1, d]); }
        const moov = on => caixa('moov',
            caixa('mvhd', u32(0), u32(0), u32(0), u32(1000), u32(ms), u32(65536), u16(256), u16(0), u32(0), u32(0), MATRIU, new Uint8Array(24), u32(2)),
            caixa('trak',
                caixa('tkhd', u32(3), u32(0), u32(0), u32(1), u32(0), u32(ms), u32(0), u32(0), u16(0), u16(0), u16(256), u16(0), MATRIU, u32(0), u32(0)),
                caixa('mdia',
                    caixa('mdhd', u32(0), u32(0), u32(0), u32(freq), u32(total), u16(0x55c4), u16(0)),
                    caixa('hdlr', u32(0), marca === 'qt  ' ? text('mhlr') : u32(0), text('soun'), u32(0), u32(0), u32(0), [0]),
                    caixa('minf',
                        caixa('smhd', u32(0), u32(0)),
                        caixa('dinf', caixa('dref', u32(0), u32(1), caixa('url ', u32(1)))),
                        caixa('stbl',
                            caixa('stsd', u32(0), u32(1), entrada),
                            caixa('stts', u32(0), u32(seguides.length), enters(seguides.flat())),
                            caixa('stsc', u32(0), u32(1), u32(1), u32(mides.length), u32(1)),
                            caixa('stsz', u32(0), u32(0), u32(mides.length), enters(mides)),
                            caixa('stco', u32(0), u32(1), u32(on)))))));
        const ftyp = caixa('ftyp', text(marca), u32(512), text(marca), text(marca === 'qt  ' ? 'qt  ' : 'mp41'));
        const on = ftyp.length + moov(0).length + 8;
        return { cap: [ftyp, moov(on), new Uint8Array([...u32(bytes + 8), ...text('mdat')])], bytes, durada: total / freq };
    }

    /** La mateixa cançó, a punt per saltar-hi: { tros, durada }. null si no li cal, o si no és ni FLAC ni MP3. */
    async function precis(tros) {
        if (!tros || tros.size > MASSA) return null;
        try {
            const b = new Uint8Array(await tros.arrayBuffer()), x = flac(b) || mp3(b);
            if (!x) return null;
            const { cap, bytes, durada } = davant(x);
            return { tros: new Blob([...cap, b.subarray(x.inici, x.inici + bytes)], { type: 'audio/mp4' }), durada };
        } catch (e) { return null; }
    }

    const Salt = { precis };
    root.Salt = Salt;
    if (typeof module === 'object' && module.exports) module.exports = Salt;
})(typeof globalThis !== 'undefined' ? globalThis : this);
