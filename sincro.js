/*
 * SINCRO — que l'equalitzador de l'anàlisi a part vagi al ritme del que sona
 *
 * A Safari (i a tot l'iPhone) l'analitzador del reproductor dona zeros amb el
 * directe, i per això baixem el flux una segona vegada i l'analitzem en
 * silenci. El que es veu només quadra si cada tros del nostre flux surt quan
 * el reproductor arriba a aquell mateix so. Aquí hi ha els comptes per
 * saber-ho; com salut.js, no toca la pàgina i es prova amb Node.
 *
 * El model, mesurat amb el motor de Safari contra una emissora de prova:
 *  - Cada connexió rep primer una ràfega (els darrers segons del directe) i
 *    després el so a ritme real. El segon 0 de cada connexió és, doncs, un
 *    punt diferent del directe.
 *  - El reproductor sona, a cada moment, el seu segon `currentTime`. El
 *    nostre tros que comença al segon `tau` del nostre flux sona quan el
 *    reproductor és a `tau + D`, on D és quant més tard que la seva va
 *    començar la nostra connexió (amb la mateixa ràfega, són els segons que
 *    van passar entre les dues).
 *  - El que el reproductor diu que té desat (`buffered`) no serveix per a D:
 *    a Safari, amb MP3 va entre 1,2 i 2,5 s per darrere del que ja li ha
 *    arribat, i amb AAC fins i tot se'n passa (el calcula a ull).
 */
(function (root) {
    'use strict';

    // ---------- Quin format porta el flux ----------

    const SR_ADTS = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

    /** Llargada del fotograma ADTS que comença a `i`, o 0 si no n'és un. */
    function fotogramaAdts(b, i) {
        if (i + 7 > b.length || b[i] !== 0xFF || (b[i + 1] & 0xF6) !== 0xF0) return 0;
        if (((b[i + 2] >> 2) & 15) >= SR_ADTS.length) return 0;
        const len = ((b[i + 3] & 3) << 11) | (b[i + 4] << 3) | (b[i + 5] >> 5);
        return len >= 7 ? len : 0;
    }

    const KBPS_MP3 = {
        1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],     // MPEG-1, capa III
        2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]           // MPEG-2 i 2.5
    };

    /** Llargada del fotograma MP3 (capa III) que comença a `i`, o 0. */
    function fotogramaMp3(b, i) {
        if (i + 4 > b.length || b[i] !== 0xFF || (b[i + 1] & 0xE0) !== 0xE0) return 0;
        const versio = (b[i + 1] >> 3) & 3;              // 3 = MPEG-1, 2 = MPEG-2, 0 = MPEG-2.5
        const capa = (b[i + 1] >> 1) & 3;                // 1 = capa III
        const ibr = b[i + 2] >> 4, isr = (b[i + 2] >> 2) & 3;
        if (versio === 1 || capa !== 1 || ibr === 0 || ibr === 15 || isr === 3) return 0;
        const sr = [44100, 48000, 32000][isr] / (versio === 3 ? 1 : versio === 2 ? 2 : 4);
        const kbps = KBPS_MP3[versio === 3 ? 1 : 2][ibr];
        const mostres = versio === 3 ? 1152 : 576;
        return Math.floor(mostres / 8 * kbps * 1000 / sr) + ((b[i + 2] >> 1) & 1);
    }

    /**
     * 'mp3', 'aac', o null si encara no se sap. Manen els bytes: un fotograma
     * seguit d'un altre on toca. L'etiqueta del servidor només desempata quan
     * ja hi ha prou bytes i cap no quadra (n'hi ha que diuen audio/mpeg i
     * envien AAC). Abans es mirava només si començava per FF Fx, i això
     * també ho fan els MP3: es prenien per AAC.
     */
    function formatDelFlux(tipus, b) {
        const lim = Math.min(b.length, 65536);
        for (let i = 0; i < lim; i++) {
            if (b[i] !== 0xFF) continue;
            const la = fotogramaAdts(b, i);
            if (la && fotogramaAdts(b, i + la)) return 'aac';
            const lm = fotogramaMp3(b, i);
            if (lm && fotogramaMp3(b, i + lm)) return 'mp3';
        }
        if (b.length < 16384) return null;
        return /aac|mp4|m4a/i.test(tipus || '') ? 'aac' : 'mp3';
    }

    // ---------- Tallar l'AAC per durada ----------

    /**
     * Treu del començament de `b` els fotogrames ADTS sencers que facin com a
     * mínim `minSegons`. Abans es tallava cada 32 kB: a 32 kbps, trossos de
     * vuit segons que arribaven tard. Retorna { tros, resta, durada }: `tros`
     * és null si encara no n'hi ha prou, i `resta` comença sempre en un
     * fotograma (el que hi hagi abans d'un fotograma sencer no és so).
     */
    function tallaAdts(b, minSegons) {
        // El primer fotograma: un que en tingui un altre just darrere (o que
        // encara no hi hagi prou bytes per veure'l).
        let i = 0;
        while (i < b.length) {
            const len = fotogramaAdts(b, i);
            if (len && (i + len + 7 > b.length || fotogramaAdts(b, i + len))) break;
            i++;
        }
        if (i >= b.length) return { tros: null, resta: b.slice(Math.max(0, b.length - 6)), durada: 0 };
        const inici = i;
        let durada = 0;
        while (i + 7 <= b.length) {
            const len = fotogramaAdts(b, i);
            // Brossa enmig: tallem el que hi ha de bo fins aquí, i la propera
            // vegada es retroba. Si ens hi quedéssim, no sortiríem mai d'aquí.
            if (!len) return { tros: durada ? b.slice(inici, i) : null, resta: b.slice(i), durada };
            if (i + len > b.length) break;              // fotograma a mitges: esperem
            durada += 1024 / SR_ADTS[(b[i + 2] >> 2) & 15];
            i += len;
            if (durada >= minSegons) return { tros: b.slice(inici, i), resta: b.slice(i), durada };
        }
        return { tros: null, resta: b.slice(inici), durada: 0 };
    }

    // ---------- On cau cada tros ----------

    /**
     * Quan va obrir el reproductor la connexió que sona (ms), segons el motor.
     * Safari primer fa una petició de tempteig i, en contestar-li, n'obre una
     * altra, que és la que sona: loadedmetadata cau just aleshores (a menys de
     * 10 ms, mesurat), mentre que loadstart pot arribar un segon abans.
     * Chrome en fa una de sola i loadstart hi cau a sobre, però amb AAC
     * loadedmetadata no arriba fins al cap de dos segons, quan ja n'ha llegit
     * un tros. null si encara no se sap.
     */
    function iniciReproductor({ apple, loadstart, loadedmetadata }) {
        const t = apple ? loadedmetadata : loadstart;
        return t == null ? null : t;
    }

    /**
     * D (segons): a quin `currentTime` del reproductor comença el nostre flux.
     * `iniciReproductor` és quan el reproductor va obrir la seva connexió i
     * `peticio` quan vam demanar la nostra, en ms del mateix rellotge. Totes
     * dues triguen el mateix a arribar al servidor, i es compensen.
     */
    function desfaseInicial({ iniciReproductor, peticio, avanc = 0 }) {
        if (iniciReproductor == null || peticio == null) return null;
        return (peticio - iniciReproductor) / 1000 - avanc;
    }

    /**
     * A Safari el so que se sent va 84 ms per davant del que diu currentTime
     * (mesurat contra el seu propi analitzador, on funciona), i l'anàlisi hi
     * afegeix uns 40 ms més. Amb D exacta, les barres arribaven 123 ms tard:
     * ens avancem aquests 0,12 s. Va millor passar-se una mica que quedar
     * curts, perquè un so que arriba abans que la imatge es nota més.
     */
    const AVANC_APPLE = 0.12;

    /**
     * Quan ha de sonar al rellotge d'àudio el tros que comença a `tau` i dura
     * `dur`. `ct` és el currentTime del reproductor i `ara` el del context en
     * el mateix moment; `rate`, la velocitat. Si `seguent` (on acaba el tros
     * d'abans) és a menys de 40 ms, s'hi enganxa: el currentTime tremola una
     * mica i no volem forats ni encavalcaments entre trossos. Retorna
     * { quan, offset, fi }, o null si ja ha sonat sencer.
     */
    function quanSona({ tau, dur, D, ct, ara, rate = 1, seguent = null }) {
        let quan = ara + (tau + D - ct) / rate;
        if (seguent != null && Math.abs(quan - seguent) < 0.04) quan = seguent;
        const fi = quan + dur / rate;
        if (fi <= ara + 0.005) return null;
        if (quan >= ara) return { quan, offset: 0, fi };
        return { quan: ara, offset: (ara - quan) * rate, fi };
    }

    const Sincro = { formatDelFlux, tallaAdts, iniciReproductor, desfaseInicial, quanSona, AVANC_APPLE };

    root.Sincro = Sincro;
    if (typeof module === 'object' && module.exports) module.exports = Sincro;
})(typeof globalThis !== 'undefined' ? globalThis : this);
