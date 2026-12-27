/*
 * DJ, L'ESTRUCTURA — de què és fet cada tros d'una cançó
 *
 * dj-ritme.js diu, cop a cop, si hi ha bombo i com de ple va. Aquí se'n treuen els trossos que
 * un DJ reconeix (entrada, pista, respir, final) i els llocs que marcaria amb un retolador: on
 * cau amb tot, quin tros es pot repetir, què es pot tastar abans d'hora i quina frase es canta sola.
 */
(function (root) {
    'use strict';
    const Ritme = root.DJRitme || (typeof require !== 'undefined' ? require('./dj-ritme.js') : null);
    const TROS = 16;                                      // quatre compassos: on canvien les coses

    /**
     * Mira una cançó cop a cop. `x`: { mapa, frase, inici, forca, escala, durada, veu }, amb `veu` { pas, veu, mel }, si se sap.
     * i0…i1: els cops que hi ha; fi: on deixa de sonar de debò. bombo, ple, veu i mel, 0…1; pos: lloc dins de la frase, 0…31.
     */
    function mira(x) {
        const n = x.escala || 1, q = x.forca && x.forca.length ? x.forca : null;
        const i0 = Math.max(0, Math.ceil(Ritme.copDe(x.mapa, 0) - .02)), i1 = Math.floor(Ritme.copDe(x.mapa, x.durada));
        const v = c => (c < i0 || c >= i1 ? 0 : q ? q[Math.floor(c / n) - x.inici] || 0 : 208);
        // Un pla ho pregunta milers de vegades: cada cop es calcula un sol cop. Els cops amb decimals, al més proper
        const fet = f => { const m = new Float32Array(Math.max(1, i1 - i0 + 1)).fill(-1); return c => { c = Math.round(c); const i = c - i0; if (!(i >= 0 && i < m.length)) return f(c); if (m[i] < 0) m[i] = f(c); return m[i]; }; };
        const o = { i0, i1, bombo: fet(c => (v(c) & 128 ? 1 : 0)), ple: fet(c => Math.min(1, (v(c) & 127) / 100)), pos: fet(c => Ritme.posicio(x.frase || [], c)) };
        const w = x.veu && x.veu.veu.length ? x.veu : null, a = (quin, c) => (w && c >= i0 && c < i1 ? (w[quin][Math.floor(Ritme.segonsDe(x.mapa, c + .5) / w.pas)] || 0) / 100 : 0);
        o.sap = Boolean(w); o.veu = fet(c => a('veu', c)); o.mel = fet(c => a('mel', c));
        o.fi = i1;
        while (o.fi > i0 + 8 && o.ple(o.fi - 1) < .12) o.fi--;           // la cua de silenci no compta
        return o;
    }
    const mitjana = (f, x, y) => { let t = 0; for (let c = x; c < y; c++) t += f(c); return y > x ? t / (y - x) : 0; };

    /**
     * Els trossos: [{ cop, llarg, tipus, bombo, ple }]. tipus: «entrada» i «final», abans i després de la
     * part forta; «pista», bombo i tot a dalt; «ritme», bombo amb poca cosa a sobre; «respir», sense bombo.
     * `cau`: la pista que ve just després d'un respir.
     */
    function trossos(x) {
        const m = mira(x), blocs = [];
        for (let c = m.i0; c < m.fi;) {
            let f = c + 1;
            while (f < m.fi && m.pos(f) % TROS) f++;
            blocs.push({ cop: c, llarg: f - c, bombo: mitjana(m.bombo, c, f), ple: mitjana(m.ple, c, f) });
            c = f;
        }
        if (!blocs.length) return [];
        const dalt = blocs.map(b => b.ple).sort((a, b) => a - b)[Math.floor(blocs.length * .85)] || 1;
        for (const b of blocs) b.tipus = b.bombo < .45 ? 'respir' : b.ple >= dalt * .82 ? 'pista' : 'ritme';
        const primera = blocs.findIndex(b => b.tipus === 'pista'), ultima = blocs.length - 1 - [...blocs].reverse().findIndex(b => b.tipus === 'pista');
        if (primera >= 0) blocs.forEach((b, i) => { if (i < primera) b.tipus = 'entrada'; else if (i > ultima) b.tipus = 'final'; });
        const surt = [];
        for (const b of blocs) {
            const a = surt[surt.length - 1];
            if (a && a.tipus === b.tipus) { const n = a.llarg + b.llarg; a.bombo = (a.bombo * a.llarg + b.bombo * b.llarg) / n; a.ple = (a.ple * a.llarg + b.ple * b.llarg) / n; a.llarg = n; }
            else surt.push({ ...b, cau: Boolean(b.tipus === 'pista' && a && a.tipus === 'respir') });
        }
        return surt;
    }

    /** Un tros que es pot repetir: bombo a cada cop, sempre igual de ple, i com menys coses a sobre, millor. 0…1. */
    function repetible(m, cop, llarg) {
        if (cop < m.i0 || cop + llarg > m.fi || m.pos(cop) % 4) return 0;
        const b = mitjana(m.bombo, cop, cop + llarg);
        if (b < .95) return 0;
        const p = mitjana(m.ple, cop, cop + llarg), balla = Math.sqrt(mitjana(c => (m.ple(c) - p) ** 2, cop, cop + llarg));
        return Math.max(0, 1 - balla * 4) * (1 - .5 * p);
    }

    /**
     * Els punts que un DJ duria marcats, en cops. null, si no n'hi ha cap de bo.
     * gota: on cau amb tot, i `v`, com de bé (0…1); ganxo: una frase curta que es reconeix, per tastar-la
     * abans d'hora { cop, llarg }; frase: algú cantant amb poca cosa a sota { cop, llarg }; crit: dos cops que es
     * reconeixen sols, una veu que arrenca o una nota, per llançar-los { cop, llarg }; bombo: el cop més net, per picar-lo.
     */
    function cues(x) {
        const m = mira(x), lluny = Math.min(m.fi - 32, m.i0 + Math.max(96, (m.fi - m.i0) * .45)), dalt = mitjana(m.ple, m.i0, m.fi) || 1;
        let gota = null, ganxo = null, frase = null, crit = null, bombo = null, net = 9;
        const millor = (a, b) => (!a || b.v > a.v ? b : a);
        for (let c = m.i0; c <= lluny; c++) if (m.pos(c) % 16 === 0) {
            const b = mitjana(m.bombo, c, c + 16), p = mitjana(m.ple, c, c + 16), puja = Math.max(0, b - mitjana(m.bombo, c - 8, c));
            if (b > .6) gota = millor(gota, { cop: c, v: Math.min(1, .35 * b + .25 * Math.min(1, p / dalt) + .25 * puja + (m.pos(c) === 0 ? .15 : 0)) - .0012 * (c - m.i0) });
        }
        // Es tasta el que ve just després de la gota: que en sentir-la sencera es reconegui
        const des = gota ? gota.cop : m.i0;
        for (let c = Math.max(m.i0, des - 16); c <= Math.min(m.fi - 8, des + 48); c++) if (m.pos(c) % 8 === 0) {
            const mel = mitjana(m.mel, c, c + 8), v = mel + .4 * mitjana(m.ple, c, c + 8) - .8 * mitjana(m.veu, c, c + 8);
            if (m.sap && mel > .25) ganxo = millor(ganxo, { cop: c, llarg: 8, v });
        }
        for (let c = m.i0 + 4; c <= m.i0 + (m.fi - m.i0) * .7; c++) if (m.sap && m.pos(c) % 4 === 0) {
            const canta = mitjana(m.veu, c, c + 8), abans = mitjana(m.veu, c - 3, c), b = mitjana(m.bombo, c, c + 8);
            if (canta > .6) frase = millor(frase, { cop: c, llarg: 8, v: canta - .7 * abans - .5 * b - .2 * mitjana(m.ple, c, c + 8) + (m.pos(c) % 8 === 0 ? .1 : 0) });
        }
        for (let c = m.i0 + 4; c < m.fi - 4; c++) {
            if (m.sap && m.pos(c) % 2 === 0) {
                const canta = mitjana(m.veu, c, c + 2), nota = mitjana(m.mel, c, c + 2);
                crit = millor(crit, { cop: c, llarg: 2, v: Math.max(canta, .7 * nota) - .5 * mitjana(m.veu, c - 2, c) + .15 * m.ple(c) });
            }
            if (c <= lluny && m.bombo(c) && m.pos(c) % 4 === 0) { const q = m.ple(c) + m.veu(c) + m.mel(c); if (q < net - .02 && m.ple(c) > .2) { net = q; bombo = c; } }
        }
        return { gota, ganxo, frase, crit, bombo };
    }

    const api = { mira, mitjana, trossos, repetible, cues };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJEstructura = api;
})(typeof window !== 'undefined' ? window : globalThis);
