/*
 * DJ, ELS GESTOS — tot el que sona es veu a la taula
 *
 * Una mescla mou coses que cap taula no té amb aquest nom: dos filtres, un eco, una sala, una caixa que redobla. Aquí es diu quin
 * mando, quin botó o quin pad ho faria en una taula de debò, i quan s'apreta. No toca el so: només diu com s'ha de veure.
 */
(function (root) {
    'use strict';
    const lim = (x, a, b) => Math.max(a, Math.min(b, x));

    /** On es veu cada cosa que una línia pot moure. El que no sigui aquí sonaria d'amagat: hi ha una prova que ho mira. */
    const ES_VEU = {
        vol: 'fader', baix: 'mando', mig: 'mando', alt: 'mando', filtre: 'mando', hp: 'filtre', lp: 'filtre', bomba: 'fader', to: 'pantalla',
        eco: 'fx', pong: 'fx', ecoT: 'fx', rev: 'fx', gel: 'fx', costat: 'pad', aire: 'pad', creuat: 'fader', corba: 'fader', mestre: 'volum', caixa: 'pad', caixaN: 'pad', caixaTo: 'pad', esclat: 'pad',
        entra: 'pad', salta: 'pad', bucle: 'pad', para: 'boto', enrere: 'disc', scratch: 'disc', rampa: 'pitch',
    };
    const BUCLES = [.25, .5, 1, 2, 4, 8, 16, 32], PREMUT = .17, CUA = .45;
    /** Els pads del sampler: on és el so que més s'hi assembla. */
    const PADS = { esq: [4, '◀ VOX'], dre: [5, 'VOX ▶'], caixa: [1, 'SNARE'], esclat: [3, 'CRASH'], sirena: [6, 'SIREN'], aire: [7, 'RISE'] };

    /** El botó FILTER: a la dreta es menja els greus, a l'esquerra els aguts. Si hi ha els dos filtres, el que més tanca. */
    function filtreVist({ filtre = .5, hp = 0, lp = 0 }) {
        const x = (filtre - .5) * 2, dalt = Math.max(hp, x, 0), baix = Math.max(lp, -x, 0);
        return lim(dalt >= baix ? .5 + dalt / 2 : .5 - baix / 2, 0, 1);
    }
    /** Quant té posat de cada efecte la mà d'AUTO: eco, sala i flanger. */
    const efectes = p => [p.eco || 0, Math.max(p.rev || 0, p.gel || 0), 0];

    /**
     * Els punts que AUTO es marca als pads lliures: els de la mà no es toquen. `cops`: on saltarà; `lloc`: d'un cop, els segons.
     */
    function marca(punts, cops, lloc) {
        const surt = punts.map(() => null), lliures = punts.map((s, i) => (s === null ? i : -1)).filter(i => i >= 0), hiEs = s => punts.some(p => p !== null && Math.abs(p - s) < .03);
        const llocs = [...new Set(cops.map(c => Math.round(c * 1000) / 1000))].sort((a, b) => a - b).map(lloc).filter(s => s >= 0 && !hiEs(s)).slice(0, lliures.length);
        llocs.forEach((s, i) => { surt[lliures[i]] = s; });
        return surt;
    }
    /** Els cops on una línia salta amb el plat `plat`. */
    const salts = (linia, plat) => linia.filter(e => e.plat === plat && e.cop !== undefined && ['entra', 'salta', 'scratch', 'bucle'].includes(e.fes)).map(e => e.cop);

    /**
     * El que la mà té apretat a cada plat. `fet(d, e, ara, i)`: acaba de passar l'esdeveniment `e`; `i`, el pad del punt on ha anat, o -1.
     * `mira(d, ara, estat)`: { mode, pads, botons, noms }, o null si la mà no hi és. `estat`: { bucle, caixa, sirena, aire }, el que sona ara mateix.
     */
    function creaGestos() {
        const nou = () => ({ cue: -1, cueF: -9, botons: new Map(), auto: false, bucleF: -9, esclatF: -9, mostraF: -9 }), g = [nou(), nou()];
        return {
            deixa() { g[0] = nou(); g[1] = nou(); },
            fet(d, e, ara, i = -1) {
                const x = g[d];
                if (!x) return;
                const prem = q => x.botons.set(q, ara + PREMUT);
                if (e.fes === 'esclat') { x.esclatF = ara + .3; return; }
                if (e.fes === 'entra') { prem('play'); if (e.junts) prem('sync'); }
                if (e.fes === 'para') prem('play');
                if (e.fes === 'rampa') prem('tempo');
                if (e.fes === 'bucle') { prem('bucle'); if (e.temps) { x.auto = true; x.mida = e.temps; } else { x.auto = false; x.bucleF = ara; } }
                if (['entra', 'salta', 'scratch'].includes(e.fes) && i >= 0) { x.cue = i; x.cueF = ara + PREMUT; }
            },
            mira(d, ara, { bucle = 0, caixa = false, caixaViu = false, sirena = false, aire = false, costat = 0 } = {}) {
                const x = g[d], pads = new Set(), noms = {}, botons = new Set();
                for (const [q, f] of x.botons) if (f > ara) botons.add(q);
                const so = (q, si) => { const [i, nom] = PADS[q]; noms[i] = nom; if (si) pads.add(i); }, esclat = x.esclatF > ara, bucleja = Boolean(x.auto && bucle), volta = Math.abs(costat) > .15, mostra = caixaViu || esclat || sirena || aire || volta;
                if (mostra) x.mostraF = ara;
                if (x.cueF > ara) pads.add(x.cue);
                // Un pad cada cop: el salt es veu encara que hi hagi un bucle; el bucle, mentre dura; i el sampler, si la mà no fa res més
                if (x.cueF > ara || (x.cueF > ara - CUA && !bucleja && !mostra)) return { mode: 'cue', pads, botons, noms, mida: bucleja ? bucle : 0 };
                if (bucleja) { const i = BUCLES.indexOf(Math.max(bucle, BUCLES[0])); if (i >= 0) pads.add(i); return { mode: 'bucle', pads, botons, noms, mida: bucle }; }
                if (mostra || x.mostraF > ara - CUA) { so('caixa', caixa); so('esclat', esclat); so('sirena', sirena); so('aire', aire); if (volta || noms[4]) { so('esq', costat < -.15); so('dre', costat > .15); } return { mode: 'mostra', pads, botons, noms, mida: 0 }; }
                if (x.bucleF > ara - CUA) return { mode: 'bucle', pads, botons, noms, mida: 0 };
                return botons.size ? { mode: null, pads, botons, noms, mida: 0 } : null;
            },
        };
    }

    /**
     * Una frase de la que ve, tocada des del seu plat: el disc hi va, sona allà, i el crossfader li obre pas. Torna la línia, amb el
     * que era del tercer plat al plat B. `cop`: on comença la mostra dins la cançó; `x0`: on és el crossfader, 0 tot a la que sona.
     */
    function alPlat(linia, cop, x0 = 0) {
        const surt = linia.map(e => (e.plat !== 'C' ? e : { ...e, plat: 'B', ...(e.cop !== undefined && { cop: e.cop + cop }) })), d = linia.filter(e => e.plat === 'C');
        const entra = Math.min(...d.filter(e => e.fes === 'entra').map(e => e.t)), para = Math.max(...d.filter(e => e.fes === 'para').map(e => e.t));
        // Amb la corba suau, al mig sonen tots dos sencers: la d'ara no perd res
        if (x0 < .5) surt.push({ t: entra - .02, plat: null, fes: 'creuat', de: x0, fins: .5, dura: .4, corba: 's' }, { t: para - .9, plat: null, fes: 'creuat', de: .5, fins: x0, dura: .8, corba: 's' });
        return surt;
    }

    const api = { ES_VEU, BUCLES, PADS, filtreVist, efectes, marca, salts, creaGestos, alPlat };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJGestos = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
