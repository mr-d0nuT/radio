/*
 * DJ, LES PARAULES — la mateixa paraula, dita per dues cançons
 *
 * Una deixa la frase penjada just abans de la paraula que tothom espera, i qui la diu és l'altra. Aquí es busca on: la mateixa
 * paraula (o la mateixa frase curta), al mateix punt del compàs, amb una pregunta clara al davant i una bona caiguda al darrere.
 * El que es canta a cada cançó ho escolta el mateix aparat, un sol cop: [[paraula, segon on comença, on acaba, certesa], …].
 */
(function (root) {
    'use strict';
    const Ritme = root.DJRitme || (typeof require !== 'undefined' ? require('./dj-ritme.js') : null);

    /** Soles no volen dir res: que les diguin totes dues no fa gràcia. */
    const BUIDES = new Set(("the a an i you me my we us it is its it's to of and in on at for be do so oh ah yeah hey na la da uh ooh ohh mmm if or but not no just that this with your are was i'm you're he she his her they them can will don't got get let all up out go now like when what how there here from as have has been gonna wanna 'cause cause know come "
        + 'de que el los las un una y en si te se por con es tu mi lo le al del ya eh o su al yo soy muy mas para como cuando donde esta pero '
        + 'i a la els les un una que de no si em et es ho hi per amb com quan on mes molt').split(' '));
    const neta = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’`]/g, "'").replace(/[^a-z0-9' ]/g, '').replace(/^'+|'+$/g, '');
    const GIRA = [1, .4, .8, .4], MAX = 5, BUIT = 1.2, lim = (x, a, z) => Math.max(a, Math.min(z, x)), memo = new WeakMap();

    /** On és, dins del compàs o de la frase, el cop `c`: com Ritme.posicio, però sense arrodonir. */
    const lloc = (frase, c, n) => (((Ritme.posicio(frase || [], c) + c - Math.floor(c)) % n) + n) % n;

    /** Totes les paraules i frases curtes d'una cançó, amb el cop on comencen i el que s'ha dit just abans. */
    function index(x) {
        if (!x || !x.paraules || !x.mapa || !x.mapa.length) return null;
        const vell = memo.get(x.paraules); if (vell && vell.mapa === x.mapa) return vell;
        const P = x.paraules.map(([t, i, z, p]) => ({ t: neta(t), i, z, p, c: Ritme.copDe(x.mapa, i), cz: Ritme.copDe(x.mapa, z) })).filter(p => p.t), G = new Map();
        P.forEach((p, i) => {
            for (let n = 1; n <= MAX && i + n <= P.length; n++) {
                const g = P.slice(i, i + n);
                if (n > 1 && g[n - 1].i - g[n - 2].z > BUIT) break;
                const plenes = g.filter(q => q.t.length > 2 && !BUIDES.has(q.t)), sap = g.reduce((s, q) => s + q.p, 0) / n;
                if (!plenes.length || (n === 1 && p.t.length < 4) || sap < .55) continue;
                const t = g.map(q => q.t).join(' '), abans = P.slice(Math.max(0, i - 8), i).filter(q => q.c > p.c - 8.5);
                if (!G.has(t)) G.set(t, []);
                G.get(t).push({ n, plenes: plenes.length, lletres: plenes.reduce((s, q) => s + q.t.length, 0), sap, s: p.i, c: p.c, cz: g[n - 1].cz, abans: abans.map(q => q.t), buit: i ? p.c - P[i - 1].cz : 8, compas: lloc(x.frase, p.c, 4) });
            }
        });
        const r = { mapa: x.mapa, G }; memo.set(x.paraules, r);
        return r;
    }
    const mitjana = (f, a, z) => { let s = 0, n = 0; for (let i = Math.max(0, Math.round(a)); i < Math.min(f.length, Math.round(z)); i++) { s += f[i]; n++; } return n ? s / n : 0; };
    const dalt = f => [...f].sort((p, q) => p - q)[Math.floor(f.length * .85)] || 1;

    /**
     * On `a` pot acabar la frase de `de`, de millor a pitjor: { t, a: cop d'A on comença la paraula, b: el de B, cau: l'1 de B on cau
     * tot, abans: el que diu A just abans, val }. Buit si no se sap què canten o no comparteixen res que valgui la pena.
     * `segures`: només les que ja han passat totes les proves (`provada`), a totes dues cançons.
     */
    function bessones(de, a, { xoc = 0, max = 12, segures = false } = {}) {
        if (de.llengua && a.llengua && de.llengua !== a.llengua) return [];     // s'escriuran igual, però ni sonen ni volen dir el mateix
        const A = index(de), B = index(a);
        if (!A || !B || !de.forca || !a.forca) return [];
        const DA = dalt(de.forca), DB = dalt(a.forca), xs = [];
        for (const [t, as] of A.G) for (const y of B.G.get(t) || []) for (const x of as) {
            if (x.abans.length < 2 || x.buit > 2) continue;            // sense pregunta no hi ha resposta
            if (segures && !(provada(de, t, x.s) > 0 && provada(a, t, y.s) > 0)) continue;
            // Del mateix punt del cop, sempre; del compàs, millor: amb una volta de dos cops, dos de diferència gairebé no es noten; un, sí
            const lluny = ((x.compas - y.compas) % 4 + 4) % 4, gira = Math.round(lluny) % 4, ball = Math.abs(lluny - Math.round(lluny));
            if (ball > .4) continue;
            const f = y.compas, cau = Math.round(y.c + (f < .4 ? -f : 4 - f)), des = mitjana(a.forca, cau, cau + 16) / DB, puja = lim(des - mitjana(a.forca, cau - 4, cau) / DB, 0, 1);
            if (des < .75) continue;
            const frase = lloc(a.frase, cau, 16), base = Math.min(1, mitjana(de.forca, x.c - 8, x.c) / DA);
            const val = (1.1 * x.plenes + .07 * Math.min(16, x.lletres) + (x.n > 1 ? .8 : 0) + (x.n > 2 ? .6 : 0)) * (.6 + .4 * base) * (.7 + .1 * Math.min(3, B.G.get(t).length)) * (.8 + .07 * Math.min(3, as.length))
                * (1 - .5 * ball) * GIRA[gira] * (.55 + .45 * Math.min(x.sap, y.sap)) * (1 - .35 * xoc) * (1 + .5 * puja) * (frase === 0 ? 1.25 : frase === 8 ? 1.1 : 1);
            xs.push({ t, n: x.n, sA: x.s, sB: y.s, a: x.c, b: y.c, bz: y.cz, buitB: y.buit, cau, abans: x.abans, puja, ball, gira, val });
        }
        return xs.sort((p, q) => q.val - p.val).slice(0, max);
    }

    /**
     * On arrenca de debò cada paraula. Qui les escolta estira cap enrere la que ve després d'un silenci: en diu el principi on
     * s'ha acabat l'anterior, i fins que no canten hi pot haver un segon sencer de música sola. `mono` és la cançó a `hz` mostres
     * per segon, i `veu` el que n'ha tret DJVeu ({ pas, veu }): a les paraules massa llargues per les lletres que tenen es busca on
     * puja de cop la banda de la veu, sense passar mai d'on ja hi ha algú cantant. Una paraula aguantada és llarga de debò.
     */
    const COP = .02, LLARG = t => (BUIDES.has(t) ? .16 : .16 + .05 * Math.min(9, t.length));     // «the» passa volant
    function afina(paraules, mono, hz, veu = null) {
        const forca = (a, n) => {                          // energia entre 300 i 3400 Hz, en dB, cada 20 ms
            const surt = new Float32Array(n), k1 = Math.exp(-2 * Math.PI * 300 / hz), k2 = 1 - Math.exp(-2 * Math.PI * 3400 / hz), pas = Math.round(COP * hz);
            let b1 = 0, b2 = 0, x0 = 0, y0 = 0, i = Math.max(0, Math.round(a * hz) - pas * 5);
            const des = Math.round(a * hz);
            for (let j = 0; j < n; j++) {
                let e = 0;
                for (const z = des + (j + 1) * pas; i < z; i++) {
                    const x = mono[i] || 0, y = k1 * (y0 + x - x0), z1 = k1 * (b2 + y - y0); x0 = x; y0 = y; b2 = z1; b1 += k2 * (z1 - b1);
                    if (i >= des + j * pas) e += b1 * b1;
                }
                surt[j] = 10 * Math.log10(e / pas + 1e-9);
            }
            return surt;
        };
        return paraules.map(w => {
            const [t, i, z] = w, vol = LLARG(neta(t));
            if (z - i < vol * 2) return w;                  // tan llarga com toca: ja és al seu lloc
            const canta = s => (veu && veu.veu[Math.max(0, Math.floor(s / veu.pas))]) || 0;
            let fins = z - vol * .9;
            if (veu) for (let s = i + .1; s < fins; s += veu.pas) if (canta(s) >= 80 && canta(s + veu.pas) >= 80) { fins = Math.max(i, s - .1); break; }
            const marge = .14, m = Math.round(marge / COP), n = Math.ceil((z - i) / COP) + 2 * m, f = forca(i - marge, n), espera = z - vol;
            let millor = -Infinity, on = i;
            for (let j = m; j + m < n && i + (j - m) * COP <= fins; j++) {
                let abans = 0, ara = 0; for (let q = 0; q < m; q++) { abans += f[j - 1 - q]; ara += f[j + q]; }
                const s = i + (j - m) * COP, val = (ara - abans) / m - 14 * Math.abs(s - Math.min(espera, fins)) / (z - i) + (canta(s + .25) - canta(s - .1)) * .04;
                if (val > millor) { millor = val; on = s; }
            }
            return [t, on, ...w.slice(2)];
        });
    }

    /**
     * Els trossos que s'han d'escoltar per saber què canten, [[inici, fi], …] en segons: només on hi ha veu, i de mig minut com a
     * molt, que és el que hi cap d'un cop. Si s'ha de tallar una tirada llarga, on canten menys. `veu`: { pas, veu } de DJVeu.
     */
    const PLE = 28, CANTA = 45, AIRE = .4;
    function finestres(veu, durada, ple = PLE) {
        const { pas, veu: V } = veu, trams = [];
        for (let i = 0; i < V.length; i++) {
            if (V[i] < CANTA) continue;
            const a = Math.max(0, i * pas - AIRE), z = Math.min(durada, (i + 1) * pas + AIRE), u = trams[trams.length - 1];
            if (u && a - u[1] < .8) u[1] = z; else trams.push([a, z]);
        }
        const surt = [];
        for (let [a, z] of trams) {
            if (z - a < 2 * AIRE + .9) continue;             // un crit sol no és cap frase
            const u = surt[surt.length - 1];
            if (u && z - u[0] <= ple) { u[1] = z; continue; }
            while (z - a > ple) {
                let on = a + ple, bo = Infinity;
                for (let t = a + ple * .6; t < a + ple; t += pas) { const v = V[Math.floor(t / pas)] || 0; if (v < bo) { bo = v; on = t; } }
                surt.push([a, on]); a = on;
            }
            surt.push([a, z]);
        }
        return surt;
    }

    /**
     * Els trossets que escriu qui escolta, fets paraules. `trossos`: [{ id, t: segon, p: certesa }], `text(ids)` els llegeix: el que comença
     * amb un espai obre paraula. Torna [[paraula, inici, fi, certesa], …] a partir del segon `des`.
     */
    function ajunta(trossos, text, des, fi) {
        const grups = [];
        for (const x of trossos) { const g = grups[grups.length - 1]; if (!g || /^\s/.test(text([x.id]))) grups.push([x]); else g.push(x); }
        return grups.map((g, i) => {
            const t = text(g.map(x => x.id)).trim(), a = g[0].t, z = i + 1 < grups.length ? grups[i + 1][0].t : Math.max(a + .1, Math.min(fi, g[g.length - 1].t + .4));
            return [t, Math.round((des + a) * 100) / 100, Math.round((des + Math.max(a + .04, z)) * 100) / 100, Math.round(g.reduce((s, x) => s + x.p, 0) / g.length * 100) / 100];
        }).filter(w => neta(w[0]));
    }

    /**
     * Qui escolta de vegades s'encalla i repeteix el mateix fins que no hi cap més, ben segur del que diu. Quants trossets fa la volta que
     * està donant (quatre cops seguits o més, i prou llarga), o 0. Una tornada també es repeteix: només vol dir que s'ha de tornar a sentir des d'allà.
     */
    function volta(ids) {
        for (let k = 1; k <= 16; k++) {
            const n = Math.max(4 * k, 16), fi = ids.length - n + k;
            if (ids.length < n) continue;
            let i = ids.length - 1;
            while (i >= fi && ids[i] === ids[i - k]) i--;
            if (i < fi) return k;
        }
        return 0;
    }
    /** La primera paraula d'una tirada que ningú no podria cantar tan de pressa, o -1. */
    const embus = ps => ps.findIndex((w, i) => i + 3 < ps.length && ps[i + 3][1] - w[1] < .3);

    /**
     * Si `sentides` (una altra escolta) diu `frase` cap al segon `t`: la certesa de la paraula de què menys se'n fia, o 0. Han de ser les
     * mateixes, seguides i al mateix lloc: una paraula que s'assembla fa que la mescla no tingui cap sentit.
     */
    function coincideix(sentides, t, frase, marge = .6) {
        const P = sentides.map(([w, i, , p]) => ({ t: neta(w), i, p })).filter(p => p.t), F = frase.map(neta).filter(Boolean);
        let bo = 0;
        for (let i = 0; F.length && i + F.length <= P.length; i++) if (Math.abs(P[i].i - t) <= marge && F.every((f, k) => P[i + k].t === f)) bo = Math.max(bo, Math.min(...F.map((_, k) => P[i + k].p)));
        return bo;
    }

    /**
     * Una paraula confosa fa que la mescla no tingui cap sentit: val més no fer-ne cap. Abans de fer-la servir ha de tenir dues proves.
     * Que la cançó la digui més d'un cop, o que sigui al títol: el que es repeteix és el que tothom espera, i costa que s'hagi sentit
     * malament sempre igual. I que una segona orella (`coincideix`) la torni a sentir al mateix lloc, dues vegades, amb un altre tros al voltant.
     */
    const FERMA = .6, clau = (t, s) => t + '@' + s.toFixed(2);
    /** Què se'n sap: la certesa si ha passat les proves, 0 si no les ha passat, undefined si encara no s'ha mirat. */
    const provada = (x, t, s) => (x.segures || {})[clau(t, s)];
    function esRepeteix(x, t) {
        const g = index(x), xs = (g && g.G.get(t)) || [], titol = ' ' + neta(String(x.titol || '').replace(/[^\p{L}\p{N}'’]+/gu, ' ')).replace(/\s+/g, ' ').trim() + ' ';
        return titol.includes(' ' + t + ' ') || xs.filter(q => q.sap >= FERMA).length >= 2;
    }
    /** Dues paraules que s'assemblen prou per confondre-les: comencen igual, o en canvien poques lletres. */
    function semblen(a, b) {
        if (a[0] === b[0] && Math.abs(a.length - b.length) < 3) return true;
        let f = Array.from({ length: b.length + 1 }, (_, i) => i);
        for (let i = 1; i <= a.length; i++) { const g = [i]; for (let j = 1; j <= b.length; j++) g.push(Math.min(f[j] + 1, g[j - 1] + 1, f[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))); f = g; }
        return f[b.length] <= Math.max(a.length, b.length) / 2;
    }
    /**
     * Si `t`, que es diu al segon `s`, no quadra amb la resta de la cançó: amb les mateixes dues paraules al davant (o al darrere), tan
     * sovint hi sent això com una altra cosa que s'hi assembla. Vol dir que no ho acaba d'entendre.
     */
    function contradita(x, t, s) {
        const P = (x.paraules || []).map(([w, i]) => ({ t: neta(w), i })).filter(p => p.t), F = t.split(' '), n = F.length, on = P.findIndex(p => Math.abs(p.i - s) < .02);
        if (on < 0) return true;
        const mira = (d, j) => {                                 // d: on són les dues que no canvien; j: la que es compara
            const u = P[on + d], v = P[on + d + 1];
            if (!u || !v) return false;
            let igual = 0, diu = 0;
            for (let i = Math.max(0, -d); i + Math.max(d + 1, n - 1) < P.length; i++) {
                if (P[i + d].t !== u.t || P[i + d + 1].t !== v.t) continue;
                if (P[i + j].t === F[j]) igual++; else if (semblen(P[i + j].t, F[j])) diu++;
            }
            return diu > 0 && diu >= igual;
        };
        return mira(-2, 0) || mira(n, n - 1);
    }
    /** Quant es pot assemblar el pols de dues cançons per dir-se la paraula: `r`, l'un partit per l'altre. */
    const pols = (p, q) => { const r = q / p, k = r > 1.5 ? r / 2 : r < .75 ? r * 2 : r; return Math.abs(k - 1) <= .07; };

    /**
     * De `una` amb totes les `altres` ({ id, titol, bpm, mapa, frase, forca, durada, paraules, segures }): el que val la pena tornar a sentir, id → [{ t, paraules, clau }].
     * El que ja no pot passar les proves es descarta sense sentir-ho.
     */
    function perRepassar(una, altres, perParella = 3) {
        const surt = new Map(), posa = (x, t, s) => { if (provada(x, t, s) !== undefined) return; if (!surt.has(x.id)) surt.set(x.id, new Map()); surt.get(x.id).set(clau(t, s), { t: s, paraules: t.split(' '), clau: clau(t, s) }); };
        for (const y of altres) {
            if (y.id === una.id || !pols(una.bpm, y.bpm)) continue;
            for (const [A, B] of [[una, y], [y, una]]) {
                const bones = bessones(A, B, { max: 60 }).filter(q => provada(A, q.t, q.sA) !== 0 && provada(B, q.t, q.sB) !== 0 && esRepeteix(A, q.t) && esRepeteix(B, q.t) && !contradita(A, q.t, q.sA) && !contradita(B, q.t, q.sB) && q.sA > 45 && q.sB < .75 * (B.durada || 1e9));
                for (const q of bones.slice(0, perParella)) { posa(A, q.t, q.sA); posa(B, q.t, q.sB); }
            }
        }
        return new Map([...surt].map(([id, m]) => [id, [...m.values()].sort((a, b) => a.t - b.t)]));
    }

    const api = { BUIDES, neta, index, bessones, afina, finestres, ajunta, coincideix, volta, embus, contradita, perRepassar, provada, clau, FERMA };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJParaules = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
