/*
 * DJ, L'ESTRUCTURA — de què és fet cada tros d'una cançó
 *
 * dj-ritme.js diu, cop a cop, si hi ha bombo i com de ple va. Aquí se'n treuen els trossos que
 * un DJ reconeix (entrada, pista, respir, final) i els tres llocs que li cal saber: per on
 * s'entra, per on se'n surt, i quin tros es pot repetir sense que es noti.
 */
(function (root) {
    'use strict';
    const Ritme = root.DJRitme || (typeof require !== 'undefined' ? require('./dj-ritme.js') : null);
    const TROS = 16;                                      // quatre compassos: on canvien les coses

    /**
     * Mira una cançó cop a cop. `x`: { mapa, frase, inici, forca, escala, durada }.
     * i0…i1: els cops que hi ha; fi: on deixa de sonar de debò. bombo i ple, 0…1; pos: lloc dins de la frase, 0…31.
     */
    function mira(x) {
        const n = x.escala || 1, q = x.forca && x.forca.length ? x.forca : null;
        const i0 = Math.max(0, Math.ceil(Ritme.copDe(x.mapa, 0) - .02)), i1 = Math.floor(Ritme.copDe(x.mapa, x.durada));
        const v = c => (c < i0 || c >= i1 ? 0 : q ? q[Math.floor(c / n) - x.inici] || 0 : 208);
        const o = { i0, i1, bombo: c => (v(c) & 128 ? 1 : 0), ple: c => Math.min(1, (v(c) & 127) / 100), pos: c => Ritme.posicio(x.frase || [], c) };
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

    const api = { mira, mitjana, trossos, repetible };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJEstructura = api;
})(typeof window !== 'undefined' ? window : globalThis);
