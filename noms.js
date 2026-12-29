/*
 * NOMS — com es diu una cançó
 *
 * Un sol format per a totes, el de sempre: «Artista - Títol (Mescla)». Ni el número de pista, ni el recopilatori, ni la
 * qualitat, ni qui la va penjar. Mana el que el fitxer porta escrit a dins; si no hi és, la llista d'on ve; i si no, el nom
 * del fitxer. Només canvia el que es veu: el fitxer no es toca.
 */
(function (root) {
    'use strict';
    const MESCLA = /\b(?:re)?mix\b|\bremix\w*|\bedit\b|\bversi[oó]n?\b|\bdub\b|\bbootleg\b|\brework\b|\bmash-?up\b|\binstrumental\b|\bextended\b|\bacapella\b|\bvip\b/i;
    const QUALITAT = /^(?:(?:\d+m\d+s|\d+(?:[.,]\d+)?\s*(?:bits?|k?hz|kbps|ch|bpm)|flac|mp3|wav|web|320|v0|lossless|hq|hd|official (?:music |lyric )?(?:video|audio)|explicit)[\s,/-]*)+$/i;
    const VARIS = /^(?:v\.?\s?a\.?|various(?: artists?)?|varios(?: artistas)?|varis(?: artistes)?|unknown(?: artist)?|artista desconocido|artista desconegut)$/i;
    const RECOPILATORI = /\bvol(?:ume|umen|um)?\b\.?\s*\d+|\b(?:compilation|recopilatori[o]?|greatest hits|grandes [eé]xitos)\b/i;
    const BUIT = /^(?:track|pista|audio|title|untitled|sin t[ií]tulo)?\s*\d*$/i;
    const NUMERO = /^(?:[a-d]\d{1,2}|\d{1,2}-\d{1,2}|\d{1,4})(?:\s*[.)]\s*|\s+-\s+|-(?=\D))|^0\d{1,3}\s+/i;
    const WEB = /\b(?:www\.\S+|\S+\.(?:com|net|org|info|ru)\b)/i;
    const mida = s => s.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/\(\s*\)|\[\s*\]/g, '').trim();
    const majuscula = s => s.replace(/(^|[\s(\[/&-])(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase());
    const clau = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

    /** Fora el que no és nom: guions baixos, qualitats, i la marca de qui el va penjar. */
    function renta(s) {
        s = String(s || '').replace(/_/g, ' ').replace(/\s*(?:⧸⧸|\/\/).*$/, '').replace(/\s[\u200e\u200f]*[–—][\u200e\u200f]*\s/g, ' - ').replace(/\[([^\]]*)\]|\(([^)]*)\)/g, (tot, a, b) => (QUALITAT.test((a ?? b).trim()) ? ' ' : tot));
        return mida(s.replace(/\s+-\s+(?:main |love )?(?:theme |music |song )?from (?:the )?(?:motion picture|movie|film|original|soundtrack|tv)\b.*$|\s*[([](?:theme |music )?from [^)\]]*(?:soundtrack|motion picture|movie|film)[^)\]]*[)\]]/i, '').replace(/\s+album\s+\S+(?:\s+\d+)?(?=\s*(?:\(|$))/i, '').replace(/\s+@\S+\s*$/, '').replace(/-z{3,}\s*$|(?<=\))-[a-z\d]{2,8}\s*$/i, '').replace(/\s*\((?:19|20)\d\d\)/g, '').replace(/(\S)\s*-\s*[^-]*\bvol(?:ume|umen)?\b\.?\s*\d+\s*$/i, '$1').replace(/[-\s]+\d+\s*bit[-\s]+[\d.,]+\s*khz\s*$/i, ''));
    }
    /** El títol, amb la mescla entre parèntesis: «Títol - X Remix» i «Títol [X Remix]» són «Títol (X Remix)». */
    function titolDe(s) {
        s = mida(s.replace(/\[([^\]]*)\]/g, (tot, d) => (MESCLA.test(d) ? '(' + d + ')' : ' ')));
        const i = s.lastIndexOf(' - ');
        if (i > 0 && (MESCLA.test(s.slice(i)) || /\bremaster/i.test(s.slice(i))) && !/[()]/.test(s.slice(i))) s = s.slice(0, i) + ' (' + s.slice(i + 3).trim() + ')';
        return s.replace(/\(([^()]*)\)/g, (tot, d) => (MESCLA.test(d) ? '(' + majuscula(d) + ')' : tot));
    }

    /** Un nom de fitxer, en { artista, titol }. */
    function parteix(nom, album = '') {
        const escena = /_/.test(nom) || /^[^\s]+$/.test(nom);
        let s = renta(nom).replace(/^(?:cd|dis[ck])\s*\d+\s*[-.]?\s*(?=\d)/i, '');
        // El número de pista, de vegades dos cops. Un número amb només un espai pot ser del títol: «7 Years»
        for (let i = 0; i < 2; i++) { const t = s.replace(i ? /^\d{1,2}(?:\s*[.)]\s+|\s+-\s+)/ : NUMERO, ''); if (t && !BUIT.test(t) && !/^\W*$/.test(t)) s = t; }
        s = s.replace(/^(?:19|20)\d\d\s+(?=[^-(]+ - )/, '');
        let xs = s.split(/\s+-\s+/);
        if (xs.length === 1) {
            const ys = s.split('-').map(y => y.trim()), paraules = y => y.split(/\s+/).length;
            if (ys.length > 1 && ys.every(Boolean) && !/^\d+$/.test(ys[ys.length - 1]) && (escena ? ys.length === 2 || /\s/.test(s) : ys.length === 2 && paraules(ys[0]) + paraules(ys[1]) > 2 && paraules(ys[1]) > 1)) xs = [ys[0], ys.slice(1).join('-')];
        }
        xs = xs.filter(Boolean);
        // «Títol - Radio Edit» no és de cap artista que es digui com el títol
        if (xs.length === 2 && MESCLA.test(xs[1]) && !/[()]/.test(xs[1]) && xs[1].split(' ').length < 4) return { artista: '', titol: titolDe(xs.join(' - ')) };
        // «Artista - Disc - 06 - Títol»: el que hi ha entre l'artista i el número és el disc
        let n = -1; xs.forEach((x, i) => { if (i && i < xs.length - 1 && /^(?:[a-d]?\d{1,2}|\d{1,2}-\d{1,2})$/i.test(x)) n = i; });
        if (n > 0) xs = [xs[0], ...xs.slice(n + 1)];
        const val = x => !VARIS.test(x) && !RECOPILATORI.test(x.replace(/\([^)]*\)/g, ''));
        while (xs.length > 1 && !val(xs[0])) xs.shift();
        if (xs.length > 2 && album) { const d = clau(renta(album)), ys = xs.filter((x, i) => !i || i === xs.length - 1 || clau(x) !== d); if (ys.length > 1) xs = ys; }
        const minuscules = xs.join('') === xs.join('').toLowerCase() ? majuscula : x => x;
        return { artista: xs.length > 1 ? minuscules(xs[0]) : '', titol: minuscules(titolDe(xs.slice(xs.length > 1 ? 1 : 0).join(' - '))) };
    }
    const junta = x => (x.artista ? x.artista + ' - ' : '') + x.titol;

    /**
     * El nom d'una cançó. `nom`: el del fitxer; `album`, la carpeta on és; `etiquetes`: { artista, titol } de dins del fitxer;
     * `pista`: { artist, title } de la llista d'on ve.
     */
    function estandard({ nom = '', album = '', etiquetes: e = null, pista = null } = {}) {
        const cru = String(nom).trim(), f = parteix(cru.replace(/\.(?:flac|mp3|m4a|wav|ogg|opus|aac|aiff?)$/i, ''), album);
        const bo = s => { const x = renta(s).replace(/^[a-d]?\d{1,2}[.)]\s+/i, '').replace(/\s*;\s*(?=\S)|\s+\/\s+|(?<=[^\s/]{4})\/(?=[^\s/]{4})|(?<=\s\S*)\/(?=\S{4})/g, ', ').replace(/\s+\?+$/, ''); return x && !VARIS.test(x) && !RECOPILATORI.test(x) && !WEB.test(x) ? x : ''; };
        let artista = '', titol = '';
        if (e && e.titol && !BUIT.test(e.titol.trim())) {
            artista = bo(e.artista);
            const t = parteix(e.titol);
            if (!artista || (/^[a-d]\d{1,2}$/i.test(artista) && t.artista)) ({ artista, titol } = t);
            else {
                titol = renta(e.titol);
                const sense = titol.replace(/^(?:[a-d]?\d{1,2})(?:[.)]\s+|\s+-\s+)/i, ''); if (sense) titol = sense;
                // «Artista - Títol» a dins del títol: l'artista ja hi és
                const i = titol.indexOf(' - ');
                if (i > 0 && (clau(artista).includes(clau(titol.slice(0, i))) || /^\d+$/.test(titol.slice(0, i)))) titol = titol.slice(i + 3);
                const trossos = titol.split(' - ');
                if (trossos.length > 1 && (RECOPILATORI.test(trossos[0]) || VARIS.test(trossos[0]))) titol = trossos.slice(1).join(' - ');
                titol = titolDe(titol);
                // Qui la remescla no n'és l'artista: «Trio - Banda - Títol (Trio Remix)»
                const m = / - .*\(([^()]*)\)$/.exec(titol);
                if (m && MESCLA.test(m[1]) && clau(m[1]).startsWith(clau(artista))) { const j = titol.indexOf(' - '); artista = titol.slice(0, j); titol = titol.slice(j + 3); }
            }
        }
        if ((!artista || !titol) && pista && pista.artist && pista.title) { artista = bo(pista.artist); titol = titolDe(renta(pista.title)); }
        if (!titol) return f.titol && !/^\W*$/.test(f.titol) ? junta(f) : cru;
        if (!artista && f.artista && clau(f.titol).startsWith(clau(titol).split(' ')[0])) artista = f.artista;
        // Quina mescla és, si només ho diu el fitxer
        const m = !MESCLA.test(titol) && /\(([^()]*)\)\s*$/.exec(f.titol);
        if (m && MESCLA.test(m[1])) titol += ' ' + m[0].trim();
        if (artista + titol === (artista + titol).toLowerCase()) { artista = majuscula(artista); titol = majuscula(titol); }
        return junta({ artista, titol });
    }

    // ---- El que porta escrit a dins
    /** Les etiquetes dels primers bytes d'un MP3 o un FLAC: { artista, titol }, o null. */
    function etiquetes(cap) {
        const b = new Uint8Array(cap), v = new DataView(cap), n = b.length, lletres = (a, z) => String.fromCharCode(...b.subarray(a, z)), t = { artista: [], titol: [] };
        const surt = () => { const x = { artista: t.artista.filter(Boolean).join(', '), titol: t.titol.find(Boolean) || '' }; return x.artista || x.titol ? x : null; };
        if (n > 10 && lletres(0, 3) === 'ID3') {
            const ver = b[3], sync = i => b[i] << 21 | b[i + 1] << 14 | b[i + 2] << 7 | b[i + 3], fi = Math.min(n, 10 + sync(6)), L = ver === 2 ? 3 : 4, H = ver === 2 ? 6 : 10;
            let p = 10 + (ver > 2 && b[5] & 64 && n > 14 ? (ver === 4 ? sync(10) : v.getUint32(10) + 4) : 0);
            while (p + H < fi) {
                const id = lletres(p, p + L), llarg = ver === 2 ? b[p + 3] << 16 | b[p + 4] << 8 | b[p + 5] : ver === 4 ? sync(p + 4) : v.getUint32(p + 4);
                if (!/^[A-Z0-9]+$/.test(id) || llarg <= 0) break;
                const on = { TPE1: 'artista', TP1: 'artista', TIT2: 'titol', TT2: 'titol' }[id], z = p + H + llarg;
                if (on && z <= n) {
                    const e = b[p + H], cos = b.subarray(p + H + 1, z), be = e === 2 || (e === 1 && cos[0] === 254);
                    t[on].push(...new TextDecoder(e === 0 ? 'windows-1252' : e === 3 ? 'utf-8' : be ? 'utf-16be' : 'utf-16le').decode(cos).replace(/^\ufeff/, '').split('\0').map(x => x.trim()));
                }
                p = z;
            }
            return surt();
        }
        if (n > 8 && lletres(0, 4) === 'fLaC') for (let p = 4; p + 4 < n;) {
            const mena = b[p] & 127, darrer = b[p] & 128, llarg = b[p + 1] << 16 | b[p + 2] << 8 | b[p + 3];
            if (mena === 4) {
                let q = p + 4; if (q + 4 > n) break;
                q += 4 + v.getUint32(q, true); if (q + 4 > n) break;
                let quants = v.getUint32(q, true); q += 4;
                for (; quants-- > 0 && q + 4 <= n;) {
                    const m = v.getUint32(q, true); q += 4; if (q + m > n) break;
                    if (m < 2000) { const s = new TextDecoder().decode(b.subarray(q, q + m)), i = s.indexOf('='), on = { artist: 'artista', title: 'titol' }[s.slice(0, i).toLowerCase()]; if (on) t[on].push(s.slice(i + 1).trim()); }
                    q += m;
                }
                break;
            }
            if (darrer) break;
            p += 4 + llarg;
        }
        return surt();
    }

    /**
     * La imatge que porta a dins un MP3 o un FLAC, a partir dels primers bytes: { mena, dades }; { cal: quants bytes } si encara no hi és
     * tota; null si no n'hi ha cap. Si n'hi ha més d'una, la de la portada (la 3).
     */
    function imatge(cap) {
        const b = new Uint8Array(cap), v = new DataView(cap), n = b.length, lletres = (a, z) => String.fromCharCode(...b.subarray(a, Math.min(z, a + 64)));
        const fi0 = (i, z, dos) => { for (; i + (dos ? 1 : 0) < z; i += dos ? 2 : 1) if (!b[i] && (!dos || !b[i + 1])) return i + (dos ? 2 : 1); return z; };
        const menaDe = (s, d) => (d[0] === 0x89 ? 'image/png' : d[0] === 0xff && d[1] === 0xd8 ? 'image/jpeg' : /^image\/[a-z+.-]+$/i.test(s) ? s.toLowerCase() : 'image/jpeg');
        let segona = null;
        const troba = (tipus, mena, dades) => { if (dades.length < 100) return null; const x = { mena: menaDe(mena, dades), dades: dades.slice() }; if (tipus === 3) return x; segona = segona || x; return null; };
        if (n < 10) return null;
        if (lletres(0, 3) === 'ID3') {
            const ver = b[3], sync = i => b[i] << 21 | b[i + 1] << 14 | b[i + 2] << 7 | b[i + 3], fi = 10 + sync(6), L = ver === 2 ? 3 : 4, H = ver === 2 ? 6 : 10;
            if (n < fi) return { cal: fi };
            let p = 10 + (ver > 2 && b[5] & 64 ? (ver === 4 ? sync(10) : v.getUint32(10) + 4) : 0);
            while (p + H < fi) {
                const id = lletres(p, p + L), llarg = ver === 2 ? b[p + 3] << 16 | b[p + 4] << 8 | b[p + 5] : ver === 4 ? sync(p + 4) : v.getUint32(p + 4), z = p + H + llarg;
                if (!/^[A-Z0-9]+$/.test(id) || llarg <= 0 || z > fi) break;
                if (id === 'APIC' || id === 'PIC') {
                    let i = p + H + (ver === 4 && b[p + 9] & 1 ? 4 : 0);
                    const dos = b[i] === 1 || b[i] === 2, m = ver === 2 ? i + 4 : fi0(i + 1, z), mena = ver === 2 ? '' : lletres(i + 1, m - 1), on = fi0(m + 1, z, dos);
                    let dades = b.subarray(on, z);
                    // Alguns hi posen un zero darrere de cada 255 perquè cap aparell no s'hi confongui
                    if (b[5] & 128 || (ver === 4 && b[p + 9] & 2)) dades = dades.filter((x, k) => x || dades[k - 1] !== 255);
                    const x = troba(b[m], mena, dades); if (x) return x;
                }
                p = z;
            }
            return segona;
        }
        if (lletres(0, 4) !== 'fLaC') return null;
        for (let p = 4; ;) {
            if (p + 4 > n) return segona || { cal: p + 4096 };
            const llarg = b[p + 1] << 16 | b[p + 2] << 8 | b[p + 3], z = p + 4 + llarg;
            if ((b[p] & 127) === 6) {
                if (z > n) return { cal: z + 4 };
                const l1 = v.getUint32(p + 8), q = p + 12 + l1; if (q + 4 > z) return segona;
                const r = q + 4 + v.getUint32(q) + 16; if (r + 4 > z) return segona;
                const x = troba(v.getUint32(p + 4), lletres(p + 12, q), b.subarray(r + 4, Math.min(z, r + 4 + v.getUint32(r)))); if (x) return x;
            }
            if (b[p] & 128) return segona;
            p = z;
        }
    }

    /** Els primers `n` bytes d'un cos de resposta, i es deixa córrer la resta. */
    async function primers(cos, n) {
        const l = cos.getReader(), xs = [];
        let q = 0;
        while (q < n) { const { done, value } = await l.read(); if (done) break; xs.push(value); q += value.length; }
        l.cancel().catch(() => {});
        const b = new Uint8Array(Math.min(q, n));
        let p = 0; for (const x of xs) { b.set(x.subarray(0, b.length - p), p); p = Math.min(b.length, p + x.length); }
        return b.buffer;
    }

    const api = { estandard, etiquetes, imatge, primers };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.Noms = api;
})(typeof window !== 'undefined' ? window : globalThis);
