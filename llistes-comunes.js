/*
 * LLISTES COMUNES — les mateixes llistes a l'app del Mac i a cada navegador
 *
 * Cada navegador té el seu magatzem: les llistes fetes a l'app no es veien al Chrome. Ara el
 * motor en guarda una còpia comuna i cadascú hi ajunta les seves. Aquí només hi ha com
 * s'ajunten; no toca ni la pàgina ni la xarxa, i es prova amb Node.
 *
 * `vistes` és com eren la darrera vegada que es van posar d'acord ({ id: petja }): és el que
 * deixa saber si una que falta l'han esborrada o si és nova de l'altre costat.
 */
(function (root) {
    'use strict';

    const PREFERIDES = 'preferides';

    /** El que fa que una llista sigui una altra. Si està desplegada o no, és cosa de cada pantalla. */
    function petja(pl) {
        const s = JSON.stringify([pl.name, pl.cover, pl.cover0, pl.nom0, pl.url, pl.type, Boolean(pl.fav), pl.tracks].map(x => x || 0));
        let a = 5381, b = 52711;
        for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; }
        return s.length + '.' + a.toString(36) + b.toString(36);
    }
    const petges = llistes => Object.fromEntries(llistes.map(x => [x.id, petja(x)]));

    const clauCanco = x => x.id || x.dlId || x.query || [x.artist, x.title].join(' ');
    /** Canviada als dos llocs alhora: no se'n perd cap cançó. */
    function suma(una, altra) {
        const hi = new Set(altra.tracks.map(clauCanco));
        return { ...altra, ...una, tracks: [...altra.tracks, ...una.tracks.filter(x => !hi.has(clauCanco(x)))] };
    }

    /**
     * meves: les d'aquest navegador · comunes: les del motor · vistes: de la darrera vegada.
     * Torna { llistes, canvia (aquí hi ha res de nou), puja (el motor no ho té així) }.
     */
    function ajunta(meves, comunes, vistes = {}) {
        // Un magatzem que s'ha quedat en blanc no és algú que ho hagi esborrat tot
        const quantes = Object.keys(vistes).filter(id => id !== PREFERIDES).length;
        if (quantes > 1 && !meves.some(x => x.id !== PREFERIDES)) vistes = {};
        const aqui = new Map(meves.map(x => [x.id, x])), alla = new Map(comunes.map(x => [x.id, x]));
        const igual = (x, id) => vistes[id] !== undefined && petja(x) === vistes[id];
        const llistes = [];
        for (const c of comunes) {
            const m = aqui.get(c.id);
            if (!m) { if (!igual(c, c.id)) llistes.push(c); continue; }            // nova d'allà, o esborrada aquí
            const p = petja(m);
            if (p === petja(c) || igual(m, c.id)) llistes.push(p === petja(c) ? m : c);
            else if (igual(c, c.id)) llistes.push(m);
            else llistes.push(suma(m, c));
        }
        const adreces = new Set(llistes.map(x => x.url).filter(Boolean));
        const noves = meves.filter(m => !alla.has(m.id) && !igual(m, m.id)
            && !(vistes[m.id] === undefined && m.url && adreces.has(m.url)));      // la mateixa, importada als dos llocs
        const surt = [...noves, ...llistes], clau = xs => JSON.stringify(xs.map(x => [x.id, petja(x)]));
        return { llistes: surt, canvia: clau(surt) !== clau(meves), puja: clau(surt) !== clau(comunes) };
    }

    const api = { PREFERIDES, petja, petges, ajunta };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.LlistesComunes = api;
})(typeof window !== 'undefined' ? window : globalThis);
