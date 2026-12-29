/*
 * DJ, L'OÏDA — on cau cada cop de cada cançó, i on comencen els compassos i les frases
 *
 * Un tema de vinil no va a tempo fix, i un de muntat fa un salt allà on el van tallar.
 * Per això la graella és elàstica: trams rectes, cadascun amb el seu tempo, i la mescla
 * es fa cop a cop. analitza corre dins d'un Worker: no pot fer servir res de fora.
 */
(function (root) {
    'use strict';

    /**
     * mapa: trams [segons, cop, segons per cop]. Els cops es numeren de manera que 0, 32, 64… obren
     * frase i els múltiples de 4 són l'1 del compàs; `frase` [cop, posició 0…31] diu on es torna a
     * comptar. forca, per cop des d'`inici`: 128 si hi ha bombo, més la força, 0…127.
     * bpm i primer (el primer 1, en segons) són el resum; confianca, 0…1.
     */
    function analitza(mono, sr) {
        const FPS = 500, hop = sr / FPS, n = Math.floor(mono.length / hop), DP = Math.PI * 2;
        // ---- Quatre bandes, 500 cops per segon: el sot del bombo, el seu cos, el seu clic i els plats
        const pas = hz => 1 - Math.exp(-DP * hz / sr);
        const sub = new Float32Array(n), cos = new Float32Array(n), clic = new Float32Array(n), alt = new Float32Array(n), cop90 = new Float32Array(n);
        const k1 = pas(130), k2 = pas(700), k3 = pas(1800), k4 = pas(6500);
        // Dos passabanda seguits a 95 Hz: hi passa el cop del bombo, i el baix de 40 no
        const w0 = DP * 95 / sr, al = Math.sin(w0) / 3, z0 = 1 / (1 + al), B0 = al * z0, A1 = 2 * Math.cos(w0) * z0, A2 = (1 - al) * z0;
        // Com ho sent l'orella: els aguts una mica amunt i el més greu avall, com mesuren la sonoritat els estudis (BS.1770)
        const kA = (() => { const K = Math.tan(DP / 2 * 1681.974 / sr), Q = .7071752, V = 1.584893, U = 1.258721, z = 1 / (1 + K / Q + K * K); return [(V + U * K / Q + K * K) * z, 2 * (K * K - V) * z, (V - U * K / Q + K * K) * z, 2 * (K * K - 1) * z, (1 - K / Q + K * K) * z]; })();
        const kB = (() => { const K = Math.tan(DP / 2 * 38.13547 / sr), Q = .5003270, z = 1 / (1 + K / Q + K * K); return [2 * (K * K - 1) * z, (1 - K / Q + K * K) * z]; })();
        const sona = new Float64Array(Math.ceil(n / FPS));   // energia sentida, segon a segon
        let e1 = 0, e2 = 0, g1 = 0, g2 = 0;
        let p1 = 0, p2 = 0, q1 = 0, q2 = 0, x1 = 0, x2 = 0, a1 = 0, a2 = 0, a3 = 0, b1 = 0, b2 = 0, c1 = 0, c2 = 0, d1 = 0, d2 = 0;
        for (let f = 0; f < n; f++) {
            const i0 = Math.floor(f * hop), i1 = Math.floor((f + 1) * hop), q = i1 - i0;
            let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, s5 = 0;
            for (let i = i0; i < i1; i++) {
                const x = mono[i], u = kA[0] * x + e1, g = u + g1;
                e1 = kA[1] * x - kA[3] * u + e2; e2 = kA[2] * x - kA[4] * u; g1 = -2 * u - kB[0] * g + g2; g2 = u - kB[1] * g;
                s5 += g * g;
                a1 += (x - a1) * k1; a2 += (a1 - a2) * k1; a3 += (a2 - a3) * k1;
                const p = B0 * (x - x2) + A1 * p1 - A2 * p2, v0 = B0 * (p - p2) + A1 * q1 - A2 * q2;
                x2 = x1; x1 = x; p2 = p1; p1 = p; q2 = q1; q1 = v0;
                b1 += (x - b1) * k2; b2 += (b1 - b2) * k2;
                c1 += (x - c1) * k3; c2 += (c1 - c2) * k3;
                d1 += (x - d1) * k4; d2 += (d1 - d2) * k4;
                const v2 = b2 - a2, v3 = d2 - c2, v4 = x - d2;
                s0 += v0 * v0; s1 += a3 * a3; s2 += v2 * v2; s3 += v3 * v3; s4 += v4 * v4;
            }
            sona[(f / FPS) | 0] += s5 / q / FPS;
            cop90[f] = Math.sqrt(s0 / q); sub[f] = Math.sqrt(s1 / q); cos[f] = Math.sqrt(s2 / q); clic[f] = Math.sqrt(s3 / q); alt[f] = Math.sqrt(s4 / q);
        }

        // ---- Ondes: cent columnes per segon i tres bandes
        const cols = Math.ceil(n / 5), ondes = new Uint8Array(cols * 3);
        let sostreAlt = 0, sostreMig = 0;                 // el màxim dels aguts i el dels mitjos: les ondes en són la proporció
        [[sub], [cos, clic], [alt]].forEach((es, k) => {
            const v = new Float32Array(cols);
            let max = 1e-6;
            for (let f = 0; f < n; f++) { let e = 0; for (const x of es) e += x[f]; const c = (f / 5) | 0; if (e > v[c]) v[c] = e; if (e > max) max = e; }
            for (let c = 0; c < cols; c++) ondes[c * 3 + k] = Math.round(255 * v[c] / max);
            if (k === 2) sostreAlt = max; else if (k === 1) sostreMig = max;
        });

        // ---- Volum dels trossos forts: les dues han de sonar igual
        const forts = [];
        for (let f = 0; f + FPS <= n; f += FPS) {
            let s = 0;
            for (let i = f; i < f + FPS; i++) s += sub[i] ** 2 + cos[i] ** 2 + clic[i] ** 2 + alt[i] ** 2;
            forts.push(Math.sqrt(s / FPS));
        }
        forts.sort((x, y) => x - y);
        const fort = forts.length ? forts[Math.floor(forts.length * .9)] : 0;
        // La força que se sent als trossos forts, que és on es troben dues cançons
        const fortes = Array.from(sona).filter((_, i) => (i + 1) * FPS <= n).sort((x, y) => x - y), dalt = (fortes[Math.floor(fortes.length * .9)] || 0) / 2;
        let suma = 0, quants = 0;
        for (const x of fortes) if (x > dalt) { suma += x; quants++; }
        const guany = fort > 1e-4 ? Math.max(.25, Math.min(2.5, .15 / Math.sqrt(suma / quants))) : 1;
        const res = { bpm: 0, primer: 0, confianca: 0, guany, cimAguts: sostreAlt * guany, cimMitjos: sostreMig * guany, nivells: Float32Array.from(sona).subarray(0, Math.floor(n / FPS)), ondes, mapa: [], frase: [], inici: 0, forca: new Uint8Array(0) };
        if (n < FPS * 6 || fort < 1e-4) return res;

        const percentil = (v, p) => { const salt = Math.max(1, Math.floor(v.length / 40000)), w = new Float32Array(Math.floor(v.length / salt)); for (let i = 0; i < w.length; i++) w[i] = v[i * salt]; w.sort(); return w[Math.min(w.length - 1, Math.floor(w.length * p))]; };
        /** On puja una banda, 0…1,2: la força de debò, amb el sostre dels cops forts. */
        const puja = (e, d) => {
            const r = new Float32Array(n), m = percentil(e, .9) * .12 + 1e-7;
            for (let f = d; f < n; f++) r[f] = Math.max(0, Math.log((e[f] + m) / (e[f - d] + m)));
            const s = percentil(r, .992) || 1;
            for (let f = 0; f < n; f++) r[f] = Math.min(1.2, r[f] / s);
            return r;
        };
        const pSub = puja(sub, 7), pCos = puja(cos, 4), pClic = puja(clic, 3);
        // El baix a contratemps puja a poc a poc i sense clic; el bombo, tot alhora
        const bombo = new Float32Array(n), atac = new Float32Array(n);
        const prop = (v, f) => Math.max(v[f - 2] || 0, v[f - 1] || 0, v[f], v[f + 1] || 0, v[f + 2] || 0);
        for (let f = 0; f < n; f++) {
            bombo[f] = pSub[f] * (.12 + .6 * prop(pCos, f) + .6 * prop(pClic, f));
            atac[f] = pSub[f] + .6 * pCos[f] + .5 * pClic[f];
        }

        // ---- Tempo aproximat, a 100 per segon: cada quant es repeteix
        const G = 100, N = Math.floor(n / 5), gros = new Float32Array(N);
        let mg = 0;
        for (let f = 0; f < N; f++) { let s = 0; for (let i = 0; i < 5; i++) s += atac[f * 5 + i] + bombo[f * 5 + i]; gros[f] = s; mg += s; }
        mg /= N;
        if (mg < 1e-6) return res;
        for (let f = 0; f < N; f++) gros[f] -= mg;
        const pla = new Float32Array(N);
        for (let f = 1; f < N - 1; f++) pla[f] = .5 * gros[f] + .25 * (gros[f - 1] + gros[f + 1]);
        const L0 = Math.floor(G * 60 / 190), L1 = Math.ceil(G * 60 / 62), ac = new Float32Array(L1 * 4 + 3);
        for (let l = L0 - 1; l < ac.length && l < N / 2; l++) { let s = 0; for (let f = 0; f < N - l; f++) s += pla[f] * pla[f + l]; ac[l] = s / (N - l); }
        const pic = l => Math.max(ac[l - 1] || 0, ac[l] || 0, ac[l + 1] || 0);
        const pes = bpm => Math.exp(-.5 * (Math.log2(bpm / 112) / .42) ** 2);     // entre un tempo i el seu doble mana el costum
        const nota = [], candidats = [];
        for (let l = L0; l <= L1; l++) nota.push((pic(l) + .6 * pic(l * 2) + .4 * pic(l * 4)) * pes(G * 60 / l));
        nota.forEach((v, i) => { if (v > 0 && v >= (nota[i - 1] ?? 0) && v >= (nota[i + 1] ?? 0)) candidats.push({ bpm: G * 60 / (L0 + i), s: v }); });
        candidats.sort((x, y) => y.s - x.s).splice(6);
        if (!candidats.length) return res;
        /** Quant van junts els atacs a aquest tempo. Per trossos: un salt al mig no ho ha d'anul·lar. */
        const TROS = G * 24;
        const forca = bpm => {
            let t = 0;
            for (const h of [1, 2, 4]) {
                const w = DP * bpm / 60 * h / G, cw = Math.cos(w), sw = Math.sin(w);
                for (let f0 = 0; f0 < N; f0 += TROS) {
                    let c = 1, s = 0, re = 0, im = 0;
                    for (let f = f0; f < Math.min(N, f0 + TROS); f++) { re += gros[f] * c; im += gros[f] * s; const nc = c * cw - s * sw; s = s * cw + c * sw; c = nc; }
                    t += Math.hypot(re, im) / h;
                }
            }
            return t;
        };
        const afina = (centre, ample, p) => { let bo = centre, f = -1; for (let x = centre - ample; x <= centre + ample + 1e-9; x += p) { const t = forca(x); if (t > f) { f = t; bo = x; } } return { bpm: bo, f }; };
        let bpm = candidats.map(x => afina(x.bpm, x.bpm * .03, x.bpm * .003)).sort((x, y) => y.f * pes(y.bpm) - x.f * pes(x.bpm))[0].bpm;
        bpm = afina(bpm, .4, .04).bpm;

        // ---- El camí del cop: a cada compàs, on cau. Pot lliscar una mica; saltar, costa.
        const per = FPS * 60 / bpm, F = Math.round(per), pasF = per / F, FIN = 16, SALT = 4, W = Math.max(1, Math.floor((n / per - 1) / SALT));
        // La força de debò de cada cop a 90 Hz, on viu el bombo (el filtre va uns 20 ms tard)
        const empenta = new Float32Array(n);
        for (let f = 5; f < n - 22; f++) {
            let m = 0;
            for (let j = 7; j <= 22; j++) m += cop90[f + j];
            empenta[f] = Math.max(0, m / 16 - (cop90[f - 1] + cop90[f - 3] + cop90[f - 5]) / 3);
        }
        const sostre = percentil(empenta, .985) || 1e-9, cop = new Float32Array(n);
        for (let f = 5; f < n - 5; f++) {
            let e = 0;
            for (let j = -5; j <= 5; j++) if (empenta[f + j] > e) e = empenta[f + j];
            e = Math.min(1, e / sostre); cop[f] = bombo[f] * (.15 + .85 * e * e);
        }
        const suau = new Float32Array(n);
        for (let f = 2; f < n - 2; f++) suau[f] = .4 * bombo[f] + .25 * (bombo[f - 1] + bombo[f + 1]) + .05 * (bombo[f - 2] + bombo[f + 2]) + .1 * atac[f] * .5;
        const plega = (w) => {
            const v = new Float32Array(F), c0 = w * SALT + SALT / 2 - FIN / 2;
            for (let k = 0; k < FIN; k++) { const b = (c0 + k) * per; if (b < 0 || b + per >= n) continue; for (let p = 0; p < F; p++) v[p] += suau[Math.round(b + p * pasF)]; }
            return v;
        };
        const LL = 4, COST = 60, MIG = 120, cost = Float32Array.from({ length: LL + 1 }, (_, i) => .5 * i);
        let ara = new Float32Array(F);
        const ve = [];
        for (let w = 0; w < W; w++) {
            const e = plega(w), nou = new Float32Array(F), d = new Int16Array(F);
            let bo = 0;
            for (let p = 1; p < F; p++) if (ara[p] > ara[bo]) bo = p;
            let mit = 0;
            for (const x of e) mit += x;
            mit /= F;
            for (let p = 0; p < F; p++) {
                let m = -1e9, q = p;
                for (let i = -LL; i <= LL; i++) { const z = (p + i + F) % F, x = ara[z] - cost[Math.abs(i)]; if (x > m) { m = x; q = z; } }
                const lluny = Math.abs(((p - bo + F * 1.5) % F) - F / 2) / F, s = ara[bo] - (lluny > .33 ? MIG : COST);
                if (s > m) { m = s; q = bo; }
                nou[p] = m + (e[p] - mit) / FIN * 4; d[p] = q;
            }
            ve.push(d); ara = nou;
        }
        let p = 0;
        for (let i = 1; i < F; i++) if (ara[i] > ara[p]) p = i;
        const cami = new Array(W);
        for (let w = W - 1; w >= 0; w--) { cami[w] = p; p = ve[w][p]; }

        // ---- Cada cop, al seu lloc exacte: on encaixa millor l'empremta del bombo d'aquesta cançó
        const cops = [];                    // { t (quadres), t0 (segons el camí), i (número), q (quant s'hi sent) }
        let volta = 0;
        for (let w = 0; w < W; w++) {
            if (w) { const d = cami[w] - cami[w - 1]; if (d > F / 2) volta--; else if (d < -F / 2) volta++; }
            for (let k = 0; k < SALT; k++) { const t0 = (w * SALT + k) * per + cami[w] * pasF; cops.push({ t: t0, t0, i: w * SALT + k + volta, q: 1 }); }
        }
        /** La recta que passa pels cops a..b (mínims quadrats), i fora els que no hi van. `centre`: hi compten més els de prop. */
        const recta = (a, b, centre = -1, ample = 1) => {
            let m = per, h = cops[a].t, fora = 1e9, pes = 0;
            for (let v = 0; v < 4; v++) {
                let s = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
                for (let k = a; k < b; k++) {
                    const c = cops[k], x = c.i - cops[a].i;
                    if (c.q < .2 || (v && Math.abs(c.t - m * x - h) > fora)) continue;
                    const u = centre < 0 ? 0 : (k - centre) / ample, q = c.q * (1 - Math.abs(u) ** 3) ** 3;
                    if (!(q > 0)) continue;
                    s += q; sx += q * x; sy += q * c.t; sxx += q * x * x; sxy += q * x * c.t;
                }
                const D = s * sxx - sx * sx;
                if (s < .5 || D <= .5 * s * s) return v ? { a, m, h, pes } : null;
                m = (s * sxy - sx * sy) / D; h = (sy - m * sx) / s; pes = s; fora = [8, 5, 3.5, 3][v];
            }
            return { a, m, h, pes };
        };
        const CUA = 28, BUSCA = 20, bandesP = [pSub, pCos, pClic], M = 2 * CUA + 1;
        const empremta = () => {
            const e = new Float32Array(M * 3);
            for (const c of cops) if (c.q > .1) { const f = Math.round(c.t) - CUA; if (f >= 0 && f + M < n) for (let b = 0; b < 3; b++) for (let j = 0; j < M; j++) e[b * M + j] += c.q * bandesP[b][f + j]; }
            for (let b = 0; b < 3; b++) { let m = 0; for (let j = 0; j < M; j++) m += e[b * M + j] / M; for (let j = 0; j < M; j++) e[b * M + j] -= m; }
            let z = 0;
            for (const x of e) z += x * x;
            z = Math.sqrt(z) || 1;
            return e.map(x => x / z);
        };
        let marca = null;
        const encaixa = () => { marca = empremta(); for (let volta = 0; volta < 4; volta++) {
            const cor = cops.map(c => {
                const v = new Float32Array(2 * BUSCA + 1), f0 = Math.round(c.t0) - CUA - BUSCA;
                if (f0 < 0 || f0 + M + 2 * BUSCA >= n) return v;
                for (let d = 0; d <= 2 * BUSCA; d++) { let s = 0; for (let b = 0; b < 3; b++) { const p = bandesP[b]; for (let j = 0; j < M; j++) s += marca[b * M + j] * p[f0 + d + j]; } v[d] = s; }
                return v;
            });
            const tots = cor.map(v => Math.max(...v)).sort((x, y) => x - y), ple = tots[Math.floor(tots.length * .8)] || 1;
            cops.forEach((c, k) => {
                // amb els veïns, que un cop tot sol enganya
                const v = new Float32Array(2 * BUSCA + 1), fr = c.t0 - Math.round(c.t0);
                for (let j = -2; j <= 2; j++) { const o = cops[k + j]; if (o && Math.abs((o.t0 - c.t0) - j * per) < 6) { const u = cor[k + j], g = [1, .8, .5][Math.abs(j)]; for (let d = 0; d < v.length; d++) v[d] += u[d] * g; } }
                let bo = 1;
                for (let d = 1; d < v.length - 1; d++) if (v[d] > v[bo]) bo = d;
                const z = v[bo - 1] - 2 * v[bo] + v[bo + 1], q = z < 0 ? Math.max(-.5, Math.min(.5, .5 * (v[bo - 1] - v[bo + 1]) / z)) : 0;
                c.t = c.t0 - fr + bo - BUSCA + q; c.q = Math.max(0, Math.min(1, v[bo] / 3.6 / ple));
            });
            marca = empremta();
            // El camí s'hi acosta, i la volta que ve busca des d'aquí: així segueix un disc que balla
            if (volta < 3) {
                const nou = cops.map((c, k) => { const a = Math.max(0, k - 10), b = Math.min(cops.length, k + 11), l = recta(a, b, k, 11); return l && l.pes > 4 ? l.h + l.m * (c.i - cops[a].i) : null; });
                cops.forEach((c, k) => { if (nou[k] !== null && Math.abs(nou[k] - c.t0) < BUSCA) c.t0 = nou[k]; });
            }
        } };
        encaixa();
        // Una sola recta de cap a cap? Si toca tants bombos com el camí, mana la recta: en un trencament
        // sense bombo el camí pot haver relliscat fins a un xarles, i un tema de màquina no ho fa
        {
            const s2 = new Float32Array(n), Q = Math.round(per / 2);
            for (let f = 3; f < n - 3; f++) s2[f] = (cop[f - 2] + cop[f - 1] + cop[f] + cop[f + 1] + cop[f + 2]) / 5;
            let seu = 0, bo = { s: 0 };
            for (const c of cops) seu += s2[Math.round(c.t0)] || 0;
            const L = Math.floor(n / per), b = new Float32Array(Q + 1);
            for (let d = -.003; d <= .003; d += 3 / n) {
                const m = per * (1 + d), q = Q / m;
                b.fill(0);
                for (let k = 0; k < L; k++) { const t = k * m; for (let j = 0; j < Q; j++) b[j] += s2[Math.round(t + j / q)] || 0; }
                for (let j = 0; j < Q; j++) if (b[j] > bo.s) bo = { s: b[j], m, h: j / q };
            }
            let lluny = 0;
            if (bo.s) for (const c of cops) { const e = (c.t0 - bo.h) / bo.m; lluny = Math.max(lluny, Math.abs(e - Math.round(e))); }
            if (bo.s > .9 * seu && lluny > .06) {
                const i0 = Math.round((cops[0].t0 - bo.h) / bo.m);
                cops.forEach((c, k) => { c.t = c.t0 = bo.h + (i0 + k) * bo.m; c.i = k; c.q = 1; });
                encaixa();
            }
        }
        // Bombo o contratemps? El baix que contesta també ataca, i de vegades amb més clic que el bombo.
        // Però a 90 Hz qui empeny és el bombo: si la força és en un altre lloc del cop, hi anem
        {
            const Q = 40, P = new Float32Array(Q), A = new Float32Array(Q), C = new Float32Array(Q), caixa = new Float32Array(n), sot = new Float32Array(n);
            for (let f = 5; f < n - 8; f++) caixa[f] = Math.max(0, clic[f + 4] + clic[f + 7] - clic[f - 3] - clic[f - 5]);
            for (let f = 5; f < n - 22; f++) { let m = 0; for (let j = 5; j <= 20; j++) m += sub[f + j]; sot[f] = Math.max(0, m / 16 - (sub[f - 1] + sub[f - 3] + sub[f - 5]) / 3); }
            // El cop fort de cada temps, i d'aquests el que és habitual
            const cims = v => { const r = []; for (let x = 0; x + F <= n; x += F) { let m = 0; for (let f = x; f < x + F; f++) if (v[f] > m) m = v[f]; r.push(m); } return percentil(r, .85) || 1e-9; };
            const sE = cims(empenta), sC = cims(caixa), sS = cims(sot);
            for (let k = 0; k + 1 < cops.length; k++) for (let p = 0; p < Q; p++) {
                const f = Math.round(cops[k].t0 + (cops[k + 1].t0 - cops[k].t0) * p / Q);
                if (f < 5 || f >= n - 8) continue;
                let e = 0, h = 0;                    // tot el que hi ha fins al calaix del costat
                for (let j = -(F / 80 | 0); j <= F / 80; j++) { e = Math.max(e, empenta[f + j] / sE); h = Math.max(h, caixa[f + j] / sC, sot[f + j] / sS); }
                P[p] += Math.min(1, e) ** 2; C[p] += Math.min(1, Math.max(e, h)) ** 2; A[p] += pCos[f] + pClic[f] + .5 * pSub[f];
            }
            // I que hi hagi un cop fort sempre, bombo o caixa: al pop i al hip-hop el bombo sol no hi és a tots
            const mP = Math.max(...P) || 1, mC = Math.max(...C) || 1;
            for (let p = 0; p < Q; p++) P[p] = P[p] / mP + C[p] / mC;
            const a = (v, p) => v[(p + 2 * Q) % Q];
            let cim = 0, aqui = 0;
            for (let p = 1; p < Q; p++) if (P[p] > P[cim]) cim = p;
            for (let p = -5; p <= 6; p++) aqui = Math.max(aqui, a(P, p));
            if (aqui < .92 * P[cim]) {
                let on = cim;
                for (let p = cim - 4; p <= cim + 1; p++) if (a(A, p) > a(A, on)) on = p;
                const d = ((on + Q * 1.5) % Q - Q / 2) / Q;
                for (const c of cops) c.t = c.t0 += d * per;
                encaixa();
            }
        }
        // El que se sent com a cop és l'atac: el primer pic fort de l'empremta. Un per a tota
        // la cançó: canviar-lo a mig camí faria ensopegar temes que van a tempo de màquina
        const cim = new Float32Array(M);
        for (let j = 1; j < M - 1; j++) for (let b = 0; b < 3; b++) cim[j] += [1, 1, .8][b] * (marca[b * M + j] * .5 + (marca[b * M + j - 1] + marca[b * M + j + 1]) * .25);
        const alt1 = Math.max(...cim);
        let des = 0;
        for (let j = CUA - 26; j <= CUA + 22; j++) if (cim[j] >= .6 * alt1 && cim[j] >= cim[j - 1] && cim[j] >= cim[j + 1]) { des = j - CUA; break; }
        for (const c of cops) { c.t += des; c.t0 += des; }
        /** Quant val dir que el cop k cau a t: tot si és allà mateix, res a partir de 7 ms. */
        const toca = (k, t) => { const d = (t - cops[k].t) / 3.5; return d > -1 && d < 1 ? cops[k].q * (1 - d * d) : 0; };
        /** Quants bombos cauen on diu la recta, de a a b. */
        const encert = (r, a, b) => { let s = 0; for (let k = a; k < b; k++) s += toca(k, r.h + r.m * (cops[k].i - cops[r.a].i)); return s; };
        /** La millor recta d'un tros: la dels cops, i una mica al voltant. */
        const millor = (a, b) => {
            let r = recta(a, b);
            if (!r) return null;
            r = { ...r, s: encert(r, a, b) };
            const L = cops[b - 1].i - cops[a].i || 1;
            for (const p of [6, 3, 1.5, .7]) for (let v = 0, mou = true; mou && v < 6; v++) {
                mou = false;
                for (const [x, y] of [[p, 0], [-p, 0], [0, p], [0, -p], [p, -p], [-p, p]]) {     // mou una punta, l'altra o totes dues
                    const c = { a, h: r.h + x, m: r.m + (y - x) / L, pes: r.pes }, e = encert(c, a, b);
                    if (e > r.s * 1.002) { r = { ...c, s: e }; mou = true; }
                }
            }
            return r;
        };
        /** Punt a punt, cada vuit cops: per als discos que ballen. */
        const corba = (a, b) => {
            const punts = [];
            for (let k = a; ; k += 8) {
                const c = Math.min(k, b - 1), l = recta(Math.max(a, c - 14), Math.min(b, c + 15), c, 15);
                if (l && l.pes > 1.5) punts.push([l.h + l.m * (cops[c].i - cops[l.a].i), cops[c].i]);
                if (c === b - 1) break;
            }
            const m = punts.length < 2 ? [] : punts.map(([t, i], k) => { const [t2, i2] = punts[k + 1] || punts[k - 1]; return [t, i, i2 === i ? per : (t2 - t) / (i2 - i)]; });
            let s = 0, j = 0;
            if (m.length) for (let k = a; k < b; k++) { while (j + 1 < m.length && m[j + 1][1] <= cops[k].i) j++; s += toca(k, m[j][0] + m[j][2] * (cops[k].i - m[j][1])); }
            return { m, s };
        };
        // Entre salt i salt, com menys trams millor: una recta si explica tant com la corba, dues, quatre… o la corba
        const mapa = [];                    // [quadre, cop, quadres per cop]
        const BE = .93;
        const posaTram = (a, b, fons) => {
            const r = millor(a, b);
            if (!r) { if (mapa.length) mapa.push([cops[a].t0, cops[a].i, mapa[mapa.length - 1][2]]); return; }
            const c = corba(a, b);
            if (r.s >= BE * c.s || b - a < 32 || !c.m.length) { mapa.push([r.h, cops[a].i, r.m]); return; }
            if (fons < 3 && b - a >= 96) {
                let bo = 0, on = -1;
                const pas = Math.max(8, ((b - a) >> 5) & ~3);
                for (let k = a + 32; k <= b - 32; k += pas) { const x = recta(a, k), y = recta(k, b), e = (x ? encert(x, a, k) : 0) + (y ? encert(y, k, b) : 0); if (e > bo) { bo = e; on = k; } }
                if (bo > r.s + .6 * (c.s - r.s)) { posaTram(a, on, fons + 1); posaTram(on, b, fons + 1); return; }
            }
            mapa.push(...c.m);
        };
        const talls = [0];                  // els salts del camí: allà la cançó està tallada
        for (let w = 1; w < W; w++) { const d = Math.abs(cami[w] - cami[w - 1]); if (Math.min(d, F - d) > LL) talls.push(w * SALT); }
        talls.push(cops.length);
        for (let z = 0; z + 1 < talls.length; z++) posaTram(talls[z], talls[z + 1], 0);
        if (!mapa.length) return res;
        // Un últim cop d'ull: hi ha bombos que fan el clic i el sot no arriba fins 50 o 90 ms després, i el camí s'ha posat al sot.
        // Si a la graella no hi pica gairebé res i a prop, sempre al mateix lloc, hi ha un clic net amb cos a sota, el bombo és aquell.
        // Fins a .22 de cop, que a .25 ja hi ha els xarles; i menys de 12 ms no val la pena
        const V = Math.min(48, Math.floor(per * .22)), pica = new Float32Array(2 * V + 1), gruix = new Float32Array(2 * V + 1);
        let vistos = 0;
        for (let k = 0, j = 0; k < cops.length; k++) {
            while (j + 1 < mapa.length && mapa[j + 1][1] <= cops[k].i) j++;
            const f = Math.round(mapa[j][0] + mapa[j][2] * (cops[k].i - mapa[j][1]));
            if (cops[k].q > .1 && f >= V && f + V < n) { vistos++; for (let v = -V; v <= V; v++) { pica[v + V] += pClic[f + v]; gruix[v + V] += pCos[f + v]; } }
        }
        const mig = v => [...v].sort((x, y) => x - y)[V], fonsP = mig(pica) * 5, fonsG = mig(gruix);
        const cinc = j => { let t = -fonsP; for (let v = -2; v <= 2; v++) t += pica[j + v] || 0; return t; };
        const cosA = (a, b) => { let m = 0; for (let j = Math.max(0, a); j <= Math.min(2 * V, b); j++) m = Math.max(m, gruix[j]); return m - fonsG; };
        let on = V, aqui = 0;
        for (let j = 0; j <= 2 * V; j++) if (cinc(j) > cinc(on)) on = j;
        for (let j = V - 2; j <= V + 2; j++) aqui = Math.max(aqui, cinc(j));
        if (Math.abs(on - V) >= 6 && cinc(on) > .5 * vistos && aqui < .5 * cinc(on) && cosA(on - 1, on + 6) > .35 * cosA(0, 2 * V)) {
            const d = on - V + 1;
            for (const m of mapa) m[0] += d;
            for (const c of cops) c.t += d;
        }
        // ---- Compassos i frases. Un tema de ball es munta de 32 en 32 cops: entra i surt gent
        // cada 4, 8, 16 i 32. On canvia el so de debò és on comença una frase
        const lloc = (() => { let j = 0; return i => { while (j + 1 < mapa.length && mapa[j + 1][1] <= i) j++; while (j && mapa[j][1] > i) j--; return mapa[j][0] + (i - mapa[j][1]) * mapa[j][2]; }; })();
        let i0 = mapa[0][1], i1 = mapa[mapa.length - 1][1];
        while (lloc(i0 - 1) >= 0) i0--;
        while (lloc(i0) < -.02 * per) i0++;
        while (lloc(i1 + 1) < n - 2) i1++;
        const T = i1 - i0, J = 8, trets = new Float32Array(T * J), cau = new Float32Array(T), ple = new Float32Array(T);
        [cop90, cos, clic, alt].forEach((e, b) => {
            const terra = percentil(e, .9) * .06 + 1e-7;
            for (let k = 0; k < T; k++) {
                const a = Math.max(0, Math.round(lloc(i0 + k))), z = Math.min(n, Math.round(lloc(i0 + k + 1))), m = (a + z) >> 1;
                let x = 0, y = 0;
                for (let f = a; f < m; f++) x += e[f];
                for (let f = m; f < z; f++) y += e[f];
                trets[k * J + b * 2] = Math.log(x / Math.max(1, m - a) + terra) - Math.log(terra); trets[k * J + b * 2 + 1] = Math.log(y / Math.max(1, z - m) + terra) - Math.log(terra);
                ple[k] += (x + y) ** 2;
            }
        });
        for (let k = 0; k < T; k++) { const f = Math.round(lloc(i0 + k)); for (let j = -5; j <= 5; j++) cau[k] = Math.max(cau[k], empenta[f + j] || 0); ple[k] = Math.sqrt(ple[k]); }
        const fortB = percentil(cau, .8) || 1e-9, fortP = percentil(ple, .95) || 1e-9;
        const canvi = new Float32Array(T + 1);
        for (const [L, w] of [[4, 1], [8, 1], [16, .6]]) for (let j = 0; j < J; j++) {
            const ac = new Float32Array(T + 1);
            for (let k = 0; k < T; k++) ac[k + 1] = ac[k] + trets[k * J + j];
            for (let k = 2; k < T - 1; k++) { const a = Math.max(0, k - L), b = Math.min(T, k + L); canvi[k] += w * Math.max(0, Math.abs((ac[b] - ac[k]) / (b - k) - (ac[k] - ac[a]) / (k - a)) - .12); }
        }
        const nou = new Float32Array(T);
        for (let k = 0; k < T; k++) { let m = 0; for (let j = -3; j <= 3; j++) if (j) m = Math.max(m, canvi[k + j] || 0); nou[k] = Math.max(0, canvi[k] - .8 * m) * 3 + (canvi[k] >= m ? .5 * canvi[k] : 0); }
        const gran = percentil(nou, .97) || 1, PF = 32, SALTA = 5;
        const premi = Float32Array.from({ length: PF }, (_, s) => s === 0 ? 1.15 : s === 16 ? 1 : s % 8 === 0 ? .8 : s % 4 === 0 ? .4 : s % 2 === 0 ? -.3 : -.45);
        let vf = new Float32Array(PF);
        const vingut = new Uint8Array(T * PF);
        for (let k = 0; k < T; k++) {
            let bo = 0;
            for (let q = 1; q < PF; q++) if (vf[q] > vf[bo]) bo = q;
            const w = new Float32Array(PF), x = Math.min(1.5, nou[k] / gran);
            for (let q = 0; q < PF; q++) { const p = (q + PF - 1) % PF, salt = vf[bo] - SALTA; let v = vf[p]; vingut[k * PF + q] = p; if (k && q % 8 === 0 && salt > v) { v = salt; vingut[k * PF + q] = bo; } w[q] = v + x * premi[q]; }
            vf = w;
        }
        let q = 0;
        for (let i = 1; i < PF; i++) if (vf[i] > vf[q]) q = i;
        const pos = new Uint8Array(T);
        for (let k = T - 1; k >= 0; k--) { pos[k] = q; q = vingut[k * PF + q]; }
        // Els cops es numeren perquè el 0, el 32, el 64… obrin frase; si hi ha un tall estrany, `frase` diu on torna a comptar
        const des0 = pos[0] - i0;
        res.mapa = mapa.map(([t, i, m]) => [t / FPS, i + des0, m / FPS]);
        res.inici = pos[0];
        res.frase = [[pos[0], pos[0]]];
        for (let k = 1; k < T; k++) if (pos[k] !== (pos[k - 1] + 1) % PF) res.frase.push([k + pos[0], pos[k]]);
        res.forca = Uint8Array.from(ple, (x, k) => Math.min(127, Math.round(100 * x / fortP)) | (cau[k] > .4 * fortB ? 128 : 0));
        const mm = mapa.map(x => x[2]).sort((x, y) => x - y);
        res.bpm = Math.round(6000 * FPS / (mapa.length < 4 ? mapa[0][2] : mm[mm.length >> 1])) / 100;
        for (let k = 0; k < T; k++) if (pos[k] % 4 === 0 && lloc(i0 + k) >= 0) { res.primer = lloc(i0 + k) / FPS; break; }
        // Quants dels cops que s'hi senten cauen on diu el mapa
        let be = 0, tots = 1e-9;
        for (const c of cops) if (c.q > .15) { const d = (c.t - lloc(c.i)) / 5; tots += c.q; if (d > -1 && d < 1) be += c.q; }
        res.confianca = be / tots * Math.min(1, tots / cops.length * 2);
        return res;
    }

    /** El tram del mapa on cau x (k = 0: segons; k = 1: cop). */
    const tram = (mapa, x, k) => { let a = 0, b = mapa.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (mapa[m][k] <= x) a = m; else b = m - 1; } return mapa[a]; };
    const copDe = (mapa, s) => { const [t, i, m] = tram(mapa, s, 0); return i + (s - t) / m; };
    const segonsDe = (mapa, cop) => { const [t, i, m] = tram(mapa, cop, 1); return t + (cop - i) * m; };
    /** En quin dels 32 cops de la frase som. */
    const posicio = (frase, cop) => { let [b, q] = frase[0] || [0, 0]; for (const f of frase) if (f[0] <= cop) [b, q] = f; return ((Math.floor(cop) - b + q) % 32 + 32) % 32; };
    /** Els cops que cauen entre dos segons, per dibuixar-los: [segons, 0 cop · 1 compàs · 2 frase]. */
    function copsEntre({ mapa, frase }, s0, s1) {
        const r = [];
        if (!mapa || !mapa.length) return r;
        for (let k = Math.ceil(copDe(mapa, s0)), fi = Math.min(copDe(mapa, s1), k + 400); k <= fi; k++) { const q = posicio(frase || [], k); r.push([segonsDe(mapa, k), q % 16 === 0 ? 2 : q % 4 === 0 ? 1 : 0]); }
        return r;
    }

    const api = { analitza, copDe, segonsDe, posicio, copsEntre };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJRitme = api;
})(typeof window !== 'undefined' ? window : globalThis);
