/*
 * DJ, ELS MOMENTS — el que fa aixecar els braços, i el que posa la pell de gallina
 *
 * Set maneres de passar d'una cançó a l'altra que no s'esperen: falsa (A s'enfila cap a la seva caiguda, la que tothom es
 * sap, i la que cau és B), rentat (A es dissol en una sala que creix, i es talla en sec), tons (una nota de B tocada com un
 * teclat a sobre del ritme d'A), escalada (la volta s'enfila de to mentre el bombo es
 * desmunta), engany (sembla que cau, i no; quatre cops després, sí), quequeig (la veu
 * de la que ve, trossejada, fins que cau) i scratch (la mà al disc). I els tocs, a mitja cançó, quan en sona una de sola: la mà als
 * greus, als mitjos, als aguts i al filtre, i trossos d'altres cançons (dj-mostres.js) que hi treuen el cap uns segons, on toca.
 */
(function (root) {
    'use strict';
    const { recorda, cues, mitjana, aguanta, mira, trossos, forats, hiHaPou } = root.DJEstructura || (typeof require !== 'undefined' ? require('./dj-estructura.js') : null);
    const { frases, tall } = root.DJFrases || (typeof require !== 'undefined' ? require('./dj-frases.js') : null);
    const { sort } = root.DJPastis || (typeof require !== 'undefined' ? require('./dj-pastis.js') : null);
    const { segonsDe, copDe } = root.DJRitme || (typeof require !== 'undefined' ? require('./dj-ritme.js') : null);
    const { rasca, FRASES } = root.DJPatrons || (typeof require !== 'undefined' ? require('./dj-patrons.js') : null);
    const { bessones } = root.DJParaules || (typeof require !== 'undefined' ? require('./dj-paraules.js') : null);
    const lim = (x, a, b) => Math.max(a, Math.min(b, x));

    // ---- Per ajustar d'oïda
    const AJUST = {
        puja: [5, 7, 12],                                 // semitons que s'enfila una volta, segons la intensitat
        baixa: .7, cua: 6,                                // el vent que torna a baixar després de caure: quant, i en quants cops
        bomba: .55,                                       // com respira amb el bombo nou el que queda del vell
        pou: { mut: .2, fil: .1, min: 5, max: 72 },                         // una aturada que se salta: per sota de què no hi sona res, o només un fil; des de quants cops, i el salt més llarg
        mans: [[0, 0], [1, 2], [4, 7]], cites: [[0, 0], [1, 1], [1, 2]],      // a cada cançó, quantes vegades hi va la mà i quantes hi sona un tros d'una altra, segons la intensitat
        lluny: 24, entrecites: 64,                        // i els cops de cançó neta que queden entre l'una i l'altra
        caixa: .8, esclat: [[0, 0], [0, .45], [.4, .9]], epileg: [0, .3, .55], aguanta: [1, .7, .46], empenta: 1.12, forat: [0, 0, .14],      // el redoble de caixa, l'esclat (a les netes i a les grans), cada quant torna a caure; i la mà al volum: fins on aguanta la pujada, quant empeny a l'1 i què queda al mig cop d'abans
        penjat: { mig: .58, cop: .4, primer: .45 },       // el compàs de la falsa caiguda: com de plena hi ha d'anar B, de mitjana, al cop més buit i al primer, contra el seu ple
        pregunta: .2, fonda: .5,                          // fins on s'aprima la frase que es queda penjada, i quants greus hi queden: amb menys, no s'hi sent
        crida: 1.6,                                       // quant pugen els mitjos de la que diu la paraula que tothom espera
        pell: .06,                                        // els mitjos que queden als trossos dels malabars
        costats: { dura: [3.7, 5], canta: .7, v: 1.3, quant: [0, .4, .45] },      // la veu que es passeja: quants segons, on, les ganes, i a quantes cançons (a totes, ja no sorprèn)
        apartat: [.5, .36],                               // quan es desmunta el bombo: què en queda, primer i després
    };

    /** Les rutines. `h`: les eines de dj-rutines.js. */
    function rutines({ escriu, tallDe, canten, finestra }) {
        /** B cau sencera a l'1. El vent torna a baixar, respirant amb el seu bombo, i la cua d'A s'apaga a sota. */
        function cau({ mou, posa, fa }, A, B, vent = AJUST.baixa) {
            posa(0, 'A', { vol: 0, rev: 0, eco: 0, to: A.to, bomba: AJUST.bomba }); posa(0, null, { corba: 0, creuat: .5 });
            if (vent) mou(0, 'A', 'aire', vent, 0, AJUST.cua, 'lineal'); else posa(0, 'A', { aire: 0 });
            posa(0, 'B', { vol: B.vol, baix: B.baix, mig: B.mig, alt: B.alt, hp: 0, eco: 0, rev: 0, to: B.to });
            mou(6, null, 'creuat', .5, 1, 1.5);
            fa(8, 'A', 'para'); posa(8, 'A', { bomba: 0 });
        }
        /** B, a punt des d'abans: al tempo d'A si hi van junts, i si no, al seu. `t`: en quin cop comença. */
        const entra = ({ fa }, c, meu, t) => (c.junts ? fa(t, 'B', 'entra', { cop: meu + t * c.k, junts: true, clau: true }) : fa(t, 'B', 'entra', { cop: meu + t * c.propi }));

        /**
         * Escalada: vuit compassos. Els bombos se'n van l'un darrere l'altre, la volta s'encongeix i s'enfila de to, i quan
         * ja no pot pujar més, un cop de buit amb la seva cua. I B.
         */
        function escalada(c) {
            const { S, viu, des, ara, fix, C, repos: { A, B }, junts, dosi, atzar, curt = false } = c, meu = fix ?? (C.gota && C.gota.cop);
            if (meu === null || meu === undefined) return null;
            let T = ara || curt ? 16 : 32, seu = tallDe(S, { viu, des, ara, abans: T, bombo: 3, roda: [16, 4] });
            if (seu === null || canten(S.bombo, seu - T, seu) < .6) { T = 16; seu = tallDe(S, { viu, des, ara, abans: T, bombo: 3, roda: [16, 4] }); }
            if (seu === null) return null;
            const bombo = canten(S.bombo, seu - T, seu);
            if (bombo < .6) return null;
            const o = escriu(), { mou, posa, fa } = o, crit = junts && C.crit && C.crit.v > .55 ? C.crit : null, fi = atzar() < .35 ? 0 : crit && atzar() < .6 ? -2 : -1;
            if (T === 32) {
                // Primer s'allunyen els bombos parells; després només queda a prop el de l'1 de cada compàs. Callats del tot, no:
                // hi ha cançons que sense el bombo es queden sense res, i allò ja no és una pujada, és un forat
                for (let t = -32; t < -16; t++) if (t < -24 ? t % 2 : t % 4) { posa(t - .06, 'A', { baix: A.baix * AJUST.apartat[t < -24 ? 0 : 1] }); posa(t + .94, 'A', { baix: A.baix }); }
            }
            posa(-16.06, 'A', { baix: A.baix });
            for (const [t, temps] of [[-16, 4], [-8, 2], [-4, 1], [-2.5, .5], [-1.5, .25], [-.5, .125]]) if (t < fi) fa(t, 'A', 'bucle', { cop: seu - 16, temps });
            mou(-16, 'A', 'hp', 0, .5, 16 + fi, 'exp'); mou(-T, 'A', 'aire', 0, .85, T + fi, 's');
            // El buit, de vegades, és sec: ni eco ni sala, un cop de no-res que fa que el bombo que ve pesi el doble
            const sec = fi === -1 && atzar() < .5;
            mou(-4, 'A', 'to', A.to, A.to + AJUST.puja[dosi], 4 + fi - .02, 'lineal'); if (!sec) mou(-3, 'A', 'rev', 0, .7, 3 + fi - .02);
            if (fi) {                                     // el buit: se'n va tot de cop i en queda la cua
                posa(fi, 'A', { vol: 0, aire: 0, rev: 0 });
                if (fi === -2) {                          // i al buit, la veu de la que ve, sola
                    posa(-2.06, 'B', { vol: 0, baix: 0, hp: .3, rev: 0 }); posa(-2.05, null, { creuat: .5 });
                    fa(-2, 'B', 'salta', { cop: crit.cop }); posa(-2, 'B', { vol: B.vol }); mou(-1, 'B', 'rev', 0, .6, .8); posa(-.12, 'B', { vol: 0 });
                    fa(0, 'B', 'salta', { cop: meu });
                }
            }
            entra(o, c, meu, junts ? -4 : -1);
            cau(o, A, B);
            return { rutina: 'escalada', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia: o.linia, fi: 8.25, junts, trucs: ['redoble', ...(fi === -2 ? ['crit'] : sec ? ['sec'] : [])], rull: [-Math.min(T, 16), fi || -.05],
                va: (C.gota ? C.gota.v : .6) * bombo * (T === 32 ? 1 : .85) * (junts ? 1 : .8), motiu: `escalada de ${T} cops${fi === -2 ? ', amb la veu de la que ve al buit' : fi ? ', i un cop de buit' : ''}` };
        }

        /**
         * Engany: el redoble s'acaba on tothom espera la caiguda, i no cau. Un compàs penjat, només amb el que B canta just
         * abans de la seva gota, i ara sí. La graella no es trenca: és un compàs de més, com els que hi posen a mà. A ja no hi és: B hi va
         * sencera, greus i tot, i si allà és massa buida, després d'un redoble semblaria que algú ha abaixat el volum.
         */
        function engany(c) {
            const { S, E, viu, des, ara, fix, C, repos: { A, B }, k, junts, dosi } = c, meu = fix ?? (C.gota && C.gota.cop), T = 16, q = junts ? k : c.propi;
            if (ara || meu === null || meu === undefined || meu - 8 * q < E.i0) return null;
            const canta = Math.max(canten(E.mel, meu - 4 * q, meu), canten(E.veu, meu - 4 * q, meu)), cos = [0, 1, 2, 3].map(i => canten(E.ple, meu - (4 - i) * q, Math.max(meu - (3 - i) * q, Math.round(meu - (4 - i) * q) + 1)) / E.dalt), P = AJUST.penjat;
            if (canta < .45 || (cos[0] + cos[1] + cos[2] + cos[3]) / 4 < P.mig || Math.min(...cos) < P.cop || cos[0] < P.primer || canten(E.bombo, meu - 4 * q, meu) > .6) return null;
            const f = tallDe(S, { viu, des, abans: T, bombo: 3, roda: [T, 4] });
            if (f === null || f + 6 > S.i1 - 2) return null;
            const seu = f + 4, bombo = canten(S.bombo, f - T, f), o = escriu(), { mou, posa, fa } = o;
            if (bombo < .6) return null;
            for (const [t, temps] of [[-20, 4], [-12, 2], [-8, 1], [-6.5, .5], [-5.5, .25], [-4.5, .125]]) fa(t, 'A', 'bucle', { cop: f - T, temps });
            mou(-20, 'A', 'hp', 0, .5, 16, 'exp'); mou(-20, 'A', 'aire', 0, .85, 15.9, 's'); mou(-8, 'A', 'to', A.to, A.to + AJUST.puja[dosi], 3.98, 'lineal'); mou(-6, 'A', 'rev', 0, .8, 1.9);
            posa(-4, 'A', { vol: 0, aire: 0, rev: 0 });
            entra(o, c, meu, -5);
            posa(-5.05, 'B', { vol: 0, baix: B.baix, hp: 0, rev: 0 }); posa(-4.05, null, { corba: 0, creuat: .5 });
            posa(-4, 'B', { vol: B.vol });
            cau(o, A, B, .5);
            return { rutina: 'engany', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia: o.linia, fi: 8.25, junts, trucs: ['redoble', 'engany'], rull: [-12, -4],
                va: (C.gota ? C.gota.v : .6) * bombo * (.55 + .45 * canta) * (junts ? 1 : .85), motiu: 'sembla que cau, i B encara es fa esperar un compàs' };
        }

        /**
         * Quequeig: un crit de B a sobre del ritme d'A, sencer; un altre cop, i s'encalla; cada cop més curt i més agut, fins que
         * es queda sense aire. I cau la cançó d'on havia sortit.
         */
        function quequeig(c) {
            const { S, E, viu, des, ara, fix, C, repos: { A, B }, xoc, dosi, k } = c, meu = fix ?? (C.gota && C.gota.cop), T = 16, crit = C.crit;
            if (ara || meu === null || meu === undefined || !crit || crit.v < .5 || xoc > .5) return null;
            const seu = tallDe(S, { viu, des, abans: T, bombo: 3 });
            if (seu === null) return null;
            const bombo = canten(S.bombo, seu - T, seu), calla = canten(S.veu, seu - T, seu);
            if (bombo < .7 || calla > .4) return null;
            const o = escriu(), { mou, posa, fa } = o, veu = canten(E.veu, crit.cop, crit.cop + 2), cop = crit.cop;
            fa(-T, 'B', 'entra', { cop, junts: true, clau: true });
            posa(-T - .05, 'B', { vol: 0, baix: 0, hp: .34, pong: 1, ecoT: .75, to: B.to }); posa(-T, null, { corba: 0, creuat: .5 });
            /** El crit, o el que n'hi càpiga: `dura` cops, i amb eco si després hi ha lloc. */
            const diu = (t, dura, eco = 0) => { fa(t, 'B', 'salta', { cop }); posa(t, 'B', { vol: B.vol, eco: 0 }); if (eco) posa(t + dura * .5, 'B', { eco }); posa(t + dura, 'B', { vol: 0 }); if (eco) posa(t + dura + .05, 'B', { eco: 0 }); };
            diu(-16, 2 / k, .7); diu(-12, .5); diu(-11.5, .5); diu(-11, 2 / k, .7);
            // S'encalla: quatre negres, corxeres, semicorxeres, i cada cop més amunt
            const volta = [[-8, 1], [-4, .5], [-2, .25]];
            for (const [t, temps] of volta) fa(t, 'B', 'bucle', { cop, temps });
            posa(-8, 'B', { vol: B.vol * .95 }); mou(-6, 'B', 'to', B.to, B.to + AJUST.puja[dosi], 5.4, 'lineal'); mou(-2, 'B', 'rev', 0, .6, 1.4);
            posa(-.5, 'B', { vol: 0 });
            // A sota, A es va quedant prima i se'n va amb ell
            mou(-8, 'A', 'hp', 0, .42, 7.4, 'exp'); mou(-8, 'A', 'aire', 0, .7, 7.5, 's'); mou(-4.05, 'A', 'baix', undefined, 0, .5); posa(-.5, 'A', { vol: 0, aire: 0 });
            fa(-.1, 'B', 'bucle', { temps: 0 }); fa(0, 'B', 'salta', { cop: meu }); posa(0, 'B', { pong: 0 });
            cau(o, A, B, .5);
            return { rutina: 'quequeig', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia: o.linia, fi: 8.25, junts: true, trucs: ['quequeig'], rull: [-8, -.5],
                va: (C.gota ? C.gota.v : .6) * bombo * (.4 + .6 * Math.min(1, crit.v)) * (.7 + .3 * Math.min(1, 2 * veu)) * (1 - .7 * xoc) * (1 - calla), motiu: 'un crit de B s\'encalla a sobre del ritme d\'A, i cau' };
        }
        /**
         * Scratch: la mà rasca una paraula de B a sobre del bombo d'A. Un tema, una variació, el tema un altre cop, i les mans
         * cada cop més de pressa; al final es deixa anar el disc, la paraula sona sencera, i cau la seva cançó.
         */
        function scratch(c) {
            const { S, E, viu, des, ara, fix, C, repos: { A, B }, dosi, atzar } = c, meu = fix ?? (C.gota && C.gota.cop), crit = C.crit;
            if (ara || meu === null || meu === undefined || !crit || crit.v < .5) return null;
            const veu = canten(E.veu, crit.cop, crit.cop + 2);
            if (veu < .55) return null;                   // es rasquen paraules: una melodia rascada només és soroll
            const T = 12, seu = tallDe(S, { viu, des, abans: T, bombo: 3 });
            if (seu === null) return null;
            const bombo = canten(S.bombo, seu - T, seu), calla = canten(S.veu, seu - T, seu), mel = canten(S.mel, seu - T, seu);
            if (bombo < .8 || calla > .3) return null;
            const o = escriu(), { linia, mou, posa, fa } = o, un = xs => xs[Math.min(xs.length - 1, Math.floor(atzar() * xs.length))], tema = un(FRASES.tema), v1 = un(FRASES.varia), v2 = un(FRASES.varia.filter(x => x !== v1));
            fa(-T - 1, 'B', 'entra', { cop: crit.cop, junts: true, clau: true });
            posa(-T - 1.05, 'B', { vol: 0, baix: 0, hp: .27, mig: B.mig, alt: B.alt, to: B.to }); posa(-T - .5, null, { corba: 0, creuat: .5 });
            linia.push(...rasca([...tema, ...v1, ...tema, ...v2, ...un(FRASES.corre), ['diu', 2]], { t: -T, cop: crit.cop, vol: B.vol }));
            // La paraula sona sencera i sola, sense bombo a sota, i se'n va amb la seva cua fins a la caiguda
            posa(-T, 'B', { ecoT: .5, pong: 1 }); posa(-2.05, 'B', { hp: .2, rev: .3 }); posa(-1, 'B', { eco: .7 }); posa(-.2, 'B', { eco: 0 });
            mou(-T, 'A', 'mig', undefined, A.mig * (1 - .45 * mel), 1); mou(-6, 'A', 'hp', 0, .4, 3.9, 'exp'); posa(-6.03, 'A', { baix: 0 }); posa(-2, 'A', { vol: 0 });
            fa(0, 'B', 'salta', { cop: meu }); posa(0, 'B', { pong: 0 });
            cau(o, A, B, 0);
            return { rutina: 'scratch', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia, fi: 8.25, junts: true, trucs: ['scratch'],
                va: (C.gota ? C.gota.v : .6) * bombo * (.3 + .7 * veu) * (1 - calla) * (dosi === 2 ? 1 : .9), motiu: 'la mà rasca una paraula de B a sobre del bombo d\'A' };
        }

        /**
         * Falsa: la pujada és d'A, sencera, tal com la va escriure qui la va fer; tothom sap què ve ara. I el que cau és B. No sonen
         * mai alhora, i per això tant és si els tons no lliguen. L'últim cop pot ser un silenci sec, un crit de B o una estrebada al disc.
         */
        function falsa(c) {
            const { S, E, de, viu, des, ara, fix, C, repos: { A, B }, junts, dosi, atzar } = c, meu = fix ?? (C.gota && C.gota.cop), ts = trossos(de);
            if (ara || meu === null || meu === undefined) return null;
            const [x, z] = viu ? finestra(S, des + 18, viu) : [Math.ceil(des) + 18, S.fi], pous = forats(de);
            let bo = null;
            ts.forEach((t, i) => {
                if (!i || !t.cau || t.cop < x || t.cop > Math.min(z + 48, S.i1 - 12) || S.pos(t.cop) % 16 || ts[i - 1].llarg < 16 || hiHaPou(pous, Math.max(des, t.cop - 128), t.cop)) return;
                const s = t.cop, cos = canten(S.ple, s - 16, s) / S.dalt, canta = Math.max(canten(S.mel, s - 16, s), canten(S.veu, s - 16, s));
                if (cos < .3 || canta < .3) return;
                const v = .45 + .3 * Math.min(1, canta) + .25 * Math.min(1, cos) - .004 * Math.max(0, s - z);
                if (!bo || v > bo.v) bo = { s, v };
            });
            if (!bo) return null;
            const seu = bo.s, crit = junts && C.crit && C.crit.v > .55 && canten(S.veu, seu - 3, seu - 2) < .5 ? C.crit : null, nua = canten(S.bombo, seu - 8, seu) < .3, o = escriu(), { mou, posa, fa } = o;
            const ops = ['sec', ...(dosi ? [...(c.diferents ? [] : ['enrere']), ...(crit ? ['crit', 'crit'] : [])] : ['cru'])], quin = ops[Math.min(ops.length - 1, Math.floor(atzar() * ops.length))], fi = { sec: -1, crit: -2, enrere: 0, cru: 0 }[quin];
            mou(-16, 'A', 'aire', 0, .7, 16 + fi - .05, 's'); mou(-8, 'A', 'hp', 0, .36, 8 + fi - .1, 'exp');
            if (quin !== 'sec') mou(-6, 'A', 'rev', 0, .5, 6 + fi - .05);
            entra(o, c, meu, -4);
            posa(-4.05, 'B', { vol: 0, baix: 0, hp: 0, rev: 0 }); posa(-2.05, null, { corba: 0, creuat: .5 });
            if (fi) posa(fi, 'A', { vol: 0, aire: 0, rev: 0 });
            if (quin === 'crit') { fa(-2, 'B', 'salta', { cop: crit.cop }); posa(-2, 'B', { vol: B.vol, hp: .3 }); mou(-1, 'B', 'rev', 0, .5, .8); posa(-.12, 'B', { vol: 0 }); fa(0, 'B', 'salta', { cop: meu }); }
            if (quin === 'enrere') { fa(-1.5, 'A', 'enrere', { dura: 1.4 }); posa(-1.5, 'A', { hp: 0 }); posa(-.05, 'A', { vol: 0 }); }
            cau(o, A, B, .5);
            return { rutina: 'falsa', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia: o.linia, fi: 8.25, junts, trucs: ['falsa', ...(quin === 'cru' ? [] : [quin])], rull: nua ? [-8, fi || -.05] : null,
                va: (C.gota ? C.gota.v : .6) * bo.v * (junts ? 1 : .95), motiu: 'A puja cap a la seva caiguda, i la que cau és B' };
        }

        /**
         * Rentat: A s'allunya dins d'una sala cada cop més gran mentre el filtre se'n menja els greus, fins que només és un núvol
         * blanc. I es talla en sec, just a sobre del primer bombo de B.
         */
        function rentat(c) {
            const { S, viu, des, ara, fix, C, repos: { A, B }, junts, xoc } = c, meu = fix ?? (C.gota && C.gota.cop), T = 16;
            if (ara || meu === null || meu === undefined) return null;
            const seu = tallDe(S, { viu, des, abans: T, bombo: 3 });
            if (seu === null) return null;
            const bombo = canten(S.bombo, seu - T, seu), canta = Math.max(canten(S.mel, seu - T, seu), canten(S.veu, seu - T, seu)), o = escriu(), { mou, posa } = o;
            if (bombo < .6) return null;
            mou(-T, 'A', 'hp', 0, .62, T - .6, 'exp'); mou(-12, 'A', 'rev', 0, 1, 11, 's'); mou(-T, 'A', 'aire', 0, .85, T - .55, 's'); mou(-4, 'A', 'mig', undefined, A.mig * .7, 3.4);
            posa(-.5, 'A', { vol: 0, aire: 0, rev: 0 });
            entra(o, c, meu, -4);
            posa(-4.05, 'B', { vol: 0, baix: 0 }); posa(-1, null, { corba: 0, creuat: .5 });
            cau(o, A, B, .6); posa(0, 'A', { mig: A.mig });
            return { rutina: 'rentat', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia: o.linia, fi: 8.25, junts, trucs: ['rentat'], rull: [-8, -.5],
                va: (C.gota ? C.gota.v : .6) * bombo * (.6 + .4 * Math.min(1, canta)) * (.85 + .15 * Math.min(1, 2 * xoc)), motiu: 'A es dissol en una sala que creix, i es talla en sec' };
        }

        /**
         * Tons: una sola nota de la melodia de B, tocada com si els pads fossin un teclat, a sobre del ritme d'A. Una frase, la mateixa
         * que contesta més amunt, i corxeres que s'enfilen; i quan cau, la melodia sencera d'on havia sortit la nota.
         */
        function tons(c) {
            const { S, E, viu, des, ara, fix, C, repos: { A, B }, junts, xoc, atzar } = c, meu = fix ?? (C.gota && C.gota.cop), T = 16;
            if (ara || !junts || xoc > .4 || meu === null || meu === undefined || !C.ganxo) return null;
            let nota = null, bo = .45;
            for (let q = C.ganxo.cop; q < C.ganxo.cop + 8; q++) { const v = E.mel(q) - .6 * E.veu(q) + (E.pos(q) % 4 ? 0 : .05); if (v > bo) { bo = v; nota = q; } }
            const seu = nota === null ? null : tallDe(S, { viu, des, abans: T, bombo: 3 });
            if (seu === null) return null;
            const bombo = canten(S.bombo, seu - T, seu), canta = Math.max(canten(S.mel, seu - T, seu), canten(S.veu, seu - T, seu));
            if (bombo < .8 || canta > .6) return null;
            const o = escriu(), { mou, posa, fa } = o, un = xs => xs[Math.min(xs.length - 1, Math.floor(atzar() * xs.length))];
            // Quintes, quartes i octaves: el que hi va tant si la cançó és alegre com si és trista
            const ritme = un([[0, .75, 1.5, 2.5, 3], [0, .5, 1.5, 2, 3], [0, .75, 1.5, 2.25, 3]]), [diu, contesta] = un([[[0, 0, 7, 0, 5], [0, 0, 7, 12, 7]], [[0, 7, 5, 7, 0], [0, 7, 12, 7, 5]], [[0, 0, 0, 5, 7], [0, 0, 7, 5, 12]]]);
            const tocs = [];
            [diu, contesta, diu].forEach((s, i) => s.forEach((n, j) => tocs.push([-T + 4 * i + ritme[j], n])));
            [0, 0, 5, 5, 7, 7].forEach((n, i) => tocs.push([-4 + i / 2, n]));
            fa(-T - .5, 'B', 'entra', { cop: nota, junts: true, clau: true }); posa(-T - .5, 'B', { vol: 0, baix: 0, hp: .36, mig: B.mig, alt: B.alt, pong: 1, ecoT: .75, rev: .15, to: B.to }); posa(-T - .3, null, { corba: 0, creuat: .5 });
            fa(-T, 'B', 'bucle', { cop: nota, temps: 1 });
            tocs.forEach(([t, n], i) => { const z = i + 1 < tocs.length ? tocs[i + 1][0] : -1; fa(t, 'B', 'salta', { cop: nota }); posa(t, 'B', { to: B.to + n, vol: B.vol }); posa(Math.min(t + .62, z - .06), 'B', { vol: 0 }); });
            posa(-1.45, 'B', { eco: .6 }); posa(-1, 'B', { eco: 0 });
            mou(-T, 'A', 'mig', undefined, A.mig * (1 - .5 * canta), 2); posa(-4.03, 'A', { baix: 0 }); mou(-8, 'A', 'hp', 0, .4, 6.9, 'exp'); posa(-1, 'A', { vol: 0 });
            fa(-.1, 'B', 'bucle', { temps: 0 }); fa(0, 'B', 'salta', { cop: meu }); posa(0, 'B', { pong: 0, ecoT: 0 }); posa(0, 'A', { mig: A.mig });
            cau(o, A, B, 0);
            return { rutina: 'tons', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia: o.linia, fi: 8.25, junts: true, trucs: ['tons'], rull: [-4, -1],
                va: (C.gota ? C.gota.v : .6) * bombo * (.35 + .65 * Math.min(1, bo)) * (1 - xoc) * (1 - .5 * canta), motiu: 'una nota de B, tocada com un teclat a sobre del ritme d\'A' };
        }
        /**
         * Quants cops dura el buit que qui va fer la cançó hi va deixar just abans de caure al cop `c`: un o dos, o 0 si no n'hi ha.
         * Sense bombo i fluix, però no mut, i que s'hi noti la baixada; i que no hi agonitzi una frase que ja venia cantada d'abans.
         */
        function buitDe(m, fs, c) {
            const cau = canten(m.ple, c, c + 4);
            if (canten(m.bombo, c, c + 16) < .9) return 0;
            for (const n of [2, 1]) {
                const g = c - n, fluix = q => !m.bombo(q) && m.ple(q) > .12 * cau && m.ple(q) < .62 * cau;
                if (g - 1 >= m.i0 && fluix(g) && fluix(c - 1) && !fs.some(f => f.cop < g - .25 && f.fi > g + .25) && (m.bombo(g - 1) || m.ple(g - 1) > 1.35 * m.ple(g))) return n;
            }
            return 0;
        }
        /**
         * Suspens: A va plena, sense que se li toqui res, fins al buit que B ja porta abans de caure. Allà es talla en sec, se sent aquell
         * buit tot sol, amb el que hi va deixar qui la va fer, i cau. No sonen mai alhora: tant és si els tons no lliguen.
         */
        function suspens(c) {
            const { S, E, a, viu, des, ara, fix, C, repos: { A, B }, junts } = c, T = 16;
            if (ara) return null;
            const fb = frases(a), on = fix !== null && fix !== undefined ? [{ cop: fix, v: C.gota ? C.gota.v : .6 }] : [C.gota, ...(C.gota && C.altres || [])].filter(Boolean);
            let gota = null, n = 0;
            for (const g of on) if ((n = buitDe(E, fb, g.cop))) { gota = g; break; }
            if (!gota) return null;
            const seu = tallDe(S, { viu, des, ara, abans: T, bombo: 3 }), meu = gota.cop;
            if (seu === null || canten(S.bombo, seu - T, seu - n) < .85) return null;
            const o = escriu(), { posa } = o;
            posa(-T, 'B', { vol: 0 });
            entra(o, c, meu, junts ? -8 : -n);
            // Una mica abans del cop: que el bombo d'A d'allà ja no s'hi arribi a sentir
            posa(-n - .03, 'A', { vol: 0 }); posa(-n - .03, null, { corba: 0, creuat: .5 }); posa(-n - (junts ? .02 : 0), 'B', { vol: B.vol });
            cau(o, A, B, 0);
            return { rutina: 'suspens', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia: o.linia, fi: 8.25, junts, trucs: ['suspens'],
                va: gota.v * canten(S.bombo, seu - T, seu - n) * (.6 + .4 * Math.min(1, canten(S.ple, seu - 8, seu - n) / (S.dalt || 1))), motiu: `silenci de ${n === 1 ? 'un cop' : 'dos cops'}, el que B ja porta abans de caure` };
        }
        /**
         * Clava: el tall més net que hi ha. A va a tope fins a l'últim cop, sense que se li toqui res, i a l'1 hi ha la nova, sencera.
         * No sonen mai alhora, i per això és on més val quan no hi ha manera de quadrar-les. Si B ja porta el seu buit, aquell fa més.
         */
        function clava(c) {
            const { S, E, a, viu, des, ara, fix, C, repos: { A, B }, junts, xoc } = c, T = 16, meu = fix ?? (C.gota && C.gota.cop);
            if (ara || meu === null || meu === undefined || buitDe(E, frases(a), meu)) return null;
            const seu = tallDe(S, { viu, des, ara, abans: T, bombo: 3 });
            // Tot ho fa el contrast: A hi ha d'arribar plena, i B hi ha de caure amb bombo des del primer cop
            if (seu === null || canten(S.bombo, seu - T, seu) < .85 || canten(E.bombo, meu, meu + 4) < .9) return null;
            const o = escriu(), { posa } = o;
            posa(-T, 'B', { vol: 0 });
            entra(o, c, meu, junts ? -8 : -1);
            posa(-.03, 'A', { vol: 0 });
            cau(o, A, B, 0);
            return { rutina: 'clava', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia: o.linia, fi: 8.25, junts, trucs: ['clava'],
                va: (C.gota ? C.gota.v : .6) * canten(S.bombo, seu - T, seu) * (junts ? .55 + .2 * xoc : 1), motiu: junts ? 'un tall en sec, de l\'una a l\'altra' : 'tempos massa lluny: un tall en sec' };
        }
        /**
         * El que val la pena picar entre els cops `a` i `z`: dos bombos, els més foscos, i dos espetecs, caixa, picada de mans o xarles, que
         * poden ser a contratemps; i on ningú no canti. Sense ones no se sap què espetega: els bombos als cops parells i la resta als senars.
         */
        function picades(x, m, a, z) {
            const w = x.ondes && x.mapa ? x.ondes : null, so = (c, b) => {
                const p = Math.max(0, Math.round(segonsDe(x.mapa, c) * 100)); let t = 0;
                for (let i = p; i < p + 8; i++) t += w[i * 3 + b] || 0;
                return t / 2040;
            };
            const tots = [[], []];
            for (let c = Math.max(m.i0, a); c < Math.min(m.i1 - 1, z); c++) if (m.bombo(c)) {
                const net = -2 * m.veu(c) - .4 * m.mel(c), parell = m.pos(c) % 2 === 0;
                tots[0].push({ c, v: net + (w ? so(c, 0) - so(c, 2) : parell ? 1 : 0) });
                for (const q of w ? [c, c + .5] : [c]) tots[1].push({ c: q, v: net + (w ? 1.5 * so(q, 2) - .5 * so(q, 0) : parell ? 0 : 1) });
            }
            return tots.map(l => l.sort((p, q) => q.v - p.v || p.c - q.c).slice(0, 2).map(q => q.c));
        }
        /** Dos compassos: [cop, plat, 0 bombo o 1 caixa, quina de les dues]. Un compàs que pregunta, un que s'accelera, i el redoble de mans. */
        const MALABARS = [[-8, 'A', 0, 0], [-7.5, 'A', 0, 0], [-7, 'B', 1, 0], [-6, 'A', 0, 1], [-5.5, 'B', 0, 0], [-5, 'B', 1, 1], [-4.5, 'A', 0, 0],
            [-4, 'B', 0, 1], [-3.5, 'A', 0, 0], [-3, 'B', 1, 0], [-2.5, 'A', 0, 1], [-2, 'B', 0, 0], [-1.5, 'A', 1, 0], [-1, 'B', 1, 0], [-.75, 'A', 1, 1], [-.5, 'B', 1, 0], [-.25, 'A', 1, 1]];
        /**
         * Malabars: un ritme nou, fet amb els bombos i les caixes de totes dues, ara una mà i ara l'altra, i mai alhora.
         * Dos compassos de bateria sola, i B cau. Els greus de cada bombo hi són: si els tons no lliguen, val menys.
         */
        function malabars(c) {
            const { S, E, de, a, viu, des, ara, fix, C, repos: { A, B }, junts, xoc } = c, T = 8, meu = fix ?? (C.gota && C.gota.cop);
            if (ara || !junts || meu === null || meu === undefined) return null;
            const seu = tallDe(S, { viu, des, ara, abans: 16, bombo: 3, roda: [T, 4] });
            if (seu === null) return null;
            const base = Math.min(canten(S.bombo, seu - 16, seu), canten(E.bombo, meu, meu + 32)), P = { A: picades(de, S, seu - 32, seu), B: picades(a, E, meu, meu + 32) };
            if (base < .85 || [...P.A, ...P.B].some(l => l.length < 2)) return null;
            const o = escriu(), { posa, fa } = o, canta = canten(S.veu, seu - T, seu);
            fa(-T - .5, 'B', 'entra', { cop: P.B[0][0], junts: true, clau: true }); posa(-T - .6, 'B', { vol: 0 }); posa(-T - .5, null, { corba: 0, creuat: .5 });
            // Només bateria: sense els mitjos en queden el bombo i l'espetec, i les melodies de l'una i l'altra no es trepitgen
            posa(-T - .03, 'A', { mig: AJUST.pell }); posa(-T - .5, 'B', { mig: AJUST.pell });
            MALABARS.forEach(([t, qui, caixa, n]) => {
                const altre = qui === 'A' ? 'B' : 'A';
                const m = qui === 'A' ? A : B;
                fa(t, qui, 'salta', { cop: P[qui][caixa][n] }); posa(t, altre, { vol: 0 });
                posa(t, qui, { vol: m.vol, baix: caixa ? 0 : m.baix, alt: m.alt * (caixa ? 1.3 : .7) });
            });
            fa(0, 'B', 'salta', { cop: meu });
            cau(o, A, B, 0); posa(8, 'A', { baix: A.baix, mig: A.mig, alt: A.alt });
            return { rutina: 'malabars', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia: o.linia, fi: 8.25, junts: true, trucs: ['malabars'], rull: [-T, -.05],
                va: (C.gota ? C.gota.v : .6) * base * (1 - .4 * xoc) * (1 - .6 * canta), motiu: 'un ritme nou, fet amb els bombos i les caixes de totes dues' };
        }
        /**
         * Traspàs: la frase que tothom canta d'A, dues vegades sencera i tres la meitat, cada cop més ansiosa; i quan tocaria acabar-la,
         * l'acaba la nova. Els dos últims cops són el que B diu just abans de caure, sense bombo, i a l'1 hi pica tot. No sonen mai alhora.
         */
        function traspas(c) {
            const { S, E, viu, des, ara, fix, C, repos: { A, B }, k, junts, xoc } = c, T = 16, meu = fix ?? (C.gota && C.gota.cop), diu = (m, a, z) => Math.max(canten(m.veu, a, z), .8 * canten(m.mel, a, z));
            if (ara || !junts || meu === null || meu === undefined || meu - 4 * k < E.i0) return null;
            const crida = diu(E, meu - 2, meu);
            if (canten(E.bombo, meu - 2, meu) > .5 || crida < .5) return null;
            const seu = tallDe(S, { viu, des, ara, abans: T, bombo: 3 });
            if (seu === null) return null;
            const frase = diu(S, seu - T, seu - T + 4);
            if (frase < .5 || canten(S.bombo, seu - T, seu - T + 4) < .75) return null;
            const o = escriu(), { posa, fa } = o;
            fa(-T, 'A', 'bucle', { cop: seu - T, temps: 4 }); fa(-T / 2, 'A', 'bucle', { cop: seu - T, temps: 2 });
            posa(-4.1, 'B', { vol: 0 }); entra(o, c, meu, -4); posa(-4, null, { corba: 0, creuat: .5 });
            posa(-2, 'A', { vol: 0 }); posa(-2, 'B', { vol: B.vol });
            cau(o, A, B, 0); fa(8, 'A', 'bucle', { temps: 0 });
            return { rutina: 'traspas', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia: o.linia, fi: 8.25, junts: true, trucs: ['traspas'],
                va: (C.gota ? C.gota.v : .6) * frase * crida * (1 - .5 * xoc), motiu: 'la frase d\'A l\'acaba la nova' };
        }
        /**
         * Paraula: la mateixa, dita per dues cançons. A es queda enganxada a la frase just abans de dir-la, dues vegades sencera i dues més només
         * el final, cada cop més prima; i quan tothom la té a la punta de la llengua, la diu B, sola, i a l'1 següent hi cau tot. La tallada és
         * on comença la paraula, no on cau la graella. No canten mai alhora.
         */
        function paraula(c) {
            const { S, E, de, a, viu, des, ara, fix, repos: { A, B }, k, junts, xoc, nomes } = c, DIU = .14, LLARG = 4;
            if (ara || !junts || !de.paraules || !a.paraules) return null;
            const T = 3 * LLARG, tria = bessones(de, a, { xoc, segures: !nomes }).map(x => ({ ...x, seu: Math.round(x.a + (x.cau - x.b) / k) })).find(x => (fix === null || fix === undefined || Math.abs(fix - x.cau) < .5)
                && x.seu - T - 8 > des && x.seu < S.i1 - 2 && (nomes || !viu || (x.seu >= viu.des && x.seu <= viu.fins)) && canten(E.bombo, x.cau, x.cau + 16) >= .85);
            if (!tria) return null;
            const seu = tria.seu, diuA = tria.a - seu, diuB = (tria.b - tria.cau) / k, tall = Math.min(diuA, diuB) - .06, obre = diuB - Math.min(DIU, Math.max(.04, tria.buitB / 2)), o = escriu(), { mou, posa, fa } = o, volta = seu + tall - LLARG;
            fa(tall - T, 'A', 'bucle', { cop: volta, temps: LLARG }); fa(tall - LLARG, 'A', 'bucle', { cop: volta + LLARG / 2, temps: LLARG / 2 });
            // La pregunta s'aprima, però s'ha de sentir fins al final: els greus baixen sense marxar del tot, i la veu puja una mica
            mou(tall - LLARG, 'A', 'baix', A.baix, A.baix * AJUST.fonda, 2); mou(tall - LLARG, 'A', 'hp', 0, AJUST.pregunta, LLARG - .1); mou(tall - LLARG, 'A', 'mig', A.mig, Math.min(.72, A.mig * 1.3), LLARG / 2);
            entra(o, c, tria.cau, Math.floor(diuB) - 2); posa(Math.floor(diuB) - 2.1, 'B', { vol: 0 });
            posa(tall - .5, null, { corba: 0, creuat: .5 });
            // Entre la darrera paraula d'A i la de B no hi pot haver música sola: si no es toquen, l'eco de la pregunta hi fa de pont
            if (obre - tall > .2) { posa(tall - .6, 'A', { pong: 1, ecoT: .5 }); posa(tall - .4, 'A', { eco: .65 }); }
            // La paraula, despullada però ben gran: sense greus, i amb la veu, que és als mitjos, amunt
            posa(tall, 'A', { vol: 0 }); posa(obre, 'B', diuB > -.45 ? { vol: B.vol } : { vol: B.vol, baix: 0, hp: .18, mig: Math.min(.8, B.mig * AJUST.crida), alt: Math.min(.7, B.alt * 1.2) });
            cau(o, A, B, 0); fa(8, 'A', 'bucle', { temps: 0 });
            return { rutina: 'paraula', p: { seu, meu: tria.cau, llarg: 0, baix: 0, bucle: 0 }, linia: o.linia, fi: 8.25, junts: true, trucs: ['paraula'],
                va: lim(tria.val / 3, 0, 1.3), motiu: `«… ${tria.abans.slice(-4).join(' ')}» i «${tria.t}» la diu la nova` };
        }
        return { escalada, engany, quequeig, scratch, falsa, rentat, tons, suspens, clava, malabars, traspas, paraula };
    }

    /** Les que s'han de sentir venir de lluny. */
    const GRANS = new Set(['redoble', 'escalada', 'engany', 'quequeig', 'falsa', 'rentat', 'tons', 'talls', 'anada', 'resposta', 'scratch']);
    /**
     * L'embolcall d'una mescla ja escrita. A festival, la caixa que redobla cap a la caiguda i l'esclat de plats just a l'1; més fluix,
     * a les netes. I l'epíleg: quan la nova ja va sola, se'n va el seu baix l'últim compàs de la frase, i torna a caure.
     * `x`: el que torna una rutina, amb `rull` [de, fins] si s'hi pot redoblar. Torna { linia, fi, trucs }.
     */
    function vesteix(x, { E, k, junts, dosi, atzar, baix = .5, fix = null }) {
        const linia = [...x.linia], trucs = [...(x.trucs || [])], q = junts && x.junts ? k : null, gran = GRANS.has(x.rutina), posa = (t, vs) => { for (const f in vs) linia.push({ t, plat: null, fes: f, val: vs[f] }); };
        if (!dosi || x.p.meu === null) return { linia, fi: x.fi, trucs };
        // A quin cop de la línia cau B sencera, i quin cop seu és
        const cau = x.p.cau ?? x.p.meu, t0 = x.p.cau !== undefined ? (x.p.cau - x.p.meu) / (q || x.propi || 1) : x.rutina === 'flota' ? x.p.llarg : 0, cop = x.rutina === 'flota' ? x.p.meu + x.p.llarg * (q || 1) : cau;
        if (mitjana(E.bombo, Math.round(cop), Math.round(cop) + 16) < .85) return { linia, fi: x.fi, trucs };
        if (dosi === 2 && x.rull) {
            const [a, z] = x.rull, llarg = z - a, passos = [[a, llarg > 9 ? 1 : 2], [z - 6, 2], [z - 3, 4], [z - 1, 8]].filter(([t]) => t >= a - 1e-9).map(([t, n]) => [Math.ceil(t * 2) / 2, n]);
            linia.push({ t: a, plat: null, fes: 'caixa', de: .3, fins: AJUST.caixa, dura: llarg - .05, corba: 's' }, { t: Math.max(a, z - 4), plat: null, fes: 'caixaTo', de: 0, fins: 5, dura: Math.min(4, llarg) - .05, corba: 'lineal' });
            for (const [t, n] of passos) posa(t, { caixaN: n });
            posa(z, { caixa: 0, caixaTo: 0 });
        }
        // Una pujada omple més que un tema: si no s'aguanta per sota, la caiguda queda petita
        // Després, per sobre: a l'1 empeny una mica, i en dos compassos torna a lloc sense que ningú se n'adoni
        const ma = (t, de, fins, dura, corba = 'lineal') => linia.push({ t, plat: null, fes: 'mestre', de, fins, dura, corba }), P = AJUST.empenta;
        if (x.rull) {
            const [a, z] = x.rull, propi = z <= -.5, forat = !propi && AJUST.forat[dosi], baixa = AJUST.aguanta[dosi];
            ma(a, 1, baixa, (forat ? -.55 : z) - a);
            if (forat) ma(-.55, baixa, forat, .06);          // mig cop de no res, si la rutina no en porta ja un de seu
            if (propi) posa(z, { mestre: 1 });
        }
        const empeny = x.rull || x.rutina === 'respir';
        if (empeny) { posa(t0, { mestre: P }); ma(t0 + 2, P, 1, 6, 's'); }
        const esclat = AJUST.esclat[dosi][gran ? 1 : 0];
        // Al blend B entra sense greus. L'accent va al relleu, no a l'entrada inaudible.
        const accent = x.rutina === 'blend' ? x.p.baix : t0;
        if (esclat && (x.rutina !== 'blend' || E.bombo(Math.round(cop + accent * (q || 1))))) linia.push({ t: accent, plat: null, fes: 'esclat', val: esclat });
        let fi = empeny ? Math.max(x.fi, t0 + 8.25) : x.fi;
        if (gran && fi < 27 && fix === null && !trucs.includes('tall') && atzar() < AJUST.epileg[dosi] && q && mitjana(E.bombo, Math.round(cop + 16 * q), Math.round(cop + 40 * q)) >= .9 && aguanta(E, cop + 28 * q, cop + 32 * q)) {
            linia.push({ t: 28, plat: 'B', fes: 'baix', val: 0 }, { t: 31.98, plat: 'B', fes: 'baix', val: baix });
            if (dosi === 2) linia.push({ t: 32, plat: null, fes: 'esclat', val: AJUST.esclat[2][0] });
            fi = 32.25; trucs.push('tall');
        }
        return { linia, fi, trucs };
    }

    /** El que la mà fa a mitja cançó, amb els mandos d'ella sola. Cadascun torna { linia, inici, fi }, amb el cop 0 on cau. `m`: { posa, mou, fa }. */
    const TOCS = {
        // Talls de fader sobre els contratemps. El primer atac de cada bombo queda intacte.
        tisora: { abans: 4, fes({ mou }, A) {
            for (const [t, ample] of [[-3.5, .24], [-2.5, .35], [-1.75, .16], [-1.5, .16], [-.75, .17], [-.5, .16], [-.25, .16]]) {
                mou(t, 'A', 'vol', A.vol, .34 * A.vol, .035, 's');
                mou(t + ample - .04, 'A', 'vol', .34 * A.vol, A.vol, .04, 's');
            }
        }, fi: .25 },
        // La caixa passa de corxeres a tresets i semicorxeres abans de la caiguda.
        carrega: { abans: 8, fes({ mou, posa }, A) {
            posa(-8, null, { caixaN: 2, caixaTo: 0 });
            mou(-8, null, 'caixa', .18, .64, 7.6, 's');
            posa(-4, null, { caixaN: 3 }); posa(-2, null, { caixaN: 4 });
            mou(-4, null, 'caixaTo', 0, 4, 3.6);
            mou(-4, 'A', 'hp', A.hp, .24, 3.5, 's');
            posa(-.4, null, { caixa: 0, caixaN: 4, caixaTo: 0 });
            mou(-.4, 'A', 'hp', .24, A.hp, .37, 's');
        }, fi: .25 },
        // Pregunta i resposta entre xarles i melodia, cada cop més curtes.
        dialeg: { abans: 8, fes({ mou }, A) {
            for (const [t, dur] of [[-8, 2], [-4, 1], [-2, .5], [-1, .5]]) {
                for (const [q, inici] of [['alt', t], ['mig', t + dur]]) {
                    mou(inici, 'A', q, A[q], .58 * A[q], dur * .28, 's');
                    mou(inici + dur * .6, 'A', q, .58 * A[q], A[q], dur * .38, 's');
                }
            }
        }, fi: .25 },
        // Dues pinzellades d'eco estèreo, sense aturar el plat.
        dub: { abans: 4, fes({ posa, mou }, A) {
            posa(-4, 'A', { pong: 1, ecoT: .75 });
            for (const t of [-3.5, -1.5]) {
                mou(t, 'A', 'eco', A.eco, .46, .06);
                mou(t + .23, 'A', 'eco', .46, A.eco, .16);
            }
            posa(4, 'A', { pong: A.pong, ecoT: A.ecoT });
        }, fi: 4.25 },
        /** Abans que la cançó caigui sola: s'allunya dins d'una sala, un cop de buit, i cau el doble de fort. */
        buit: { abans: 16, fes({ posa, mou }, A) {
            mou(-16, 'A', 'rev', 0, .45, 14.5, 's'); mou(-8, 'A', 'hp', 0, .42, 6.9, 'exp'); mou(-16, 'A', 'aire', 0, .7, 15, 's');
            posa(-1, 'A', { vol: 0, aire: 0 });
            posa(0, 'A', { vol: A.vol, hp: 0, rev: 0 }); mou(0, 'A', 'aire', .55, 0, 5);
        }, fi: 5.25 },
        /** Els greus se'n van un compàs, i tornen a l'1. */
        tall: { abans: 4, fes({ posa }, A) { posa(-4.03, 'A', { baix: 0 }); posa(-.02, 'A', { baix: A.baix }); }, fi: .25 },
        /** Els plats es van tancant dos compassos, sense que es noti; i a l'1, s'obre la finestra. */
        xarles: { abans: 8, fes({ posa, mou }, A) { mou(-8, 'A', 'alt', A.alt, A.alt * .3, 5, 's'); posa(-.02, 'A', { alt: A.alt }); }, fi: .25 },
        /** La melodia s'amaga darrere del bombo, i torna sencera amb la frase. */
        mitjos: { abans: 8, fes({ posa, mou }, A) { mou(-8, 'A', 'mig', A.mig, A.mig * .4, 6, 's'); posa(-.02, 'A', { mig: A.mig }); }, fi: .25 },
        /** Qui canta es queda sol per acabar la frase: fora greus i plats, i tornen tots quan calla. */
        sola: { abans: 4, fes({ posa, mou }, A) { posa(-4.03, 'A', { baix: 0 }); mou(-4, 'A', 'alt', A.alt, A.alt * .8, 1); posa(-.02, 'A', { baix: A.baix, alt: A.alt }); }, fi: .25 },
        /** El baix, a cops: només hi és quan pica el bombo, i a l'1 torna rodó. */
        batega: { abans: 4, fes({ posa }, A) { for (let t = -4; t < 0; t++) { posa(t + .42, 'A', { baix: A.baix * .1 }); posa(t + .96, 'A', { baix: A.baix }); } }, fi: .25 },
        /** Un tros que no fa més que voltar: el filtre se l'enduu lluny i el torna a portar. */
        onada: { abans: 16, fes({ posa, mou }) { mou(-16, 'A', 'lp', 0, .34, 11, 's'); mou(-4, 'A', 'lp', .34, 0, 3.9, 's'); posa(0, 'A', { lp: 0 }); }, fi: .25 },
        /** Els dos últims cops de la frase s'enganxen i s'enfilen, i la cançó segueix com si res. */
        repica: { abans: 2, fes({ posa, mou, fa }, A, c) {
            fa(-2, 'A', 'bucle', { cop: c - 2, temps: .5 }); fa(-1, 'A', 'bucle', { cop: c - 2, temps: .25 });
            mou(-2, 'A', 'to', A.to, A.to + 5, 1.98); mou(-2, 'A', 'hp', 0, .36, 1.9, 'exp');
            posa(0, 'A', { hp: 0, to: A.to }); fa(0, 'A', 'bucle', { temps: 0 }); fa(0, 'A', 'salta', { cop: c });
        }, fi: .25 },
        /** Qui canta es passeja d'un costat a l'altre mentre dura la frase, passant pel mig, i s'hi torna a quedar. */
        costats: { abans: 14, fes({ mou, posa }, A, c, { de, a }) {
            const vuite = (a - de) / 8, mig = A.costat || 0;
            mou(de, 'A', 'costat', mig, 1, vuite, 'potencia');
            for (const [k, on] of [[1, 1], [3, -1], [5, 1]]) mou(de + k * vuite, 'A', 'costat', on, -on, vuite * 2, 's');
            mou(a - vuite, 'A', 'costat', -1, mig, vuite, 's'); posa(a + .02, 'A', { costat: mig });
        }, fi: .25 },
        /** L'última paraula es queda voltant a sobre de la frase que ve. */
        llanca: { abans: 2, fes({ posa }) { posa(-1.5, 'A', { pong: 1, ecoT: .75 }); posa(-1, 'A', { eco: .6 }); posa(-.02, 'A', { eco: 0 }); posa(8, 'A', { pong: 0, ecoT: 0 }); }, fi: 8.25 },
    };

    /**
     * Una cita: un tros d'una altra cançó a sobre d'aquesta. `q`: la mostra; `t`: on comença, contra el cop 0, que és on canvia la frase.
     * La que sona s'hi aparta: baixa els mitjos i, si la frase s'acaba just a l'1, també els greus, que tornen a caure amb ell.
     */
    function cita({ mou, posa, fa }, q, { t, A, dosi, atzar, sobre, cau, forca = 1 }) {
        const L = q.llarg, veu = q.mena === 'veu', obre = t + q.obre - 1, tanca = t + q.tanca - 1, C = 'C', fets = [];
        // Un cop de més per davant: la primera síl·laba, encallada dues vegades, i llavors la frase sencera
        const encalla = veu && dosi > 0 && !cau && q.obre > .6 && atzar() < [0, .2, .4][dosi];
        fa(t - 1, C, 'entra', { cop: 0, junts: true, clau: true });
        posa(t - 1, C, { vol: 0, baix: .5, mig: .5, alt: .5, hp: veu ? .42 : .38, bomba: sobre ? .35 : 0, to: q.to || 0, rev: q.mena === 'sirena' ? .3 : .12, pong: 1, ecoT: .75, eco: 0 });
        if (encalla) {
            for (const z of [t - 1, t - .5]) { fa(z, C, 'salta', { cop: 1 }); posa(z, C, { vol: .92 * forca }); posa(z + .38, C, { vol: 0 }); }
            fa(t, C, 'salta', { cop: 1 }); fets.push('encalla');
        }
        if (q.mena === 'sirena') { mou(obre, C, 'vol', 0, 1, Math.min(2, L / 4), 's'); mou(tanca - 1.5, C, 'vol', 1, 0, 1.5, 's'); }
        else { if (veu) posa(encalla ? t : obre, C, { vol: forca }); else mou(obre, C, 'vol', 0, forca, 1, 's'); posa(Math.max(obre + .5, tanca - 1), C, { eco: .7 }); posa(tanca, C, { vol: 0 }); }
        posa(tanca + .05, C, { eco: 0, rev: 0 });
        fa(tanca + 1, C, 'para');
        // I la de sota li fa lloc
        const cede = veu ? .66 : q.mena === 'melodia' ? .5 : .85;
        mou(obre - .3, 'A', 'mig', A.mig, A.mig * cede, .3); mou(Math.max(tanca, obre + .5), 'A', 'mig', A.mig * cede, A.mig, .5);
        if (!sobre && !cau && veu && L <= 4) { posa(-Math.min(4, L) - .03, 'A', { baix: 0 }); posa(-.02, 'A', { baix: A.baix }); fets.push('sola'); }
        return { fi: Math.max(.25, tanca + 1.25), fets };
    }

    /**
     * On hi va cada mostra: [{ c, q, t, sobre, cau, v }]. Abans d'una frase nova, o a sobre d'un tros que només és ritme;
     * mai a sobre d'algú que canta, ni una melodia a sobre d'una altra, ni amb un to que hi grinyoli.
     */
    function llocs(x, m, { des, fins, dosi, dau, mostres, cauen, vist }) {
        const pot = [], mit = (f, a, b) => mitjana(f, a, b);
        for (let c = Math.ceil(des); c <= fins; c++) {
            const p = m.pos(c);
            if (p % 16) continue;
            const cau = cauen.has(c);
            for (const q of mostres) {
                const L = q.llarg, veu = q.mena === 'veu', grinyola = q.mena === 'sirena' ? 0 : q.xoc || 0, prova = (t0, base, sobre) => {
                    // El primer temps de la mostra, a sobre d'un primer temps d'aquí
                    const t = t0 - ((((t0 + p - (q.fase || 0)) % 4) + 4) % 4), a = c + t, z = a + L;
                    if (a - 2 < des || z + 2 > fins || mit(m.veu, a - 1, z + 1) > .22) return;
                    const mel = mit(m.mel, a, z), bombo = mit(m.bombo, a, z);
                    if (q.mena === 'melodia' && (mel > .4 || grinyola > .3 || bombo < .9)) return;
                    if (sobre && bombo < .9) return;
                    const v = base * (.4 + .6 * q.v) * (1 - (veu ? .6 : 1) * grinyola) * (1 - .35 * mel * (veu ? 1 : .5)) * (q.ve ? 1 + .35 * (c - des) / Math.max(1, fins - des) : 1) * (q.propia ? .55 : 1) - .6 * (q.usos || 0) - .4 * vist(q.mena) + .5 * dau(c + q.mena);
                    // En un respir la que sona va més fluixa: la cita, també, que si no crida
                    if (v > .45) pot.push({ c, q, t, sobre, cau, v, forca: Math.sqrt(lim(mit(m.ple, a, z) / m.dalt, .5, 1)) });
                };
                if (q.mena === 'melodia') { if (p === 0) prova(0, .95, true); continue; }
                if (cau) prova(-L, q.mena === 'sirena' ? 1.4 : 1.15, false);
                else if (q.mena === 'veu') { prova(-L, p ? .8 : 1.05, false); if (dosi) prova(0, .8, true); }
                else if (p === 0 && mit(m.bombo, c, c + 16) > .9) prova(-L, .7, false);
            }
        }
        return pot;
    }

    /**
     * El que la mà fa a una cançó mentre sona sola, entre els cops `des` i `fins`, en ordre: [{ nom, seu, linia, inici, fi, mostra }].
     * On cau ella sola després d'un respir, i a final de frase; mai dos de seguits d'iguals. `A`: on són els seus mandos. `mostres`: trossos
     * d'altres cançons que hi poden sonar, amb `xoc` (com grinyolen aquí) i `to` (quants semitons s'han de moure). La regla: que en quedi molta estona
     * de cançó neta entre l'una i l'altra, que si no, no sorprèn res.
     */
    /**
     * N'hi ha que porten el silenci gravat: s'apaguen del tot i tornen a començar. A casa fa gràcia; a la pista, sembla que s'hagi
     * espatllat. A l'últim compàs amb música se salta al primer on torna a viure, al mateix lloc de la frase i sense tallar ningú.
     */
    function pous(m, fs, des, fins) {
        const surt = [], mit = (f, a, b) => mitjana(f, a, b), P = AJUST.pou;
        const morta = c => m.ple(c) < P.mut * m.dalt && !(m.ple(c) > P.fil * m.dalt && m.mel(c) > .5);
        for (let c = Math.ceil(des); c < fins; c++) {
            if (!morta(c)) continue;
            // Quatre compassos vius enmig del no res encara són el no res: dos salts seguits serien un ensopec
            let z = c, viu = 0;
            for (let q = c; q < Math.min(m.fi, c + P.max) && viu < 16; q++) if (morta(q)) { z = q + 1; viu = 0; } else viu++;
            if (z - c >= P.min && z < fins) {
                let bo = null;
                const abans = surt.length ? surt[surt.length - 1].salta + 16 : 0;
                for (let p = c; p >= Math.max(des, abans, c - 24); p--) {
                    if (m.pos(p) % 8 || mit(m.ple, p - 4, p) < .4 * m.dalt || tall(fs, p) > .1) continue;
                    for (let q = z; q <= Math.min(z + 32, fins - 16); q++) {
                        const fase = (m.pos(q) - m.pos(p) + 64) % 32, cau = mit(m.ple, p - 4, p) - mit(m.ple, q, q + 8);
                        if (fase % 8 || q - p > P.max || cau > .5 * m.dalt || tall(fs, q) > .1) continue;
                        const lleig = (q - p) / 32 + (fase === 0 ? 0 : fase === 16 ? .2 : .6) + 1.5 * Math.max(0, cau) / m.dalt + (c - p) / 32;
                        if (!bo || lleig < bo.lleig) bo = { lleig, p, q };
                    }
                }
                if (bo) surt.push({ nom: 'pou', seu: bo.p, inici: 0, fi: .5, salta: bo.q, linia: [{ t: 0, plat: 'A', fes: 'salta', cop: bo.q }] });
                if (bo) z = Math.max(z, bo.q);
            }
            c = z;
        }
        return surt;
    }

    /**
     * La veu que es passeja: dreta, esquerra, dreta, esquerra i al mig, a poc a poc i en menys de cinc segons. Hi va una frase sencera:
     * arrenca quan qui canta agafa aire i torna al mig quan calla. Si no n'hi ha cap que hi càpiga, on més canti. Torna [{ c, de, v }], de millor a pitjor: de `c + de` a `c`.
     */
    function costats(x, m, des, fins) {
        const { veu, pas } = x.veu, C = AJUST.costats, surt = [];
        const entre = (a, z) => { let q = 0, k = 0; const i = Math.max(0, Math.floor(a / pas)), j = Math.max(i + 1, Math.floor(z / pas)); for (let n = i; n < Math.min(veu.length, j); n++, k++) q += veu[n]; return k ? q / k / 100 : 0; };
        // On comença i on s'acaba cada frase: si se sap què diu, per les paraules; si no, pels forats de la veu
        const inicis = [], finals = [], dites = (x.paraules || []).filter(w => w[3] === undefined || w[3] > .4), a = segonsDe(x.mapa, des), z = segonsDe(x.mapa, fins);
        dites.forEach((w, k) => {
            const abans = dites[k - 1], salt = abans ? w[1] - abans[2] : 9, buit = Math.max(0, .5 - entre(w[1] - .25, w[1])), nova = !abans || /[.?!,;]$/.test(abans[0]) || (/^\p{Lu}/u.test(w[0]) && !/^I\b/.test(w[0]));
            if (salt < .25 && !nova && buit < .2) return;
            const q = Math.min(1, salt / .8) * .5 + buit + (nova ? .3 : 0);
            inicis.push({ s: w[1], q }); if (abans) finals.push({ s: Math.min(abans[2], w[1]), q });
        });
        if (!dites.length) for (let q = a; q < z; q += pas) {
            const abans = entre(q - .35, q), ara = entre(q, q + .35);
            if (abans < .3 && ara > abans + .3) inicis.push({ s: q, q: ara - abans });
            if (ara < .3 && abans > ara + .3) finals.push({ s: q, q: abans - ara });
        }
        for (const i of inicis) for (const f of finals) {
            const dura = f.s - i.s;
            if (i.s < a || f.s > z || dura < C.dura[0] || dura > C.dura[1]) continue;
            const canta = entre(i.s, f.s), c0 = copDe(x.mapa, i.s), c1 = copDe(x.mapa, f.s), c = Math.ceil(c1);
            if (canta < C.canta) continue;
            surt.push({ c, de: c0 - c, a: c1 - c, v: i.q + f.q * .6 + canta - .12 * (C.dura[1] - dura) });
        }
        // És un passeig suau i no talla res: si no hi ha cap frase que hi càpiga justa, allà on més canti, d'un compàs a un altre
        for (let c = Math.ceil(des); c < fins; c++) {
            if (m.pos(c) % 4) continue;
            const s = segonsDe(x.mapa, c), n = Math.floor(copDe(x.mapa, s + C.dura[1]) - c + 1e-6), canta = entre(s, segonsDe(x.mapa, c + n));
            if (c + n < fins && canta >= C.canta) surt.push({ c: c + n, de: -n, a: 0, v: canta - .4 });
        }
        return surt.sort((p, q) => q.v - p.v);
    }

    function tocs(x, { des, fins, A, dosi = 1, atzar = Math.random, llavor = null, darrers = [], mostres = [] }) {
        x = recorda(x);
        // Amb `llavor`, la mateixa cançó fa sempre el mateix i al mateix lloc: el dau és del lloc i del toc, i no de l'ordre en què es mira
        const dau = k => (llavor === null ? atzar() : sort(llavor, k)), a_sorts = ([a, b], k) => a + Math.floor(dau(k) * (b - a + 1)), mans = a_sorts(AJUST.mans[dosi], 'mans'), cites = mostres.length ? a_sorts(AJUST.cites[dosi], 'cites') : 0, vist = nom => (darrers[0] === nom ? 1.2 : darrers.slice(0, 4).includes(nom) ? .5 : 0);
        const m = mira(x), fs = frases(x), pot = [], c4 = (f, a, b) => mitjana(f, a, b);
        if (!m.sap) return [];
        const surt = pous(m, fs, des, fins);
        if (!mans && !cites) return surt;
        const cauen = new Set(trossos(x).filter(t => t.cau && t.llarg >= 32).map(t => t.cop)), propies = () => surt.filter(y => y.mostra).length;
        const fa = (linia = []) => ({ linia, mou: (t, plat, fes, de, fins_, dura, corba = 'lineal') => linia.push({ t, plat, fes, de, fins: fins_, dura, corba }), posa: (t, plat, vs) => { for (const q in vs) linia.push({ t, plat, fes: q, val: vs[q] }); }, fa: (t, plat, fes, mes = {}) => linia.push({ t, plat, fes, ...mes }) });
        const inici = l => Math.min(...l.map(e => e.t)), lliure = (a, z, lluny) => surt.every(y => a - Math.max(y.seu + y.fi, y.salta ?? 0) >= (y.salta ? 0 : lluny) || y.seu + y.inici - z >= (y.salta ? 0 : lluny));
        // Primer les cites, que són les que es recorden; al voltant, la mà
        for (const y of cites ? llocs(x, m, { des, fins, dosi, dau, mostres, cauen, vist }).sort((a, b) => b.v - a.v) : []) {
            if (propies() >= cites) break;
            if (surt.some(z => z.mostra && (z.mostra === y.q || z.mostra.propia && y.q.propia || z.mostra.canco && y.q.canco && z.mostra.canco.id === y.q.canco.id && z.mostra.mena === y.q.mena))) continue;
            const o = fa(), { fi, fets } = cita(o, y.q, { ...y, A, dosi, atzar: () => dau(y.c + 'cita') }), i = inici(o.linia);
            if (y.c + i < des || y.c + fi > fins || !lliure(y.c + i, y.c + fi, AJUST.entrecites)) continue;
            surt.push({ nom: y.q.mena, seu: y.c, linia: o.linia, inici: i, fi, mostra: y.q, fets });
        }
        for (let c = Math.ceil(des); c <= fins; c++) {
            const p = m.pos(c);
            if (p % 16) continue;
            const canta = c4(m.veu, c - 2, c), bombo = Math.min(c4(m.bombo, c - 16, c), c4(m.bombo, c, c + 16)), segueix = c4(m.veu, c, c + 4);
            const net = dosi && x.confianca >= .65 && c4(m.veu, c - 8, c) < .08 && segueix < .15;
            if (net && cauen.has(c) && c4(m.bombo, c - 8, c) < .35 && c4(m.ple, c - 8, c) > .25 * m.dalt)
                pot.push({ c, nom: 'carrega', v: 1.85 + .25 * dosi + dau(c + 'carrega') });
            if (cauen.has(c)) { if (canta < .5 && tall(fs, c - 1) < .1 && c4(m.bombo, c - 12, c - 2) < .5 && c4(m.ple, c - 8, c - 1) / m.dalt > .25) pot.push({ c, nom: 'buit', v: 2 + dau(c + 'buit') }); continue; }
            const posa = (nom, v) => pot.push({ c, nom, v: v + dau(c + nom) }), mel = c4(m.mel, c - 16, c), veu16 = c4(m.veu, c - 16, c);
            if (bombo > .92) {
                if (net && m.bombo(c)) {
                    if (mel > .22 && c4(m.aguts, c - 8, c) > .6) posa('dialeg', .8);
                    if (mel < .5 && c4(m.veu, c, c + 8) < .1) posa('dub', .85);
                    if (dosi === 2 && c4(m.bombo, c - 4, c) === 1) posa('tisora', .98);
                }
                if (c4(m.veu, c - 18, c) < .08 && c4(m.veu, c, c + 8) < .3 && mel < .5) posa('onada', p ? .5 : .8);
                if (canta < .3 && c4(m.mel, c, c + 8) > .5 && mel > .35 && veu16 < .3) posa('mitjos', p ? .5 : .8);
                if (c4(m.veu, c - 4, c) > .6 && segueix < .45 && aguanta(m, c - 4, c)) posa('sola', 1.1);
                if (c4(m.aguts, c, c + 16) > .8 && c4(m.aguts, c - 8, c) > .7) posa('xarles', p ? .4 : .7);
            }
            if (p % 32) continue;
            if (bombo > .92 && canta < .3 && segueix < .5) { if (aguanta(m, c - 4, c)) posa('tall', .7); if (dosi) { posa('repica', .85); posa('batega', .5); } }
            if (canta > .55 && segueix < .3) posa('llanca', .9);
        }
        const banda = dau('passeig') < AJUST.costats.quant[dosi] && costats(x, m, des, fins)[0];
        if (banda) pot.push({ c: banda.c, nom: 'costats', v: AJUST.costats.v + dau(banda.c + 'costats'), mes: banda });
        for (const y of pot) y.v -= vist(y.nom);
        let fetes = 0;
        for (const y of pot.sort((a, b) => b.v - a.v)) {
            if (fetes >= mans) break;
            const T = TOCS[y.nom], a = y.c - T.abans - .1, z = y.c + T.fi;
            if (a < des || z > fins || !lliure(a, z, AJUST.lluny) || surt.some(q => q.nom === y.nom)) continue;
            const o = fa(); T.fes(o, A, y.c, y.mes);
            surt.push({ nom: y.nom, seu: y.c, linia: o.linia, inici: inici(o.linia), fi: T.fi }); fetes++;
        }
        return surt.sort((a, b) => a.seu - b.seu);
    }

    const api = { AJUST, GRANS, rutines, vesteix, tocs, costats: (x, des, fins) => { x = recorda(x); const m = mira(x); return m.sap ? costats(x, m, des, fins) : []; }, TOCS: Object.keys(TOCS) };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJMoments = api;
})(typeof window !== 'undefined' ? window : globalThis);
