/*
 * DJ, LA FIRMA — mode «Firma: DJ Pastis», màkina de cabina viva i a l'atac
 *
 * Tres coses. El perfil: quines rutines, quant s'hi pot estirar i quanta estona viu cada tema. Les seves
 * rutines, que AUTO també fa servir quan dues cançons de pista s'hi presten: respir (els greus se'n van, canta la
 * nova i cau), i fetes amb els gestos de dj-patrons.js, capes (la base d'un amb la melodia de l'altre), resposta
 * (l'un contesta l'altre, sense sonar mai alhora) i anada (s'ensenya B, es torna a A i es remata). I la
 * llista: de tot el que hi ha, el que li va, cada cop diferent, pujant fins a la màkina.
 */
(function (root) {
    'use strict';
    const { fader, relleu, pica, llanca } = root.DJPatrons || (typeof require !== 'undefined' ? require('./dj-patrons.js') : null);
    const { cues, mitjana, trossos } = root.DJEstructura || (typeof require !== 'undefined' ? require('./dj-estructura.js') : null);
    const Sessio = root.DJSessio || (typeof require !== 'undefined' ? require('./dj-sessio.js') : null);

    /** 0 precís, 1 club, 2 festival. */
    const DOSIS = ['precis', 'club', 'festival'];
    // ---- Per ajustar d'oïda
    const AJUST = {
        // Com a les seves sessions: sobretot capes llargues i netes; la resta és sal
        pesos: { respir: 13, capes: 13, resposta: 3, anada: 4, blend: 7, veu: 3, redoble: 3, tasta: 2, doble: 2, talls: 1.5, rescat: 2 },
        net: [1, .65, .3],                                // quantes capes acaben sense cap truc: ni voltes ni efectes
        estira: .08, estiraFirma: .11,                    // quant es pot estirar un tema; amb la firma, tots al pols de la sessió
        // Après d'una sessió seva, mesurada cop a cop: sis de cada deu temes nous entren al respir, sense greus, i d'aquí a la caiguda
        // hi van de quatre a setze compassos; i els greus se'n van els tres o quatre cops d'abans d'una frase
        respir: [[64, 9], [32, 8], [16, 6]], tall: [.2, .45, .7], cos: .5,
        viu: [288, 224, 160],                             // cops que sona un tema abans de buscar-li sortida: en directe n'entra un cada 230, de 170 a 315
        marge: 80,                                        // i quants en té per trobar-la bona
        tensio: .012,                                     // el que s'accelera cap a la caiguda, només a festival i sense veu
        eco: [.6, .75, .85],
    };
    /** Quant pesa cada rutina segons la intensitat. El que no hi surt, igual. */
    const DOSI = [
        { redoble: .4, talls: .2, tasta: .7, resposta: .5, anada: .3, respir: 1.2 },
        {},
        { redoble: 2, talls: 2.5, tasta: 1.5, resposta: 1.6, anada: 2, blend: .5, doble: .7 },
    ];
    const dosifica = (pesos, dosi) => Object.fromEntries(Object.entries(pesos).map(([r, p]) => [r, p * (DOSI[dosi][r] ?? 1)]));
    const perfil = (firma = false) => ({ pont: false, pesos: AJUST.pesos, llargs: [64, 32, 16], estira: firma ? AJUST.estiraFirma : AJUST.estira });

    /** Un truc que no s'hagi fet a la mescla d'abans. `passats`: els de cada mescla, la més nova davant. */
    function escull(ops, passats, atzar) {
        const lliures = ops.filter(x => !(passats[0] || []).includes(x)), xs = lliures.length ? lliures : ops;
        return xs[Math.min(xs.length - 1, Math.floor(atzar() * xs.length))];
    }

    /** Les tres rutines. `h`: les eines de dj-rutines.js. */
    function rutines({ escriu, tallDe, canten }) {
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
         * El remat: els últims `n` cops abans de caure. A s'ho fa sola, i B espera callada fins que li toca.
         * Torna els trucs que ha fet servir.
         */
        function remata(o, { n, seu, S, CA, C, meu, repos: { A, B }, dosi, trucs, atzar }) {
            const { linia, mou, posa, fa } = o, crit = CA.crit && CA.crit.v > .35 ? CA.crit : null, kick = C.bombo ?? meu;
            const quin = dosi === 0 ? escull(['llanca', 'redoble'], trucs, atzar) : escull(n >= 8 ? ['redoble', 'pica', 'creixent', 'tresets', ...(dosi === 2 ? ['enrere'] : [])] : ['pica', 'tresets', 'creixent'], trucs, atzar);
            const fets = [quin], tira = (t, plat = 'A') => { linia.push(...llanca({ plat, t, dura: 1, vol: A.vol, quant: AJUST.eco[dosi] })); fets.push('llanca'); };
            /** El crit d'A, i se'n va flotant. */
            const crida = t => { fa(t, 'A', 'bucle', { temps: 0 }); if (crit) fa(t, 'A', 'salta', { cop: crit.cop }); posa(t, 'A', { hp: 0, baix: 0, mig: A.mig }); tira(t); };
            const picaB = tocs => { fa(tocs[0], 'B', 'bucle', { temps: 0 }); posa(tocs[0], 'B', { baix: B.baix, mig: B.mig, alt: B.alt, hp: 0, eco: 0 }); linia.push(...pica({ plat: 'B', cop: kick, tocs, vol: B.vol })); fets.push('pica'); };
            if (quin === 'redoble') {
                const passos = n >= 8 ? [[-8, 2], [-6, 1], [-4, .5], [-3, .25], ...(dosi === 2 ? [[-2.5, .125]] : [])] : [[-4, 1], [-3, .5], [-2.5, .25]];
                for (const [t, temps] of passos) fa(t, 'A', 'bucle', { cop: seu - n, temps });
                mou(-n, 'A', 'hp', 0, .5, n - 2, 'exp');
                crida(-2);
                if (dosi) picaB([-1, -.5, -.25]);
            } else if (quin === 'pica') {
                mou(-n, 'A', 'hp', 0, .3, n - 2.05, 'exp'); crida(-2); picaB(dosi === 2 ? [-1, -.75, -.5, -.25] : [-1, -.5, -.25]);
            } else if (quin === 'llanca') { mou(-n, 'A', 'hp', 0, .3, n - 2.05, 'exp'); crida(-2); }
            else if (quin === 'enrere') {
                mou(-n, 'A', 'hp', 0, .3, n - 2.05, 'exp'); posa(-2, 'A', { hp: 0 });
                fa(-1.5, 'A', 'enrere', { dura: 1.4 }); posa(-.05, 'A', { vol: 0 });
            } else {                                      // creixent o tresets: el fader de B, a sobre del ritme d'A sense greus
                const d = quin === 'tresets' ? 2 : 4;
                mou(-n, 'A', 'hp', 0, .34, n - .5, 'exp'); posa(-1, 'A', { vol: 0 });
                posa(-d - .01, 'B', { baix: 0, hp: .25, eco: 0 });
                linia.push(...fader(quin, { t: -d, dura: d, plat: 'B', vol: B.vol }));
            }
            return fets;
        }

        /**
         * Capes: la base d'A amb la melodia de B, dialogant; després els bombos van d'una mà a l'altra, una ràfega de
         * fader, el remat, i B cau clavada. Setze compassos, o vuit. Neta, no hi ha cap truc: els bombos canvien de mans
         * i A segueix a sobre de B, sense greus, vuit compassos més, fins que s'esvaeix.
         */
        function capes(c) {
            const { S, E, de, des, ara, viu, fix, C, repos: { A, B }, k, xoc, dosi, trucs, atzar, pastis = true, calma = false } = c, meu = fix ?? (C.gota && C.gota.cop);
            if (meu === null || meu === undefined) return null;
            let T = ara ? 32 : 64, seu = tallDe(S, { des, ara, viu, abans: T, bombo: 3 });
            if (seu === null || canten(S.bombo, seu - T, seu) < .6) { T = 32; seu = tallDe(S, { des, ara, viu, abans: T, bombo: 3 }); }
            if (seu === null) return null;
            const base = canten(S.bombo, seu - T, seu), capa = capaDe(E, C, meu, T, k), CA = cues(de), o = escriu(), { linia, mou, posa, fa } = o;
            if (base < .6) return null;
            // Qui té la melodia, i qui només el ritme. Si no lliguen, d'A no en queden mitjos
            const guerra = Math.max(xoc, .8 * canten(S.mel, seu - T, seu) * capa.mel, canten(S.veu, seu - T, seu) > .35 && capa.veu > .35 ? 1 : 0), fons = A.mig * (.72 - .6 * guerra);
            const mig = -T / 2, raf = -T / 4, fi = -T / 8, trucsFets = [], net = !ara && seu + 32 < S.i1 && (atzar() < AJUST.net[pastis ? dosi : Math.max(0, dosi - 1)] || calma);
            if (calma && !net) return null;
            comenca(o, T, capa);
            posa(-T - .05, 'B', { baix: 0, hp: .3, mig: B.mig, alt: B.alt * .75 });
            mou(-T, null, 'creuat', 0, .5, 4); mou(-T, 'B', 'vol', 0, B.vol * .9, T / 8, 's');
            mou(-T, 'A', 'mig', undefined, fons, T / 8); mou(-T, 'A', 'vol', undefined, A.vol * .95, T / 8);
            mou(mig - 4, 'B', 'alt', undefined, B.alt, 4);
            // Els bombos, per torns; si B no en té, el d'A respira
            if (capa.bombo > .7) { posa(mig, 'B', { hp: 0 }); linia.push(...relleu({ t: mig, dura: T / 4, cada: T === 64 ? 4 : 2, A: A.baix, B: B.baix })); posa(raf, 'B', { baix: 0, hp: .3 }); posa(raf, 'A', { baix: A.baix }); trucsFets.push('relleu'); }
            else for (let t = mig + 7; t < raf; t += 8) { posa(t, 'A', { baix: 0 }); posa(t + 1, 'A', { baix: A.baix }); }
            const n = -fi;
            if (!net) {
                const quin = escull(xoc > .5 || guerra > .7 ? ['pingpong'] : ['pingpong', 'trossejat', 'contratemps'], trucs, atzar);
                if (quin === 'pingpong') {
                    posa(raf, 'A', { mig: A.mig }); posa(raf, 'B', { vol: B.vol, baix: B.baix, hp: 0 });
                    linia.push(...fader('pingpong', { t: raf, dura: n, amb: 'creuat', graella: n >= 8 && dosi === 1 ? 1 : .5 }));
                    posa(fi, null, { creuat: .5 });
                } else linia.push(...fader(quin, { t: raf, dura: n, plat: 'B', vol: B.vol, quin: Math.floor(atzar() * 3) }));
                trucsFets.push(quin);
            }
            const va = (C.gota ? C.gota.v : .6) * (.3 + .7 * base) * (.45 + .55 * capa.mel) * (1 - .55 * guerra) * (T === 64 ? 1 : .9), com = { rutina: 'capes', junts: true, linia, trucs: trucsFets, va, motiu: `la base d'A amb la melodia de B, ${T / 4} compassos` };
            if (net) {
                // Un cop de respir, i B cau amb els greus; d'A en queda el que B no té
                if (capa.volta) { fa(0, 'B', 'bucle', { temps: 0 }); fa(0, 'B', 'salta', { cop: meu }); }
                mou(-.6, 'A', 'baix', undefined, 0, .55); mou(-1, 'B', 'alt', undefined, B.alt, 1);
                posa(0, 'B', { vol: B.vol, baix: B.baix, hp: 0 });
                mou(0, 'A', 'mig', undefined, A.mig * (1 - .85 * guerra) * .8, 4); mou(0, 'A', 'hp', 0, .3, 8, 's');
                mou(16, 'A', 'vol', undefined, 0, 15, 's'); mou(16, null, 'creuat', .5, 1, 15.5);
                tallFrase(o, E, meu, B, dosi, atzar, trucsFets);
                fa(32, 'A', 'para');
                return { ...com, p: { seu, meu, llarg: 32, baix: 0, bucle: 0 }, fi: 32.25, trucs: [...trucsFets, 'net'] };
            }
            posa(fi, 'B', { vol: 0, baix: 0 }); mou(fi, 'A', 'mig', undefined, A.mig, 1);
            trucsFets.push(...remata(o, { n, seu, S, CA, C, meu, repos: c.repos, dosi, trucs, atzar }));
            cau(o, meu, B);
            return { ...com, p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, fi: 4.25, tensio: canten(S.veu, seu - 8, seu) < .3 };
        }

        /** Els greus de B se'n van els quatre cops d'abans de la frase que ve, i tornen a l'1. */
        function tallFrase({ posa }, E, meu, B, dosi, atzar, fets) {
            if (atzar() >= AJUST.tall[dosi] || canten(E.bombo, meu + 16, meu + 40) < .9) return;
            posa(28, 'B', { baix: 0 }); posa(31.98, 'B', { baix: B.baix });
            fets.push('tall');
        }

        /**
         * Respir: a final de frase se'n van els greus d'A i queda la melodia de B, que va cap a la seva caiguda; d'A només
         * un fons que s'esvaeix. I a l'1, tot. El bombo es troba a faltar just el que cal.
         */
        function respir(c) {
            const { S, E, des, ara, viu, fix, C, repos: { A, B }, k, xoc, dosi, atzar, pastis = true } = c;
            if (ara) return null;
            // On cau B després d'un respir seu (també a mitja cançó: del principi ja se'n pot prescindir), i quant dura, a
            // sorts entre el que aguanta: li cal la melodia de camí cap a la gota, i gairebé cap bombo
            const llocs = fix !== null ? [fix] : [...new Set([...(C.gota ? [C.gota.cop] : []), ...trossos(c.a).filter(t => t.cau).map(t => t.cop)])].filter(m => (pastis ? E.fi - m >= 288 : m <= E.i0 + 160)), pot = [], cos = canten(E.ple, E.i0, E.fi);
            for (const m of llocs) for (const [R, p] of AJUST.respir) {
                const quant = p * canten(E.mel, m - R * k, m - 4 * k) * (1 - .8 * canten(E.bombo, m - R * k, m - 8 * k)) * canten(E.bombo, m, m + 16);
                // Amb prou cos: un respir on no hi ha gairebé res no és un respir, és un forat
                let buit = 1;
                for (let q = m - R * k; q < m - 4; q += 8) buit = Math.min(buit, canten(E.ple, q, q + 8) / (cos || 1));
                if (m - (R + 16) * k >= E.i0 && quant > 1.5 && buit > AJUST.cos) pot.push({ R, m, p: quant });
            }
            if (!pot.length) return null;
            let q = atzar() * pot.reduce((n, x) => n + x.p, 0), x = pot[pot.length - 1];
            for (const y of pot) { q -= y.p; if (q < 0) { x = y; break; } }
            const meu = x.m;
            const { R } = x, T = R + 16, seu = tallDe(S, { des, ara, viu, abans: T, bombo: 0 });
            if (seu === null) return null;
            const base = canten(S.bombo, seu - T, seu - R), o = escriu(), { linia, mou, posa, fa } = o, fets = [];
            const guerra = Math.max(xoc, canten(S.veu, seu - R, seu - R / 2) > .35 && canten(E.veu, meu - R * k, meu) > .35 ? 1 : 0);
            comenca(o, T, { cop: meu - T * k, volta: 0 });
            posa(-T - .05, 'B', { baix: 0, hp: .3 });
            mou(-T, null, 'creuat', 0, .5, 8); mou(-T, 'B', 'vol', 0, B.vol, 15, 's');
            mou(-R - .5, 'A', 'baix', undefined, 0, .45); mou(-R, 'B', 'hp', .3, 0, 4);
            mou(-R, 'A', 'mig', undefined, A.mig * (1 - .8 * guerra) * .8, 4); mou(-R, 'A', 'hp', 0, .4, R / 2, 's');
            mou(-R, 'A', 'vol', undefined, 0, R / 2, 's'); mou(-R / 2, null, 'creuat', .5, 1, R / 4);
            fa(-R / 4, 'A', 'para');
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
            const fets = remata(o, { n: 4, seu, S, CA: cues(de), C, meu, repos: c.repos, dosi, trucs, atzar });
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
            if (base < .6) return null;
            comenca(o, T, { cop: meu, volta: 16 });
            posa(-T, null, { corba: 1, creuat: 0 }); posa(-T - .05, 'B', { vol: B.vol });
            // Quatre cops de la caiguda de B, i A torna de cop
            posa(-24, null, { creuat: 1 }); posa(-20, null, { creuat: 0 });
            posa(-16.05, 'B', { vol: 0, baix: 0, hp: .3 }); posa(-16, null, { corba: 0, creuat: .5 });
            posa(-16, 'A', { mig: A.mig * (.7 - .5 * xoc) });
            linia.push(...fader(quin, { t: -16, dura: 8, plat: 'B', vol: B.vol * .95, quin: Math.floor(atzar() * 3) }));
            mou(-8, 'A', 'mig', undefined, A.mig, 1);
            const fets = [quin, ...remata(o, { n: 8, seu, S, CA: cues(de), C, meu, repos: c.repos, dosi, trucs, atzar })];
            cau(o, meu, B);
            return { rutina: 'anada', p: { seu, meu, llarg: 0, baix: 0, bucle: 0 }, linia, fi: 4.25, junts: true, trucs: fets, tensio: canten(S.veu, seu - 8, seu) < .3,
                va: (C.gota ? C.gota.v : .5) * (.3 + .7 * base) * (1 - .5 * xoc) * (.6 + .4 * canten(E.mel, meu, meu + 16)), motiu: 'es veu la caiguda de B, es torna a A, i ara sí' };
        }
        return { respir, capes, resposta, anada };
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

    const LLARG = 38, SEP = [.96, 1.1];                   // quants temes, i entre quins límits es pot moure el tempo de cadascun
    const lim = (x, a, b) => Math.max(a, Math.min(b, x));
    /** Un número 0…1 per a cada cançó i cada llista: sempre el mateix, i així afegir-ne una no ho remena tot. */
    function sort(llavor, id) { let h = 2166136261; for (const c of llavor + '·' + id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return ((h ^ h >>> 15) >>> 0) / 4294967296; }

    /** Li va, a la firma? Bombo seguit, ritme clar, i prou de pressa perquè es pugui portar al seu pols. */
    function hiVa(x) {
        if (!x.b || !(x.c >= .3) || !(x.s >= 90 && x.s <= 900)) return false;
        const b = x.b < 100 ? x.b * 2 : x.b;
        if (['makina', 'trance'].includes(x.genere)) return b >= 130 && b <= 190;       // dit a mà
        return !['pop', 'rock', 'disco'].includes(x.genere) && x.p > .36 && b >= 133 && b <= 190;
    }

    /**
     * La sessió: [{ ...canço, tempo }]. `xs`: [{ id, titol, sub, genere (si l'han dit a mà), ...el que se n'ha sentit }].
     * `llavor`: quina llista. `abans`: els ids de les darreres, perquè no surtin sempre les mateixes.
     */
    function llista(xs, { llavor = 1, abans = [], llarg = LLARG } = {}) {
        const bons = [];
        for (const x of xs) if (hiVa(x)) {
            const seu = delSeuGust(x.titol, x.sub), b = x.b < 100 ? x.b * 2 : x.b, vist = abans.reduce((n, l, i) => n + (l.includes(x.id) ? .55 / (i + 1) : 0), 0);
            bons.push({ ...x, b, dau: sort(llavor, x.id), nota: .9 * lim((b - 134) / 22, 0, 1) + .25 * (x.p || 0) + .3 * (x.e || 0) + (seu ? 1.1 : SEUS.test(mots(x.titol + ' ' + (x.sub || '')).join(' ')) ? .6 : 0) + 1.1 * sort(llavor, x.id) - vist });
        }
        bons.sort((a, b) => b.nota - a.nota);
        const tria = [], noms = [];
        for (const x of bons) { if (tria.length >= llarg) break; const w = Sessio.paraules(x.titol); if (noms.some(n => Sessio.mateixTema(n, w))) continue; tria.push(x); noms.push(w); }
        // L'ordre: de menys a més, amb una mica d'atzar
        const clau = x => (x.b - 134) / 34 + (x.dau - .5) * .16;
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
        // El pols de cadascuna: puja fins al de la sessió, sense estirar cap tema més del compte ni tornar enrere
        const dalt = tria.map(x => Math.min(TEMPO, x.b * SEP[1]));
        for (let i = n - 2; i >= 0; i--) dalt[i] = Math.min(dalt[i], dalt[i + 1]);
        const fi = n ? dalt[n - 1] : 0;
        // Es comença a prop d'on són els primers: estirar-los tots del tot, sense que calgui, només els gasta
        const peu = n ? Math.min(150, tria[0].b * 1.06) : 0;
        let ara = 0;
        return tria.map((x, i) => {
            const vol = peu + (fi - peu) * Math.min(1, 1.25 * i / Math.max(1, n - 1));
            const t = i ? lim(Math.max(vol, x.b * SEP[0]), ara, Math.min(dalt[i], ara * 1.025)) : lim(vol, x.b * SEP[0], dalt[0]);
            ara = t;
            const { nota, dau, ...net } = x;
            return { ...net, tempo: Math.round(t * 100) / 100 };
        });
    }

    /** Si unes cançons, juntes, demanen aquesta manera de punxar: almenys tres que hi van, i són la majoria. */
    const esSeva = xs => { const n = xs.filter(hiVa).length; return n >= 3 && n >= xs.length * .6; };

    /** `ids` a partir de `sona`: les que vénen, i després les que havien quedat enrere. Les que no hi són, al final. */
    function apartir(ids, xs, sona, falla = () => false) {
        const lloc = new Map(ids.map((id, i) => [id, i])), n = ids.length, on = lloc.has(sona) ? lloc.get(sona) : 0;
        const pes = c => (lloc.has(c.id) ? (lloc.get(c.id) - on + n) % n : n + (falla(c.id) ? 1 : 0));
        return [...xs].sort((a, b) => pes(a) - pes(b));
    }

    const api = { TEMPO, GUST, delSeuGust, hiVa, esSeva, llista, apartir, DOSIS, AJUST, perfil, dosifica, escull, rutines };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJPastis = api;
})(typeof window !== 'undefined' ? window : globalThis);
