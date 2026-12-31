/*
 * DJ, EL MOTOR — dos plats, el ritme de cada cançó i la mescla
 *
 * nucliPlats corre dins de l'AudioWorklet: té les dues cançons senceres i en llegeix
 * cada mostra. Per això els bucles no es noten, el disc es pot girar amb la mà i
 * MAGIC quadra els cops exactes i els hi manté. També hi té els canals de la taula
 * (guany, tres bandes, filtres, eco, volum i crossfader), i així una mescla la mou un sol
 * rellotge, el del so: el motor li dona la línia escrita i no hi torna a dir res.
 * El ritme el troba dj-ritme.js; la mescla l'escriu dj-rutines.js.
 *
 * Tot es mou amb ordres (fes('a.play'), fes('creuat', .5)): la pantalla i, més
 * endavant, una mesa connectada en diuen les mateixes.
 */
(function (root) {
    'use strict';
    const Ritme = root.DJRitme || (typeof require !== 'undefined' ? require('./dj-ritme.js') : null);
    const Veu = root.DJVeu || (typeof require !== 'undefined' ? require('./dj-veu.js') : null);
    const Generes = root.DJGeneres || (typeof require !== 'undefined' ? require('./dj-generes.js') : null);
    const Moments = root.DJMoments || (typeof require !== 'undefined' ? require('./dj-moments.js') : null);
    const { sortida, desDOn, obertura } = root.DJEstructura || (typeof require !== 'undefined' ? require('./dj-estructura.js') : null);
    const Rutines = root.DJRutines || (typeof require !== 'undefined' ? require('./dj-rutines.js') : null);
    const Gestos = root.DJGestos || (typeof require !== 'undefined' ? require('./dj-gestos.js') : null);
    const Mostres = root.DJMostres || (typeof require !== 'undefined' ? require('./dj-mostres.js') : null);

    // ------------------------------------------------------------------ nucli
    /**
     * Els dos plats i el seu canal de la taula. Sense res de fora: el seu text s'envia tal qual a
     * l'AudioWorklet. Tot el que mou una mescla (plats, bucles, bandes, filtres, volum, eco i
     * crossfader) és aquí dins perquè ho mogui un sol rellotge: el de les mostres.
     */
    function nucliPlats() {
        const FOS = 256;                                  // mostres de fosa en cada salt
        const TROS = 32;                                  // cada quantes mostres es miren la línia i els mandos
        const nou = () => ({
            canals: null, len: 0, pos: 0, v: 0, vel: 1, toca: false, ma: false, obj: 0,
            bpm: 0, primer: 0, mapa: null, segueix: null, corr: 0, bucle: null, fi: false, frena: false, grata: null,
            empenta: 0, signe: 1, slip: false, ombra: null, rampa: null, gira: null,
            salts: 0,                                     // cops que ha saltat: amb ells, el compte no s'atura en un bucle
            cap: 0, ant: 0, antPas: 0, fos: 0, fosN: FOS, sem: 1,       // per on es llegeix, el tros que s'apaga, i com s'assemblen
            to: 0, pas: 1, mut: 1,                        // semitons amunt o avall, quant s'avança llegint a cada mostra, i si una volta enfilada ja calla
            clau: false, enClau: false, mira: 0, atac: null, pica: false,       // l'últim cop que s'ha mirat, i si hi pica res
        });
        const lim = (x, a, b) => Math.max(a, Math.min(b, x));
        const frac = x => x - Math.floor(x);
        /** La graella és elàstica: trams [mostra, cop, mostres per cop]. k = 0 busca per mostra; 1, per cop. */
        const tram = (mapa, x, k) => { let a = 0, b = mapa.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (mapa[m][k] <= x) a = m; else b = m - 1; } return mapa[a]; };
        const copDe = (d, pos) => { const t = tram(d.mapa, pos, 0); return t[1] + (pos - t[0]) / t[2]; };
        const llocDe = (d, cop) => { const t = tram(d.mapa, cop, 1); return t[0] + (cop - t[1]) * t[2]; };
        /** `temps` cops més enllà de `pos`, exacte si no es canvia de tram. */
        const mou = (d, pos, temps) => { const t = tram(d.mapa, pos, 0), c = t[1] + (pos - t[0]) / t[2] + temps; return tram(d.mapa, c, 1) === t ? pos + temps * t[2] : llocDe(d, c); };

        // ---- Els mandos, 0…1, i el que volen dir
        /** Només un a cada punta. Suau (corba 0): els dos a tope al mig. Seca (1): a tope de seguida, per tallar. */
        const guanyCreuat = (x, corba = 0) => { const n = corba > .5 ? 16 : 2; return [Math.min(1, n * (1 - x)), Math.min(1, n * x)].map(g => Math.sin(g * Math.PI / 2)); };
        /** Potenciòmetre d'equalitzador: 0 talla, .5 pla, 1 puja 9 dB. */
        const eqDb = v => (v <= .5 ? (v < .01 ? -60 : -30 * Math.pow(1 - v * 2, 1.4)) : (v - .5) * 18);
        /** Dos filtres alhora, 0 obert…1 tancat: el que es menja els greus i el que es menja els aguts. */
        const hzGreus = a => (a < .04 ? 10 : 20 * Math.pow(350, a));
        const hzAguts = a => (a < .04 ? 20000 : 18000 * Math.pow(.005, a));
        /** El botó FILTER els mou tots dos: cap a l'esquerra, els aguts; cap a la dreta, els greus. */
        const filtreDe = v => { const x = (v - .5) * 2; return { hp: Math.max(0, x), lp: Math.max(0, -x) }; };
        // pong: l'eco va d'un costat a l'altre; ecoT: cada quants cops, o 0, el de la taula; aire: un vent que puja
        // to: semitons, sense tocar el tempo; bomba: quant s'aparta a cada bombo de l'altra; gel: la cua de la sala es queda quieta
        const MANDOS = { vol: 1, baix: .5, mig: .5, alt: .5, filtre: .5, hp: 0, lp: 0, eco: 0, pong: 0, ecoT: 0, rev: 0, aire: 0, to: 0, bomba: 0, gel: 0, costat: 0 };       // costat: -1…1, cap on va qui canta
        const CORBES = {
            lineal: x => x,
            s: x => x * x * (3 - 2 * x),
            exp: x => (Math.exp(4 * x) - 1) / (Math.exp(4) - 1),
            potencia: x => Math.sin(x * Math.PI / 2),
            escala: x => (x < 1 ? 0 : 1),
        };

        /** Un biquad estèreo. Les fórmules són les del BiquadFilterNode: sona igual que sempre. */
        class Banda {
            constructor(sr) { this.sr = sr; this.b0 = 1; this.b1 = this.b2 = this.a1 = this.a2 = 0; this.p = this.q = this.r = this.s = 0; this.clau = null; }
            posa(tipus, hz, x) {                          // x: dB a les bandes, Q als filtres
                const clau = hz * 1e3 + x;
                if (clau === this.clau) return;
                this.clau = clau;
                const w = 2 * Math.PI * Math.min(hz, this.sr * .46) / this.sr, c = Math.cos(w), s = Math.sin(w);
                let b0, b1, b2, a0, a1, a2;
                if (tipus < 2) {                          // 0 menja greus, 1 menja aguts
                    const al = s / (2 * x), k = tipus ? 1 - c : 1 + c;
                    b0 = b2 = k / 2; b1 = tipus ? k : -k; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al;
                } else {
                    const A = Math.pow(10, x / 40);
                    if (tipus === 3) { const al = s / 1.4; b0 = 1 + al * A; b1 = a1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
                    else {
                        const g = s * Math.SQRT2 * Math.sqrt(A), m = tipus === 2 ? 1 : -1;       // 2 greus, 4 aguts
                        b0 = A * (A + 1 - m * (A - 1) * c + g); b1 = 2 * m * A * (A - 1 - m * (A + 1) * c); b2 = A * (A + 1 - m * (A - 1) * c - g);
                        a0 = A + 1 + m * (A - 1) * c + g; a1 = -2 * m * (A - 1 + m * (A + 1) * c); a2 = A + 1 + m * (A - 1) * c - g;
                    }
                }
                this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
            }
            passa(E, D, n) {
                const { b0, b1, b2, a1, a2 } = this;
                let { p, q, r, s } = this;
                for (let i = 0; i < n; i++) {
                    const x = E[i], y = b0 * x + p; p = b1 * x - a1 * y + q; q = b2 * x - a2 * y; E[i] = y;
                    const u = D[i], v = b0 * u + r; r = b1 * u - a1 * v + s; s = b2 * u - a2 * v; D[i] = v;
                }
                const net = v => (Math.abs(v) < 1e-18 ? 0 : v);
                this.p = net(p); this.q = net(q); this.r = net(r); this.s = net(s);
            }
        }

        /**
         * Una sala gran: quatre passadissos que s'envien el so els uns als altres i cada volta el tornen més
         * fosc i més fluix. Els greus no hi entren, que la mescla que ve els necessita nets.
         */
        class Sala {
            constructor(sr) {
                this.l = [1687, 2053, 2389, 2803].map(n => { const N = Math.round(n * sr / 48000); return { x: new Float32Array(N), N, i: 0, g: Math.pow(10, -3 * N / (2.6 * sr)), b: 0 }; });
                this.d = [241, 577].map(n => ({ x: new Float32Array(Math.round(n * sr / 48000)), i: 0 }));
                this.kB = 1 - Math.exp(-2 * Math.PI * 260 / sr); this.kF = 1 - Math.exp(-2 * Math.PI * 5200 / sr); this.b = this.c = 0;
            }
            buida() { for (const l of this.l) { l.x.fill(0); l.b = 0; } for (const d of this.d) d.x.fill(0); this.b = this.c = 0; }
            /** Hi entra una mostra; en surten els dos costats, a this.e i this.r. `gel`: 1, no hi entra res i el que hi ha no s'apaga. */
            passa(x, gel = 0) {
                x *= 1 - gel; this.b += (x - this.b) * this.kB; x -= this.b; this.c += (x - this.c) * this.kB; x -= this.c;
                for (const d of this.d) { const y = d.x[d.i], v = x + y * .6; d.x[d.i] = v; x = y - v * .6; if (++d.i === d.x.length) d.i = 0; }
                const g = l => l.g + (.99998 - l.g) * gel, kF = this.kF + (1 - this.kF) * gel;
                const [a, b, c, e] = this.l, ya = a.x[a.i] * g(a), yb = b.x[b.i] * g(b), yc = c.x[c.i] * g(c), ye = e.x[e.i] * g(e), m = (ya + yb + yc + ye) * .5;
                const entra = (l, v) => { l.b += (v - l.b) * kF; l.x[l.i] = l.b; if (++l.i === l.N) l.i = 0; };
                entra(a, x + ya - m); entra(b, x + yb - m); entra(c, x + yc - m); entra(e, x + ye - m);
                this.e = (ya + yc) * .8; this.r = (yb + ye) * .8;
            }
        }

        /** El canal de la taula d'un plat: és de la taula, no de la cançó. */
        class Canal {
            constructor(sr) {
                this.sr = sr;
                this.m = { ...MANDOS };                   // on ha d'anar cada mando
                this.fix = { guany: 1, mates: [false, false, false], ecoFx: 0, ecoTemps: .75 };
                this.s = null;                            // on és ara mateix, passant-hi suaument
                this.t = [0, 1, 2].map(() => new Float64Array(15)); this.g = 0; this.kG = Math.tan(Math.PI * 170 / sr); this.pas = [0, 0, 0];
                this.b = [0, 1, 2, 3, 4, 5].map(() => new Banda(sr));
                this.r = [0, 1].map(() => new Float32Array(Math.ceil(sr * 2))); this.w = 0; this.ret = 0; this.cua = 0; this.viu = 0;
                this.sala = null; this.cuaS = 0; this.dau = 12345; this.f = new Float64Array(4);
                this.E = new Float32Array(TROS); this.D = new Float32Array(TROS); this.vE = new Float32Array(TROS); this.vD = new Float32Array(TROS); this.wE = new Float32Array(TROS); this.wD = new Float32Array(TROS);
            }
            vull(creuat) {
                const { m, fix } = this, f = filtreDe(m.filtre), hp = Math.max(m.hp, f.hp), lp = Math.max(m.lp, f.lp), eq = (k, i) => (fix.mates[i] ? -60 : eqDb(m[k]));
                const v = this.t[0];
                v[0] = fix.guany; v[1] = m.vol * m.vol; v[2] = eq('baix', 0); v[3] = eq('mig', 1); v[4] = eq('alt', 2);
                v[5] = Math.log2(hzGreus(hp)); v[6] = hp; v[7] = Math.log2(hzAguts(lp)); v[8] = lp; v[9] = Math.max(m.eco, fix.ecoFx) * .8; v[10] = creuat; v[11] = m.rev; v[12] = m.aire; v[13] = m.gel; v[14] = m.costat;
                return v;
            }
            /**
             * Qui canta és gairebé sempre al mig del so: aquell tros, de 170 Hz en amunt, es porta cap a un costat i a l'altre no hi queda.
             * Els greus i el que ja era als costats no es mouen. El mig es parteix amb dos filtres que, sumats, el tornen sencer.
             */
            passeja(E, D, n, c, z) {
                const k = this.kG, kb = k / (1 + k), ka = (k - 1) / (k + 1), p = this.pas, dc = (z - c) / n, pg = 1 / (this.sr * .02), viu = Math.abs(z) > 1e-4 || Math.abs(c) > 1e-4 ? 1 : 0;
                if (this.g <= 0) p.fill(0);
                for (let i = 0; i < n; i++) {
                    c += dc; this.g = lim(this.g + (viu ? pg : -pg), 0, 1);
                    const m = (E[i] + D[i]) * .5, l = kb * (m + p[0]) - ka * p[1], g = kb * (l + p[1]) - ka * p[2];
                    p[0] = m; p[1] = l; p[2] = g;
                    const v = m - 2 * l + g, q = this.g, e = c > 0 ? 1 - c : 1 - .41 * c, d = c < 0 ? 1 + c : 1 + .41 * c;
                    E[i] += q * (g - e * v - m); D[i] += q * (g - d * v - m);
                }
            }
            /**
             * `sona`: en surt so del plat. `per`: mostres reals per cop, per a l'eco. `k`: com de ràpid segueixen els mandos; `kf`, els faders.
             * Net, a vE i vD, després del volum. El que tornen l'eco, la sala i el vent, a wE i wD: hi entra el que
             * passa pels dos faders, i en surt sencer. Així un cop de fader deixa la cua flotant.
             */
            fes(n, sona, per, creuat, k, kf = k) {
                const v = this.vull(creuat), { E, D, vE, vD, wE, wD, b } = this;
                if (sona) this.viu = this.sr * .3;        // el que queda dins dels filtres
                if (!this.s || (!sona && this.viu <= 0 && this.cua <= 0 && this.cuaS <= 0 && this.m.aire < 1e-3)) { (this.s = this.s || this.t[1]).set(v); this.ret = 0; return false; }
                const a = this.s, z = this.s = a === this.t[1] ? this.t[2] : this.t[1];
                for (let i = 0; i < 15; i++) z[i] = Math.abs(v[i] - a[i]) < 1e-5 ? v[i] : a[i] + (v[i] - a[i]) * (i === 1 || i === 10 ? kf : k);
                for (let i = 0, g = a[0], dg = (z[0] - g) / n; i < n; i++) { g += dg; E[i] *= g; D[i] *= g; }
                for (const x of [b[0], b[5]]) x.posa(2, 180, z[2] / 2); b[1].posa(3, 1000, z[3]); b[2].posa(4, 3500, z[4]);
                b[3].posa(0, Math.pow(2, z[5]), .707 + .4 * Math.min(1, z[6] * 4)); b[4].posa(1, Math.pow(2, z[7]), .707 + .4 * Math.min(1, z[8] * 4));
                for (const x of b) x.passa(E, D, n);
                if (Math.abs(z[14]) > 1e-4 || Math.abs(a[14]) > 1e-4 || this.g > 0) this.passeja(E, D, n, a[14], z[14]);
                this.viu -= n;
                let g = a[1], e = a[9], h = a[10];
                const dg = (z[1] - g) / n, de = (z[9] - e) / n, dh = (z[10] - h) / n;
                wE.fill(0); wD.fill(0);
                if (z[9] > 1e-4 || this.cua > 0) {
                    const N = this.r[0].length, [rE, rD] = this.r, vol = lim(per * (this.m.ecoT || this.fix.ecoTemps), 64, N - 4), q = this.m.pong;
                    if (!this.ret) this.ret = vol;
                    let pic = z[9];
                    for (let i = 0; i < n; i++) {
                        g += dg; e += de; h += dh; this.ret += (vol - this.ret) * .0004;
                        const p = this.w - this.ret + N, j = Math.floor(p), f = p - j, u = j % N, o = (j + 1) % N, yE = rE[u] + (rE[o] - rE[u]) * f, yD = rD[u] + (rD[o] - rD[u]) * f;
                        // Amb pong, entra per l'esquerra i cada volta canvia de costat
                        const u1 = e * g * h, mE = E[i] + q * .5 * (D[i] - E[i]), mD = D[i] * (1 - q);
                        rE[this.w] = mE * u1 + (yE + q * (yD - yE)) * .55; rD[this.w] = mD * u1 + (yD + q * (yE - yD)) * .55;
                        this.w = (this.w + 1) % N;
                        vE[i] = E[i] * g; vD[i] = D[i] * g; wE[i] = yE; wD[i] = yD;
                        const u2 = Math.abs(yE) + Math.abs(yD); if (u2 > pic) pic = u2;
                    }
                    if (pic > 1e-4) this.cua = N; else this.cua -= n;
                    if (this.cua <= 0) { rE.fill(0); rD.fill(0); this.ret = 0; }
                } else for (let i = 0; i < n; i++) { g += dg; vE[i] = E[i] * g; vD[i] = D[i] * g; }
                if (z[11] > 1e-4 || z[13] > 1e-3 || this.cuaS > 0) {
                    if (!this.sala) this.sala = new Sala(this.sr);
                    let v = a[11], pic = z[11], q = a[13];
                    const dv = (z[11] - v) / n, dq = (z[13] - q) / n;
                    h = a[10];
                    for (let i = 0; i < n; i++) { v += dv; h += dh; q += dq; this.sala.passa((vE[i] + vD[i]) * .5 * v * h, q); wE[i] += this.sala.e; wD[i] += this.sala.r; const p = Math.abs(this.sala.e); if (p > pic) pic = p; }
                    if (pic > 1e-4) this.cuaS = this.sr * .1; else if ((this.cuaS -= n) <= 0) this.sala.buida();
                }
                if (z[12] > 1e-3) {                       // soroll que puja de to i de força
                    const x = z[12], w = 2 * Math.sin(Math.PI * Math.min(300 * Math.pow(28, x), this.sr * .16) / this.sr), f = this.f;
                    let v = a[12] * a[12];
                    const dv = (x * x - v) / n;
                    for (let i = 0; i < n; i++) {
                        v += dv;
                        for (let c = 0; c < 2; c++) {
                            this.dau = (Math.imul(this.dau, 1103515245) + 12345) & 0x7fffffff;
                            const s = this.dau / 0x3fffffff - 1, o = c * 2; f[o] += w * f[o + 1]; const h = s - f[o] - .7 * f[o + 1]; f[o + 1] += w * h;
                            (c ? wD : wE)[i] += f[o + 1] * v * .17;
                        }
                    }
                }
                this.c0 = a[10]; this.c1 = z[10];
                return true;
            }
        }

        /**
         * La festa: el que un DJ dispara des dels pads i que no surt de cap de les dues cançons. Una caixa que redobla cap a la
         * caiguda, i l'esclat de plats quan cau. Res per sota de 150 Hz: allà hi ha el bombo que ve.
         */
        class Festa {
            constructor(sr) {
                this.sr = sr; this.dau = 777; this.v = [0, 1].map(() => ({ n: 1e9, f: 0, to: 1, a: 0, b: 0 })); this.q = 0;
                this.e = { n: 1e9, f: 0 }; this.kP = 1 - Math.exp(-2 * Math.PI * 1500 / sr); this.kE = 1 - Math.exp(-2 * Math.PI * 2600 / sr); this.h = new Float64Array(4); this.viu = 0;
            }
            caixa(f, to) { const v = this.v[this.q ^= 1]; v.n = 0; v.f = f; v.to = Math.pow(2, to / 12); v.a = v.b = 0; this.viu = this.sr; }
            esclat(f) { this.e.n = 0; this.e.f = f; this.viu = this.sr * 4; }
            fes(E, D, i0, n) {
                if (this.viu <= 0) return;
                this.viu -= n;
                const { sr, h, e } = this, w = 2 * Math.PI / sr, soroll = () => { this.dau = (Math.imul(this.dau, 1103515245) + 12345) & 0x7fffffff; return this.dau / 0x3fffffff - 1; };
                for (let i = 0; i < n; i++) {
                    const s = [soroll(), soroll()];
                    let cos = 0, fil = 0;
                    for (const v of this.v) {
                        if (v.n++ > sr * .5) continue;
                        const t = v.n / sr, puja = Math.min(1, t * 2000);
                        v.a += w * 188 * v.to * (1 + .5 * Math.exp(-t * 90)); v.b += w * 334 * v.to;
                        cos += v.f * puja * (Math.sin(v.a) * .55 + Math.sin(v.b) * .3) * Math.exp(-t * 26); fil += v.f * puja * Math.exp(-t * 17);
                    }
                    let plat = 0;
                    if (e.n++ < sr * 4) { const t = e.n / sr; plat = e.f * Math.min(1, t * 1500) * (.6 * Math.exp(-t * 7) + .4 * Math.exp(-t * 1.9)); }
                    for (let c = 0; c < 2; c++) {
                        h[c] += (s[c] - h[c]) * this.kP; h[c + 2] += (s[c] - h[c + 2]) * this.kE;
                        (c ? D : E)[i0 + i] += (cos + (s[c] - h[c]) * fil * .75) * .34 + (s[c] - h[c + 2]) * plat * .3;
                    }
                }
            }
        }

        class Plats {
            constructor(sr) { this.sr = sr; this.festa = new Festa(sr); this.caixa = 0; this.caixaN = 4; this.caixaTo = 0; this.mestre = this.mestreAra = 1; this.p = [nou(), nou(), nou()]; this.c = [new Canal(sr), new Canal(sr), new Canal(sr)]; this.c[2].m.vol = 0; this.creuat = .5; this.corba = 0; this.linia = null; this.fet = 0; this.bo = [1, 1, 1]; this.base = [[0, 0, sr / 2]]; }
            /** El tercer plat, d'amagat: hi van trossos d'altres cançons, i només sona dins d'una línia. Segueix el que marca el pols. */
            altre(i) { return this.p[i === 2 ? (this.linia ? this.linia.ref : this.p[1].toca && !this.p[0].toca ? 1 : 0) : 1 - i]; }
            guarda() { this.caixa = this.caixaTo = 0; this.caixaN = 4; this.p[2].toca = false; this.p[2].bucle = null; Object.assign(this.c[2].m, MANDOS, { vol: 0 }); }
            /** Mostres per cop, allà on és. */
            per(i) { const d = this.p[i]; return d.mapa ? tram(d.mapa, d.pos, 0)[2] : 0; }
            /** Una graella dita amb bpm i primer cop és un mapa d'un sol tram. */
            graella(d, m) { d.atac = null; d.bpm = m.bpm || 0; d.primer = m.primer || 0; d.mapa = m.mapa && m.mapa.length ? m.mapa : d.bpm ? [[d.primer, 0, 60 / d.bpm * this.sr]] : null; d.salts = 0; }
            solta(d) { d.segueix = null; d.corr = 0; }
            /** Per quin cop va, comptant també els que ha tornat enrere: no s'atura mai. Sense ritme, a 120. */
            compte(d) { const t = tram(d.mapa || this.base, d.pos, 0); return t[1] + (d.pos - t[0]) / t[2] + d.salts; }

            ordre(m) {
                const d = this.p[m.d], altre = this.altre(m.d);
                switch (m.k) {
                case 'carrega':
                    this.p[m.d] = Object.assign(nou(), { canals: m.canals, len: m.canals[0].length, pos: m.pos || 0, cap: m.pos || 0, vel: m.vel || 1 });
                    this.graella(this.p[m.d], m);
                    break;
                case 'treu': this.p[m.d] = nou(); break;
                case 'graella': this.graella(d, m); break;
                case 'toca':
                    if (!d.canals) break;
                    if (m.on && d.pos >= d.len) d.pos = d.cap = 0;
                    d.toca = m.on; d.frena = Boolean(m.frena); d.fi = false; d.gira = null;
                    break;
                case 'ves': this.salta(d, m.pos); d.fi = false; break;
                case 'vel': this.solta(d); d.rampa = null; d.vel = m.v; break;
                /** Cap a una altra velocitat, de mica en mica: `s` segons. */
                case 'rampa': d.rampa = m.s > 0 && Math.abs(m.v - d.vel) > 1e-6 ? { v: m.v, pas: (m.v - d.vel) / (m.s * this.sr) } : null; break;
                case 'clau': d.clau = Boolean(m.on); break;
                case 'ma':
                    this.solta(d);                        // la mà mana més que MAGIC
                    if (m.on && !d.ma) d.obj = d.pos;
                    d.ma = m.on;
                    break;
                case 'gir': if (d.ma) d.obj += m.mostres; break;
                case 'empeny': this.solta(d); if (d.canals) d.empenta += m.mostres; break;    // un copet al disc
                case 'reves': d.signe = m.on ? -1 : 1; break;
                case 'slip': d.slip = m.on; break;
                case 'salt': if (d.canals) this.salt(d, d.mapa ? mou(d, d.pos, m.temps) - d.pos : m.temps * this.sr / 2); break;
                case 'bucle': this.bucle(m.d, m.temps, m.a, m.hi); break;
                case 'quadra': if (d.canals) this.quadra(d, altre, m); break;
                case 'mandos':
                    for (const k in m.v) if (!this.mana(m.d, k)) this.c[m.d].m[k] = m.v[k];
                    Object.assign(this.c[m.d].fix, m.fix);
                    for (const q of ['creuat', 'corba']) if (m[q] !== undefined && !this.mana(-1, q)) this[q] = m[q];
                    break;
                case 'linia': for (const p of this.p) if (p.grata) { p.grata = null; p.salts = Math.round(p.salts); } this.guarda(); this.linia = m.id ? this.nova(m) : null; break;
                /** La mà ha agafat un mando: la línia ja no el mou més. */
                case 'cedeix': if (this.linia) this.linia.cedits.add(m.d + '.' + m.q); break;
                }
            }

            /** Uns quants cops endavant o enrere, sense perdre el ritme. El bucle, si n'hi ha, també hi va. */
            salt(d, mostres) {
                if (d.pos + mostres < 0 || d.pos + mostres >= d.len) return;
                if (d.bucle) { d.bucle.a += mostres; d.bucle.b += mostres; }
                this.salta(d, d.pos + mostres);
            }

            /** El que sona ara s'apaga mentre entra el que ve. */
            fon(d, n = FOS) { d.ant = d.cap; d.antPas = d.enClau ? d.pas : null; d.fos = Math.abs(d.v) > .01 && d.mut > .5 ? n : 0; d.mut = 1; d.fosN = n; d.sem = 1; }
            /**
             * Salta sense clic. El compte de cops no se'n ressent: `just`, fins a la fracció (un bucle, la
             * línia); si no, a cops sencers, i MAGIC ja el tornarà a quadrar; null, no s'hi compta (és MAGIC).
             */
            salta(d, pos, just = false) {
                if (d.mapa && just !== null) { const va = copDe(d, d.pos) - copDe(d, pos); d.salts += just ? va : Math.round(va); }
                this.fon(d); d.pos = d.cap = pos; d.grata = null;
            }

            /** `des`: on comença, si no és al cop on som. `hi`: hi salta ara mateix, sense perdre el pols. */
            bucle(i, temps, des, hi) {
                const d = this.p[i];
                if (!temps) { if (d.bucle && d.ombra === null) d.salts = Math.round(d.salts); d.bucle = null; return; }
                if (!d.canals) return;
                const per = this.per(i) || this.sr / 2;
                // Comença al cop on som; si ja n'hi ha un, només canvia de mida
                const a = des !== undefined ? des : d.bucle ? d.bucle.a : d.mapa ? llocDe(d, Math.floor(copDe(d, d.pos) + .02)) : Math.floor(d.pos / per + .02) * per;
                const llarg = d.mapa ? mou(d, a, temps) - a : temps * per;
                d.bucle = { a, b: a + llarg, temps };
                if (hi) {
                    if (d.slip && d.toca && d.ombra === null) d.ombra = d.pos;
                    this.salta(d, a + frac(d.mapa ? copDe(d, d.pos) : d.pos / per) * per % llarg, true);
                } else if (d.pos >= d.bucle.b) this.salta(d, a + (d.pos - a) % llarg, true);
            }

            /** La relació de tempos que menys canvia la cançó: 70 i 140 van junts. */
            relacio(d, altre) { const va = altre.bpm * altre.vel; return [1, 2, .5].map(k => ({ k, v: va * k / d.bpm })).sort((x, y) => Math.abs(Math.log(x.v)) - Math.abs(Math.log(y.v)))[0]; }
            enganxa(d, altre, r) { d.rampa = null; d.vel = r.v; d.segueix = { k: r.k, u: r.k === .5 ? .5 : 1, va: altre.vel }; }

            /** MAGIC: la velocitat de l'altre, el cop a sobre del seu, i s'hi queda enganxat. */
            quadra(d, altre, m) {
                this.solta(d); this.solta(altre);
                if (altre.canals && altre.toca && altre.mapa && d.mapa) {
                    const r = this.relacio(d, altre);
                    if (Math.abs(r.v - 1) <= (m.max || .16)) {
                        const u = r.k === .5 ? .5 : 1, tinc = copDe(d, d.pos), q = !d.toca && r.k === 1 ? 4 : u;
                        let e = r.k * copDe(altre, altre.pos) - tinc;
                        e -= Math.round(e / q) * q;                  // parat, també l'1 del compàs a sobre de l'1; sonant, el cop més proper
                        d.salts = altre.salts = 0;
                        this.salta(d, llocDe(d, tinc + e), null);
                        this.enganxa(d, altre, r);
                    }
                }
                this.arrenca(d);
            }
            arrenca(d) { d.toca = true; d.frena = false; d.fi = false; if (!d.ma && Math.abs(d.v) < .01) d.v = d.vel; }       // surt ja al tempo

            /**
             * Mentre van junts, cada tres mil·lisegons es mira on és el cop de l'altre i es corregeix.
             * Un vinil balla i dos tempos mai no són iguals del tot: sense això, als trenta segons ja no quadren.
             */
            manten(d, altre) {
                const s = d.segueix;
                if (!s || d.grata) return;
                if (!d.toca || !altre.toca || !d.mapa || !altre.mapa) { this.solta(d); return; }
                if (altre.vel !== s.va) { d.vel *= altre.vel / s.va; s.va = altre.vel; }
                d.corr = 0;
                if (altre.ma || altre.gira || altre.signe < 0 || d.signe < 0 || Math.abs(altre.v - altre.vel) > .1) return;
                const pd = tram(d.mapa, d.pos, 0)[2], pa = tram(altre.mapa, altre.pos, 0)[2];
                let e = s.k * this.compte(altre) - this.compte(d);
                e -= Math.round(e / s.u) * s.u;
                const falta = e * pd;
                if (Math.abs(falta) > this.sr * .02) this.salta(d, llocDe(d, copDe(d, d.pos) + e), null);
                else d.corr = lim((s.k * altre.vel * pd / pa + falta / (this.sr * .3)) / d.vel - 1, -.04, .04);
            }

            // ---- La línia: el que passa a cada cop d'una mescla
            /**
             * `ref`: el plat que marca el pols; el cop 0 és el seu cop `seu`. `linia`: [{ t, d, fes, … }], amb t en
             * cops. fes: entra, salta, bucle, para, rampa, enrere, scratch, o un mando amb `val`, o `de`, `fins`, `dura` i `corba`.
             * `fi`: quan s'acaba. `sola`: no és una mescla. Un cop dita, tot cau al seu lloc sense esperar ningú.
             */
            nova(m) {
                const d = this.p[m.ref], l = { id: m.id, ref: m.ref, k: 1, off: -m.seu - d.salts, t: this.compte(d) - m.seu - d.salts, ritme: 0, fi: m.fi, i: 0, cedits: new Set(), q: new Map() };
                if (!m.sola) d.rampa = null;              // en una mescla el pols no es mou; un gest a sobre de la que sona, en canvi, no li talla el camí cap al seu tempo
                l.fets = m.linia.filter(e => ['entra', 'salta', 'bucle', 'para', 'rampa', 'enrere', 'scratch', 'esclat'].includes(e.fes)).sort((x, y) => x.t - y.t);
                for (const e of m.linia) if (!l.fets.includes(e)) { const n = e.d ?? -1, k = n + '.' + e.fes; if (!l.q.has(k)) l.q.set(k, { d: n, q: e.fes, i: -1, des: 0, e: [] }); l.q.get(k).e.push({ ...e }); }
                for (const x of l.q.values()) x.e.sort((a, b) => a.t - b.t);
                return l;
            }
            /** La línia ja mou aquest mando. */
            mana(d, q) { const l = this.linia, k = d + '.' + q; return Boolean(l && l.q.has(k) && l.q.get(k).i >= 0 && !l.cedits.has(k)); }
            valor(d, q) { return d < 0 ? this[q] : this.c[d].m[q]; }

            /** El pols. Si el plat que el marca s'atura, el marca l'altre; si no n'hi ha cap, segueix sol. */
            pols(l, n) {
                const viu = d => d.toca && !d.ma && d.canals && !d.gira, bpm = d => (d.bpm || 120) * d.vel;
                let d = this.p[l.ref];
                if (!viu(d) && viu(this.p[1 - l.ref])) {
                    const o = this.p[1 - l.ref], k = l.k * bpm(d) / bpm(o), just = [.5, 1, 2].find(x => Math.abs(k / x - 1) < .02);
                    l.t += l.ritme * n;
                    l.ref = 1 - l.ref; l.k = just || k; l.off = l.t - this.compte(o) * l.k; d = o;
                }
                if (viu(d)) { l.t = this.compte(d) * l.k + l.off; l.ritme = bpm(d) * l.k / 60 / this.sr; }
                else l.t += (l.ritme || 2 / this.sr) * n;
                return l.t;
            }

            segueixLinia(n) {
                const l = this.linia;
                if (!l) return;
                const t = this.pols(l, n), marge = 1e-7;               // mai abans d'hora: un bucle ja ha d'haver donat la volta
                while (l.i < l.fets.length && l.fets[l.i].t <= t + marge) { const e = l.fets[l.i++]; if (!l.cedits.has(e.d + '.' + e.fes)) this.passa(e, Math.max(0, t - e.t), l); }
                for (const [k, x] of l.q) {
                    if (l.cedits.has(k)) continue;
                    while (x.i + 1 < x.e.length && x.e[x.i + 1].t <= t + marge) { x.i++; x.des = x.e[x.i].de ?? this.valor(x.d, x.q); }
                    if (x.i < 0) continue;
                    const e = x.e[x.i], v = e.dura ? x.des + (e.fins - x.des) * (CORBES[e.corba] || CORBES.lineal)(lim((t - e.t) / e.dura, 0, 1)) : e.val ?? e.fins;
                    if (x.d < 0) this[x.q] = v; else this.c[x.d].m[x.q] = v;
                }
                this.redobla(l, t, n);
                if (t >= l.fi) { this.fet = l.id; this.linia = null; this.guarda(); }
            }

            /** Els cops de caixa que acaben de tocar: mai abans d'hora, i com a molt un tros tard, que és menys d'un mil·lisegon. Els sencers, més forts. */
            redobla(l, t, n) {
                const N = this.caixaN, k = Math.floor(t * N + 1e-6);
                if (this.caixa < .01 || t - k / N > 1.01 * n * (l.ritme || 0) || k / N === l.cop) return;
                l.cop = k / N;
                this.festa.caixa(this.caixa * this.caixa * (k % N ? k * 2 % N ? .68 : .82 : 1), this.caixaTo);
            }

            /** Una cosa de la línia. `tard`: quants cops fa que tocava; hi cau com si hagués estat a l'hora. */
            passa(e, tard, l) {
                if (e.fes === 'esclat') { this.festa.esclat(e.val ?? 1); return; }
                const d = this.p[e.d], altre = this.altre(e.d);
                if (!d.canals) return;
                if (e.fes === 'entra') {
                    this.solta(d); d.salts = 0; d.bucle = null;
                    const r = e.junts && d.mapa && altre.mapa ? this.relacio(d, altre) : null, va = r ? r.k : (d.bpm || 120) * d.vel / this.sr / 60 / (l.ritme || 1);
                    const cop = e.cop + tard * va;
                    d.pos = d.cap = d.mapa ? llocDe(d, cop) : cop * this.sr / 2; d.fos = 0;
                    if (r) { this.enganxa(d, altre, r); d.clau = Boolean(e.clau); }
                    this.arrenca(d);
                } else if (e.fes === 'salta') {
                    const deixa = d.grata; d.grata = null; if (deixa) d.salts = Math.round(d.salts);       // en deixar anar el disc, el compte torna a ser sencer
                    this.salta(d, llocDe(d, e.cop + tard), deixa ? null : true);
                } else if (e.fes === 'scratch') {
                    if (d.mapa) { const a = this.arrencada(d, llocDe(d, e.cop)); this.fon(d); d.bucle = null; d.grata = { u: tard, r: l.ritme || 2 / this.sr, a, per: tram(d.mapa, a, 0)[2], mans: e.mans, i: 0 }; }
                }
                else if (e.fes === 'bucle') {
                    if (e.temps && e.cop !== undefined) { const a = llocDe(d, e.cop), b = llocDe(d, e.cop + e.temps); d.bucle = { a, b, temps: e.temps }; if (d.pos < a || d.pos >= b) this.salta(d, llocDe(d, e.cop + ((tard % e.temps) + e.temps) % e.temps), true); }
                    else this.bucle(e.d, e.temps);
                } else if (e.fes === 'rampa') {           // cap a un altre tempo en `dura` cops, sense canviar de to
                    d.clau = true;
                    const s = (e.dura - tard) / ((l.ritme || 2 / this.sr) * this.sr);
                    if (s <= .01) d.vel = e.v; else this.ordre({ k: 'rampa', d: e.d, v: e.v, s });
                } else if (e.fes === 'enrere') {          // el disc, d'una estrebada cap enrere; o, amb `frena`, com si es quedés sense corrent
                    if (altre.toca) { this.solta(d); d.bucle = null; const n = Math.max(1, e.dura / (l.ritme || 2 / this.sr)); d.gira = { n: 0, N: n, v: d.v, fre: Boolean(e.frena) }; }
                } else if (e.d === 2) d.toca = false;
                else {                                    // para. Si la mà té l'altra callada, no: es quedaria tot en silenci
                    const g = guanyCreuat(this.creuat, this.corba)[1 - e.d] * this.c[1 - e.d].m.vol;
                    if (altre.toca && g > .3) { d.toca = false; d.frena = Boolean(e.frena); }
                }
            }

            mostra(c, len, pos) {
                const i = Math.floor(pos);
                if (i < 1 || i >= len - 2) return 0;
                const f = pos - i, a = c[i - 1], b = c[i], x = c[i + 1], y = c[i + 2];
                return b + .5 * f * (x - a + f * (2 * a - 5 * b + 4 * x - y + f * (3 * (b - x) + y - a)));
            }

            /** Quantes mostres falten per al cop més proper, si és un cop que ataca; Infinity, si no pica res. */
            atac(d) {
                if (!d.mapa) return Infinity;
                const c = Math.round(copDe(d, d.pos)), g = llocDe(d, c);
                if (d.atac !== c) {
                    const E = d.canals[0], D = d.canals[1] || E, u = this.sr / 48000, n = Math.round(816 * u), forca = des => { let t = 1e-6; for (let i = Math.max(1, Math.floor(des)), f = Math.min(d.len, i + n); i < f; i++) { const x = E[i] + D[i] - E[i - 1] - D[i - 1]; t += x * x; } return t; };
                    d.atac = c; d.pica = forca(g - 288 * u) > 2 * forca(g - 1250 * u);
                }
                return d.pica ? g - d.pos : Infinity;
            }

            /**
             * El to no es mou encara que el tempo sí. Es llegeix a la velocitat de sempre i, quan ja
             * s'ha allunyat uns mil·lisegons d'on toca, s'empalma amb un tros de prop que hi casi: l'ona
             * segueix com si res. Si no en troba cap de bo, s'espera una mica. Els bombos no s'empalmen mai:
             * just abans de cadascun es torna a ser on toca, i pica clavat i sencer.
             */
            empalma(d) {
                const u = this.sr / 48000, T = 50 * u, H = 420 * u, lluny = d.cap - d.pos, cap = d.v > d.pas ? 1 : -1;
                if (d.fos > 0) return;
                const falten = this.atac(d), clava = falten > 670 * u && falten <= 860 * u;
                if (clava ? Math.abs(lluny) < 12 * u : lluny * cap > -T || (falten > -1200 * u && falten < 1250 * u)) return;
                const E = d.canals[0], D = d.canals[1] || E, N = Math.round(480 * u), q = Math.floor(d.cap), p = Math.floor(d.pos);
                if (q < 1 || p - H < 1 || Math.max(p, q) + H + N >= d.len) { this.fon(d); d.cap = d.pos; return; }
                const va = (i, pas) => {
                    let ab = 1e-3, aa = 1e-3, bb = 1e-3;
                    for (let k = 0; k < N; k += pas) { const a = E[q + k] + D[q + k], b = E[i + k] + D[i + k]; ab += a * b; aa += a * a; bb += b * b; }
                    return ab / Math.sqrt(aa * bb);
                };
                if (clava) {                              // on ha de ser ara perquè a l'atac no hi hagi ni un pèl
                    const on = d.pos + (falten - 144 * u) * (1 - d.pas / d.v), sem = lim(va(Math.floor(on), 4), 0, 1);
                    this.fon(d, Math.round(190 * u)); d.sem = sem; d.cap = on;
                    return;
                }
                let bo = -2, on = 0;                      // en silenci, tot casa
                const prova = (e, pas) => { const v = va(p + e, pas) - .08 * Math.abs(e) / H; if (v > bo) { bo = v; on = e; } };
                for (let e = Math.round(-T / 2); e <= H; e += 5) prova(e * cap, 7);
                const c = on; bo = -2;
                for (let e = c - 5; e <= c + 5; e++) prova(e, 2);
                const falta = (Math.abs(lluny) - T) / (H - T);
                if (falta < 1 && bo < .97 - .45 * falta * falta) return;           // com més lluny, menys triat
                this.fon(d, Math.round(400 * u)); d.sem = lim(va(p + on, 2), 0, 1); d.cap = p + on + (d.cap - q);
            }

            /** On ataca de debò el que hi ha en un cop: la síl·laba, i no la graella. Sense res que ataqui, el cop mateix. */
            arrencada(d, lloc) {
                const E = d.canals[0], D = d.canals[1] || E, n = Math.round(this.sr * .01), a = Math.max(2, Math.floor(lloc - 6 * n)), f = [];
                for (let i = a; i + n < d.len && f.length < 60; i += n) { let t = 0; for (let k = i; k < i + n; k++) { const x = E[k] + D[k] - E[k - 2] - D[k - 2]; t += x * x; } f.push(t); }
                let bo = 0, on = -1;
                for (let j = 4; j + 6 < f.length; j++) { const v = f[j] + f[j + 1] + f[j + 2] + f[j + 3] + f[j + 4] + f[j + 5] - 1.5 * (f[j - 1] + f[j - 2] + f[j - 3] + f[j - 4]); if (v > bo) { bo = v; on = j; } }
                return on < 0 ? lloc : a + on * n - this.sr * .003;
            }
            /**
             * La mà a sobre del disc. `mans`: [[t, dura, de, fins]…], en cops: quan comença cada moviment, quant dura, i d'on a on va
             * des de l'arrencada. La mà accelera i frena; entre moviment i moviment, quieta. L'agulla sona més fluix com més a poc a poc va.
             */
            rasca(d, sE, sD, n) {
                const G = d.grata, E = d.canals[0], D = d.canals[1] || E;
                for (let i = 0; i < n; i++) {
                    G.u += G.r;
                    while (G.i + 1 < G.mans.length && G.mans[G.i + 1][0] <= G.u) G.i++;
                    const [t, dura, de, fins, lliure] = G.mans[G.i], u = lim((G.u - t) / dura, 0, 1), w = .22;
                    // Tres trams: arrenca, va, frena. Deixat anar, ja surt a la velocitat del plat
                    const x = lliure ? u : (u < w ? u * u / (2 * w) : u < 1 - w ? u - w / 2 : 1 - w - (1 - u) * (1 - u) / (2 * w)) / (1 - w);
                    const pos = lim(G.a + (de + (fins - de) * x) * G.per, 0, d.len - 1), v = pos - d.pos;
                    let g = Math.min(1, Math.abs(v) * 2.5), e = this.mostra(E, d.len, pos), r = this.mostra(D, d.len, pos);
                    if (G.g === undefined) G.g = 0;
                    g = G.g += (g - G.g) * .02;
                    if (d.fos > 0) { const f = d.fos / d.fosN; e = e * (1 - f) + this.mostra(E, d.len, d.ant) * f; r = r * (1 - f) + this.mostra(D, d.len, d.ant) * f; d.ant += d.antPas ?? d.v; d.fos--; g = Math.max(g, f); }
                    sE[i] = e * g; sD[i] = r * g;
                    d.v = Math.abs(v) < 20 ? v : 0; d.pos = d.cap = pos;
                }
                d.enClau = false;
                return true;
            }

            /** `n` mostres d'un plat, sense passar per la taula. Torna si en surt res. */
            llegeix(d, sE, sD, n) {
                if (!d.canals || (!d.toca && !d.ma && Math.abs(d.v) < 1e-4 && Math.abs(d.empenta) < 1)) {
                    d.v = d.empenta = 0; sE.fill(0); sD.fill(0);
                    return false;
                }
                if (d.grata) { if (d.toca && !d.ma) return this.rasca(d, sE, sD, n); d.grata = null; }
                const E = d.canals[0], D = d.canals[1] || E;
                if (d.rampa) { const v = d.vel + d.rampa.pas * n; if ((d.rampa.v - v) * d.rampa.pas <= 0) { d.vel = d.rampa.v; d.rampa = null; } else d.vel = v; }
                // FLX: mentre es juga amb la cançó, per sota continua; en deixar-la, hi torna
                const juga = d.slip && d.toca && (d.ma || d.signe < 0 || Boolean(d.bucle));
                if (juga && d.ombra === null) d.ombra = d.pos;
                else if (!juga && d.ombra !== null) { const o = d.ombra; d.ombra = null; if (d.toca && o < d.len) this.salta(d, o, true); d.salts = Math.round(d.salts); }
                if (d.ombra !== null) d.ombra += d.vel * n;
                // Amb el to mogut es llegeix a un pas propi. Dins d'una volta curta, com una mostra en un teclat: més aguda i més breu
                const to = d.to ? Math.pow(2, d.to / 12) : 1, tecla = d.to > 0 && Boolean(d.bucle) && d.bucle.temps <= 1, B = tecla ? d.bucle.b : 0, U = this.sr * .002;
                const clau = (d.clau || to !== 1) && d.toca && !d.ma && !d.gira && d.signe > 0 && Math.abs(d.v - 1) < .25 && Math.abs(d.v - d.vel) < .1;
                d.pas = (d.clau ? 1 : d.v) * to;
                if (clau !== d.enClau) { if (!clau && d.cap !== d.pos) { this.fon(d); d.cap = d.pos; } d.enClau = clau; }
                if (clau && !tecla && (d.mira -= n) <= 0) { d.mira = 160; this.empalma(d); }
                for (let i = 0; i < n; i++) {
                    const vull = d.ma ? (d.obj - d.pos) / (this.sr * .012) : d.toca ? d.vel * (1 + d.corr) * d.signe : 0;
                    if (d.gira) {
                        const u = d.gira.n++ / d.gira.N;
                        if (u >= 1) { d.gira = null; d.toca = false; d.v = 0; } else if (d.gira.fre) d.v = d.gira.v * (1 - u);
                        else d.v = u < .1 ? d.gira.v + (-5 - d.gira.v) * u * 10 : -5 * Math.pow((1 - u) / .9, 1.6);
                    } else d.v += (vull - d.v) * (d.ma ? .02 : !d.toca && d.frena ? .00012 : .006);
                    const tros = d.ma ? 0 : d.empenta * .002;
                    d.empenta -= d.ma ? d.empenta : tros;
                    let g = Math.min(1, Math.abs(d.v + tros) * 12);     // aturat no deixa zumzeig
                    if (tecla && clau) { d.mut = lim((B - d.cap) / U, 0, 1); g *= d.fos > 0 ? 1 : d.mut; }
                    let e = this.mostra(E, d.len, d.cap), r = this.mostra(D, d.len, d.cap);
                    if (d.fos > 0) {
                        const f = d.fos / d.fosN, puja = d.sem < 1 ? 1 / Math.sqrt(1 - 2 * f * (1 - f) * (1 - d.sem)) : 1;     // dues ones que no casen sumen menys
                        e = (e * (1 - f) + this.mostra(E, d.len, d.ant) * f) * puja;
                        r = (r * (1 - f) + this.mostra(D, d.len, d.ant) * f) * puja;
                        d.ant += d.antPas ?? d.v; d.fos--;
                    }
                    sE[i] = e * g; sD[i] = r * g;
                    d.pos += d.v + tros;
                    if (d.pos < 0 && d.signe < 0 && !d.ma) d.pos = 0;
                    if (clau) d.cap += d.pas; else d.cap = d.pos;
                    if (d.bucle && !d.ma && d.v > 0 && d.pos >= d.bucle.b) this.salta(d, d.pos - (d.bucle.b - d.bucle.a), true);
                }
                if (d.pos < 0 && d.gira) d.pos = d.cap = 0;
                if (d.pos >= d.len && d.toca && !d.ma) { d.toca = false; d.fi = true; d.v = 0; }
                return true;
            }

            /** El que deixa passar un canal que respira amb l'altre: a cada cop de l'altre s'aparta, i en mig cop torna. */
            respira(q) {
                const m = this.c[q].m.bomba, o = this.altre(q);
                if (!(m > 0) || !o.toca || !o.mapa || !o.canals) return 1;
                const f = frac(copDe(o, o.pos)), x = f < .55 ? 1 - CORBES.s(f / .55) : f > .97 ? (f - .97) / .03 : 0;
                return 1 - m * x;
            }

            /**
             * Sortides: 0 i 1, cada plat abans del volum (cascos); 2 i 3, després (les agulles i els efectes de sota);
             * 4, la sala, amb el crossfader. Les que no hi són no es fan.
             */
            omple(sortides, n) {
                for (let q = 0; q < 3; q++) this.manten(this.p[q], this.altre(q));
                const sala = sortides[4];
                if (sala) for (const c of sala) c.fill(0, 0, n);
                for (let i0 = 0; i0 < n; i0 += TROS) {
                    const m = Math.min(TROS, n - i0);
                    this.segueixLinia(m);
                    if (!this.linia) { this.caixa = 0; this.mestre = 1; }
                    const cr = guanyCreuat(this.creuat, this.corba), k = 1 - Math.exp(-m / (this.sr * (this.linia ? .004 : .015)));
                    // Un tall de fader ha de tenir pegada: uns quatre mil·lisegons, prou perquè no faci clic
                    const kf = this.linia ? 1 - Math.exp(-m / (this.sr * .0014)) : k;
                    for (let q = 0; q < 3; q++) {
                        const d = this.p[q], c = this.c[q], pre = q < 2 ? sortides[q] : null, post = q < 2 ? sortides[q + 2] : null, b0 = this.bo[q], db = ((this.bo[q] = this.respira(q)) - b0) / m;
                        d.to = c.m.to;
                        const sona = this.llegeix(d, c.E, c.D, m), viu = c.fes(m, sona, (d.mapa ? this.per(q) : this.sr / 2) / (Math.abs(d.vel) || 1), cr[q] ?? 1, k, kf);
                        for (let i = 0, g = c.c0, dg = (c.c1 - c.c0) / m; i < m; i++) {
                            if (pre) { pre[0][i0 + i] = viu ? c.E[i] : 0; pre[1][i0 + i] = viu ? c.D[i] : 0; }
                            if (!sala) continue;
                            const p = b0 + db * (i + 1);
                            if (post) { post[0][i0 + i] = viu ? (c.vE[i] + c.wE[i]) * p : 0; post[1][i0 + i] = viu ? (c.vD[i] + c.wD[i]) * p : 0; }
                            if (viu) { g += dg; sala[0][i0 + i] += (c.vE[i] * g + c.wE[i]) * p; sala[1][i0 + i] += (c.vD[i] * g + c.wD[i]) * p; }
                        }
                    }
                    if (sala) this.festa.fes(sala[0], sala[1], i0, m);
                    // La mà al volum general: aguanta la pujada per sota perquè la caiguda sigui el més fort de tot. A l'1, de cop
                    const v0 = this.mestreAra, v1 = this.mestreAra = this.linia ? this.mestre : v0 + (1 - v0) * k;
                    if (sala && (Math.abs(v0 - 1) > 1e-4 || Math.abs(v1 - 1) > 1e-4)) for (let i = 0; i < m; i++) { const v = v0 + (v1 - v0) * (i + 1) / m; sala[0][i0 + i] *= v; sala[1][i0 + i] *= v; }
                }
            }

            /** `l`: els mandos que mou la línia, perquè la pantalla els segueixi. `fet`: l'última línia acabada. */
            estat() {
                const l = this.linia, q = {};
                if (l) for (const x of l.q.values()) if (this.mana(x.d, x.q)) q[x.d + '.' + x.q] = this.valor(x.d, x.q);
                return { p: this.p.slice(0, 2).map(d => ({ pos: d.pos, v: d.v, vel: d.vel, toca: d.toca, ma: d.ma, fi: d.fi, clau: d.clau, grata: Boolean(d.grata), bucle: d.bucle && { ...d.bucle } })), so: Boolean(this.p[2].toca && this.c[2].m.vol > .05), l: l && { id: l.id, t: l.t, q }, fet: this.fet };
            }
        }
        return Object.assign(Plats, { guanyCreuat, eqDb, filtreDe, hzGreus, hzAguts, MANDOS });
    }

    /**
     * El sostre de la taula: res no en surt per sobre de `dalt`, i el que no hi arriba surt igual. Mira
     * uns mil·lisegons endavant, i així baixa abans del cop en comptes de retallar-lo.
     */
    function nucliSostre() {
        return class Sostre {
            constructor(sr, dalt = .97) {
                this.dalt = dalt; this.N = Math.round(sr * .003); this.puja = 1 - Math.exp(-1 / (sr * .09));
                this.x = [0, 1].map(() => new Float32Array(this.N)); this.cal = new Float32Array(this.N).fill(1); this.g = new Float32Array(this.N).fill(1);
                this.i = 0; this.suma = this.N; this.ara = 1;
            }
            omple(entra, surt, n) {
                const { N, x, cal, g, dalt } = this, E = entra[0], D = entra[1] || E, sE = surt[0], sD = surt[1] || null;
                for (let k = 0; k < n; k++) {
                    const i = this.i, a = E ? E[k] : 0, b = D ? D[k] : 0, pic = Math.max(Math.abs(a), Math.abs(b)), o = (i + 1) % N;
                    x[0][i] = a; x[1][i] = b;                 // i en surt la de fa N - 1: el seu cop encara és a la finestra
                    const abans = cal[i]; cal[i] = pic > dalt ? dalt / pic : 1;
                    // El mínim de la finestra: només es torna a buscar quan en marxa el que manava
                    if (cal[i] <= this.min) this.min = cal[i];
                    else if (this.min === undefined || abans <= this.min) { let m = 1; for (let j = 0; j < N; j++) if (cal[j] < m) m = cal[j]; this.min = m; }
                    this.ara = this.min < this.ara ? this.min : this.ara + (this.min - this.ara) * this.puja;
                    this.suma += this.ara - g[i]; g[i] = this.ara;
                    const f = Math.min(1, this.suma / N);
                    sE[k] = x[0][o] * f; if (sD) sD[k] = x[1][o] * f;
                    this.i = o;
                }
            }
        };
    }

    const BLOC = 480;                                     // mostres de cada enviament a la mesa: 10 ms
    const CODI_WORKLET = `const Plats=(${nucliPlats})(),Sostre=(${nucliSostre})();
registerProcessor('plats',class extends AudioWorkletProcessor{
constructor(){super();this.x=new Plats(sampleRate);this.n=0;this.port.onmessage=e=>{this.x.ordre(e.data);if(e.data.k!=='gir')this.port.postMessage({t:currentTime,...this.x.estat()})}}
process(_,o){this.x.omple(o,o[0][0].length);if(++this.n%4===0)this.port.postMessage({t:currentTime,...this.x.estat()});return true}});
registerProcessor('sostre',class extends AudioWorkletProcessor{
constructor(){super();this.x=new Sostre(sampleRate)}
process(e,o){this.x.omple(e[0],o[0],o[0][0].length);return true}});
registerProcessor('surt4',class extends AudioWorkletProcessor{
constructor(){super();this.nou()}
nou(){this.b=new ArrayBuffer(4+${BLOC}*8);new Uint8Array(this.b)[0]=0x41;this.s=new Int16Array(this.b,4);this.i=0}
process(e){const c=e[0],n=c[0]?c[0].length:128;for(let i=0;i<n;i++){for(let k=0;k<4;k++){const v=c[k]?c[k][i]:0;this.s[this.i++]=v<=-1?-32768:v>=1?32767:v*32767}
if(this.i===${BLOC}*4){this.port.postMessage(this.b,[this.b]);this.nou()}}return true}});
registerProcessor('antena',class extends AudioWorkletProcessor{
constructor(){super();this.nou()}
nou(){this.b=new Float32Array(2048);this.i=0}
process(e,o){const c=e[0],E=c[0],D=c[1]||E,s=o[0],n=s[0].length;for(let k=0;k<n;k++){this.b[this.i]=E?E[k]:0;this.b[1024+this.i]=D?D[k]:0;if(++this.i===1024){this.port.postMessage(this.b,[this.b.buffer]);this.nou()}}
if(E){s[0].set(E);if(s[1])s[1].set(D)}return true}})`;

    // ---------------------------------------------------------------- anàlisi
    /**
     * En un Worker, perquè la pantalla no s'aturi; si no n'hi ha, aquí mateix. El ritme, de seguida: sense ell no
     * es pot carregar res. La veu ve després, a `quanVeu`, amb la cançó ja al plat.
     */
    function analitzaApart(mono, sr, quanVeu = () => {}) {
        return new Promise((ok, no) => {
            let url = '', w;
            try {
                url = URL.createObjectURL(new Blob([`const f=${Ritme.analitza},g=${Veu.escoltaVeu};onmessage=e=>{const{mono,sr}=e.data,r=f(mono,sr);postMessage({r},[r.ondes.buffer]);postMessage({v:g(mono,sr)})}`], { type: 'text/javascript' }));
                w = new Worker(url);
            } catch { return ok(Ritme.analitza(mono, sr)); }
            const acaba = () => { w.terminate(); URL.revokeObjectURL(url); };
            w.onmessage = e => { if (e.data.r) ok(e.data.r); else { acaba(); quanVeu(e.data.v); } };
            w.onerror = () => { acaba(); no(new Error('anàlisi')); };       // si el ritme ja hi era, només es queda sense la veu
            w.postMessage({ mono, sr }, [mono.buffer]);
        });
    }

    // ------------------------------------------------------------------ taula
    const lim = (x, a, b) => Math.max(a, Math.min(b, x));
    const { planifica, prepara, teRitme, COPS_MESCLA } = Rutines, { guanyCreuat, eqDb, filtreDe } = nucliPlats();
    const MAX_PITCH = .16, MAX_A_PUNT = .07;               // el que es calcula sol no força el tempo més d'això
    const nouPlat = () => ({
        canco: null, carregant: false, error: '', bpm: 0, primer: 0, mapa: null, frase: [], inici: 0, forca: null, escala: 1, confianca: 0, durada: 0, ondes: null, cue: null, punts: Array(8).fill(null), auto: Array(8).fill(null), cita: 0,
        cascos: false, slip: false, reves: false, previ: false, midaBucle: 4, pre: .5, vol: 1, baix: .5, mig: .5, alt: .5, filtre: .5, hp: 0, lp: 0, eco: 0, pong: 0, ecoT: 0, rev: 0, aire: 0, to: 0, bomba: 0, gel: 0, costat: 0, guany: 1, toc: [], tocs: null,
        fx: [.5, .4, .5], fxPosats: [false, false, false], fxTria: 0, fxTemps: .5, fxPads: [], mates: [false, false, false], entrada: null, rodant: false,
        veu: null, paraules: null, segures: null, etiqueta: '', genere: 'mig', quiGenere: 'oïda',
    });

    /** Els temps de l'eco, en cops. */
    const TEMPS_ECO = [.25, .5, .75, 1, 2];
    /** El que fa el botó FILTER de cada canal: 0 filtra; la resta, l'efecte que toqui. */
    const FX_TAULA = ['FILTER', 'ECHO', 'REVERB', 'FLANGER', 'NOISE'];

    const MOSTRES = ['KICK', 'CLAP', 'HAT', 'CRASH', 'RAVE', 'ZAP', 'SIREN', 'RISE'];
    /** Banc propi de percussió i efectes de pista. Mateix timbre en cada dispar. */
    function faMostra(i, sr) {
        const seg = [.38, .32, .19, 1.32, .82, .56, 1.32, 1.82][i], x = new Float32Array(Math.round(seg * sr));
        const T = 2 * Math.PI, sin = u => Math.sin(T * u), sat = Math.tanh;
        let fase = 0, baix = 0, lent = 0, llavor = 1789 + i, pic = .001;
        for (let n = 0; n < x.length; n++) {
            const s = n / sr, u = s / seg, r = (llavor = llavor * 16807 % 2147483647) / 1073741824 - 1;
            baix += (r - baix) * .44; lent += (baix - lent) * .16;
            const alt = r - baix, mig = baix - lent;
            let v;
            if (i === 0) {
                fase += (49 + 186 * Math.exp(-s * 41) + 32 * Math.exp(-s * 9)) / sr;
                v = sat(2.6 * sin(fase) + .4 * sin(3 * fase)) * Math.exp(-6 * s) + .52 * alt * Math.exp(-290 * s);
            } else if (i === 1) {
                const palmes = s < .039 ? .9 * Math.exp(-210 * (s % .013)) : Math.exp(-18 * (s - .039));
                v = sat((mig * 3 + alt * .6) * palmes) + .24 * sin(182 * s) * Math.exp(-26 * s);
            } else if (i === 2 || i === 3) {
                const metall = sin(4251 * s + .7 * sin(1263 * s)) * sin(6157 * s);
                v = (.73 * alt + .27 * metall + .22 * mig) * (i === 2 ? Math.exp(-26 * s) : (.3 + .7 * Math.exp(-12 * s)) * Math.exp(-2.2 * s));
            } else if (i === 4) {
                fase += (305 - 80 * Math.exp(-s * 60) + 3 * sin(6 * s)) / sr;
                v = sat(1.7 * sin(fase) + sin(1.008 * fase) + .65 * sin(2 * fase) + .35 * sin(3 * fase)) * Math.exp(-2.6 * s);
            } else if (i === 5) {
                fase += (88 + 3600 * Math.exp(-13 * s)) / sr;
                v = sin(fase + .18 * sin(2 * fase)) * Math.exp(-6 * s);
            } else if (i === 6) {
                fase += (730 + 335 * sin(2 * u) + 30 * sin(8 * u)) / sr;
                v = (.8 * sin(fase) + .2 * sin(2.01 * fase)) * (.68 + .32 * sin(4 * u));
            } else {
                fase += 115 * Math.pow(15, u) / sr;
                v = (.52 * mig + .45 * alt + .27 * sin(fase)) * Math.pow(u, 1.25) * (.8 + .2 * sin(4 * u + 10 * u * u));
            }
            if (i >= 4 && n >= Math.round(.135 * sr)) v += .29 * x[n - Math.round(.135 * sr)];
            x[n] = v * Math.min(1, s / .0015, (seg - s) / .025);
            pic = Math.max(pic, Math.abs(x[n]));
        }
        const g = [.88, .75, .52, .64, .48, .54, .38, .69][i] / pic;
        for (let n = 0; n < x.length; n++) x[n] *= g;
        return x;
    }

    /**
     * `ctx`: AudioContext. `llegeix(canco)` torna l'ArrayBuffer. `seguent(bpm, queda)` dona la
     * propera cançó per a l'automix, sabent a quin tempo va la que sona i quants segons li queden.
     * `xoc(de, a, vel)`: quant grinyolen els tons de dues cançons, 0…1; `grinyolen`, igual: si és segur que no lliguen. `memoria`: { llegeix(id), desa(id, dades) }.
     * `lletra(id)`: { paraules, segures, titol }, el que canta i el que ja s'ha comprovat (dj-lletra.js), o null.
     * `estil(canco, seguent)`: { firma, dosi, estada, tempo }: a la manera de dj-pastis.js, amb quina intensitat, quants segons sona un tema
     * ([mínim, màxim]; sense, fins al final), i a quin tempo ha d'anar quan sona sol (null: al seu).
     * `mana`: opcions per a prepara() que passen davant de tot, com { nomes: 'blend' }.
     */
    function creaMotor({ ctx, llegeix, seguent = () => null, xoc = () => 0, grinyolen = () => false, auto = false, memoria = { llegeix: () => null, desa() {} }, lletra = () => null, onCanvi = () => {}, analitzaCanco = analitzaApart, estil = () => ({}), mana: opcions = {} }) {
        const plats = [nouPlat(), nouPlat()];
        const taula = { creuat: .5, corba: 0, auto, volum: 1, quantitza: true, cascosMescla: 0, cascosVol: .7, quatre: false, fx: 0, volMostres: .7 };
        let node = null, peces = [], mestre = null, sostre = null, cascos = null, ultim = { t: 0, l: null, fet: 0, p: [0, 1].map(() => ({ pos: 0, v: 0, vel: 1, toca: false, ma: false, fi: false, bucle: null })) };
        let mescla = null, pla = null, linia = null, deute = null, noAbans = null, passat = [], trucs = [], registre = [], ids = 0, provat = -9, batut = -9, encesa = null, callat = false, parada = -1;
        let darrersTocs = [], fets = [];                    // el que s'ha fet a mitja cançó
        const mobil = /Android|iPhone|iPad/i.test((root.navigator && root.navigator.userAgent) || '');
        const sac = Mostres.creaSac({ max: mobil ? Mostres.AJUST.pocs : Mostres.AJUST.sac });
        let sirenes = null;
        const canvi = () => onCanvi(), creuats = () => guanyCreuat(taula.creuat, taula.corba);
        const envia = (m, tr) => { if (node) node.port.postMessage(m, tr || []); };
        const suau = (param, v, t = .015) => param.setTargetAtTime(v, ctx.currentTime, t);

        /** Es munta el primer cop, amb un toc de l'usuari. */
        function engega() {
            if (!encesa) encesa = munta().catch(e => { encesa = null; throw e; });
            if (ctx.state !== 'running') ctx.resume().catch(() => {});
            return encesa;
        }

        async function munta() {
            const url = URL.createObjectURL(new Blob([CODI_WORKLET], { type: 'text/javascript' }));
            await ctx.audioWorklet.addModule(url);
            URL.revokeObjectURL(url);
            node = new AudioWorkletNode(ctx, 'plats', { numberOfInputs: 0, numberOfOutputs: 5, outputChannelCount: [2, 2, 2, 2, 2] });
            node.port.onmessage = e => rep(e.data);
            mestre = ctx.createGain();
            // Que dues cançons fortes no rebentin: abaixa el cop just abans que arribi
            sostre = new AudioWorkletNode(ctx, 'sostre', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
            node.connect(mestre, 4);
            mestre.connect(sostre); sostre.connect(ctx.destination);
            // Cascos: el que es preescolta abans del volum, i el tros de sala que es vulgui
            cascos = { previ: ctx.createGain(), sala: ctx.createGain(), vol: ctx.createGain() };
            cascos.previ.connect(cascos.vol); sostre.connect(cascos.sala); cascos.sala.connect(cascos.vol);
            peces = [0, 1].map(d => {
                const g = () => ctx.createGain(), p = { net: g(), creuat: g(), cascos: g(), agulla: ctx.createAnalyser() };
                p.agulla.fftSize = 512;
                node.connect(p.net, d); node.connect(p.agulla, d + 2);
                p.net.connect(p.cascos); p.cascos.connect(cascos.previ);
                node.connect(p.creuat, d + 2);            // d'aquí en surten els efectes de sota: després dels dos faders, i tornen sencers
                return p;
            });
            [0, 1].forEach(aplica);
        }

        /** Els efectes que no hi són sempre: es munten el primer cop que es demanen. */
        const EFECTES = {
            reverb(p) {
                const sr = ctx.sampleRate, n = Math.floor(sr * 2.2), b = ctx.createBuffer(2, n, sr), c = ctx.createConvolver();
                for (const k of [0, 1]) { const x = b.getChannelData(k); for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); }
                c.buffer = b;
                const g = ctx.createGain(); g.gain.value = 0;
                p.creuat.connect(g).connect(c).connect(mestre);
                return g.gain;
            },
            flanger(p) {
                const g = ctx.createGain(), r = ctx.createDelay(.05), o = ctx.createOscillator(), fons = ctx.createGain(), torna = ctx.createGain();
                g.gain.value = 0; r.delayTime.value = .004; o.frequency.value = .22; fons.gain.value = .003; torna.gain.value = .6;
                o.connect(fons).connect(r.delayTime); o.start();
                p.creuat.connect(g).connect(r).connect(mestre);
                r.connect(torna).connect(r);
                return g.gain;
            },
            soroll(p) {
                const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), x = b.getChannelData(0), s = ctx.createBufferSource(), g = ctx.createGain();
                for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
                p.sorollFiltre = ctx.createBiquadFilter(); p.sorollFiltre.type = 'bandpass'; p.sorollFiltre.Q.value = 1.4;
                s.buffer = b; s.loop = true; s.start(); g.gain.value = 0;
                s.connect(p.sorollFiltre).connect(g).connect(mestre);
                return g.gain;
            },
        };
        function efecte(p, nom, v) {
            p.fx = p.fx || {};
            if (!p.fx[nom]) { if (v <= 0) return; p.fx[nom] = EFECTES[nom](p); }
            suau(p.fx[nom], v, .03);
        }

        const MANDOS = ['vol', 'baix', 'mig', 'alt', 'filtre', 'hp', 'lp', 'eco', 'pong', 'ecoT', 'rev', 'aire'], DINS = ['to', 'bomba', 'gel', 'costat'];      // els de dins no els mou cap mà
        /** Els mandos d'un canal, cap al nucli. Els que ara mou una mescla no se'n fan cas. */
        function aplica(d) {
            const p = peces[d], x = plats[d];
            if (!p) return;
            // El botó FILTER de cada canal pot moure un altre efecte: el que s'hagi triat a la taula
            const puja = taula.fx ? Math.abs(x.filtre - .5) * 2 : 0, posat = i => Math.max(x.fxPosats[i] ? x.fx[i] : 0, taula.fx === i + 1 ? puja : 0, x.fxPads.includes(i) ? .8 : 0);
            const v = {};
            for (const q of [...MANDOS, ...DINS]) v[q] = x[q];
            v.filtre = x.fxPads.includes(3) ? .22 : x.fxPads.includes(4) ? .74 : taula.fx ? .5 : x.filtre;
            envia({ k: 'mandos', d, v, creuat: taula.creuat, corba: taula.corba, fix: { guany: x.cita || x.guany * Math.pow(10, (x.pre - .5) * 24 / 20), mates: x.mates.slice(), ecoFx: posat(0), ecoTemps: TEMPS_ECO[Math.round(x.fxTemps * (TEMPS_ECO.length - 1))] } });
            suau(p.cascos.gain, x.cascos ? 1 : 0);
            efecte(p, 'reverb', posat(1) * .5); efecte(p, 'flanger', posat(2) * .8);
            efecte(p, 'soroll', taula.fx === 4 && puja > .04 ? puja * puja * .5 * creuats()[d] : 0);
            if (p.sorollFiltre) suau(p.sorollFiltre.frequency, 300 * Math.pow(30, x.filtre), .03);
            suau(p.creuat.gain, creuats()[d]);
            suau(mestre.gain, taula.volum);
            suau(cascos.previ.gain, Math.cos(taula.cascosMescla * Math.PI / 2)); suau(cascos.sala.gain, Math.sin(taula.cascosMescla * Math.PI / 2));
            suau(cascos.vol.gain, taula.cascosVol * taula.cascosVol * 1.5);
        }

        /**
         * Sala als canals 1 i 2, cascos al 3 i 4. El navegador no sap treure'n quatre: els
         * blocs (16 bits entrellaçats, amb 4 bytes al davant) van a `onBloc`. true: directament a la
         * targeta, si en té quatre (`canals`). null: torna a l'estèreo.
         */
        let surt4 = null;
        async function quatreCanals(onBloc) {
            await engega();
            if (surt4) { if (surt4.port) surt4.port.onmessage = null; surt4.disconnect(); surt4 = null; ctx.destination.channelCount = Math.min(2, ctx.destination.maxChannelCount || 2); ctx.destination.channelInterpretation = 'speakers'; }
            sostre.disconnect(); sostre.connect(cascos.sala); cascos.vol.disconnect();
            taula.quatre = Boolean(onBloc);
            if (!onBloc) { sostre.connect(ctx.destination); if (ctx.setSinkId) await ctx.setSinkId('').catch(() => {}); canvi(); return; }
            const ajunta = ctx.createChannelMerger(4);
            [sostre, cascos.vol].forEach((font, i) => {
                const est = ctx.createGain(), parteix = ctx.createChannelSplitter(2);
                est.channelCount = 2; est.channelCountMode = 'explicit';     // un sol canal també ha d'omplir els dos costats
                font.connect(est).connect(parteix);
                parteix.connect(ajunta, 0, i * 2); parteix.connect(ajunta, 1, i * 2 + 1);
            });
            if (onBloc === true) {                       // la targeta de so de la taula ja en té quatre, i el navegador hi arriba
                ctx.destination.channelCount = 4; ctx.destination.channelInterpretation = 'discrete';
                (surt4 = ajunta).connect(ctx.destination);
                canvi();
                return;
            }
            surt4 = new AudioWorkletNode(ctx, 'surt4', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 4, channelCountMode: 'explicit', channelInterpretation: 'discrete' });
            surt4.port.onmessage = e => onBloc(e.data);
            ajunta.connect(surt4).connect(ctx.destination);                  // en surt silenci: només el fa córrer
            // El mòbil no ha d'obrir la mesa dos cops
            if (ctx.setSinkId) await ctx.setSinkId({ type: 'none' }).catch(() => {});
            canvi();
        }

        /**
         * El mateix que surt a la sala, també a `onBloc`, en blocs de 1024 mostres (els de l'esquerra i, al darrere, els de la dreta).
         * null: es treu. `aLaSala(false)`: aquí calla, perquè ja sona en un altre lloc.
         */
        let ant = null;
        async function antena(onBloc) {
            await engega();
            if (ant) { ant.node.port.onmessage = null; ant.node.disconnect(); ant.sala.disconnect(); sostre.disconnect(ant.node); ant = null; sostre.connect(ctx.destination); }
            if (!onBloc || taula.quatre) return false;
            ant = { node: new AudioWorkletNode(ctx, 'antena', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] }), sala: ctx.createGain() };
            ant.node.port.onmessage = e => onBloc(e.data);
            sostre.disconnect(ctx.destination);
            sostre.connect(ant.node); ant.node.connect(ant.sala); ant.sala.connect(ctx.destination);
            return true;
        }
        const aLaSala = si => { if (ant) suau(ant.sala.gain, si ? 1 : 0, .05); };

        /** Cada deu mil·lisegons, el nucli diu on és tot. És l'únic rellotge que hi ha: si no hi ha so, no passa res. */
        function rep(m) {
            const abans = ultim;
            ultim = m;
            gesticula(m);
            // Els mandos que mou la línia es veuen moure a la pantalla; els que ha agafat la mà, no
            if (m.l && linia && m.l.id === linia.id) for (const k in m.l.q) if (!linia.cedits.has(k)) {
                const [d, q] = k.split('.');
                if (d === '-1') taula[q] = m.l.q[k]; else if (d !== '2' && (!taula.fx || q !== 'filtre')) plats[d][q] = m.l.q[k];
            }
            if ([0, 1].some(d => ['toca', 'fi', 'vel'].some(k => abans.p[d][k] !== m.p[d][k]) || (abans.p[d].bucle || {}).temps !== (m.p[d].bucle || {}).temps)) canvi();
            if (m.t - batut >= .035 || m.t < batut) { batut = m.t; batec(); }
        }

        // ---- El que es veu a la taula
        const gestos = Gestos.creaGestos();
        /** Els punts dels pads: els de la mà i, als lliures, on AUTO saltarà. */
        const punts = d => plats[d].punts.map((s, i) => s ?? plats[d].auto[i]);
        /** On salta la mescla, o el toc, que ve: als pads, com qui s'ho ha preparat abans. */
        function puntsDAuto(p, de, a) {
            for (const [d, qui, mes] of [[de, 'A', []], [a, 'B', p.meu === null || p.meu === undefined ? [] : [p.meu]]]) {
                const x = plats[d], cops = [...Gestos.salts(p.linia, qui), ...mes];
                if (x.canco && x.mapa && cops.length) x.auto = Gestos.marca(x.punts, cops, c => Ritme.segonsDe(x.mapa, c));
            }
        }
        /** El que la línia acaba de fer: el botó s'apreta just quan se sent. */
        function gesticula(m) {
            if (m.l && linia && m.l.id === linia.id) {
                while (linia.fetes < linia.gestos.length && linia.gestos[linia.fetes].t <= m.l.t + 1e-6) {
                    const e = linia.gestos[linia.fetes++];
                    if (e.d > 1 || linia.cedits.has(e.d + '.' + e.fes)) continue;
                    const x = plats[e.d], s = e.cop !== undefined && x.mapa ? Ritme.segonsDe(x.mapa, e.cop) : null, i = s === null ? -1 : punts(e.d).findIndex(q => q !== null && Math.abs(q - s) < .03);
                    gestos.fet(e.d, e, m.t, i); canvi();
                }
            }
        }
        /** Què té apretat la mà d'AUTO en aquest plat ara mateix; null, res. */
        function gest(d) {
            const l = ultim.l, viva = Boolean(linia && l && l.id === linia.id), meu = viva && d === linia.lliure, N = taula.caixaN || 4, u = viva ? l.t * N : 0;
            return gestos.mira(d, ultim.t, { bucle: ultim.p[d].bucle ? ultim.p[d].bucle.temps : 0, caixaViu: meu && taula.caixa > .01, caixa: meu && taula.caixa > .01 && u - Math.floor(u) < .55, sirena: meu && Boolean(ultim.so), aire: viva && plats[d].aire > .03, costat: viva ? plats[d].costat : 0 });
        }
        /** On és un mando a la vista: el que se sent, amb el nom que té a la taula. Els que no hi són, com són. */
        function vist(d, k) {
            const x = plats[d], auto = Gestos.efectes(x), fx = /^fx(\d|Fons)$/.exec(k);
            if (k === 'filtre') return taula.fx ? x.filtre : Gestos.filtreVist(x);
            if (k === 'pre') return x.cita ? lim(.5 + 20 * Math.log10(x.cita / x.guany) / 24, 0, 1) : x.pre;
            if (k === 'vol') {
                const o = ultim.p[1 - d], y = plats[1 - d];
                if (!(x.bomba > 0) || !o.toca || !y.mapa) return x.vol;
                const f = ((cop(1 - d) % 1) + 1) % 1;                    // s'aparta a cada bombo de l'altra
                return x.vol * Math.sqrt(1 - x.bomba * (f < .55 ? Math.pow(1 - f / .55, 2) : 0));
            }
            if (fx) { const i = Number(fx[1]) || 0, v = fx[1] === 'Fons' ? Math.max(...auto) : auto[i]; return Math.max(v > .02 ? v : 0, v > .02 ? 0 : x.fx[i]); }
            return x[k];
        }
        /** Els efectes que sonen, els hagi posat qui els hagi posat; i quin és el que es té a la mà. */
        const fxVist = d => { const x = plats[d], a = Gestos.efectes(x).map(v => v > .02), i = a.indexOf(true); return { posats: x.fxPosats.map((q, k) => q || a[k]), tria: i >= 0 ? i : x.fxTria }; };

        /** On és el plat ara mateix, en segons. */
        function pos(d) {
            const p = ultim.p[d];
            return p.pos / ctx.sampleRate + (p.toca || p.ma ? p.v * lim(ctx.currentTime - ultim.t, 0, .1) : 0);
        }

        /**
         * El millor de cada cançó que passa pels plats, al sac: per llançar-ho més tard a sobre d'una altra. Es fa quan ja se sap on
         * canta, a estones, i no s'espera ningú.
         */
        async function recull(x, meva, so) {
            const canco = x.canco;
            if (!teRitme(x) || sac.te(canco.id)) return;
            const canals = Array.from({ length: Math.min(2, so.numberOfChannels) }, (_, i) => so.getChannelData(i)), foto = { ...x, memo: null };
            const talls = await Mostres.escull(foto, canals, so.sampleRate, () => new Promise(r => setTimeout(() => r(x.meva === meva), 0))).catch(() => []);
            if (x.meva === meva && talls.length) { sac.oblida(); for (const s of sirenes || []) s.usos *= .75; sac.posa(canco, talls); for (const y of plats) if (y.tocs && y !== x) y.tocs = null; }
        }

        const carrega = (d, canco, mes) => (plats[d].obrint = obre(d, canco, mes));
        async function obre(d, canco, { des = null } = {}) {
            const x = plats[d], meva = (x.meva = (x.meva || 0) + 1);
            if (mescla) aturaMescla(); else pla = null;       // canvia el disc: el que hi havia previst ja no val
            Object.assign(x, { carregant: true, error: '', canco, velMa: false, aPunt: false, cap: null });
            canvi();
            try {
                await engega();
                const dades = await llegeix(canco);
                const etiqueta = Generes.etiqueta(dades);         // descodificar buida els bytes: abans
                const so = await ctx.decodeAudioData(dades);
                if (meva !== x.meva) return false;
                if (so.duration > 1200) throw Object.assign(new Error('llarga'), { codi: 'djLlarga' });
                const E = so.getChannelData(0), D = so.numberOfChannels > 1 ? so.getChannelData(1) : E, mono = new Float32Array(so.length);
                for (let i = 0; i < mono.length; i++) mono[i] = (E[i] + D[i]) * .5;
                const a = await analitzaCanco(mono, so.sampleRate, v => { if (meva === x.meva && x.canco) { x.veu = v; posaGenere(x); canvi(); recull(x, meva, so); } });
                if (meva !== x.meva) return false;
                const desat = memoria.llegeix(canco.id) || {};
                // Picat amb el dit mana sobre el que s'ha trobat; ×2 i ÷2 només en canvien el compte
                const escala = desat.bpm ? 1 : desat.escala || 1, bpm = desat.bpm || a.bpm * escala, primer = desat.primer ?? a.primer;
                const ritme = desat.bpm || !(a.mapa && a.mapa.length) ? { mapa: bpm ? [[primer, 0, 60 / bpm]] : null, frase: [], inici: 0, forca: null } : { mapa: a.mapa, frase: a.frase, inici: a.inici, forca: a.forca };
                const cue = desat.cue ?? null, inici = des ?? cue ?? 0;
                Object.assign(x, { carregant: false, sr: ctx.sampleRate, durada: so.duration, gastat: false, ondes: a.ondes, cimAguts: a.cimAguts, cimMitjos: a.cimMitjos, nivells: a.nivells || null, confianca: desat.bpm ? 1 : a.confianca, guany: a.guany, serie: a.guany, bpm, primer, ...ritme, escala: 1, entrat: null, to: 0, bomba: 0, gel: 0, tocs: null, tocat: false, veu: null, paraules: a.paraules || null, segures: a.segures || null, etiqueta, so: { bpm: a.bpm, mapa: a.mapa, forca: a.forca }, aMa: Boolean(desat.bpm), cue, punts: Array.from({ length: 8 }, (_, i) => (desat.punts || [])[i] ?? null), toc: [], previ: false, reves: false, entrada: null, rodant: false });
                if (escala !== 1) compta(x, escala);
                posaGenere(x);
                envia({ k: 'slip', d, on: false }); x.slip = false;
                const canals = so.numberOfChannels > 1 ? [new Float32Array(E), new Float32Array(D)] : [new Float32Array(E)];
                envia({ k: 'carrega', d, canals, ...perAlNucli(x), pos: inici * ctx.sampleRate }, canals.map(c => c.buffer));
                ultim.p[d] = { pos: inici * ctx.sampleRate, v: 0, vel: 1, toca: false, ma: false, fi: false, bucle: null };
                memoria.desa(canco.id, { vist: bpm });         // per ensenyar-lo a la llista
                aplica(d);
                canvi();
                return true;
            } catch (e) {
                if (meva !== x.meva) return false;
                const meu = nouPlat();
                Object.assign(x, meu, { meva, error: e.codi || 'djNoLlegeix' });
                envia({ k: 'treu', d });
                canvi();
                return false;
            }
        }

        /** De quin gènere és: el que ha dit la mà, l'etiqueta, o l'oïda; i quan se sap quanta veu hi ha, s'hi torna. */
        function posaGenere(x) {
            const v = x.veu && x.veu.veu.length ? x.veu.veu.reduce((n, q) => n + q, 0) / x.veu.veu.length / 100 : null;
            const g = Generes.genereDe({ aMa: (memoria.llegeix(x.canco.id) || {}).genere, etiqueta: x.etiqueta, so: x.so, veu: v });
            x.genere = g.genere; x.quiGenere = g.qui;
        }

        /** Comptar el doble de cops, o la meitat, sobre la mateixa graella. */
        const compta = (x, n) => { x.escala *= n; x.mapa = x.mapa && x.mapa.map(([t, i, m]) => [t, i * n, m / n]); x.frase = x.frase.map(([c, q]) => [Math.round(c * n), Math.round(q * n) % 32]); };
        const perAlNucli = x => ({ bpm: x.bpm, primer: x.primer * ctx.sampleRate, mapa: x.mapa && x.mapa.map(([t, i, m]) => [t * ctx.sampleRate, i, m * ctx.sampleRate]) });
        const desa = d => { const x = plats[d]; if (x.canco) memoria.desa(x.canco.id, { cue: x.cue, punts: x.punts, bpm: x.aMa ? x.bpm : undefined, primer: x.aMa ? x.primer : undefined, escala: !x.aMa && x.escala !== 1 ? x.escala : undefined }); };
        const graella = d => { envia({ k: 'graella', d, ...perAlNucli(plats[d]) }); desa(d); aplica(d); };
        const posaVel = (d, v) => { envia({ k: 'vel', d, v }); ultim.p[d].vel = v; aplica(d); };
        /** El cop més proper, per marcar punts que després entrin a temps. */
        const alCop = (x, s) => (x.mapa && taula.quantitza ? Math.max(0, Ritme.segonsDe(x.mapa, Math.round(Ritme.copDe(x.mapa, s)))) : s);
        /** Per quin cop va, amb decimals. */
        const cop = d => (plats[d].mapa ? Ritme.copDe(plats[d].mapa, pos(d)) : 0);

        // ---- El que es pot fer amb un plat
        const ACCIONS = {
            play(d) {
                const p = ultim.p[d];
                plats[d].gastat = false;
                if (plats[d].previ) { plats[d].previ = false; return; }      // amb el CUE aguantat, es queda sonant
                if (plats[d].aPunt && !p.toca) {
                    plats[d].aPunt = false;
                    if (ultim.p[1 - d].toca) { envia({ k: 'quadra', d, max: MAX_A_PUNT }); p.toca = true; return; }
                    posaVel(d, 1);
                }
                envia({ k: 'toca', d, on: !p.toca }); p.toca = !p.toca;
            },
            /** El CUE d'una mesa: sonant, torna al punt; al punt, sona mentre s'aguanta; en un altre lloc, el marca. */
            cueMesa(d, on) {
                const x = plats[d], p = ultim.p[d], para = () => { envia({ k: 'toca', d, on: false }); p.toca = false; ves(d, x.cue ?? Math.max(0, x.primer)); };
                if (!on) { if (x.previ) { x.previ = false; para(); } return; }
                if (p.toca) para();
                else if (x.cue !== null && Math.abs(pos(d) - x.cue) < .03) { x.previ = true; envia({ k: 'toca', d, on: true }); p.toca = true; }
                else { x.cue = alCop(x, pos(d)); if (Math.abs(x.cue - pos(d)) > .001) ves(d, x.cue); desa(d); }
            },
            reves(d, on) { plats[d].reves = Boolean(on); envia({ k: 'reves', d, on: Boolean(on) }); },
            slip(d) { plats[d].slip = !plats[d].slip; envia({ k: 'slip', d, on: plats[d].slip }); },
            salt(d, temps) { envia({ k: 'salt', d, temps }); },
            cascos(d) { plats[d].cascos = !plats[d].cascos; aplica(d); },
            midaBucle(d, passos) {
                const x = plats[d];
                x.midaBucle = lim(x.midaBucle * Math.pow(2, passos), .125, 32);
                if (ultim.p[d].bucle) envia({ k: 'bucle', d, temps: x.midaBucle });
            },
            bucleOn(d) { envia({ k: 'bucle', d, temps: ultim.p[d].bucle ? 0 : plats[d].midaBucle }); },
            /** IN i OUT: el bucle va d'on s'ha premut l'un fins on es prem l'altre, a cops sencers si passa d'un. */
            entrada(d) { plats[d].entrada = alCop(plats[d], pos(d)); if (ultim.p[d].bucle) envia({ k: 'bucle', d, temps: 0 }); },
            sortida(d) {
                const x = plats[d], b = ultim.p[d].bucle;
                if (b) { envia({ k: 'bucle', d, temps: 0 }); x.entrada = null; return; }
                if (x.entrada === null) return;
                const cops = x.mapa ? cop(d) - Ritme.copDe(x.mapa, x.entrada) : (pos(d) - x.entrada) * 2, temps = taula.quantitza && cops > .75 ? Math.round(cops) : Math.round(cops * 4) / 4;
                if (temps >= .25) envia({ k: 'bucle', d, temps, a: x.entrada * ctx.sampleRate });
            },
            /** Mentre s'aguanta, el tros es repeteix; en deixar-lo, la cançó és on hauria estat. `v`: cops, o 0. */
            roda(d, v) { ACCIONS.tros(d, v ? { temps: v } : null); },
            /** Un dels vuit cops d'aquesta frase, repetit mentre s'aguanta. */
            tall(d, i) {
                const x = plats[d];
                if (i === null || i === undefined || i < 0) { ACCIONS.tros(d, null); return; }
                const m = x.mapa || [[0, 0, .5]], b = x.fraseInici ?? Math.floor(Ritme.copDe(m, pos(d)) / 8 + .01) * 8;
                x.fraseInici = b;
                ACCIONS.tros(d, { temps: 1, a: Math.max(0, Ritme.segonsDe(m, b + i)) * ctx.sampleRate, hi: true });
            },
            tros(d, m) {
                const x = plats[d];
                if (m) { x.rodant = true; envia({ k: 'slip', d, on: true }); envia({ k: 'bucle', d, ...m }); return; }
                if (!x.rodant) return;
                x.rodant = false; x.fraseInici = undefined;
                envia({ k: 'bucle', d, temps: 0 }); envia({ k: 'slip', d, on: x.slip });
            },
            // ---- Efectes: 0 eco, 1 reverb, 2 flanger
            fxTria(d, i) { const x = plats[d], on = x.fxPosats[x.fxTria]; x.fxPosats = [0, 1, 2].map(k => on && k === i); x.fxTria = i; aplica(d); },
            fxOn(d, on) { const x = plats[d], i = x.fxTria; x.fxPosats[i] = on === undefined ? !x.fxPosats[i] : Boolean(on); aplica(d); },
            fxPosa(d, i) { plats[d].fxPosats[i] = !plats[d].fxPosats[i]; aplica(d); },
            fxFons(d, v) { plats[d].fx = [0, 1, 2].map(() => lim(v, 0, 1)); aplica(d); },
            /** Un pad d'efecte, mentre s'aguanta: [quin, si o no]. 3 i 4 són els dos filtres. */
            fxPad(d, [i, on]) { const x = plats[d]; x.fxPads = x.fxPads.filter(k => k !== i).concat(on ? [i] : []); aplica(d); },
            /** Sense greus, sense veu, sense aguts: [greus, mitjos, aguts]. Un segon toc ho torna. */
            mata(d, quins) { const x = plats[d], ja = quins.every((q, i) => Boolean(q) === x.mates[i]); x.mates = quins.map(q => Boolean(q) && !ja); aplica(d); },
            magic(d) { envia({ k: 'quadra', d, max: MAX_PITCH }); },
            /**
             * Posada a mà mentre sona l'altra: ja al seu tempo i a l'1 del primer compàs, però parada. Amb el PLAY entra al cop
             * (`play`). Si AUTO està encès, ja ho calcula ell; i si la mà toca el pitch, mana la mà.
             */
            aPunt(d) {
                const x = plats[d], y = plats[1 - d], p = ultim.p[1 - d];
                if (taula.auto || ultim.p[d].toca || !p.toca || !teRitme(x) || !teRitme(y)) return;
                const v = [1, 2, .5].map(k => y.bpm * p.vel * k / x.bpm).sort((a, b) => Math.abs(Math.log(a)) - Math.abs(Math.log(b)))[0];
                if (Math.abs(v - 1) > MAX_A_PUNT) return;
                posaVel(d, v);
                if (x.cue === null) ves(d, Math.max(0, Ritme.segonsDe(x.mapa, Math.ceil(Ritme.copDe(x.mapa, Math.max(0, x.primer)) / 4 - .01) * 4)));
                x.aPunt = true;
            },
            /** El gènere, a mà: una de les claus de PERFILS; null, que ho torni a decidir ell. */
            genere(d, g) { memoria.desa(plats[d].canco.id, { genere: Generes.PERFILS[g] ? g : undefined }); posaGenere(plats[d]); },
            /** El to es queda on és encara que es mogui el tempo. */
            clau(d) { const p = ultim.p[d]; p.clau = !p.clau; envia({ k: 'clau', d, on: p.clau }); },
            /** Un toc atura; parat, va al punt CUE; un altre, al principi; i un altre, al primer cop. */
            stop(d) {
                const x = plats[d], p = ultim.p[d], ara = pos(d), a = s => Math.abs(ara - s) < .03;
                if (p.toca) { envia({ k: 'toca', d, on: false }); p.toca = false; return; }
                const llocs = [x.cue, 0, x.primer].filter(s => s !== null), i = llocs.findIndex(a);
                ves(d, llocs[(i + 1) % llocs.length]);
            },
            cue(d) { const x = plats[d]; x.cue = ultim.p[d].toca ? alCop(x, pos(d)) : pos(d); desa(d); },
            frena(d) { envia({ k: 'toca', d, on: false, frena: true }); ultim.p[d].toca = false; },
            bucle(d, temps) { const b = ultim.p[d].bucle; envia({ k: 'bucle', d, temps: b && b.temps === temps ? 0 : temps }); },
            punt(d, i) {
                const x = plats[d];
                if (x.punts[i] === null && x.auto[i] !== null) ves(d, x.auto[i]);
                else if (x.punts[i] === null) { x.punts[i] = ultim.p[d].toca ? alCop(x, pos(d)) : pos(d); desa(d); } else ves(d, x.punts[i]);
            },
            treuPunt(d, i) { plats[d].punts[i] = plats[d].auto[i] = null; desa(d); },
            /** Fora el disc: el plat queda buit, i els mandos on eren. */
            treu(d) {
                Object.assign(plats[d], { canco: null, ondes: null, durada: 0, bpm: 0, primer: 0, mapa: null, frase: [], forca: null, escala: 1, veu: null, paraules: null, segures: null, cue: null, punts: Array(8).fill(null), auto: Array(8).fill(null), cita: 0, guany: 1, toc: [], gastat: false, previ: false, reves: false, slip: false, entrada: null, rodant: false, to: 0, bomba: 0, gel: 0, tocs: null });
                envia({ k: 'treu', d });
                ultim.p[d] = { pos: 0, v: 0, vel: 1, toca: false, ma: false, fi: false, bucle: null };
                aplica(d);
            },
            /** -1…1 → ±16 % */
            pitch(d, v) { plats[d].velMa = true; plats[d].aPunt = false; posaVel(d, 1 + lim(v, -1, 1) * MAX_PITCH); },
            ves(d, s) { ves(d, s); },
            ma(d, on) { envia({ k: 'ma', d, on: Boolean(on) }); ultim.p[d].ma = Boolean(on); },
            gir(d, s) { envia({ k: 'gir', d, mostres: s * ctx.sampleRate }); },
            empeny(d, s) { envia({ k: 'empeny', d, mostres: s * ctx.sampleRate }); },
            /** Picar el ritme amb el dit. */
            tap(d) {
                const x = plats[d], ara = ctx.currentTime;
                x.toc = (x.toc.length && ara - x.toc[x.toc.length - 1] < 2 ? x.toc : []).concat(ara).slice(-12);
                if (x.toc.length < 4) return;
                x.bpm = Math.round(60 * (x.toc.length - 1) / (ara - x.toc[0]) / (ultim.p[d].vel || 1) * 100) / 100;
                x.primer = pos(d);
                Object.assign(x, { aMa: true, mapa: [[x.primer, 0, 60 / x.bpm]], frase: [], inici: 0, forca: null, escala: 1, confianca: 1 });
                graella(d);
            },
            doble(d) { const x = plats[d]; if (x.bpm && x.bpm < 130) { x.bpm *= 2; compta(x, 2); graella(d); } },
            meitat(d) { const x = plats[d]; if (x.bpm > 80) { x.bpm /= 2; compta(x, .5); graella(d); } },
        };
        [0, 1, 2].forEach(i => { ACCIONS['fx' + i] = (d, v) => { plats[d].fx[i] = lim(v, 0, 1); aplica(d); }; });
        for (const k of ['pre', 'fxTemps', ...MANDOS]) ACCIONS[k] = (d, v) => { plats[d][k] = lim(v, 0, 1); aplica(d); };

        function ves(d, s) { const m = lim(s, 0, plats[d].durada) * ctx.sampleRate; envia({ k: 'ves', d, pos: m }); ultim.p[d].pos = m; ultim.t = ctx.currentTime; }

        /**
         * Qui toca mana. Un mando que es toca enmig d'una mescla se'l queda la mà, i la resta segueix. Els
         * bucles i els salts, igual. Agafar el disc, el PLAY o el que canvia el compte, l'atura tota.
         */
        const JUGA = { bucle: 'bucle', bucleOn: 'bucle', midaBucle: 'bucle', entrada: 'bucle', sortida: 'bucle', roda: 'bucle', tall: 'bucle', ves: 'salta', punt: 'salta', salt: 'salta', pitch: 'rampa' };
        const ATURA = new Set(['play', 'cueMesa', 'stop', 'ma', 'magic', 'treu', 'frena', 'reves', 'tap', 'doble', 'meitat']);
        const SENSE_CANCO = new Set(['pre', 'cascos', 'fx0', 'fx1', 'fx2', 'fxTria', 'fxOn', 'fxPosa', 'fxFons', 'fxPad', 'fxTemps', 'mata', ...MANDOS]);
        function cedeix(d, q) {
            const k = d + '.' + q;
            if (deute) delete deute[k];
            if (!linia || linia.cedits.has(k)) return;
            linia.cedits.add(k);
            envia({ k: 'cedeix', d, q });
        }
        /** Una ordre: 'a.play', 'b.bucle' amb 4, 'creuat' amb .5… La mateixa per a la pantalla i la mesa. */
        function fes(ordre, valor) {
            const [qui, que] = ordre.split('.');
            if (qui === 'a' || qui === 'b') {
                const d = qui === 'a' ? 0 : 1;
                if (!ACCIONS[que] || (!SENSE_CANCO.has(que) && (!plats[d].ondes || plats[d].carregant))) return false;
                if (ctx.state !== 'running') ctx.resume().catch(() => {});
                if (!SENSE_CANCO.has(que)) aturaToc();
                if (ATURA.has(que)) aturaMescla();
                else if (MANDOS.includes(que)) {
                    cedeix(d, que);
                    // El que es veu en un sol mando, la mà ho agafa tot: el FILTER es queda els dos filtres, i el fader, el que l'apartava
                    for (const q of que === 'filtre' && !taula.fx ? ['hp', 'lp'] : que === 'vol' ? ['bomba'] : []) if (plats[d][q]) { cedeix(d, q); plats[d][q] = 0; }
                }
                else if (JUGA[que]) cedeix(d, JUGA[que]);
                ACCIONS[que](d, valor);
            } else if (qui === 'creuat') { cedeix(-1, 'creuat'); taula.creuat = lim(valor, 0, 1); [0, 1].forEach(aplica); }
            else if (qui === 'corba') { cedeix(-1, 'corba'); taula.corba = valor === undefined ? 1 - taula.corba : valor > .5 ? 1 : 0; [0, 1].forEach(aplica); }
            else if (qui === 'volum') { taula.volum = lim(valor, 0, 1); [0, 1].forEach(aplica); }
            else if (qui === 'cascosMescla' || qui === 'cascosVol') { taula[qui] = lim(valor, 0, 1); [0, 1].forEach(aplica); }
            else if (qui === 'volMostres') {
                taula.volMostres = lim(valor, 0, 1);
                for (const p of actives) if (p.g) p.g.gain.setTargetAtTime(taula.volMostres, ctx.currentTime, .01);
            }
            else if (qui === 'mostra') { mostra(valor); return true; }
            else if (qui === 'fxTaula') { taula.fx = lim(valor | 0, 0, FX_TAULA.length - 1); [0, 1].forEach(aplica); }
            else if (qui === 'fxFons') { for (const x of plats) x.fx = [0, 1, 2].map(() => lim(valor, 0, 1)); [0, 1].forEach(aplica); }
            else if (qui === 'senseFx') { taula.fx = 0; for (const x of plats) Object.assign(x, { fxPosats: [false, false, false], fxPads: [], mates: [false, false, false] }); [0, 1].forEach(aplica); }
            else if (qui === 'quantitza') taula.quantitza = !taula.quantitza;
            else if (qui === 'automix') {
                // Enmig d'una mescla, el mateix botó la deixa; i un altre cop, l'acaba des d'on és
                if (!mescla) mesclaAra();
                else if (!mescla.prepara && ctx.currentTime - mescla.t0 > .5) { const { de } = mescla; noAbans = { d: de, meva: plats[de].meva, cop: cop(de) + 32 }; aturaMescla(); }
            }
            else if (qui === 'auto') {
                // En silenci, prémer-lo és demanar que comenci la festa, encara que ja fos encès
                const quiet = mana() < 0 && !mescla && !plats.some(p => p.carregant);
                taula.auto = valor === undefined ? quiet || !taula.auto : Boolean(valor);
                if (!taula.auto) { aturaToc(); for (const x of plats) x.tocs = null; }
                if (taula.auto && quiet) mesclaAra();
            }
            // Des de la notificació o els auriculars: la que ve, sense desfer la mescla si ja n'hi ha una; i tornar-hi després d'una pausa
            else if (qui === 'seguent') { if (!mescla) mesclaAra(); }
            else if (qui === 'segueix') { if (mana() < 0) { const d = parada; if (d >= 0 && plats[d].ondes && !plats[d].carregant) fes((d ? 'b' : 'a') + '.play'); else fes('auto', true); } }
            else if (qui === 'calla') { if (mana() >= 0) parada = mana(); silenciPads(); aturaMescla(); callat = true; [0, 1].forEach(d => { if (ultim.p[d].toca) { envia({ k: 'toca', d, on: false }); ultim.p[d].toca = false; } }); }
            else return false;
            canvi();
            return true;
        }

        // ---- Sampler. Cada pad té una veu pròpia, fins i tot si coincideixen els dos plats.
        const sons = [], veusPad = new Map(), actives = new Set();
        function tallaPad(p) {
            if (p.tallat) return;
            p.tallat = true;
            if (p.s) {
                const t = ctx.currentTime;
                p.g.gain.setTargetAtTime(0, t, .006);
                p.s.stop(t + .04);
            }
            actives.delete(p);
            if (veusPad.get(p.id) === p) veusPad.delete(p.id);
        }
        function silenciPads() { for (const p of actives) tallaPad(p); }
        function mostra(v) {
            const [i, on, id] = Array.isArray(v) ? v : [v, null, 'toc' + v];
            if (!Number.isInteger(i) || i < 0 || i >= MOSTRES.length) return;
            const vell = veusPad.get(id);
            if (on === false) {
                if (!vell || !vell.premut) return;
                vell.premut = false;
                // Un toc breu deixa acabar la mostra. Una pulsació llarga talla amb una cua curta.
                if (performance.now() - vell.inici >= 210) tallaPad(vell);
                else if (vell.s) vell.s.loop = false;
                return;
            }
            if (vell) tallaPad(vell);
            const p = { id, inici: performance.now(), premut: Boolean(on) };
            actives.add(p); veusPad.set(id, p);
            engega().then(() => {
                if (p.tallat) return;
                const d = mana(), bpm = d < 0 ? 0 : plats[d].bpm * (ultim.p[d].vel || 1);
                const pols = 60 / lim(bpm || 160, 70, 220);
                if (!sons[i]) sons[i] = faMostra(i, ctx.sampleRate);
                const x = sons[i], sr = ctx.sampleRate;
                // Omple el final amb silenci: els cops curts es repeteixen a tempo sense desafinar.
                const n = Math.round(pols * sr), llarg = i < 3 ? n : x.length;
                const b = ctx.createBuffer(1, llarg, sr), y = b.getChannelData(0);
                y.set(x.subarray(0, llarg));
                if (llarg < x.length) for (let j = 0; j < sr * .01; j++) y[llarg - 1 - j] *= j / (sr * .01);
                const s = p.s = ctx.createBufferSource(), g = p.g = ctx.createGain();
                s.buffer = b; s.loop = p.premut; g.gain.value = taula.volMostres;
                s.connect(g).connect(mestre);
                s.onended = () => {
                    g.disconnect(); actives.delete(p);
                    if (veusPad.get(id) === p) veusPad.delete(id);
                };
                s.start();
            }).catch(() => { actives.delete(p); if (veusPad.get(id) === p) veusPad.delete(id); });
        }

        // ---- Automix
        /** El plat que porta la festa: el que sona, i si sonen tots dos, el que se sent més. */
        function mana() {
            if (linia && linia.cita !== undefined) return linia.plat;       // l'altra només hi treu el cap
            const [a, b] = ultim.p, g = creuats();
            if (!a.toca && !b.toca) return -1;
            if (a.toca !== b.toca) return a.toca ? 0 : 1;
            return g[0] * plats[0].vol >= g[1] * plats[1].vol ? 0 : 1;
        }

        /** Ja ha fet la seva: s'ha acabat, l'automix l'ha deixat enrere, o parada passat el mig. */
        const gastada = d => Boolean(ultim.p[d].fi || plats[d].gastat || (!ultim.p[d].toca && pos(d) > plats[d].durada * .5));

        /** Quant grinyolaran els tons. La que entra es posa al tempo de l'altra sense canviar de to. Fins a .35 no se sent. */
        const xocDe = (de, a) => lim((xoc(plats[de].canco, plats[a].canco, Math.pow(2, pujaDe(de) / 12)) - .35) / .65, 0, 1);
        /** Quants semitons sonarà la que entra per sobre de la que hi ha, de com es van gravar. */
        const pujaDe = de => -plats[de].to - (ultim.p[de].clau ? 0 : 12 * Math.log2(ultim.p[de].vel || 1));
        /** Per on entra la que ve, si algú ja ho ha triat: el seu CUE, o on l'han deixada. */
        const triat = d => { const x = plats[d]; return x.cue !== null || pos(d) > .05 ? (x.mapa ? Math.round(Ritme.copDe(x.mapa, pos(d))) : pos(d) * 2) : null; };
        const REPOS = ['baix', 'mig', 'alt', 'vol', 'eco', 'hp', 'lp', 'filtre', 'pong', 'ecoT', 'rev', 'aire', ...DINS];
        /** On són els mandos quan ningú no mescla: els que una altra mescla encara deu, on han de tornar. */
        const reposDe = d => { const deu = deute || (linia && linia.finals) || {}; return Object.fromEntries(REPOS.map(q => [q, deu[d + '.' + q] ?? plats[d][q]])); };
        const compteDe = d => (plats[d].mapa ? cop(d) : pos(d) * 2);

        /** La mescla sencera de `de` cap a `a`, escrita. */
        function escriuMescla(de, a, mes) {
            const x0 = de === 0 ? taula.creuat : 1 - taula.creuat, ja = ultim.p[a].toca, A = reposDe(de), B = reposDe(a);
            B.vol = Math.max(B.vol, .9);
            const { firma = false, dosi = 1, estada = null, millor = false, atzar } = estil(plats[de].canco, plats[a].canco) || {}, x = plats[de];
            // La lletra se sent a poc a poc: el que ja se'n sàpiga ara
            for (const p of [plats[de], plats[a]]) { const l = p.canco && lletra(p.canco.id); if (l && l.paraules) Object.assign(p, { paraules: l.paraules, llengua: l.llengua || '', segures: l.segures || {}, titol: l.titol }); }
            const des = compteDe(de), viu = estada && teRitme(x) ? sortida(x, desDOn(x, Ritme.copDe(x.mapa, x.entrat ?? pos(de)), estada[0]), estada, ultim.p[de].vel || 1) : null;
            if (!ja) B.to = 0;
            return (mes.ara ? Rutines.preparaAra : prepara)(plats[de], plats[a], { vel: ultim.p[de].vel || 1, des, fix: ja ? null : triat(a), xoc: xocDe(de, a), grinyolen: grinyolen(plats[de].canco, plats[a].canco, Math.pow(2, pujaDe(de) / 12)), puja: pujaDe(de), x0: ja ? x0 : 0, repos: { A, B }, girat: ja && plats[a].baix > plats[de].baix, ja, passat, trucs, firma, dosi, millor, ...(atzar && { atzar }), ...(estada && { quant: estada[0] }), viu, ...opcions, ...mes });
        }
        /**
         * Quant s'ha de pujar `a` perquè caigui tan forta com el que sonava, 1…1,33. El guany de sèrie iguala les cançons senceres,
         * però el tros on cau pot ser més fluix que el que deixa l'altra, i llavors la caiguda decep. Si és més fort, ja va bé.
         */
        const PUJA_MAX = 2.5;                                 // dB
        function empat(de, a, p) {
            const sent = (x, guany, des, fins) => {
                const [i, j] = [des, fins].map(c => Math.round(Ritme.segonsDe(x.mapa, c))), q = x.nivells.subarray(Math.max(0, i), Math.max(0, j));
                return q.length ? q.reduce((s, v) => s + v, 0) / q.length * guany * guany : 0;
            };
            const A = plats[de], B = plats[a];
            if (![A, B].every(x => x.nivells && teRitme(x)) || p.meu === null || p.meu === undefined) return 1;
            const abans = p.seu + Math.min(-16, ...p.linia.map(e => e.t)), cau = p.cau ?? p.meu + (p.rutina === 'flota' ? p.llarg : p.rutina === 'blend' ? p.baix : 0);
            const x = sent(A, A.guany, abans - 32, abans), y = sent(B, B.serie, cau, cau + 32);
            return x > 0 && y > 0 ? Math.pow(10, lim(10 * Math.log10(x / y), 0, PUJA_MAX) / 20) : 1;
        }
        /** I cap al nucli: A i B passen a ser els plats de debò, i el crossfader mira cap on toca. */
        function enviaLinia(p, de, a, finals, sola = false) {
            linia = { id: ++ids, cedits: new Set(), finals };
            const FETS = ['entra', 'salta', 'bucle', 'para', 'rampa', 'enrere', 'scratch', 'esclat'];
            linia.gestos = p.linia.filter(e => FETS.includes(e.fes)).map(e => ({ ...e, d: e.plat === 'A' ? de : e.plat === 'B' || !e.plat ? a : 2 })).sort((x, y) => x.t - y.t);
            linia.fetes = 0; linia.lliure = a;
            puntsDAuto(p, de, a);
            const gira = v => (v === undefined || a === 1 ? v : 1 - v), plat = { A: de, B: a, C: 2 };
            envia({ k: 'linia', id: linia.id, ref: de, seu: p.seu, fi: p.fi, sola, linia: p.linia.map(e => (e.fes === 'creuat' ? { ...e, d: -1, de: gira(e.de), fins: gira(e.fins), val: gira(e.val) } : !e.plat ? { ...e, d: -1 } : { ...e, d: plat[e.plat] })) });
        }

        /** Les mostres que lliguen amb la que sona: les que hi van de tempo, amb els semitons que els calen perquè no hi grinyolin. */
        function mostresPer(d, dosi) {
            const x = plats[d], p = ultim.p[d], bpm = x.bpm * (p.vel || 1), to0 = x.to - (p.clau ? 0 : -12 * Math.log2(p.vel || 1)), ve = plats[1 - d].canco;
            if (!teRitme(x)) return [];
            if (dosi === 2 && !sirenes) sirenes = Mostres.sirenes(ctx.sampleRate);
            // Qui canta, o fa una melodia, només pot ser la que ve: se'n sent una frase, i al cap d'una estona arriba. La veu d'un tema que no hi té res a veure, no
            return [...sac.tot(), ...(dosi === 2 ? sirenes : [])].filter(q => q.canco.id !== x.canco.id && (q.mena === 'sirena' || (ve && ve.id === q.canco.id)) && Math.abs(Rutines.estira(bpm, q.bpm) - 1) <= .09).map(q => {
                let to = 0, grinyola = 0, bo = 9;
                if (q.mena !== 'sirena') for (const k of [0, -1, 1, -2, 2, -3]) { const z = lim((xoc(x.canco, q.canco, Math.pow(2, (k - to0) / 12)) - .35) / .65, 0, 1); if (z + .07 * Math.abs(k) < bo) { bo = z + .07 * Math.abs(k); to = k; grinyola = z; } }
                return { ...q, font: q, to, xoc: grinyola, ve: Boolean(ve && ve.id === q.canco.id) };
            }).filter(q => q.xoc <= .3);
        }

        /**
         * A mitja cançó, quan en sona una de sola, la mà hi fa alguna cosa: poques, on toca, i acabades abans de la mescla que ve.
         * Qualsevol cosa que es toqui a la taula, mana.
         */
        function tocSol(d, c, fi) {
            const x = plats[d];
            if (!x.veu || fi - c < 4 || x.reves || x.previ || x.vol < .1) return;
            const { dosi = 1 } = estil(x.canco) || {};
            // Canviar d'intensitat, de posició o de pla invalida els gestos pendents.
            const clau = [dosi, Math.round(fi), x.bpm, ...REPOS.map(k => x[k])].join();
            if (!x.tocs || x.clauTocs !== clau || c < x.ultimCop - 1) {
                x.clauTocs = clau;
                x.tocs = Moments.tocs(x, { des: c + (x.tocat ? 48 : 24), fins: fi, A: reposDe(d), dosi, llavor: x.canco.id, darrers: darrersTocs, mostres: mostresPer(d, dosi) });
            }
            x.ultimCop = c;
            while (x.tocs.length && x.tocs[0].seu + x.tocs[0].inici < c + .3) x.tocs.shift();
            const q = x.tocs[0];
            if (!q || c < q.seu + q.inici - 3) return;
            x.tocs.shift();
            if (q.seu + q.fi > fi) return;
            const A = reposDe(d), o = 1 - d, y = plats[o], finals = Object.fromEntries(REPOS.map(k => [d + '.' + k, A[k]]));
            // Una frase de la que ve surt del seu plat: el disc hi va, sona, i torna on era. El que no és de cap cançó, del sampler
            const seva = q.mostra && q.mostra.ve && y.canco && y.canco.id === q.mostra.canco.id && y.ondes && !y.carregant && !ultim.p[o].toca && teRitme(y);
            darrersTocs = [q.nom, ...darrersTocs].slice(0, 8);
            if (q.mostra) q.mostra.font.usos++;
            if (seva) {
                const B = reposDe(o), x0 = d === 0 ? taula.creuat : 1 - taula.creuat, torna = { d: o, pos: pos(o) };
                for (const k of REPOS) finals[o + '.' + k] = B[k];
                finals['-1.creuat'] = taula.creuat;
                y.cita = lim(q.mostra.guany, y.guany / 4, y.guany * 4); y.vol = 0; aplica(o);
                enviaLinia({ ...q, linia: Gestos.alPlat(q.linia, q.mostra.cop - 1, x0) }, d, o, finals, true);
                linia.cita = o; linia.torna = torna;
            } else {
                if (q.mostra) { const { font, bpm, mapa } = q.mostra, canals = sac.so(font); envia({ k: 'carrega', d: 2, canals, bpm, mapa }, canals.map(c => c.buffer)); envia({ k: 'mandos', d: 2, v: {}, fix: { guany: q.mostra.guany } }); }
                enviaLinia(q, d, o, finals, true);
            }
            linia.toc = q.nom; linia.plat = d; x.tocat = true;
            // El que se salta no ha sonat: la cançó encara té dret a la seva estona, i d'on se'n surt es torna a mirar
            if (q.salta) { x.entrat = (x.entrat ?? 0) + Ritme.segonsDe(x.mapa, q.salta) - Ritme.segonsDe(x.mapa, q.seu); pla = null; }
            fets = [{ quan: Date.now(), canco: x.canco.titol, nom: q.nom, ...(q.mostra && { de: q.mostra.canco.titol }) }, ...fets].slice(0, 60);
        }
        function aturaToc() {
            if (!linia || !linia.toc) return;
            const { finals, cedits, toc, plat, torna } = linia;
            envia({ k: 'linia', id: 0 });
            if (toc === 'repica') envia({ k: 'bucle', d: plat, temps: 0 });
            linia = null; taula.mestre = 1; taula.caixa = 0;
            for (const k in finals) if (!cedits.has(k)) { const [n, m] = k.split('.'); if (n === '-1') taula[m] = finals[k]; else plats[n][m] = finals[k]; }
            if (torna) tornaCita(torna);
            [0, 1].forEach(aplica);
        }
        /** La frase ja s'ha sentit: el disc torna on era, quiet, a punt per entrar de debò. */
        function tornaCita({ d, pos: s }) {
            envia({ k: 'toca', d, on: false }); envia({ k: 'vel', d, v: 1 }); envia({ k: 'clau', d, on: false });
            Object.assign(ultim.p[d], { toca: false, vel: 1, clau: false, v: 0 });
            plats[d].cita = 0; ves(d, s);
        }

        /** `quan`: una mescla ja escrita; sense, al compàs que ve. */
        async function mesclaAra(quan = null) {
            if (mescla) return;
            aturaToc();
            const de = mana();
            const nova = d => Boolean(plats[d].ondes) && !gastada(d);
            const a = de < 0 ? (nova(0) || plats[0].carregant || !(nova(1) || plats[1].carregant) ? 0 : 1) : 1 - de;
            const guard = (mescla = { de, a, prepara: true });
            canvi();
            // Si la que ve encara s'obre, s'espera: demanar-ne una altra se la saltaria
            if (plats[a].carregant) { await plats[a].obrint; if (mescla !== guard) return; }
            if (!nova(a)) {
                const c = seguent(de < 0 ? 0 : plats[de].bpm * (ultim.p[de].vel || 1));
                mescla = null; quan = null;
                const be = c && await carrega(a, c);
                if (!be) { if (!c) plats[a].error = 'djSenseMes'; canvi(); return; }
                if (de >= 0 && !ultim.p[de].toca && !ultim.p[de].fi) return;
                mescla = guard;
            }
            guard.prepara = false; pla = null;
            if (de < 0) {                                    // no sonava res: que soni
                mescla = deute = null;
                taula.creuat = a; [0, 1].forEach(aplica);
                // Una sessió s'obre de camí a la primera gota, si ningú no ha triat per on
                const x = plats[a], { firma, estada, dosi } = estil(x.canco) || {}, ob = firma && estada && teRitme(x) && triat(a) === null ? obertura(x, estada[0]) : null;
                if (ob) ves(a, Math.max(0, Ritme.segonsDe(x.mapa, ob.cop)));
                else if (dosi === 0 && triat(a) === null) ves(a, so(x)[0]);      // sencera, però sense el silenci del davant
                ACCIONS.play(a);
                plats[a].entrat = ob ? Ritme.segonsDe(x.mapa, ob.gota) : null;
                if ((estil(plats[a].canco) || {}).tempo) alSeuTempo(a);
                canvi();
                return;
            }
            const x = plats[a], ja = ultim.p[a].toca;
            if (ja && teRitme(x) && teRitme(plats[de])) envia({ k: 'quadra', d: a, max: MAX_PITCH });
            const p = quan || escriuMescla(de, a, { ara: true });
            const repos = [reposDe(0), reposDe(1)], finals = { '-1.creuat': a, '-1.corba': taula.corba };
            repos[a].vol = Math.max(repos[a].vol, .9);
            if (!ja) x.to = repos[a].to = 0;
            for (const q of REPOS) finals[a + '.' + q] = repos[a][q];
            Object.assign(guard, { pla: p, t0: ctx.currentTime, repos, corba: taula.corba, des: ja ? null : pos(a) });
            passat = [p.rutina, ...passat].slice(0, 8); trucs = [p.trucs || [], ...trucs].slice(0, 4); deute = null;
            registre = [{ quan: Date.now(), de: plats[de].canco.titol, a: x.canco.titol, bpm: plats[de].bpm * (ultim.p[de].vel || 1), rutina: p.rutina, trucs: p.trucs || [], motius: p.motius, tempo: p.tempo ?? null, lliguen: p.lliguen !== false, pont: p.pont, firma: p.firma }, ...registre].slice(0, 60);
            x.vol = Math.max(x.vol, .9);
            if (!ja) { x.guany = x.serie * (p.sencera ? 1 : empat(de, a, p)); taula.creuat = de; }      // la que entra, callada fins que li toqui
            [0, 1].forEach(aplica);
            enviaLinia(p, de, a, finals);
            canvi();
        }

        /**
         * Atura la mescla i ho deixa tot com sona ara: res no salta de cop. El que la mescla havia mogut
         * i ningú no ha tocat queda com un deute, i es torna a lloc quan només soni una cançó.
         */
        function aturaMescla() {
            pla = null; aturaToc();
            if (!mescla) return;
            if (mescla.pla) {
                const { a, des, repos } = mescla, cedits = linia.cedits;
                envia({ k: 'linia', id: 0 });
                linia = null; taula.mestre = 1; taula.caixa = 0;
                // Si la que entrava encara no se sentia, com si no hagués passat res
                if (des !== null && ultim.p[a].toca && creuats()[a] * plats[a].vol ** 2 < .02) { envia({ k: 'toca', d: a, on: false }); ultim.p[a].toca = false; ves(a, des); }
                // Un redoble que no s'acaba o un vent que no para no són «com sona ara»: això sí que es deixa anar
                for (const d of [0, 1]) {
                    const b = ultim.p[d].bucle;
                    if (b && b.temps <= 8 && !cedits.has(d + '.bucle')) envia({ k: 'bucle', d, temps: 0 });
                    for (const q of ['aire', 'rev', 'pong', 'ecoT', 'to', 'bomba', 'gel', 'costat']) if (!cedits.has(d + '.' + q)) plats[d][q] = repos[d][q];
                }
                if (!cedits.has('-1.corba')) taula.corba = mescla.corba;
                deu(repos, cedits);
                [0, 1].forEach(aplica);
            }
            mescla = null;
        }
        function deu(repos, cedits) {
            deute = {};
            for (const d of [0, 1]) for (const q of REPOS) if (!cedits.has(d + '.' + q) && plats[d][q] !== repos[d][q]) deute[d + '.' + q] = repos[d][q];
            if (!cedits.has('-1.creuat')) deute['-1.creuat'] = true;
        }
        /** Només en sona una: en quatre cops, els mandos tornen on eren. */
        function reposa(d) {
            const e = [];
            for (const k in deute) {
                const [n, q] = k.split('.');
                if (n === '-1') e.push({ t: .1, d: -1, fes: 'creuat', fins: d, dura: 4, corba: 's' });
                else if (Number(n) === d) e.push({ t: .1, d, fes: q, fins: deute[k], dura: 4, corba: 's' });
                else plats[n][q] = deute[k];
            }
            const finals = { ...deute, ...('-1.creuat' in deute ? { '-1.creuat': d } : {}) };
            deute = null;
            linia = { id: ++ids, cedits: new Set(), finals, gestos: [], fetes: 0, lliure: -1 };
            envia({ k: 'linia', id: linia.id, ref: d, seu: compteDe(d), fi: 4.5, sola: true, linia: e });
            aplica(1 - d);
            if (!plats[d].velMa) alSeuTempo(d);
        }

        /** A quina velocitat va una cançó sola: la seva, o la de la sessió si és més viva. Més lenta del que és, mai: avorreix. */
        function velSola(d) {
            const { tempo } = estil(plats[d].canco) || {};
            return tempo && teRitme(plats[d]) ? lim(Rutines.estira(tempo, plats[d].bpm), 1, 1 + MAX_PITCH) : 1;
        }
        /** El tempo, a poc a poc, cap al que li toca. */
        function alSeuTempo(d) {
            const v = velSola(d), s = lim(Math.abs((ultim.p[d].vel || 1) - v) * 350, 5, 20);
            plats[d].cap = { v, fins: ctx.currentTime + s + 1 };
            envia({ k: 'rampa', d, v, s });
        }
        /** El que la cançó duia de més per caure forta se'n va mentre sona sola, sense que es noti: si no, la que ve no la podria atrapar. */
        const RELAXA = .04;                                   // dB per segon
        function relaxa(d) {
            const x = plats[d], ara = ctx.currentTime, fa = Math.min(1, ara - (x.relaxat ?? ara));
            x.relaxat = ara;
            if (!(x.guany > x.serie) || !fa) return;
            x.guany = Math.max(x.serie, x.guany * Math.pow(10, -RELAXA * fa / 20)); aplica(d);
        }
        /** Quan AUTO en té una de sola, vigila que hi arribi: si res li ha aturat la rampa, s'hi torna. El que s'ha posat a mà no es toca. */
        function vigilaTempo(d) {
            const { cap, velMa } = plats[d];
            if (velMa || Math.abs((ultim.p[d].vel || 1) - velSola(d)) < 1e-4) return;
            if (!cap || ctx.currentTime > cap.fins || Math.abs(cap.v - velSola(d)) > 1e-4) alSeuTempo(d);
        }

        /** El nucli ha arribat al final de la línia: la que ha sortit queda gastada, i els seus mandos on eren. */
        function acaba() {
            const m = mescla, { cedits, finals, torna: cita } = linia;
            linia = null; mescla = null; taula.mestre = 1; taula.caixa = 0;
            for (const k in finals) if (!cedits.has(k)) { const [d, q] = k.split('.'); if (d === '-1') taula[q] = finals[k]; else plats[d][q] = finals[k]; }
            if (!m) { if (cita) tornaCita(cita); [0, 1].forEach(aplica); return; }
            const { de, a } = m;
            // Compta des d'on ha caigut, que és quan se l'ha sentit de debò, i no des que ha quedat sola
            plats[a].entrat = m.pla && m.pla.meu !== null && plats[a].mapa ? Math.min(pos(a), Ritme.segonsDe(plats[a].mapa, m.pla.meu)) : pos(a);
            // Si algú té la nova callada, la d'abans no s'ha aturat: segueix sonant, i ja tornarà a lloc
            if (ultim.p[de].toca) deu(m.repos, cedits);
            else { for (const q of REPOS) if (!cedits.has(de + '.' + q)) plats[de][q] = m.repos[de][q]; plats[de].gastat = true; }
            // El tempo torna a lloc sense que es noti
            if (!cedits.has(a + '.rampa')) { plats[a].velMa = false; alSeuTempo(a); }
            [0, 1].forEach(aplica);
        }

        /** D'on a on sona de debò una cançó, en segons: ni el silenci del davant ni el del darrere. */
        function so(x) {
            const q = x.nivells, prou = q && q.length ? .02 * q.reduce((m, v) => Math.max(m, v), 0) : 0, sona = v => v > prou;
            if (!prou) return [0, x.durada];
            const i = q.findIndex(sona), j = q.length - [...q].reverse().findIndex(sona);
            return [i > 1 ? i - .25 : 0, j >= q.length ? x.durada : Math.min(x.durada, j + .5)];
        }
        /** Quants segons fa que sona. */
        const faQueSona = d => (pos(d) - (plats[d].entrat ?? pos(d))) / (ultim.p[d].vel || 1);
        /** Sense ritme clar no hi ha frases per triar: quan ja ha sonat prou, al primer moment que no s'hi canta. */
        function jaNhiHaProu(d) {
            const { estada } = estil(plats[d].canco) || {};
            if (!estada || !plats[1 - d].ondes || gastada(1 - d) || plats[1 - d].tria) return false;
            const fa = faQueSona(d), v = plats[d].veu;
            return fa > estada[1] || (fa > estada[0] && Boolean(v) && !(v.veu[Math.floor(pos(d) / v.pas)] > 50));
        }

        /**
         * Des de quin cop es pot mesclar, si fa un moment s'ha deixat una mescla. Val per a aquella cançó i prou: comptat
         * a sobre d'una altra, queia passat el final. I sempre deixa lloc per sortir-ne.
         */
        const espera = d => (noAbans && noAbans.d === d && noAbans.meva === plats[d].meva ? Math.min(noAbans.cop, Ritme.copDe(plats[d].mapa, plats[d].durada) - 24) : 0);

        /** Unes vint-i-cinc vegades per segon: el que s'ha de decidir. El que s'ha de clavar ja ho té el nucli. */
        function batec() {
            if (linia) {
                if (ultim.fet === linia.id) acaba();
                [0, 1].forEach(d => { if (peces[d]) suau(peces[d].creuat.gain, creuats()[d]); });
                canvi();
            } else if (deute && !mescla) {
                const sonen = [0, 1].filter(d => ultim.p[d].toca);
                if (sonen.length === 1) reposa(sonen[0]);
                else if (!sonen.length) { for (const k in deute) { const [d, q] = k.split('.'); if (d !== '-1') plats[d][q] = deute[k]; } deute = null; [0, 1].forEach(aplica); }
            }
            [0, 1].forEach(d => { if (ultim.p[d].toca && plats[d].entrat === null && !(linia && linia.cita === d)) plats[d].entrat = pos(d); });
            if (!taula.auto || mescla) return;
            const d = mana();
            if (d >= 0) callat = false;
            if (d >= 0 && !linia && !ultim.p[1 - d].toca) relaxa(d);
            if (d >= 0 && !ultim.p[1 - d].toca) vigilaTempo(d);
            if (linia && linia.toc) return;
            if (d >= 0 && !plats[1 - d].carregant && !ultim.p[1 - d].toca) {
                const x = plats[d], y = plats[1 - d], vel = ultim.p[d].vel || 1, queda = (x.durada - pos(d)) / vel, lliure = 1 - d;
                // La següent, a punt des del principi: en un mòbil obrir-la vol uns segons
                if (!y.tria && (!y.ondes || gastada(lliure)) && ctx.currentTime - provat > 2) {
                    provat = ctx.currentTime;
                    const { estada } = estil(x.canco) || {}, c = seguent(x.bpm * vel, estada ? Math.min(queda, estada[0] - faQueSona(d)) : queda);
                    if (c) { carrega(lliure, c); return; }
                }
                if (ultim.p[d].bucle) return;
                if (!y.tria && y.ondes && !gastada(lliure) && teRitme(x) && teRitme(y)) {
                    // El pla es refà si es canvia de cançó, se salta endavant, es toca un mando o es mou el CUE de la que ve
                    const c = cop(d), clau = [x.meva, y.meva, Boolean(x.veu), Boolean(y.veu), x.genere, y.genere, x.bpm, y.bpm, vel.toFixed(2), triat(lliure), taula.creuat, JSON.stringify(estil(x.canco, y.canco) || 0), ...REPOS.map(q => x[q] + ',' + y[q])].join();
                    if (!pla || pla.clau !== clau || c > pla.seu + .5) { pla = { ...escriuMescla(d, lliure, { des: Math.max(c, espera(d)) }), clau }; puntsDAuto(pla, d, lliure); }
                    if (c > pla.seu + pla.inici - 6) { noAbans = null; mesclaAra(pla); }
                    else if (!linia && !deute) tocSol(d, c, pla.seu + pla.inici - 8);
                } else {
                    pla = null;                               // el que hi havia era per a una altra: el compte enrere diria mentida
                    // Sencera, i amb la que ve ja a punt: s'esvaeix just quan s'acaba, i no uns segons abans
                    const sencera = y.ondes && (estil(x.canco) || {}).dosi === 0, fins = COPS_MESCLA * 60 / (x.bpm || 120);
                    if ((sencera ? (so(x)[1] - pos(d)) / vel < fins + .1 : queda < fins + 6) || jaNhiHaProu(d)) mesclaAra();
                    else if (!linia && !deute && teRitme(x)) {
                        // Fins i tot sense cançó següent. Reserva la cua per a una possible fosa.
                        const marge = COPS_MESCLA + Math.ceil(x.bpm / 60 * 6) + 8;
                        tocSol(d, cop(d), Ritme.copDe(x.mapa, x.durada) - marge);
                    }
                }
            } else if (d < 0 && !callat && ultim.p.some(p => p.fi) && !plats.some(p => p.carregant)) mesclaAra();
        }

        const mostres = new Float32Array(512);
        /** L'agulla, 0…1. */
        function nivell(d) {
            if (!peces[d]) return 0;
            peces[d].agulla.getFloatTimeDomainData(mostres);
            let m = 0;
            for (const v of mostres) { const q = Math.abs(v); if (q > m) m = q; }
            return Math.min(1, m);
        }

        const bandes = new Uint8Array(256);
        /** L'espectre del que sona a cada canal, en tantes barres com calgui, 0…1. Els greus, a l'esquerra. */
        function espectre(d, barres) {
            if (!peces[d]) { barres.fill(0); return barres; }
            peces[d].agulla.getByteFrequencyData(bandes);
            const n = barres.length, max = Math.min(bandes.length, Math.floor(16000 / (ctx.sampleRate / 2) * bandes.length));
            for (let i = 0; i < n; i++) {
                const a = Math.floor(Math.pow(max, i / n)), b = Math.max(a + 1, Math.floor(Math.pow(max, (i + 1) / n)));
                let m = 0;
                for (let k = a; k < b; k++) if (bandes[k] > m) m = bandes[k];
                barres[i] = lim((m / 255 - .25) / .7, 0, 1);
            }
            return barres;
        }

        return {
            espectre, mana, vist, fxVist, punts, gest,
            /** Els efectes de la taula que AUTO té sonant, amb el número de FX_TAULA: 1 eco, 2 sala, 4 soroll. */
            fxTaulaVist: () => [0, 1].flatMap(d => { const x = plats[d], [e, r] = Gestos.efectes(x); return !ultim.p[d].toca ? [] : [e > .02 && 1, r > .02 && 2, x.aire > .03 && 4].filter(Boolean); }),
            /** El volum general, amb la mà que l'aguanta abans d'una caiguda. */
            volumVist: () => lim(taula.volum * (linia ? taula.mestre ?? 1 : 1), 0, 1),
            /** El plat que fa sentir una frase abans d'entrar, o -1. */
            cita: () => (linia && linia.cita !== undefined ? linia.cita : -1),
            fes, carrega, pos, cop, nivell, plats, taula, engega, quatreCanals, canals: () => ctx.destination.maxChannelCount || 2, antena, aLaSala, hz: ctx.sampleRate,
            /** Tots dos sonen, a la mateixa velocitat. */
            quadrat: d => ultim.p.every(p => p.toca) && Math.abs(plats[0].bpm * ultim.p[0].vel - plats[1].bpm * ultim.p[1].vel) < .05 && Boolean(plats[d].bpm),
            estat: d => ultim.p[d], sona: () => ultim.p.some(p => p.toca), mesclant: () => Boolean(mescla),
            /** El plat cap on va la mescla o, si no n'hi ha cap, cap on aniria ara. -1: no sona res. */
            vaCap: () => (mescla ? mescla.a : mana() < 0 ? -1 : 1 - mana()),
            /** La mescla que sona, o la que ve: { rutina, motius, t, llarg… }. t, en cops; negatiu, el que falta. */
            mescla: () => (mescla && mescla.pla ? { ...mescla.pla, linia: undefined, de: mescla.de, a: mescla.a, t: ultim.l ? ultim.l.t : 0 } : pla ? { ...pla, linia: undefined, t: cop(mana()) - pla.seu } : null),
            /** El que ha anat fent, la més nova davant: { quan, de, a, rutina, trucs, motius, pont, firma }. */
            registre: () => registre,
            /** El que ha fet a mitja cançó, el més nou davant: { quan, canco, nom }. */
            tocs: () => fets,
            /** El que ve: { a, rutina, compassos i cops (fins que B cau), ara, bpm, tempo, lliguen, pont, firma }. Sense pla encara, null o només `a`. */
            proxima() {
                const p = mescla ? mescla.pla : pla, de = mescla ? mescla.de : mana();
                if (de < 0 || (mescla && !p)) return null;
                const y = plats[1 - de];
                if (!p) return taula.auto && y.canco && !y.gastat && !ultim.p[1 - de].toca ? { a: y.canco.titol } : null;
                return { a: y.canco ? y.canco.titol : '', rutina: p.rutina, compassos: Math.max(0, Math.ceil((p.seu - compteDe(de)) / 4)), cops: p.seu - compteDe(de), ara: Boolean(mescla), bpm: plats[de].bpm * (ultim.p[de].vel || 1), tempo: p.tempo ?? null, lliguen: p.lliguen !== false, pont: p.pont, firma: p.firma };
            },
            bpmAra: d => plats[d].bpm * (ultim.p[d].vel || 1),
            tanca() { silenciPads(); if (node) { node.port.onmessage = null; node.disconnect(); } },
        };
    }

    const api = { nucliPlats, nucliSostre, analitza: Ritme.analitza, planifica, creaMotor, guanyCreuat, eqDb, filtreDe, faMostra, MOSTRES, FX_TAULA, MAX_PITCH };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJMotor = api;
})(typeof window !== 'undefined' ? window : globalThis);
