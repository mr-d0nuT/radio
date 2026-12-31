/*
 * LLISTA D'UN FITXER — els temes d'una llista desada en un fitxer, per a la lupa de Spotyseek
 *
 * CSV (el que donen Spotify, Exportify, TuneMyMusic, Soundiiz o Apple Music), M3U/M3U8, PLS, XSPF,
 * JSPF/JSON, o text amb un tema per línia: «Artista - Títol»; i una pàgina de Beatport copiada del navegador.
 * Es llegeix aquí mateix, sense pujar res enlloc.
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

    function pls(linies) {
        const entrades = new Map();
        let name = '';
        for (const l of linies) {
            const m = /^(Title|File|Length)(\d+)\s*=\s*(.*)$/i.exec(l.trim());
            const p = /^PlaylistName\s*=\s*(.*)$/i.exec(l.trim());
            if (p) { name = net(p[1]); continue; }
            if (!m) continue;
            const clau = m[1].toLowerCase(), idx = Number(m[2]);
            const cur = entrades.get(idx) || {};
            cur[clau] = m[3].trim();
            entrades.set(idx, cur);
        }
        const tracks = [...entrades.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([, v]) => {
                const dur = segons(v.length);
                if (v.title) return deLinia(v.title, dur);
                if (v.file && !/^https?:\/\//i.test(v.file)) {
                    return deLinia(v.file.split(/[\\/]/).pop().replace(/\.\w{2,5}\s*$/, ''), dur);
                }
                return null;
            })
            .filter(Boolean);
        return { name, tracks };
    }

    function desescapaXml(s) {
        return String(s || '')
            .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
            .replace(/&quot;/g, '"')
            .replace(/&apos;|&#39;/g, "'")
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
            .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
            .replace(/&amp;/g, '&');
    }

    function xspf(s) {
        const senseTracks = s.replace(/<trackList[\s\S]*?<\/trackList>/gi, '');
        const mNom = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(senseTracks);
        const name = mNom ? net(desescapaXml(mNom[1])) : '';
        const tracks = [];
        for (const m of s.matchAll(/<track\b[^>]*>([\s\S]*?)<\/track>/gi)) {
            const bloc = m[1];
            const camp = tag => {
                const r = new RegExp('<' + tag + '\\b[^>]*>([\\s\\S]*?)<\\/' + tag + '>', 'i').exec(bloc);
                return r ? net(desescapaXml(r[1])) : '';
            };
            const titol = camp('title'), artista = camp('creator'), durMs = Number(camp('duration')) || 0;
            const dur = durMs > 0 ? Math.round(durMs >= 1000 ? durMs / 1000 : durMs) : 0;
            if (titol) tracks.push(artista ? tema(titol, artista, dur) : deLinia(titol, dur));
        }
        return { name, tracks };
    }

    function jspf(s) {
        let d;
        try { d = JSON.parse(s); } catch { return null; }
        if (!d || typeof d !== 'object') return null;
        const arrel = d.playlist && typeof d.playlist === 'object' ? d.playlist : d;
        const llista = Array.isArray(arrel) ? arrel
            : Array.isArray(arrel.track) ? arrel.track
            : Array.isArray(arrel.tracks) ? arrel.tracks
            : Array.isArray(arrel.items) ? arrel.items : null;
        if (!llista) return null;
        const name = net(arrel.title || arrel.name || '');
        const tracks = llista.map(item => {
            if (typeof item === 'string') return deLinia(item);
            const t = item && typeof item === 'object' ? (item.track && typeof item.track === 'object' ? item.track : item) : null;
            if (!t) return null;
            const titol = net(t.title || t.name || t.trackName || '');
            const rawArt = Array.isArray(t.artists)
                ? t.artists.map(a => (typeof a === 'string' ? a : a?.name || '')).filter(Boolean).join(', ')
                : (t.creator || t.artist?.name || t.artist || t.artistName || t.subtitle || '');
            const dur = t.duration_ms || t.durationMs ? Math.round(Number(t.duration_ms || t.durationMs) / 1000) : segons(t.duration);
            return titol ? tema(titol, String(rawArt || ''), dur) : null;
        }).filter(Boolean);
        return tracks.length ? { name, tracks } : null;
    }

    const ENLLAC = /^(https?:\/\/|spotify:)\S+$/i;
    const DE_LLISTA = /open\.spotify\.com\/\S*(playlist|album)\/|^spotify:(playlist|album):|deezer\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(playlist|album)\/\d+|(?:music|itunes)\.apple\.com\/(?:[a-z]{2}\/)?album\/|[a-z0-9-]+\.bandcamp\.com\/album\/|musicbrainz\.org\/release\/[0-9a-f-]{36}/i;

    /** `{ name, tracks }`; `{ enllac }`, si a dins només hi ha el d'una llista; o `{ error }`, la clau del text que ho explica. */
    function llegeix(cru, nom = '') {
        const s = String(cru || '').replace(/^\ufeff/, ''), linies = s.split(/\r\n|\r|\n/), plenes = linies.map(net).filter(Boolean);
        if (!plenes.length || s.includes('\u0000')) return { error: 'fitxerNo' };
        if (plenes.every(l => ENLLAC.test(l))) return plenes.length === 1 && DE_LLISTA.test(plenes[0]) ? { enllac: plenes[0] } : { error: 'fitxerEnllacos' };
        let name = '', tracks;
        const inici = plenes[0];
        if ((inici[0] === '{' || inici[0] === '[') || /\.(?:jspf|json)$/i.test(nom)) {
            const j = jspf(s);
            if (j) return { name: j.name || net(nom.replace(/\.\w{2,5}$/, '')), tracks: j.tracks };
            if (/\.(?:jspf|json)$/i.test(nom)) return { error: 'fitxerNo' };
        }
        if (/<playlist\b/i.test(s) && /<trackList\b/i.test(s)) {
            ({ name, tracks } = xspf(s));
            tracks = tracks.filter(Boolean);
            return tracks.length ? { name: name || net(nom.replace(/\.\w{2,5}$/, '')), tracks } : { error: 'fitxerNo' };
        }
        if (/^\[playlist\]$/i.test(inici) || /\.pls$/i.test(nom)) {
            ({ name, tracks } = pls(linies));
            tracks = tracks.filter(Boolean);
            return tracks.length ? { name: name || net(nom.replace(/\.\w{2,5}$/, '')), tracks } : { error: 'fitxerNo' };
        }
        const cap = linies.find(net);
        const sep = [',', ';', '\t'].map(x => [cap.split(x).length, x]).sort((a, b) => b[0] - a[0])[0][1];
        const taula = files(s.replace(/\r\n?/g, '\n'), sep).filter(x => x.some(net)), c = columnes(taula[0]);
        if (/^#EXT/i.test(inici) || /\.m3u8?$/i.test(nom)) ({ name, tracks } = m3u(linies));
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

    /**
     * La pàgina d'una llista de Beatport, copiada del navegador: `{ name, cover, url, tracks }` o `null`.
     * Beatport no deixa que cap programa la llegeixi; qui la té oberta, sí que la pot copiar. A cada fila hi ha,
     * en aquest ordre, la portada, l'enllaç del tema (amb la versió en un `span`), els dels artistes i la durada.
     */
    function beatport(html) {
        const s = String(html || ''), camp = (e, n) => { const m = new RegExp('\\s' + n + '=(?:"([^"]*)"|\'([^\']*)\')', 'i').exec(e); return m ? net(desescapaXml(m[1] ?? m[2])) : ''; };
        const pla1 = x => net(desescapaXml(x.replace(/<[^>]*>/g, ' ')));
        const foto = e => { const m = /^https:\/\/geo-media\.beatport\.com\/image_size\/\d+x\d+\/([\w-]+\.\w{3,4})/.exec(camp(e, 'src')); return m && { src: 'https://geo-media.beatport.com/image_size/500x500/' + m[1], alt: camp(e, 'alt') }; };
        const temes = new Map(), pagines = [];
        let cap = null, darrera = null, tema1 = null;
        for (const m of s.matchAll(/<img\b[^>]*>|(<a\b[^>]*>)([\s\S]*?)<\/a>|>\s*(\d{1,2}(?::\d\d){1,2})\s*</gi)) {
            for (const i of (m[1] ? m[2].match(/<img\b[^>]*>/gi) || [] : m[3] ? [] : [m[0]])) {
                const f = foto(i);
                if (f) { cap = cap || f; darrera = f; }
            }
            if (m[3]) { if (tema1 && !tema1.durada) tema1.durada = segons(m[3]); continue; }
            const on = m[1] && /^(?:https:\/\/(?:www\.)?beatport\.com)?\/(?:[a-z]{2}\/)?(track|artist|chart|playlists?|release)\/([^?#]+)/i.exec(camp(m[1], 'href'));
            if (!on) continue;
            const que = on[1].toLowerCase(), nom = pla1(m[2]);
            if (que === 'track') {
                const id = on[2].split('/').pop();
                if (!temes.has(id)) temes.set(id, { titol: '', artistes: [], durada: 0, foto: darrera });
                tema1 = temes.get(id);
                darrera = null;
                if (tema1.titol || !nom) continue;
                const v = /^([\s\S]*?)<span\b[^>]*>([\s\S]*)<\/span>/i.exec(m[2]), base = v && pla1(v[1]), versio = v && pla1(v[2]);
                tema1.titol = base && versio ? base + (/^original( mix)?$/i.test(versio) ? '' : ' (' + versio + ')') : nom;
            } else if (que === 'artist') {
                if (tema1 && !tema1.durada && nom && !tema1.artistes.includes(nom)) tema1.artistes.push(nom);
            } else if (!temes.size) pagines.push(que + '/' + on[2]);
        }
        const primera = temes.size && [...temes.values()][0].foto, capcalera = cap && cap !== primera ? cap : null;
        // El reproductor de baix repeteix el tema que sona
        const vist = new Set(), nou = x => { const c = pla(x.artistes.join(',') + '|' + x.titol); return !vist.has(c) && vist.add(c); };
        const tracks = [...temes.values()].filter(x => x.titol && nou(x)).map(x => {
            const f = x.foto || cap;
            return { ...tema(x.titol, x.artistes.join(', '), x.durada), ...(f ? { cover: f.src } : {}) };
        });
        if (!tracks.length) return null;
        const name = (capcalera && capcalera.alt) || '', de = pla(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const seva = de && pagines.find(x => x.split('/')[1] === de);
        return { name, cover: capcalera ? capcalera.src : '', url: seva ? 'https://www.beatport.com/' + seva : '', tracks };
    }

    /** Dades públiques de la pàgina, sense executar-ne els scripts. Només les pistes de la llista demanada. */
    function paginaBeatport(html, url) {
        const s = String(html || ''), id = /\/(\d+)\/?$/.exec(url)?.[1];
        const complet = (x, total) => {
            const n = Number(total) || Number(/\btop[- ]?(\d+)\b/i.exec(url)?.[1]);
            return x && x.tracks.length && (!n || n === x.tracks.length) && x.tracks.every(t => t.artist);
        };
        const imatge = x => {
            const u = String(x?.uri || x?.dynamic_uri || x || '').replace(/\/image_size\/(?:\d+|\{w\})x(?:\d+|\{h\})\//, '/image_size/500x500/');
            return /^https:\/\/geo-media\.beatport\.com\/image_size\/500x500\/[\w.-]+$/.test(u) ? u : '';
        };
        const dades = /<script\b[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i.exec(s);
        if (dades && id) {
            let pp;
            try { pp = JSON.parse(dades[1]).props.pageProps; } catch {}
            const qs = pp?.dehydratedState?.queries;
            if (Array.isArray(qs)) {
                const cap = [pp.chart, pp.playlist, ...qs.map(q => q?.state?.data)].find(d => d?.name && String(d.id) === id);
                const q = qs.find(q => {
                    const clau = JSON.stringify(q?.queryKey || []);
                    return /chart|playlist/i.test(clau) && /track/i.test(clau) && new RegExp('\\b' + id + '\\b').test(clau);
                });
                const grup = cap?.tracks?.length && typeof cap.tracks[0] === 'object' ? cap.tracks : q?.state?.data;
                const files = grup?.results || grup;
                if (cap && Array.isArray(files)) {
                    const cover = imatge(cap.image);
                    const tracks = files.map(f => {
                        const t = f?.track || f, mix = net(t?.mix_name || ''), nom = net(t?.name || '');
                        if (!nom || !Array.isArray(t.artists)) return null;
                        const artista = t.artists.map(a => a?.name).filter(Boolean).join(', ');
                        const titol = mix && !/^original( mix)?$/i.test(mix) ? nom + ' (' + mix + ')' : nom;
                        const durada = Math.round(Number(t.length_ms) / 1000) || segons(String(t.length || ''));
                        return { ...tema(titol, artista, durada), cover: imatge(t.release?.image) || imatge(t.image) || cover };
                    }).filter(Boolean);
                    const x = { name: net(cap.name), cover, tracks };
                    if (tracks.length === files.length && complet(x, cap.track_count || grup.count)) return x;
                }
            }
        }
        // El reproductor del peu pot tenir una altra cançó carregada.
        const cos = s.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] || s.split(/<footer\b/i)[0];
        const x = beatport(cos.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ''));
        return complet(x) ? x : null;
    }

    const api = { llegeix, text, escriu, beatport, paginaBeatport, eines: { net, pla, desescapaXml, segons, tema } };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.LlistaFitxer = api;
})(typeof window !== 'undefined' ? window : globalThis);
