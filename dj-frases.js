/*
 * DJ, LES FRASES — que ningú no es quedi amb la paraula a la boca
 *
 * Aquí se sap on comença i on s'acaba cada frase cantada, i s'escolta una mescla abans que soni: què se sent de cada
 * cançó a cada moment, i si amb allò es talla algú a mitja frase, s'hi entra quan ja l'ha començada, o canten totes dues.
 */
(function (root) {
    'use strict';
    const Ritme = root.DJRitme || (typeof require !== 'undefined' ? require('./dj-ritme.js') : null);
    const lim = (x, a, b) => Math.max(a, Math.min(b, x));

    // ---- Per ajustar d'oïda
    const AJUST = {
        canta: .5, calla: .35,                            // a partir d'on hi ha algú cantant, i per sota de què ja no
        respira: 1,                                       // cops: agafar aire no és acabar la frase
        curta: .75, llarga: 12,                           // menys no és una frase; i més, s'hi busca on respira
        marge: .5,                                        // el que l'oïda perdona a cada punta, que la veu tampoc no se sap al mil·lisegon
        sent: .3,                                         // per sota d'aquest guany, una veu ja no se segueix
        pas: .25,
        anacrusi: 4,                                      // cops d'abans de caure que B pot obrir la boca, si la seva frase ja hi comença
        lleig: 2.2, junts: .4, tapat: .012,               // el que resta una frase trencada, un cop de dues veus alhora, i un cop amb els mitjos tancats
    };

    /** Les frases d'una cançó, en cops: [{ cop, fi, v }], `v`, com de segur és que algú canta, 0…1. Buit, si no se sap. */
    const SABUDES = new WeakMap();                       // la graella d'una cançó es pot tocar a mà: llavors es tornen a comptar
    function frases(x) {
        const ja = x.veu && x.veu.veu && SABUDES.get(x.veu.veu);
        if (ja && ja.mapa === x.mapa) return ja.surt;
        const w = x.veu && x.veu.veu && x.veu.veu.length && x.mapa && x.mapa.length ? x.veu : null, surt = [];
        if (w) {
            const V = w.veu, n = V.length, cop = i => Ritme.copDe(x.mapa, i * w.pas), a = 100 * AJUST.canta, z = 100 * AJUST.calla, trams = [];
            for (let i = 0; i < n; i++) if (V[i] >= a) {
                let f = i + 1;
                while (f < n && V[f] >= z) f++;
                const u = trams[trams.length - 1];
                if (u && cop(i) - cop(u[1]) <= AJUST.respira) u[1] = f; else trams.push([i, f]);
                i = f;
            }
            for (const [i, f] of trams) if (cop(f) - cop(i) >= AJUST.curta) for (const [p, q] of parteix(V, i, f, cop)) {
                let t = 0; for (let k = p; k < q; k++) t += V[k];
                surt.push({ cop: cop(p), fi: cop(q), v: t / (q - p) / 100 });
            }
        }
        if (w) SABUDES.set(w.veu, { mapa: x.mapa, surt });
        return surt;
    }
    /** Una tirada massa llarga per a uns pulmons: es parteix on la veu afluixa de debò, si és que ho fa. */
    function parteix(V, i, f, cop) {
        if (cop(f) - cop(i) <= AJUST.llarga) return [[i, f]];
        const per = (f - i) / (cop(f) - cop(i)), vora = Math.round(2 * per);
        let on = -1, bo = .72;
        for (let k = i + vora; k < f - vora; k++) {
            let e = 0, d = 0;
            for (let j = k - vora; j < k; j++) e = Math.max(e, V[j]);
            for (let j = k + 1; j <= k + vora; j++) d = Math.max(d, V[j]);
            const q = V[k] / Math.max(1, Math.min(e, d));
            if (q < bo) { bo = q; on = k; }
        }
        return on < 0 ? [[i, f]] : [...parteix(V, i, on, cop), ...parteix(V, on, f, cop)];
    }

    /** La frase que hi ha a un cop, o -1. */
    function quina(fs, c) {
        let a = 0, b = fs.length - 1;
        while (a <= b) { const m = (a + b) >> 1; if (fs[m].fi <= c) a = m + 1; else if (fs[m].cop > c) b = m - 1; else return m; }
        return -1;
    }
    /** Com de lleig és tallar aquí una cançó, 0…1: gens entre frases, molt al mig d'una. */
    function tall(fs, c) {
        const f = fs[quina(fs, c)];
        return f ? f.v * lim(Math.min(c - f.cop, f.fi - c) - AJUST.marge, 0, 1) : 0;
    }

    // ---- Escoltar una mescla escrita
    // El que queda d'una veu amb els mitjos a v. El mando és una campana a 1000 Hz, i una veu va de 700 a 3000: pels costats s'escapa.
    // CAMPANA: quina part de la baixada, en dB, arriba a 700, 900, 1300, 2000 i 3000 Hz. REPLA: el mateix dels aguts, que tallen a 3500 i
    // també s'enduen la part de dalt de la veu: mitjos i aguts avall alhora ja no la deixen sentir
    const CAMPANA = [.7, .96, .8, .48, .32], REPLA = [0, .01, .02, .12, .37], avall = v => Math.pow(Math.max(0, 1 - v * 2), 1.4);
    const eq = (v, alt = .5) => (v < .01 ? 0 : Math.sqrt(CAMPANA.reduce((n, q, i) => n + Math.pow(10, -3 * (q * avall(v) + REPLA[i] * avall(alt))), 0) / CAMPANA.length));
    const passaAlt = a => (a < .04 ? 1 : 1 / Math.sqrt(1 + (20 * Math.pow(350, a) / 900) ** 4)), passaBaix = a => (a < .04 ? 1 : 1 / Math.sqrt(1 + (900 / (18000 * Math.pow(.005, a))) ** 4));
    const creua = (x, corba) => { const n = corba > .5 ? 16 : 2, g = y => Math.sin(Math.min(1, n * y) * Math.PI / 2); return [g(1 - x), g(x)]; };
    const CORBES = { s: x => x * x * (3 - 2 * x), exp: x => x * x };
    const VEU = new Set(['vol', 'mig', 'alt', 'hp', 'lp']), COMPTEN = new Set([...VEU, 'entra', 'salta', 'bucle', 'scratch', 'enrere', 'para']);

    /**
     * Escolta la línia. `x`: { linia, fi, p }, el que torna una rutina; `de` i `a`: els plats; `k`: cops de B per cada un de la línia; `repos`.
     * Torna { entra, surt, alhora, on }: quantes frases s'agafen començades i quantes es deixen a mitges, pesades; els cops que canten totes
     * dues; i on passa cada cosa, [{ t, mena, plat, v, frase }].
     */
    function escolta(x, { de, a, k = 1, repos, x0 = 0 }) {
        const F = [frases(de), frases(a)], buit = { entra: 0, surt: 0, alhora: 0, on: [] };
        if (!F[0].length && !F[1].length) return buit;
        const evs = x.linia.filter(e => e.plat === null ? e.fes === 'creuat' || e.fes === 'corba' : (e.plat === 'A' || e.plat === 'B') && COMPTEN.has(e.fes)).map((e, i) => ({ e, i })).sort((p, q) => p.e.t - q.e.t || p.i - q.i).map(q => q.e);
        const des = Math.min(0, evs.length ? evs[0].t : 0) - 1, fins = x.fi + 4, D = AJUST.pas;
        const plat = [0, 1].map(d => { const r = repos ? repos[d ? 'B' : 'A'] : {}; return { m: { vol: 1, mig: .5, alt: .5, hp: 0, lp: 0, ...r }, r: { mig: (r && r.mig) || .5, alt: (r && r.alt) || .5, vol: (r && r.vol) || 1 }, pos: d ? 0 : x.p.seu + des, toca: !d, k: d ? k : 1, volta: null, f: d ? -1 : quina(F[0], x.p.seu + des), g: d ? 0 : 1, fort: des }; });
        const taula = { creuat: x0, corba: 0 }, rampes = new Map(), fets = new Map(), on = [], trams = [], obert = [null, null];
        let i = 0, alhora = 0;
        const apunta = (t, mena, d, f, v) => { if (v < .05) return; const clau = mena + d + '.' + f, ja = fets.get(clau); if (ja) { if (v > ja.v) ja.v = v; return; } const y = { t, mena, plat: d ? 'B' : 'A', v, frase: F[d][f] }; fets.set(clau, y); on.push(y); };
        for (let t = des; t <= fins; t += D) {
            for (const [q, r] of rampes) { const u = lim((t - r.t) / r.dura, 0, 1); r.o[q.split('.')[1]] = r.de + (r.fins - r.de) * (CORBES[r.corba] || (y => y))(u); if (u >= 1) rampes.delete(q); }
            const salta = [false, false];
            while (i < evs.length && evs[i].t <= t + 1e-6) {
                const e = evs[i++], d = e.plat === 'B' ? 1 : 0, p = plat[d], tard = t - e.t;
                if (e.plat === null || VEU.has(e.fes)) {
                    const o = e.plat === null ? taula : p.m, q = (e.plat === null ? 'T' : d) + '.' + e.fes;
                    rampes.delete(q);
                    if (e.dura) rampes.set(q, { o, t: e.t, de: e.de ?? o[e.fes], fins: e.fins, dura: e.dura, corba: e.corba });
                    else o[e.fes] = e.val ?? e.fins;
                } else if (e.fes === 'entra') { p.toca = true; p.volta = null; p.pos = e.cop + tard * p.k; salta[d] = true; }
                else if (e.fes === 'salta') { p.pos = e.cop + tard * p.k; p.volta = null; p.mans = false; salta[d] = true; }
                else if (e.fes === 'bucle') {
                    if (!e.temps) p.volta = null;
                    else { const c = e.cop ?? p.pos; p.volta = [c, e.temps]; if (p.pos < c - 1e-6 || p.pos >= c + e.temps) { p.pos = c + tard * p.k % e.temps; salta[d] = true; } }
                } else if (e.fes === 'scratch') p.mans = true;
                else if (e.fes === 'enrere' || e.fes === 'para') p.toca = false;
            }
            const G = creua(taula.creuat, taula.corba), canta = [0, 0];
            for (const d of [0, 1]) {
                const p = plat[d], g = !p.toca || p.mans ? 0 : (p.m.vol / p.r.vol) ** 2 * G[d] * Math.min(1, eq(p.m.mig, p.m.alt) / eq(p.r.mig, p.r.alt)) * passaAlt(p.m.hp) * passaBaix(p.m.lp), sona = g >= AJUST.sent, sonava = p.g >= AJUST.sent, c = p.pos, ant = p.ant ?? c;
                if (F[d].length) {
                    // La que se sentia i ja no, o ha saltat a un altre lloc: a mitja frase?
                    if (sonava && (!sona || salta[d]) && p.f >= 0) apunta(t, 'surt', d, p.f, tall(F[d], ant) * (sona ? 1 : lim(1.15 - (t - p.fort) / 16, .35, 1)));
                    p.f = sona ? quina(F[d], c) : -1;
                    if (sona && (!sonava || salta[d]) && p.f >= 0) { p.nova = { f: p.f, v: tall(F[d], c), t }; apunta(t, 'entra', d, p.f, p.nova.v); }
                    if (p.f >= 0) canta[d] = F[d][p.f].v * Math.min(1, g / .6);
                }
                if (g > .7) p.fort = t;
                p.g = g; p.ant = c;
                if (p.toca) { p.pos += D * p.k; if (p.volta && p.pos >= p.volta[0] + p.volta[1] - 1e-6) {
                    // Repetir un tros de frase també és tallar-la; i un repic de menys d'un cop ja no diu cap paraula
                    if (sona && p.volta[1] >= 1 && p.f >= 0) apunta(t + D, 'surt', d, p.f, tall(F[d], p.volta[0] + p.volta[1]));
                    p.pos -= p.volta[1];
                } }
            }
            if (canta[0] && canta[1]) alhora += D * Math.min(canta[0], canta[1]);
            // Quina frase passa per sota de l'agulla, se senti o no, i com de fort hi sona l'altra
            for (const d of [0, 1]) {
                const p = plat[d], f = p.toca && F[d].length ? quina(F[d], p.ant) : -1, o = obert[d], altra = plat[1 - d].g;
                if (o && (f !== o.f || salta[d])) { trams.push(o); obert[d] = null; }
                if (f < 0) continue;
                const y = obert[d] || (obert[d] = { d, f, t0: t, t1: t, altra: 9, sona: 0, junts: 0, cop: p.ant });
                y.t1 = t + D; y.altra = Math.min(y.altra, altra); y.sona = Math.max(y.sona, p.g); if (canta[0] && canta[1]) y.junts += D;
            }
        }
        const suma = m => on.reduce((n, y) => n + (y.mena === m ? y.v : 0), 0);
        return { entra: suma('entra'), surt: suma('surt'), alhora, on, trams: [...trams, ...obert.filter(Boolean)] };
    }
    // ---- Si els tons lliguen allà on es troben. El de tota la cançó és una mitjana: hi ha trossos que se'n van a una altra banda
    // bloc: cada quants cops es torna a mirar; xoca: a partir de quina fricció ja no es pot sentir més malament; frega: el que
    // molesten dues notes que sonen alhora, segons a quants semitons són: a un, molt; a dos, una mica; el tríton, mig
    const TONS = { bloc: 16, minim: 4, xoca: .01, frega: [0, 1, .3, 0, 0, 0, .5, 0, 0, 0, .3, 1] };
    /** Les notes que sonen a `x` a un cop, sumades a `on`. Torna si n'hi ha. */
    function sumaNotes(x, cop, on) {
        const w = x.veu.notes, c = 12 * Math.floor(Ritme.segonsDe(x.mapa, cop) / w.pas);
        if (!(c >= 0 && c + 12 <= w.n.length)) return;
        for (let i = 0; i < 12; i++) on[i] += w.n[c + i];
    }
    /**
     * Quant grinyolen dos grapats de notes, 0…1, si el segon sona `puja` semitons amunt; null, si no n'hi ha prou. Dues cançons plenes de
     * notes freguen sempre una mica: el que compta és si ho fan més que en qualsevol dels altres onze tons (d'AutoMashUpper, Davies 2014).
     */
    function grinyolen(a, b, puja) {
        const ma = a.reduce((p, q) => p + q, 0), mb = b.reduce((p, q) => p + q, 0), baix = Math.floor(puja), r = puja - baix;
        if (!(ma > 12 && mb > 12)) return null;
        const f = Array.from({ length: 12 }, (_, s) => { let v = 0; for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) v += a[i] * b[j] * TONS.frega[(j + s - i + 12) % 12]; return v / ma / mb; });
        const a_ = n => f[((n % 12) + 12) % 12], fora = Math.max(0, Math.abs(puja - Math.round(puja)) - .3);   // a mig camí de dos tons, desafina sempre
        return lim(((1 - r) * a_(baix) + r * a_(baix + 1) - f.reduce((p, q) => p + q, 0) / 12) / TONS.xoca, 0, 1 - 2 * fora) + 2 * fora;
    }

    const teNotes = x => Boolean(x.veu && x.veu.notes && x.veu.notes.n.length && x.mapa && x.mapa.length);

    // Un bombo solt cada compàs marca el temps, però no fa ballar: n'hi ha d'haver un altre a tocar
    const ferm = (m, c) => m.bombo(c) > 0 && [-2, -1, 1, 2].some(i => m.bombo(c + i) > 0);

    /**
     * Sobre què s'aguanta: una sala balla amb el bombo, i una mescla pot perdre'l quatre compassos per agafar aire, però no deu.
     * `c`: el de cuida, amb `S` i `E`, mira() de cada cançó, i `xoc`, 0…1, el dels tons de tota la cançó; amb `puja`, quants semitons sona B
     * per sobre d'A, es mira també quines notes hi ha a cada tros. Torna, en cops: `buit`, el tram més llarg sense bombo d'abans de
     * caure; `despres`, el de després; `nues`, el tram sense bombo on canta l'una i després l'altra; `pelada`, el que canta algú sense res
     * a sota; `xoquen`, els que se senten totes dues i els tons no lliguen; i `lleig`, el que tot plegat resta.
     */
    const FONS = { des: -40, fins: 32, pas: .5, buit: 16, despres: 6, nues: 2, pelada: 8, xoquen: 4, tons: .3, juntes: .04, pesa: { buit: .3, despres: .3, nues: 3, pelada: .5, xoquen: .15 } };
    function fonament(x, { S, E, de, a, k = 1, repos, x0 = 0, xoc = 0, puja = null }) {
        const D = FONS.pas, des = Math.max(FONS.des, S.i0 - x.p.seu), F = [frases(de), frases(a)], M = [S, E], R = [repos.A, repos.B];
        const V = ['A', 'B'].map((pl, d) => Object.fromEntries([['vol', 1], ['baix', .5], ['mig', .5], ['alt', .5], ['hp', 0]].map(([q, b]) => [q, valors(x.linia, pl, q, R[d][q] ?? b)]))), creuat = valors(x.linia, null, 'creuat', x0);
        const evs = x.linia.filter(e => (e.plat === 'A' || e.plat === 'B') && ['entra', 'salta', 'bucle', 'enrere', 'para'].includes(e.fes)).sort((p, q) => p.t - q.t);
        const plat = [{ pos: x.p.seu + des, toca: true, k: 1, volta: null }, { pos: 0, toca: false, k, volta: null }], caixa = valors(x.linia, null, 'caixa', 0), surt = { buit: 0, despres: 0, nues: 0, pelada: 0, xoquen: 0 };
        const notes = puja !== null && teNotes(de) && teNotes(a), junts = notes ? puja + a.veu.notes.afina - de.veu.notes.afina : 0;
        let i = 0, sense = 0, tram = [0, 0], bloc = [new Float64Array(12), new Float64Array(12)], cops = 0, pes = 0;
        // Un tros on se senten totes dues ja està: si hi grinyolen, compta
        const tanca = () => {
            const q = notes ? (cops >= TONS.minim ? grinyolen(...bloc, junts) : 0) : null;
            if (q !== null) { surt.xoquen += cops * q; pes += cops * q; } else if (xoc > FONS.tons) { surt.xoquen += cops; pes += cops * Math.min(1, 2 * xoc); }
            if (notes) bloc = [new Float64Array(12), new Float64Array(12)];
            cops = 0;
        };
        for (let t = des; t < FONS.fins; t += D) {
            while (i < evs.length && evs[i].t <= t + 1e-6) {
                const e = evs[i++], p = plat[e.plat === 'B' ? 1 : 0], tard = Math.max(0, t - e.t) * p.k;
                if (e.fes === 'entra' || e.fes === 'salta') { if (e.fes === 'entra') p.toca = true; p.volta = null; p.pos = e.cop + tard; }
                else if (e.fes === 'bucle') { if (!e.temps) p.volta = null; else { const c = e.cop ?? p.pos; p.volta = [c, e.temps]; if (p.pos < c - 1e-6 || p.pos >= c + e.temps) p.pos = c; } }
                else p.toca = false;
            }
            const G = creua(creuat.a(t), 0);
            let bombo = false;
            const canta = [0, 0], mel = [0, 0], baix = [0, 0], sona = [0, 0];
            plat.forEach((p, d) => {
                const v = V[d], hp = v.hp.a(t), g = p.toca && !(d === 0 && t > x.fi) ? (v.vol.a(t) / (R[d].vol || 1)) ** 2 * (t > x.fi ? 1 : G[d]) : 0, c = Math.floor(p.pos + 1e-3);
                const dalt = g * eq(v.mig.a(t), v.alt.a(t)) * passaAlt(hp); sona[d] = Math.max(dalt, v.baix.a(t) > .2 && hp < .32 ? g : 0);
                if (g > AJUST.sent && v.baix.a(t) > .2 && hp < .32) { baix[d] = M[d].ple(c) > .15 ? 1 : 0; bombo = bombo || ferm(M[d], c); }
                if (dalt > AJUST.sent) { canta[d] = quina(F[d], p.pos) >= 0 ? 1 : 0; mel[d] = Math.max(canta[d], M[d].mel(c) > .5 ? 1 : 0); }
            });
            // Amb les notes a la mà, tot el que se sent de l'una i de l'altra hi compta; sense, només quan hi ha melodia pel mig
            if (notes ? Math.min(...sona) > FONS.juntes : (mel[0] && (mel[1] || baix[1])) || (mel[1] && baix[0])) {
                if (notes) { sumaNotes(de, plat[0].pos, bloc[0]); sumaNotes(a, plat[1].pos, bloc[1]); }
                cops += D; if (cops >= TONS.bloc) tanca();
            }
            for (const p of plat) if (p.toca) { p.pos += D * p.k; if (p.volta && p.pos >= p.volta[0] + p.volta[1] - 1e-6) p.pos -= p.volta[1]; }
            if (Math.abs(t) < 1e-6) sense = 0;
            sense = bombo ? 0 : sense + D;
            const on = t < 0 ? 'buit' : 'despres'; surt[on] = Math.max(surt[on], sense);
            if (!bombo && (canta[0] || canta[1]) && caixa.a(t) < .15) surt.pelada += D;
            if (bombo) tram = [0, 0, 0]; else { tram = [tram[0] + canta[0] * D, tram[1] + canta[1] * D, (tram[2] || 0) + D]; if (tram[0] >= FONS.nues && tram[1] >= FONS.nues) surt.nues = Math.max(surt.nues, tram[2]); }
        }
        tanca();
        const w = FONS.pesa, mes = q => Math.max(0, surt[q] - FONS[q]);
        return { ...surt, lleig: w.buit * mes('buit') + w.despres * mes('despres') + (surt.nues ? w.nues : 0) + w.pelada * mes('pelada') + w.xoquen * mes('xoquen') * (surt.xoquen ? pes / surt.xoquen : 0) };
    }
    const lletja = v => AJUST.lleig * (v.entra + v.surt) + AJUST.junts * Math.max(0, v.alhora - .5);

    // ---- Arreglar-la
    /** El que val un mando a cada moment de la línia: (t) => valor. */
    function valors(linia, plat, fes, base) {
        const xs = linia.filter(e => e.plat === plat && e.fes === fes).map((e, i) => ({ e, i })).sort((p, q) => p.e.t - q.e.t || p.i - q.i).map(q => ({ ...q.e }));
        const val = (i, t) => { if (i < 0) return base; const e = xs[i]; return e.dura ? e.de + (e.fins - e.de) * (CORBES[e.corba] || (y => y))(lim((t - e.t) / e.dura, 0, 1)) : e.val ?? e.fins; };
        xs.forEach((e, i) => { if (e.dura && e.de === undefined) e.de = val(i - 1, e.t); });
        const darrer = t => { let i = -1; while (i + 1 < xs.length && xs[i + 1].t <= t + 1e-9) i++; return i; };
        return { a: t => val(darrer(t), t), queda: t => { const e = xs[darrer(t)]; return e && e.dura && e.t + e.dura > t + 1e-6 ? { fins: e.fins, dura: e.t + e.dura - t } : null; } };
    }
    /** Amb els mitjos tancats entre dos moments: la música hi segueix, i qui canta, no. Després, on eren. */
    function tapa(linia, plat, t0, t1, base) {
        const v = valors(linia, plat, 'mig', base), R = .25, z = t1 + R, surt = linia.filter(e => !(e.plat === plat && e.fes === 'mig' && e.t > t0 - R - 1e-9 && e.t <= z + 1e-9)), q = v.queda(z);
        // Una rampa que ve d'abans s'atura aquí amb la nova
        surt.push({ t: t0 - R, plat, fes: 'mig', de: v.a(t0 - R), fins: 0, dura: R, corba: 'lineal' }, { t: t1, plat, fes: 'mig', de: 0, fins: v.a(z), dura: R, corba: 'lineal' });
        if (q) surt.push({ t: z, plat, fes: 'mig', de: v.a(z), fins: q.fins, dura: q.dura, corba: 'lineal' });
        return surt;
    }
    /**
     * B cau a l'1, però la seva frase comença abans: una anacrusi. Se la deixa començar, prima i sense greus, mentre A acaba. Només
     * si B encara no feia res i A calla.
     */
    function alca(x, y, c) {
        const { k, repos, a } = c, f = y.frase, abans = (x.p.meu - f.cop) / k + .25, B = repos.B, linia = x.linia;
        if (abans > AJUST.anacrusi + .25 || abans < .3) return null;
        const t0 = -abans, vol = valors(linia, 'B', 'vol', B.vol), creuat = valors(linia, null, 'creuat', c.x0 || 0);
        // Callada fins a l'1, i sense cap feina entremig
        for (let t = t0; t < -.1; t += .25) if (vol.a(t) * creua(creuat.a(t), 0)[1] > .05) return null;
        const reposa = { vol: 0, hp: 0, baix: 0 }, surt = linia.filter(e => !(e.plat === 'B' && e.fes in reposa && e.t >= t0 - .05 && e.t < -.01));
        for (const q in reposa) reposa[q] = valors(linia, 'B', q, B[q] ?? 0).a(0);
        const entra = linia.filter(e => e.plat === 'B' && e.fes === 'entra').sort((p, q) => p.t - q.t)[0];
        if (!entra || linia.some(e => e.plat === 'B' && e !== entra && ['bucle', 'salta', 'scratch', 'entra'].includes(e.fes) && e.t > t0 - .3 && e.t < -.05)) return null;
        const cop = x.p.meu + (t0 - .25) * k;
        if (entra.t > t0 - .25) { surt.splice(surt.indexOf(entra), 1); surt.push({ ...entra, t: t0 - .25, cop }); }
        else surt.push({ t: t0 - .25, plat: 'B', fes: 'bucle', temps: 0 }, { t: t0 - .25, plat: 'B', fes: 'salta', cop });
        const posa = (t, plat, fes, val) => surt.push({ t, plat, fes, val });
        posa(t0 - .3, 'B', 'vol', 0); posa(t0 - .2, 'B', 'baix', 0); posa(t0 - .2, 'B', 'hp', .3); posa(t0, 'B', 'vol', B.vol * .9);
        if (creuat.a(t0) < .5) posa(t0 - .1, null, 'creuat', .5);
        for (const q in reposa) if (!surt.some(e => e.plat === 'B' && e.fes === q && Math.abs(e.t) < .01)) posa(0, 'B', q, reposa[q]);
        return { ...x, linia: surt };
    }

    /** El mateix, però B ja sona, donant voltes en un bucle: el deixa anar quan la frase comença, i a l'1 és al lloc de sempre. */
    function solta(x, y, c) {
        const { k, repos } = c, f = y.frase, abans = (x.p.meu - f.cop) / k + .25, t0 = -abans, linia = x.linia, B = repos.B, seves = linia.filter(e => e.plat === 'B' && ['bucle', 'salta', 'scratch', 'entra', 'enrere', 'para'].includes(e.fes));
        if (abans > AJUST.anacrusi + .25 || abans < .3 || seves.some(e => e.t > t0 - .3 && e.t < -.05)) return null;
        const salta = seves.find(e => e.fes === 'salta' && Math.abs(e.t) < .01 && Math.abs(e.cop - x.p.meu) < .01), bucle = seves.find(e => e.fes === 'bucle' && !e.temps && Math.abs(e.t) < .01);
        if (!salta || !bucle) return null;
        const t = t0 - .25, mig = valors(linia, 'B', 'mig', B.mig).a(0), surt = linia.map(e => (e === salta ? { ...e, t, cop: x.p.meu + t * k } : e === bucle ? { ...e, t } : e)).filter(e => !(e.plat === 'B' && e.fes === 'mig' && e.t >= t && e.t < 0));
        surt.push({ t: t0, plat: 'B', fes: 'mig', val: mig });
        return { ...x, linia: surt };
    }

    /** B entra a poc a poc i la seva frase ja corre: el fader s'obre quan la frase comença, i no quan ja va per la meitat. */
    function obre(x, y, t0) {
        const linia = [...x.linia];
        let fet = false;
        for (const [plat, fes] of [['B', 'vol'], [null, 'creuat']]) for (let i = 0; i < linia.length; i++) {
            const e = linia[i];
            if (e.plat !== plat || e.fes !== fes || !e.dura || e.t > y.t || e.t + e.dura < t0 - .1 || !(e.fins > (e.de ?? 0))) continue;
            linia[i] = { t: Math.min(e.t, t0 - .05), plat, fes, val: e.fins }; fet = true;
        }
        return fet ? { ...x, linia } : null;
    }

    /**
     * Escolta la mescla que ha escrit una rutina i l'arregla: qui entraria a mitja frase espera la següent; de la que se'n va, l'última
     * frase que se sent és una de sencera; si cantarien totes dues, una calla; i si la de B comença una mica abans de l'1, se la deixa
     * començar. `c`: { de, a, k, repos, x0 }. Torna { x, lleig, v }: la mescla, el que encara té de lleig, i el que se n'ha sentit.
     */
    function cuida(x, c) {
        const mana = x.rutina === 'blend' ? x.p.baix : x.rutina === 'flota' ? x.p.llarg : x.p.cau !== undefined ? (x.p.cau - x.p.meu) / c.k : 0;       // des d'on la que mana és B
        let v = escolta(x, c), nota = lletja(v), tapats = 0;
        if (nota < .1) return { x, lleig: nota, v };
        const prova = (y, mes = 0) => { if (!y) return false; const w = escolta(y, c), n = lletja(w); if (n + AJUST.tapat * mes > nota - .05) return false; x = y; v = w; nota = n; tapats += mes; return true; };
        const baixa = v.on.find(y => y.mena === 'entra' && y.plat === 'B' && Math.abs(y.t) < .3);
        if (baixa && mana === 0 && !prova(alca(x, baixa, c))) prova(solta(x, baixa, c));
        const F = [frases(c.de), frases(c.a)];
        for (const y of v.on.filter(y => y.mena === 'entra' && y.plat === 'B' && y.v > .1 && y.t < mana)) {
            const t = v.trams.find(t => t.d === 1 && F[1][t.f] === y.frase && t.t0 <= y.t && t.t1 > y.t);
            if (t && y.t - t.t0 <= 8 && tall(F[1], t.cop) < .1) prova(obre(x, y, t.t0));
        }
        const mig = [c.repos.A.mig, c.repos.B.mig], calla = d => t => t.d === d && (d ? t.t1 <= mana + .3 && t.altra >= .3 : (t.t0 >= mana - .3 || t.altra >= .45));
        for (let volta = 0; volta < 3 && nota >= .1; volta++) {
            const dolents = new Set(v.on.filter(y => y.v > .1).map(y => (y.plat === 'B' ? 1 : 0) + '.' + y.frase.cop));
            const clau = t => t.d + '.' + F[t.d][t.f].cop, junts = v.trams.filter(t => t.junts > .4);
            let fet = false;
            for (const d of [1, 0]) {
                const ts = v.trams.filter(t => calla(d)(t) && t.sona >= AJUST.sent && (dolents.has(clau(t)) || junts.includes(t)));
                if (!ts.length) continue;
                let l = x.linia, cops = 0;
                for (const t of ts) { l = tapa(l, d ? 'B' : 'A', t.t0, t.t1, mig[d]); cops += t.t1 - t.t0; }
                if (prova({ ...x, linia: l }, cops)) { fet = true; break; }
                // Totes de cop no ha anat bé: d'una en una
                for (const t of ts.length > 1 ? ts : []) if (prova({ ...x, linia: tapa(x.linia, d ? 'B' : 'A', t.t0, t.t1, mig[d]) }, t.t1 - t.t0)) { fet = true; break; }
                if (fet) break;
            }
            if (!fet) break;
        }
        return { x, lleig: nota + AJUST.tapat * tapats, v };
    }

    const api = { AJUST, eq, frases, quina, tall, escolta, cuida, fonament, tapa, valors };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJFrases = api;
})(typeof window !== 'undefined' ? window : globalThis);
