/*
 * DIRECTE — la cançó que sona en una emissora
 *
 * Com salut.js: el que necessita de la pàgina li arriba de fora, i el que és
 * pur (llegir i filtrar títols) es prova amb Node.
 */
(function (root) {
    'use strict';

    // ---------- Accents malmesos ----------

    // windows-1252 de 0x80 a 0x9F: el que hi ha en lloc d'aquests bytes quan un
    // text UTF-8 s'ha llegit com si fos d'Europa occidental.
    const CP1252 = {
        0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86,
        0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C,
        0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95,
        0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B,
        0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F
    };
    // Un començament de lletra UTF-8 (Â…ô) seguit d'un byte de continuació.
    const SOSPITOS = /[\u00C2-\u00F4][\u0080-\u00BF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013\u2014\u2018-\u201E\u2020-\u2022\u2026\u2030\u2039\u203A\u20AC\u2122]/;

    /**
     * «L'EstaciÃ³» → «L'Estació»: UTF-8 que algun servidor ha codificat dues
     * vegades. Si el text no ho sembla, o no surt UTF-8 vàlid, es queda igual.
     */
    function arreglaText(s) {
        if (typeof s !== 'string' || !SOSPITOS.test(s)) return s;
        const b = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i++) {
            const c = s.charCodeAt(i);
            const x = c <= 0xFF ? c : CP1252[c];
            if (x === undefined) return s;
            b[i] = x;
        }
        try { return new TextDecoder('utf-8', { fatal: true }).decode(b); }
        catch (e) { return s; }
    }

    // ---------- Títols ----------

    const normalitza = s => String(s || '').toLowerCase().normalize('NFD')
        .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
    const lletres = s => (String(s).match(/\p{L}/gu) || []).length;

    /**
     * "Artista - Títol" → { artista, titol, text }. null si no és una cançó:
     * buit, el nom de l'emissora, o un anunci amb una adreça web.
     */
    function parteixTitol(text, nomEmissora) {
        if (typeof text !== 'string') return null;
        const s = arreglaText(text).replace(/\s+/g, ' ').trim();
        if (lletres(s) < 2) return null;
        if (/https?:|www\.|\b[a-z0-9-]{2,}\.(com|net|org|es|cat|fm|info|io)\b/i.test(s)) return null;
        const nom = normalitza(nomEmissora);
        if (nom && normalitza(s) === nom) return null;
        let artista = '', titol = s;
        const i = s.indexOf(' - ');
        if (i > 0) { artista = s.slice(0, i).trim(); titol = s.slice(i + 3).trim(); }
        artista = artista.replace(/\s*,\s*/g, ', ');
        if (!lletres(titol)) { titol = artista; artista = ''; }
        if (lletres(titol) < 2) return null;
        return { artista, titol, text: artista ? artista + ' – ' + titol : titol };
    }

    // ---------- Fonts de títols fora del flux ----------

    /** StreamTheWorld: el punt d'emissió que entén l'API de Triton (sense _SC ni extensió). */
    function muntatgeTriton(url) {
        const m = /^https?:\/\/[^/]*streamtheworld\.com(?::\d+)?\/(?:api\/livestream-redirect\/)?([A-Za-z0-9_]+?)(?:_SC)?(?:\.mp3|\.aac)?(?:\/HLS\/playlist\.m3u8)?(?:[?#].*)?$/i
            .exec(url || '');
        return m ? m[1] : null;
    }

    function llegeixTriton(xml) {
        const prop = nom => {
            const m = new RegExp('name="' + nom + '"><!\\[CDATA\\[([\\s\\S]*?)\\]\\]>').exec(xml || '');
            return m ? m[1].trim() : '';
        };
        const titol = prop('cue_title');
        if (!titol) return null;
        return {
            artista: prop('track_artist_name').replace(/\s*,\s*/g, ', '),
            titol,
            portada: prop('track_cover_url') || null
        };
    }

    /** Icecast: /status-json.xsl llista totes les fonts del servidor; volem la nostra. */
    function llegeixStatusJson(j, url) {
        let fonts = j && j.icestats && j.icestats.source;
        if (!fonts) return null;
        fonts = [].concat(fonts);
        let cami;
        try { cami = new URL(url).pathname; } catch (e) { return null; }
        const titolDe = f => (f && (f.title || f.yp_currently_playing)) || null;
        const f = fonts.find(x => { try { return new URL(x.listenurl).pathname === cami; } catch (e) { return false; } });
        if (f) return titolDe(f);
        return fonts.length === 1 ? titolDe(fonts[0]) : null;
    }

    /**
     * El status-json tal com arriba. N'hi ha que l'envien en latin1 (i llegit
     * com a UTF-8 surt «R�dio»): si el nostre títol hi surt així, es torna a
     * llegir en windows-1252. Llança si no és JSON, com r.json().
     */
    function llegeixStatusBytes(b, url) {
        const llegeix = cod => llegeixStatusJson(JSON.parse(new TextDecoder(cod).decode(b)), url);
        let t = llegeix('utf-8');
        if (typeof t === 'string' && t.includes('\uFFFD')) {
            try { t = llegeix('windows-1252'); } catch (e) {}
        }
        return typeof t === 'string' ? arreglaText(t) : t;
    }

    const syncsafe = (b, i) => ((b[i] & 0x7f) << 21) | ((b[i + 1] & 0x7f) << 14) | ((b[i + 2] & 0x7f) << 7) | (b[i + 3] & 0x7f);
    const u32 = (b, i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];

    function textId3(d) {
        const cos = d.subarray(1);
        let s;
        switch (d[0]) {
            case 1: s = new TextDecoder(cos[0] === 0xfe && cos[1] === 0xff ? 'utf-16be' : 'utf-16le').decode(cos); break;
            case 2: s = new TextDecoder('utf-16be').decode(cos); break;
            case 3: s = new TextDecoder('utf-8').decode(cos); break;
            default: s = new TextDecoder('latin1').decode(cos);
        }
        return s.replace(/^﻿/, '').replace(/\0+$/, '').trim();
    }

    /** Les HLS poden portar ID3 amb l'artista (TPE1) i el títol (TIT2). */
    function llegeixId3(b) {
        if (!b || b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return null;
        const v = b[3];
        const fi = Math.min(b.length, 10 + syncsafe(b, 6));
        let i = 10;
        if (b[5] & 0x40) i += v === 4 ? syncsafe(b, 10) : u32(b, 10) + 4;
        const f = {};
        while (i + 10 <= fi) {
            const id = String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
            if (!/^[A-Z0-9]{4}$/.test(id)) break;
            const n = v === 4 ? syncsafe(b, i + 4) : u32(b, i + 4);
            if (id === 'TIT2' || id === 'TPE1') f[id] = textId3(b.subarray(i + 10, i + 10 + n));
            i += 10 + n;
        }
        if (!f.TIT2) return null;
        return f.TPE1 ? f.TPE1 + ' - ' + f.TIT2 : f.TIT2;
    }

    /** De la cerca d'Apple, la portada a 600 px. */
    function urlPortada(j) {
        const r = j && j.results && j.results[0];
        const u = r && r.artworkUrl100;
        return u ? u.replace(/100x100(bb)?/, '600x600$1') : null;
    }

    const Directe = {
        parteixTitol, arreglaText, muntatgeTriton, llegeixTriton, llegeixStatusJson, llegeixStatusBytes,
        llegeixId3, urlPortada
    };


    root.Directe = Directe;
    if (typeof module === 'object' && module.exports) module.exports = Directe;
})(typeof globalThis !== 'undefined' ? globalThis : this);
