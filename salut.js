/*
 * SALUT — que el que es mostra soni
 *
 * Radio Browser ja amaga les emissores que els seus servidors veuen caigudes,
 * però el que compta és el que veu el navegador de qui escolta: certificats,
 * CORS, servidors que han canviat d'adreça... Per això les emissores es
 * proven aquí, al dispositiu, en segon pla, i el resultat es desa perquè la
 * pròxima vegada la llista ja surti neta a l'instant.
 *
 * Aquest fitxer no toca res de la pàgina: tot el que necessita (fetch, un
 * element d'àudio, el rellotge) li arriba de fora. Així serveix igual a la
 * pàgina i a les proves amb Node.
 */
(function (root) {
    'use strict';

    // ---------- Enllaços que caduquen ----------

    /**
     * StreamTheWorld (LOS40, Cadena SER, Onda Cero...) reparteix l'audiència
     * entre servidors numerats que van canviant. Radio Browser en desa un, que
     * tard o d'hora deixa de contestar. El redirector oficial sempre en dona
     * un de viu. El punt d'emissió ha de portar l'extensió del format, llevat
     * dels "_SC"; sense, el redirector serveix FLV, que el navegador no sona.
     */
    function redireccioStw(url) {
        const m = /^https?:\/\/\d+\.live\.streamtheworld\.com(?::\d+)?\/([A-Za-z0-9_]+)(\.mp3|\.aac)?(?:\/HLS\/playlist\.m3u8)?(?:[?#].*)?$/i
            .exec(url || '');
        if (!m) return null;
        const punt = m[1];
        const ext = m[2] || (/_SC$/i.test(punt) ? '' : /AAC$/i.test(punt) ? '.aac' : '.mp3');
        return 'https://playerservices.streamtheworld.com/api/livestream-redirect/' + punt + ext;
    }

    /**
     * Els canals antics de 3Cat (Catalunya Ràdio) encara apunten a
     * audios.ccma.cat, un servidor que ja no existeix: aquells episodis no
     * sonaven. El mateix fitxer, amb el mateix camí, és a audios.3catvideos.cat,
     * que a més deixa llegir-ne el so, i l'equalitzador hi funciona.
     */
    function redireccio3Cat(url) {
        const m = /^https?:\/\/audios\.ccma\.cat(\/.*)$/i.exec(url || '');
        return m ? 'https://audios.3catvideos.cat' + m[1] : null;
    }

    /**
     * La mateixa emissora de StreamTheWorld en HLS, per a Safari i l'iPhone.
     * Triton no vol que els navegadors sonin el flux directament: al
     * reproductor de Safari li dona 32 KB (un parell de segons) i tanca, i
     * l'emissora es tallava i tornava a sonar sense parar. L'HLS sí que el
     * deixa, però només si se li diu que som un reproductor web, com fa el
     * seu (tdsdk); si no, la sessió mor al cap de dos o tres trossos. L'HLS
     * el fa el punt en AAC de l'emissora (LOS40 → LOS40AAC). Si aquell punt
     * no en té, el redirector diu 403 i es passa a la candidata següent.
     */
    function hlsStw(url) {
        const m = /^https?:\/\/(?:\d+\.live|playerservices)\.streamtheworld\.com(?::\d+)?\/(?:api\/livestream-redirect\/)?([A-Za-z0-9_]+?)(?:_SC)?(?:\.mp3|\.aac|\.m3u8)?(?:\/HLS\/playlist\.m3u8)?(?:[?#].*)?$/i
            .exec(url || '');
        if (!m) return null;
        const punt = /AAC$/i.test(m[1]) ? m[1] : m[1] + 'AAC';
        return 'https://playerservices.streamtheworld.com/api/livestream-redirect/' + punt + '.m3u8?tdsdk=js-2.9';
    }

    /**
     * Si Safari al Mac ha de sonar aquesta emissora des de la nostra baixada
     * (MediaSource) en lloc del seu reproductor: qualsevol directe MP3 o AAC
     * que no sigui HLS. Va començar per StreamTheWorld, perquè cada connexió
     * de Triton comença en un punt diferent del directe i l'equalitzador no
     * podia saber on (sincro.js, repartidor). Però la resta tampoc no pot
     * passar per la Web Audio: a Safari el so que hi travessa espetega de tant
     * en tant, sobretot amb el Mac carregat o quan la sortida canvia de
     * freqüència (Digital Hits, 7-12-2026; WebKit 221553, 211394). Des de la
     * nostra baixada l'element sona pel seu compte i l'equalitzador llegeix
     * els mateixos bytes. A l'iPhone i l'iPad no: el reproductor natiu és el
     * que continua sonant amb la pantalla bloquejada. Només el primer intent
     * (`mode` 0): el segon, si aquest falla, és el natiu de sempre. Amb
     * AirPlay tampoc: només hi surt el natiu. I `vetat` vol dir que aquesta
     * URL ja ha resultat no ser cap MP3 ni AAC (formatPropi).
     */
    function fluxPropi({ url, apple, mac, mse, mode, airplay, vetat }) {
        if (!apple || !mac || !mse || mode !== 0 || airplay || vetat) return false;
        if (!/^https?:\/\//i.test(url || '')) return false;
        // Llistes i formats que el MediaSource no sap sonar.
        return !/\.(?:m3u8?|pls|xspf|asx|ogg|oga|opus|flac|wav)(?:[?#]|$)/i.test(url);
    }

    /**
     * Si Safari al Mac ha de sonar aquest HLS amb hls.js (MediaSource) en lloc
     * del seu reproductor. Les públiques (3CatInfo, RNE, À Punt...) donen una
     * llista mestra i trossos TS: el reproductor tria la variant pel seu
     * compte i no diu on posa cada tros, i l'anàlisi a part no s'hi podia
     * ancorar (l'equalitzador anava al dibuix). Amb hls.js, cada tros que
     * sona passa per les nostres mans amb el segon on va, com la baixada
     * pròpia dels fluxos (fluxPropi). StreamTheWorld no: la seva sessió ja
     * quadra amb el reproductor de Safari. Ni a l'iPhone ni amb AirPlay, ni
     * al segon intent (`mode` 1), que és el natiu.
     */
    function hlsPropi({ url, apple, mac, mse, hlsJs, mode, airplay }) {
        if (!apple || !mac || !mse || !hlsJs || mode !== 0 || airplay) return false;
        if (!/\.m3u8(?:[?#]|$)/i.test(url || '')) return false;
        return !/^https?:\/\/[^/]*streamtheworld\.com(?::\d+)?\//i.test(url);
    }

    /**
     * Si el Content-Type d'una baixada és so que el MediaSource sap sonar
     * (MP3 o AAC en ADTS). Sense tipus o amb un de genèric, hi provem: el
     * format es mira als mateixos bytes (sincro.js, formatDelFlux).
     */
    function formatPropi(tipus) {
        const t = String(tipus || '').toLowerCase().split(';')[0].trim();
        if (!t || t === 'application/octet-stream') return true;
        return /^audio\/(?:mpeg|mp3|x-mpeg|x-mp3|mpg|aac|aacp|x-aac)$/.test(t);
    }

    // ---------- HLS: quin motor ----------

    /**
     * Les emissores públiques (3Cat, RNE, À Punt...) emeten en HLS. Chrome
     * diu que "potser" el sap fer sol (canPlayType) i després no pot: per
     * això 3CatInfo no sonava. Fora d'Apple, primer hls.js i, de recanvi, el
     * natiu. A Apple el natiu és el bo (pantalla de bloqueig, AirPlay) i el
     * segon intent és el natiu sense CORS, que fa sonar les que no en tenen.
     */
    function motorHls({ mode, natiu, hlsJs, apple, airplay }) {
        if (natiu && (apple || airplay)) return 'natiu';
        if (hlsJs) return !mode || !natiu ? 'hlsjs' : 'natiu';
        return 'natiu';
    }

    // ---------- Registre ----------
    //
    // Per emissora: { e: 'ok' | 'ko' | 'dubte', t: quan, n: fallades seguides }.
    // Una bona val un dia. Una caiguda s'amaga i es torna a provar al cap d'una
    // hora, de sis i després cada dia; si no hi ha manera de tornar-la a
    // provar, al cap d'una setmana torna a sortir, que el que sabíem ja és vell.
    // El dubte (no s'ha pogut saber, p. ex. a l'iPhone sense un toc) no amaga.

    const H = 3600e3, DIA = 24 * H;
    const VIDA_OK = DIA, VIDA_DUBTE = 6 * H, MAX_AMAGADA = 7 * DIA;
    const esperaKo = n => (n <= 1 ? H : n === 2 ? 6 * H : DIA);

    function calProvar(e, ara) {
        if (!e) return true;
        const fa = ara - e.t;
        if (e.e === 'ok') return fa >= VIDA_OK;
        if (e.e === 'ko') return fa >= esperaKo(e.n);
        return fa >= VIDA_DUBTE;
    }

    function amagada(e, ara) {
        return !!e && e.e === 'ko' && ara - e.t <= MAX_AMAGADA;
    }

    function anota(e, resultat, ara) {
        if (resultat === 'ok') return { e: 'ok', t: ara, n: 0 };
        if (resultat === 'ko') return { e: 'ko', t: ara, n: e && e.e === 'ko' ? e.n + 1 : 1 };
        // Un dubte no desfà el que ja sabíem.
        return e || { e: 'dubte', t: ara, n: 0 };
    }

    function neteja(registre, ara) {
        const out = {};
        Object.keys(registre || {}).forEach(k => {
            const e = registre[k];
            if (e && ara - e.t <= MAX_AMAGADA) out[k] = e;
        });
        return out;
    }

    // ---------- Prova d'un stream ----------

    async function primerTros(r) {
        if (!r.body || !r.body.getReader) return new Uint8Array(0);
        const lector = r.body.getReader();
        try {
            const { value } = await lector.read();
            return value || new Uint8Array(0);
        } finally {
            try { lector.cancel(); } catch (e) {}
        }
    }

    /**
     * Sona? Tres passos, del més barat al més segur:
     *  1. Amb CORS veiem l'estat i el tipus: n'hi ha prou amb el primer tros.
     *  2. Si no, sense CORS només sabem si el servidor contesta. Si no
     *     contesta (DNS, certificat, temps), és caiguda.
     *  3. Contesta però no el podem llegir: mana un <audio> mut, que és el
     *     que farà sonar l'emissora de debò.
     */
    async function prova(url, { fetch, audio, temps = 6000 } = {}) {
        const ac = new AbortController();
        const rellotge = setTimeout(() => ac.abort(), temps);
        try {
            const r = await fetch(url, { signal: ac.signal, cache: 'no-store' });
            if (!r.ok) return 'ko';
            const tipus = ((r.headers && r.headers.get('content-type')) || '').toLowerCase();
            const tros = await primerTros(r);
            if (!tros.length) return 'ko';
            const cap = new TextDecoder().decode(tros.slice(0, 64)).trim();
            if (/^#EXTM3U/.test(cap)) return 'ok';
            if (/text\/html/.test(tipus) || /^<(!doctype|html)/i.test(cap)) return 'ko';
            return 'ok';
        } catch (e) {
            if (e && e.name === 'AbortError') return 'ko';
        } finally {
            clearTimeout(rellotge);
            ac.abort();
        }

        const ac2 = new AbortController();
        const rellotge2 = setTimeout(() => ac2.abort(), temps);
        try {
            await fetch(url, { signal: ac2.signal, mode: 'no-cors', cache: 'no-store' });
        } catch (e) {
            return 'ko';
        } finally {
            clearTimeout(rellotge2);
            ac2.abort();
        }

        if (!audio) return 'dubte';
        try { return await audio(url); } catch (e) { return 'dubte'; }
    }

    /** Prova amb un element d'àudio mut: canplay, sona; error, no; res, dubte. */
    function provaAmbAudio(crea, temps = 8000) {
        return url => new Promise(res => {
            const a = crea();
            let fet = false;
            const acaba = v => {
                if (fet) return;
                fet = true;
                clearTimeout(rellotge);
                try { a.removeAttribute('src'); a.load(); } catch (e) {}
                res(v);
            };
            const rellotge = setTimeout(() => acaba('dubte'), temps);
            a.addEventListener('canplay', () => acaba('ok'));
            a.addEventListener('error', () => acaba('ko'));
            a.muted = true;
            a.preload = 'auto';
            a.src = url;
            a.load();
        });
    }

    // ---------- Cua ----------
    //
    // Prova unes quantes alhora, sense repetir les que ja hi són. Les caigudes
    // no s'apunten de seguida: si en surten moltes seguides sense cap que
    // soni, potser el que ha caigut és la nostra xarxa. Llavors es pregunta a
    // control() si hi ha xarxa; si no n'hi ha, es descarten i la cua s'atura.

    function creaCua({ prova, concurrencia = 3, control, enResultat, enXarxaCaiguda, llindar = 6 }) {
        let pendents = [], actius = 0, aturada = false, confirmant = false;
        let perConfirmar = [];
        const enCurs = new Set();

        function posa(items, davant) {
            if (aturada) return;
            const nous = (items || []).filter(it => it && !enCurs.has(it.clau) && (enCurs.add(it.clau), true));
            pendents = davant ? nous.concat(pendents) : pendents.concat(nous);
            bomba();
        }

        function bomba() {
            while (!aturada && actius < concurrencia && pendents.length) {
                const it = pendents.shift();
                actius++;
                Promise.resolve().then(() => prova(it)).catch(() => 'dubte').then(r => {
                    actius--;
                    enCurs.delete(it.clau);
                    if (!aturada) rep(it, r);
                    bomba();
                    if (!actius && !pendents.length && perConfirmar.length) confirma();
                });
            }
        }

        function rep(it, r) {
            if (r === 'ko' && control) {
                perConfirmar.push(it);
                if (perConfirmar.length >= llindar) confirma();
                return;
            }
            // Una que sona demostra que la xarxa va: les caigudes eren de debò.
            if (r === 'ok' && perConfirmar.length) {
                const d = perConfirmar;
                perConfirmar = [];
                d.forEach(x => enResultat(x, 'ko'));
            }
            enResultat(it, r);
        }

        async function confirma() {
            if (confirmant) return;
            confirmant = true;
            let hiHaXarxa = false;
            try { hiHaXarxa = !!(await control()); } catch (e) {}
            confirmant = false;
            if (aturada) return;
            const d = perConfirmar;
            perConfirmar = [];
            if (hiHaXarxa) d.forEach(x => enResultat(x, 'ko'));
            else {
                atura();
                if (enXarxaCaiguda) enXarxaCaiguda();
            }
        }

        function atura() {
            aturada = true;
            pendents = [];
            perConfirmar = [];
        }

        return {
            posa,
            atura,
            represa() { aturada = false; },
            mida: () => pendents.length + actius
        };
    }

    // ---------- Podcasts ----------

    function durada(ms) {
        if (!(ms > 0)) return '';
        const s = Math.round(ms / 1000);
        const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
        const dd = n => String(n).padStart(2, '0');
        return h ? `${h}:${dd(m)}:${dd(ss)}` : `${m}:${dd(ss)}`;
    }

    /**
     * Molts canals (iVoox, Acast...) no deixen que el navegador els llegeixi.
     * Apple sí: lookup?entity=podcastEpisode dona els darrers episodis amb
     * l'enllaç a l'àudio. Mateixa forma que els episodis llegits del canal.
     */
    function episodisApple(json) {
        const r = (json && json.results) || [];
        return r.filter(x => x && x.wrapperType === 'podcastEpisode' && x.episodeUrl)
            .map(x => ({ title: x.trackName || '', date: x.releaseDate || '', dur: durada(x.trackTimeMillis), url: x.episodeUrl }))
            .sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
    }

    const Salut = {
        redireccioStw, redireccio3Cat, hlsStw, fluxPropi, hlsPropi, formatPropi, motorHls, calProvar, amagada, anota, neteja,
        prova, provaAmbAudio, creaCua, episodisApple, durada
    };

    root.Salut = Salut;
    if (typeof module === 'object' && module.exports) module.exports = Salut;
})(typeof globalThis !== 'undefined' ? globalThis : this);
