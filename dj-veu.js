/*
 * DJ, LA VEU — on canten, i on hi ha melodia
 *
 * Dues veus alhora no s'entenen, i una melodia a sobre d'una altra grinyola. Aquí s'escolta cada
 * cançó i es diu, quatre cops per segon, com de segur és que hi ha algú cantant i quanta melodia hi ha.
 *
 * El que delata una gola és que el to rellisca: una tecla va d'una nota a l'altra d'un salt i s'hi
 * queda quieta. Es mira quant es mou l'espectre, en tres bandes, i quin color té, i se sumen amb
 * uns pesos apresos de cançons amb la lletra sincronitzada i d'instrumentals. Un sintetitzador que
 * rellisca encara l'enganya algun cop: és una pista, no una certesa.
 */
(function (root) {
    'use strict';

    /**
     * `mono`: la cançó, a `sr` mostres per segon. Torna { pas, veu, mel }: 0…100, cada `pas` segons.
     * Corre dins d'un Worker: res de fora.
     */
    function escoltaVeu(mono, sr) {
        const PES = { mig: [1.033, 3.529, -0.3586, 0.3056, 0.948, -2.096, -1.637, -0.3467, 0.6155, -3.78, 0.6998, 4.236, 1.492, 1.046, 1.551, -1.481, -1.576, 1.95, 1.964, 1.386, -3.747, 6.093], balla: [-2.066, 3.261, -4.09, 11.95, 21.09, 1.62, 3.668, 20.09, 7.149, -4.792, 24.08, 1.152, -4.988, 1.152, -0.3887, 0.3062, 0.9636, 2.634, -4.037, -0.5655, -3.991, 0.7307], biaix: -8.368 };
        function mirades(mono, sr) {
            const Q = Math.max(1, Math.round(sr / 22050)), hz = sr / Q, N = 4096, H = 2048, L = Math.floor(mono.length / Q), T = Math.max(0, Math.floor((L - N) / H) + 1), NC = 13, NM = 26, NB = 3, NF = NC + NB * 3 + 1;
            const x = new Float32Array(T * NF), fin = new Float32Array(N), re = new Float64Array(N), im = new Float64Array(N), cs = new Float64Array(N / 2), sn = new Float64Array(N / 2), rev = new Uint16Array(N);
            for (let i = 0; i < N; i++) { fin[i] = .5 - .5 * Math.cos(2 * Math.PI * i / N); let r = 0; for (let b = 0; b < 12; b++) if (i >> b & 1) r |= 1 << (11 - b); rev[i] = r; }
            for (let i = 0; i < N / 2; i++) { cs[i] = Math.cos(2 * Math.PI * i / N); sn[i] = -Math.sin(2 * Math.PI * i / N); }
            const fft = () => { for (let m = 2; m <= N; m <<= 1) { const h = m >> 1, s = N / m; for (let i = 0; i < N; i += m) for (let k = 0; k < h; k++) { const a = i + k, b = a + h, c = cs[k * s], d = sn[k * s], u = re[b] * c - im[b] * d, v = re[b] * d + im[b] * c; re[b] = re[a] - u; im[b] = im[a] - v; re[a] += u; im[a] += v; } } };
            const mel = f => 1127 * Math.log(1 + f / 700), im1 = m => 700 * (Math.exp(m / 1127) - 1), vores = Array.from({ length: NM + 2 }, (_, i) => im1(mel(150) + (mel(9000) - mel(150)) * i / (NM + 1)) / hz * N);
            // Tres bandes en passos de vint-i-cinc cèntims
            const bandes = [[250, 700], [700, 2000], [2000, 5500]].map(([a, b]) => Array.from({ length: Math.round(48 * Math.log2(b / a)) }, (_, i) => a * Math.pow(2, i / 48) / hz * N));
            const ant = bandes.map(b => new Float64Array(b.length)), ara = bandes.map(b => new Float64Array(b.length)), P = new Float64Array(N / 2), M = new Float64Array(NM);
            for (let t = 0; t < T; t++) {
                if (t % 2 === 0) {
                    const dos = t + 1 < T;
                    for (let i = 0; i < N; i++) { const p = (t * H + i) * Q, r = dos ? p + H * Q : p; let s = 0, u = 0; for (let k = 0; k < Q; k++) { s += mono[p + k]; if (dos) u += mono[r + k]; } const j = rev[i]; re[j] = s / Q * fin[i]; im[j] = u / Q * fin[i]; }
                    fft();
                }
                const g = t % 2 ? -1 : 1;
                let tot = 1e-9;
                for (let i = 0; i < N / 2; i++) { const j = (N - i) % N, a = (g > 0 ? re[i] + re[j] : im[i] + im[j]) / 2, b = (g > 0 ? im[i] - im[j] : re[j] - re[i]) / 2; P[i] = Math.sqrt(a * a + b * b); tot += P[i] * P[i]; }
                for (let m = 0; m < NM; m++) { const a = vores[m], b = vores[m + 1], c = vores[m + 2]; let s = 1e-6; for (let i = Math.ceil(a); i <= c; i++) s += P[i] * P[i] * (i < b ? (i - a) / (b - a) : (c - i) / (c - b)); M[m] = Math.log(s); }
                const o = t * NF;
                for (let c = 0; c < NC; c++) { let s = 0; for (let m = 0; m < NM; m++) s += M[m] * Math.cos(Math.PI * c * (m + .5) / NM); x[o + c] = s / NM; }
                bandes.forEach((b, k) => {
                    const A = ant[k], R = ara[k], n = b.length;
                    let lg = 0, sm = 0, mig = 0;
                    for (let i = 0; i < n; i++) { const p = Math.floor(b[i]), f = b[i] - p, v = P[p] * (1 - f) + P[p + 1] * f; R[i] = v; lg += Math.log(v + 1e-6); sm += v; }
                    mig = sm / n;
                    for (let i = 0; i < n; i++) R[i] = Math.max(0, R[i] - mig);
                    let bo = -1, on = 0, zero = 0;
                    for (let d = -4; d <= 4; d++) { let s = 0, aa = 1e-9, bb = 1e-9; for (let i = 4; i < n - 4; i++) { const u = A[i], v = R[i + d]; s += u * v; aa += u * u; bb += v * v; } const v = s / Math.sqrt(aa * bb); if (d === 0) zero = v; if (v > bo) { bo = v; on = d; } }
                    x[o + NC + k * 3] = Math.abs(on) * Math.max(0, bo); x[o + NC + k * 3 + 1] = zero; x[o + NC + k * 3 + 2] = lg / n - Math.log(mig + 1e-6);
                    A.set(R);
                });
                x[o + NF - 1] = Math.log(tot);
            }
            return { pas: H / hz, NF, T, x };
        }
        const { pas, NF, T, x } = mirades(mono, sr), veu = new Uint8Array(T), mel = new Uint8Array(T), W = 7, NP = PES.mig.length;
        if (!T) return { pas, veu, mel };
        // El volum es compta des del que té la cançó quan va forta
        const forts = Array.from({ length: T }, (_, t) => x[t * NF]).sort((a, b) => a - b), dalt = forts[Math.floor((T - 1) * .9)];
        for (let t = 0; t < T; t++) x[t * NF] -= dalt;
        const s = new Float64Array(NP), q = new Float64Array(NP), suma = (t, k) => { for (let i = 0; i < NP; i++) { const v = x[t * NF + i]; s[i] += k * v; q[i] += k * v * v; } };
        for (let t = 0; t < Math.min(T, W); t++) suma(t, 1);
        for (let t = 0; t < T; t++) {
            if (t + W < T) suma(t + W, 1);
            if (t - W - 1 >= 0) suma(t - W - 1, -1);
            const n = Math.min(T, t + W + 1) - Math.max(0, t - W);
            let v = PES.biaix;
            for (let i = 0; i < NP; i++) { const m = s[i] / n; v += PES.mig[i] * m + PES.balla[i] * Math.sqrt(Math.max(0, q[i] / n - m * m)); }
            const callat = Math.max(0, Math.min(1, (x[t * NF] + 6) / 3));       // en silenci no canta ningú
            veu[t] = Math.round(100 * callat / (1 + Math.exp(-v)));
            mel[t] = Math.round(100 * callat * Math.max(0, Math.min(1, (-.12 - s[18] / n) / .45)));
        }
        return { pas, veu, mel };
    }

    const api = { escoltaVeu };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJVeu = api;
})(typeof window !== 'undefined' ? window : globalThis);
