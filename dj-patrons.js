/*
 * DJ, ELS GESTOS — el que fan les mans a la taula, escrit
 *
 * Una biblioteca de patrons de fader i de gestos de plat. Aquí no sona res: cada funció torna
 * trossos de línia, en cops, i les rutines els posen on toca. Els executa el nucli de
 * dj-motor.js amb el rellotge del so. Són ràfegues: cap no dura més de dos compassos.
 */
(function (root) {
    'use strict';
    const MAX = 8;

    /**
     * graella: cada quants cops es repeteix; motiu: què s'obre, x o punt, un signe per pas; ple: quina part del pas queda
     * oberta; passos: [quina part de la ràfega, graella], quan va canviant. Obert vol dir que se sent B, o el plat que talla.
     */
    const PATRONS = {
        /** B, només a contratemps, entre bombo i bombo d'A. */
        contratemps: { graella: .5, motiu: '.x', ple: 1 },
        /** A, B, A, B. */
        pingpong: { graella: .5, motiu: '.x', ple: 1 },
        /** Talls cada cop més de pressa, cap a la caiguda. */
        creixent: { passos: [[.5, .5], [.25, .25], [.125, .125], [.125, .0625]], motiu: 'x', ple: .5 },
        /** La melodia de B, a trossos, amb el ritme d'A. */
        trossejat: { graella: .25, motius: ['x.xx.xx.x.xx.x..', 'x..x..x.x..x..x.', 'xx.xx.x.xx.xx.x.'], ple: .8 },
        /** Una ràfega de tresets. */
        tresets: { graella: 1 / 3, motiu: 'x', ple: .5 },
    };

    /** Quan és obert: [[des, fins], …], en cops. `graella` i `quin` (de quin motiu) només si es vol. */
    function obertures(nom, { t = 0, dura = 4, graella = 0, quin = 0 } = {}) {
        const p = PATRONS[nom], surt = [];
        if (dura > MAX) throw new Error('ha de ser curt');
        let x = 0;
        for (const [part, g] of p.passos || [[1, graella || p.graella]]) {
            const fi = x + part * dura, motiu = p.motius ? p.motius[quin % p.motius.length] : p.motiu;
            for (let i = 0; x + g * (p.ple < 1 ? p.ple : 1) <= fi + 1e-9; i++, x += g) {
                if (motiu[i % motiu.length] !== 'x') continue;
                const a = t + x, z = a + g * p.ple, u = surt[surt.length - 1];
                if (u && a - u[1] < 1e-9) u[1] = z; else surt.push([a, z]);
            }
            x = fi;
        }
        return surt;
    }

    const posa = (t, plat, fes, val) => ({ t, plat, fes, val });

    /**
     * Un patró, amb el fader que es vulgui. amb: 'creuat', el crossfader sec, d'A (0) a B (1); 'vol', el fader del
     * canal `plat`, que s'obre fins a `vol`. `invers`: el que era obert, tancat.
     */
    function fader(nom, { t = 0, dura = 4, amb = 'vol', plat = 'B', vol = 1, invers = false, ...mes } = {}) {
        const xs = obertures(nom, { t, dura, ...mes }), alt = invers ? 0 : 1, linia = [], va = (q, si) => linia.push(amb === 'creuat' ? posa(q, null, 'creuat', si ? 1 : 0) : posa(q, plat, 'vol', si ? vol : 0));
        if (amb === 'creuat') linia.push(posa(t, null, 'corba', 1));
        if (!xs.length || xs[0][0] > t + 1e-9) va(t, 1 - alt);
        for (const [a, z] of xs) { va(a, alt); if (z < t + dura - 1e-9) va(z, 1 - alt); }
        if (amb === 'creuat') linia.push(posa(t + dura, null, 'corba', 0)); else va(t + dura, 0);
        return linia;
    }

    /** Els greus, d'una mà a l'altra cada `cada` cops, començant per B. Mai tots dos: el bombo és d'un sol. */
    function relleu({ t = 0, dura = 16, cada = 4, A = .5, B = .5 } = {}) {
        const linia = [];
        for (let x = 0, b = true; x < dura - 1e-9; x += cada, b = !b) linia.push(posa(t + x, b ? 'A' : 'B', 'baix', 0), posa(t + x, b ? 'B' : 'A', 'baix', b ? B : A));
        return linia;
    }

    /** Cue-juggling: el mateix cop, disparat a cada `tocs`; cada toc s'atura una mica abans del següent. */
    function pica({ plat = 'B', cop, tocs, fi = 0, vol = 1 }) {
        const linia = [];
        tocs.forEach((t, i) => {
            const z = i + 1 < tocs.length ? tocs[i + 1] : fi;
            linia.push({ t, plat, fes: 'salta', cop }, posa(t, plat, 'vol', vol), posa(t + Math.min(.5, (z - t) * .8), plat, 'vol', 0));
        });
        return linia;
    }

    /** Fader throw: s'obre, l'eco n'agafa el final, i es tanca de cop. La cua queda flotant a sobre de l'altra. */
    function llanca({ plat = 'A', t, dura = 1, vol = 1, temps = .75, quant = .85 }) {
        const z = t + dura;
        return [posa(t, plat, 'vol', vol), posa(t, plat, 'ecoT', temps), posa(t, plat, 'pong', 1), posa(z - Math.min(.5, dura / 2), plat, 'eco', quant), posa(z, plat, 'vol', 0), posa(z + .05, plat, 'eco', 0)];
    }

    /**
     * Els scratches de tota la vida. Una mà al disc i l'altra al fader. `mans`: [t, dura, d'on, a on, deixat anar], en parts del que
     * dura; d'on i a on, en parts del tros que es rasca. `obert`: quan deixa passar el so. Sense `obert`, sempre.
     */
    const RASCADES = {
        /** Es deixa anar: la paraula, tal com és. */
        diu: { mans: [[0, 1, 0, 2, true]], obert: [[0, .92]] },
        /** Cap endavant i prou; la tornada, callada. */
        tall: { mans: [[0, .5, 0, 1], [.5, .45, 1, 0]], obert: [[0, .46]] },
        /** Endavant i enrere, tancant just quan la mà gira: sembla un ocell. */
        chirp: { mans: [[0, .5, 0, 1], [.5, .5, 1, 0]], obert: [[0, .36], [.64, .97]] },
        /** Un clic al mig de cada moviment: quatre notes amb dos gestos. */
        flare: { mans: [[0, .5, 0, 1], [.5, .5, 1, 0]], obert: [[0, .21], [.29, .49], [.51, .71], [.79, .97]] },
        /** L'anada, en dues estrebades. */
        tear: { mans: [[0, .2, 0, .45], [.26, .24, .45, 1], [.5, .48, 1, 0]] },
        /** Una anada llarga, tallada a trossets. */
        transform: { mans: [[0, .5, 0, 1.3], [.5, .5, 1.3, 0]], obert: [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i / 8, i / 8 + .07]) },
        /** Quatre dits, l'un darrere l'altre, a sobre del fader. */
        cranc: { mans: [[0, .6, 0, 1.1], [.62, .36, 1.1, 0]], obert: [0, 1, 2, 3].map(i => [i * .14, i * .14 + .085]) },
        /** La mà que tremola. */
        tremola: { mans: Array.from({ length: 8 }, (_, i) => [i / 8, .125, i % 2 ? .3 : 0, i % 2 ? 0 : .3]) },
        /** A poc a poc, greu, i torna d'una estrebada. */
        estira: { mans: [[0, .72, 0, .8], [.74, .24, .8, 0]], obert: [[0, .98]] },
    };
    /** Compassos de scratch, de dos cops: un tema que es recorda, unes variacions, i el final, on corren les mans. */
    const FRASES = {
        tema: [[['tall', .5], ['tall', .5], ['diu', 1]], [['diu', .5], ['chirp', .5], ['chirp', .5], ['tall', .5]], [['chirp', .5], ['chirp', .5], ['tear', .5], ['tall', .5]], [['tall', .5], ['chirp', .5], ['diu', 1]]],
        varia: [[['flare', .5], ['flare', .5], ['transform', 1]], [['cranc', .5], ['flare', .5], ['tear', .5], ['tall', .5]], [['tremola', .5], ['tear', .5], ['flare', .5], ['flare', .5]], [['estira', 1], ['chirp', .5], ['chirp', .5]]],
        corre: [[['chirp', .25], ['chirp', .25], ['flare', .5], ['cranc', .5], ['cranc', .5]], [['flare', .5], ['flare', .5], ['chirp', .25], ['chirp', .25], ['chirp', .25], ['chirp', .25]], [['transform', 1], ['cranc', .5], ['cranc', .5]]],
    };

    /**
     * Un solo de scratch: [[nom, dura], …], del cop `t` en endavant, a sobre del so que hi ha al cop `cop`. `tros`: quants cops de so
     * agafa la mà. Els gestos més curts n'agafen menys: la mà no pot córrer més del que corre.
     */
    function rasca(notes, { plat = 'B', t = 0, cop, vol = 1, tros = .42 }) {
        const mans = [], linia = [];
        let x = 0;
        linia.push(posa(t - .02, plat, 'vol', 0));
        for (const [nom, dura] of notes) {
            const r = RASCADES[nom], q = nom === 'diu' ? dura / 2 : Math.min(tros, dura * .84);
            for (const [a, d, de, fins, lliure] of r.mans) mans.push([x + a * dura, d * dura, de * q, fins * q, Boolean(lliure)]);
            for (const [a, z] of r.obert || [[0, .98]]) linia.push(posa(t + x + a * dura, plat, 'vol', vol), posa(t + x + z * dura, plat, 'vol', 0));
            x += dura;
        }
        return [{ t, plat, fes: 'scratch', cop, mans }, ...linia];
    }

    const api = { PATRONS, RASCADES, FRASES, obertures, fader, relleu, pica, llanca, rasca, MAX };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJPatrons = api;
})(typeof window !== 'undefined' ? window : globalThis);
