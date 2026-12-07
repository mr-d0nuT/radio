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
     * fotograma (el que hi hagi abans d'un fotograma sencer no és so). Amb
     * `final` (un tros d'HLS, que no continua) el que queda surt igualment.
     */
    function tallaAdts(b, minSegons, final = false) {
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
        if (final && durada) return { tros: b.slice(inici, i), resta: b.slice(i), durada };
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

    // ---------- HLS: StreamTheWorld a Safari ----------
    //
    // A Safari, les emissores de StreamTheWorld sonen en HLS (salut.js,
    // hlsStw). Cada sessió de Triton té el seu propi rellotge: el PTS del
    // primer tros és 0 i els talls no coincideixen amb els d'una altra
    // sessió. Per això l'anàlisi llegeix la mateixa sessió que sona. El
    // reproductor (mesurat a WebKit) compta el temps amb aquests PTS, des del
    // primer tros de la primera llista que va llegir: el seu segon de cada
    // tros és el PTS menys una àncora fixa.

    /**
     * Llegeix una llista HLS. Una mestra dona `variants`; una de trossos,
     * `segs` amb { seq, dur, uri }. null si no és una llista.
     */
    function llegeixLlista(text, base) {
        const ll = String(text || '').split(/\r?\n/).map(s => s.trim());
        if (ll[0] !== '#EXTM3U') return null;
        let seq = 0, dur = null, variant = false, objectiu = null;
        const variants = [], segs = [];
        for (const l of ll) {
            if (l.startsWith('#EXT-X-MEDIA-SEQUENCE:')) seq = parseInt(l.slice(22), 10) || 0;
            else if (l.startsWith('#EXT-X-TARGETDURATION:')) objectiu = parseFloat(l.slice(22));
            else if (l.startsWith('#EXTINF:')) dur = parseFloat(l.slice(8));
            else if (l.startsWith('#EXT-X-STREAM-INF')) variant = true;
            else if (l && !l.startsWith('#')) {
                const uri = new URL(l, base).href;
                if (variant) { variants.push(uri); variant = false; }
                else { segs.push({ seq: seq + segs.length, dur, uri }); dur = null; }
            }
        }
        return { variants, segs, objectiu };
    }

    const PRIV_PTS = 'com.apple.streaming.transportStreamTimestamp\0';

    /**
     * Treu les etiquetes ID3 del començament d'un tros i en llegeix el PTS
     * (on comença, en segons del rellotge del reproductor). { pts|null, cos }.
     */
    function treuId3(b) {
        let i = 0, pts = null;
        while (i + 10 <= b.length && b[i] === 0x49 && b[i + 1] === 0x44 && b[i + 2] === 0x33) {
            const n = ((b[i + 6] & 127) << 21) | ((b[i + 7] & 127) << 14) | ((b[i + 8] & 127) << 7) | (b[i + 9] & 127);
            const fi = Math.min(b.length, i + 10 + n);
            for (let k = i + 10; pts == null && k + PRIV_PTS.length + 8 <= fi; k++) {
                let j = 0;
                while (j < PRIV_PTS.length && b[k + j] === PRIV_PTS.charCodeAt(j)) j++;
                if (j < PRIV_PTS.length) continue;
                const d = k + j;
                pts = ((b[d + 3] & 1) * 2 ** 32 + b[d + 4] * 2 ** 24 + ((b[d + 5] << 16) | (b[d + 6] << 8) | b[d + 7])) / 90000;
            }
            i = fi + ((b[i + 5] & 0x10) ? 10 : 0);       // amb peu, deu bytes més
        }
        return { pts, cos: b.subarray(i) };
    }

    /**
     * L'àncora: cada lectura és PTS del primer tros de la nostra llista menys
     * on comença el que el reproductor deixa buscar (seekable). Quan la llista
     * canvia, el reproductor ho veu un o dos segons més tard i aquella lectura
     * surt un tros desviada: mana la majoria. Si no n'hi ha (una sola lectura,
     * un empat), es manté l'`anterior`.
     */
    function ancoraHls(lectures, anterior = null) {
        const grups = [];
        for (const v of lectures) {
            const g = grups.find(x => Math.abs(x.v - v) < 0.05);
            if (g) { g.s += v; g.n++; g.v = g.s / g.n; } else grups.push({ v, s: v, n: 1 });
        }
        grups.sort((x, y) => y.n - x.n);
        if (!grups.length || grups[0].n < 2 || (grups[1] && grups[1].n === grups[0].n)) return anterior;
        return grups[0].v;
    }

    // ---------- Flux que el servidor talla ----------

    /**
     * Lector d'un flux en directe que, si el servidor el talla, el reprèn on
     * anava. Triton (StreamTheWorld) dona 32 KB als navegadors i tanca; si se
     * li demana la resta amb Range, contesta 206 i ja no talla. És el que fa
     * per dins el reproductor de Safari, i per això el so no es talla; fent
     * el mateix, l'anàlisi a part té el mateix salt al mateix byte i no es
     * desquadra. `obre(url, des)` demana `url` des del byte `des`. Només val
     * un 206: un 200 seria el flux des del principi enganxat a continuació. Si
     * una represa no porta res, el servidor ja no en dona més.
     *
     * Triton, però, no continua on ho havia deixat: el 206 torna a començar
     * uns segons enrere. Com que és el mateix servidor, aquell tros són els
     * mateixos bytes que ja teníem: es busca on encaixa el començament del
     * 206 (`minCoincidencia` bytes) en el que ja havia arribat, i el que es
     * repeteix es descarta. Si no hi encaixa, és que continua de debò.
     */
    function lectorAmbRepresa(res, obre, { maxRepreses = 50, minCoincidencia = 512, memoria = 1 << 20 } = {}) {
        const url = res.url;
        let lector = res.body.getReader(), rebut = 0, tros = 0, represes = 0;
        let darrers = [], mida = 0;          // el que ha arribat, fins a `memoria` bytes
        let mostra = null, saltar = 0;       // començament d'un 206 per encaixar; bytes repetits per treure

        const guarda = v => {
            darrers.push(v); mida += v.length;
            while (darrers.length > 1 && mida - darrers[0].length >= memoria) mida -= darrers.shift().length;
        };
        const junta = parts => {
            const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
            let i = 0; for (const p of parts) { out.set(p, i); i += p.length; }
            return out;
        };
        /** Quants bytes del començament del 206 ja els teníem (0 si no encaixa). */
        const repetits = m => {
            const ja = junta(darrers), agulla = m.subarray(0, minCoincidencia);
            for (let p = ja.length - agulla.length; p >= 0; p--) {
                let k = 0;
                while (k < agulla.length && ja[p + k] === agulla[k]) k++;
                if (k === agulla.length) return ja.length - p;
            }
            return 0;
        };
        /** Treu el que es repeteix i apunta el que queda com a arribat. */
        const lliura = v => {
            if (saltar) { const s = Math.min(saltar, v.length); saltar -= s; v = v.subarray(s); }
            if (v.length) guarda(v);
            return v;
        };

        return {
            async read() {
                for (;;) {
                    const r = await lector.read();
                    if (!r.done) {
                        if (!r.value || !r.value.length) continue;
                        rebut += r.value.length; tros += r.value.length;
                        if (mostra) {
                            mostra.push(r.value);
                            const m = junta(mostra);
                            if (m.length < minCoincidencia) continue;
                            mostra = null;
                            saltar = repetits(m);
                            const v = lliura(m);
                            if (v.length) return { done: false, value: v };
                            continue;
                        }
                        const v = lliura(r.value);
                        if (v.length) return { done: false, value: v };
                        continue;
                    }
                    // Més curt que la mostra: no es pot saber si es repeteix; va tal qual.
                    if (mostra) {
                        const m = junta(mostra); mostra = null;
                        if (m.length) { guarda(m); return { done: false, value: m }; }
                    }
                    if (!tros || represes >= maxRepreses) return r;
                    let nou = null;
                    try { nou = await obre(url, rebut); } catch (e) { return r; }
                    if (!nou || nou.status !== 206 || !nou.body) {
                        try { nou.body.cancel(); } catch (e) {}
                        return r;
                    }
                    represes++;
                    tros = 0;
                    mostra = []; saltar = 0;
                    lector = nou.body.getReader();
                }
            },
            cancel() { return lector.cancel(); },
            get represes() { return represes; }
        };
    }

    const Sincro = { formatDelFlux, tallaAdts, iniciReproductor, desfaseInicial, quanSona, AVANC_APPLE,
                     llegeixLlista, treuId3, ancoraHls, lectorAmbRepresa };

    root.Sincro = Sincro;
    if (typeof module === 'object' && module.exports) module.exports = Sincro;
})(typeof globalThis !== 'undefined' ? globalThis : this);
