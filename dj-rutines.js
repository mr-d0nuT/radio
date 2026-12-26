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
    const { mira, mitjana, repetible } = root.DJEstructura || (typeof require !== 'undefined' ? require('./dj-estructura.js') : null);

    const COPS_MESCLA = 16;
    /** Sense prémer res no s'estira una cançó més d'això: passat aquí, no es barregen. */
    const MAX_AUTO = .1;
    /** B ja corre, callada, uns cops abans: així a la pantalla es veu venir. */
    const ABANS = 4;
    const lim = (x, a, b) => Math.max(a, Math.min(b, x));
    /** Quant s'ha d'estirar b (bpm) per anar amb a, comptant que 70 i 140 van junts. */
    const estira = (a, b) => [1, 2, .5].map(k => a * k / b).sort((x, y) => Math.abs(Math.log(x)) - Math.abs(Math.log(y)))[0];
    const teRitme = x => Boolean(x.bpm && x.mapa && x.mapa.length && x.confianca >= .3);
    /** Com de bon lloc és un cop per començar-hi res: la frase, mitja, un quart, el compàs. */
    const val = p => (p % 32 === 0 ? 1 : p % 16 === 0 ? .8 : p % 8 === 0 ? .4 : p % 4 === 0 ? .1 : -1);

    /** Els compassos on A pot començar a deixar-ho. `net`: són principis de frase, i no el primer que passa. */
    function sortides(S, des, ara, marge) {
        const seus = [];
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
    function planifica(de, a, { des = 0, ara = false, fix = null, xoc: tons = 0 } = {}) {
        const S = mira(de), E = mira(a), k = estira(de.bpm, a.bpm) * a.bpm / de.bpm;     // cops de la nova per cada cop de la que surt
        const { seus, net } = sortides(S, des, ara, 8), meus = [];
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
            for (const meu of meus) for (const L of net ? [64, 48, 32, 16] : [COPS_MESCLA]) {
                if (net && !bucle && seu + L > S.i1) continue;
                if (bucle && L <= bucle) continue;
                const llarg = Math.min(L, queda), m = c => meu + (c - seu) * k;
                // Per a cada canvi de greus possible: abans, el bombo d'una; després, el de l'altra
                for (let b = 8; b <= Math.max(8, llarg * .75); b += 8) {
                    if (b < llarg * .25) continue;
                    const baix = llarg < 16 ? llarg / 2 : b, gir = seu + baix, fi = seu + llarg;
                    let xoc = 0, perd = 0, salta = 0;
                    for (let c = seu; c < fi; c++) xoc += Math.max(0, pleS(c) + E.ple(m(c)) - 1.25);
                    for (let c = bucle ? seu + bucle : fi; c < S.fi; c++) perd += S.ple(c);
                    for (let c = E.i0; c < meu; c++) salta += E.ple(c);
                    const v = 2 * val(S.pos(seu)) + 2 * val(E.pos(meu)) + val(S.pos(s(gir))) + 1.5 * val(E.pos(Math.round(m(gir))))
                        + 3.5 * mit(bomboS, seu, gir) + 3 * mit(E.bombo, Math.round(m(gir)), Math.round(m(fi))) + 2 * mit(E.bombo, Math.round(m(fi)), Math.round(m(fi)) + 16) + mit(E.ple, Math.round(m(fi)), Math.round(m(fi)) + 16)
                        + (L === 16 ? 0 : .6) - 1.6 * tons * L / 32 - 3 * xoc / llarg - (ara ? 0 : .02 * perd) - .012 * salta
                        - (bucle ? .6 + .4 * (1 - volta.get(seu)) + .25 * (llarg / bucle - 2) : 5 * Math.max(0, fi - S.fi - 2) / llarg);
                    if (!bo || v > bo.v) bo = { v, seu, meu, llarg, baix, bucle };
                    if (llarg < 16) break;
                }
            }
        }
        return bo;
    }

    /** Quan no es poden barrejar: A diu l'última frase sencera i B hi cau a sobre de l'1, ja amb bombo. */
    function talla(de, a, { des = 0, ara = false, fix = null } = {}) {
        const S = mira(de), E = mira(a), { seus } = sortides(S, des, ara, 0), meus = [];
        if (fix !== null) meus.push(fix);
        else for (let c = E.i0; c <= Math.min(E.i0 + 160, E.i0 + (E.fi - E.i0) * .4); c++) if (E.pos(c) % 16 === 0) meus.push(c);
        if (!meus.length) meus.push(E.i0);
        let seu = seus[0], bs = -1e9, meu = meus[0], bm = -1e9;
        for (const c of seus) { let perd = 0; for (let i = c; i < S.fi; i++) perd += S.ple(i); const v = 2 * val(S.pos(c)) + 2 * mitjana(S.ple, c - 8, c) - .03 * perd; if (v > bs) { bs = v; seu = c; } }
        for (const c of meus) { let salta = 0; for (let i = E.i0; i < c; i++) salta += E.ple(i); const v = 2 * val(E.pos(c)) + 2.5 * mitjana(E.bombo, c, c + 16) + 1.5 * mitjana(E.ple, c, c + 16) - .03 * salta; if (v > bm) { bm = v; meu = c; } }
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

    /** Les tres maneres de sortir d'un pas difícil. En totes, B entra neta a l'1 i al seu tempo. */
    const RESCATS = {
        /** L'última paraula se'n va amb eco. */
        eco({ mou, posa }, A) { mou(-4, 'A', 'eco', A.eco, .85, 3); posa(-.1, 'A', { vol: 0, eco: 0 }); },
        /** Es queda sense greus durant dos compassos, i el que cau a l'1 els torna de cop. */
        filtre({ mou, posa }, A) { mou(-8, 'A', 'hp', 0, .62, 7.5, 'exp'); mou(-3, 'A', 'eco', A.eco, .7, 2.5); posa(-.1, 'A', { vol: 0, eco: 0 }); },
        /** S'apaga cap a sota l'aigua: per als finals que ja anaven baixant. */
        fons({ mou, posa }, A) { mou(-8, 'A', 'lp', 0, .7, 7.5, 's'); mou(-4, 'A', 'eco', A.eco, .8, 3); posa(-.1, 'A', { vol: 0, eco: 0 }); },
    };
    function rescat({ p, repos: { A }, quin, k = 1 }) {
        const e = escriu();
        e.fa(-1, 'B', 'entra', { cop: p.meu - k });
        RESCATS[quin](e, A);
        e.posa(-.1, null, { creuat: .5 });
        e.mou(6, null, 'creuat', .5, 1, 1.5);
        e.fa(8, 'A', 'para');
        return { linia: e.linia, fi: 8.25 };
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
     * La mescla sencera. `de`, `a`: plats. `vel`: a quina velocitat va A. `des`, `ara`, `fix`: com a planifica.
     * `x0`: on és el crossfader, 0 a A i 1 a B. `girat`: B ja té els greus. `repos`: { A, B }, on són els mandos i on han de tornar.
     * `ja`: totes dues ja sonen. `ultima`: l'última manera de fer-ho, per no repetir-la.
     * Torna { rutina, seu, meu, llarg, baix, bucle, linia, fi, junts, motius }.
     */
    function prepara(de, a, { vel = 1, des = 0, ara = false, fix = null, xoc = 0, x0 = 0, repos, ja = false, girat = false, ultima = '' } = {}) {
        const ritme = teRitme(de) && teRitme(a), e = ritme ? estira(de.bpm * vel, a.bpm) : 1, junts = ritme && Math.abs(e - 1) <= MAX_AUTO;
        const k = ritme ? e * a.bpm / (de.bpm * vel) : 1, motius = [];
        let p, r, rutina;
        if (!ritme) {
            p = { seu: des, meu: fix ?? (a.bpm ? Math.max(0, a.primer) * a.bpm / 60 : 0), llarg: 16, baix: 8, bucle: 0 };
            rutina = 'fosa'; r = fosa({ p, x0, repos, ja }); motius.push('sense ritme clar');
        } else if (ja) {
            p = { seu: Math.ceil(des), meu: null, llarg: COPS_MESCLA, baix: COPS_MESCLA / 2, bucle: 0 };
            rutina = 'blend'; r = blend({ p, x0, repos, xoc, k, ja, girat }); motius.push('ja sonaven totes dues');
        } else if (junts) {
            p = planifica(de, a, { des, ara, fix, xoc });
            rutina = 'blend'; r = blend({ p, x0, repos, xoc, k });
            motius.push(`tempo ${((e - 1) * 100).toFixed(1)} %`, xoc > .3 ? 'els tons no lliguen: melodies per torns' : 'els tons lliguen');
            if (p.bucle) motius.push(`A no té final: es repeteixen ${p.bucle} cops`);
        } else {
            p = talla(de, a, { des, ara, fix });
            const S = mira(de), baixa = mitjana(S.bombo, p.seu - 8, p.seu) < .5;
            const pot = (baixa ? ['fons', 'eco'] : ['filtre', 'eco']).filter(q => q !== ultima && (q === 'eco' || p.seu - des >= 8)), quin = pot[0] || 'eco';
            rutina = quin; r = rescat({ p, repos, quin, k: a.bpm / (de.bpm * vel) }); motius.push(`tempos massa lluny (${((e - 1) * 100).toFixed(0)} %)`);
        }
        return { rutina, ...p, ...r, junts, motius };
    }

    const api = { planifica, talla, prepara, estira, teRitme, ABANS, MAX_AUTO, COPS_MESCLA };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJRutines = api;
})(typeof window !== 'undefined' ? window : globalThis);
