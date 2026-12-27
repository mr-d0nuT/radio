/*
 * LLISTA D'UN FITXER — els temes d'una llista desada en un fitxer, per a la lupa de Spotyseek
 *
 * CSV (el que donen Spotify, Exportify, TuneMyMusic, Soundiiz o Apple Music), M3U, o text amb un
 * tema per línia: «Artista - Títol». Es llegeix aquí mateix, sense pujar res enlloc.
 */
(function (root) {
    'use strict';

    const net = s => String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    const pla = s => net(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    /** Els bytes d'un fitxer, en text. Els programes de Windows i Apple Music no sempre el desen en UTF-8. */
    function text(bytes) {
        const b = new Uint8Array(bytes), de = c => new TextDecoder(c).decode(bytes);
        if (b[0] === 0xff && b[1] === 0xfe) return de('utf-16le');
        if (b[0] === 0xfe && b[1] === 0xff) return de('utf-16be');
        try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return de('windows-1252'); }
    }

    /** Les files d'un CSV: entre cometes hi pot haver comes, cometes dobles i salts de línia. */
    function files(s, sep) {
        const tot = [];
        let fila = [], camp = '', dins = false;
        for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if (dins) {
                if (c !== '"') camp += c; else if (s[i + 1] === '"') { camp += c; i++; } else dins = false;
            } else if (c === '"' && !camp) dins = true;
            else if (c === sep) { fila.push(camp); camp = ''; }
            else if (c === '\n') { fila.push(camp); tot.push(fila); fila = []; camp = ''; }
            else if (c !== '\r') camp += c;
        }
        if (camp || fila.length) { fila.push(camp); tot.push(fila); }
        return tot;
    }

    /** Quina columna és quina, pel nom. Sense títol no és una llista de temes. */
    function columnes(cap) {
        const noms = cap.map(pla), on = (si, no) => noms.findIndex(n => si.test(n) && !no.test(n)), altra = /\b(uri|url|id|isrc)\b|\b(album|disc|genre|genere?)\b/;
        const titol = on(/\b(track|song|title|name|titol|titulo|canco|cancion|tema|nom|nombre)\b/, new RegExp(altra.source + '|artist|interpret|durat|durac|durada|number|numero|playlist|lista|llista|popular|preview|date|fecha|data|type|tipo?\\b'));
        return titol < 0 || cap.length < 2 ? null : { titol, artista: on(/artist|interpret/, altra), durada: on(/durat|durac|durada|^time$/, altra) };
    }

    /** «6:17», «1:25:29», segons o mil·lisegons. */
    function segons(v) {
        const s = net(v);
        if (/^\d+(:\d\d){1,2}$/.test(s)) return s.split(':').reduce((n, x) => n * 60 + Number(x), 0);
        const n = Number(s);
        return n > 0 && n < 1e9 ? Math.round(n >= 10000 ? n / 1000 : n) : 0;
    }

    /** Amb la mateixa forma que les que es llegeixen d'un enllaç. */
    function tema(titol, artista = '', durada = 0) {
        const title = net(titol), artist = net(artista);
        return title && { title, artist, duration: durada, durationMs: durada * 1000, query: net(artist.split(/[,;]/)[0] + ' ' + title) };
    }

    /** «3. Artista - Títol». Sense guió, tot és el títol. */
    function deLinia(l, durada = 0) {
        const s = net(l).replace(/^\d{1,4}[.)]\s+|^\d{1,3}\s+[-–—]\s+(?=.*\s[-–—]\s)/, ''), m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(s);
        return s.length > 300 ? null : m ? tema(m[2], m[1], durada) : tema(s, '', durada);
    }

    function m3u(linies) {
        const tracks = [];
        let name = '', info = null;
        for (const l of linies) {
            const e = /^#EXTINF:\s*(-?[\d.]+)[^,]*,(.*)$/i.exec(l), p = /^#PLAYLIST:(.*)$/i.exec(l);
            if (p) name = net(p[1]);
            else if (e) info = deLinia(e[2], segons(e[1]));
            else if (l.trim() && l[0] !== '#') { tracks.push(info || deLinia(l.split(/[\\/]/).pop().replace(/\.\w{2,4}\s*$/, ''))); info = null; }
        }
        return { name, tracks };
    }

    const ENLLAC = /^(https?:\/\/|spotify:)\S+$/i, DE_LLISTA = /open\.spotify\.com\/\S*(playlist|album)\/|^spotify:(playlist|album):/i;

    /** `{ name, tracks }`; `{ enllac }`, si a dins només hi ha el d'una llista; o `{ error }`, la clau del text que ho explica. */
    function llegeix(cru, nom = '') {
        const s = String(cru || '').replace(/^\ufeff/, ''), linies = s.split(/\r\n|\r|\n/), plenes = linies.map(net).filter(Boolean);
        if (!plenes.length || s.includes('\u0000')) return { error: 'fitxerNo' };
        if (plenes.every(l => ENLLAC.test(l))) return plenes.length === 1 && DE_LLISTA.test(plenes[0]) ? { enllac: plenes[0] } : { error: 'fitxerEnllacos' };
        let name = '', tracks;
        const cap = linies.find(net);
        const sep = [',', ';', '\t'].map(x => [cap.split(x).length, x]).sort((a, b) => b[0] - a[0])[0][1];
        const taula = files(s.replace(/\r\n?/g, '\n'), sep).filter(x => x.some(net)), c = columnes(taula[0]);
        if (/^#EXT/i.test(plenes[0]) || /\.m3u8?$/i.test(nom)) ({ name, tracks } = m3u(linies));
        else if (c) tracks = taula.slice(1).map(x => tema(x[c.titol], x[c.artista], segons(x[c.durada])));
        else tracks = plenes.filter(l => l[0] !== '#' && !ENLLAC.test(l)).map(l => deLinia(l));
        tracks = tracks.filter(Boolean);
        return tracks.length ? { name: name || net(nom.replace(/\.\w{2,5}$/, '')), tracks } : { error: 'fitxerNo' };
    }

    /**
     * Les cançons d'una llista en CSV, amb les columnes d'Exportify: les entenen Excel, els que passen
     * llistes d'un lloc a un altre, i `llegeix`. La marca del principi és perquè Excel hi vegi els accents.
     */
    function escriu(tracks) {
        const camp = v => { const x = String(v ?? ''); return /[",\r\n]/.test(x) || x !== x.trim() ? '"' + x.replace(/"/g, '""') + '"' : x; };
        const files = tracks.map(x => [x.title, x.artist, x.durationMs || (x.duration || 0) * 1000 || ''].map(camp).join(','));
        return '\ufeff' + ['Track Name,Artist Name(s),Track Duration (ms)', ...files].join('\r\n') + '\r\n';
    }

    const api = { llegeix, text, escriu };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.LlistaFitxer = api;
})(typeof window !== 'undefined' ? window : globalThis);
