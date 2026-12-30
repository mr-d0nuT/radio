/*
 * DJ, LA SESSIÓ — escolta les cançons triades i les posa en l'ordre en què ho faria un DJ
 *
 * De cada cançó se'n treu el tempo, el to, l'afinació i l'energia (`oida`, dins d'un Worker).
 * Amb això `ordena` busca el camí que menys grinyola: tempos que lliguen sense estirar gaire,
 * tons que sonen bé junts i una energia que puja a poc a poc, sense sotracs.
 */
(function (root) {
    'use strict';

    const Ritme = root.DJRitme || (typeof require !== 'undefined' ? require('./dj-ritme.js') : null);
    const Veu = root.DJVeu || (typeof require !== 'undefined' ? require('./dj-veu.js') : null);

    // ---------------------------------------------------------------- l'oïda
    /**
     * El to d'una cançó. Corre dins d'un Worker: no pot fer servir res de fora.
     * to: 0 = do … 11 = si; menor; afina: quant se'n va de la nota justa, en semitons (-.5….5);
     * clar: 0…1, com de segur és.
     */
    function oida(mono, sr) {
        const res = { to: 0, menor: true, afina: 0, clar: 0 };
        // Amb els 2.700 Hz de baix n'hi ha prou, i va vuit vegades més de pressa
        const D = Math.max(1, Math.round(sr / 5512)), fs = sr / D, K = 8 * D + 1, h = new Float32Array(K), N = 4096, salt = 2048;
        let sh = 0;
        for (let i = 0; i < K; i++) { const x = (i - (K - 1) / 2) / D * .9; h[i] = (x ? Math.sin(Math.PI * x) / (Math.PI * x) : 1) * (.5 - .5 * Math.cos(2 * Math.PI * (i + .5) / K)); sh += h[i]; }
        const m = Math.floor((mono.length - K) / D);
        if (m < N * 4) return res;
        const y = new Float32Array(m);
        for (let i = 0; i < m; i++) { let s = 0; const o = i * D; for (let k = 0; k < K; k++) s += mono[o + k] * h[k]; y[i] = s / sh; }
        // ---- Espectre
        const cosT = new Float32Array(N / 2), sinT = new Float32Array(N / 2), fin = new Float32Array(N), re = new Float32Array(N), im = new Float32Array(N), gira = new Uint16Array(N);
        for (let i = 0; i < N / 2; i++) { cosT[i] = Math.cos(2 * Math.PI * i / N); sinT[i] = -Math.sin(2 * Math.PI * i / N); }
        const bits = Math.log2(N);
        for (let i = 0; i < N; i++) { fin[i] = .5 - .5 * Math.cos(2 * Math.PI * i / N); let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); gira[i] = r; }
        const fft = () => {
            for (let L = 2; L <= N; L <<= 1) for (let a = 0, q = N / L, H = L >> 1; a < N; a += L) for (let k = 0; k < H; k++) {
                const c = cosT[k * q], s = sinT[k * q], u = a + k, v = u + H, xr = re[v] * c - im[v] * s, xi = re[v] * s + im[v] * c;
                re[v] = re[u] - xr; im[v] = im[u] - xi; re[u] += xr; im[u] += xi;
            }
        };
        const k0 = Math.ceil(60 / fs * N), k1 = Math.min(N / 2 - 2, Math.floor(1900 / fs * N)), B = k1 - k0 + 1;
        const Q = Math.floor((m - N) / salt) + 1, mags = [new Float32Array(B), new Float32Array(B), new Float32Array(B)];
        const fi = new Float32Array(120), pics = [];                    // cada pic: [altura en semitons, pes]
        for (let q = 0; q < Q; q++) {
            const g = mags[q % 3], o = q * salt;
            for (let i = 0; i < N; i++) { const r = gira[i]; re[r] = y[o + i] * fin[i]; im[r] = 0; }
            fft();
            for (let i = 0; i < B; i++) { const k = k0 + i; g[i] = Math.sqrt(re[k] * re[k] + im[k] * im[k]); }
            if (q < 2) continue;
            // El que dura tres finestres és nota; el que només hi és en una, un cop de bombo
            const [a, b, c] = mags, v = i => { const x = a[i], w = b[i], z = c[i]; return x > w ? (w > z ? w : x > z ? z : x) : (x > z ? x : w > z ? z : w); };
            let max = 0;
            for (let i = 0; i < B; i++) { const x = v(i); if (x > max) max = x; }
            if (max < 1e-3) continue;
            for (let i = 1; i < B - 1; i++) {
                const x = v(i);
                if (x < max * .03) continue;
                const e = v(i - 1), d = v(i + 1);
                if (x < e || x <= d) continue;
                const p = (e - d) / (2 * (e - 2 * x + d) || 1), f = (k0 + i + p) * fs / N, st = 69 + 12 * Math.log2(f / 440);
                pics.push(st, Math.sqrt(x / max) * (f < 130 ? .6 : 1));
            }
        }
        if (!pics.length) return res;
        // ---- L'afinació: cap on cauen tots els pics, respecte de la nota més propera
        let sx = 0, sy = 0;
        for (let i = 0; i < pics.length; i += 2) if (pics[i] > 52) { const a = 2 * Math.PI * pics[i]; sx += Math.cos(a) * pics[i + 1]; sy += Math.sin(a) * pics[i + 1]; }
        const afina = Math.atan2(sy, sx) / (2 * Math.PI), croma = new Float64Array(12);
        for (let i = 0; i < pics.length; i += 2) { const st = pics[i] - afina, n = Math.round(st), lluny = Math.abs(st - n); if (lluny < .35) croma[((n % 12) + 12) % 12] += pics[i + 1] * (1 - lluny * 2); }
        // ---- A quin to s'assembla més. Perfils de música de ball: l'escala i el pes de cada grau
        const MAJ = [1, .1, .42, .1, .55, .4, .1, .77, .1, .38, .15, .3], MEN = [1, .1, .36, .45, .08, .4, .1, .75, .3, .08, .42, .16];
        const lliga = (P, t) => { let ma = 0, mb = 0, ab = 0, aa = 0, bb = 0; for (let i = 0; i < 12; i++) { ma += croma[i] / 12; mb += P[i] / 12; } for (let i = 0; i < 12; i++) { const a = croma[(i + t) % 12] - ma, b = P[i] - mb; ab += a * b; aa += a * a; bb += b * b; } return ab / (Math.sqrt(aa * bb) || 1); };
        const notes = [];
        for (let t = 0; t < 12; t++) { notes.push([lliga(MAJ, t), t, false], [lliga(MEN, t), t, true]); }
        notes.sort((x, z) => z[0] - x[0]);
        res.to = notes[0][1]; res.menor = notes[0][2]; res.afina = Math.round(afina * 100) / 100;
        res.clar = Math.max(0, Math.min(1, (notes[0][0] - .35) * 1.6)) * Math.min(1, .5 + (notes[0][0] - notes[1][0]) * 8);
        res.clar = Math.round(res.clar * 100) / 100;
        return res;
    }

    /** Com de forta va: bombo seguit, compassos plens, plats i tempo. 0…1. */
    function energiaDe(a) {
        const f = a.forca;
        if (!f || !f.length) return .2;
        let bombo = 0, ple = 0, alt = 0;
        for (const x of f) { bombo += x >> 7; ple += Math.min(1, (x & 127) / 100); }
        for (let i = 2; i < a.ondes.length; i += 3) alt += a.ondes[i];
        const lim = x => Math.max(0, Math.min(1, x));
        return Math.round(100 * (.35 * bombo / f.length + .25 * ple / f.length + .15 * lim(alt * 3 / a.ondes.length / 110) + .25 * lim((a.bpm - 85) / 65))) / 100;
    }

    /** Quina part de la cançó, 0…1, va dins de tirades llargues de bombo a cada cop: la música de pista. */
    function tirades(f) {
        if (!f || !f.length) return 0;
        let tirada = 0, llargues = 0, bons = 0;
        for (const v of [...f, 0, 0, 0, 0]) { if (v >> 7) { tirada++; bons++; } else { if (bons < 3) { if (tirada >= 24) llargues += tirada; tirada = 0; } bons = 0; } }
        return Math.round(100 * Math.min(1, llargues / f.length)) / 100;
    }

    /** El que es desa de cada cançó escoltada: poca cosa, que n'hi caben milers. */
    const resum = (a, o, seg) => ({ b: a.bpm || 0, c: Math.round((a.confianca || 0) * 100) / 100, t: o.to, m: o.menor ? 1 : 0, a: o.afina, k: o.clar, e: energiaDe(a), s: Math.round(seg), p: tirades(a.forca) });

    // -------------------------------------------------------------- l'ordre
    const NOMS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
    /** El lloc a la roda de quintes, 0…11: un pas és una quinta, i el relatiu menor hi cau a sobre. */
    const roda = (t, menor) => (((menor ? t + 3 : t) * 7) % 12 + 12) % 12;
    /** Com ho escriuen els DJ: 8A és la menor; 8B, do major. */
    const camelot = x => (x.k > .08 ? ((roda(x.t, x.m) + 7) % 12 + 1) + (x.m ? 'A' : 'B') : '');
    const nomTo = x => NOMS[x.t] + (x.m ? 'm' : '');

    const LLARG = 10;                   // passat aquest tant per cent, ja no es barregen: es tallen
    const estira = (a, b) => [1, 2, .5].map(k => a * k / b).sort((x, y) => Math.abs(Math.log(x)) - Math.abs(Math.log(y)))[0];
    const teRitme = x => Boolean(x.b && x.c >= .3);

    /**
     * Quant grinyolen dos tons junts, 0…1. `vel`: com una de vinil, si a la segona se li ha mogut el to en
     * estirar-la (un 6 % és un semitò). Com estigui afinada cadascuna també compta.
     */
    function xocDeTons(a, b, vel = 1) {
        const segur = Math.min(a.k, b.k);
        if (segur < .08) return .3;
        const puja = 12 * Math.log2(vel) + b.a - a.a, n = Math.round(puja), fora = Math.abs(puja - n);
        const d0 = Math.abs(roda(a.t, a.m) - roda(((b.t + n) % 12 + 12) % 12, b.m)), passos = Math.min(d0, 12 - d0) + (a.m === b.m ? 0 : 1);
        const x = Math.min(1, [0, .08, .45, .7, .85, .95, 1, 1][passos] + fora * .5);
        return x * Math.min(1, .4 + segur) + .3 * (1 - Math.min(1, .4 + segur));
    }

    /**
     * Segur que no lliguen: els dos tons són clars i xoquen. D'una cançó que té el to dubtós no se'n pot dir res, i sovint hi va bé.
     */
    const grinyolen = (a, b, vel = 1) => Math.min(a.k, b.k) >= .5 && xocDeTons(a, b, vel) > .545;

    /** El que costa passar de `a` a `b`. Com més petit, més bé hi va. */
    // De la que s'ha posat a mà potser encara no se'n sap res: es compta com una de normal
    const SENSE = { t: 0, m: 1, a: 0, k: 0, e: .6, b: 0, c: 0 };
    function cost(a, b) {
        let v = 0;
        if (teRitme(a) && teRitme(b)) {
            const e = estira(a.b, b.b), p = Math.abs(e - 1) * 100;
            v += p <= 1 ? 0 : p <= LLARG ? (p - 1) * .55 : 14 + Math.min(p, 50) * .1;
            if (Math.abs(b.b / a.b - 1) > .3) v += 1.5;                  // 70 i 140 lliguen, però canvien l'ambient
            else if (b.b < a.b) v += Math.min(1, (1 - b.b / a.b) * 15);
            if (p <= LLARG) v += 4 * xocDeTons(a, b);     // la que entra es posa a tempo sense canviar de to
        } else v += teRitme(a) === teRitme(b) ? 9 : 12;
        const puja = b.e - a.e;
        return v + 5 * Math.max(0, -puja - .06) + 4 * Math.max(0, puja - .15);
    }

    // Dues versions del mateix tema no han d'anar seguides
    // «Vocal Mix», «Radio Edit»… diuen quina versió és, no quina cançó
    const VERSIO = /^(mix|remix|edit|radio|vocal|extended|original|club|version|versio|instrumental|remaster|remastered|remasterizado|remasterizada|feat|ft|dub|live|directo|acustico|bootleg|rework)$/;
    const paraules = s => new Set(String(s || '').replace(/\.(flac|mp3|m4a|aac|ogg|opus|wav|aiff?)$/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[([].*$/, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').filter(p => p.length > 1 && !/^\d+$/.test(p) && !VERSIO.test(p)));
    const LLUNY = 6, TROS = 400;
    function mateixTema(a, b) {
        if (!a.size || !b.size) return false;
        let n = 0;
        for (const p of a) if (b.has(p)) n++;
        return n / Math.min(a.size, b.size) >= .75 && n >= 2;
    }

    /**
     * L'ordre de la sessió. `xs`: [{ id, titol, ...resum }]; `des`: la que sona ara (o null).
     * Torna els ids, sense `des`. Del veí més proper en surt un primer camí, i es van movent
     * trossos de lloc fins que cap canvi no el millora. `viva`: es comença per les ràpides, i no suau.
     */
    function ordena(xs, des = null, viva = false) {
        const n = xs.length;
        if (!n) return [];
        xs = xs.map(x => ({ ...SENSE, ...x })); if (des) des = { ...SENSE, ...des };
        if (n > TROS) {             // milers alhora trigarien massa: per trossos, de més lenta a més ràpida
            const fila = [...xs].sort((a, b) => (teRitme(b) - teRitme(a)) || (viva ? b.b - a.b : a.b - b.b)), fet = [], perId = new Map(xs.map(x => [x.id, x]));
            for (let i = 0; i < n; i += TROS) fet.push(...ordena(fila.slice(i, i + TROS), i ? perId.get(fet[fet.length - 1]) : des, viva));
            return fet;
        }
        // Costos, un sol cop. La fila n és d'on es ve: la que sona, o del silenci (es comença suau)
        const C = new Float32Array((n + 1) * n), tempos = xs.filter(teRitme).map(x => x.b).sort((a, b) => a - b), baix = tempos[Math.floor(tempos.length * .1)] || 0, dalt = tempos[Math.floor(tempos.length * .9)] || 0;
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) C[i * n + j] = i === j ? 0 : cost(xs[i], xs[j]);
        for (let j = 0; j < n; j++) C[n * n + j] = des ? cost(des, xs[j]) : viva ? 8 * (1 - xs[j].e) + (teRitme(xs[j]) ? Math.max(0, dalt - xs[j].b) * .5 : 20) : 8 * xs[j].e + (teRitme(xs[j]) ? Math.max(0, xs[j].b - baix) * .12 : 6);
        const c = (i, j) => (j < 0 ? 0 : C[(i < 0 ? n : i) * n + j]);
        const veins = () => {
            const lliure = new Set(xs.keys()), cami = [];
            let a = -1;
            while (lliure.size) { let b = lliure.values().next().value, v = Infinity; for (const j of lliure) { const x = c(a, j); if (x < v) { v = x; b = j; } } cami.push(b); lliure.delete(b); a = b; }
            return cami;
        };
        const p = veins(), a = k => (k < 0 || k >= n ? -1 : p[k]);
        for (let volta = 0, millora = true; millora && volta < 40; volta++) {
            millora = false;
            for (let i = 0; i < n; i++) for (let L = 1; L <= 3 && i + L <= n; L++) {
                const treu = c(a(i - 1), p[i]) + c(p[i + L - 1], a(i + L)) - c(a(i - 1), a(i + L));
                let bo = -1e-3, on = -1;
                for (let j = 0; j <= n; j++) {
                    if (j >= i && j <= i + L) continue;
                    const v = c(a(j - 1), p[i]) + c(p[i + L - 1], a(j)) - c(a(j - 1), a(j)) - treu;
                    if (v < bo) { bo = v; on = j; }
                }
                if (on >= 0) { const tros = p.splice(i, L); p.splice(on > i ? on - L : on, 0, ...tros); millora = true; }
            }
            // Girar un tros: el que hi ha dins també canvia de sentit, i s'ha de tornar a comptar
            for (let i = 0; i < n - 1; i++) {
                let dins = 0;
                for (let j = i + 1; j < n; j++) {
                    dins += c(p[j], p[j - 1]) - c(p[j - 1], p[j]);
                    if (c(a(i - 1), p[j]) + c(p[i], a(j + 1)) - c(a(i - 1), p[i]) - c(p[j], a(j + 1)) + dins < -1e-3) {
                        for (let x = i, y = j; x < y; x++, y--) [p[x], p[y]] = [p[y], p[x]];
                        millora = true; break;
                    }
                }
            }
        }
        // ---- Les versions repetides, ben separades
        const w = xs.map(x => paraules(x.titol)), wd = des ? paraules(des.titol) : new Set();
        const aprop = (q, k, j) => { for (let i = Math.max(0, k - LLUNY); i < Math.min(q.length, k + LLUNY); i++) if (q[i] !== j && mateixTema(w[q[i]], w[j])) return true; return k < LLUNY && mateixTema(wd, w[j]); };
        for (let k = 0; k < n; k++) {
            const j = p[k];
            if (!aprop(p, k, j)) continue;
            const q = p.filter(x => x !== j), b = i => (i < 0 || i >= q.length ? -1 : q[i]);
            let bo = Infinity, on = -1;
            for (let i = 0; i <= q.length; i++) { if (aprop(q, i, j)) continue; const v = c(b(i - 1), j) + c(j, b(i)) - c(b(i - 1), b(i)); if (v < bo) { bo = v; on = i; } }
            if (on >= 0) { q.splice(on, 0, j); p.splice(0, n, ...q); }
        }
        return p.map(i => xs[i].id);
    }

    /**
     * Les cançons (`{ id, titol }`) en l'ordre de la sessió: primer les escoltades, com ho faria un DJ;
     * després les que encara no, com venien, i al final les que no es poden llegir. `oida(id)`: el que se'n sap.
     */
    function sessio(cancons, oida, des = null, falla = () => false, viva = false) {
        const perId = new Map(cancons.map(x => [x.id, x])), sentides = [], sordes = [], males = [];
        for (const x of cancons) { const o = oida(x.id); if (o) sentides.push({ ...o, id: x.id, titol: x.titol }); else (falla(x.id) ? males : sordes).push(x); }
        return [...ordena(sentides, des, viva).map(id => perId.get(id)), ...sordes, ...males];
    }

    /**
     * Una carpeta com a secció, amb les de dins. Els ids diuen on és cada cançó: `carpeta:Casa/Trance/01.flac`.
     * `items`: totes les de sota; `seves`: les que són allà mateix; `dins`: les subcarpetes.
     */
    function arbre(items, nom, arrel) {
        const nova = (id, n) => ({ id, nom: n, ico: '📁', items: [], seves: [], dins: [], fills: new Map() }), dalt = nova(arrel, nom);
        for (const c of items) {
            const cami = c.id.slice(c.id.indexOf(':') + 1).split('/').slice(0, -1);
            let on = dalt, ruta = arrel;
            on.items.push(c);
            for (const tros of cami) {
                ruta += tros + '/';
                if (!on.fills.has(tros)) { const f = nova(ruta, tros); on.fills.set(tros, f); on.dins.push(f); }
                on = on.fills.get(tros);
                on.items.push(c);
            }
            on.seves.push(c);
        }
        const endreca = s => { delete s.fills; s.dins.sort((a, b) => a.nom.localeCompare(b.nom, undefined, { numeric: true, sensitivity: 'base' })).forEach(endreca); return s; };
        return endreca(dalt);
    }

    // ------------------------------------------------------------- escoltar
    const CODI = () => `const ritme=${Ritme.analitza},oida=${oida},energiaDe=${energiaDe},tirades=${tirades},resum=${resum},canta=${Veu.escoltaVeu};
onmessage=e=>{const{E,D,sr,seg}=e.data;try{if(D)for(let i=0;i<E.length;i++)E[i]=(E[i]+D[i])*.5;const a=ritme(E,sr);postMessage({r:resum(a,oida(E,sr),seg),a,veu:canta(E,sr)})}catch(x){postMessage({mal:String(x)})}}`;

    /** Un fitxer que no cap a un plat (vint minuts com a molt) no es descodifica: ompliria la memòria. */
    function massaGros(dades) {
        const c = String.fromCharCode(...new Uint8Array(dades, 0, Math.min(4, dades.byteLength)));
        return dades.byteLength > (/^(fLaC|RIFF|FORM)/.test(c) ? 260e6 : 60e6);
    }

    /**
     * Escolta cançons d'una en una (o de dues en dues), sense aturar res del que sona.
     * `onSentida(id, { a, veu, durada, etiqueta })`: tot el que se n'ha tret, i no només el resum. `etiqueta(bytes)`: el gènere que hi ha escrit.
     * `llegeix(canco)`: els bytes. `memoria`: { llegeix(id), desa(id, dades) }. `sap(dades)`: si amb el que se'n sap ja n'hi ha prou. `onCanvi()`: n'hi ha una de nova.
     * `ocupat()`: ara no és moment de començar-ne cap (es mescla); d'aquí a una estona s'hi torna.
     * `repassa(id)`: ja se'n sap prou, però s'hi tornarà quan no en quedi cap altra per escoltar.
     */
    function creaOida({ llegeix, memoria, sap = o => Boolean(o), repassa = () => false, onCanvi = () => {}, onSentida = () => {}, ocupat = () => false, alhora = 1, descodifica = null, treballa = null, etiqueta = () => '' }) {
        let cua = [], repas = [], actives = new Map(), obrers = [], fallen = new Set(), tanca = null, torna = null;
        const HZ = 44100;
        const obre = descodifica || (d => new OfflineAudioContext(1, 1, HZ).decodeAudioData(d));
        function obrer() {
            const url = URL.createObjectURL(new Blob([CODI()], { type: 'text/javascript' })), w = new Worker(url);
            URL.revokeObjectURL(url);
            return w;
        }
        const calcula = treballa || ((E, D, sr, seg) => new Promise((ok, no) => {
            const w = obrers.pop() || obrer(), deixa = () => { w.onmessage = w.onerror = null; };
            w.onmessage = e => { deixa(); obrers.push(w); if (e.data.r) ok(e.data); else no(new Error(e.data.mal)); };
            w.onerror = () => { deixa(); w.terminate(); no(new Error('oïda')); };
            w.postMessage({ E, D, sr, seg }, D ? [E.buffer, D.buffer] : [E.buffer]);
        }));
        async function una(canco) {
            const dades = await llegeix(canco);
            if (massaGros(dades)) throw new Error('llarga');
            const genere = etiqueta(dades);                       // descodificar buida els bytes: abans
            const so = await obre(dades);
            if (so.duration > 1200) throw new Error('llarga');
            const x = await calcula(so.getChannelData(0).slice(), so.numberOfChannels > 1 ? so.getChannelData(1).slice() : null, so.sampleRate, so.duration);
            if (x.a) onSentida(canco.id, { a: x.a, veu: x.veu, durada: so.duration, etiqueta: genere });
            return x.r || x;
        }
        function segueix() {
            clearTimeout(tanca); clearTimeout(torna);
            if ((cua.length || repas.length) && ocupat()) { torna = setTimeout(segueix, 1000); return; }
            while (cua.length ? actives.size < alhora : repas.length && !actives.size) {      // el repàs, d'una en una
                const deNou = !cua.length, canco = (deNou ? repas : cua).shift();
                actives.set(canco.id, deNou);
                una(canco).then(r => memoria.desa(canco.id, r), () => { fallen.add(canco.id); })
                    .then(() => { actives.delete(canco.id); segueix(); onCanvi(); });
            }
            if (!actives.size) tanca = setTimeout(() => { obrers.forEach(w => w.terminate()); obrers = []; }, 5000);
        }
        return {
            /** Aquestes, i cap més. Les que ja s'han escoltat no es repeteixen. */
            demana(cancons) {
                const vistes = new Set();
                const calen = cancons.filter(c => !fallen.has(c.id) && !actives.has(c.id) && !vistes.has(c.id) && vistes.add(c.id));
                cua = calen.filter(c => !sap(memoria.llegeix(c.id), c.id)); repas = calen.filter(c => sap(memoria.llegeix(c.id), c.id) && repassa(c.id));
                segueix();
            },
            /** Torna a provar les que no s'han pogut llegir (el motor era tancat, per exemple). */
            perdona() { fallen.clear(); },
            falten: () => cua.length + [...actives.values()].filter(deNou => !deNou).length,
            falla: id => fallen.has(id),
        };
    }

    const api = { oida, energiaDe, resum, tirades, camelot, nomTo, xocDeTons, grinyolen, cost, ordena, sessio, arbre, creaOida, mateixTema, paraules };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJSessio = api;
})(typeof window !== 'undefined' ? window : globalThis);
