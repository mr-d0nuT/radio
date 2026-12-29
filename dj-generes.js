/*
 * DJ, ELS GÈNERES — cada música es mescla a la seva manera
 *
 * D'on surt: el que hagi dit la mà, l'etiqueta del fitxer si diu res de concret, o el que se sent.
 * Què en surt: un perfil. Quines rutines li van (0…10), quants cops duren les mescles i quant s'hi
 * pot estirar una cançó sense que es noti. Entre dos mons diferents es fa un pont.
 */
(function (root) {
    'use strict';

    const pes = (blend, doble, tasta, veu, redoble, talls, rescat, capes = 0, respir = 0, resposta = 0, anada = 0, flota = 0, alhora = 0, bandes = 0, escalada = 0, engany = 0, quequeig = 0, scratch = 0) => ({ blend, doble, tasta, veu, redoble, talls, rescat, capes, respir, resposta, anada, flota, alhora, bandes, escalada, engany, quequeig, scratch });      // de capes en endavant, a dj-pastis.js; d'escalada, a dj-moments.js
    const PERFILS = {
        house: { nom: 'House / Techno', familia: 'pista', pesos: pes(10, 8, 3, 3, 3, 1, 1, 6, 5, 1, 1, 7, 2, 9, 2, 1, 2, 2), llargs: [64, 32], estira: .06 },
        trance: { nom: 'Eurodance / Trance', familia: 'pista', pesos: pes(6, 3, 8, 7, 9, 3, 2, 8, 8, 2, 3, 9, 5, 6, 7, 5, 6, 4), llargs: [64, 48, 32, 16], estira: .07 },
        makina: { nom: 'Màkina', familia: 'pista', pesos: pes(4, 2, 8, 7, 10, 5, 3, 10, 9, 3, 4, 10, 6, 5, 8, 5, 6, 6), llargs: [64, 32, 16], estira: .06 },
        disco: { nom: 'Disco / Funk', familia: 'groove', pesos: pes(7, 3, 3, 3, 2, 2, 4, 2, 3), llargs: [64, 48, 32], estira: .04 },
        pop: { nom: 'Pop / Urbà', familia: 'canco', pesos: pes(3, 0, 6, 5, 2, 6, 6), llargs: [32, 16, 8, 4], estira: .05 },
        rock: { nom: 'Rock / Indie', familia: 'canco', pesos: pes(1, 0, 1, 2, 0, 2, 10), llargs: [16, 8, 4], estira: .03 },
        mig: { nom: 'Intermedi', familia: '', pesos: pes(6, 2, 3, 3, 3, 1, 4, 3, 4, 0, 0, 0, 0, 0, 1, 0, 1, 1), llargs: [64, 48, 32], estira: .05 },
    };

    /** El primer que casa mana: «Hard House» abans que «House», i «Pop Rock» és pop. */
    const DITS = [
        ['makina', /m[aà]kina|happy ?hardcore|hardcore|gabber|hardstyle|newstyle|bakalao|poky/],
        ['trance', /trance|eurodance|euro ?house|italo ?dance|hands ?up|hard ?house|hard ?dance|jumpstyle|bounce/],
        ['house', /house|techno|garage|electro\b|minimal|progressive|breaks?\b|drum ?(and|&|n) ?bass|dubstep/],
        ['disco', /disco|funk|soul|boogie|motown|r ?&? ?n ?& ?b soul/],
        ['pop', /reggaet|urban|latin|trap\b|hip.?hop|rap\b|r ?& ?b|rumba|flamenc|salsa|bachata|cumbia|pop\b/],
        ['rock', /rock|indie|alternativ|punk|metal|grunge|folk|cantautor|singer/],
    ];
    /** Diuen que és de ballar, però no de quina mena: ho decideix l'oïda. */
    const VAGUES = /electronic|electr[oò]nica|dance|club|edm/;

    /** Una etiqueta de gènere, «Hard Trance;Trance»: { genere, vaga }. genere null si no diu res. */
    function deEtiqueta(text) {
        const parts = String(text || '').toLowerCase().split(/[;,\/|\0]+/).map(x => x.trim()).filter(Boolean), vots = {};
        for (const x of parts) { const d = DITS.find(([, r]) => r.test(x)); if (d) vots[d[0]] = (vots[d[0]] || 0) + 1; }
        const bo = Object.keys(vots).sort((a, b) => vots[b] - vots[a])[0] || null;       // en empat, el que han dit primer
        return { genere: bo, vaga: !bo && parts.some(x => VAGUES.test(x)) };
    }

    // ---- Què diu el fitxer
    const GENERES_ID3 = 'Blues|Classic Rock|Country|Dance|Disco|Funk|Grunge|Hip-Hop|Jazz|Metal|New Age|Oldies|Other|Pop|R&B|Rap|Reggae|Rock|Techno|Industrial|Alternative|Ska|Death Metal|Pranks|Soundtrack|Euro-Techno|Ambient|Trip-Hop|Vocal|Jazz+Funk|Fusion|Trance|Classical|Instrumental|Acid|House|Game|Sound Clip|Gospel|Noise|AlternRock|Bass|Soul|Punk|Space|Meditative|Instrumental Pop|Instrumental Rock|Ethnic|Gothic|Darkwave|Techno-Industrial|Electronic|Pop-Folk|Eurodance|Dream|Southern Rock|Comedy|Cult|Gangsta|Top 40|Christian Rap|Pop/Funk|Jungle|Native American|Cabaret|New Wave|Psychadelic|Rave'.split('|');
    const text = (b, a, z, com) => { try { return new TextDecoder(com).decode(b.subarray(a, z)); } catch { return ''; } };

    /** L'etiqueta de gènere d'un MP3 (ID3v2), un FLAC o un M4A. '' si no n'hi ha. No descodifica res. */
    function etiqueta(dades) {
        try {
            const b = new Uint8Array(dades), v = new DataView(b.buffer, b.byteOffset, b.byteLength), sig = (i, s) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
            const mou7 = i => (b[i] & 127) << 21 | (b[i + 1] & 127) << 14 | (b[i + 2] & 127) << 7 | (b[i + 3] & 127);
            let i = 0;
            if (sig(0, 'ID3')) {
                const ver = b[3], fi = Math.min(b.length, 10 + mou7(6)), vell = ver === 2;
                for (i = 10 + (b[5] & 64 && ver > 2 ? (ver === 4 ? mou7(10) : v.getUint32(10) + 4) : 0); i + 10 < fi && b[i];) {
                    const n = vell ? b[i + 3] << 16 | b[i + 4] << 8 | b[i + 5] : ver === 4 ? mou7(i + 4) : v.getUint32(i + 4), des = i + (vell ? 6 : 10);
                    if (n <= 0) break;
                    if (sig(i, vell ? 'TCO' : 'TCON')) {
                        const c = b[des], t = text(b, des + 1, Math.min(fi, des + n), c === 1 ? 'utf-16' : c === 2 ? 'utf-16be' : c === 3 ? 'utf-8' : 'latin1').replace(/^\uFEFF/, '').replace(/\0+$/, '');
                        // «(31)» i «31» són números d'una llista vella
                        return t.replace(/\((\d+)\)/g, (_, k) => (GENERES_ID3[k] || '') + ';').split('\0').map(x => (/^\d+$/.test(x) ? GENERES_ID3[x] || '' : x)).join(';').replace(/^;+|;+$/g, '');
                    }
                    i = des + n;
                }
                if (!sig(fi, 'fLaC')) return '';
                i = fi;
            }
            if (sig(i, 'fLaC')) {
                for (i += 4; i + 4 < b.length;) {
                    const tipus = b[i] & 127, n = b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3], ultim = b[i] & 128;
                    if (tipus === 4) {
                        let p = i + 4; p += 4 + v.getUint32(p, true);
                        const quants = v.getUint32(p, true), surt = []; p += 4;
                        for (let k = 0; k < quants && p < i + 4 + n; k++) { const m = v.getUint32(p, true), x = m < 400 ? text(b, p + 4, p + 4 + m, 'utf-8') : ''; if (/^genre=/i.test(x)) surt.push(x.slice(6)); p += 4 + m; }
                        return surt.join(';');
                    }
                    if (ultim) break;
                    i += 4 + n;
                }
                return '';
            }
            if (sig(4, 'ftyp')) {
                // moov › udta › meta › ilst › ©gen › data
                const cami = ['moov', 'udta', 'meta', 'ilst', '\u00a9gen', 'data'];
                let a = 0, z = b.length;
                for (const nom of cami) {
                    let trobat = false;
                    for (let p = a; p + 8 <= z;) {
                        const n = v.getUint32(p), llarg = n === 1 ? Number(v.getBigUint64(p + 8)) : n || z - p;
                        if (llarg < 8) break;
                        if (sig(p + 4, nom)) { a = p + 8 + (nom === 'meta' ? 4 : 0); z = Math.min(z, p + llarg); trobat = true; break; }
                        p += llarg;
                    }
                    if (!trobat) return '';
                }
                return text(b, a + 8, z, 'utf-8');
            }
        } catch { /* un fitxer estrany no en diu res */ }
        return '';
    }

    /** De què fa pinta, només escoltant-la. `x`: { bpm, mapa, forca }. `veu`: 0…1, quanta n'hi ha, si se sap. */
    function deSo(x, veu = null) {
        const f = x.forca;
        if (!f || !f.length || !x.bpm) return 'mig';
        // Quina part de la cançó va dins de tirades llargues de bombo a cada cop: una bateria no n'hi fa mai
        let tirada = 0, llargues = 0, bons = 0;
        const tanca = () => { if (tirada >= 24) llargues += tirada; tirada = bons = 0; };
        for (const v of f) { if (v >> 7) { tirada++; bons++; } else if (bons < 3) tanca(); else bons = 0; }      // un cop que falta, de tant en tant
        tanca();
        const seguit = llargues / f.length;
        if (seguit > .36) return x.bpm >= 149 ? 'makina' : x.bpm >= 131 ? 'trance' : x.bpm >= 117 ? 'house' : 'disco';
        if (seguit > .15) return veu !== null && veu > .3 ? 'pop' : 'mig';
        // Un tempo que balla és gent tocant
        return (x.mapa || []).length > 12 && (veu === null || veu > .2) ? 'rock' : 'pop';
    }

    /** El gènere d'una cançó, i qui ho ha dit: { genere, qui: 'mà' | 'etiqueta' | 'oïda' }. */
    function genereDe({ aMa = null, etiqueta: e = '', so = {}, veu = null } = {}) {
        if (PERFILS[aMa]) return { genere: aMa, qui: 'mà' };
        const d = deEtiqueta(e), s = deSo(so, veu);
        // La màkina gairebé mai no ho diu, i el trance sovint es diu «progressive house»: el tempo no enganya
        const corre = (so.bpm || 0) >= 149 ? 'makina' : (so.bpm || 0) >= 134 ? 'trance' : '';
        if ((d.genere === 'trance' && corre === 'makina') || (d.genere === 'house' && corre)) return { genere: corre, qui: 'oïda' };
        if (d.genere) return { genere: d.genere, qui: 'etiqueta' };
        if (d.vaga && !['pop', 'rock'].includes(s)) return { genere: s, qui: 'oïda' };
        return { genere: d.vaga ? 'mig' : s, qui: 'oïda' };
    }

    /**
     * El perfil d'una mescla. Dins d'una família, a mig camí de tots dos. Entre famílies, un pont: mai
     * dos grooves alhora, mescles curtes, i el tempo ja s'hi acosta abans.
     */
    function ajunta(de, a) {
        const A = PERFILS[de] || PERFILS.mig, B = PERFILS[a] || PERFILS.mig, pont = Boolean(A.familia && B.familia && A.familia !== B.familia);
        const pesos = {};
        for (const k in A.pesos) pesos[k] = (A.pesos[k] + B.pesos[k]) / 2;
        const comuns = A.llargs.filter(x => B.llargs.includes(x));
        let llargs = comuns.length ? comuns : [16];
        if (pont) { pesos.doble = pesos.capes = pesos.resposta = pesos.anada = 0; llargs = llargs.filter(x => x <= 16); if (!llargs.length) llargs = [16]; }
        return { pont, pesos, llargs, estira: Math.min(A.estira, B.estira) };
    }

    /** De la pista al rock, o al revés: sonen tan diferents que totes dues alhora, com menys estona millor. El pop no, que sovint és de ballar. */
    const diferents = (de, a) => [[de, a], [a, de]].some(([x, y]) => x === 'rock' && (PERFILS[y] || PERFILS.mig).familia === 'pista');

    const api = { diferents, PERFILS, deEtiqueta, etiqueta, deSo, genereDe, ajunta };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJGeneres = api;
})(typeof window !== 'undefined' ? window : globalThis);
