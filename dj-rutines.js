/*
 * DJ, LES RUTINES — què es fa per passar d'una cançó a l'altra
 *
 * Aquí no hi ha so ni rellotge. prepara() mira dues cançons, tria on es troben i escriu la
 * mescla sencera abans que comenci: una llista de coses que passen a cada cop. La toca el
 * nucli de dj-motor.js. A és la que surt; B, la que entra; el cop 0, on es troben.
 */
(function (root) {
    'use strict';
    const Ritme = root.DJRitme || (typeof require !== 'undefined' ? require('./dj-ritme.js') : null);
    const { recorda, mira, mitjana, melodia, repetible, cues, plena, PLENA, salta, forats, pesaPou, falta, esclata, ESTADA } = root.DJEstructura || (typeof require !== 'undefined' ? require('./dj-estructura.js') : null);
    const Pastis = root.DJPastis || (typeof require !== 'undefined' ? require('./dj-pastis.js') : null);
    const Frases = root.DJFrases || (typeof require !== 'undefined' ? require('./dj-frases.js') : null);
    const Moments = root.DJMoments || (typeof require !== 'undefined' ? require('./dj-moments.js') : null);
    const { ajunta, diferents: sonDiferents } = root.DJGeneres || (typeof require !== 'undefined' ? require('./dj-generes.js') : null);

    const Sencera = root.DJSencera || (typeof require !== 'undefined' ? require('./dj-sencera.js') : null);

    const COPS_MESCLA = 16;
    /** Sense prémer res no s'estira una cançó més d'això: passat aquí, no es barregen. */
    const MAX_AUTO = .1;
    /** Les que tenen totes dues sonant juntes una bona estona: si els tons no lliguen, se sent, per ben feta que estigui. */
    const SOLAPEN = new Set(['capes', 'bandes', 'flota', 'blend', 'respir', 'alhora', 'doble', 'veu']);
    /** dB de melodia que es poden perdre en una caiguda suau. */
    const PELADA = -4;
    /** Fins on pot córrer la que se'n va perquè la nova caigui al seu tempo. */
    const SOSTRE = 1.07;
    /** B ja corre, callada, uns cops abans: així a la pantalla es veu venir. */
    const ABANS = 4;
    const lim = (x, a, b) => Math.max(a, Math.min(b, x));
    /** Quant s'ha d'estirar b (bpm) per anar amb a, comptant que 70 i 140 van junts. */
    const estira = (a, b) => [1, 2, .5].map(k => a * k / b).sort((x, y) => Math.abs(Math.log(x)) - Math.abs(Math.log(y)))[0];
    const teRitme = x => Boolean(x.bpm && x.mapa && x.mapa.length && x.confianca >= .3);
    /** Com de bon lloc és un cop per començar-hi res: la frase, mitja, un quart, el compàs. */
    const val = p => (p % 32 === 0 ? 1 : p % 16 === 0 ? .8 : p % 8 === 0 ? .4 : p % 4 === 0 ? .1 : -1);

    /** Entre quins cops es busca la sortida, si un tema no ha d'esperar a acabar-se. `viu`: { des, fins }. */
    const finestra = (S, primer, viu) => { const x = Math.max(Math.ceil(primer), Math.ceil(viu.des)); return [x, Math.min(S.fi, Math.max(viu.fins, x + 16))]; };

    /** Els compassos on A pot començar a deixar-ho. `net`: són principis de frase, i no el primer que passa. */
    function sortides(S, des, ara, marge, viu = null) {
        const seus = [];
        if (viu && !ara) { const [x, z] = finestra(S, des + 2, viu); for (let c = x; c <= Math.min(z, S.i1 - 2 * marge); c++) if (S.pos(c) % 8 === 0) seus.push(c); if (seus.length) return { seus, net: true }; }
        if (!ara) for (let c = Math.max(Math.ceil(des) + 2, S.fi - 192); c <= Math.min(S.fi - marge, S.i1 - 2 * marge); c++) if (S.pos(c) % 8 === 0) seus.push(c);
        const net = seus.length > 0;
        if (!net) { let c = Math.ceil(des + .15); while (S.pos(c) % 4 && c < des + 4) c++; seus.push(c); }
        return { seus, net };
    }

    /**
     * On es troben dues cançons, com ho faria un DJ: el començament d'una frase de la que entra a
     * sobre del d'una de la que surt, amb bombo a banda i banda i sense trepitjar-se quan van fortes.
     * `de` i `a`: plats; `des`: per quin cop va la que surt; `ara`: al compàs que ve, sense esperar el
     * final; `fix`: el cop per on entra la nova, si algú ja l'ha triat; `xoc`: 0…1, si els tons
     * no lliguen, i llavors com menys estona juntes, millor.
     * Torna { seu, meu, llarg, baix, bucle }: el cop `meu` cau amb el `seu`, dura `llarg` i al cop `baix` es canvien
     * els greus. `bucle`: si A no té final per barrejar-hi, quants cops seus es van repetint mentre B entra.
     */
    function planifica(de, a, { des = 0, ara = false, viu = null, fix = null, xoc: tons = 0, llargs = [64, 48, 32, 16], quant } = {}) {
        const S = mira(de), E = mira(a), pous = viu ? forats(a) : [], k = estira(de.bpm, a.bpm) * a.bpm / de.bpm;     // cops de la nova per cada cop de la que surt
        const { seus, net } = sortides(S, des, ara, 8, viu), meus = [];
        if (fix !== null) meus.push(fix);
        else {
            for (let c = E.i0; c <= Math.min(E.i0 + 160, E.i0 + (E.fi - E.i0) * .4); c++) if (E.pos(c) % 16 === 0) meus.push(c);
            if (!meus.length) meus.push(E.i0);
        }
        const mit = mitjana, volta = new Map();
        for (const c of net ? seus : []) if (S.pos(c) % 16 === 0) { const v = repetible(S, c, 16); if (v > .35) volta.set(c, v); }
        let bo = null;
        for (const seu of seus) for (const bucle of volta.has(seu) ? [0, 16] : [0]) {
            // Repetint, A no s'acaba: el seu final és tan llarg com calgui
            const s = bucle ? c => seu + (c - seu) % bucle : c => c, bomboS = c => S.bombo(s(c)), pleS = c => S.ple(s(c));
            const queda = bucle ? 64 : Math.max(4, Math.floor((S.i1 - seu) / 4) * 4);
            for (const meu of meus) for (const L of net ? llargs : [Math.min(COPS_MESCLA, llargs[0])]) {
                if (net && !bucle && seu + L > S.i1) continue;
                if (bucle && L <= bucle) continue;
                const llarg = Math.min(L, queda), m = c => meu + (c - seu) * k;
                const fi = seu + llarg;
                let xoc = 0, perd = 0, salta = 0, veus = 0, seguides = 0, pitjor = 0, forat = 0;
                for (let c = seu; c < fi; c++) {
                    xoc += Math.max(0, pleS(c) + E.ple(m(c)) - 1.25);
                    forat += Math.max(0, .45 - pleS(c) - E.ple(m(c)));
                    // Dos que canten alhora no s'entenen; dues melodies, només si els tons no lliguen
                    // Una paraula tapada durant dos cops no s'ha de diluir en una mitjana de 64.
                    const dobleVeu = Math.min(S.veu(s(c)), E.veu(m(c)));
                    seguides = dobleVeu > .45 ? seguides + dobleVeu : 0;
                    pitjor = Math.max(pitjor, seguides);
                    veus += dobleVeu + .5 * tons * Math.min(S.mel(s(c)), E.mel(m(c)));
                }
                for (let c = bucle ? seu + bucle : fi; c < S.fi; c++) perd += S.ple(c);
                for (let c = E.i0; c < meu; c++) salta += E.ple(c);
                // Quan A ja no hi és, B s'ha d'aguantar sola
                const buida = 4 * pesaPou(pous, m(fi)) + (viu ? .1 * falta(a, meu, quant) : 0) + 5 * Math.max(0, 1 - plena(E, Math.round(m(fi))) / PLENA);
                // Per a cada canvi de greus possible: abans, el bombo d'una; després, el de l'altra
                for (let b = 8; b <= Math.max(8, llarg * .75); b += 8) {
                    if (b < llarg * .25) continue;
                    const baix = llarg < 16 ? llarg / 2 : b, gir = seu + baix;
                    const v = 2 * val(S.pos(seu)) + 2 * val(E.pos(meu)) + val(S.pos(s(gir))) + 1.5 * val(E.pos(Math.round(m(gir))))
                        + 3.5 * mit(bomboS, seu, gir) + 3 * mit(E.bombo, Math.round(m(gir)), Math.round(m(fi))) + 2 * mit(E.bombo, Math.round(m(fi)), Math.round(m(fi)) + 16) + mit(E.ple, Math.round(m(fi)), Math.round(m(fi)) + 16)
                        + (L > 16 ? .6 : 0) - 1.6 * tons * L / 32 - 3 * xoc / llarg - 5 * veus / llarg - Math.min(3, .85 * pitjor) - 6 * forat / llarg - (ara || viu ? 0 : .02 * perd) - .012 * salta - buida
                        - (bucle ? .6 + .4 * (1 - volta.get(seu)) + .25 * (llarg / bucle - 2) : 5 * Math.max(0, fi - S.fi - 2) / llarg);
                    if (!bo || v > bo.v) bo = { v, seu, meu, llarg, baix, bucle };
                    if (llarg < 16) break;
                }
            }
        }
        return bo;
    }

    /** Quan no es poden barrejar: A diu l'última frase sencera i B hi cau a sobre de l'1, ja amb bombo. */
    function talla(de, a, { des = 0, ara = false, viu = null, fix = null, quant } = {}) {
        const S = mira(de), E = mira(a), { seus } = sortides(S, des, ara, 0, viu), meus = [];
        if (fix !== null) meus.push(fix);
        else for (let c = E.i0; c <= Math.min(E.i0 + 160, E.i0 + (E.fi - E.i0) * .4); c++) if (E.pos(c) % 16 === 0) meus.push(c);
        if (!meus.length) meus.push(E.i0);
        let seu = seus[0], bs = -1e9, meu = meus[0], bm = -1e9;
        for (const c of seus) { let perd = 0; if (!viu) for (let i = c; i < S.fi; i++) perd += S.ple(i); const v = 2 * val(S.pos(c)) + 2 * mitjana(S.ple, c - 8, c) - .03 * perd - 4 * Frases.tall(Frases.frases(de), c); if (v > bs) { bs = v; seu = c; } }
        for (const c of meus) { let salta = 0; for (let i = E.i0; i < c; i++) salta += E.ple(i); const v = 2 * val(E.pos(c)) + 2.5 * mitjana(E.bombo, c, c + 16) + 1.5 * mitjana(E.ple, c, c + 16) - 5 * Math.max(0, 1 - plena(E, c) / PLENA) - .03 * salta - (viu ? .1 * falta(a, c, quant) : 0) - 4 * Frases.tall(Frases.frases(a), c); if (v > bm) { bm = v; meu = c; } }
        return { seu, meu, llarg: 0, baix: 0, bucle: 0 };
    }

    // ---- Les rutines: cadascuna escriu la seva línia
    /** Una línia nova. mou(): d'un valor a un altre; posa(): de cop; fa(): el que no és cap mando. */
    function escriu() {
        const linia = [];
        return {
            linia,
            mou: (t, plat, fes, de, fins, dura, corba = 'lineal') => linia.push({ t, plat, fes, de, fins, dura, corba }),
            posa: (t, plat, valors) => { for (const q in valors) linia.push({ t, plat, fes: q, val: valors[q] }); },
            fa: (t, plat, fes, mes = {}) => linia.push({ t, plat, fes, ...mes }),
        };
    }

    /**
     * Blend: B entra per sota sense greus, es comparteixen la pista, els greus canvien de mans just
     * abans d'una frase, i A se'n va. Si els tons no lliguen, els mitjos també en canvien.
     */
    function blend({ p, x0, repos: { A, B }, xoc = 0, k = 1, ja = false, girat = false }) {
        const { linia, mou, posa, fa } = escriu(), { llarg: L, baix: b } = p, xo = .7 * xoc, gir = b - 1;
        if (!ja) fa(-ABANS, 'B', 'entra', { cop: p.meu - ABANS * k, junts: true, clau: true });
        if (p.bucle) fa(0, 'A', 'bucle', { cop: p.seu, temps: p.bucle });
        if (x0 < .5) mou(0, null, 'creuat', x0, .5, L * .35);
        mou(L * .65, null, 'creuat', Math.max(.5, x0), 1, L * .35);
        // Dos baixos alhora fan fang: canvien de mans en un sol cop, just abans de la frase
        // Sense `de`, un mando surt d'on és. girat: ja sonaven totes dues, i els greus ja els té B
        const g = girat ? 0 : gir, ara = undefined;
        if (!girat) mou(ja ? 0 : -ABANS, 'B', 'baix', ja ? ara : 0, 0, .5);
        mou(g, 'B', 'baix', ara, B.baix, .85); mou(g, 'A', 'baix', ara, 0, .85);
        if (!ja) posa(-ABANS, 'B', { mig: B.mig * .7 * (1 - xo), alt: B.alt * .8 });
        if (!girat) mou(0, 'B', 'mig', ja ? ara : B.mig * .7 * (1 - xo), B.mig * (1 - xo), gir);
        mou(g, 'B', 'mig', ara, B.mig, .85);
        mou(0, 'B', 'alt', ja ? ara : B.alt * .8, B.alt, b);
        if (xo) mou(g, 'A', 'mig', ara, A.mig * (1 - xo), .85);
        mou(b, 'A', 'mig', ara, A.mig * .65 * (1 - xo), L - b); mou(b, 'A', 'alt', ara, A.alt * .7, L - b);
        fa(L, 'A', 'para');
        return { linia, fi: L + .25 };
    }

    // ---- On es talla i on es cau, per a les rutines que no se solapen
    /**
     * El cop d'A on acaba tot: final de frase, tan tard com es pugui sense quedar-se a la cua, i mai enmig d'una
     * paraula. `abans`: els cops que la rutina necessita abans; `roda`: [quants cops abans comença un redoble, quant fa la
     * primera volta], que tampoc no ha de repetir mitja frase. null si no n'hi caben.
     */
    function tallDe(S, { des, ara, abans, bombo = 0, viu = null, roda = null, admet = null }) {
        const talla = c => (S.frases ? Math.max(Frases.tall(S.frases, c), roda ? .7 * Math.max(...[1, 2, 4].map(n => Frases.tall(S.frases, c - roda[0] + roda[1] / n))) : 0) : 0);
        if (ara) { let c = Math.ceil(des + .15 + abans); while (S.pos(c) % 4) c++; return c < S.i1 - 2 && (!admet || admet(c)) ? c : null; }
        let bo = null, bv = -1e9;
        const [x, z] = viu ? finestra(S, des + 2 + abans, viu) : [Math.max(Math.ceil(des) + 2 + abans, S.fi - 192), S.fi];
        for (let c = x; c <= z; c++) if (S.pos(c) % 8 === 0 && !(S.vetats && S.vetats.has(c))) {
            if (admet && !admet(c)) continue;
            let perd = 0;
            if (viu) perd = .15 * (c - x); else for (let i = c; i < S.fi; i++) perd += S.ple(i);
            const v = 2 * val(S.pos(c)) + 2 * mitjana(S.ple, c - 8, c) + bombo * mitjana(S.bombo, c - abans, c) - .02 * perd - 4 * talla(c);
            if (v > bv) { bv = v; bo = c; }
        }
        return bo;
    }

    /** Coses que canten al mateix temps en un tros de cadascuna, 0…1. */
    const canten = (f, x, y) => mitjana(f, Math.round(x), Math.round(y));

    /**
     * Double Groove: A es queda donant voltes, només el ritme i sense greus, a sota de B sencera; com un
     * percussionista més. Al final la volta s'encongeix i desapareix.
     */
    function doble({ S, E, viu, des, ara, fix, C, repos: { A, B }, k, xoc, llargs }) {
        if (ara) return null;
        const meu = fix ?? (C.gota && C.gota.cop), L = llargs[0] >= 64 ? 48 : 32;
        if (meu === null || meu === undefined || mitjana(E.bombo, meu, meu + L) < .8) return null;
        let seu = null, bv = 0, volta = 0;
        const [x, z] = viu ? finestra(S, des + 6, viu) : [Math.max(Math.ceil(des) + 6, S.fi - 192), S.fi];
        for (let c = x; c <= Math.min(z, S.fi - 16); c++) if (S.pos(c) % 16 === 0) for (const n of [16, 8]) {
            let perd = 0; if (!viu) for (let i = c + n; i < S.fi; i++) perd += S.ple(i);
            const q = repetible(S, c, n), v = q * (1 - canten(S.veu, c, c + n)) - .004 * perd + (S.pos(c) === 0 ? .1 : 0);
            if (q > .3 && (seu === null || v > bv)) { bv = v; seu = c; volta = n; }
        }
        if (seu === null) return null;
        const { linia, mou, posa, fa } = escriu(), ara_ = undefined;
        fa(-ABANS, 'B', 'entra', { cop: meu - ABANS * k, junts: true, clau: true });
        posa(-ABANS - .05, 'B', { baix: 0, mig: B.mig * .7, alt: B.alt * .8 });
        fa(0, 'A', 'bucle', { cop: seu, temps: volta });
        mou(0, null, 'creuat', 0, .5, 6); mou(L - 8, null, 'creuat', .5, 1, 8);
        mou(0, 'B', 'mig', ara_, B.mig, 7); mou(0, 'B', 'alt', ara_, B.alt, 7);
        mou(7, 'B', 'baix', ara_, B.baix, .85); mou(7, 'A', 'baix', ara_, 0, .85);
        mou(7, 'A', 'mig', ara_, A.mig * (.6 - .3 * xoc), .85); mou(8, 'A', 'hp', 0, .42, L * .4, 's');
        fa(L - 4, 'A', 'bucle', { cop: seu, temps: 2 }); fa(L - 2, 'A', 'bucle', { cop: seu, temps: 1 }); fa(L - 1, 'A', 'bucle', { cop: seu, temps: .5 });
        fa(L, 'A', 'para');
        return { rutina: 'doble', p: { seu, meu, llarg: L, baix: 8, bucle: volta }, linia, fi: L + .25, junts: true,
            va: Math.min(1, .4 + bv) * (1 - .4 * xoc) * (1 - .5 * canten(E.mel, meu, meu + L) * canten(S.mel, seu, seu + volta)), motiu: `A fa voltes de ${volta} cops a sota de B` };
    }

    /** Tease & Switch-Up: es tasta la frase de B que tothom reconeixerà, prima i lluny; un cop de silenci, i cau sencera. */
    function tasta({ S, E, viu, des, ara, fix, C, repos: { A, B }, k, xoc }) {
        if (ara || fix !== null || !C.gota || !C.ganxo || xoc > .4) return null;
        const T = 16, seu = tallDe(S, { viu, des, abans: T, bombo: 1.5 }), meu = C.gota.cop, g = C.ganxo;
        if (seu === null) return null;
        const { linia, mou, posa, fa } = escriu();
        fa(-T, 'B', 'entra', { cop: g.cop, junts: true, clau: true });
        fa(-T, 'B', 'bucle', { cop: g.cop, temps: g.llarg });
        posa(-T, null, { creuat: .5 });
        posa(-T - .05, 'B', { vol: 0, baix: 0, hp: .52, pong: 1, ecoT: .5 });          // encara callada: així no se sent com s'hi posa
        mou(-T, 'B', 'vol', 0, B.vol * .62, 6, 's'); mou(-6, 'B', 'vol', undefined, B.vol * .8, 5);
        mou(-T, 'B', 'eco', 0, .3, 8);
        // Els greus se'n van un compàs abans, i l'últim cop és buit
        mou(-4, 'A', 'baix', undefined, 0, .5); mou(-4, 'A', 'hp', 0, .28, 3, 'exp');
        posa(-1, 'A', { vol: 0 }); posa(-1, 'B', { vol: B.vol * .55 });
        fa(0, 'B', 'bucle', { temps: 0 }); fa(0, 'B', 'salta', { cop: meu });
        posa(0, 'B', { vol: B.vol, hp: 0, baix: B.baix, eco: 0 });
        mou(2, null, 'creuat', .5, 1, 2);
        fa(4, 'A', 'para');
        const callada = 1 - canten(S.veu, seu - T, seu);
        return { rutina: 'tasta', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia, fi: 4.25, junts: true,
            va: C.gota.v * (1 - 1.5 * xoc) * (.55 + .45 * Math.min(1, g.v)) * (.5 + .5 * callada) * (.4 + .6 * canten(S.bombo, seu - T, seu)), motiu: 'es tasta el ganxo de B abans que caigui' };
    }

    /** Vocal Stinger: una frase cantada de B, sola a sobre del ritme d'A, i quatre compassos després entra la cançó. */
    function veu({ S, E, viu, des, ara, fix, C, repos: { A, B }, k, xoc }) {
        if (ara || fix !== null || !C.gota || !C.frase || C.frase.v < .4 || xoc > .4) return null;
        const T = 16, seu = tallDe(S, { viu, des, abans: T, bombo: 1.5 }), meu = C.gota.cop, f = C.frase;
        if (seu === null || seu + 8 > S.i1 - 2) return null;
        const calla = canten(S.veu, seu - T, seu - 6);
        if (calla > .4) return null;
        const { linia, mou, posa, fa } = escriu();
        fa(-T, 'B', 'entra', { cop: f.cop, junts: true, clau: true });
        posa(-T, null, { creuat: .5 });
        posa(-T - .05, 'B', { vol: B.vol * .92, baix: 0, hp: .42, pong: 1, ecoT: .75 });
        mou(-T, 'A', 'mig', undefined, A.mig * .7, 1); mou(-T + f.llarg, 'A', 'mig', undefined, A.mig, 2);
        // L'última paraula es queda voltant
        mou(-T + f.llarg - 1.5, 'B', 'eco', 0, .85, 1); posa(-T + f.llarg, 'B', { vol: 0, eco: 0 });
        fa(-2, 'B', 'salta', { cop: meu - 2 * k }); posa(-2, 'B', { hp: 0 });
        mou(-.6, 'A', 'baix', undefined, 0, .55);
        posa(0, 'B', { vol: B.vol, baix: B.baix, pong: 0 });
        mou(0, 'A', 'mig', undefined, A.mig * .4, 4); mou(0, 'A', 'hp', 0, .5, 7, 's'); mou(1, null, 'creuat', .5, 1, 7);
        fa(8, 'A', 'para');
        return { rutina: 'veu', p: { seu, meu, llarg: 8, baix: 0, bucle: 0 }, linia, fi: 8.25, junts: true,
            va: (.45 + .55 * Math.min(1, f.v)) * C.gota.v * (1 - 1.5 * xoc) * (1 - calla) * (.4 + .6 * canten(S.bombo, seu - T, seu)), motiu: 'una frase cantada de B a sobre del ritme d\'A' };
    }

    // El primer cop es repeteix fins a vuit vegades per temps. La mitjana de
    // tota la pujada pot amagar-hi un silenci o una síl·laba enganxada.
    const atacPle = (m, c) => m.bombo(c) && m.ple(c) >= .55 * m.dalt;
    function voltaNeta(S, c, n) {
        if (!atacPle(S, c)) return false;
        for (let i = c; i < c + n; i++) {
            if (!S.bombo(i) || S.ple(i) < .35 * S.dalt || S.veu(i) >= .6) return false;
        }
        return true;
    }

    /** Loop Roll: la volta s'encongeix, puja el vent, i B cau a l'1. No cal que vagin al mateix tempo. */
    function redoble({ S, E, viu, des, ara, fix, C, k, propi, junts, llargs }) {
        // Si el primer bombo arriba tard, una altra gota. Un cue manual no es mou mai.
        const bona = g => g && atacPle(E, g.cop) && mitjana(E.bombo, g.cop, g.cop + 16) >= .85
            && mitjana(E.aguts, g.cop, g.cop + 4) >= .25 && mitjana(E.ple, g.cop, g.cop + 4) >= .5 * E.dalt;
        const gota = fix !== null ? { cop: fix, v: C.gota?.v ?? .6 } : bona(C.gota) ? C.gota : C.altres?.find(bona);
        if (!gota || !atacPle(E, gota.cop)) return null;
        const meu = gota.cop;
        // Quatre compassos nets o res: amb dos de recanvi, la meitat dels redobles s'escurçaven i en sortien més
        const T = ara || llargs[0] < 32 ? 8 : 16, seu = tallDe(S, { viu, des, ara, abans: T, bombo: 3, roda: [T, T / 4],
            admet: c => voltaNeta(S, c - T, T / 4) && canten(S.bombo, c - T, c) >= .6 });
        if (seu === null) return null;
        const bombo = canten(S.bombo, seu - T, seu);
        const { linia, mou, posa, fa } = escriu();
        // Cada volta, al menys dues vegades: si no, no se sent que redobla
        for (const [t, temps] of [[-16, 4], [-8, 2], [-4, 1], [-2, .5], [-1, .25], [-.25, .125]]) if (t >= -T) fa(t, 'A', 'bucle', { cop: seu - T, temps });
        mou(-T, 'A', 'hp', 0, .5, T, 'exp'); mou(-T, 'A', 'aire', 0, .85, T, 's'); mou(-2, 'A', 'rev', 0, .5, 2);
        posa(0, 'A', { vol: 0, aire: 0, rev: 0 }); posa(0, null, { creuat: .5 });
        fa(junts ? -ABANS : -1, 'B', 'entra', junts ? { cop: meu - ABANS * k, junts: true, clau: true } : { cop: meu - propi });
        mou(6, null, 'creuat', .5, 1, 1.5);
        fa(8, 'A', 'para');
        return { rutina: 'redoble', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia, fi: 8.25, junts,
            rull: [-Math.min(T, 8), -.05], va: gota.v * bombo * (S.pos(seu) % 16 ? .7 : 1) * (junts ? 1 : .8) * (.85 + .45 * esclata(E, meu)), motiu: `redoble de ${T} cops` };
    }

    /** Fader Chops: ara l'una, ara l'altra, cada cop més de pressa. No sonen mai alhora, i així tant és el to i qui canti. */
    function talls({ S, E, viu, des, ara, fix, C, repos: { A, B }, k }) {
        const meu = fix ?? (C.gota && C.gota.cop), T = 8;
        if (meu === null || meu === undefined || meu + T > E.fi) return null;
        const seu = tallDe(S, { viu, des, ara, abans: T, bombo: 1 });
        if (seu === null) return null;
        const { linia, mou, posa, fa } = escriu();
        fa(-T, 'B', 'entra', { cop: meu, junts: true, clau: true });
        fa(-T, 'B', 'bucle', { cop: meu, temps: T * k });
        posa(-T, null, { creuat: .5 });
        posa(-T - .05, 'B', { vol: 0, baix: 0 });
        for (const [t, qui] of [[-5, 1], [-4, 0], [-3, 1], [-2, 0], [-1.5, 1], [-1, 0], [-.5, 1]]) { posa(t, 'A', { vol: qui ? 0 : A.vol }); posa(t, 'B', { vol: qui ? B.vol : 0 }); }
        posa(0, 'B', { baix: B.baix });                   // la volta s'acaba just aquí: torna sola al cop on cau
        fa(2, 'B', 'bucle', { temps: 0 });
        posa(1, null, { creuat: 1 });
        fa(2, 'A', 'para');
        return { rutina: 'talls', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia, fi: 2.25, junts: true,
            va: (C.gota ? C.gota.v : .6) * (.6 + .4 * canten(S.bombo, seu - T, seu)), motiu: 'talls de fader: mai no sonen alhora' };
    }

    /** Maneres de sortir d'un pas difícil. En totes, B entra neta a l'1 i al seu tempo. `T`: els cops que necessiten. */
    const RESCATS = {
        /** L'última paraula se'n va amb eco, d'un costat a l'altre. */
        eco: { T: 4, fes({ mou, posa }, A) { posa(-4, 'A', { pong: 1, ecoT: .5 }); mou(-4, 'A', 'eco', A.eco, .85, 3); posa(-.1, 'A', { vol: 0, eco: 0 }); } },
        /** Es queda sense greus durant dos compassos, i el que cau a l'1 els torna de cop. */
        filtre: { T: 8, fes({ mou, posa }, A) { mou(-8, 'A', 'hp', 0, .62, 7.5, 'exp'); mou(-3, 'A', 'eco', A.eco, .7, 2.5); posa(-.1, 'A', { vol: 0, eco: 0 }); } },
        /** S'apaga cap a sota l'aigua: per als finals que ja anaven baixant. */
        fons: { T: 8, fes({ mou, posa }, A) { mou(-8, 'A', 'lp', 0, .7, 7.5, 's'); mou(-4, 'A', 'eco', A.eco, .8, 3); posa(-.1, 'A', { vol: 0, eco: 0 }); } },
        /** S'allunya dins d'una sala gran, i en queda la cua. */
        sala: { T: 8, fes({ mou, posa }, A) { mou(-8, 'A', 'rev', 0, .9, 7.5, 's'); mou(-4, 'A', 'baix', undefined, 0, 3); posa(-.1, 'A', { vol: 0, rev: 0 }); } },
        /** Una estrebada al disc. */
        enrere: { T: 4, entra: -2, fes({ fa, posa }) { fa(-1.5, 'A', 'enrere', { dura: 1.4 }); posa(-.05, 'A', { vol: 0 }); } },
        /** El disc es queda sense corrent. */
        frena: { T: 4, entra: -3, fes({ fa, posa }) { fa(-2, 'A', 'enrere', { dura: 1.9, frena: true }); posa(-.05, 'A', { vol: 0 }); } },
    };
    function rescat({ S, E, de, a, viu, quant, des, ara, fix, C, repos: { A }, propi, junts, familia, diferents, passat, xoc, nomes }) {
        const T = ara ? 0 : 8, p = talla(de, a, { viu, des, ara, fix, quant });
        const seu = ara ? null : tallDe(S, { viu, des, abans: T });
        if (seu !== null) p.seu = seu;
        if (fix === null && C.gota && (familia !== 'canco' || C.gota.v > .7)) p.meu = C.gota.cop;
        const lliure = p.seu - des, baixa = mitjana(S.bombo, p.seu - 8, p.seu) < .5;
        const ordre = baixa ? ['fons', 'sala', 'eco', ...(diferents ? [] : ['frena'])] : familia === 'canco' ? ['sala', 'eco', 'frena', 'filtre'].filter(q => !diferents || q !== 'frena') : ['filtre', 'enrere', 'sala', 'eco'];
        // Els de fer-se notar, de tant en tant; i mai el mateix dos cops seguits
        const quin = RESCATS[nomes] ? nomes : ordre.find(q => RESCATS[q].T <= lliure && !passat.slice(0, q === 'enrere' || q === 'frena' ? 5 : 2).includes(q)) || (passat[0] !== 'eco' ? 'eco' : ordre.find(q => q !== 'eco' && RESCATS[q].T <= lliure) || 'eco');
        const e = escriu(), abans = -(RESCATS[quin].entra || -1);
        e.fa(-abans, 'B', 'entra', { cop: p.meu - abans * propi });
        RESCATS[quin].fes(e, A);
        e.posa(-.1, null, { creuat: .5 });
        e.mou(6, null, 'creuat', .5, 1, 1.5);
        e.fa(8, 'A', 'para');
        return { rutina: quin, p, linia: e.linia, fi: 8.25, junts: false, va: junts ? .5 + .3 * xoc : 1, motiu: junts ? 'val més un canvi net' : 'tempos massa lluny' };
    }

    /** Quant balla el tempo en un tros, 0…1: gent tocant, o una gravació que ensopega. Amb això no s'hi pot anar gaire estona junts. */
    function balla(x, a, z) {
        const m = x.mapa.map(t => t[2]).sort((p, q) => p - q), mig = m[m.length >> 1];
        let pitjor = 0;
        x.mapa.forEach(([t, c, per], i) => {
            const n = x.mapa[i + 1], fi = n ? n[1] : Infinity;
            if (fi > a && c < z) pitjor = Math.max(pitjor, Math.abs(per / mig - 1));
            if (n && fi > a && fi < z) pitjor = Math.max(pitjor, Math.abs(n[0] - t - (fi - c) * per) / per);        // o el compàs s'encalla de cop
        });
        return Math.min(1, Math.max(0, pitjor - .006) * 25);
    }

    /** El blend de sempre, amb nota: com de bé hi casen aquestes dues. */
    function barreja(c) {
        const { de, a, S, E, viu, des, ara, fix, xoc, llargs, repos, k } = c, com = { viu, des, ara, fix, xoc, quant: c.quant }, p = planifica(de, a, { ...com, llargs }) || planifica(de, a, { ...com, llargs: [16] });
        if (!p) return null;
        const { seu, meu, llarg: L, baix: b, bucle: n } = p;
        const s = n ? i => seu + (i - seu) % n : i => i;
        let veus = 0;
        for (let i = 0; i < L; i++) veus += Math.min(S.veu(s(seu + i)), E.veu(meu + i * k));
        const bombo = Math.min(mitjana(i => S.bombo(s(i)), seu, seu + b), canten(E.bombo, meu + b * k, meu + L * k));
        return { rutina: 'blend', p, ...blend({ p, x0: 0, repos, xoc, k }), junts: true, va: (.35 + .65 * bombo) * (1 - Math.min(.8, 2 * veus / L)) * (1 - .45 * xoc * Math.min(1, L / 32)) * (1 - .8 * Math.max(balla(de, seu, seu + L), balla(a, meu, meu + L * k))), motiu: n ? `A no té final: es repeteixen ${n} cops` : '' };
    }

    const RUTINES = { blend: barreja, doble, tasta, veu, redoble, talls, ...Pastis.rutines({ escriu, tallDe, canten, finestra }), ...Moments.rutines({ escriu, tallDe, canten, finestra }), rescat };
    const JUNTES = new Set(['blend', 'doble', 'tasta', 'veu', 'talls', 'respir', 'capes', 'resposta', 'anada', 'flota', 'alhora', 'bandes', 'quequeig', 'scratch', 'tons', 'malabars', 'traspas', 'paraula']);
    /** Els trucs de cada rutina de sempre, perquè no se'n repeteixi cap de seguida. */
    const TRUCS = { redoble: ['redoble'], talls: ['pingpong'], enrere: ['enrere'] };
    /** De quina mena és una rutina: les maneres de rescatar compten com una. */
    const mena = r => (RESCATS[r] ? 'rescat' : r);

    // Una mala mescla pesa més que deu de bones. Com més s'hi juga una rutina, més segur ha de ser el ritme de totes dues
    const RISC = { blend: 0, rescat: 0, doble: .75, veu: .65, respir: .7, capes: .7, flota: .7, bandes: .7, alhora: .8, tasta: .75, redoble: .8, talls: .85, resposta: .85, anada: .85, escalada: .8, engany: .8, quequeig: .75, scratch: .75, falsa: .5, rentat: .6, tons: .75, suspens: .75, clava: .75, malabars: .85, traspas: .8, paraula: .85 };
    /** Les que fan caure B a l'1: allà hi ha d'haver un bombo que no falli. */
    const CAUEN = new Set(['capes', 'redoble', 'talls', 'resposta', 'anada', 'flota', 'alhora', 'bandes', 'escalada', 'engany', 'quequeig', 'scratch', 'falsa', 'rentat', 'tons', 'suspens', 'clava', 'malabars', 'traspas', 'paraula']);
    /** Dues pujades seguides ja no pugen. */
    const PUJADES = new Set(['redoble', 'escalada', 'engany', 'quequeig', 'falsa', 'rentat']);
    /** Els que es noten: quantes mescles de descans demanen, segons la intensitat. Si a cada mescla hi ha un truc, deixa de ser un truc: a festival, una sí i una no. */
    const DISCRETS = new Set(['net', 'relleu', 'tall', 'retorn', 'falsa', 'sec']), VISTOSES = new Set(['redoble', 'talls', 'resposta', 'anada', 'escalada', 'engany', 'quequeig', 'scratch', 'rentat', 'tons', 'malabars', 'traspas', 'paraula']), DESCANS = [4, 2, 1];
    const vistosa = t => (t || []).some(x => !DISCRETS.has(x));
    const descansa = (trucs, dosi) => trucs.slice(0, DESCANS[dosi]).some(vistosa);
    /** Fins on ens podem refiar del ritme de totes dues, 0…1: que s'hagi sentit clar, i que la graella no balli. */
    function seguretat(de, a) {
        const una = x => {
            const ps = (x.mapa || []).map(m => m[2]).filter(v => v > 0).sort((p, q) => p - q), mig = ps[ps.length >> 1];
            return lim((x.confianca - .3) / .5, 0, 1) * (mig ? lim(1 - 12 * Math.max(ps[ps.length - 1] / mig - 1, 1 - ps[0] / mig), 0, 1) : 0);
        };
        return Math.min(una(de), una(a));
    }

    /**
     * Quina? Cada rutina té un pes, segons el gènere, i una nota, segons si aquestes dues cançons s'hi presten. La d'abans
     * no es repeteix. `propi`: cops de B per cada un d'A si va al seu tempo; `k`, si van junts. Entre les que queden a prop de la millor, a sorts: un DJ no fa sempre el mateix.
     */
    /**
     * Quants cops es queda tot mut enmig d'una mescla, perquè la que porta els greus en aquell moment fa una aturada seva.
     * Els quatre d'abans de caure no compten: allà el silenci hi va expressament.
     */
    function muts({ p, inici }, { S, E, k }) {
        let n = 0, seguits = 0;
        for (let t = Math.ceil(Math.max(inici, -32)); t < p.llarg; t++) {
            const callat = t < (p.baix || 0) ? S.ple(p.seu + t) < .15 * S.dalt : E.ple(p.meu + Math.floor((t - .001) * k)) < .15 * E.dalt;
            seguits = callat && !(t < 0 && t >= -4) ? seguits + 1 : 0;
            if (seguits === 2) n += 2; else if (seguits > 2) n++;
        }
        return n;
    }

    /**
     * Amb quants dB menys d'aguts es queda la pista en caure, contra el que hi sonava abans de començar la mescla. Fins a
     * cinc no es nota; a partir de deu, tothom sent que s'ha apagat alguna cosa, encara que el bombo piqui igual de fort.
     */
    const brilloDe = ({ p, inici }, { S, E, k }) => (p.meu === null ? 0 : salta(S, Math.max(S.i0, p.seu + Math.min(-8, inici) - 16), E, Math.round(p.cau ?? p.meu + (p.llarg || 0) * k)));
    const FOSC = [5, 13];
    /** Les que sorprenen només ho fan si no es veuen venir: en tota una estona, una de cada i prou. */
    const SORPRESES = new Set(['escalada', 'engany', 'quequeig', 'scratch', 'respir', 'talls', 'falsa', 'rentat', 'tons', 'suspens', 'clava', 'malabars', 'traspas', 'paraula']);
    /**
     * I si tot i així toca passar a una de més fosca, entra amb els aguts una mica amunt, la meitat del que hi falta i mai més
     * de quatre dB i mig; quan l'orella ja s'hi ha fet, tornen a lloc a poc a poc i ningú no ho nota.
     */
    function realca(x, alt) {
        const falta = -(x.p.brillo || 0) - FOSC[0] + 1;
        if (falta <= 0) return x;
        const cau = Math.max(0, x.p.cau !== undefined ? x.p.cau - x.p.meu : x.p.llarg || 0), dalt = Math.min(1, alt + Math.min(4.5, falta / 2) / 18), puja = v => (v !== undefined && v >= alt * .99 ? dalt : v);
        const linia = x.linia.map(e => (e.plat === 'B' && e.fes === 'alt' && e.t >= -.1 ? { ...e, ...(e.val !== undefined ? { val: puja(e.val) } : { de: puja(e.de), fins: puja(e.fins) }) } : e));
        const darrer = Math.max(cau, ...linia.filter(e => e.plat === 'B' && e.fes === 'alt').map(e => e.t + (e.dura || 0)));
        if (!linia.some(e => e.plat === 'B' && e.fes === 'alt' && e.t >= -.1)) linia.push({ t: cau, plat: 'B', fes: 'alt', de: alt, fins: dalt, dura: .5, corba: 'lineal' });
        linia.push({ t: darrer + 16, plat: 'B', fes: 'alt', de: dalt, fins: alt, dura: 32, corba: 's' });
        return { ...x, linia, fi: Math.max(x.fi, darrer + 48.25) };
    }

    /**
     * Una rutina ja escrita, sense deixar ningú amb la paraula a la boca: s'escolta, s'arregla, i si tot i així talla una frase es
     * prova en un altre final de frase d'A. I si cap sortida no ho deixa net, per una altra entrada de B: on surt l'una i on entra
     * l'altra es trien juntes. `y`: el que ha tornat; `S`: A, amb els llocs que ja no es volen.
     */
    const PROVES = 4, ENTRADES = 2;
    function neta(r, y, S, c) {
        let bo = null;
        const prova = (y, S, C, voltes) => {
            for (let i = 0; y; i++) {
                const com = { de: c.de, a: c.a, k: y.junts ? c.k : c.propi, repos: c.repos }, { x, lleig: veus } = Frases.cuida(y, com);
                const lleig = veus + (x.p.meu === null ? 0 : Frases.fonament(x, { ...com, S: c.S, E: c.E, xoc: c.xoc, puja: c.puja }).lleig);
                if (!bo || x.va * Math.exp(-lleig) > bo.va * Math.exp(-bo.lleig)) bo = { ...x, lleig };
                if (lleig < .3 || c.ara || i + 1 >= voltes || S.vetats.has(y.p.seu)) break;
                S.vetats.add(y.p.seu);
                y = RUTINES[r]({ ...c, S, C });
            }
        };
        prova(y, S, c.C, PROVES);
        if (bo && !c.ara && c.fix === null) for (const gota of c.C.altres || []) {
            if (bo.lleig < .3) break;
            const S2 = { ...S, vetats: new Set() }, C = { ...c.C, gota };
            prova(RUTINES[r]({ ...c, S: S2, C }), S2, C, ENTRADES);
        }
        return bo;
    }

    function tria(c, pesos, atzar, nomes) {
        const xs = [], pot = [], festival = c.pastis && c.dosi === 2 && !nomes, prou = festival ? .7 : .4, F = Frases.frases(c.de);
        /** El que val, sense comptar-hi les frases; 0 si no hi pot anar. */
        const val = (r, x) => {
            // On B es queda sola hi ha d'haver tota la cançó, i no un bombo pelat
            const cau = x.p.cau ?? x.p.meu;
            if (!nomes && r !== 'blend' && r !== 'rescat' && c.fix === null && plena(c.E, Math.round(cau + x.p.llarg * c.k)) < PLENA) return -1;
            if (!nomes && CAUEN.has(r) && mitjana(c.E.bombo, cau, cau + 16) < .85) return -1;
            const v = c.millor ? [] : c.passat.map(mena), repetida = v[0] === r ? (r === 'rescat' ? .5 : 0) : v[1] === r ? .6 : PUJADES.has(r) && PUJADES.has(v[0]) ? .25 : 1;
            const sorpresa = SORPRESES.has(r) ? .35 ** v.slice(2, 8).filter(x => x === r).length : 1;
            const inici = Math.min(0, ...x.linia.map(e => e.t)), mut = c.fix === null && x.p.meu !== null ? muts({ p: x.p, inici }, c) : 0;
            x.p.brillo = brilloDe({ p: x.p, inici }, c);
            const fosc = c.fix === null ? 1 - .85 * lim((-x.p.brillo - FOSC[0]) / (FOSC[1] - FOSC[0]), 0, 1) : 1;
            // Després d'un efecte gros, torna a posar la música al davant.
            const musical = ['capes', 'respir', 'flota', 'bandes', 'alhora', 'blend'].includes(r);
            const pes = !festival ? 1 : musical ? (c.calma ? 1.65 : 1.2) : VISTOSES.has(r) && !c.millor && c.passat.slice(0, 3).some(q => VISTOSES.has(q)) ? .65 : 1;
            // Una mescla suau no té res que tapi una nova que hi cau sense melodia; les grans, el cop de caure; i capes, la base que ja duia
            const pelada = musical && r !== 'capes' && c.fix === null && melodia(c.S, x.p.seu - 60, x.p.seu - 20, c.E, cau + x.p.llarg * c.k, cau + x.p.llarg * c.k + 32) < PELADA ? .15 : 1;
            const grinyola = SOLAPEN.has(r) && c.grinyolen ? .3 : 1;
            return pes * pelada * grinyola * Math.max(.05, pesos[r] || 0) * Math.max(0, x.va) * repetida * sorpresa * fosc * (mut ? Math.max(.05, .4 - .1 * mut) : 1);
        };
        for (const r in RUTINES) {
            if (nomes ? r !== mena(nomes) && r !== 'rescat' : !pesos[r] && r !== 'rescat') continue;
            if (!c.junts && JUNTES.has(r)) continue;
            if (c.diferents && r === 'scratch' && !nomes) continue;
            if (!nomes && (c.segur < RISC[r] || (c.calma && VISTOSES.has(r)))) continue;
            // Els daus de cadascuna són seus: el que hagin fet les altres no li canvia res
            const seva = { ...c, nomes, atzar: atzar.per ? atzar.per(r) : atzar }, S = { ...c.S, frases: F, vetats: new Set() }, y = RUTINES[r]({ ...seva, S }), v = y ? val(r, y) : -1;
            if (v >= 0) pot.push({ r, y, S, v, seva, i: pot.length });
        }
        // De la que més promet a la que menys: les que ja no poden guanyar no cal escoltar-les
        let dalt = 0;
        for (const { r, y, S, v, seva } of pot.sort((p, q) => q.v - p.v || p.i - q.i)) {
            const x = v < prou * dalt && !nomes ? { ...y, lleig: 0 } : neta(r, y, S, seva), n = x.p === y.p ? v : val(r, x);
            if (n < 0) continue;
            const punts = n * Math.exp(-x.lleig);
            dalt = Math.max(dalt, punts);
            xs.push({ ...x, punts });
        }
        if (nomes) xs.sort((p, q) => (mena(p.rutina) === mena(nomes) ? 0 : 1) - (mena(q.rutina) === mena(nomes) ? 0 : 1));
        if (nomes && xs[0].rutina === nomes) return { ...xs[0], candidats: [] };
        const bones = xs.filter(x => x.punts >= dalt * prou), tot = bones.reduce((n, x) => n + x.punts ** 1.5, 0);
        // La de més nota. A sorts, només si s'ha demanat així
        let q = c.millor ? 0 : atzar() * tot, bo = c.millor ? xs.reduce((p, x) => (x.punts > p.punts ? x : p)) : bones[bones.length - 1];
        if (!c.millor) for (const x of bones) { q -= x.punts ** 1.5; if (q <= 0) { bo = x; break; } }
        return { ...bo, candidats: xs.map(x => ({ rutina: x.rutina, punts: Math.round(x.punts * 100) / 100 })).sort((x, y) => y.punts - x.punts) };
    }

    /** Sense ritme clar no hi ha res a quadrar: una fosa llarga, amb els greus que es relleven al mig. */
    function fosa({ p, x0, repos: { A, B }, ja }) {
        const { linia, mou, posa, fa } = escriu(), L = p.llarg;
        if (!ja) fa(0, 'B', 'entra', { cop: p.meu });
        posa(0, 'B', { baix: 0 });
        mou(0, null, 'creuat', x0, 1, L);
        mou(L * .4, 'B', 'baix', 0, B.baix, L * .2); mou(L * .4, 'A', 'baix', A.baix, 0, L * .2);
        fa(L, 'A', 'para');
        return { linia, fi: L + .25 };
    }

    /**
     * Quan toca sortir, moltes cançons són al seu respir, i d'allà no se'n surt ballant. Si a tot el tros no hi ha cap final de mitja frase
     * que vingui de quatre compassos amb bombo, val el més proper: just quan el bombo marxa, o la frase d'haver tornat.
     */
    const ESTIRA_SORTIDA = { abans: 64, despres: 56 };
    function ambBombo(S, viu, des) {
        const bo = c => S.pos(c) % 16 === 0 && mitjana(S.bombo, c - 16, c) >= .8, dins = c => c >= viu.des && c <= viu.fins;
        let val = null, lluny = 99;
        for (let c = Math.ceil(Math.max(des + 40, viu.des - ESTIRA_SORTIDA.abans)); c <= Math.min(S.i1 - 32, viu.fins + ESTIRA_SORTIDA.despres); c++) if (bo(c)) {
            if (dins(c)) return viu;
            const d = c < viu.des ? viu.des - c : c - viu.fins;
            if (d < lluny) { lluny = d; val = c; }
        }
        return val === null ? viu : { des: val - 1, fins: val + 1 };
    }

    /**
     * La mescla sencera. `de`, `a`: plats, amb `genere` i `veu` si se saben. `vel`: a quina velocitat va A. `des`, `ara`, `fix`: com a planifica.
     * `viu`: { des, fins }, si A no ha d'esperar a acabar-se. `firma`: a la manera de dj-pastis.js. `dosi`: 0 precís, 1 club, 2 festival; `quant`, els segons que sonarà `a`. `trucs`: els de les últimes mescles.
     * `x0`: on és el crossfader, 0 a A i 1 a B. `girat`: B ja té els greus. `repos`: { A, B }, on són els mandos i on han de tornar.
     * `curt`: s'ha demanat ara: res d'entrades de setze compassos. `ja`: totes dues ja sonen. `passat`: les últimes rutines, la més nova davant. `atzar`: 0…1. `nomes`: aquesta, si s'hi pot.
     * `millor`: res a sorts ni segons el que s'hagi fet abans: d'aquesta a aquesta, sempre la mateixa mescla, la de més nota.
     * `puja`: quants semitons sonarà B per sobre de com es va gravar, contra els d'A; amb això es mira si lliguen allà on es troben.
     * Torna { rutina, seu, meu, llarg, baix, bucle, linia, inici, fi, junts, motius, pont, candidats }. inici: el primer cop on passa res.
     */
    function prepara(de, a, { vel = 1, des = 0, ara = false, fix = null, xoc = 0, x0 = 0, repos, ja = false, girat = false, passat = [], atzar = Math.random, nomes = '', firma = false, dosi = 1, trucs = [], viu = null, curt = false, puja = null, millor = false, grinyolen = false, quant = (ESTADA[dosi] || [])[0] } = {}) {
        if (millor) trucs = [];
        de = recorda(de); a = recorda(a);
        if (repos) repos = { A: { to: 0, bomba: 0, gel: 0, costat: 0, ...repos.A }, B: { to: 0, bomba: 0, gel: 0, costat: 0, ...repos.B } };
        const ritme = teRitme(de) && teRitme(a), motius = [], surt = (rutina, p, r, mes = {}) => ({ rutina, ...p, linia: r.linia, fi: r.fi, inici: Math.min(0, ...r.linia.map(e => e.t)), motius, pont: false, candidats: [], trucs: [], firma: false, ...mes });
        if (!ritme) {
            const p = { seu: des, meu: fix ?? (dosi === 0 ? 0 : a.bpm ? Math.max(0, a.primer) * a.bpm / 60 : 0), llarg: 16, baix: 8, bucle: 0 };
            motius.push('sense ritme clar');
            return surt('fosa', p, fosa({ p, x0, repos, ja }), { junts: false });
        }
        const e = estira(de.bpm * vel, a.bpm), k = e * a.bpm / (de.bpm * vel), lluny = Math.abs(e - 1);
        if (ja) {
            const p = { seu: Math.ceil(des), meu: null, llarg: COPS_MESCLA, baix: COPS_MESCLA / 2, bucle: 0 };
            motius.push('ja sonaven totes dues');
            return surt('blend', p, blend({ p, x0, repos, xoc, k, ja, girat }), { junts: lluny <= MAX_AUTO });
        }
        // Dues de màkina, o la firma triada a mà: a l'atac
        const parellaRapida = dosi === 2 && [de, a].every(x => ['makina', 'trance'].includes(x.genere) && (x.bpm < 100 ? 2 * x.bpm : x.bpm) >= 130);
        const pastis = firma || parellaRapida || (de.genere === 'makina' && a.genere === 'makina'), perfil = pastis ? Pastis.perfil(firma) : ajunta(de.genere, a.genere), max = perfil.estira;
        // Fins a `max` ho posa tot B; una mica més enllà, A s'hi va acostant abans; més, no es barregen
        const junts = lluny <= (ara ? MAX_AUTO : Math.min(MAX_AUTO, max + .05));
        const familia = [de.genere, a.genere].some(g => g === 'pop' || g === 'rock') ? 'canco' : 'pista';
        // Si A s'enfonsa just quan ja gairebé ha sonat prou, se'n surt abans. Per un pou de més d'hora, no: s'ha de sentir la cançó
        const pou = viu && !ara && forats(de).find(f => f.cop > des + 40 && f.cop >= viu.des - 16 && f.cop < viu.fins + 48);
        if (pou) { viu = { des: Math.min(viu.des, Math.max(viu.des - 32, pou.cop - 48)), fins: Math.min(viu.fins, pou.cop) }; motius.push('surt abans que A s\'enfonsi'); }
        if (viu && !ara) { const y = ambBombo(mira(de), viu, des); if (y !== viu) { viu = y; motius.push('surt on A encara té bombo'); } }
        const diferents = sonDiferents(de.genere, a.genere), llargs = diferents && perfil.llargs.some(L => L <= 32) ? perfil.llargs.filter(L => L <= 32) : perfil.llargs;
        if (diferents) motius.push('són mons diferents: curta i neta');
        // Precís: cançons senceres i un canvi senzill al final. Si algú ha triat una altra tècnica a mà, aquella
        const sencer = dosi === 0 && !nomes;
        const x = sencer ? { ...Sencera.canvi({ S: mira(de), E: mira(a), k, propi: a.bpm / (de.bpm * vel), xoc, junts, des, ara, fix, repos, escriu }), candidats: [] } : tria({ millor, diferents, S: mira(de), E: mira(a), C: cues(a, viu && quant), quant, de, a, des, ara, viu, dosi, trucs, pastis, curt, segur: seguretat(de, a), calma: descansa(trucs, dosi), atzar, fix, xoc, grinyolen, puja, k, propi: a.bpm / (de.bpm * vel), junts, llargs, repos, passat, familia }, Pastis.dosifica({ ...perfil.pesos, paraula: Pastis.AJUST.pesos.paraula }, dosi), atzar, nomes);
        if (pastis) { const y = Moments.vesteix({ ...x, propi: a.bpm / (de.bpm * vel) }, { E: mira(a), k, junts, dosi, atzar: atzar.per ? atzar.per('vesteix') : atzar, baix: repos.B.baix, fix }); x.linia = y.linia; x.fi = y.fi; x.trucs = x.trucs || TRUCS[x.rutina] ? [...new Set([...(TRUCS[x.rutina] || []), ...y.trucs])] : y.trucs; }
        if (fix === null && x.junts && !sencer) { const y = realca(x, repos.B.alt); if (y !== x) { x.linia = y.linia; x.fi = y.fi; motius.push(`B és més fosca (${x.p.brillo.toFixed(0)} dB): hi entra amb els aguts amunt`); } }
        if (perfil.pont) motius.push('pont entre dos gèneres');
        if (x.junts) motius.push(`tempo ${((e - 1) * 100).toFixed(1)} %`, xoc > .3 ? 'els tons no lliguen' : 'els tons lliguen');
        if (x.motiu) motius.push(x.motiu);
        let va = vel;
        if (x.junts && lluny > max && !ara) {
            const t0 = Math.min(...x.linia.map(q => q.t)), R = Math.min(32, Math.floor(x.p.seu + t0 - des - 1)), v = vel * (1 + Math.sign(e - 1) * max) / e;
            if (R >= 8) { va = v; x.linia.push({ t: t0 - R, plat: 'A', fes: 'rampa', v, dura: R }); motius.push(`A s'hi acosta abans: ${((v / vel - 1) * 100).toFixed(1)} % en ${R} cops`); }
        }
        const puja1 = pastis && dosi === 2 && x.tensio ? va * (1 + Pastis.AJUST.tensio) : 0;
        if (puja1) motius.push('puja una mica cap a la caiguda');
        // B cau al seu tempo, no al d'A: si és més viva, puja la que se'n va, i no l'ha de recuperar la nova quan ja sona sola
        const seva = x.junts && !ara ? Math.max(va, Math.min(SOSTRE, vel / e)) : va;
        if (Math.max(puja1, seva) > va * 1.0005) {
            const v = Math.max(puja1, seva), cau = x.rutina === 'blend' ? x.p.baix : 0, abans = va === vel ? des + 1 - x.p.seu : Math.min(...x.linia.map(q => q.t + (q.fes === 'rampa' ? q.dura : 0)));
            const t = Math.max(abans, cau - lim(Math.ceil((v / va - 1) * 200) * 4, 8, 32)), dura = cau - t;
            if (dura >= 8) { x.linia.push({ t, plat: 'A', fes: 'rampa', v, dura }); if (seva > va * 1.0005) motius.push(`A puja un ${((v / va - 1) * 100).toFixed(1)} % perquè B caigui al seu tempo`); }
        }
        return surt(x.rutina, x.p, x, { tempo: x.junts ? e - 1 : null, lliguen: xoc <= .3, junts: x.junts, pont: perfil.pont, candidats: x.candidats, trucs: x.trucs || TRUCS[x.rutina] || [], firma: pastis, va: x.va, lleig: x.lleig || 0, sencera: sencer });
    }

    /** El que s'espera, com a molt, a trobar un final de frase quan es demana una mescla ara mateix, en cops. */
    const ESPERA = 24;
    /**
     * Una mescla ara mateix, però ben feta: cau a la primera frase que ve. Dos compassos de més no els nota ningú; caure
     * enmig d'una frase, tothom. Si no se'n saben les frases o no n'hi surt cap de bona, al compàs que ve, com sempre.
     */
    function preparaAra(de, a, o) {
        de = recorda(de); a = recorda(a);
        if (o.dosi === 0 && !o.nomes) return prepara(de, a, { ...o, ara: true, viu: null });
        const frases = x => teRitme(x) && Boolean((x.frase || []).length && (x.forca || []).length);
        if (!o.ja && frases(de) && frases(a)) {
            const p = prepara(de, a, { ...o, ara: false, curt: true, viu: { des: o.des, fins: o.des + ESPERA + COPS_MESCLA } });
            if (p.junts && !RESCATS[p.rutina] && p.seu < mira(de).i1 - 2 && p.seu - o.des <= 32 + ESPERA + COPS_MESCLA) return p;
        }
        return prepara(de, a, { ...o, ara: true, viu: null });
    }

    const api = { preparaAra, planifica, talla, prepara, estira, teRitme, mena, seguretat, VISTOSES, SOLAPEN, RUTINES: Object.keys(RUTINES), RESCATS: Object.keys(RESCATS), ABANS, MAX_AUTO, COPS_MESCLA };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJRutines = api;
})(typeof window !== 'undefined' ? window : globalThis);
