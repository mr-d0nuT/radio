/*
 * ESCOLTA — temporitzador per dormir, velocitat dels podcasts i silencis
 *
 * Com salut.js, aquest fitxer no toca la pàgina: només fa els comptes.
 * Així es pot provar amb Node i la pàgina en connecta el resultat.
 */
(function (root) {
    'use strict';

    // ---------- Temporitzador per dormir ----------

    const MINUTS_DORMIR = [15, 30, 45, 60, 90];

    /** Mil·lisegons que queden fins a `fi`; mai negatiu. */
    function restant(fi, ara) {
        return Math.max(0, fi - ara);
    }

    /**
     * Volum durant la fosa: l'últim minut baixa en línia recta fins a zero.
     * Abans, el volum de sempre.
     */
    function volumFosa(restantMs, volInicial, fosaMs = 60000) {
        if (restantMs >= fosaMs) return volInicial;
        return volInicial * Math.max(0, restantMs) / fosaMs;
    }

    /** Minuts que ensenya el botó: 61 s són "2", 1 s és "1". */
    function minutsQueden(restantMs) {
        return restantMs > 0 ? Math.ceil(restantMs / 60000) : 0;
    }

    // ---------- Podcasts: velocitat ----------

    const VELOCITATS = [0.8, 1, 1.25, 1.5, 1.75, 2];

    /** La velocitat desada, si és una de les nostres; si no, 1. */
    function velocitatValida(v) {
        const n = Number(v);
        return VELOCITATS.includes(n) ? n : 1;
    }

    // ---------- Podcasts: saltar silencis ----------

    /** Arrel de la mitjana dels quadrats: quanta energia té el tros. */
    function rms(mostres) {
        if (!mostres || !mostres.length) return 0;
        let s = 0;
        for (let i = 0; i < mostres.length; i++) s += mostres[i] * mostres[i];
        return Math.sqrt(s / mostres.length);
    }

    /**
     * Diu quan hi ha silenci: per sota del llindar durant almenys minMs.
     * Mentre dura, la pàgina posa l'episodi a `rapid` i aquí es compta el
     * temps que s'estalvia: un segon de rellotge a 3× són tres d'àudio, que
     * a velocitat `vel` haurien durat 3/vel.
     *
     * Zeros exactes durant més de cinc segons no són silenci: és que el
     * navegador no ens deixa llegir el so (sense CORS l'analitzador dona
     * zeros) i accelerar-ho tot seria saltar-se l'episodi.
     */
    function creaDetectorSilencis({ llindar = 0.008, minMs = 300, rapid = 3 } = {}) {
        let inici = null, actiu = false, darrer = null, zeros = null, estalvi = 0;
        return {
            mostra(r, ara, vel = 1) {
                if (actiu && darrer !== null && ara > darrer) estalvi += (ara - darrer) / 1000 * (rapid / vel - 1);
                darrer = ara;
                if (r === 0) {
                    if (zeros === null) zeros = ara;
                    if (ara - zeros > 5000) { inici = null; actiu = false; return false; }
                } else zeros = null;
                if (r < llindar) {
                    if (inici === null) inici = ara;
                    actiu = ara - inici >= minMs;
                } else {
                    inici = null;
                    actiu = false;
                }
                return actiu;
            },
            estalviat: () => estalvi,
            reinicia() { inici = null; actiu = false; darrer = null; zeros = null; estalvi = 0; }
        };
    }

    const Escolta = {
        MINUTS_DORMIR, restant, volumFosa, minutsQueden,
        VELOCITATS, velocitatValida, rms, creaDetectorSilencis
    };

    root.Escolta = Escolta;
    if (typeof module === 'object' && module.exports) module.exports = Escolta;
})(typeof globalThis !== 'undefined' ? globalThis : this);
