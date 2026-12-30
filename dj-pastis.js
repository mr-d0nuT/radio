/*
 * DJ, LA FIRMA — mode «Firma: DJ Pastis», màkina de cabina viva i a l'atac
 *
 * Tres coses. El perfil: quines rutines i quant s'hi pot estirar. Les seves
 * rutines, que AUTO també fa servir quan dues cançons de pista s'hi presten: respir (els greus se'n van, canta la
 * nova i cau), flota (la melodia vella a sobre del ritme nou), alhora (cauen totes dues al mateix cop), bandes (plats,
 * mitjos i greus canvien de mans per torns), i fetes amb els gestos de dj-patrons.js, capes (la base d'un amb la melodia de l'altre), resposta
 * (l'un contesta l'altre, sense sonar mai alhora) i anada (s'ensenya B, es torna a A i es remata). I la
 * llista: de tot el que hi ha, el que li va, cada cop diferent, pujant fins a la màkina.
 */
(function (root) {
    'use strict';
    const { fader, relleu, pica, llanca } = root.DJPatrons || (typeof require !== 'undefined' ? require('./dj-patrons.js') : null);
    const { cues, mitjana, melodia, aguanta, trossos, plena, PLENA, forats, hiHaPou, pesaPou, falta, hiCap, esclata } = root.DJEstructura || (typeof require !== 'undefined' ? require('./dj-estructura.js') : null);
    const { frases } = root.DJFrases || (typeof require !== 'undefined' ? require('./dj-frases.js') : null);
    const Sessio = root.DJSessio || (typeof require !== 'undefined' ? require('./dj-sessio.js') : null);

    const lim = (x, a, b) => Math.max(a, Math.min(b, x));
    /** El forat més ample, d'un parell de cops o més, que qui canta deixa entre dues frases i toca [a, z]: [d'on, fins on], o null. */
    function entreFrases(x, a, z) {
        const fs = frases(x);
        let bo = null;
        for (let i = 0; i + 1 < fs.length; i++) {
            const [u, w] = [Math.max(a, fs[i].fi), fs[i + 1].cop];
            if (u <= z && w - u >= 2 && (!bo || w - u > bo[1] - bo[0])) bo = [u, w];
        }
        return bo;
    }
    /** 0 precís, 1 club, 2 festival. */
    const DOSIS = ['precis', 'club', 'festival'];
    // ---- Per ajustar d'oïda
    const AJUST = {
        // Com a les seves sessions: sobretot capes llargues i netes; la resta és sal
        pesos: { respir: 11, capes: 13, flota: 13, alhora: 6, bandes: 7, resposta: 3, anada: 4, blend: 5, veu: 3, redoble: 4, tasta: 2, doble: 2, talls: 1.5, rescat: 2, escalada: 3, engany: 2.6, quequeig: 2.2, scratch: 3, falsa: 6, rentat: 2.4, tons: 2.4, suspens: 6, clava: 0, malabars: 0, traspas: 0, paraula: 18 },      // clava i malabars, aturades: l'una queia en bombo pelat, i els altres es quedaven sense melodia
        estira: .08, estiraFirma: .08,                    // quant es pot estirar un tema
        // Après d'una sessió seva, mesurada cop a cop: sis de cada deu temes nous entren al respir, sense greus, i d'aquí a la caiguda
        // hi van de quatre a setze compassos; i els greus se'n van els tres o quatre cops d'abans d'una frase
        // L'últim número, quant cos li cal, comptat amb el de les seves parts fortes: un respir llarg i prim és un forat
        respir: [[64, 9, .6], [32, 8, .5], [16, 6, .4]], tall: [.2, .45, .7],
        tensio: .012,                                     // el que s'accelera cap a la caiguda, només a festival i sense veu
        eco: [.6, .75, .85],
        fluixa: -4.5,                                     // dB: per sota d'això, la melodia de la nova no omple el lloc de la que se'n va
        bomba: .4,                                        // el que va a sobre d'un bombo, com s'hi aparta: que respirin junts
        retorn: [0, .25, .4],                             // cada quant, quan A ja és fora, en torna un crit
    };
    /** Quant pesa cada rutina segons la intensitat. El que no hi surt, igual. */
    const DOSI = [
        // Precís: capes i fosos, llargs; cap truc ni cap caiguda de cop
        { blend: 1.5, bandes: 1.4, doble: 1.5, capes: 1.3, flota: 1.3, respir: .9, veu: 1.2, redoble: 0, talls: 0, tasta: 0, resposta: 0, anada: 0, alhora: 0, escalada: 0, engany: 0, quequeig: 0, scratch: 0, falsa: 0, rentat: 0, tons: 0, suspens: 0, paraula: 0 },
        // Club: el mateix, amb una de grossa de tant en tant
        { blend: 1.2, bandes: 1.2, doble: 1.2, redoble: .5, talls: .4, resposta: .7, anada: .5, alhora: .8, escalada: .4, engany: .4, quequeig: .4, scratch: .4, falsa: .7, rentat: .5, tons: .5, suspens: .8 },
        { redoble: 1.6, talls: 2.5, tasta: 1.5, resposta: 1.6, anada: 2, alhora: 1.6, bandes: 1.4, blend: .5, doble: .7, escalada: 1.3, engany: 1.8, quequeig: 1.8, scratch: 1.8, falsa: 1.5, rentat: 1.6, tons: 1.7, suspens: 1.3 },
    ];
    const dosifica = (pesos, dosi) => Object.fromEntries(Object.entries(pesos).map(([r, p]) => [r, p * (DOSI[dosi][r] ?? 1)]));
    const perfil = (firma = false) => ({ pont: false, pesos: AJUST.pesos, llargs: [64, 32, 16], estira: firma ? AJUST.estiraFirma : AJUST.estira });

    /** Un truc que no s'hagi fet a la mescla d'abans. `passats`: els de cada mescla, la més nova davant. */
    function escull(ops, passats, atzar) {
        const lliures = ops.filter(x => !(passats[0] || []).includes(x)), xs = lliures.length ? lliures : ops;
        return xs[Math.min(xs.length - 1, Math.floor(atzar() * xs.length))];
    }

    /** Les rutines. `h`: les eines de dj-rutines.js. */
    function rutines({ escriu, tallDe, canten, finestra }) {
        /** D'on surt el que B posa a sobre d'A: el seu propi camí cap a la gota, si hi ha melodia, o el ganxo donant voltes. */
        function capaDe(E, C, meu, T, k) {
            const nat = meu - T * k;
            if (nat >= E.i0 && canten(E.mel, nat, meu - 8 * k) > .35) return { cop: nat, volta: 0, mel: canten(E.mel, nat, meu), bombo: canten(E.bombo, meu - T * k / 2, meu - T * k / 4), veu: canten(E.veu, nat, meu) };
            const g = C.ganxo ? C.ganxo.cop : meu, n = E.pos(g) % 16 === 0 && g + 16 < E.fi ? 16 : 8;
            return { cop: g, volta: n, mel: C.ganxo ? canten(E.mel, g, g + n) : .3, bombo: canten(E.bombo, g, g + n), veu: canten(E.veu, g, g + n) };
        }
        const comenca = ({ fa, posa }, T, capa) => { fa(-T, 'B', 'entra', { cop: capa.cop, junts: true, clau: true }); if (capa.volta) fa(-T, 'B', 'bucle', { cop: capa.cop, temps: capa.volta }); posa(-T - .05, 'B', { vol: 0 }); };
        /** B cau sencera a l'1, i A desapareix; el que en quedi a l'eco segueix. */
        function cau({ fa, posa }, meu, B) {
            fa(0, 'B', 'bucle', { temps: 0 }); fa(0, 'B', 'salta', { cop: meu });
            posa(0, 'B', { vol: B.vol, baix: B.baix, mig: B.mig, alt: B.alt, hp: 0, eco: 0 });
            posa(0, 'A', { vol: 0, aire: 0, rev: 0 }); posa(0, null, { corba: 0, creuat: 1 });
            fa(2, 'A', 'para');
        }

        /**
         * El remat: els últims `n` cops abans de caure. A s'ho fa sola, i B espera callada fins que li toca. Un sol gest i prou:
         * redoble, crit i repic l'un darrere l'altre, en set segons, no és festa, és soroll. Torna el truc que ha fet servir.
         */
        function remata(o, { n, seu, S, CA, C, meu, repos: { A, B }, dosi, trucs, atzar, diferents }) {
            const { linia, mou, posa, fa } = o, crit = CA.crit && CA.crit.v > .35 ? CA.crit : null, kick = C.bombo ?? meu;
            const quin = dosi === 0 ? escull(['llanca', 'redoble'], trucs, atzar) : escull(n >= 8 ? ['redoble', 'pica', 'creixent', 'tresets', ...(dosi === 2 && !diferents ? ['enrere'] : [])] : ['pica', 'tresets', 'creixent'], trucs, atzar);
            const fets = [quin], tira = (t, plat = 'A') => { linia.push(...llanca({ plat, t, dura: 1, vol: A.vol, quant: AJUST.eco[dosi] })); };
            /** El crit d'A, i se'n va flotant. */
            const crida = t => { fa(t, 'A', 'bucle', { temps: 0 }); if (crit) fa(t, 'A', 'salta', { cop: crit.cop }); posa(t, 'A', { hp: 0, baix: 0, mig: A.mig }); tira(t); };
            const picaB = tocs => { fa(tocs[0], 'B', 'bucle', { temps: 0 }); posa(tocs[0], 'B', { baix: B.baix, mig: B.mig, alt: B.alt, hp: 0, eco: 0 }); linia.push(...pica({ plat: 'B', cop: kick, tocs, vol: B.vol })); };
            if (quin === 'redoble') {
                const passos = n >= 8 ? [[-8, 2], [-6, 1], [-4, .5], [-3, .25], ...(dosi === 2 ? [[-2.5, .125]] : [])] : [[-4, 1], [-3, .5], [-2.5, .25]];
                for (const [t, temps] of passos) fa(t, 'A', 'bucle', { cop: seu - n, temps });
                mou(-n, 'A', 'hp', 0, .5, n - 1, 'exp');
                tira(-1);
            } else if (quin === 'pica') {
                mou(-n, 'A', 'hp', 0, .3, n - 1.05, 'exp'); tira(-1); picaB(dosi === 2 ? [-1, -.75, -.5, -.25] : [-1, -.5, -.25]);
            } else if (quin === 'llanca') { mou(-n, 'A', 'hp', 0, .3, n - 2.05, 'exp'); crida(-2); }
            else if (quin === 'enrere') {
                mou(-n, 'A', 'hp', 0, .3, n - 2.05, 'exp'); posa(-2, 'A', { hp: 0 });
                fa(-1.5, 'A', 'enrere', { dura: 1.4 }); posa(-.05, 'A', { vol: 0 });
            } else {                                      // creixent o tresets: el fader de B, a sobre del ritme d'A sense greus
                const d = quin === 'tresets' ? 2 : 4;
                mou(-n, 'A', 'hp', 0, .34, n - .5, 'exp'); tira(-1);          // l'últim cop d'A queda ressonant: abans de caure, mai silenci mort
                posa(-d - .01, 'B', { baix: 0, hp: .25, eco: 0 });
                linia.push(...fader(quin, { t: -d, dura: d, plat: 'B', vol: B.vol }));
            }
            return fets;
        }

        // Festival: la base d'A aguanta la frase sencera de B. Busquem les dues
        // frases juntes: una bona sortida sola pot trepitjar la veu que entra.
        function baseIMelodia({ S, E, des, viu, k, xoc, repos: { A, B }, trucs, calma, atzar, de }) {
            if (!S.sap || !E.sap || Math.abs(k - 1) > .001 || xoc > .2) return null;
            const [inici, fi] = viu ? finestra(S, des + 34, viu) : [Math.max(Math.ceil(des) + 34, S.fi - 128), S.fi];
            const entrades = [];
            for (let b = E.i0 + 32; b <= Math.min(E.fi - 32, E.i0 + 224); b++) {
                if (E.pos(b) % 16 || E.pos(b - 32) % 16 || !E.bombo(b) || canten(E.bombo, b, b + 32) < .9 || plena(E, b) < PLENA) continue;
                const mel = canten(E.mel, b - 32, b), puja = 1 - canten(E.bombo, b - 8, b);
                if (mel < .42 || canten(E.ple, b - 8, b) < .28 * E.dalt) continue;
                entrades.push({ b, valor: mel + .6 * puja + (E.pos(b) === 0 ? .2 : 0) - .001 * (b - E.i0) });
            }
            let millor = null;
            for (let a = inici; a <= fi; a++) {
                if (S.pos(a) % 16 || S.pos(a - 32) % 16 || canten(S.bombo, a - 32, a) < .92 || canten(S.veu, a - 4, a) > .18) continue;
                for (const { b, valor } of entrades) {
                    let xerrada = 0, melodies = 0, buit = false;
                    for (let i = 1; i <= 32; i++) {
                        xerrada += Math.min(S.veu(a - i), E.veu(b - i));
                        melodies += Math.min(S.mel(a - i), E.mel(b - i));
                        if (!S.bombo(a - i) && E.ple(b - i) < .2 * E.dalt) buit = true;
                    }
                    if (buit || xerrada > .7 || melodies > 9) continue;
                    const v = valor + (S.pos(a) === 0 ? .25 : 0) - .07 * melodies - .5 * xerrada - .002 * (fi - a);
                    if (!millor || v > millor.v) millor = { a, b, v };
                }
            }
            if (!millor || millor.v < .75) return null;
            const { a, b, v } = millor, o = escriu(), { linia, mou, posa, fa } = o;
            comenca(o, 32, { cop: b - 32 });
            posa(-32.05, 'B', { baix: 0, mig: B.mig, alt: B.alt * .78, bomba: .28 });
            mou(-32, null, 'creuat', 0, .5, 4, 's');
            mou(-32, 'B', 'vol', 0, B.vol * .94, 6, 's');
            mou(-32, 'A', 'mig', A.mig, A.mig * .63, 6, 's');
            mou(-24, 'A', 'alt', A.alt, A.alt * .75, 8, 's');
            mou(-24, 'B', 'alt', B.alt * .78, B.alt, 8, 's');
            // Resposta de bombos 4+4, 2+2, 1+1. Sense bombo o amb veu
            // respectem la pujada original, sense posar-hi una caixa de sèrie.
            const dialog = !calma && !trucs.slice(0, 3).some(t => t.includes('relleu')) && canten(E.bombo, b - 16, b - 2) === 1
                && canten(S.bombo, a - 16, a - 2) === 1 && canten(E.veu, b - 16, b) < .15;
            if (dialog) {
                posa(-16, 'B', { bomba: 0 });
                for (const [t, cada] of [[-16, 4], [-8, 2], [-4, 1]]) linia.push(...relleu({ t, dura: 2 * cada, cada, A: A.baix, B: B.baix }));
            }
            mou(-4, 'B', 'vol', B.vol * .94, B.vol, 4, 's');
            // Si la melodia sosté l'últim compàs, repica amb un bombo net
            // del disc que surt. B no salta ni un cop i l'1 li queda sencer.
            const espai = !dialog && !calma && !trucs.slice(0, 4).some(t => t.includes('pica') || t.includes('redoble'))
                && canten(E.veu, b - 8, b) < .08 && canten(E.bombo, b - 4, b) < .25
                && canten(E.mel, b - 4, b) > .55 && canten(S.veu, a - 8, a) < .08;
            const cop = espai ? cues(de).bombo : null;
            const remat = cop != null && S.veu(cop) < .1 && S.mel(cop) < .2 && atzar() < .65;
            if (remat) {
                const tocs = atzar() < .5 ? [-2, -1.25, -1, -.5, -.25] : [-2, -1.5, -1, -2/3, -1/3];
                linia.push(...pica({ plat: 'A', cop, tocs, vol: A.vol }));
                mou(-2, 'A', 'hp', A.hp, .42, 1.92, 'exp');
                mou(-.22, null, 'creuat', .5, 1, .2, 's');
            } else {
                mou(-2, 'A', 'hp', A.hp, .32, 1.75, 's');
                mou(-1, 'A', 'vol', A.vol, 0, .98, 's');
                mou(-1, null, 'creuat', .5, 1, .98, 's');
            }
            posa(0, 'B', { baix: B.baix, bomba: 0 });
            fa(.25, 'A', 'para');
            return { rutina: 'capes', junts: true, linia, p: { seu: a, meu: b, llarg: 0, baix: 0, bucle: 0 },
                fi: 1, va: Math.min(1.25, .65 + .35 * v), trucs: remat ? ['pica'] : dialog ? ['relleu'] : ['net'],
                motiu: remat ? 'base i melodia, repic del bombo abans de caure' : dialog ? 'base i melodia, resposta de bombos 4+2+1' : 'base i melodia, pujada natural de vuit compassos' };
        }

        /**
         * Capes: la base d'A amb la melodia de B, dialogant, setze compassos o vuit; els bombos canvien de mans i A segueix
         * a sobre de B, sense greus, vuit compassos més, fins que s'esvaeix. Sense cap truc: així és com agrada. Només si A
         * s'acaba, o si es demana ara mateix, no hi ha cua: un remat i B cau clavada.
         */
        function capes(c) {
            if (c.pastis && c.dosi === 2 && !c.ara && !c.curt && c.fix === null && c.segur >= .8 && !c.diferents) {
                const duet = baseIMelodia(c);
                if (duet) return duet;
            }
            const { S, E, de, des, ara, viu, fix, C, repos: { A, B }, k, xoc, dosi, trucs, atzar, calma = false, curt = false, diferents = false } = c, meu = fix ?? (C.gota && C.gota.cop);
            if (meu === null || meu === undefined) return null;
            let T = ara || curt || diferents ? 32 : 64, seu = tallDe(S, { des, ara, viu, abans: T, bombo: 3 });
            if (seu === null || canten(S.bombo, seu - T, seu) < .6) { T = 32; seu = tallDe(S, { des, ara, viu, abans: T, bombo: 3 }); }
            if (seu === null) return null;
            // Totes dues amb la seva melodia, i la de B ja de camí: juntes es trepitgen. La d'A calla abans, i no queda cua
            // Cantar també és dur melodia, i el que compta és el final: allà és on B ja la porta oberta
            const totes = Math.max(canten(S.mel, seu - 32, seu), canten(S.veu, seu - 32, seu)) > .45 && !capaDe(E, C, meu, T, k).volta && canten(E.mel, meu - 32 * k, meu) > .45;
            if (totes) T = 32;
            const base = canten(S.bombo, seu - T, seu), capa = capaDe(E, C, meu, T, k), CA = cues(de), o = escriu(), { linia, mou, posa, fa } = o;
            if (base < .6 || canten(S.bombo, seu - 16, seu) < .6) return null;       // la base és d'A, i fins a l'últim cop
            // Qui té la melodia, i qui només el ritme. Si no lliguen, d'A no en queden mitjos
            const guerra = Math.max(xoc, .8 * canten(S.mel, seu - T, seu) * capa.mel, canten(S.veu, seu - T, seu) > .35 && capa.veu > .35 ? 1 : 0), fons = A.mig * (.72 - .6 * guerra);
            const mig = -T / 2, raf = -T / 4, fi = -T / 8, trucsFets = [], net = !ara && seu + 32 < S.i1;       // sempre neta, si hi ha temps: la que agrada és aquesta
            if (calma && !net) return null;
            comenca(o, T, capa);
            const bomba = base > .8 ? AJUST.bomba : 0;
            // Un tros de B que només gira hi entra amb els aguts sols, i a mig camí, quan torna a començar, se li obre el cos.
            // I si la melodia hi és però arriba fluixa, també: sense la d'A, setze cops sense ningú que canti són un forat
            const fluixa = totes && net && melodia(S, seu - 64, seu - 36, E, meu - 32 * k, meu - 16 * k) < AJUST.fluixa, aguts = net && (capa.volta > 0 || fluixa);
            posa(-T - .05, 'B', { baix: 0, hp: aguts ? .68 : .3, mig: B.mig, alt: B.alt * (aguts ? 1.35 : .75), bomba: aguts ? 0 : bomba });
            mou(-T, null, 'creuat', 0, .5, 4); mou(-T, 'B', 'vol', 0, B.vol * .9, T / 8, 's');
            mou(-T, 'A', 'vol', undefined, A.vol * .95, T / 8);
            if (aguts && !fluixa) { mou(-T, 'A', 'alt', undefined, A.alt * .5, 8); mou(mig - 4, 'A', 'mig', undefined, fons, 4); mou(mig, 'B', 'alt', undefined, B.alt, 1); if (capa.bombo <= .7) mou(mig, 'B', 'hp', .68, .3, 1); }
            else if (totes) {
                // El filtre se n'enduu la melodia de dalt a baix, i B troba el lloc net: d'A en queden el bombo i el baix
                // Si hi canta, pel forat entre dues frases: ni en talla una a mitges ni en deixa començar una altra
                const H = fluixa ? 16 : T, q = seu - H - 8 > des ? 8 : 0, forat = entreFrases(de, Math.max(des, seu - H - (fluixa ? 4 : 12)), seu - H + 4), t0 = forat ? forat[0] - seu : -H - q, dura = forat ? Math.min(8, forat[1] - forat[0]) : q || 4;
                mou(t0, 'A', 'lp', 0, .74, dura, 's'); mou(t0 + dura / 2, 'A', 'mig', undefined, A.mig * .5, dura / 2);
                if (fluixa) { mou(-T, 'A', 'alt', undefined, A.alt * .5, 8); mou(t0 + dura / 2, 'B', 'alt', undefined, B.alt, 1); if (capa.bombo <= .7) mou(t0 + dura / 2, 'B', 'hp', .68, .3, dura / 2); } else mou(mig - 4, 'B', 'alt', undefined, B.alt, 4);
            } else { mou(-T, 'A', 'mig', undefined, fons, T / 8); mou(mig - 4, 'B', 'alt', undefined, B.alt, 4); }
            // Els bombos, per torns; si B no en té, el d'A respira
            if (capa.bombo > .7) { posa(mig, 'B', { hp: 0, bomba: 0 }); linia.push(...relleu({ t: mig, dura: T / 4, cada: T === 64 ? 4 : 2, A: A.baix, B: B.baix })); posa(raf, 'B', { baix: 0, hp: .3, bomba }); posa(raf, 'A', { baix: A.baix }); trucsFets.push('relleu'); }
            else for (let t = mig + 7; t < raf; t += 8) { posa(t, 'A', { baix: 0 }); posa(t + 1, 'A', { baix: A.baix }); }
            const n = -fi;
            // Una caiguda que ho deu tot a la sorpresa val menys si ja se n'ha sentit la melodia
            if (!net) posa(raf, 'B', { bomba: 0 });
            const va = (C.gota ? C.gota.v : .6) * (.3 + .7 * base) * (.45 + .55 * capa.mel) * (1 - .55 * guerra) * (T === 64 ? 1 : .9) * (diferents ? 1 : 1 - .6 * Math.max(0, esclata(E, meu) - .7)), com = { rutina: 'capes', junts: true, linia, trucs: trucsFets, va, motiu: `la base d'A amb la melodia de B, ${T / 4} compassos` };
            if (net) {
                // Un cop de respir, i B cau amb els greus; d'A en queda el que B no té
                if (capa.volta) { fa(0, 'B', 'bucle', { temps: 0 }); fa(0, 'B', 'salta', { cop: meu }); }
                mou(-.6, 'A', 'baix', undefined, 0, .55); mou(-1, 'B', 'alt', undefined, B.alt, 1);
                posa(0, 'B', { vol: B.vol, baix: B.baix, hp: 0, bomba: 0 }); posa(0, 'A', { bomba: AJUST.bomba });
                if (totes) { mou(0, 'A', 'vol', undefined, 0, 3, 's'); mou(0, null, 'creuat', .5, 1, 3.5); fa(4, 'A', 'para'); return { ...com, p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, fi: 4.25, trucs: [...trucsFets, 'net'] }; }
                mou(0, 'A', 'mig', undefined, A.mig * (1 - .85 * guerra) * .8, 4); mou(0, 'A', 'hp', 0, .3, 8, 's');
                const cua = diferents ? 16 : 32;
                mou(cua / 2, 'A', 'vol', undefined, 0, cua / 2 - 1, 's'); mou(cua / 2, null, 'creuat', .5, 1, cua / 2 - .5);
                if (diferents) { fa(cua, 'A', 'para'); return { ...com, p: { seu, meu, llarg: cua, baix: 0, bucle: 0 }, fi: cua + .25, trucs: [...trucsFets, 'net'] }; }
                tallFrase(o, E, meu, B, dosi, atzar, trucsFets);
                const fi = retorna(o, { S, E, CA, meu, A, xoc, dosi, atzar }, trucsFets);
                return { ...com, p: { seu, meu, llarg: 32, baix: 0, bucle: 0 }, fi, trucs: [...trucsFets, 'net'] };
            }
            posa(fi, 'B', { vol: 0, baix: 0 }); mou(fi, 'A', 'mig', undefined, A.mig, 1);
            trucsFets.push(...remata(o, { n, seu, S, CA, C, meu, repos: c.repos, dosi, trucs, atzar, diferents }));
            cau(o, meu, B);
            return { ...com, p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, fi: 4.25, tensio: canten(S.veu, seu - 8, seu) < .3 };
        }

        /**
         * A ja se n'ha anat; i al cap d'una estona, quan ningú no s'ho espera, en torna un crit, sol i amb eco, a sobre de la nova.
         * Només si és una veu, si els tons lliguen, i on B no canta. Torna quan s'acaba.
         */
        function retorna({ linia, mou, posa, fa }, { S, E, CA, meu, A, xoc, dosi, atzar }, fets) {
            const crit = CA.crit, prou = crit && crit.v > .6 && canten(S.veu, crit.cop, crit.cop + 2) > .6 && xoc < .3 && atzar() < AJUST.retorn[dosi];
            const t = prou ? [46, 62].find(x => canten(E.veu, meu + x - 1, meu + x + 5) < .25 && meu + x + 16 < E.fi) : undefined;
            if (t === undefined) { fa(32, 'A', 'para'); return 32.25; }
            posa(32, 'A', { vol: 0, bomba: 0 }); posa(t - 1, 'A', { hp: .3, baix: 0, mig: A.mig, alt: A.alt }); posa(t - .2, null, { creuat: .5 });
            fa(t, 'A', 'salta', { cop: crit.cop }); linia.push(...llanca({ plat: 'A', t, dura: 2, vol: A.vol * .95, quant: AJUST.eco[dosi] }));
            fa(t + 2.5, 'A', 'para'); mou(t + 3, null, 'creuat', .5, 1, 2);
            fets.push('retorn');
            return t + 6;
        }

        /** Els greus de B se'n van els quatre cops d'abans de la frase que ve, i tornen a l'1. */
        function tallFrase({ posa }, E, meu, B, dosi, atzar, fets) {
            if (atzar() >= AJUST.tall[dosi] || canten(E.bombo, meu + 16, meu + 40) < .9 || !aguanta(E, meu + 28, meu + 32)) return;
            posa(28, 'B', { baix: 0 }); posa(31.98, 'B', { baix: B.baix });
            fets.push('tall');
        }

        /**
         * Respir: a final de frase se'n van els greus d'A i queda la melodia de B, que va cap a la seva caiguda; d'A només
         * un fons que s'esvaeix. I a l'1, tot. El bombo es troba a faltar just el que cal.
         */
        function respir(c) {
            const { S, E, des, ara, viu, fix, C, repos: { A, B }, k, xoc, dosi, atzar, pastis = true, curt = false } = c;
            if (ara) return null;
            // On cau B després d'un respir seu (també a mitja cançó: del principi ja se'n pot prescindir), i quant dura, a
            // sorts entre el que aguanta: li cal la melodia de camí cap a la gota, i gairebé cap bombo
            const llocs = fix !== null ? [fix] : [...new Set([...(C.gota ? [C.gota.cop] : []), ...trossos(c.a).filter(t => t.cau).map(t => t.cop)])].filter(m => (pastis ? hiCap(c.a, m, c.quant) : m <= E.i0 + 160)), pot = [];
            for (const m of llocs) for (const [R, p, prou] of AJUST.respir) if (!(curt || c.diferents) || R <= 16) {
                const quant = p * canten(E.mel, m - R * k, m - 4 * k) * (1 - .8 * canten(E.bombo, m - R * k, m - 8 * k)) * canten(E.bombo, m, m + 16);
                // Amb prou cos: un respir on no hi ha gairebé res no és un respir, és un forat
                let buit = 1;
                for (let q = m - R * k; q < m - 4; q += 8) buit = Math.min(buit, canten(E.ple, q, q + 8) / E.dalt);
                if (m - (R + 16) * k >= E.i0 && quant > 1.5 && buit >= prou) pot.push({ R, m, p: quant });
            }
            if (!pot.length) return null;
            let q = atzar() * pot.reduce((n, x) => n + x.p, 0), x = pot[pot.length - 1];
            for (const y of pot) { q -= y.p; if (q < 0) { x = y; break; } }
            const meu = x.m;
            const { R } = x, T = R + 16, seu = tallDe(S, { des, ara, viu, abans: T, bombo: 0 });
            if (seu === null) return null;
            const base = canten(S.bombo, seu - T, seu - R), o = escriu(), { linia, mou, posa, fa } = o, fets = [];
            const guerra = Math.max(xoc, canten(S.veu, seu - R, seu - R / 4) > .35 && canten(E.veu, meu - R * k, meu) > .35 ? 1 : 0);
            comenca(o, T, { cop: meu - T * k, volta: 0 });
            posa(-T - .05, 'B', { baix: 0, hp: .3 });
            mou(-T, null, 'creuat', 0, .5, 8); mou(-T, 'B', 'vol', 0, B.vol, 15, 's');
            mou(-R - .5, 'A', 'baix', undefined, 0, .45); mou(-R, 'B', 'hp', .3, 0, 4);
            mou(-R, 'A', 'mig', undefined, A.mig * (1 - .8 * guerra) * .8, 4); mou(-R, 'A', 'hp', 0, .3, R * .75, 's');
            mou(-R, 'A', 'vol', undefined, 0, R * .75, 's'); mou(-R / 4, null, 'creuat', .5, 1, R / 8);
            // Els greus d'A ja són fora: B obre els seus de seguida, que si no, mentre A s'esvaeix no queda ningú a baix
            mou(-R, 'B', 'baix', 0, B.baix, 4, 's');
            fa(-R / 8, 'A', 'para');
            posa(0, 'B', { baix: B.baix });
            tallFrase(o, E, meu, B, dosi, atzar, fets);
            return { rutina: 'respir', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia, fi: fets.length ? 32.25 : 1.25, junts: true, trucs: fets,
                va: (C.gota ? C.gota.v : .6) * (.5 + .5 * base) * Math.min(1, x.p / 6) * (1 - .4 * guerra), motiu: `respir de ${R / 4} compassos amb la melodia de B, i cau` };
        }

        /** Resposta: A diu, B contesta, cada cop més curt. Crossfader sec: no sonen mai alhora, i tant és si els tons no lliguen. */
        function resposta(c) {
            const { S, E, de, des, ara, viu, fix, C, repos: { A, B }, k, xoc, dosi, trucs, atzar } = c, meu = fix ?? (C.gota && C.gota.cop), T = ara ? 16 : 32;
            if (meu === null || meu === undefined) return null;
            const seu = tallDe(S, { des, ara, viu, abans: T, bombo: 2 });
            if (seu === null) return null;
            const g = C.ganxo ? C.ganxo.cop : meu, n = E.pos(g) % 16 === 0 ? 16 : 8, capa = { cop: g, volta: n }, o = escriu(), { linia, posa } = o;
            comenca(o, T, capa);
            posa(-T - .05, 'B', { vol: B.vol }); posa(-T, null, { corba: 1, creuat: 0 });
            let t = -T, b = false;
            for (const [quants, cada] of T === 32 ? [[4, 4], [4, 2]] : [[2, 4], [0, 2]]) for (let i = 0; i < quants; i++, t += cada, b = !b) posa(t, null, { creuat: b ? 1 : 0 });
            const fins = -4;
            for (; t < fins - 1e-9; t += 1, b = !b) posa(t, null, { creuat: b ? 1 : 0 });
            posa(fins, null, { corba: 0, creuat: .5 }); posa(fins, 'B', { vol: 0 });
            const fets = remata(o, { n: 4, seu, S, CA: cues(de), C, meu, repos: c.repos, dosi, trucs, atzar, diferents: c.diferents });
            cau(o, meu, B);
            return { rutina: 'resposta', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia, fi: 4.25, junts: true, trucs: fets,
                va: (C.gota ? C.gota.v : .6) * (.5 + .5 * canten(S.bombo, seu - T, seu)) * (.6 + .4 * Math.min(1, 2 * xoc)), motiu: xoc > .35 ? 'els tons no lliguen: A diu i B contesta' : 'A diu i B contesta' };
        }

        /** Anada i tornada: un cop d'ull a la caiguda de B, es torna a A, una altra ràfega, el crit, i ara sí. */
        function anada(c) {
            const { S, E, de, des, ara, viu, fix, C, repos: { A, B }, k, xoc, dosi, trucs, atzar } = c, meu = fix ?? (C.gota && C.gota.cop), T = 32;
            if (meu === null || meu === undefined || meu + 16 > E.fi) return null;
            const seu = tallDe(S, { des, ara, viu, abans: T, bombo: 3 });
            if (seu === null) return null;
            const base = canten(S.bombo, seu - T, seu), o = escriu(), { linia, mou, posa } = o, quin = escull(['trossejat', 'contratemps'], trucs, atzar);
            if (base < .6 || canten(S.bombo, seu - 16, seu) < .6) return null;       // la base és d'A, i fins a l'últim cop
            comenca(o, T, { cop: meu, volta: 16 });
            posa(-T, null, { corba: 1, creuat: 0 }); posa(-T - .05, 'B', { vol: B.vol });
            // Quatre cops de la caiguda de B, i A torna de cop
            posa(-24, null, { creuat: 1 }); posa(-20, null, { creuat: 0 });
            posa(-16.05, 'B', { vol: 0, baix: 0, hp: .3 }); posa(-16, null, { corba: 0, creuat: .5 });
            posa(-16, 'A', { mig: A.mig * (.7 - .5 * xoc) });
            linia.push(...fader(quin, { t: -16, dura: 8, plat: 'B', vol: B.vol * .95, quin: Math.floor(atzar() * 3) }));
            mou(-8, 'A', 'mig', undefined, A.mig, 1);
            const fets = [quin, ...remata(o, { n: 8, seu, S, CA: cues(de), C, meu, repos: c.repos, dosi, trucs, atzar, diferents: c.diferents })];
            cau(o, meu, B);
            return { rutina: 'anada', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia, fi: 4.25, junts: true, trucs: fets, tensio: canten(S.veu, seu - 8, seu) < .3,
                va: (C.gota ? C.gota.v : .5) * (.3 + .7 * base) * (1 - .5 * xoc) * (.6 + .4 * canten(E.mel, meu, meu + 16)), motiu: 'es veu la caiguda de B, es torna a A, i ara sí' };
        }
        /** El tram d'A on es busca un respir o una caiguda: el mateix de sempre, i `mes` cops més enllà. */
        const onMirar = (S, { des, viu }, abans, mes = 0) => { const [x, z] = viu ? finestra(S, des + 2 + abans, viu) : [Math.ceil(des) + 2 + abans, S.fi]; return [x, Math.min(z + mes, S.i1 - 40)]; };

        /**
         * Flota: A es queda sense bombo i canta sola, i just allà hi cau el ritme de B. La pista no se n'adona: el pols
         * no s'atura, la melodia d'abans flota a sobre del baix nou, i quan B cau de debò, ja se n'ha anat.
         */
        function flota(c) {
            const { S, E, de, a, ara, fix, C, repos: { A, B }, k, xoc } = c;
            if (ara || !S.sap) return null;
            const [x, z] = onMirar(S, c, 0), pous = forats(a), fins = Math.min(E.i0 + 192, E.i0 + (E.fi - E.i0) * .45), llocs = [];
            if (fix !== null) llocs.push(fix); else for (let m = E.i0; m <= fins; m++) if (E.pos(m) % 16 === 0) llocs.push(m);
            let bo = null;
            for (const t of trossos(de)) {
                if (t.tipus !== 'respir' || t.llarg < 32 || t.cop < x || t.cop > z || S.pos(t.cop) % 16) continue;
                for (const L of t.llarg >= 64 ? [64, 32] : [32]) {
                    const mel = canten(S.mel, t.cop, t.cop + L), veu = canten(S.veu, t.cop, t.cop + L);
                    if (Math.max(mel, veu) < .5) continue;
                    for (const m of llocs) {
                        const f = m + L * k, base = canten(E.bombo, m, f), cos = canten(E.ple, m, f) / E.dalt;
                        if (base < .9 || cos < .5 || plena(E, Math.round(f)) < PLENA) continue;
                        if (veu > .35 && canten(E.veu, m, f) > .35) continue;          // dues veus alhora, mai
                        const xoquen = canten(E.mel, m, f) * mel * (.35 + .9 * xoc) + 1.5 * canten(E.veu, m, f) * veu;
                        const v = .75 * mel + .25 * Math.min(1, cos) - xoquen + (C.gota && Math.abs(f - C.gota.cop) < 1 ? .3 : 0) + (E.pos(m) === 0 ? .05 : 0) + (S.pos(t.cop) === 0 ? .05 : 0) - .001 * (m - E.i0) - .6 * pesaPou(pous, f) - .02 * falta(a, m, c.quant);
                        if (!bo || v > bo.v) bo = { v, seu: t.cop, meu: m, L, xoquen };
                    }
                }
            }
            if (!bo || bo.v < .45) return null;
            const { seu, meu, L, xoquen } = bo, o = escriu(), { linia, mou, posa, fa } = o, T = lim(8 * Math.floor((meu - E.i0) / k / 8), 0, 16);
            // Abans, B només hi posa els plats, molt a poc a poc: el seu ritme s'endevina
            fa(-Math.max(4, T), 'B', 'entra', { cop: meu - Math.max(4, T) * k, junts: true, clau: true });
            posa(-Math.max(4, T) - .05, 'B', { vol: 0, baix: 0, hp: .45 });
            if (!T) mou(-4, null, 'creuat', 0, .5, 3.5);
            else { mou(-T, null, 'creuat', 0, .5, 3.5); mou(-T, 'B', 'vol', 0, B.vol * .8, T - 1, 's'); }
            mou(-.6, 'A', 'baix', undefined, 0, .55);
            posa(0, 'B', { vol: B.vol, baix: B.baix, hp: 0 }); posa(0, 'A', { bomba: AJUST.bomba });
            mou(0, 'A', 'hp', 0, .26, 8, 's'); mou(0, 'A', 'mig', undefined, A.mig * (1 - .5 * Math.min(1, xoquen)), 4);
            // Se'n va dins del seu propi eco, i el buit que deixa és on cau B
            mou(L - 16, 'A', 'vol', undefined, 0, 15.5, 's'); mou(L - 8, 'A', 'eco', A.eco, .55, 5); posa(L - .5, 'A', { eco: 0 });
            mou(L - 2, null, 'creuat', .5, 1, 1.9);
            fa(L, 'A', 'para');
            return { rutina: 'flota', p: { seu, meu, llarg: L, baix: 0, bucle: 0 }, linia, fi: L + .25, junts: true, trucs: [], va: lim(bo.v, 0, 1), motiu: `la melodia d'A flota ${L / 4} compassos a sobre del ritme de B` };
        }

        /** Alhora: les dues caigudes al mateix cop. Un sol baix, el de B; d'A, vuit compassos del que duia a sobre, i fora. */
        function alhora(c) {
            const { S, E, de, ara, fix, C, repos: { A, B }, k, xoc } = c, meu = fix ?? (C.gota && C.gota.cop), T = 16;
            if (ara || meu === null || meu === undefined || xoc > .35 || meu - T * k < E.i0) return null;
            const [x, z] = onMirar(S, c, T, 64), ts = trossos(de), i = ts.findIndex((t, j) => t.cau && t.llarg >= 32 && t.cop >= x && t.cop <= z && S.pos(t.cop) % 16 === 0 && ts[j - 1].llarg >= 16);
            // Mai a través d'un pou d'A: fins a la caiguda hi ha d'haver música
            if (i < 0 || hiHaPou(forats(de), Math.max(c.des, ts[i].cop - 128), ts[i].cop)) return null;
            const seu = ts[i].cop, veus = canten(S.veu, seu, seu + 24) * canten(E.veu, meu, meu + 24 * k), guerra = Math.max(xoc, canten(S.mel, seu, seu + 16) * canten(E.mel, meu, meu + 16 * k));
            if (veus > .15) return null;
            const { linia, mou, posa, fa } = escriu();
            fa(-T, 'B', 'entra', { cop: meu - T * k, junts: true, clau: true });
            posa(-T - .05, 'B', { vol: 0, baix: 0, hp: .5 });
            mou(-T, null, 'creuat', 0, .5, 4); mou(-T, 'B', 'vol', 0, B.vol * .75, T - 1.5, 's');
            mou(-.6, 'A', 'baix', undefined, 0, .55);
            posa(0, 'B', { vol: B.vol, baix: B.baix, hp: 0 });
            posa(0, 'A', { mig: A.mig * (.85 - .6 * guerra), alt: A.alt * .6, bomba: AJUST.bomba });
            mou(0, 'A', 'hp', 0, .28, 4, 's'); mou(16, 'A', 'vol', undefined, 0, 15.5, 's'); mou(24, null, 'creuat', .5, 1, 7.5);
            // Una paret de so: al tercer compàs, el baix passa un moment a les mans d'A, i torna
            const paret = c.dosi === 2 && guerra < .4 && canten(S.bombo, seu + 8, seu + 16) > .9 && canten(E.bombo, meu + 8 * k, meu + 16 * k) > .9;
            if (paret) { posa(8, 'A', { hp: 0 }); linia.push(...relleu({ t: 8, dura: 8, cada: 4, A: A.baix, B: B.baix })); posa(16, 'A', { baix: 0 }); posa(16, 'B', { baix: B.baix }); mou(16, 'A', 'hp', 0, .3, 4, 's'); }
            fa(32, 'A', 'para');
            return { rutina: 'alhora', p: { seu, meu, llarg: 32, baix: 0, bucle: 0 }, linia, fi: 32.25, junts: true, trucs: paret ? ['relleu'] : [],
                va: (C.gota ? C.gota.v : .6) * (1 - .6 * guerra) * (.6 + .4 * canten(S.bombo, seu, seu + 16)), motiu: 'cauen totes dues al mateix cop' };
        }

        /**
         * Bandes: la cançó canvia de mans a trossos, i mai no hi ha dues coses al mateix lloc. Primer els plats, quatre
         * compassos després els mitjos, i a l'1 els greus. Amb els tons que no lliguen també va bé: les melodies no es troben.
         * Els mitjos de B surten on comença una frase seva: destapar-la quan ja fa estona que canta és entrar a mitges.
         */
        function bandes(c) {
            const { S, E, des, ara, viu, fix, C, repos: { A, B }, k, xoc, diferents } = c, meu = fix ?? (C.gota && C.gota.cop);
            if (ara || meu === null || meu === undefined) return null;
            // Quants cops abans de caure hi entren els mitjos: setze, o trenta-dos si la melodia ja hi és des d'allà
            const canta0 = (a, z) => canten(E.mel, meu + a * k, meu + z * k) > .45, enCurs = !capaDe(E, C, meu, 32, k).volta && canta0(-32, -16), M = enCurs ? 32 : 16, T = M === 32 ? 48 : 32;
            if (enCurs && (canta0(-48, -32) || xoc > .3 || diferents || meu - T * k < E.i0)) return null;
            const seu = tallDe(S, { des, ara, viu, abans: T, bombo: 3 });
            if (seu === null || seu + 16 > S.i1 - 2) return null;
            const base = canten(S.bombo, seu - T, seu), capa = enCurs ? { cop: meu - T * k, volta: 0 } : capaDe(E, C, meu, T, k), o = escriu(), { linia, mou, posa, fa } = o;
            if (base < .85) return null;
            comenca(o, T, capa);
            posa(-T - .05, 'B', { baix: 0, mig: 0, alt: B.alt });
            mou(-T, null, 'creuat', 0, .5, 4); mou(-T, 'B', 'vol', 0, B.vol, 8, 's'); mou(-T, 'A', 'alt', undefined, A.alt * .35, 8);
            // Un se'n va i després arriba l'altre: ni un instant de fang
            const q = xoc > .35 ? .5 : 2;
            mou(-M - q, 'A', 'mig', undefined, A.mig * .3, q); mou(-M, 'B', 'mig', undefined, B.mig, q);
            // Dos cops sense greus, i B hi canta sola: sense aquest buit la caiguda no arriba, només canvia
            mou(-2.1, 'A', 'baix', undefined, 0, .1);
            if (capa.volta) { fa(0, 'B', 'bucle', { temps: 0 }); fa(0, 'B', 'salta', { cop: meu }); }
            posa(0, 'B', { baix: B.baix }); posa(0, 'A', { bomba: AJUST.bomba });
            mou(0, 'A', 'hp', 0, .4, 8, 's'); mou(0, 'A', 'vol', undefined, 0, 15, 's'); mou(8, null, 'creuat', .5, 1, 7.5);
            fa(16, 'A', 'para');
            const canta = Math.min(canten(S.veu, seu - M, seu), canten(E.veu, capa.cop + 16 * k, capa.cop + (16 + M) * k));
            return { rutina: 'bandes', p: { seu, meu, llarg: 16, baix: 0, bucle: 0 }, linia, fi: 16.25, junts: true, trucs: [],
                va: (C.gota ? C.gota.v : .6) * (.3 + .7 * base) * (.8 + .2 * Math.min(1, 2 * xoc)) * (1 - .5 * canta) * (1 - .5 * esclata(E, meu)), motiu: 'canvia de mans per bandes: plats, mitjos i greus' };
        }
        return { respir, capes, resposta, anada, flota, alhora, bandes };
    }

    // ---- La llista
    /** El pols d'una sessió seva, mesurat a la de HÖR del 8 de maig de 2025: el mateix de principi a fi. */
    const TEMPO = 170.5;
    /** El que hi van punxar: no per tornar-ho a fer igual, sinó per saber què els agrada. Artista~títol. */
    const GUST = `Joachim Witt~Goldener Raver|Phenomania~Who Is Elvis|Lightforce~Join Me|Buenri Ruboy~Base Over|Dream Dance Alliance~Memento|Ruboy~Lost In Secret Love|Sisu D-Vstor~The Light|Hitsquad~Roll It Up|D4ma~The Riddle|Dakoma~Moskito|Hixxy Ufo~Come Together|Der Bohrer~Sirrow|Veracocha~Carte Blanche|Xavi Metralla~Vibrations|Dune~Hand In Hand|R3hab Swanky Tunes~Sending My Love|Ruboy Buenri~Destructive Base|Sisu D-Vstor~Kiss Me|DJ Ray~Kill Bill|Pastis Xavi Bcn~Amanecer|Misjah Tim~Access|Nano Rebeka Brown~Millenium|Jog~Future|Pastis Xavi Bcn~Express Yourself|Xavi Bcn~Yo Soy El Peligro|Sul Nervio~King Contra|Pastis Buenri Sisu~Universo Makina|Sisu D-Vstor~Fly Away|Extr3s~Papipapapipa|Cocooma~Virtual Experience|Symphonic~Spanish Night|Liquid Bass~From Nation 2 Nation|Dr Who~Extasia|Anonim~Anonim Vol 3|Netherworld~Atlantis`
        .split('|').map(x => { const [artista, titol] = x.split('~'); return { artista, titol }; });
    const mots = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
    const CLAUS = GUST.map(g => ({ titol: mots(g.titol), artista: mots(g.artista).filter(w => w.length > 2 && w !== 'the' && w !== 'bcn') }));
    /** És un dels que van punxar? Cal el títol sencer i algú que el signi. */
    function delSeuGust(titol, sub = '') {
        const w = new Set([...mots(titol), ...mots(sub)]);
        return CLAUS.some(c => c.artista.length && c.titol.every(x => w.has(x)) && c.artista.some(x => w.has(x)));
    }
    /** Gent d'aquesta escena: si en surt cap, passa davant. */
    const SEUS = /\b(pastis|buenri|sisu|ruboy|xavi (bcn|metralla)|d ?vstor|dakoma|skudero|ruiz sound|new limit|pont aeri|xque|scorpia|chasis|dj (ray|sul|nervio|konik|gerard|marta)|hixxy|scott brown|dune|netherworld|makina)\b/;

    const BAIXA = 3, PONT = .965;                         // el que pot baixar el pols sense que es noti, en BPM, i el que baixa cada cançó de pont
    const PAS = 1.055;                                    // el que puja el pols, com a molt, d'una cançó sola a la següent
    const LLARG = 38, SEP = [.96, 1.05];                  // quants temes, i entre quins límits es pot moure el tempo de cadascun (per sota, només per entrar-hi): a les sessions de debò, vuit de cada deu no passen del cinc per cent
    /**
     * El pols de cada intensitat, dins del que hi ha per triar: `on`, entre quines de la més lenta (0) a la més ràpida (1) s'obre un
     * acte; `ample` i `pes`, quant se'n poden apartar les altres; `puja`, els BPM que pot guanyar, com a molt; `fi`, quant s'estira l'última;
     * `dura`, els segons que ha de tenir una cançó perquè hi càpiga tota l'estada: les que no hi arriben, si n'hi ha d'altres, no.
     */
    const MODES = [
        { on: [.04, .2], ample: 2, pes: .35, puja: 3, fi: 1.01, dura: 260 },
        { on: [.2, .36], ample: 4, pes: .14, puja: 8, fi: 1.015 },
        { on: [.65, .85], ample: 5, pes: .07, puja: Infinity, fi: 1.015 },
    ];
    /** Un número 0…1 per a cada cançó i cada llista: sempre el mateix, i així afegir-ne una no ho remena tot. */
    function sort(llavor, id) { let h = 2166136261; for (const c of llavor + '·' + id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return ((h ^ h >>> 15) >>> 0) / 4294967296; }

    /** Es pot punxar amb tots els recursos? Bombo seguit i ritme clar, del house en amunt. El pols de cada tram el posa llista(). */
    function hiVa(x) {
        if (!x.b || !(x.c >= .3) || !(x.s >= 90 && x.s <= 900)) return false;
        const b = x.b < 100 ? x.b * 2 : x.b;
        if (['makina', 'trance'].includes(x.genere)) return b >= 130 && b <= 190;       // dit a mà
        return !['pop', 'rock'].includes(x.genere) && x.p > .36 && x.b >= 118 && x.b <= 190;
    }

    /**
     * La sessió: [{ ...canço, tempo }]. `xs`: [{ id, titol, sub, genere (si l'han dit a mà), ...el que se n'ha sentit }].
     * `llavor`: quina llista. `abans`: els ids de les darreres, perquè no surtin sempre les mateixes.
     * `des`: el pols on ja s'és. Se segueix des d'allà amb les que hi arriben; si en queden poques, abans es baixa a poc a poc,
     * amb una o dues cançons de pont, fins on n'hi hagi prou per tornar a pujar. Si ni això, es torna a començar.
     */
    function llista(xs, { llavor = 1, abans = [], llarg = LLARG, des = 0, dosi } = {}) {
        const ponts = [], mode = llarg <= 12 ? MODES[dosi] : undefined;
        // On s'obriria, i fins on pot pujar: si ja se n'ha passat, s'hi torna
        let seva = 0, mig = 0;
        if (mode) {
            const bs = xs.filter(hiVa).map(x => (x.b < 100 ? x.b * 2 : x.b)).sort((a, b) => a - b), q = mode.on[0] + (mode.on[1] - mode.on[0]) * sort(llavor, 'zona');
            seva = bs[Math.floor(q * bs.length)] || 0;
            // Es puja: les de sobre hi són tan bones com les de sota. Si totes van si fa no fa igual, menys
            if (mode.puja < Infinity && bs.length) mig = Math.min(mode.puja, .4 * (bs[Math.floor(.9 * bs.length)] - bs[Math.floor(.1 * bs.length)])) / 2;
        }
        if (des) {
            const fins = x => (x.b < 100 ? x.b * 2 : x.b) * SEP[1], van = xs.filter(hiVa).sort((a, b) => fins(b) - fins(a)), prou = Math.min(llarg, 8, van.length);
            const pot = prou && des >= 118 ? Math.min(des, fins(van[prou - 1])) : 0, base = pot && seva && des > seva + mode.puja ? Math.min(pot, seva) : pot;
            let ara = des;
            while (base && ara > base + BAIXA && ponts.length < 3) {
                // De pont, la més justa que encara hi arribi: les altres faran falta per pujar
                const x = van.filter(y => fins(y) >= ara && !ponts.some(p => p.id === y.id)).pop();
                if (!x) break;
                ara = Math.max(base, ara * PONT, x.b < 100 ? x.b * 2 : x.b);
                ponts.push({ ...x, b: x.b < 100 ? x.b * 2 : x.b, tempo: Math.round(ara * 100) / 100, pont: true });
            }
            if (base && ara <= pot + BAIXA) { des = ara; llarg -= ponts.length; const hi = new Set(ponts.map(p => p.id)); xs = van.filter(x => !hi.has(x.id) && fins(x) >= ara - BAIXA); }
            else { des = 0; ponts.length = 0; }
        }
        // Un acte té el seu pols: unes nits s'obre amb house, d'altres ja amb trance, i des d'allà es puja
        // Si les de dalt són massa lluny per arribar-hi d'un salt, un acte d'esglaons: de tot el que hi ha pel camí
        const acte = llarg <= 12, puja = Boolean(mode && des && dosi === 2 && des < seva * .96), zona = mode ? (!des ? seva : dosi < 2 ? lim(seva, des * .98, des * 1.03) : puja ? des * 1.05 : 0) : acte && !des ? 126 + 20 * sort(llavor, 'zona') : 0;
        const { ample, pes } = puja ? { ample: des * .05, pes: .35 } : mode || { ample: 7, pes: .06 };
        const rapida = b => (zona ? -pes * Math.max(0, Math.abs(b - zona - mig) - ample) : .9 * lim((b - 134) / 22, 0, 1));
        const bons = [];
        for (const x of xs) if (hiVa(x)) {
            const seu = delSeuGust(x.titol, x.sub), b = x.b < 100 ? x.b * 2 : x.b, vist = abans.reduce((n, l, i) => n + (l.includes(x.id) ? .55 / (i + 1) : 0), 0);
            bons.push({ ...x, b, dau: sort(llavor, x.id), nota: rapida(b) + .25 * (x.p || 0) + .3 * (x.e || 0) + (seu ? 1.1 : SEUS.test(mots(x.titol + ' ' + (x.sub || '')).join(' ')) ? .6 : 0) + 1.1 * sort(llavor, x.id) - vist - (mode && mode.dura ? .014 * lim(mode.dura - x.s, 0, 100) : 0) });
        }
        bons.sort((a, b) => b.nota - a.nota);
        const tria = [], noms = ponts.map(p => Sessio.paraules(p.titol));
        for (const x of bons) { if (tria.length >= llarg) break; const w = Sessio.paraules(x.titol); if (noms.some(n => Sessio.mateixTema(n, w))) continue; tria.push(x); noms.push(w); }
        // L'ordre: de menys a més, amb una mica d'atzar
        const clau = x => (x.b - 134) / 34 + (x.dau - .5) * .08;
        tria.sort((a, b) => clau(a) - clau(b));
        // Els tons: es canvien de lloc dos veïns si així lliga millor i cap no se'n va lluny
        const xoc = (a, b) => (a && b ? Sessio.xocDeTons(a, b) : 0), n = tria.length;
        for (let volta = 0; volta < 6; volta++) for (let i = 0; i + 1 < n; i++) for (const d of [1, 2, 3]) {
            const j = i + d; if (j >= n) break;
            const a = tria[i], b = tria[j];
            if (Math.abs(a.b - b.b) > 5) continue;
            const total = () => { let s = 0; for (let q = Math.max(0, i - 1); q <= Math.min(n - 2, j); q++) s += xoc(tria[q], tria[q + 1]); return s; }, abansD = total();
            tria[i] = b; tria[j] = a;
            if (total() >= abansD - .05) { tria[i] = a; tria[j] = b; }
        }
        return ponts.concat(polsa(tria, { des, acte, dosi: mode && dosi }));
    }

    /** El tempo de cada cançó, en aquest ordre. La que cauria massa lluny se'n va. `des`: el de la que ja sona; `acte`: si és una llista curta. */
    function polsa(tria, { des = 0, acte = true, dosi } = {}) {
        const n = tria.length, mode = MODES[dosi] || { puja: Infinity, fi: 1.015 };
        // El pols de cadascuna: puja fins al de la sessió, sense estirar cap tema més del compte ni tornar enrere
        const dalt = tria.map(x => Math.min(TEMPO, x.b * SEP[1]));
        for (let i = n - 2; i >= 0; i--) dalt[i] = Math.min(dalt[i], dalt[i + 1]);
        const fi = n ? Math.min(dalt[n - 1], acte ? tria[n - 1].b * mode.fi : Infinity) : 0;
        // Es comença a prop d'on són els primers: estirar-los tots del tot, sense que calgui, només els gasta
        const peu = des || (n ? Math.min(150, tria[0].b * (acte ? 1 : 1.04)) : 0), cim = Math.min(fi, peu + mode.puja);
        let ara = des ? des - BAIXA : 0, seva = des;     // seva: a quant va, sola, l'última que s'hi queda
        return tria.flatMap((x, i) => {
            const vol = peu + (cim - peu) * Math.min(1, 1.25 * i / Math.max(1, n - 1)), baix = x.b * SEP[0];
            const t = ara ? lim(Math.max(vol, baix), ara, Math.min(dalt[i], ara * (i ? 1.025 : 1.045))) : lim(vol, baix, dalt[0]);
            // Encara massa lluny: frenar-la fins aquí la deixaria sense força. Ja sortirà quan s'hi hagi pujat
            if (acte && ara && (t < baix * .99 || x.b > seva * PAS)) return [];
            // Quan es queda sola, mai més lenta del que és: només es frena mentre dura la mescla
            seva = ara = lim(t, x.b, x.b * SEP[1]);
            const { nota, dau, ...net } = x;
            return [{ ...net, tempo: Math.round(ara * 100) / 100 }];
        });
    }

    /** Si n'hi ha prou de ballables per fer-ne una sessió com cal: vuit, o tres si són la majoria. La resta sona després. */
    const esSeva = xs => { const n = xs.filter(hiVa).length; return n >= 8 || (n >= 3 && n >= xs.length * .6); };

    const api = { TEMPO, SEP, GUST, sort, delSeuGust, hiVa, esSeva, llista, polsa, DOSIS, AJUST, MODES, perfil, dosifica, escull, rutines };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJPastis = api;
})(typeof window !== 'undefined' ? window : globalThis);
