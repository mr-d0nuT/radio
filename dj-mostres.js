/*
 * DJ, LES MOSTRES — trossos d'una cançó que sonen dins d'una altra
 *
 * Un DJ que se sap els discos de memòria hi porta marcat el millor de cadascun: aquella frase cantada gairebé sola,
 * la sirena d'abans de la caiguda, la melodia que tothom reconeix. Aquí es busquen, es retallen a compàs i es guarden
 * en un sac; dj-moments.js diu on van, i el tercer plat del nucli les toca a sobre de la que sona, a tempo i al seu to.
 */
(function (root) {
    'use strict';
    const Ritme = root.DJRitme || (typeof require !== 'undefined' ? require('./dj-ritme.js') : null);
    const { frases } = root.DJFrases || (typeof require !== 'undefined' ? require('./dj-frases.js') : null);
    const { mitjana, mira } = root.DJEstructura || (typeof require !== 'undefined' ? require('./dj-estructura.js') : null);
    const lim = (x, a, b) => Math.max(a, Math.min(b, x));

    // ---- Per ajustar d'oïda
    const AJUST = {
        percanco: { veu: 2, sirena: 1, melodia: 1 },      // quantes se'n guarden de cada cançó
        sac: 24, pocs: 10,                                // i quantes en total; en un mòbil, menys
        lluny: 16,                                        // cops entre dues veus de la mateixa cançó
        // Amb quina força van, comptant només el que passa dels 250 Hz. Una cançó sencera hi fa cap a .055
        forca: { veu: .052, sirena: .034, melodia: .04 },
    };

    /** Els llocs on val la pena parar l'orella: { mena, cop, llarg, v }, amb `v` més gran com més sol se sent. */
    function candidats(x) {
        const m = mira(x), xs = [];
        if (!m.sap) return xs;
        // Les veus, de frase en frase: del principi al final, i amb prou aire per retallar-les sense endur-se'n cap altra paraula
        const fs = frases(x);
        fs.forEach((f, i) => {
            const c = Math.round(f.cop + .1), llarg = Math.max(2, Math.ceil(f.fi - c - .25)), abans = i ? f.cop - fs[i - 1].fi : 9, despres = i + 1 < fs.length ? fs[i + 1].cop - f.fi : 9;
            if (c < m.i0 + 2 || c >= m.fi - 10 || llarg > 8 || abans < .75 || despres < .75) return;
            xs.push({ mena: 'veu', cop: c, llarg, v: mitjana(m.veu, c, c + llarg) - .45 * mitjana(m.bombo, c, c + llarg) - .25 * mitjana(m.mel, c, c + llarg) + (llarg === 2 ? 0 : .08) });
        });
        for (let c = m.i0 + 2; c < m.fi - 10; c++) {
            if (m.pos(c) % 4) continue;
            const b = mitjana(m.bombo, c, c + 8), ple = mitjana(m.ple, c, c + 8) / m.dalt;
            if (b > .35 || ple < .25) continue;
            const mel = mitjana(m.mel, c, c + 8), veu = mitjana(m.veu, c, c + 8);
            if (m.pos(c) % 8 === 0 && mel >= .55 && veu < .35) xs.push({ mena: 'melodia', cop: c, llarg: 8, v: mel - .5 * b - .4 * veu });
            xs.push({ mena: 'sirena', cop: c, llarg: 8, v: ple - b });
        }
        return xs;
    }

    // ---- L'orella: el que no es veu a la graella
    const N = 512, COS = new Float64Array(N / 2).map((_, i) => Math.cos(2 * Math.PI * i / N)), SIN = new Float64Array(N / 2).map((_, i) => Math.sin(2 * Math.PI * i / N)), FINESTRA = new Float64Array(N).map((_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N));
    function fft(re, im) {
        for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
        for (let l = 2; l <= N; l <<= 1) for (let i = 0, p = N / l; i < N; i += l) for (let k = 0; k < l / 2; k++) {
            const a = i + k, b = a + l / 2, c = COS[k * p], s = SIN[k * p], xr = re[b] * c + im[b] * s, xi = im[b] * c - re[b] * s;
            re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        }
    }
    /** Un tros en mono, a un quart de les mostres i sense greus: per mirar-lo n'hi ha prou. */
    function prim(canals, sr, a, b) {
        const y = new Float32Array(Math.max(0, Math.floor((b - a) / 4))), k = 1 - Math.exp(-2 * Math.PI * 250 * 4 / sr), E = canals[0], D = canals[1] || E;
        let g = 0;
        for (let i = 0; i < y.length; i++) { let t = 0; for (let j = a + i * 4; j < a + i * 4 + 4; j++) t += E[j] + D[j]; t /= 8; g += (t - g) * k; y[i] = t - g; }
        return y;
    }
    const rms = (y, a = 0, b = y.length) => { let t = 0; for (let i = a; i < b; i++) t += y[i] * y[i]; return Math.sqrt(t / Math.max(1, b - a)); };
    /** Quant té de sirena, 0…1: un sol to, ben clar, que llisca amunt i avall sense aturar-se en cap nota. */
    function sirena(y, sr) {
        const hz = sr / 4 / N, a = Math.ceil(350 / hz), b = Math.min(N / 2 - 4, Math.floor(4000 / hz)), re = new Float64Array(N), im = new Float64Array(N);
        let quants = 0, llisca = 0, ant = null, pas = 0, baix = 99, dalt = -99;
        for (let i = 0; i + N <= y.length; i += N / 2) {
            for (let k = 0; k < N; k++) { re[k] = y[i + k] * FINESTRA[k]; im[k] = 0; }
            fft(re, im);
            let tot = 0, bo = 0, on = 0;
            const e = k => re[k] * re[k] + im[k] * im[k];
            for (let k = 6; k < N / 2; k++) { const v = e(k); tot += v; if (k >= a && k <= b && v > bo) { bo = v; on = k; } }
            quants++;
            let pic = 0, lloc = 0;
            for (let k = on - 3; k <= on + 3; k++) { pic += e(k); lloc += k * e(k); }
            if (!(tot > 1e-9) || pic < .4 * tot) { ant = null; pas = 0; continue; }
            const to = 12 * Math.log2(lloc / pic), d = ant === null ? 0 : to - ant;
            if (Math.abs(d) > .07 && Math.abs(d) < 2.5) { if (pas * d > 0) { llisca++; baix = Math.min(baix, to); dalt = Math.max(dalt, to); } pas = d; } else pas = 0;
            ant = to;
        }
        return quants ? lim(1.6 * llisca / quants, 0, 1) * lim((dalt - baix) / 6, 0, 1) : 0;
    }

    /**
     * Un tros retallat, a punt per al tercer plat: comença un cop abans del cop `cop` i se'n va un i mig després. Amb la seva graella,
     * en mostres. obre i tanca: entre quins cops del tros hi ha el que es vol sentir; una síl·laba no arrenca just a la graella.
     */
    function retalla(x, canals, sr, { cop, llarg, mena, v }) {
        const lloc = c => Ritme.segonsDe(x.mapa, c) * sr, a = Math.max(0, Math.floor(lloc(cop - 1))), b = Math.min(canals[0].length, Math.floor(lloc(cop + llarg + 1.5)));
        const fora = x.mapa.filter(t => t[1] > cop - 1 && t[1] < cop + llarg + 1.5), tram = c => { let t = x.mapa[0]; for (const y of x.mapa) if (y[1] <= c) t = y; return t; };
        const mapa = [[lloc(cop - 1) - a, 0, tram(cop - 1)[2] * sr], ...fora.map(t => [t[0] * sr - a, t[1] - cop + 1, t[2] * sr])];
        const y = prim(canals, sr, a, b), per = tram(cop)[2] * sr / 4, tot = rms(y, Math.round(per), Math.round(per * (1 + llarg))), F = Math.max(8, Math.round(sr / 400));
        const e = c => rms(y, Math.max(0, Math.round(c * per) - F), Math.min(y.length, Math.round(c * per) + F));
        let obre = 1, tanca = 1 + llarg;
        if (mena === 'veu') {
            // S'obre on la veu fa el salt més gran, i es tanca al forat més fondo de després de l'última paraula
            let salt = .3 * tot, fons = Infinity;
            for (let c = .45; c < 1.35; c += .05) { const q = e(c + .07) - e(c - .07); if (q > salt) { salt = q; obre = c - .05; } }
            for (let c = llarg + .5; c < llarg + 1.35; c += .05) { const q = e(c) + .02 * tot * (c - llarg); if (q < fons) { fons = q; tanca = c; } }
        }
        const talls = canals.slice(0, 2).map(c => { const o = new Int16Array(b - a); for (let i = 0; i < o.length; i++) o[i] = Math.round(32767 * lim(c[a + i], -1, 1)); return o; });
        return { mena, llarg, v: lim(v, 0, 1), cop, fase: ((mira(x).pos(cop) % 4) + 4) % 4, bpm: x.bpm, canals: talls, mapa, obre, tanca, guany: lim(AJUST.forca[mena] / Math.max(1e-4, tot), .2, 6), forca: tot, usos: 0 };
    }

    /**
     * El millor d'una cançó. `x`: el plat, amb la graella i la veu; `canals`: el so sencer. Es fa a estones: `pausa()` torna una promesa,
     * i si diu false es deixa córrer. Torna [mostra]. */
    async function escull(x, canals, sr, pausa = () => true) {
        const xs = candidats(x).sort((a, b) => b.v - a.v), surt = [], lloc = c => Math.floor(Ritme.segonsDe(x.mapa, c) * sr);
        if (await pausa() === false) return [];
        const veus = [];
        for (const c of xs) if (c.mena === 'veu' && c.v > .35 && veus.length < AJUST.percanco.veu && veus.every(y => Math.abs(y.cop - c.cop) >= AJUST.lluny)) veus.push(c);
        const mel = xs.find(c => c.mena === 'melodia' && c.v > .35);
        for (const c of [...veus, ...(mel ? [mel] : [])]) { const t = retalla(x, canals, sr, c); if (t.forca > .012) surt.push(t); if (await pausa() === false) return []; }
        // Sirenes: es miren els respirs, que és on n'hi ha
        let bo = null;
        for (const c of xs.filter(c => c.mena === 'sirena').slice(0, 32)) {
            const s = sirena(prim(canals, sr, lloc(c.cop), lloc(c.cop + c.llarg)), sr);
            if (s > .3 && (!bo || s > bo.v)) bo = { ...c, v: s };
            if (await pausa() === false) return [];        // d'una en una: sis de seguides ja es veien als discos
        }
        if (bo) { const t = retalla(x, canals, sr, bo); if (t.forca > .012) surt.push(t); }
        return surt;
    }

    /**
     * Les tres sirenes que tot DJ porta als pads, per quan cap cançó no en té una de neta: la que puja i baixa, la que no para de
     * pujar, i l'alarma de rave. Fetes a 140; el tercer plat ja les posa al tempo que toqui.
     */
    function sirenes(sr) {
        const per = sr * 60 / 140, n = Math.round(per * 10.5), tri = x => 1 - 4 * Math.abs(x - Math.floor(x) - .5);
        const to = [c => 760 * Math.pow(2, .75 * Math.sin(Math.PI * (c - .5))), c => 280 * Math.pow(2, 2.6 * c / 8) * (1 + .035 * Math.sin(2 * Math.PI * c * (1 + c / 4))), c => { const q = c < 6 ? c % 1 : (c * 2) % 1; return 1500 * Math.pow(2, -1.4 * q); }];
        return to.map((f, i) => {
            const y = new Float32Array(n); let a = 0, b = 0, g = 0;
            for (let k = 0; k < n; k++) {
                const c = k / per - 1, d = lim(c, 0, 8), z = f(d);
                a += z / sr; b += z * 1.006 / sr;
                g += ((tri(a) + .6 * tri(b) + .25 * Math.sign(tri(a))) * .2 - g) * .35;
                y[k] = c < 0 || c > 8.2 ? 0 : g;
            }
            const tot = rms(prim([y], sr, Math.round(per), Math.round(per * 9)));
            return { mena: 'sirena', propia: true, llarg: 8, v: .8, cop: 0, fase: 0, bpm: 140, canals: [Int16Array.from(y, v => Math.round(32767 * lim(v, -1, 1)))], mapa: [[0, 0, per]], obre: 1, tanca: 9, guany: AJUST.forca.sirena / tot, forca: tot, usos: i ? 0 : .3, canco: { id: 'sirena' + i, titol: 'sirena' } };
        });
    }

    /** El sac. En sobren: se'n van primer les que ja han sonat, i després les més velles. */
    function creaSac({ max = AJUST.sac } = {}) {
        let xs = [];
        return {
            te: id => xs.some(x => x.canco.id === id),
            posa(canco, talls) {
                xs = [...xs.filter(x => x.canco.id !== canco.id), ...talls.map(t => ({ ...t, canco }))];
                while (xs.length > max) { const usos = Math.max(...xs.map(x => x.usos)); xs.splice(xs.findIndex(x => x.usos === usos), 1); }
            },
            tot: () => xs,
            /** Al cap d'unes cançons, el que ha sonat es torna a poder fer servir. */
            oblida() { for (const x of xs) x.usos *= .75; },
            /** Per enviar-la al nucli, que se la queda. */
            so: x => x.canals.map(c => { const o = new Float32Array(c.length), F = Math.min(240, o.length >> 1); for (let i = 0; i < o.length; i++) o[i] = c[i] / 32767 * Math.min(1, i / F, (o.length - 1 - i) / F); return o; }),
        };
    }

    const api = { AJUST, candidats, sirena, sirenes, prim, retalla, escull, creaSac };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJMostres = api;
})(typeof window !== 'undefined' ? window : globalThis);
