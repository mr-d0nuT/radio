/*
 * DJ, LA CANÇÓ SENCERA — com punxa PRECÍS
 *
 * Cada cançó sona de cap a peus: la que ve comença pel seu principi, i la que se'n va arriba al seu final. Només es
 * troben la cua de l'una i l'entrada de l'altra. Un sol gest, sense cap efecte: la nova puja per sota sense greus, els
 * greus canvien de mans en una frase, i la vella s'acaba. Si no es poden trobar bé (els tempos, els tons, o cap de les dues
 * no deixa lloc), l'una s'esvaeix i l'altra comença al seu compàs, com en un disc ben fet.
 */
(function (root) {
    'use strict';
    const { mitjana } = root.DJEstructura || (typeof require !== 'undefined' ? require('./dj-estructura.js') : null);

    const LLARGS = [64, 48, 32, 24, 16, 8];               // quants cops es poden trobar
    const lim = (x, a, b) => Math.max(a, Math.min(b, x)), s = x => { x = lim(x, 0, 1); return x * x * (3 - 2 * x); };
    /** Com de bon lloc és un cop perquè hi passi res. */
    const val = p => (p % 32 === 0 ? 1 : p % 16 === 0 ? .8 : p % 8 === 0 ? .4 : 0);
    /** Quant se sent cadascuna a cada moment `u` (0…1) de la trobada. */
    const puja = u => s(u / .45), baixa = u => 1 - s((u - .7) / .3);

    /** El primer cop on ja sona alguna cosa: el silenci del davant no és cançó. */
    function principi(E) { let c = E.i0; while (c < E.i0 + 64 && c < E.fi - 32 && E.ple(c) < .02) c++; return c < E.i0 + 64 ? c : E.i0; }

    /**
     * Què costa trobar-se `L` cops amb el cop `meu` de B a sobre del `seu` d'A, i a quin cop `baix` es canvien els greus. `abans`: els que B ja en porta.
     * Dos que canten alhora és el pitjor; després, dues melodies si els tons no lliguen; després, massa coses de cop, i un forat.
     */
    function cost(S, E, { seu, meu, L, k, xoc, abans = 0 }) {
        const t0 = -Math.floor(abans), tot = L - t0;
        let veus = 0, mels = 0, massa = 0, forat = 0;
        const A = c => S.ple(seu + c) / S.dalt, B = c => E.ple(meu + c * k) / E.dalt;
        for (let c = t0; c < L; c++) {
            const u = (c - t0 + .5) / tot, a = baixa(u), b = puja(u);
            veus += Math.min(S.veu(seu + c) * a, E.veu(meu + c * k) * b);
            mels += Math.min(S.mel(seu + c) * a, E.mel(meu + c * k) * b);
            massa += Math.max(0, A(c) * a + B(c) * b - 1.5);
            forat += Math.max(0, .4 - A(c) * a - B(c) * b);
        }
        let baix = 0, bo = -1e9;
        for (let b = 0; b <= L; b += 4) {                 // qui porta el bombo a cada moment: que no en falti mentre n'hi hagi
            let v = .6 * val(E.pos(Math.round(meu + b * k))) - (b % 8 ? .3 : 0) - .4 * Math.abs((b - t0) / tot - .5);
            for (let c = t0; c < L; c++) v -= .25 * Math.max(0, Math.max(S.bombo(seu + c), E.bombo(meu + c * k)) - (c < b ? S.bombo(seu + c) : E.bombo(meu + c * k)));
            if (v > bo) { bo = v; baix = b; }
        }
        return { baix, veus, v: .35 * veus + (.05 + .22 * xoc) * mels + .06 * massa + .1 * forat - .5 * bo };
    }

    /**
     * El canvi. `S`, `E`: totes dues, mirades; `k`: cops de B per cada un d'A, si van juntes; `propi`: si cadascuna va al seu tempo;
     * `des`: per on va A; `ara`: s'ha demanat ara mateix; `fix`: per on ha d'entrar B, si algú ja ho ha triat.
     */
    function canvi({ S, E, k, propi, xoc = 0, junts, des, ara = false, fix = null, repos: { A, B }, escriu }) {
        const s0 = fix ?? principi(E), meus = [], lliure = Math.ceil(des) + 2, tria = [];
        for (let c = s0; c < s0 + 16; c++) if (fix !== null ? c === s0 : E.pos(c) % 16 === 0) meus.push(c);
        if (!meus.length) meus.push(s0);
        if (junts) for (const meu of meus) {
            const abans = Math.max(0, (meu - s0) / k);    // el que B té abans de la seva primera frase també es sent
            for (const L of LLARGS) {
                if (ara && (L > 32 || L % 16)) continue;
                const [x, z] = ara ? [lliure + abans, lliure + abans + 32] : [Math.max(lliure + abans, S.fi - L - 3), S.fi - L + 8];
                for (let seu = Math.ceil(x); seu <= z && seu + L <= S.i1; seu++) if (S.pos(seu) % 8 === 0) {
                    const q = cost(S, E, { seu, meu, L, k, xoc, abans });
                    // Com més cua i més entrada buides, més juntes: cap dels dos trams sol no fa ballar ningú
                    const punts = .9 * val(S.pos(seu)) + .5 * Math.log2((L + abans) / 8) - q.v - (ara ? .01 * (seu - x) : .05 * Math.max(0, seu + L - S.fi));
                    tria.push({ ...q, seu, meu, L, abans, punts });
                }
            }
        }
        const bo = tria.reduce((p, x) => (!p || x.punts > p.punts ? x : p), null), o = escriu(), { linia, mou, posa, fa } = o;
        if (bo && bo.punts > .2 && bo.veus < 2.5) {
            const { seu, meu, L, baix: b, abans } = bo, t0 = -abans, tot = L + abans, xo = .6 * xoc, sola = b <= t0 + 1, entra = Math.max(6, tot * .45), surt = Math.max(3, Math.min(L, tot * .3, L - b + 3)), acaba = Math.max(L, Math.min(S.fi - seu, L + 3));
            fa(t0, 'B', 'entra', { cop: s0, junts: true, clau: true });
            posa(t0 - .05, 'B', { baix: sola ? B.baix : 0, mig: B.mig * (sola ? 1 : .75 - .5 * xo), alt: B.alt * .85 });
            mou(t0, null, 'creuat', 0, .5, entra, 's');
            mou(t0, 'B', 'alt', undefined, B.alt, entra, 's');
            // Dos baixos alhora fan fang: canvien de mans d'un sol cop, just abans de la frase; els mitjos, sense que es noti
            if (!sola) { const m = Math.min(4, b - t0); mou(b - 1, 'B', 'baix', 0, B.baix, .85); mou(b - m, 'B', 'mig', undefined, B.mig, m); }
            if (b < L) { mou(sola ? t0 : b - 1, 'A', 'baix', undefined, 0, .85); mou(b, 'A', 'mig', undefined, A.mig * (.8 - .45 * xo), Math.min(8, L - b), 's'); }
            // La vella no comença a marxar fins que la nova ja té els greus: si no, entremig quedaria un forat
            mou(L - surt, null, 'creuat', .5, 1, surt, 's');
            fa(acaba, 'A', 'para');
            return { rutina: 'blend', junts: true, p: { seu, meu, llarg: L, baix: b, bucle: 0 }, linia, fi: acaba + .25, trucs: [], lleig: 0,
                va: lim(.55 + .22 * bo.punts, .2, 1), motiu: `sencera: ${L / 4} compassos amb la cua d'una i l'entrada de l'altra` };
        }
        // L'una s'esvaeix i l'altra comença, cadascuna al seu tempo. Tan juntes com ho deixin els trossos sense bombo; si no n'hi ha, l'una darrere l'altra
        let seu = ara ? lliure + 4 : S.fi;
        for (const pas of ara ? [16, 8, 4] : [4]) { const c = [...Array(ara ? 24 : 4).keys()].map(i => seu + i).find(c => S.pos(c) % pas === 0); if (c !== undefined && c <= S.i1) { seu = c; break; } }
        seu = Math.max(seu, lliure);
        let cua = 0, entrada = 0;
        while (cua < 16 && !S.bombo(seu - 1 - cua)) cua++;
        while (entrada < 16 && !E.bombo(s0 + entrada)) entrada++;
        const n = Math.min(Math.max(cua, entrada, ara ? 4 : 0), xoc > .3 ? 6 : 16, Math.max(0, seu - lliure)), canten = mitjana(S.veu, seu - n, seu) > .3 && mitjana(E.veu, s0, s0 + n) > .3, N = canten ? Math.min(n, 2) : n < 3 ? 0 : n;
        fa(-N, 'B', 'entra', { cop: s0 });
        if (N) { mou(-N, null, 'creuat', 0, .5, N * .6, 's'); mou(-N * .4, null, 'creuat', .5, 1, N * .4 + (ara ? 0 : .5), 's'); }
        else { posa(-.02, null, { creuat: .5 }); mou(.5, null, 'creuat', .5, 1, 1); }
        fa(1.5, 'A', 'para');
        return { rutina: 'fosa', junts: false, p: { seu, meu: s0 + N * propi, llarg: 0, baix: 0, bucle: 0 }, linia, fi: 1.75, trucs: [], lleig: 0,
            va: N ? .6 : .45, motiu: N ? `sencera: s'esvaeix en ${N} cops i la nova comença` : 'sencera: l\'una darrere l\'altra, al compàs' };
    }

    const api = { canvi, principi, cost, LLARGS };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJSencera = api;
})(typeof window !== 'undefined' ? window : globalThis);
