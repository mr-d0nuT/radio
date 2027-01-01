/*
 * TRACKS — Frontend module for the clean-room Soulseek P2P engine (tracks-engine)
 * Same pattern as baixades.js / salut.js: pure helpers testable in Node,
 * plus the full browser UI rendered cleanly into #tracks-panel.
 */
(function (root) {
    'use strict';

    const Noms = root.Noms || (typeof require !== 'undefined' ? require('./noms.js') : null);
    const Botons = root.Botons || (typeof require !== 'undefined' ? require('./botons.js') : null);
    const DJSessio = root.DJSessio || (typeof require !== 'undefined' ? require('./dj-sessio.js') : null);
    const LlistesComunes = root.LlistesComunes || (typeof require !== 'undefined' ? require('./llistes-comunes.js') : null);
    const LlistaFitxer = root.LlistaFitxer || (typeof require !== 'undefined' ? require('./llista-fitxer.js') : null);
    const LlistaWeb = root.LlistaWeb || (typeof require !== 'undefined' ? require('./llista-web.js') : null);

    // ---------- Pure helpers (unit-tested in Node) ----------

    function esc(s) {
        return String(s ?? '').replace(/[&<>"']/g, ch => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[ch]);
    }

    function normalizeBaseUrl(raw) {
        const s = String(raw || '').trim().replace(/\/+$/, '');
        if (!s) return '';
        let u;
        try { u = new URL(s); } catch { return ''; }
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
        return u.origin + u.pathname.replace(/\/+$/, '');
    }

    function streamUrlWithToken(baseUrl, streamPath, token) {
        const base = normalizeBaseUrl(baseUrl);
        if (!base || !streamPath) return '';
        const p = streamPath.startsWith('/') ? streamPath : '/' + streamPath;
        const url = new URL(base + p);
        if (token) url.searchParams.set('token', token);
        return url.href;
    }

    function wsUrlFromBase(baseUrl, token) {
        const base = normalizeBaseUrl(baseUrl);
        if (!base) return '';
        const u = new URL(base + '/ws');
        u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
        if (token) u.searchParams.set('token', token);
        return u.href;
    }

    function extractPairingParams(searchStr) {
        const p = new URLSearchParams(String(searchStr || ''));
        const rawUrl = p.get('tracksUrl');
        const rawTok = p.get('tracksToken');
        if (!rawUrl && !rawTok) return null;
        return {
            url: rawUrl ? normalizeBaseUrl(rawUrl) : '',
            token: rawTok ? String(rawTok).trim() : '',
        };
    }

    function fmtSize(bytes) {
        const b = Math.max(0, Number(bytes) || 0);
        if (b >= 1e9) return (b / 1e9).toFixed(1) + ' GB';
        if (b >= 1e6) return (b / 1e6).toFixed(b >= 1e7 ? 0 : 1) + ' MB';
        if (b >= 1e3) return Math.round(b / 1e3) + ' KB';
        return b + ' B';
    }

    function fmtSpeed(bps) {
        const b = Math.max(0, Number(bps) || 0);
        if (b >= 1e6) return (b / 1e6).toFixed(1) + ' MB/s';
        if (b >= 1e3) return Math.round(b / 1e3) + ' KB/s';
        return b + ' B/s';
    }

    function fmtDur(sec) {
        const s = Math.max(0, Math.round(Number(sec) || 0));
        if (!s) return '';
        const m = Math.floor(s / 60);
        const r = s % 60;
        return m + ':' + String(r).padStart(2, '0');
    }

    /** El format d'una cançó, sencer: «FLAC», «MP3 · 320 kbps». */
    function etiquetaSo(item) {
        const ext = String(item.ext || (/\.([a-z0-9]{2,5})$/i.exec(item.filename || '') || [])[1] || 'audio').toUpperCase();
        if (item.lossless || /^(FLAC|WAV|AIFF?|APE|ALAC)$/.test(ext) || !(item.bitrate > 0)) return ext;
        return ext + ' · ' + (item.vbr ? '~' : '') + item.bitrate + ' kbps';
    }

    /** Un usuari de Soulseek; les fonts obertes porten una @ al davant. */
    const esSoulseek = x => Boolean(x && x.username && !/^@/.test(x.username));
    /** Dels resultats d'una cerca, els de Soulseek: és d'on es baixarà, i d'on es poden mirar les carpetes. */
    const nomesSoulseek = grups => (grups || []).map(g => {
        const peers = (g.peers && g.peers.length ? g.peers : [g.best]).filter(esSoulseek);
        return peers.length ? { ...g, best: esSoulseek(g.best) ? g.best : peers[0], peers, peerCount: peers.length } : null;
    }).filter(Boolean);
    const ES_SO = /\.(mp3|flac|m4a|aac|ogg|oga|opus|wav|aiff?|ape|wma|alac)$/i;
    /** La carpeta d'un camí de Soulseek: `@@abc\\Música\\Tema.mp3` → `@@abc\\Música`. */
    const carpetaDe = cami => String(cami || '').split('\\').slice(0, -1).join('\\');
    /**
     * Les carpetes que comparteix algú, que arriben totes seguides, com un arbre: camí → { cami, nom, dins, fitxers, total }.
     * `total` compta les cançons de dins de tot, i les carpetes que no en tenen cap no hi surten. L'arrel és ''.
     */
    function arbreCarpetes(dirs) {
        const arbre = new Map([['', { cami: '', nom: '', dins: [], fitxers: [], total: 0 }]]);
        const posa = cami => {
            if (!arbre.has(cami)) {
                const node = { cami, nom: cami.split('\\').pop(), dins: [], fitxers: [], total: 0 };
                arbre.set(cami, node);
                posa(carpetaDe(cami)).dins.push(node);
            }
            return arbre.get(cami);
        };
        for (const d of dirs || []) {
            const cami = String(d.name || '').replace(/\\+$/, ''), sons = (d.files || []).filter(f => ES_SO.test(f.filename || ''));
            if (!sons.length) continue;
            const node = posa(cami);
            node.fitxers.push(...sons);
            for (let c = cami; ; c = carpetaDe(c)) { arbre.get(c).total += sons.length; if (!c) break; }
        }
        const perNom = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
        for (const n of arbre.values()) { n.dins.sort((a, b) => perNom(a.nom, b.nom)); n.fitxers.sort((a, b) => perNom(a.filename, b.filename)); }
        return arbre;
    }

    /**
     * Llistes de Deezer: és pública, però només la dona com a programa (JSONP). Es fa córrer
     * dins d'un marc aïllat, sense origen: no pot tocar ni la pàgina ni el que hi ha desat.
     */
    function deezerAillat(cami) {
        return new Promise((ok, no) => {
            const marc = document.createElement('iframe');
            const acaba = (fn, x) => { clearTimeout(limit); removeEventListener('message', rep); marc.remove(); fn(x); };
            const rep = ev => {
                if (ev.source !== marc.contentWindow) return;
                if (ev.data && !ev.data.error && (Array.isArray(ev.data.data) || ev.data.id)) acaba(ok, ev.data); else acaba(no, new Error('Deezer'));
            };
            const limit = setTimeout(() => acaba(no, new Error('Deezer')), 9000);
            addEventListener('message', rep);
            marc.setAttribute('sandbox', 'allow-scripts');
            marc.referrerPolicy = 'no-referrer';
            marc.style.display = 'none';
            const sep = cami.includes('?') ? '&' : '?';
            marc.srcdoc = '<meta name="referrer" content="no-referrer"><script>function rep(d){parent.postMessage(d,"*")}<\/script>' +
                '<script src="' + esc('https://api.deezer.com/' + cami + sep + 'output=jsonp&callback=rep') + '"><\/script>';
            document.body.appendChild(marc);
        });
    }

    /** Catàleg públic d'Apple Music / iTunes (CORS obert, sense claus). */
    function itunesCors(cami) {
        if (typeof window === 'undefined' || !window.document || typeof fetch !== 'function') return Promise.reject(new Error('iTunes'));
        return fetch('https://itunes.apple.com/' + cami).then(r => {
            if (!r.ok) throw new Error('iTunes ' + r.status);
            return r.json();
        });
    }

    const portadaItunesGran = u => (/^https:/.test(String(u || '')) ? String(u).replace(/\/\d+x\d+bb\./, '/600x600bb.') : '');

    const APOSTROFS = /['’‘`´ʼ‛′＇]/g;
    const CONTRACCIONS_RE = /\b(?:(don|can|won|shan|ain|isn|aren|wasn|weren|hasn|haven|hadn|doesn|didn|wouldn|couldn|shouldn)\s+t|(i)\s+m|(it|that|what|there|here|where|who|how|he|she|let)\s+s|(you|we|they)\s+(re|ve|ll|d)|(i)\s+(ve|ll|d)|(y)\s+all)\b/g;

    /** Lletres planes en qualsevol alfabet: sense accents, ela geminada, sigles amb punts («R.E.M.» = «rem») ni lligadures («Il·lusió» = «illusio», «Röyksopp» = «royksopp»). */
    function plega(s) {
        return String(s || '')
            .replace(/(l)[·•∙⋅](l)/gi, '$1$2')
            .replace(/[ŀĿ]/g, 'l')
            .replace(/\b(?:(\p{L})\.){2,}(\p{L})?(?=$|[^\p{L}])/gu, m => m.replace(/\./g, ''))
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/ß/g, 'ss')
            .replace(/æ/g, 'ae')
            .replace(/œ/g, 'oe')
            .replace(/ø/g, 'o')
            .replace(/ł/g, 'l')
            .replace(/[đð]/g, 'd')
            .replace(/þ/g, 'th');
    }

    function uneixContraccions(s) {
        return s.replace(CONTRACCIONS_RE, (_, nt, im, s1, ywt, ywt2, i1, i2, ya) =>
            nt ? nt + 't' : im ? 'im' : s1 ? s1 + 's' : ywt ? ywt + ywt2 : i1 ? i1 + i2 : ya + 'all');
    }

    const senzill = s => plega(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

    /** El text en paraules planes: sense accents ni signes, i l'apòstrof no parteix («Don't» = «Dont» = «Don_t»). */
    function paraulesDe(s) {
        const pla = plega(String(s || '').replace(APOSTROFS, '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
        return pla ? uneixContraccions(pla).split(/\s+/).filter(Boolean) : [];
    }

    /** Totes les formes en què es pot haver escrit un títol o arxiu (amb apòstrof, sense, separat per espai/guió, «&» = «and», «AC/DC» = «acdc»). */
    function paraulesAmpliades(raw) {
        const s = String(raw || '');
        const out = new Set(paraulesDe(s));
        if (/[&+]/.test(s)) out.add('and');
        for (const m of s.matchAll(/\b(\p{L}{1,3})\/(\p{L}{1,3})\b/gu)) {
            for (const w of paraulesDe(m[1] + m[2])) out.add(w);
        }
        for (const m of s.matchAll(/(?:^|[^\p{L}\p{N}])(?:[ldcjnsmt]|qu)['’‘`´ʼ‛′＇](\p{L}{2,})/giu)) {
            for (const w of paraulesDe(m[1])) out.add(w);
        }
        const partit = plega(s.replace(APOSTROFS, ' ')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
        for (const m of partit.matchAll(/\b([ldcjnsmt]|qu)\s+(\p{L}{2,})\b/gu)) {
            out.add(m[1] + m[2]);
        }
        return [...out];
    }

    function textPerCerca(raw) {
        const s = String(raw || '');
        const unit = paraulesDe(s).join(' ');
        const partit = plega(s.replace(APOSTROFS, ' ')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
        const elisions = partit.replace(/\b([ldcjnsmt]|qu)\s+(\p{L}{2,})\b/gu, '$1$2');
        const extra = [...paraulesAmpliades(s)].join(' ');
        return [unit, partit, elisions, extra].filter(Boolean).join(' ');
    }

    /**
     * El títol sense els afegits que no canvien la cançó: «- Remastered 2011»,
     * «(2009 - Remaster)», «(Remasterizado)», «(feat. Algú)», «- Original Mix»,
     * «- Radio Edit», «- From "..."». Un remix o un directe sí que són una altra
     * cosa, i es queden.
     */
    const FEAT_PAREN_RE = /[([]\s*(?:(?:feat|ft|featuring|prod\.?(?:\s+by)?)\b\.?[^)\]]*|with\s+(?!(?:you|me|him|her|us|them|it|my|your|our|love|a\s|the\s)\b)[^)\]]+)[)\]]/gi;
    const FEAT_TAIL_RE = /(?:\s+[-–—/]\s+|\s+)(?:feat|ft|featuring|prod\.?\s+by)\b\.?\s+.*$/i;
    const REMASTER_PAREN_RE = /[([]\s*(?:(?:\d{4}|\d{1,3}(?:st|nd|rd|th)\s+anniversary)\s*[-–—/]?\s*)?(?:newly\s+|digital(?:ly)?\s+)?(?:remaster(?:ed|izado|izada|itzat|itzada|isation|ization)?|versio[n]?\s+remasterizada)(?:\s+(?:version|edition|\d{4}))?\s*(?:[-–—/]\s*(?:\d{4}|audio)\s*)?[)\]]/gi;
    const REMASTER_TAIL_RE = /\s+[-–—/]\s+(?:(?:\d{4}|\d{1,3}(?:st|nd|rd|th)\s+anniversary)\s*[-–—/]?\s*)?(?:newly\s+|digital(?:ly)?\s+)?(?:remaster(?:ed|izado|izada|itzat|itzada|isation|ization)?|versio[n]?\s+remasterizada)(?:\s+(?:version|edition|\d{4}))?(?:\s*[-–—/]\s*\d{4})?\s*$/i;
    const EDITION_PAREN_RE = /[([]\s*(?:(?:\d{4}|\d{1,3}(?:st|nd|rd|th)\s+anniversary)\s+)?(?:deluxe|expanded|special|collector'?s|anniversary|super\s+deluxe|limited|bonus\s+track|explicit|clean|official\s*(?:music\s*)?(?:audio|video|lyric\s*video|visualizer)|music\s*video|lyric\s*video|lyrics?|letra|visualizer|audio(?:\s+oficial)?|video\s+oficial|full\s+(?:video|audio)|clip\s+officiel|4k(?:\s+remaster)?|hd|hq|mv|flac|mp3|320(?:\s*kbps)?|v0|web|cd)(?:\s+(?:edition|version|release|issue|track))?\s*[)\]]/gi;
    const VERSION_PAREN_RE = /[([]\s*(?:original\s+(?:mix|version|edit|radio\s+edit)|album\s+version|single\s+(?:version|edit)|radio\s+(?:edit|mix|version)|main\s+version)\s*[)\]]/gi;
    const VERSION_TAIL_RE = /\s+[-–—|]\s+(?:original\s+(?:mix|version|edit|radio\s+edit)|album\s+version|single\s+(?:version|edit)|radio\s+(?:edit|mix|version)|main\s+version|explicit(?:\s+version)?|clean(?:\s+version)?|bonus\s+track|official\s*(?:music\s*)?(?:video|audio|lyric\s*video|visualizer)|video\s+oficial|lyric\s*video|lyrics?|visualizer)\s*$/i;
    const FROM_PAREN_RE = /[([]\s*from\s+(?:the\s+(?:motion\s+picture|original\s+soundtrack|series|film)\b[^)\]]*|["'«][^)\]]+)[)\]]/gi;
    const FROM_TAIL_RE = /\s+[-–—]\s+from\s+(?:the\s+(?:motion\s+picture|original\s+soundtrack|series|film)\b.*|["'«].*)$/i;

    function senseAfegits(s) {
        let cur = String(s || '').trim();
        for (let i = 0; i < 5 && cur; i++) {
            const next = cur
                .replace(FEAT_PAREN_RE, ' ')
                .replace(REMASTER_PAREN_RE, ' ')
                .replace(EDITION_PAREN_RE, ' ')
                .replace(VERSION_PAREN_RE, ' ')
                .replace(FROM_PAREN_RE, ' ')
                .replace(FEAT_TAIL_RE, ' ')
                .replace(REMASTER_TAIL_RE, ' ')
                .replace(VERSION_TAIL_RE, ' ')
                .replace(FROM_TAIL_RE, ' ')
                .replace(/\s+/g, ' ')
                .trim();
            if (next === cur) break;
            cur = next;
        }
        return cur;
    }

    /**
     * De tot el que torna Deezer, el que té totes les paraules; primer el que es diu igual.
     * D'un àlbum també compta l'artista. Sense repetits, senzills ni llistes gairebé buides.
     */
    function triaLlistes(data, query, album = false) {
        const q = paraulesDe(query).join(' '), paraules = paraulesDe(senseAfegits(query) || query), vistes = new Set();
        const te = (text, p) => (' ' + text + ' ').includes(' ' + p + ' ');
        const totes = (text, ps) => ps.every(p => te(text, p));
        const punts = x => (x.nom === q ? 3
            : album && totes(q, (x.nom + ' ' + x.de).split(' ').filter(Boolean)) ? 3   // «títol artista»
            : album && x.de === q ? 3 : x.nom.startsWith(q) ? 1 : 0);   // igual que el títol: mana l'ordre de Deezer
        return (data || []).filter(Boolean).map(x => {
            const qui = String((album ? x.artist && x.artist.name : x.user && x.user.name) || ''), cover = (album ? x.cover_medium : x.picture_medium) || '';
            return { id: Number(x.id), clau: (album ? 'a' : 'l') + Number(x.id), type: album ? 'album' : 'playlist', name: String(x.title || '').trim(),
                nom: paraulesDe(x.title).join(' '), qui, de: paraulesDe(qui).join(' '),
                cerca: paraulesAmpliades(album ? (x.title || '') + ' ' + qui : x.title).join(' '),
                total: x.record_type === 'single' ? 0 : Number(x.nb_tracks) || 0, cover: /^https:/.test(cover) ? cover : '' };
        })
            .filter(x => Number.isSafeInteger(x.id) && x.id > 0 && x.total > 2 && paraules.length > 0 && totes(x.cerca, paraules))
            // Els àlbums ja venen per importància; de llistes amb el mateix nom, la més plena
            .sort((a, b) => punts(b) - punts(a) || (album ? 0 : Math.min(b.total, 100) - Math.min(a.total, 100)))
            .filter(x => { const k = x.nom + '|' + (album ? x.de : x.total); return !vistes.has(k) && vistes.add(k); })
            .slice(0, 12);
    }

    /** S'ha escrit el nom d'un disc o d'una llista, i no només el d'un artista? */
    function buscaDisc(llistes, query) {
        const ps = paraulesDe(query), q = ps.join(' ');
        if (!q || llistes.some(x => x.type === 'album' && x.de === q)) return false;
        return llistes.some(x => {
            if (x.nom === q) return true;
            const nom = (x.nom || '').split(' '), de = (x.de || '').split(' ');
            return x.type === 'album' && Boolean(x.nom) && nom.every(p => ps.includes(p)) && ps.every(p => nom.includes(p) || de.includes(p));
        });
    }

    /**
     * Les carpetes d'on surten les cançons trobades, si en duen tres o més. Primer, les que es diuen com
     * el que s'ha buscat; després, sense cua, més plenes i sense pèrdua.
     */
    /** El nom d'una carpeta de Soulseek. «CD 2» tot sol no diu de quin disc és. */
    function nomCarpeta(cami) {
        const nom = String(cami || '').split('\\').filter(y => y && !/^@@/.test(y)).slice(-2);
        const surt = nom.length > 1 && /^(cd|dis[ck]o?|vol(umen?)?)[\s._-]*\d+$/i.test(nom[1]) ? nom.join(' › ') : nom.at(-1) || '';
        return (/\s/.test(surt) ? surt : surt.replace(/_+/g, ' ')).trim();
    }

    function triaCarpetes(grups, query) {
        const ps = paraulesDe(query), m = new Map();
        for (const g of grups || []) for (const p of g.peers || [g.best]) {
            const cami = carpetaDe(p.filename);
            if (!cami || !p.username) continue;
            const k = p.username + '|' + cami, x = m.get(k) || { username: p.username, cami, fitxers: [], mostra: p };
            x.fitxers.push(p);
            m.set(k, x);
        }
        return [...m.values()].filter(x => x.fitxers.length >= 3).map(x => {
            const trams = x.cami.split('\\').filter(y => y && !/^@@/.test(y)), nom = trams.slice(-2), text = paraulesDe(nom.join(' '));
            return { ...x, titol: nomCarpeta(x.cami) || x.cami, punts: ps.filter(p => text.includes(p)).length, lliure: Boolean(x.mostra.slotFree) && !(x.mostra.queueLen > 0) };
        }).sort((a, b) => b.punts - a.punts || b.lliure - a.lliure || Math.min(b.fitxers.length, 10) - Math.min(a.fitxers.length, 10)
            || Boolean(b.mostra.lossless) - Boolean(a.mostra.lossless) || (b.mostra.avgSpeed || 0) - (a.mostra.avgSpeed || 0));
    }

    /** Àlbums del catàleg d'Apple Music / iTunes amb el mateix filtre de precisió que Deezer. */
    function triaAlbumsItunes(results, query) {
        const q = paraulesDe(query).join(' '), paraules = paraulesDe(senseAfegits(query) || query), vistes = new Set();
        const te = (text, p) => (' ' + text + ' ').includes(' ' + p + ' ');
        const totes = (text, ps) => ps.every(p => te(text, p));
        const punts = x => (x.nom === q ? 3
            : totes(q, (x.nom + ' ' + x.de).split(' ').filter(Boolean)) ? 3
            : x.de === q ? 3 : x.nom.startsWith(q) ? 1 : 0);
        return (results || []).filter(Boolean).map(x => {
            const id = Number(x.collectionId);
            const title = String(x.collectionName || '').replace(/\s*-\s*(?:Single|EP)$/i, '').trim();
            const qui = String(x.artistName || '').trim();
            const esSingle = /\bSingle$/i.test(String(x.collectionName || ''));
            return {
                id,
                clau: 'ia' + id,
                font: 'Apple Music',
                type: 'album',
                name: title,
                nom: paraulesDe(title).join(' '),
                qui,
                de: paraulesDe(qui).join(' '),
                cerca: paraulesAmpliades(title + ' ' + qui).join(' '),
                total: esSingle ? 0 : Number(x.trackCount) || 0,
                cover: portadaItunesGran(x.artworkUrl100),
            };
        })
            .filter(x => Number.isSafeInteger(x.id) && x.id > 0 && x.total > 2 && paraules.length > 0 && totes(x.cerca, paraules))
            .sort((a, b) => punts(b) - punts(a))
            .filter(x => { const k = x.nom + '|' + x.de; return !vistes.has(k) && vistes.add(k); })
            .slice(0, 10);
    }

    // ---------- Portades ----------
    // La de cada cançó baixada es desa aquí, i així també surt sense connexió.
    const MEM_PORTADES = 'radio-portades';
    const senseCua = s => String(s || '').replace(/\s*[([].*$/, '').trim();

    /** La portada del primer resultat que és aquesta cançó: el títol i l'artista han de ser al text. */
    function triaPortada(data, text) {
        const disponibles = new Set(paraulesAmpliades(text));
        const hiEs = s => { const ps = paraulesDe(s); return ps.length > 0 && ps.every(p => disponibles.has(p)); };
        const x = (data || []).find(y => y && y.album && /^https:/.test(y.album.cover_big || '') &&
            hiEs(senseCua(senseAfegits(y.title) || y.title).replace(/\s+-\s.*$/, '')) && hiEs(y.artist && y.artist.name));
        return x ? x.album.cover_big : '';
    }

    function triaPortadaItunes(results, text) {
        const disponibles = new Set(paraulesAmpliades(text));
        const hiEs = s => { const ps = paraulesDe(s); return ps.length > 0 && ps.every(p => disponibles.has(p)); };
        const x = (results || []).find(y => y && /^https:/.test(y.artworkUrl100 || '') &&
            hiEs(senseCua(senseAfegits(y.trackName) || y.trackName).replace(/\s+-\s.*$/, '')) && hiEs(y.artistName));
        return x ? portadaItunesGran(x.artworkUrl100) : '';
    }

    async function desaPortada(url) {
        if (typeof caches === 'undefined' || !/^https?:/.test(url)) return;
        const c = await caches.open(MEM_PORTADES);
        if (await c.match(url)) return;
        const r = await fetch(url);
        if (!r.ok) throw new Error('portada ' + r.status);
        await c.put(url, r);
    }

    /** Una imatge de disc fa de vegades uns quants megues, i aquí es veu petita. */
    async function redueix(blob, costat = 600) {
        if (typeof createImageBitmap === 'undefined' || typeof OffscreenCanvas === 'undefined' || blob.size < 60000) return blob;
        try {
            const m = await createImageBitmap(blob), k = Math.min(1, costat / Math.max(m.width, m.height)), c = new OffscreenCanvas(Math.max(1, Math.round(m.width * k)), Math.max(1, Math.round(m.height * k)));
            c.getContext('2d').drawImage(m, 0, 0, c.width, c.height); m.close();
            const p = await c.convertToBlob({ type: 'image/jpeg', quality: .86 });
            return p.size < blob.size ? p : blob;
        } catch { return blob; }
    }

    /** La còpia desada, com a adreça per a un <img>; '' si no hi és. */
    async function portadaDesada(url) {
        try {
            const r = await (await caches.open(MEM_PORTADES)).match(url);
            return r ? URL.createObjectURL(await r.blob()) : '';
        } catch { return ''; }
    }

    function formatBadge(item) {
        if (!item) return '';
        const ext = String(item.ext || '').toUpperCase();
        if (item.lossless || ext === 'FLAC' || ext === 'WAV' || ext === 'AIFF') {
            return ext || 'FLAC';
        }
        if (item.bitrate > 0) return (item.vbr ? '~' : '') + item.bitrate + 'k';
        return ext || 'AUDIO';
    }

    /**
     * Validates Soulseek login / signup form (pure helper, unit-tested).
     * Soulseek registers a new account automatically on first LOGIN if username is free.
     */
    function validateAuthForm({ username, password, confirmPassword, hasSavedPassword, isSignup }) {
        const u = String(username || '').trim();
        const p = String(password || '');
        const c = String(confirmPassword || '');
        if (!u) return 'MISSING_USER';
        if (isSignup) {
            if (p.length < 1) return 'MISSING_PASS';
            if (p !== c) return 'PASS_MISMATCH';
        } else if (!p && !hasSavedPassword) {
            return 'MISSING_PASS';
        }
        return null;
    }

    /** Generates a clean, friendly, collision-resistant starter username. */
    function suggestUsername(rng = Math.random) {
        const words = ['vinyl', 'groove', 'synth', 'pulse', 'wave', 'echo', 'bass', 'sound', 'beat', 'melody'];
        const w = words[Math.floor(rng() * words.length) % words.length];
        const num = Math.floor(100 + rng() * 8999);
        return 'donut_' + w + num;
    }

    const platformOf = nav => (/Android/i.test(nav.userAgent) ? 'android'
        : /Mac/i.test(nav.platform || nav.userAgent) && !(nav.maxTouchPoints > 1) ? 'mac' : /Windows/i.test(nav.userAgent) ? 'windows' : 'altres');

    /** Els botons de qui obre Spoty des d'un navegador, que no té motor: cap a l'app. */
    function bridgeButtons(platform) {
        const obre = { id: 'obre-mac', text: 'openMacBtn', ico: '💻', led: 'led-or encen', href: 'donutradio://obre' };
        const mac = { id: 'baixa-mac', text: 'downloadMacBtn', ico: '⬇️', led: 'led-blau', href: 'https://github.com/mr-d0nuT/radio/releases/download/mac-v1.12/Radio-Mac.zip' };
        const apk = { id: 'baixa-apk', text: 'downloadApkBtn', ico: '📱', led: 'led-verd', href: 'https://github.com/mr-d0nuT/radio/releases/latest/download/radio.apk' };
        const pc = { id: 'baixa-pc', text: 'downloadPcBtn', ico: '💻', led: 'led-or encen', href: 'https://github.com/mr-d0nuT/radio/releases/download/win-v1.0/Radio-Windows.zip' };
        return platform === 'windows' ? [pc] : platform === 'mac' ? [obre, mac] : platform === 'android' ? [apk] : [mac, apk];
    }

    function isEngineUnreachableError(msg) {
        return /(load failed|failed to fetch|networkerror)/i.test(String(msg || ''));
    }

    /** El motor hi és, però des d'aquesta xarxa no arriba a Soulseek: passa a moltes wifis d'empresa. */
    function esXarxaTancada(msg) {
        return /(ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|E(NET|HOST)UNREACH|connection (timeout|closed|reset|refused)|failed to connect|unable to resolve host|connect timed out)/i.test(String(msg || ''));
    }

    function friendlyAuthError(msg, isSignup, t) {
        const s = String(msg || '');
        if (isEngineUnreachableError(s)) {
            return t.errEngineOffline || s;
        }
        if (esXarxaTancada(s)) return t.errXarxa || s;
        if (/INVALIDPASS/i.test(s)) {
            return isSignup ? t.errUserTaken : t.errBadPass;
        }
        if (s === 'MISSING_USER') return t.errMissingUser;
        if (s === 'MISSING_PASS') return t.errMissingPass;
        if (s === 'PASS_MISMATCH') return t.errPassMismatch;
        return s;
    }

    const TRACKS_I18N = {
        ca: {
            novaLlista: 'Crear una llista', novaNom: 'Nom de la llista', novaCrea: 'Crear', novaBuida: 'Mantén premuda una cançó i arrossega-la fins aquí.', triaFoto: 'Triar una imatge', fotoNo: 'Aquesta imatge no s\'ha pogut obrir. Prova-ho amb una altra.', noDesa: 'No s\'ha pogut desar: no queda espai.',
            copiaEnllac: 'Copiar o exportar la llista',
            triaMarca: 'Marcar o desmarcar', triaSencera: 'Afegir-la sencera · {n}', triaUnes: 'Afegir {n} cançons', triaDesa: 'Desar · {n}', triaEdita: 'Triar què se\'n veu', carpetaPosada: 'Carpeta afegida a la Biblioteca', carpetaCap: 'Buida: s\'hi ha tret tot. Amb el llapis tornes a triar què se\'n veu.',
            opcions: 'Més opcions', opTreu: 'Treure o esborrar', canviaTitol: 'Canviar el títol', titolNou: 'Títol de la cançó', treuDeLlista: 'Treure de la llista', treuLlista: 'Treure la llista, sense esborrar res', treuBib: 'Treure de la Biblioteca, sense esborrar res', treta: 'Fora de la Biblioteca. El fitxer és on era.',
            baixTreu: 'Treure només de Descàrregues', baixTot: 'Esborrar també de la Biblioteca i del disc · {n}',
            esbSoltes: 'Esborrar les {n} cançons soltes', esbSoltes1: 'Esborrar la cançó solta', esbCors: 'N\'hi ha {n} amb ♥.',
            esbCanco: 'Esborrar el fitxer', esbLlista: 'Esborrar la llista i {n} fitxers', esbCarpeta: 'Esborrar-ne {n} fitxers', esbAvis: 'S\'esborraran {n} fitxers d\'aquest dispositiu, i no es podran recuperar.', esbAvis1: 'El fitxer s\'esborrarà d\'aquest dispositiu, i no es podrà recuperar.', esbPaperera: 'Aniran a la Paperera {n} fitxers.', esbPaperera1: 'El fitxer anirà a la Paperera.',
            copiaUrl: 'Copiar la URL al porta-retalls', copiaCsv: 'Exportar la llista en CSV', csvFet: 'Llista exportada', csvNo: 'No s\'ha pogut desar el fitxer.', csvApp: 'Per desar fitxers cal l\'app 1.8: actualitza-la.', canviaLlista: 'Canviar el nom i la imatge',
            muda: 'Moure la Biblioteca a una altra carpeta', mudaAra: 'Ara és a {on}', mudaVa: 'Movent la Biblioteca a «{on}»', mudaFet: 'La Biblioteca ara és a «{on}».', mudaQueden: 'A «{de}» hi queden {n} arxius que no eren de la Biblioteca.', mudaMateixa: 'La Biblioteca ja és en aquesta carpeta.', mudaNo: 'En aquesta carpeta no s\'hi pot posar la Biblioteca. Tria\'n una altra.', mudaEspai: 'No hi cap: calen {cal} i n\'hi ha {hiHa} de lliures. No s\'ha mogut res.', mudaMig: '{n} cançons no s\'han pogut moure. Continuen on eren i sonen igual: torna-hi quan vulguis.', mudaError: 'No s\'ha pogut obrir el selector de carpetes.',
            esperaXarxa: 'Esperant Soulseek: continuarà sola',
            carpetaTria: 'Afegir carpeta o cançons a la Biblioteca', carpetaBuida: 'En aquesta carpeta no hi ha cap cançó.', carpetaError: 'No s\'ha pogut llegir aquesta carpeta.', carpetaVella: 'Tens dues Ràdio obertes. Tanca-les totes dues i obre només la més nova.', carpetaNom: 'La meva carpeta', carpetaObre: 'Toca per obrir la carpeta', carpetaCor: 'Les cançons d\'una carpeta no es poden desar a preferides.', enllacCopiat: 'Enllaç copiat', enllacFalta: 'D\'aquesta llista no se\'n va desar l\'enllaç. Enganxa\'l un cop al cercador i ja el recordaré.',
            tab: 'Spotyseek', searchPh: 'Cançó, àlbum, llista o enllaç', cercaTitol: 'Què vols escoltar?', cercaCanco: 'Cançó, àlbum o artista', cercaEnllac: 'Enllaç de Spotify, Beatport, Deezer… o qualsevol web amb una llista', cercaLlista: 'Nom d\'una llista', cercaFitxer: 'Un fitxer de llista',
            autoDJ: 'Porta-ho al DJ i comença la sessió en AUTO',
            webLlegint: 'Buscant cançons a la pàgina…', webRes: 'En aquesta pàgina no hi he trobat cap llista de cançons amb artista i títol.', webTancada: 'Aquesta web no deixa que cap app la llegeixi.', webNo: 'No s\'ha pogut obrir la pàgina. Comprova l\'adreça.', webApp: 'Per llegir qualsevol web cal l\'última versió de l\'app.',
            bpVia: 'trobada a Deezer', bpTitol: 'Aquesta no l\'he trobada sol: me la pots enganxar', bpPas1: 'Obre la llista amb el botó blau.', bpTecles: 'Allà, prem {a} i després {c}: selecciona-ho tot i copia.', bpDits: 'Allà, mantén el dit sobre un text, tria «Selecciona-ho tot» i «Copia».', bpPas3: 'Torna aquí i prem «Enganxa-la».', bpObre: 'Obre a Beatport', bpEnganxa: 'Enganxa-la', bpNo: 'En el que has copiat no hi ha cap cançó. A la pàgina de Beatport, selecciona-ho tot i copia-ho.', bpMa: 'El navegador no m\'hi deixa entrar: enganxa-ho tu al quadre de cerca.',
            enllacLlegint: 'Llegint l\'enllaç…', enllacNo: 'Aquest enllaç no és d\'una cançó, un àlbum ni una llista compatible (Spotify, Deezer, Apple Music, Bandcamp, MusicBrainz, YouTube, SoundCloud o Beatport).', enllacCancoNo: 'No s\'ha pogut llegir la cançó de l\'enllaç. Escriu-ne el nom i l\'artista.',
            fitxerNo: 'En aquest fitxer no hi ha cap llista de cançons. Serveixen els CSV, M3U, PLS, XSPF, JSON i els textos amb «Artista - Títol» a cada línia.', fitxerEnllacos: 'Aquest fitxer només té enllaços, sense el nom de cap cançó. Carrega el CSV de la llista.',
            enllacAfegeix: 'Afegir a la Biblioteca', enllacN: '{n} cançons', enllacN1: '1 cançó', triaUnes1: 'Afegir 1 cançó', esbLlista1: 'Esborrar la llista i el seu fitxer', esbCarpeta1: 'Esborrar-ne el fitxer', enllacMes: 'i {n} més', llistaNo: 'No s\'ha pogut llegir aquesta llista.', mesLlistes: 'llistes', mesAlbums: 'àlbums', etLlista: 'Llista', etAlbum: 'Àlbum', etCanco: 'Cançó', deQui: 'de {qui}',
            spPlayOrder: '▶ En ordre', spPlayShuffle: '🔀 Aleatori',
            spDownloadAll: '⬇ Baixar llista', spDownloadingAll: 'Baixant llista…',
            spNext: 'Següent', spStop: 'Aturar',
            spQueue: 'Cua',
            searchBtn: 'Cercar', subSearch: 'Cerca', subTransfers: 'Descàrregues',
            subFavs: 'Preferides', noFavs: 'Encara no tens res amb el cor. Fes sonar una cançó i toca el cor de baix, o el d\'una cançó o llista de la Biblioteca.', favCancons: 'Cançons preferides', favTreu: 'Treure de preferides', favPosa: 'Afegir a preferides', favObre: 'Veure-la a la Biblioteca',
            subLibrary: 'Biblioteca', subCommunity: 'Comunitat', subSettings: 'Ajustos',
            all: 'Tot', lossless: 'FLAC', freeSlot: 'Slot lliure', peers: 'fonts',
            play: 'Reproduir', grab: 'Baixar', veureCarpeta: 'Obrir la carpeta de {u}', baixaCarpeta: 'Baixar la carpeta', blocD: 'Discos i llistes', blocC: 'Carpetes', blocS: 'Cançons', mesCarpetes: 'carpetes', carpetaGran: 'Són {n} ({mida}). Torna a tocar per baixar-les.', carregaCarpetes: 'Obrint les carpetes de {u}…', senseCarpetes: 'Aquest usuari no comparteix cap cançó.', errCarpetes: 'Ara no s\'arriba a {u}: potser ha tancat Soulseek o en comparteix moltes.', reprova: 'Torna-ho a provar', tornaCerca: 'Tornar a la cerca', senseCua: 'Sense cua', ambCua: 'Cua: {n}', ambCua0: 'Cua', nCanc: '{n} cançons', nCanc1: '1 cançó', mesCancons: 'Mostrar-ne més · {n}', jaHiSon: 'Aquesta carpeta ja la tens sencera.',
            cancel: 'Cancel·lar', del: 'Esborrar', treu: 'Eliminar', llistaTorna: 'Tornar a provar ara les que falten', llistaSola: 'es tornarà a provar sola', connect: 'Connectar', disconnect: 'Desconnectar',
            save: 'Desar', connected: 'Connectat', connecting: 'Connectant…', offline: 'Desconnectat', entrant: 'Entrant com a {u}…', entrantLent: 'No hi ha manera de connectar encara. Ho torno a provar sol.', altreCompte: 'Fer servir un altre compte',
            engineOffline: 'Connecta el teu motor Tracks (Soulseek P2P) per cercar, baixar i reproduir música amb equalitzador i altaveus de casa.',
            engineUrl: 'URL del motor', apiToken: 'API Token', slskUser: 'Usuari Soulseek',
            slskPass: 'Contrasenya Soulseek', downloadDir: 'Carpeta de descàrregues',
            sharedDirs: 'Carpetes compartides (una per línia)',
            advanced: 'Opcions avançades',
            loginTitle: 'Entra amb el teu compte de Soulseek',
            loginHint: 'Només cal usuari i contrasenya. La carpeta de descàrregues ja ve configurada.',
            modeLogin: 'Iniciar sessió', modeSignup: 'Crear compte',
            slskPass2: 'Repeteix la contrasenya',
            signupBtn: 'Crear compte i entrar',
            signupHint: 'Sense email ni confirmació: Soulseek registra el teu usuari a l\'instant si està lliure.',
            errMissingUser: 'Escriu un nom d\'usuari.',
            errMissingPass: 'Escriu una contrasenya.',
            errPassMismatch: 'Les dues contrasenyes no coincideixen.',
            errUserTaken: 'Aquest usuari ja existeix (o la contrasenya no coincideix). Prova un altre nom.',
            errBadPass: 'Usuari o contrasenya incorrectes.',
            errXarxa: 'Des d\'aquesta xarxa no s\'arriba a Soulseek. A les wifis d\'empresa sol estar tallat: prova-ho amb les dades del mòbil o amb una altra wifi, i hi entrarà sol. La teva Biblioteca sona igualment.',
            errEngineOffline: 'Un navegador no pot fer de motor de Spoty. L\'app sí: el porta a dins, al Mac, a Windows i a Android. Obre-la i ja està.',
            openMacBtn: 'Obrir l\'app Ràdio',
            downloadMacBtn: 'Baixar l\'app per a Mac',
            downloadPcBtn: 'Baixar l\'app per a Windows',
            downloadApkBtn: 'Baixar radio.apk (Android)',
            heroTitle: 'La teva música, sense anuncis ni límits',
            heroPerk1: 'Cerca qualsevol tema (FLAC / MP3)',
            heroPerk2: 'Enganxa playlists de Spotify',
            heroPerk3: 'Sona a l\'instant mentre baixa',
            heroFreeBadge: 'Gratis · Sense email · Sense confirmació',
            suggestBtn: 'Suggerir',
            haveAccount: 'Ja tinc compte',
            newAccount: 'Crear compte',
            signupCta: 'Crear compte i començar',
            loginCta: 'Entrar',
            welcomeToast: 'Tot llest! Cerca un tema o enganxa un link de Spotify.',
            starterHint: 'Prova ara mateix:',
            sharingOk: 'Compartint {n} tracks',
            sharingZero: '0 tracks compartits · alguns usuaris bloquegen qui no comparteix res',
            shareMusicBtn: 'Compartir ~/Music',
            autoShareNote: 'Cada track que baixes es comparteix automàticament amb la xarxa.',
            rescan: 'Reescanejar', autoFallback: 'Canviar de font automàticament si falla',
            noResults: 'Encara no hi ha resultats. Escriu una cerca a dalt.',
            searching: 'Cercant a Soulseek…',
            errorCerca: 'No s’han pogut llegir els resultats. Torna a prémer Retorn.', senseCancons: 'No s’ha trobat cap cançó.',
            noFilterMatches: 'Cap resultat amb aquest filtre.',
            showAll: 'Mostrar tot',
            inLibrary: 'Biblioteca',
            playingNow: 'Sonant',
            switchingSource: 'Provant una altra font…',
            seekWait: 'Encara s\'està baixant: podràs avançar quan hi sigui sencera.', playFail: 'No s\'ha pogut reproduir. La cançó continua a la Biblioteca.',
            fileMissing: 'Aquest arxiu ja no és al disc. Cercant una altra font…',
            trackUnavailable: 'No s\'ha pogut reproduir aquest tema. Prova una altra font.',
            unplayableFmt: 'Format no compatible',
            tapRetry: 'Toca per tornar-ho a provar', spMissing: 'No trobada',
            noTransfers: 'Cap transferència activa.', noLibrary: 'Encara no tens tracks baixats.',
            pause: 'Pausa', resume: 'Continuar', sure: 'Toca un altre cop per esborrar',
            libLoose: 'Cançons soltes', libTreu: 'Deixa-la anar aquí per treure-la de la llista', libOf: '{n} de {total} baixades',
           
            libShared: 'També en una altra llista: {n}.', esbSurt: 'Sortirà de totes les llistes on sigui.', libQueda: '{n} també són en una altra llista: es queden.', libQueda1: 'Una també és en una altra llista: es queda.', libDelFail: 'No s\'han pogut esborrar: {n}',
            rooms: 'Salas', join: 'Entrar', leave: 'Sortir', send: 'Enviar',
            friends: 'Amics', wishlist: 'Wishlist', addWish: 'Afegir a Wishlist',
            pm: 'Missatges privats',
            queued: 'A la cua', downloading: 'Baixant', completed: 'Completat', failed: 'Error', cancelled: 'Cancel·lat',
        },
        es: {
            novaLlista: 'Crear una lista', novaNom: 'Nombre de la lista', novaCrea: 'Crear', novaBuida: 'Mantén pulsada una canción y arrástrala hasta aquí.', triaFoto: 'Elegir una imagen', fotoNo: 'No se ha podido abrir esta imagen. Prueba con otra.', noDesa: 'No se ha podido guardar: no queda espacio.',
            copiaEnllac: 'Copiar o exportar la lista',
            triaMarca: 'Marcar o desmarcar', triaSencera: 'Añadirla entera · {n}', triaUnes: 'Añadir {n} canciones', triaDesa: 'Guardar · {n}', triaEdita: 'Elegir qué se ve', carpetaPosada: 'Carpeta añadida a la Biblioteca', carpetaCap: 'Vacía: se ha quitado todo. Con el lápiz vuelves a elegir qué se ve.',
            opcions: 'Más opciones', opTreu: 'Quitar o borrar', canviaTitol: 'Cambiar el título', titolNou: 'Título de la canción', treuDeLlista: 'Quitar de la lista', treuLlista: 'Quitar la lista, sin borrar nada', treuBib: 'Quitar de la Biblioteca, sin borrar nada', treta: 'Fuera de la Biblioteca. El archivo sigue donde estaba.',
            baixTreu: 'Quitar solo de Descargas', baixTot: 'Borrar también de la Biblioteca y del disco · {n}',
            esbSoltes: 'Borrar las {n} canciones sueltas', esbSoltes1: 'Borrar la canción suelta', esbCors: 'Hay {n} con ♥.',
            esbCanco: 'Borrar el archivo', esbLlista: 'Borrar la lista y {n} archivos', esbCarpeta: 'Borrar sus {n} archivos', esbAvis: 'Se borrarán {n} archivos de este dispositivo, y no se podrán recuperar.', esbAvis1: 'El archivo se borrará de este dispositivo, y no se podrá recuperar.', esbPaperera: 'Irán a la Papelera {n} archivos.', esbPaperera1: 'El archivo irá a la Papelera.',
            copiaUrl: 'Copiar la URL al portapapeles', copiaCsv: 'Exportar la lista en CSV', csvFet: 'Lista exportada', csvNo: 'No se ha podido guardar el archivo.', csvApp: 'Para guardar archivos hace falta la app 1.8: actualízala.', canviaLlista: 'Cambiar el nombre y la imagen',
            muda: 'Mover la Biblioteca a otra carpeta', mudaAra: 'Ahora está en {on}', mudaVa: 'Moviendo la Biblioteca a «{on}»', mudaFet: 'La Biblioteca ahora está en «{on}».', mudaQueden: 'En «{de}» quedan {n} archivos que no eran de la Biblioteca.', mudaMateixa: 'La Biblioteca ya está en esta carpeta.', mudaNo: 'En esta carpeta no se puede poner la Biblioteca. Elige otra.', mudaEspai: 'No cabe: hacen falta {cal} y hay {hiHa} libres. No se ha movido nada.', mudaMig: '{n} canciones no se han podido mover. Siguen donde estaban y suenan igual: repítelo cuando quieras.', mudaError: 'No se ha podido abrir el selector de carpetas.',
            esperaXarxa: 'Esperando a Soulseek: seguirá sola',
            carpetaTria: 'Añadir carpeta o canciones a la Biblioteca', carpetaBuida: 'En esta carpeta no hay ninguna canción.', carpetaError: 'No se ha podido leer esta carpeta.', carpetaVella: 'Tienes dos Ràdio abiertas. Cierra las dos y abre solo la más nueva.', carpetaNom: 'Mi carpeta', carpetaObre: 'Toca para abrir la carpeta', carpetaCor: 'Las canciones de una carpeta no se pueden guardar en favoritas.', enllacCopiat: 'Enlace copiado', enllacFalta: 'De esta lista no se guardó el enlace. Pégalo una vez en el buscador y ya lo recordaré.',
            tab: 'Spotyseek', searchPh: 'Canción, álbum, lista o enlace', cercaTitol: '¿Qué quieres escuchar?', cercaCanco: 'Canción, álbum o artista', cercaEnllac: 'Enlace de Spotify, Beatport, Deezer… o cualquier web con una lista', cercaLlista: 'Nombre de una lista', cercaFitxer: 'Un archivo de lista',
            autoDJ: 'Llévalo al DJ y empieza la sesión en AUTO',
            webLlegint: 'Buscando canciones en la página…', webRes: 'En esta página no he encontrado ninguna lista de canciones con artista y título.', webTancada: 'Esta web no deja que ninguna app la lea.', webNo: 'No se ha podido abrir la página. Comprueba la dirección.', webApp: 'Para leer cualquier web hace falta la última versión de la app.',
            bpVia: 'encontrada en Deezer', bpTitol: 'Esta no la he encontrado solo: me la puedes pegar', bpPas1: 'Abre la lista con el botón azul.', bpTecles: 'Allí, pulsa {a} y luego {c}: seleccionar todo y copiar.', bpDits: 'Allí, mantén el dedo sobre un texto y elige «Seleccionar todo» y «Copiar».', bpPas3: 'Vuelve aquí y pulsa «Pégala».', bpObre: 'Abrir en Beatport', bpEnganxa: 'Pégala', bpNo: 'En lo que has copiado no hay ninguna canción. En la página de Beatport, selecciónalo todo y cópialo.', bpMa: 'El navegador no me deja leer lo copiado: pégalo tú en el cuadro de búsqueda.',
            enllacLlegint: 'Leyendo el enlace…', enllacNo: 'Este enlace no es de una canción, un álbum ni una lista compatible (Spotify, Deezer, Apple Music, Bandcamp, MusicBrainz, YouTube, SoundCloud o Beatport).', enllacCancoNo: 'No se ha podido leer la canción del enlace. Escribe su nombre y el artista.',
            fitxerNo: 'En este archivo no hay ninguna lista de canciones. Sirven los CSV, M3U, PLS, XSPF, JSON y los textos con «Artista - Título» en cada línea.', fitxerEnllacos: 'Este archivo solo tiene enlaces, sin el nombre de ninguna canción. Carga el CSV de la lista.',
            enllacAfegeix: 'Añadir a la Biblioteca', enllacN: '{n} canciones', enllacN1: '1 canción', triaUnes1: 'Añadir 1 canción', esbLlista1: 'Borrar la lista y su archivo', esbCarpeta1: 'Borrar su archivo', enllacMes: 'y {n} más', llistaNo: 'No se ha podido leer esta lista.', mesLlistes: 'listas', mesAlbums: 'álbumes', etLlista: 'Lista', etAlbum: 'Álbum', etCanco: 'Canción', deQui: 'de {qui}',
            spPlayOrder: '▶ En orden', spPlayShuffle: '🔀 Aleatorio',
            spDownloadAll: '⬇ Bajar lista', spDownloadingAll: 'Bajando lista…',
            spNext: 'Siguiente', spStop: 'Parar',
            spQueue: 'Cola',
            searchBtn: 'Buscar', subSearch: 'Buscar', subTransfers: 'Transferencias',
            subFavs: 'Favoritas', noFavs: 'Aún no tienes nada con el corazón. Pon una canción y toca el corazón de abajo, o el de una canción o lista de la Biblioteca.', favCancons: 'Canciones favoritas', favTreu: 'Quitar de favoritas', favPosa: 'Añadir a favoritas', favObre: 'Ver en la Biblioteca',
            subLibrary: 'Biblioteca', subCommunity: 'Comunidad', subSettings: 'Ajustes',
            all: 'Todo', lossless: 'FLAC', freeSlot: 'Slot libre', peers: 'fuentes',
            play: 'Reproducir', grab: 'Bajar', veureCarpeta: 'Abrir la carpeta de {u}', baixaCarpeta: 'Bajar la carpeta', blocD: 'Discos y listas', blocC: 'Carpetas', blocS: 'Canciones', mesCarpetes: 'carpetas', carpetaGran: 'Son {n} ({mida}). Vuelve a tocar para bajarlas.', carregaCarpetes: 'Abriendo las carpetas de {u}…', senseCarpetes: 'Este usuario no comparte ninguna canción.', errCarpetes: 'Ahora no se llega a {u}: quizá ha cerrado Soulseek o comparte muchísimas.', reprova: 'Volver a intentarlo', tornaCerca: 'Volver a la búsqueda', senseCua: 'Sin cola', ambCua: 'Cola: {n}', ambCua0: 'Cola', nCanc: '{n} canciones', nCanc1: '1 canción', mesCancons: 'Mostrar más · {n}', jaHiSon: 'Esta carpeta ya la tienes entera.',
            cancel: 'Cancelar', del: 'Borrar', treu: 'Eliminar', llistaTorna: 'Reintentar ahora las que faltan', llistaSola: 'se reintentará sola', connect: 'Conectar', disconnect: 'Desconectar',
            save: 'Guardar', connected: 'Conectado', connecting: 'Conectando…', offline: 'Desconectado', entrant: 'Entrando como {u}…', entrantLent: 'Aún no se puede conectar. Lo sigo intentando solo.', altreCompte: 'Usar otra cuenta',
            engineOffline: 'Conecta tu motor Tracks (Soulseek P2P) para buscar, descargar y reproducir música con ecualizador y altavoces de casa.',
            engineUrl: 'URL del motor', apiToken: 'API Token', slskUser: 'Usuario Soulseek',
            slskPass: 'Contraseña Soulseek', downloadDir: 'Carpeta de descargas',
            sharedDirs: 'Carpetas compartidas (una por línea)',
            advanced: 'Opciones avanzadas',
            loginTitle: 'Entra con tu cuenta de Soulseek',
            loginHint: 'Solo hace falta usuario y contraseña. La carpeta de descargas ya viene configurada.',
            modeLogin: 'Iniciar sesión', modeSignup: 'Crear cuenta',
            slskPass2: 'Repite la contraseña',
            signupBtn: 'Crear cuenta y entrar',
            signupHint: 'Sin email ni confirmación: Soulseek registra tu usuario al instante si está libre.',
            errMissingUser: 'Escribe un nombre de usuario.',
            errMissingPass: 'Escribe una contraseña.',
            errPassMismatch: 'Las dos contraseñas no coinciden.',
            errUserTaken: 'Ese usuario ya existe (o la contraseña no coincide). Prueba otro nombre.',
            errBadPass: 'Usuario o contraseña incorrectos.',
            errXarxa: 'Desde esta red no se llega a Soulseek. En las wifis de empresa suele estar cortado: prueba con los datos del móvil o con otra wifi y entrará solo. Tu Biblioteca suena igual.',
            errEngineOffline: 'Un navegador no puede hacer de motor de Spoty. La app sí: lo lleva dentro, en el Mac, en Windows y en Android. Ábrela y ya está.',
            openMacBtn: 'Abrir la app Ràdio',
            downloadMacBtn: 'Descargar la app para Mac',
            downloadPcBtn: 'Descargar la app para Windows',
            downloadApkBtn: 'Descargar radio.apk (Android)',
            heroTitle: 'Tu música, sin anuncios ni límites',
            heroPerk1: 'Busca cualquier tema (FLAC / MP3)',
            heroPerk2: 'Pega playlists de Spotify',
            heroPerk3: 'Suena al instante mientras descarga',
            heroFreeBadge: 'Gratis · Sin email · Sin confirmación',
            suggestBtn: 'Sugerir',
            haveAccount: 'Ya tengo cuenta',
            newAccount: 'Crear cuenta',
            signupCta: 'Crear cuenta y empezar',
            loginCta: 'Entrar',
            welcomeToast: '¡Todo listo! Busca un tema o pega un link de Spotify.',
            starterHint: 'Prueba ahora mismo:',
            sharingOk: 'Compartiendo {n} tracks',
            sharingZero: '0 tracks compartidos · algunos usuarios bloquean a quien no comparte nada',
            shareMusicBtn: 'Compartir ~/Music',
            autoShareNote: 'Cada track que bajas se comparte automáticamente con la red.',
            rescan: 'Reescanear', autoFallback: 'Cambiar de peer automáticamente si falla',
            noResults: 'Aún no hay resultados. Escribe una búsqueda arriba.',
            searching: 'Buscando en Soulseek…',
            errorCerca: 'No se han podido leer los resultados. Vuelve a pulsar Intro.', senseCancons: 'No se ha encontrado ninguna canción.',
            noFilterMatches: 'Ningún resultado con este filtro.',
            showAll: 'Mostrar todo',
            inLibrary: 'Biblioteca',
            playingNow: 'Sonando',
            switchingSource: 'Probando otra fuente…',
            seekWait: 'Aún se está descargando: podrás avanzar cuando esté entera.', playFail: 'No se ha podido reproducir. La canción sigue en la Biblioteca.',
            fileMissing: 'Este archivo ya no está en disco. Buscando otra fuente…',
            trackUnavailable: 'No se pudo reproducir este tema. Prueba otra fuente.',
            unplayableFmt: 'Formato no compatible',
            tapRetry: 'Toca para reintentar', spMissing: 'No encontrada',
            noTransfers: 'Sin transferencias activas.', noLibrary: 'Aún no tienes tracks descargados.',
            pause: 'Pausa', resume: 'Continuar', sure: 'Toca otra vez para borrar',
            libLoose: 'Canciones sueltas', libTreu: 'Suéltala aquí para sacarla de la lista', libOf: '{n} de {total} descargadas',
           
            libShared: 'También en otra lista: {n}.', esbSurt: 'Saldrá de todas las listas donde esté.', libQueda: '{n} también están en otra lista: se quedan.', libQueda1: 'Una también está en otra lista: se queda.', libDelFail: 'No se han podido borrar: {n}',
            rooms: 'Salas', join: 'Entrar', leave: 'Salir', send: 'Enviar',
            friends: 'Amigos', wishlist: 'Wishlist', addWish: 'Añadir a Wishlist',
            pm: 'Mensajes privados',
            queued: 'En cola', downloading: 'Descargando', completed: 'Completado', failed: 'Error', cancelled: 'Cancelado',
        },
        en: {
            novaLlista: 'Create a playlist', novaNom: 'Playlist name', novaCrea: 'Create', novaBuida: 'Press and hold a song, then drag it here.', triaFoto: 'Choose an image', fotoNo: 'This image could not be opened. Try another one.', noDesa: 'Could not save: no space left.',
            copiaEnllac: 'Copy or export the playlist',
            triaMarca: 'Select or deselect', triaSencera: 'Add the whole folder · {n}', triaUnes: 'Add {n} songs', triaDesa: 'Save · {n}', triaEdita: 'Choose what is shown', carpetaPosada: 'Folder added to the Library', carpetaCap: 'Empty: everything was removed. Use the pencil to choose what is shown again.',
            opcions: 'More options', opTreu: 'Remove or delete', canviaTitol: 'Change the title', titolNou: 'Song title', treuDeLlista: 'Remove from the playlist', treuLlista: 'Remove the playlist, delete nothing', treuBib: 'Remove from the Library, delete nothing', treta: 'Out of the Library. The file is still where it was.',
            baixTreu: 'Remove from Downloads only', baixTot: 'Also delete from Library and disk · {n}',
            esbSoltes: 'Delete all {n} other songs', esbSoltes1: 'Delete the other song', esbCors: '{n} of them have a ♥.',
            esbCanco: 'Delete the file', esbLlista: 'Delete the playlist and {n} files', esbCarpeta: 'Delete its {n} files', esbAvis: '{n} files will be deleted from this device and cannot be recovered.', esbAvis1: 'The file will be deleted from this device and cannot be recovered.', esbPaperera: '{n} files will go to the Trash.', esbPaperera1: 'The file will go to the Trash.',
            copiaUrl: 'Copy the URL to the clipboard', copiaCsv: 'Export the playlist as CSV', csvFet: 'Playlist exported', csvNo: 'The file could not be saved.', csvApp: 'Saving files needs app 1.8: please update it.', canviaLlista: 'Change the name and the picture',
            muda: 'Move the Library to another folder', mudaAra: 'Now in {on}', mudaVa: 'Moving the Library to “{on}”', mudaFet: 'The Library is now in “{on}”.', mudaQueden: '{n} files that were not in the Library stay in “{de}”.', mudaMateixa: 'The Library is already in this folder.', mudaNo: 'The Library cannot go in this folder. Choose another one.', mudaEspai: 'Not enough room: {cal} needed, {hiHa} free. Nothing has been moved.', mudaMig: '{n} songs could not be moved. They stay where they were and still play: try again whenever you like.', mudaError: 'The folder picker could not be opened.',
            esperaXarxa: 'Waiting for Soulseek: it will resume by itself',
            carpetaTria: 'Add a folder or songs to the Library', carpetaBuida: 'There are no songs in this folder.', carpetaError: 'This folder could not be read.', carpetaVella: 'Two Ràdio apps are open. Quit both and open only the newest one.', carpetaNom: 'My folder', carpetaObre: 'Tap to open the folder', carpetaCor: 'Songs from a folder can\'t be saved to favourites.', enllacCopiat: 'Link copied', enllacFalta: 'The link of this playlist was not saved. Paste it once in the search box and I will remember it.',
            tab: 'Spotyseek', searchPh: 'Song, album, playlist or link', cercaTitol: 'What do you want to hear?', cercaCanco: 'Song, album or artist', cercaEnllac: 'Link from Spotify, Beatport, Deezer… or any website with a list', cercaLlista: 'Name of a playlist', cercaFitxer: 'A playlist file',
            autoDJ: 'Take it to the DJ and start an AUTO session',
            webLlegint: 'Looking for songs on the page…', webRes: 'I found no list of songs with artist and title on this page.', webTancada: 'This website doesn\'t let any app read it.', webNo: 'The page could not be opened. Check the address.', webApp: 'Reading any website needs the latest version of the app.',
            bpVia: 'found on Deezer', bpTitol: 'I couldn\'t find this one by myself: you can paste it', bpPas1: 'Open the list with the blue button.', bpTecles: 'There, press {a} and then {c}: select all and copy.', bpDits: 'There, long-press any text and choose “Select all” and “Copy”.', bpPas3: 'Come back here and press “Paste it”.', bpObre: 'Open in Beatport', bpEnganxa: 'Paste it', bpNo: 'There are no songs in what you copied. On the Beatport page, select everything and copy it.', bpMa: 'The browser won\'t let me read what you copied: paste it in the search box yourself.',
            enllacLlegint: 'Reading the link…', enllacNo: 'That link is not a supported song, album or playlist (Spotify, Deezer, Apple Music, Bandcamp, MusicBrainz, YouTube, SoundCloud or Beatport).', enllacCancoNo: 'Could not read the song from that link. Type its name and artist.',
            fitxerNo: 'There is no playlist in this file. CSV, M3U, PLS, XSPF and JSON files work, and so does text with “Artist - Title” on each line.', fitxerEnllacos: 'This file only has links, without any song names. Load the CSV of the playlist.',
            enllacAfegeix: 'Add to Library', enllacN: '{n} songs', enllacN1: '1 song', triaUnes1: 'Add 1 song', esbLlista1: 'Delete the playlist and its file', esbCarpeta1: 'Delete its file', enllacMes: 'and {n} more', llistaNo: 'Could not read this playlist.', mesLlistes: 'playlists', mesAlbums: 'albums', etLlista: 'Playlist', etAlbum: 'Album', etCanco: 'Song', deQui: 'by {qui}',
            spPlayOrder: '▶ In order', spPlayShuffle: '🔀 Shuffle',
            spDownloadAll: '⬇ Grab all', spDownloadingAll: 'Grabbing all…',
            spNext: 'Next', spStop: 'Stop',
            spQueue: 'Queue',
            searchBtn: 'Search', subSearch: 'Search', subTransfers: 'Transfers',
            subFavs: 'Favourites', noFavs: 'Nothing here yet. Play a song and tap the heart below, or the one on a song or list in your Library.', favCancons: 'Favourite songs', favTreu: 'Remove from favourites', favPosa: 'Add to favourites', favObre: 'See it in Library',
            subLibrary: 'Library', subCommunity: 'Community', subSettings: 'Settings',
            all: 'All', lossless: 'FLAC', freeSlot: 'Free slot', peers: 'peers',
            play: 'Play', grab: 'Grab', veureCarpeta: 'Open {u}’s folder', baixaCarpeta: 'Download folder', blocD: 'Albums and playlists', blocC: 'Folders', blocS: 'Songs', mesCarpetes: 'folders', carpetaGran: '{n} ({mida}). Tap again to download them.', carregaCarpetes: 'Opening {u}’s folders…', senseCarpetes: 'This user shares no songs.', errCarpetes: '{u} cannot be reached now: they may have closed Soulseek, or share a huge amount.', reprova: 'Try again', tornaCerca: 'Back to search', senseCua: 'No queue', ambCua: 'Queue: {n}', ambCua0: 'Queue', nCanc: '{n} songs', nCanc1: '1 song', mesCancons: 'Show more · {n}', jaHiSon: 'You already have this whole folder.',
            cancel: 'Cancel', del: 'Delete', treu: 'Remove', llistaTorna: 'Retry the missing ones now', llistaSola: 'will retry on its own', connect: 'Connect', disconnect: 'Disconnect',
            save: 'Save', connected: 'Connected', connecting: 'Connecting…', offline: 'Offline', entrant: 'Signing in as {u}…', entrantLent: 'Cannot connect yet. Still trying on its own.', altreCompte: 'Use another account',
            engineOffline: 'Connect your Tracks Engine (Soulseek P2P) to search, download and stream music with the equalizer and house speakers.',
            engineUrl: 'Engine URL', apiToken: 'API Token', slskUser: 'Soulseek username',
            slskPass: 'Soulseek password', downloadDir: 'Download folder',
            sharedDirs: 'Shared folders (one per line)',
            advanced: 'Advanced options',
            loginTitle: 'Sign in with your Soulseek account',
            loginHint: 'Just username and password. The download folder is already set up.',
            modeLogin: 'Sign in', modeSignup: 'Create account',
            slskPass2: 'Repeat password',
            signupBtn: 'Create account & connect',
            signupHint: 'No email or confirmation: Soulseek registers your username instantly if it is free.',
            errMissingUser: 'Please enter a username.',
            errMissingPass: 'Please enter a password.',
            errPassMismatch: 'The two passwords do not match.',
            errUserTaken: 'That username already exists (or wrong password). Try another name.',
            errBadPass: 'Wrong username or password.',
            errXarxa: 'Soulseek cannot be reached from this network. Company wifi often blocks it: try mobile data or another wifi and it will sign in by itself. Your Library still plays.',
            errEngineOffline: 'A browser cannot run the Spoty engine. The app can: it is built in, on Mac, Windows and Android. Just open it.',
            openMacBtn: 'Open the Ràdio app',
            downloadMacBtn: 'Download the Mac app',
            downloadPcBtn: 'Download the Windows app',
            downloadApkBtn: 'Download radio.apk (Android)',
            heroTitle: 'Your music, no ads and no limits',
            heroPerk1: 'Search any track (FLAC / MP3)',
            heroPerk2: 'Paste Spotify playlists',
            heroPerk3: 'Plays instantly while downloading',
            heroFreeBadge: 'Free · No email · No verification',
            suggestBtn: 'Suggest',
            haveAccount: 'I have an account',
            newAccount: 'Create account',
            signupCta: 'Create account & start',
            loginCta: 'Sign in',
            welcomeToast: 'All set! Search a track or paste a Spotify link.',
            starterHint: 'Try right now:',
            sharingOk: 'Sharing {n} tracks',
            sharingZero: '0 shared tracks · some peers block users who share nothing',
            shareMusicBtn: 'Share ~/Music',
            autoShareNote: 'Every track you download is automatically shared back with the network.',
            rescan: 'Rescan', autoFallback: 'Auto-switch peer on failure',
            noResults: 'No results yet. Run a search above.',
            searching: 'Searching Soulseek…',
            errorCerca: 'Could not read the results. Press Enter to retry.', senseCancons: 'No songs found.',
            noFilterMatches: 'No results match this filter.',
            showAll: 'Show all',
            inLibrary: 'Library',
            playingNow: 'Playing',
            switchingSource: 'Trying another peer…',
            seekWait: 'Still downloading: you can skip ahead once it is complete.', playFail: 'Could not play it. The song is still in your Library.',
            fileMissing: 'File is no longer on disk. Searching another source…',
            trackUnavailable: 'Could not play this track. Try another peer.',
            unplayableFmt: 'Unsupported format',
            tapRetry: 'Tap to retry', spMissing: 'Not found',
            noTransfers: 'No active transfers.', noLibrary: 'No downloaded tracks yet.',
            pause: 'Pause', resume: 'Resume', sure: 'Tap again to delete',
            libLoose: 'Other songs', libTreu: 'Drop it here to take it out of the list', libOf: '{n} of {total} downloaded',
           
            libShared: 'Also in another list: {n}.', esbSurt: 'It will leave every list it is in.', libQueda: '{n} are also in another playlist: they stay.', libQueda1: 'One is also in another playlist: it stays.', libDelFail: 'Could not delete: {n}',
            rooms: 'Rooms', join: 'Join', leave: 'Leave', send: 'Send',
            friends: 'Friends', wishlist: 'Wishlist', addWish: 'Save to Wishlist',
            pm: 'Direct messages',
            queued: 'Queued', downloading: 'Downloading', completed: 'Completed', failed: 'Failed', cancelled: 'Cancelled',
        },
    };

    // L'enllaç, encara que vingui amb text al voltant, de Spotify, Deezer, Apple Music, Bandcamp, MusicBrainz, YouTube o SoundCloud
    const ENLLAC_SPOTIFY = /(?:https?:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(?:embed\/)?|spotify:)(playlist|album|track)[/:]([A-Za-z0-9]{15,32})/i;
    const ENLLAC_DEEZER = /https?:\/\/(?:www\.)?deezer\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(playlist|album|track)\/(\d+)/i;
    const ENLLAC_APPLE = /https?:\/\/(?:music|itunes)\.apple\.com\/(?:[a-z]{2}\/)?(album|song)\/(?:[^/?#\s]+\/)?(\d+)(?:\?[^\s#]*?\bi=(\d+))?/i;
    const ENLLAC_BANDCAMP = /https?:\/\/([a-z0-9-]+\.bandcamp\.com)\/(album|track)\/([a-z0-9_-]+)/i;
    const ENLLAC_MB = /https?:\/\/(?:beta\.)?musicbrainz\.org\/(release|recording)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;
    const ENLLAC_YOUTUBE = /https?:\/\/(?:(?:www|m|music)\.)?(?:youtube\.com\/(?:watch\?[^\s#]*?\bv=|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i;
    const ENLLAC_SOUNDCLOUD = /https?:\/\/(?:(?:www|m)\.)?soundcloud\.com\/([A-Za-z0-9_-]+)\/(?!(?:sets|tracks|albums|popular-tracks|reposts|likes|followers|following|spotlight|comments)\b)([A-Za-z0-9_-]+)/i;

    const ENLLAC_BEATPORT = /https?:\/\/(?:www\.)?beatport\.com\/(?:[a-z]{2}\/)?((?:chart|playlists?|release|track|genre|top-100)(?:\/[^\s?#]*)?)(?=[\s?#]|$)/i;

    function netejaArtista(s) {
        return String(s || '')
            .replace(/\u00a0/g, ' ')
            .replace(/\s+-\s+Topic$/i, '')
            .replace(/(?<=\p{L}{3})VEVO$/iu, '')
            .replace(/\s+Official(?:\s+Channel)?$/i, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function netejaTitolVideo(rawTitle, rawAuthor = '') {
        const author = netejaArtista(rawAuthor);
        const net = senseAfegits(rawTitle) || String(rawTitle || '').trim();
        const partit = /^(.+?)\s+[-–—]\s+(.+)$/.exec(net);
        if (partit) {
            const esq = netejaArtista(partit[1]);
            const dre = senseAfegits(partit[2].replace(/^["'«“](.+)["'»”]$/, '$1')) || partit[2].trim();
            if (esq && dre) return (esq.split(',')[0].trim() + ' ' + dre).trim();
        }
        const titol = net.replace(/^["'«“](.+)["'»”]$/, '$1').trim();
        return ((author ? author.split(',')[0].trim() + ' ' : '') + titol).trim();
    }

    function llegeixEnllac(raw) {
        const s = String(raw || '');
        let m = ENLLAC_SPOTIFY.exec(s);
        if (m) return { tipus: m[1].toLowerCase(), url: 'https://open.spotify.com/' + m[1].toLowerCase() + '/' + m[2] };
        m = ENLLAC_DEEZER.exec(s);
        if (m) {
            const tipus = m[1].toLowerCase();
            return { tipus, font: 'Deezer', id: m[2], url: 'https://www.deezer.com/' + tipus + '/' + m[2] };
        }
        m = ENLLAC_APPLE.exec(s);
        if (m) {
            const esCanco = m[1].toLowerCase() === 'song' || Boolean(m[3]);
            const id = m[3] || m[2];
            return {
                tipus: esCanco ? 'track' : 'album',
                font: 'Apple Music',
                id,
                url: esCanco ? 'https://music.apple.com/album/' + m[2] + '?i=' + id : 'https://music.apple.com/album/' + m[2],
            };
        }
        m = ENLLAC_BANDCAMP.exec(s);
        if (m) return { tipus: m[2].toLowerCase(), font: 'Bandcamp', url: 'https://' + m[1].toLowerCase() + '/' + m[2].toLowerCase() + '/' + m[3] };
        m = ENLLAC_MB.exec(s);
        if (m) {
            const kind = m[1].toLowerCase(), id = m[2].toLowerCase();
            return { tipus: kind === 'release' ? 'album' : 'track', font: 'MusicBrainz', id, url: 'https://musicbrainz.org/' + kind + '/' + id };
        }
        m = ENLLAC_YOUTUBE.exec(s);
        if (m) return { tipus: 'track', font: 'YouTube', id: m[1], url: 'https://www.youtube.com/watch?v=' + m[1] };
        m = ENLLAC_SOUNDCLOUD.exec(s);
        if (m) return { tipus: 'track', font: 'SoundCloud', url: 'https://soundcloud.com/' + m[1] + '/' + m[2] };
        m = ENLLAC_BEATPORT.exec(s);
        if (m) return { tipus: /^track/i.test(m[1]) ? 'track' : /^release/i.test(m[1]) ? 'album' : 'playlist', font: 'Beatport', url: 'https://www.beatport.com/' + m[1] };
        return null;
    }

    /** El nom que duu un enllaç de Beatport: `…/chart/el-millor-del-bosc/77` és «el millor del bosc». */
    function nomBeatport(url) {
        const m = /beatport\.com\/(?:chart|playlists?|release|track)\/([^/]*[a-z][^/]*)\/\d+\/?$/i.exec(String(url || ''));
        let nom = m && m[1] !== 'share' ? m[1] : '';
        try { nom = decodeURIComponent(nom); } catch {}
        return nom.replace(/-+/g, ' ').trim();
    }

    /** D'unes llistes trobades, la que es diu exactament igual. Que s'hi assembli no val: seria una altra. */
    function triaBeatport(llistes, nom) {
        const paraules = x => plega(x).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(y => y !== 'beatport' && y !== 'by').join(' '), vol = paraules(nom);
        return (vol && (llistes || []).find(x => x && x.nb_tracks > 1 && paraules(x.title) === vol)) || null;
    }

    /** Un Top 100 de Beatport, que a l'enllaç no hi duu cap nom: el general (`genere` buit) o el d'un gènere. */
    function topBeatport(url) {
        const m = /beatport\.com\/(?:genre\/([a-z0-9-]+)\/\d+\/)?top-100\/?$/i.exec(String(url || ''));
        if (!m) return null;
        const genere = (m[1] || '').toLowerCase().replace(/-+/g, ' ').trim();
        return { genere, nom: 'Beatport Top 100' + (genere ? ': ' + genere.replace(/(^| )\p{L}/gu, x => x.toUpperCase()) : '') };
    }

    /** De les còpies d'un Top 100 que té la gent, la més nova que sigui d'aquest gènere i de cap altre; de la mateixa setmana, la més sencera. */
    function triaTop100(llistes, genere) {
        const deMes = new Set('beatport top 100 daily weekly update updated auto generated tracks and by the'.split(' '));
        const paraules = x => plega(x).replace(/\(\s*au[^)]*$/, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ');
        const clau = x => [...new Set(x.filter(y => y && !deMes.has(y)))].sort().join(' '), vol = clau(paraules(genere));
        const quan = x => Date.parse(String(x.mod_date || x.creation_date || '').slice(0, 10)) || 0;
        const bones = (llistes || []).filter(x => {
            const p = paraules(x && x.title);
            return p.includes('beatport') && p.includes('100') && x.nb_tracks >= 50 && x.nb_tracks <= 130 && clau(p) === vol;
        }), nova = Math.max(...bones.map(quan));
        return bones.filter(x => nova - quan(x) < 7 * 864e5).sort((a, b) => b.nb_tracks - a.nb_tracks || quan(b) - quan(a))[0] || null;
    }

    /** Fisher-Yates shuffle returning a new index order array [0..n-1]. */
    function buildQueueOrder(length, shuffle, rng = Math.random) {
        const n = Math.max(0, Math.floor(Number(length) || 0));
        const arr = [];
        for (let i = 0; i < n; i++) arr.push(i);
        if (!shuffle) return arr;
        for (let i = n - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            const tmp = arr[i];
            arr[i] = arr[j];
            arr[j] = tmp;
        }
        return arr;
    }

    function streamStartThreshold(item) {
        const ext = String((item && (item.ext || item.filename)) || '').toLowerCase();
        if (/\.(flac|wav|m4a|aiff|aif|alac)$/.test(ext) || /^(flac|wav|m4a|aiff|aif|alac)$/.test(ext)) {
            return 262144; // 256 KB buffer for containers/FLAC headers & embedded cover art
        }
        return 131072; // 128 KB for MP3/OGG/AAC
    }

    function findLibraryMatchForFile(library, cand) {
        if (!Array.isArray(library) || !cand) return null;
        const fn = String(cand.filename || '').trim();
        const user = String(cand.username || '').trim();
        const base = s => String(s || '').split(/[\\/]/).pop().toLowerCase().trim();
        const wantBase = base(fn);
        // 1. Exact peer + file
        for (const item of library) {
            if (user && fn && item.username === user && item.filename === fn) return item;
        }
        // 2. Exact filename basename
        if (wantBase) {
            for (const item of library) {
                if (item.filename && base(item.filename) === wantBase) return item;
            }
        }
        return null;
    }

    const MOTS_BUITS = new Set(['the', 'los', 'las', 'les', 'els', 'del', 'dels', 'des', 'and', 'und', 'con', 'amb', 'per', 'for']);
    const ES_VERSIO_RE = /\b(remix|rmx|bootleg|mashup|rework|vip|karaoke|instrumental|acapella|a\s*cappella|tribute|cover|nightcore|sped\s*up|slowed|live|acoustic|unplugged|extended)\b/i;
    const treuElisions = s => String(s || '').replace(/(?:^|([^\p{L}\p{N}]))(?:[ldcjnsmt]|qu)['’‘`´ʼ‛′＇](\p{L}{3,})/giu, '$1$2');

    /** El que busca la Biblioteca: totes les paraules hi són, en qualsevol ordre, encara que estiguin a mitges o duguin «Remastered» / «feat.» / apòstrofs. */
    function teParaules(item, q) {
        const cru = String(q || '');
        const ps = paraulesDe(cru);
        if (!ps.length) return true;
        const text = textPerCerca([item.title, item.album, item.filename].join(' '));
        const val = llista => llista.every(p => text.includes(p));
        if (val(ps)) return true;
        const senseElisio = paraulesDe(treuElisions(cru));
        if (senseElisio.length > 0 && val(senseElisio)) return true;
        const net = senseAfegits(treuElisions(cru));
        const psNet = paraulesDe(net);
        return psNet.length > 0 && psNet.length < ps.length && val(psNet);
    }

    const MOTS_VERSIO_GENERICS = new Set([
        'mix', 'edit', 'remix', 'rmx', 'version', 'versio', 'bootleg', 'rework',
        'mashup', 'megamix', 'dub', 'vip', 'instrumental', 'acapella', 'karaoke',
        'remaster', 'remastered', 'remasterizado', 'remasterizada', 'remasteritzat',
        'live', 'acoustic', 'unplugged',
        'club', 'extended', 'radio', 'original', 'vocal', 'short', 'long', 'full',
        'album', 'single', 'special', 'main', 'festival', 'clean', 'explicit', 'deluxe',
    ]);
    const VERSIO_FINAL_RE = /(?:^|\s+)(?:[-–—]\s*)?(?:(?:club|extended|radio|original|dub|vocal|instrumental|short|long|full|album|single|special|main|festival|vip|clean|explicit|acoustic|live|unplugged)\s+)*(?:mix|edit|remix|rmx|version|versi[oó]n?|bootleg|rework|mashup|megamix)\s*$/i;
    const VERSIO_SOLA_RE = /(?:^|\s+)(?:[-–—]\s*)?(?:remaster(?:ed|izado|izada|itzat)?(?:\s+\d{4})?|instrumental|acapella)\s*$/i;
    const VERSIO_TRAM_RE = /\b(?:mix|edit|remix|rmx|version|versi[oó]n?|bootleg|rework|mashup|megamix|dub|vip|instrumental|acapella|remaster(?:ed|izado|izada|itzat)?|live|acoustic|unplugged)\s*$/i;

    /**
     * La cançó base d'una cerca que demana una versió concreta:
     * tant «Chicane - Saltwater (chicane club edit)» com «Chicane - Saltwater chicane club edit»
     * tornen «Chicane - Saltwater». Si només s'escriu una etiqueta genèrica («club mix»), torna ''.
     */
    function senseVersio(q) {
        const cru = String(q || '');
        const totes = [...new Set(paraulesDe(cru))];
        if (!totes.length || totes.every(w => MOTS_VERSIO_GENERICS.has(w))) return '';
        let s = cru.replace(/_+/g, ' ');
        const sensePar = s.replace(/[([][^)\]]*(?:[)\]]|$)/g, ' ').replace(/\s+/g, ' ').trim();
        s = sensePar || s.replace(/[()[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
        const trams = s.split(/\s+[-–—]\s+/);
        if (trams.length >= 3 && VERSIO_TRAM_RE.test(trams[trams.length - 1])) {
            s = trams.slice(0, -1).join(' - ').trim();
        }
        let retallat = false;
        const c1 = s.replace(VERSIO_FINAL_RE, ' ').replace(/\s+/g, ' ').trim();
        if (c1 && c1 !== s) {
            s = c1;
            retallat = true;
        } else {
            const c2 = s.replace(VERSIO_SOLA_RE, ' ').replace(/\s+/g, ' ').trim();
            if (c2 && c2 !== s && paraulesDe(c2).length >= 2) {
                s = c2;
                retallat = true;
            }
        }
        if (retallat) {
            const trossos = s.split(/\s+/).filter(Boolean);
            while (trossos.length > 1) {
                const darrera = paraulesDe(trossos[trossos.length - 1]);
                const anteriors = new Set(paraulesDe(trossos.slice(0, -1).join(' ')));
                if (darrera.length > 0 && darrera.every(w => anteriors.has(w))) {
                    trossos.pop();
                } else {
                    break;
                }
            }
            s = trossos.join(' ').replace(/[\s\-–—:/,]+$/, '').trim();
        }
        const restants = paraulesDe(s);
        if (!restants.length || restants.every(w => MOTS_VERSIO_GENERICS.has(w))) return '';
        return s;
    }

    /**
     * Normalitza una consulta abans d'enviar-la a Soulseek (Regla 1):
     * minúscules, sense guions solts «-», parèntesis, claudàtors ni guions baixos,
     * i sense repetir paraules duplicades («Chicane - Saltwater (chicane club edit)» === «Chicane - Saltwater chicane club edit»).
     */
    function normalitzaCerca(raw) {
        const net = netejaSoulseek(raw, { ascii: true, senseApostrof: false }).toLowerCase();
        if (!net) return '';
        const toks = net.split(/\s+/).filter(Boolean);
        const unics = [];
        const vistos = new Set();
        for (const t of toks) {
            const clau = t.replace(/'/g, '');
            if (!vistos.has(clau)) {
                vistos.add(clau);
                unics.push(t);
            }
        }
        return (unics.length >= 2 ? unics : toks).join(' ');
    }

    /**
     * Descompon una consulta de cerca segons les regles 1, 2 i 5:
     * - `consulta`: el que es llança primer a Soulseek (la base si hi ha versió, o l'exacta si no n'hi ha o és genèrica).
     * - `extra`: consulta específica amb la versió per combinar amb la base sense ocultar altres mescles.
     * - `esGenerica`: cert quan només conté etiquetes de mescla/versió («club mix», «radio edit»...).
     */
    function analitzaCerca(raw) {
        const cru = String(raw || '').trim();
        const exacta = normalitzaCerca(cru);
        const paraulesExactes = [...new Set(paraulesDe(cru))];
        if (!exacta || !paraulesExactes.length) {
            return { cru, exacta: '', base: '', consulta: '', extra: '', paraulesExactes: [], paraulesBase: [], teVersio: false, esGenerica: false };
        }
        const esGenerica = paraulesExactes.every(w => MOTS_VERSIO_GENERICS.has(w));
        if (esGenerica) {
            return { cru, exacta, base: '', consulta: exacta, extra: '', paraulesExactes, paraulesBase: [], teVersio: false, esGenerica: true };
        }
        const cruBase = senseVersio(cru);
        const paraulesBase = [...new Set(paraulesDe(cruBase))];
        const base = cruBase ? normalitzaCerca(cruBase) : '';
        const teVersio = Boolean(base && paraulesBase.length > 0 && paraulesBase.length < paraulesExactes.length && base !== exacta);
        return {
            cru,
            exacta,
            base: teVersio ? base : exacta,
            consulta: teVersio ? base : exacta,
            extra: teVersio ? exacta : '',
            paraulesExactes,
            paraulesBase: teVersio ? paraulesBase : paraulesExactes,
            teVersio,
            esGenerica: false,
        };
    }

    /** Quant s'assembla al que es busca (carpeta + arxiu): 2, hi és tot; 1, és la cançó però en una altra versió; 0, no ho és. */
    function quantLliga(item, q) {
        const info = typeof q === 'object' && q !== null ? q : analitzaCerca(q);
        if (!info.paraulesExactes.length) return 2;
        if (info.esGenerica) {
            const tots = new Set(paraulesAmpliades([item.title, item.album, item.filename].join(' ')));
            return info.paraulesExactes.every(w => tots.has(w)) ? 2 : 0;
        }
        if (teParaules(item, info.cru)) return 2;
        return info.teVersio && teParaules(item, info.base) ? 1 : 0;
    }

    /** Els que lliguen, amb els exactes davant i la resta en l'ordre que tenien. */
    function triaLliga(xs, quant) {
        const punts = new Map(xs.map(x => [x, quant(x)]));
        return xs.filter(x => punts.get(x)).sort((a, b) => punts.get(b) - punts.get(a));
    }

    function puntuacioPeerCerca(p) {
        if (!p) return -999;
        let s = 0;
        const ext = String(p.ext || (/\.([a-z0-9]{2,5})$/i.exec(p.filename || '') || [])[1] || '').toLowerCase();
        const lossless = Boolean(p.lossless) || /^(flac|wav|aiff?|alac)$/.test(ext);
        const br = Number(p.bitrate) || 0;
        if (p.playable === false || /^(wma|aiff?|alac)$/.test(ext)) s -= 90;
        const sz = Number(p.size) || 0;
        if (sz > 0 && sz < 100_000) s -= 90;

        // 1. Slots lliures i cua d'espera (Regla 4)
        const q = Math.max(0, Number(p.queueLen) || 0);
        if (p.slotFree) {
            s += 65;
            if (q === 0) s += 12;
            else s -= Math.min(20, q * 2);
        } else if (q === 0) {
            s += 6;
        } else if (q <= 2) {
            s += 4 - q * 2;
        } else {
            s -= Math.min(60, Math.round(q * 2.2));
        }

        // 2. Format desitjat / bitrate més alt
        if (lossless) s += ext === 'flac' ? 50 : 44;
        else if (br >= 320) s += 38;
        else if (br >= 256 || (p.vbr && br >= 220)) s += 31;
        else if (br >= 192) s += 22;
        else if (br >= 128) s += 12;
        else s += 16;

        // 3. Velocitat del peer per desempatar igualtats
        const speedKB = (Number(p.avgSpeed) || 0) / 1024;
        if (speedKB > 0) s += Math.min(6, Math.log10(speedKB + 1) * 1.8);
        return s;
    }

    /** Reuneix i deduplica grups i peers provinents d'una o diverses consultes Soulseek (base + específica). */
    function fusionaGrupsCerca(llistes) {
        const perClau = new Map();
        for (const grups of llistes || []) {
            for (const g of grups || []) {
                if (!g) continue;
                const peers = Array.isArray(g.peers) && g.peers.length ? g.peers : (g.best ? [g.best] : []);
                if (!peers.length) continue;
                const clau = String(g.key || g.title || (peers[0] && peers[0].filename) || '');
                let dest = perClau.get(clau);
                if (!dest) {
                    dest = { ...g, key: clau, peers: [], _vistos: new Set() };
                    perClau.set(clau, dest);
                }
                for (const p of peers) {
                    if (!p) continue;
                    const id = (p.username || '') + '\0' + (p.filename || '');
                    if (!dest._vistos.has(id)) {
                        dest._vistos.add(id);
                        dest.peers.push(p);
                    }
                }
            }
        }
        return [...perClau.values()].map(({ _vistos, ...g }) => ({
            ...g,
            best: g.best || g.peers[0],
            peerCount: g.peers.length,
            freeSlotCount: g.peers.filter(p => p.slotFree).length,
            hasLossless: g.peers.some(p => p.lossless || /\.flac$/i.test(p.filename || '')),
        }));
    }

    /**
     * Ordena i filtra en local els resultats de Soulseek segons les regles 2, 3, 4 i 5:
     * primer la versió exacta sol·licitada (nivell 2), després la resta de versions del tema (nivell 1),
     * desempatant dins de cada nivell per slot lliure, format/bitrate i cua més curta.
     */
    function ordenaGrupsCerca(grups, rawQuery) {
        if (!Array.isArray(grups) || !grups.length) return [];
        const info = analitzaCerca(rawQuery);
        if (!info.paraulesExactes.length) return grups;

        const avaluats = grups.map(g => {
            const llistaPeers = Array.isArray(g.peers) && g.peers.length ? g.peers : (g.best ? [g.best] : []);
            const ambNivell = llistaPeers.map(p => ({
                p,
                nivell: quantLliga({
                    title: p.title || g.title || '',
                    album: p.album || g.album || '',
                    filename: p.filename || '',
                }, info),
                punts: puntuacioPeerCerca(p),
            }));
            const maxNivell = ambNivell.reduce((mx, x) => Math.max(mx, x.nivell), 0);
            return { g, ambNivell, maxNivell };
        });

        const algunLliga = avaluats.some(x => x.maxNivell > 0);
        if (!info.esGenerica && !algunLliga) return grups;

        const minim = info.esGenerica ? 2 : 1;
        const filtrats = [];
        for (const { g, ambNivell } of avaluats) {
            const bons = ambNivell
                .filter(x => x.nivell >= minim)
                .sort((a, b) => (b.nivell - a.nivell) || (b.punts - a.punts));
            if (!bons.length) continue;
            const peers = bons.map(x => x.p);
            const best = peers[0];
            filtrats.push({
                grup: {
                    ...g,
                    best,
                    title: best.title || g.title,
                    album: best.album || g.album,
                    duration: best.duration || g.duration || 0,
                    peers,
                    peerCount: peers.length,
                    freeSlotCount: peers.filter(p => p.slotFree).length,
                    hasLossless: peers.some(p => p.lossless || /\.flac$/i.test(p.filename || '')),
                },
                nivell: bons[0].nivell,
                punts: bons[0].punts,
            });
        }

        filtrats.sort((a, b) =>
            (b.nivell - a.nivell)
            || (b.punts - a.punts)
            || ((b.grup.freeSlotCount || 0) - (a.grup.freeSlotCount || 0))
        );
        return filtrats.map(x => x.grup);
    }

    // Cada llista repassa tota la Biblioteca per cada cançó: les paraules de cada fitxa es fan un sol cop
    const memParaules = new WeakMap();
    function paraulesFitxa(item) {
        const ja = memParaules.get(item);
        if (ja && ja.title === item.title && ja.filename === item.filename) return ja;
        const nom = (item.title || '') + ' ' + (item.filename || ''), paraules = new Set(paraulesAmpliades(nom));
        const fitxa = { item, title: item.title, filename: item.filename, paraules, text: [...paraules].join(' '), esVersio: ES_VERSIO_RE.test(nom) };
        memParaules.set(item, fitxa);
        return fitxa;
    }

    function significativesArtista(art) {
        const llargues = art.filter(w => w.length >= 3);
        const senseBuits = llargues.filter(w => !MOTS_BUITS.has(w));
        return senseBuits.length ? senseBuits : (llargues.length ? llargues : art);
    }

    function parteixArtistes(raw) {
        return netejaArtista(raw)
            .split(/[,;]|\s+(?:feat|ft|featuring|with|vs)\b\.?\s+/i)
            .map(s => netejaArtista(s))
            .filter(Boolean);
    }

    function findLibraryMatch(library, trk) {
        if (!Array.isArray(library) || !trk) return null;
        const artistes = parteixArtistes(trk.artist).map(paraulesDe).filter(a => a.length > 0);
        const primerArtista = artistes[0] || [];
        const volVersio = ES_VERSIO_RE.test(trk.title || '');
        const fitxes = library.map(paraulesFitxa);
        // Primer el títol tal com és; si no hi és, sense els afegits (i amb arrel sense elisió si cal)
        const baseNet = senseAfegits(trk.title);
        const candidatsTitol = [...new Set([trk.title, baseNet, treuElisions(baseNet || trk.title)].filter(Boolean))];
        for (const titol of candidatsTitol) {
            const totes = paraulesDe(titol);
            const llargues = totes.filter(w => w.length >= 3);
            const senseAnd = llargues.filter(w => w !== 'and');
            const bones = senseAnd.length ? senseAnd : llargues;
            // Un títol curt («Go») demana l'artista sencer: hi ha massa cançons que hi caurien
            const curt = !bones.length, demana = curt ? totes : bones;
            if (!demana.length || (curt && !primerArtista.length)) continue;
            let reserva = null;
            for (const { item, paraules, text, esVersio } of fitxes) {
                // Paraules senceres: «One» no és «Everyone», i la Biblioteca esborra segons això
                if (!demana.every(w => paraules.has(w))) continue;
                const artOk = curt
                    ? artistes.some(a => a.every(w => paraules.has(w)))
                    : !artistes.length || artistes.some(a => significativesArtista(a).some(w => text.includes(w)));
                if (!artOk) continue;
                if (volVersio || !esVersio) return item;
                if (!reserva) reserva = item;
            }
            if (reserva) return reserva;
        }
        return null;
    }

    /**
     * Prepara una cadena per enviar-la a Soulseek (S_FILE_SEARCH): sense «-paraula»
     * (que Soulseek interpreta com a exclusió!), sense símbols que trenquin els tokens,
     * amb apòstrofs rectes només dins de paraula, i amb accents llatins plegats a ASCII
     * sense tocar altres alfabets (com el ciríl·lic «й»).
     */
    function netejaSoulseek(raw, { ascii = true, senseApostrof = false } = {}) {
        let s = String(raw || '')
            .replace(/\u00a0/g, ' ')
            .replace(/(l)[·•∙⋅](l)/gi, '$1$2')
            .replace(/[ŀĿ]/g, 'l')
            .replace(/\b(?:(\p{L})\.){2,}(\p{L})?(?=$|[^\p{L}])/gu, m => m.replace(/\./g, ''))
            .replace(APOSTROFS, "'");
        if (ascii) {
            s = s.normalize('NFD')
                .replace(/(\p{Script=Latin})[\u0300-\u036f]+/gu, '$1')
                .normalize('NFC')
                .replace(/ß/g, 'ss').replace(/ẞ/g, 'SS')
                .replace(/æ/g, 'ae').replace(/Æ/g, 'AE')
                .replace(/œ/g, 'oe').replace(/Œ/g, 'OE')
                .replace(/ø/g, 'o').replace(/Ø/g, 'O')
                .replace(/ł/g, 'l').replace(/Ł/g, 'L')
                .replace(/[đð]/g, 'd').replace(/[ĐÐ]/g, 'D')
                .replace(/þ/g, 'th').replace(/Þ/g, 'TH');
        }
        if (senseApostrof) {
            s = s.replace(/'/g, '');
        } else {
            // Només l'apòstrof entre dues lletres («Don't», «L'Amour»); cometes externes com «'Heroes'» o «Believin'», fora
            s = s.replace(/(^|[^\p{L}])'+|'+([^\p{L}]|$)/gu, '$1 $2');
        }
        const net = s.replace(senseApostrof ? /[^\p{L}\p{N}]+/gu : /[^\p{L}\p{N}']+/gu, ' ').replace(/\s+/g, ' ').trim();
        const toks = net.split(' ').filter(Boolean);
        const senseAnd = toks.filter(w => w.toLowerCase() !== 'and');
        return (senseAnd.length >= 2 ? senseAnd : toks).join(' ');
    }

    /**
     * Les consultes (d'1 a 3, de més precisa a més oberta) que es proven a Soulseek per a una
     * cançó d'una llista: primer neta d'afegits («Remastered», «feat.», «Radio Edit», «From "..."»),
     * i si no surt res, variants sense apòstrof/elisió, amb el títol base o amb l'accent original.
     */
    function consultesSoulseek(trk) {
        if (!trk) return [];
        const rawTitle = String(trk.title || '').trim();
        const rawArtist = String(trk.artist || '').trim();
        const rawQuery = String(trk.query || '').trim();
        const artistes = parteixArtistes(rawArtist);
        const art1 = artistes[0] || '';
        const art1Curt = art1.split(/\s+(?:&|and|x|\+)\s+/i)[0].trim();
        const titolNet = senseAfegits(rawTitle) || rawTitle;
        const senseVer = senseVersio(titolNet);
        const titolCurt = (senseVer || titolNet).replace(/\s*[([][^)\]]*[)\]]/g, ' ').replace(/\s+[-–—:]\s+.*$/, '').replace(/\s+/g, ' ').trim();
        const titolBase = paraulesDe(titolCurt).some(w => w.length >= 2) ? titolCurt : titolNet;

        const out = [], vistes = new Set();
        const posa = q => {
            const c = String(q || '').trim();
            if (!c) return;
            const k = c.toLowerCase();
            if (!vistes.has(k)) { vistes.add(k); out.push(c); }
        };

        // Si la pista duia una consulta pròpia que no comença per l'artista, es respecta (netejada) al davant
        const teConsultaPropia = Boolean(rawQuery && (!art1 || !plega(rawQuery).startsWith(plega(art1))));
        if (teConsultaPropia) {
            posa(netejaSoulseek(senseAfegits(rawQuery) || rawQuery, { ascii: true }));
        }

        const cap = art1 ? art1 + ' ' : '';
        // 1. Consulta neta principal (sense «Remastered»/«feat.», apòstrof ASCII recte, accents llatins plegats)
        posa(netejaSoulseek(cap + (titolNet || rawQuery), { ascii: true, senseApostrof: false }));

        // 2. Variants habituals als arxius de Soulseek: sense apòstrof/elisió, «AC/DC» -> «ACDC», «Pt.» -> «Part», col·laboradors
        const combinat = cap + (titolNet || rawQuery);
        if (APOSTROFS.test(rawTitle + ' ' + rawArtist + ' ' + rawQuery) || combinat.includes("'")) {
            const senseElisio = treuElisions(combinat);
            posa(netejaSoulseek(senseElisio, { ascii: true, senseApostrof: true }));
            posa(netejaSoulseek(combinat, { ascii: true, senseApostrof: true }));
        }
        if (/\b\p{L}{1,3}\/\p{L}{1,3}\b/u.test(art1)) {
            posa(netejaSoulseek(art1.replace(/\//g, '') + ' ' + (titolBase || rawQuery), { ascii: true, senseApostrof: true }));
        }
        if (/\bpt\.?\s*(?:\d+|[ivx]+)\b/i.test(titolNet)) {
            posa(netejaSoulseek(cap + titolNet.replace(/\bpt\.?\s*(\d+|[ivx]+)\b/gi, 'Part $1'), { ascii: true, senseApostrof: true }));
        }
        if (titolBase !== titolNet || (art1Curt && art1Curt !== art1)) {
            posa(netejaSoulseek((art1Curt ? art1Curt + ' ' : '') + titolBase, { ascii: true, senseApostrof: true }));
        }
        if (artistes[1] && titolBase) {
            posa(netejaSoulseek(artistes[1] + ' ' + titolBase, { ascii: true, senseApostrof: true }));
        }
        // 3. Variant amb accents originals per a clients antics que no pleguen UTF-8
        posa(netejaSoulseek(cap + (titolNet || rawQuery), { ascii: false, senseApostrof: false }));

        return out.slice(0, 4);
    }

    /**
     * Agrupa la Biblioteca per llistes, segons el dlId de cada cançó. Només
     * surten les llistes amb alguna cançó baixada; una cançó pot ser en més
     * d'una. `loose` són les que no són de cap.
     */
    function groupLibrary(library, playlists) {
        const byId = new Map((library || []).map(x => [x.id, x]));
        const used = new Set();
        const groups = [];
        for (const playlist of playlists || []) {
            const ids = new Set();
            for (const trk of playlist.tracks || []) if (trk.dlId && byId.has(trk.dlId)) ids.add(trk.dlId);
            if (ids.size === 0) continue;
            for (const id of ids) used.add(id);
            groups.push({ playlist, items: [...ids].map(id => byId.get(id)) });
        }
        // Un arxiu que s'ha esborrat a mà i s'ha tornat a baixar té dues fitxes: la vella no és una altra cançó
        const cami = x => String(x.localPath || '').normalize('NFC'), vistos = new Set([...used].map(id => cami(byId.get(id))));
        const loose = (library || []).filter(x => {
            const p = cami(x);
            if (used.has(x.id) || (p && vistos.has(p))) return false;
            vistos.add(p);
            return true;
        });
        return { groups, loose };
    }

    /**
     * Picks the best untried peer from search result groups, skipping users that
     * already failed or stopped sharing this track, prioritizing immediately free slots,
     * shortest upload queues (`queueLen`), and peers not already busy downloading for us (`busyUsers`).
     */
    function pickFreshCandidate(groups, excludedUsers = new Set(), trk = null, busyUsers = null, peerStats = null) {
        if (!Array.isArray(groups)) return null;
        const volCanco = Boolean(trk && (trk.title || trk.query));
        let clausTitol = [], totesTitol = [], exactesTitol = [], paraulesVersio = [], artistes = [];
        let volEscombraria = false, volRemix = false, volInstrumental = false, volDirecte = false;
        let durada = 0;

        if (volCanco) {
            const titolNet = senseAfegits(trk.title) || String(trk.title || trk.query || '');
            const titolBase = senseVersio(titolNet) || titolNet;
            totesTitol = paraulesDe(treuElisions(titolBase));
            exactesTitol = [...new Set(paraulesDe(trk.title || ''))];
            const setBase = new Set(totesTitol);
            paraulesVersio = exactesTitol.filter(w => !setBase.has(w));
            const importants = totesTitol.filter(w => w.length >= 3 && !MOTS_BUITS.has(w));
            const mitjanes = totesTitol.filter(w => w.length >= 2);
            clausTitol = importants.length ? importants : (mitjanes.length ? mitjanes : totesTitol);
            artistes = parteixArtistes(trk.artist).map(paraulesDe).filter(a => a.length > 0);
            const demanat = String(trk.title || '') + ' ' + String(trk.query || '');
            volEscombraria = /\b(karaoke|tribute|8d|nightcore|sped\s*up|slowed|acapella|a\s*cappella)\b/i.test(demanat);
            volRemix = /\b(remix|rmx|bootleg|mashup|rework|vip)\b/i.test(demanat);
            volInstrumental = /\b(instrumental)\b/i.test(demanat);
            volDirecte = /\b(live|acoustic|unplugged)\b/i.test(demanat);
            durada = Number(trk.duration) || 0;
        }

        const pool = [];
        for (const g of groups) {
            const peers = Array.isArray(g.peers) && g.peers.length > 0 ? g.peers : (g.best ? [g.best] : []);
            for (const p of peers) {
                if (!p || !p.username || excludedUsers.has(p.username)) continue;
                const st = peerStats && peerStats.get(p.username);
                if (st && st.blocked) continue;
                if (p.playable === false) continue;
                if (!volCanco) {
                    pool.push({ p, rel: 0 });
                    continue;
                }
                const nomArxiu = p.title || String(p.filename || '').split(/[\\/]/).pop().replace(/\.[a-z0-9]{2,5}$/i, '');
                const camiComplet = [nomArxiu, p.album || g.album, p.filename].filter(Boolean).join(' ');
                if (!volEscombraria && /\b(karaoke|tribute(?:\s+to)?|8d\s+audio|nightcore|sped\s*up|slowed(?:\s*[+&]\s*reverb)?|acapella|a\s*cappella)\b/i.test(camiComplet)) {
                    continue;
                }
                const setArxiu = new Set(paraulesAmpliades(nomArxiu));
                const setCami = new Set(paraulesAmpliades(camiComplet));
                if (clausTitol.length > 0) {
                    const curt = clausTitol.length === 1 && clausTitol[0].length <= 3;
                    let encerts = 0;
                    for (const w of clausTitol) {
                        if (setArxiu.has(w) || (!curt && w.length >= 5 && [...setArxiu].some(x => x.length >= 5 && (x.startsWith(w) || w.startsWith(x))))) {
                            encerts++;
                        }
                    }
                    const minim = clausTitol.length <= 2 ? clausTitol.length : Math.ceil(clausTitol.length * 0.6);
                    if (encerts < minim) continue;
                }
                let rel = 0;
                const esFontWeb = String(p.username).startsWith('@');
                if (artistes.length > 0) {
                    const textCami = [...setCami].join(' ');
                    const curtTitol = totesTitol.length <= 1;
                    const artOk = curtTitol
                        ? artistes.some(a => a.every(w => setCami.has(w)))
                        : artistes.some(a => significativesArtista(a).some(w => textCami.includes(w)));
                    if (!artOk && (curtTitol || esFontWeb)) continue;
                    rel += artOk ? 250 : -300;
                }
                if (esFontWeb) rel -= 45;
                if (!volRemix && /\b(remix|rmx|bootleg|mashup|rework|vip)\b/i.test(nomArxiu)) rel -= 1300;
                if (!volInstrumental && /\b(instrumental)\b/i.test(nomArxiu)) rel -= 1300;
                if (!volDirecte && /\b(live|acoustic|unplugged)\b/i.test(nomArxiu)) rel -= 900;
                if (paraulesVersio.length > 0 && paraulesVersio.every(w => setCami.has(w))) rel += 1400;
                else if (exactesTitol.length > 0 && exactesTitol.every(w => setArxiu.has(w))) rel += 40;
                const pDur = Number(p.duration || g.duration) || 0;
                if (durada > 0 && pDur > 0) {
                    const diff = Math.abs(pDur - durada);
                    if (diff <= 8) rel += 35;
                    else if (diff <= 20) rel += 15;
                    else if (diff > 120) rel -= 800;
                }
                pool.push({ p, rel });
            }
        }
        if (pool.length === 0) return null;
        const peerRank = x => {
            const esWeb = String(x.p.username).startsWith('@');
            const busy = esWeb ? 0 : ((busyUsers && busyUsers.get(x.p.username)) || 0);
            const qLen = Math.max(0, Number(x.p.queueLen) || 0);
            const st = peerStats && peerStats.get(x.p.username);
            const rep = st ? Math.min(420, (st.ok || 0) * 140) - Math.min(1650, (st.fail || 0) * 550) : 0;
            return (x.p.slotFree ? 1200 : 0)
                - Math.min(700, qLen * 18)
                - busy * 650
                + rep
                + (Number(x.p.score) || 0)
                + x.rel;
        };
        pool.sort((a, b) => peerRank(b) - peerRank(a));
        const ordenats = pool.map(x => x.p);
        return { best: ordenats[0], peers: ordenats.slice(0, 25) };
    }

    function tr(lang) {
        return TRACKS_I18N[lang] || TRACKS_I18N.en;
    }

    function getNativePlugin() {
        if (typeof window === 'undefined') return null;
        const C = window.Capacitor;
        if (!C || !C.isNativePlatform || !C.isNativePlatform() || !C.Plugins) return null;
        if (C.isPluginAvailable && !C.isPluginAvailable('Tracks')) return null;
        return C.Plugins.Tracks || null;
    }

    // ---------- Repintat ----------

    const nomsData = el => el.getAttributeNames().filter(n => n.startsWith('data-')).sort().join();
    /** El mateix element, amb les mateixes accions: es pot aprofitar. */
    const aprofitable = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName
        && (a.nodeType !== 1 || (a.id === b.id && nomsData(a) === nomsData(b)));

    function igualaNode(vell, nou) {
        if (vell.nodeType !== 1) {
            if (vell.nodeValue !== nou.nodeValue) vell.nodeValue = nou.nodeValue;
            return;
        }
        for (const n of vell.getAttributeNames()) if (!nou.hasAttribute(n)) vell.removeAttribute(n);
        for (const n of nou.getAttributeNames()) {
            const v = nou.getAttribute(n), abans = vell.getAttribute(n);
            if (abans === v) continue;
            // El compte enrere ja corre: canviar-li el retard el faria saltar
            if (n === 'style' && /^--fet/.test(v) && /^--fet/.test(abans || '')) continue;
            vell.setAttribute(n, v);
            if (n === 'value' && 'value' in vell && vell.value !== v) vell.value = v;
        }
        igualaFills(vell, nou);
    }

    function igualaFills(vell, nou) {
        const ambClau = new Map();
        for (const f of vell.children) if (f.dataset && f.dataset.fila) ambClau.set(f.dataset.fila, f);
        // Primer fora les que ja no hi són: així les altres no s'han de moure
        const claus = new Set([...nou.children].map(f => f.dataset && f.dataset.fila));
        for (const [k, f] of ambClau) if (!claus.has(k)) f.remove();
        let ara = vell.firstChild;
        for (const n of [...nou.childNodes]) {
            const clau = n.nodeType === 1 && n.dataset ? n.dataset.fila : '';
            const seu = clau ? ambClau.get(clau) : (ara && !(ara.nodeType === 1 && ara.dataset && ara.dataset.fila) ? ara : null);
            if (seu && aprofitable(seu, n)) {
                if (seu === ara) ara = ara.nextSibling;
                else vell.insertBefore(seu, ara);
                igualaNode(seu, n);
            } else {
                vell.insertBefore(n, ara);
                if (seu && seu === ara) { ara = ara.nextSibling; seu.remove(); }
            }
        }
        while (ara) { const seg = ara.nextSibling; ara.remove(); ara = seg; }
    }

    /**
     * Posa `html` a `el` canviant només el que és diferent. Refer-ho tot a cada
     * avís del motor tornava a carregar les portades i reiniciava les llums:
     * es veia parpellejar.
     */
    function posaHtml(el, html) {
        if (typeof document === 'undefined' || !el.firstChild) { el.innerHTML = html; return; }
        const motlle = document.createElement('template');
        motlle.innerHTML = html;
        igualaFills(el, document.importNode(motlle.content, true));
    }

    // ---------- Browser UI Controller ----------

    function createUI({ onPlayTrack, onStopTrack, onResumeTrack, onPreferides = () => {}, onBiblioteca = () => {}, onPortada = () => {}, onPropia = () => {}, onNom = () => {}, onAuto = null, onDisc = () => {}, demanaDeezer = deezerAillat, demanaItunes = itunesCors, tornaEnMs = 5000, portadesCadaMs = 400, cercaCadaMs = 2400, pollCercaMs = 1100, cuaCanviMs = 35000, reintentLlistaMs = 22000, carpeta = null, desaFitxer = null, getLang, toast }) {
        const native = getNativePlugin();
        const LS_KEY = 'radioTracksConn';
        const LS_PL_KEY = 'radioTracksPlaylist';
        let conn = { url: 'http://127.0.0.1:8765', token: '' };
        try {
            const saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
            if (saved && typeof saved === 'object') conn = { url: saved.url || conn.url, token: saved.token || '' };
        } catch {}
        // Auto-configure from same-origin bootstrap or one-tap pairing link
        const boot = (typeof window !== 'undefined' && window.__TRACKS_BOOTSTRAP__) || null;
        if (boot && boot.sameOrigin && typeof location !== 'undefined') {
            conn.url = location.origin;
            if (boot.token) conn.token = boot.token;
        }
        if (typeof location !== 'undefined' && location.search) {
            const paired = extractPairingParams(location.search);
            if (paired) {
                if (paired.url) conn.url = paired.url;
                if (paired.token) conn.token = paired.token;
                try {
                    localStorage.setItem(LS_KEY, JSON.stringify(conn));
                    const cleanUrl = new URL(location.href);
                    cleanUrl.searchParams.delete('tracksUrl');
                    cleanUrl.searchParams.delete('tracksToken');
                    history.replaceState(null, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
                } catch {}
            }
        }

        const state = {
            subTab: 'search', // search | transfers | library | favs | community | settings | browse
            authMode: 'signup', // default to 10-second signup for new users; auto-switches to login if saved user exists
            showPass: false,
            submittingAuth: false,
            showAdvanced: false,
            status: 'disconnected',
            engineInfo: null,
            config: null,
            searchToken: null,
            searchQuery: '',
            filters: { format: 'all', freeSlotOnly: false, minBitrate: 0, maxBitrate: 0 },
            searchGroups: [],
            totalRaw: 0,
            searching: false,
            expandedGroups: new Set(),
            downloads: [],
            uploads: [],
            library: [],
            libFilter: '',
            nova: null, // la llista que s'està creant: { nom, cover }
            edita: null, // la que canvia de nom: { id, nom }
            copiat: '', // la que s'acaba de copiar
            menu: '', // el menú obert: «copia|llista», «llista|…», «canco|llista|cançó», «dir|carpeta» o «dirc|cançó»
            tria: null, // la carpeta de què es tria el que se'n veurà: { k, nova, fora, obertes }
            titol: null, // la cançó que canvia de títol: { clau, id, nom }
            libOpen: new Set(), // seccions desplegades a la Biblioteca (les soltes ho són si no hi ha «-soltes»)
            playingId: null,
            pausedId: null, // en pausa: el mateix botó la continua
            rooms: { joined: [], available: [] },
            activeRoom: '',
            pmThreads: [],
            friends: [],
            wishlist: [],
            browse: null, // { username, dirs, info }
            playlist: null,
            playlists: [],
            llistes: [], llistaOberta: null, totesLlistes: '', blocs: {}, totesCarpetes: false, // `blocs`: els que la persona ha obert o plegat · àlbums i llistes de Deezer que lliguen amb el que s'ha buscat
            enllac: null, // el de Spotify que hi ha al quadre: { tipus, url, carrega, dades, error }
            bulk: new Map(), // pl.id -> la passada que l'està baixant sencera; n'hi pot haver més d'una alhora
            queue: { active: false, shuffle: false, order: [], cursor: -1, currentDlId: null, runId: 0 },
            error: '',
        };
        /** Una llista desada, tal com es fa servir aquí. */
        function llistaDe(p, idx = 1) {
            return {
                id: p.id || ('pl-' + Date.now() + '-' + idx),
                name: p.name || 'Spotify Playlist',
                cover: p.cover || '',
                cover0: p.cover0 || '',
                nom0: p.nom0 || '',       // com es deia en importar-la
                origen: p.origen || undefined, // la carpeta de Soulseek d'on ve
                url: /^https:\/\//.test(p.url || '') ? p.url : '',
                type: p.type || 'playlist',
                fav: Boolean(p.fav),
                expanded: p.expanded !== false && idx === 0,
                tracks: p.tracks.map(t => ({ ...t, status: 'pending', dlId: t.dlId || null, trackUuid: null, progress: 0, speed: 0, badge: '' })),
            };
        }
        try {
            const rawSaved = JSON.parse(localStorage.getItem(LS_PL_KEY) || 'null');
            const arr = Array.isArray(rawSaved) ? rawSaved : (rawSaved && Array.isArray(rawSaved.tracks) ? [rawSaved] : []);
            state.playlists = arr
                .filter(p => p && Array.isArray(p.tracks))   // buida també: s'hi poden arrossegar cançons
                .map((p, idx) => llistaDe(p, idx));
            if (state.playlists.length > 0) state.playlist = state.playlists[0];
        } catch {}

        const tenienBaixades = state.playlists.some(pl => pl.tracks.some(x => x.dlId));   // tal com es van deixar

        const LS_OBERTES = 'radioBibObertes';
        try { state.libOpen = new Set([].concat(JSON.parse(localStorage.getItem(LS_OBERTES) || '[]') || [])); } catch {}
        const clauOberta = id => (id === SOLTES ? '-' + id : id);
        const esOberta = id => state.libOpen.has(clauOberta(id)) !== (id === SOLTES);
        /** Desplega o plega una secció, i ho recorda per a l'altre dia. */
        function obreSeccio(id, si = !esOberta(id)) {
            if (si === (id !== SOLTES)) state.libOpen.add(clauOberta(id)); else state.libOpen.delete(clauOberta(id));
            try { localStorage.setItem(LS_OBERTES, JSON.stringify([...state.libOpen])); } catch {}
        }

        const desades = (enCurs = false) => state.playlists.map(pl => ({
            id: pl.id,
            name: pl.name,
            cover: pl.cover,
            cover0: pl.cover0 || undefined,
            nom0: pl.nom0 || undefined,
            url: pl.url || undefined,
            type: pl.type,
            origen: pl.origen || undefined,
            fav: pl.fav || undefined,
            expanded: Boolean(pl.expanded),
            tracks: pl.tracks.map(t => ({ title: t.title, artist: t.artist, duration: t.duration, durationMs: t.durationMs, query: t.query, cover: t.cover || undefined, fitxer: t.fitxer || undefined, dlId: (!(enCurs && baixant(t.dlId)) && t.dlId) || undefined })),
        }));
        const baixant = id => state.downloads.some(d => d.id === id && d.state !== 'completed');

        function savePlaylistLocal() {
            comparteix();
            try {
                localStorage.setItem(LS_PL_KEY, JSON.stringify(desades()));
                return true;
            } catch { return false; }
        }

        // ---------- Les mateixes llistes a l'app del Mac i a cada navegador ----------
        // El motor en guarda la còpia comuna (/api/llistes); com s'ajunten, a llistes-comunes.js.
        let desadesLlegides = false;
        const LS_COMUNES = 'radioTracksComunes';
        let acord = {}, tornComunes = 0, ajuntant = null, unaAltra = false, senseComunes = false;
        try { acord = JSON.parse(localStorage.getItem(LS_COMUNES) || '{}') || {}; } catch {}
        const lesMeves = () => JSON.parse(JSON.stringify([{ id: PREFERIDES, tracks: favs }, ...desades(true)]));
        /** D'aquí una estona, i només si aquí hi ha res de nou (o `mira`: potser és l'altre qui en té). */
        function comparteix(mira = false) {
            if (native || !desadesLlegides || senseComunes) return;
            if (mira) { clearTimeout(tornComunes); tornComunes = 0; return ajuntaComunes(); }
            if (tornComunes) return;
            tornComunes = setTimeout(() => {
                tornComunes = 0;
                const ara = LlistesComunes.petges(lesMeves()), ids = Object.keys(ara);
                if (ids.length !== Object.keys(acord).length || ids.some(id => ara[id] !== acord[id])) ajuntaComunes();
            }, 1200);
        }
        // En tornar a aquesta finestra: potser s'han canviat a l'altra
        if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('focus', () => comparteix(true));
        async function ajuntaComunes() {
            if (ajuntant) { unaAltra = true; return ajuntant; }
            ajuntant = (async () => {
                let comu = await api('/api/llistes');
                for (let i = 0; i < 5 && Array.isArray(comu.llistes); i++) {
                    const { llistes, canvia, puja } = LlistesComunes.ajunta(lesMeves(), comu.llistes, comu.rev ? acord : {});
                    if (canvia && !posaComunes(llistes)) return;
                    const r = puja ? await api('/api/llistes', { method: 'PUT', body: { base: comu.rev, llistes } }) : comu;
                    if (r.conflicte) { comu = r; continue; }
                    acord = LlistesComunes.petges(llistes);
                    try { localStorage.setItem(LS_COMUNES, JSON.stringify(acord)); } catch {}
                    return;
                }
            })().catch(e => { if (/404|not found/i.test(e.message)) senseComunes = true; });   // una app d'abans: cadascú amb les seves
            await ajuntant;
            ajuntant = null;
            if (unaAltra) { unaAltra = false; return ajuntaComunes(); }
        }
        /** Posa aquí el que ha quedat, sense tallar la que sona. Fals si no s'ha pogut desar. */
        function posaComunes(llistes) {
            const abans = new Map(lesMeves().map(x => [x.id, LlistesComunes.petja(x)])), eren = state.playlists;
            const noves = llistes.filter(x => x.id !== PREFERIDES).map(x => {
                const pl = eren.find(y => y.id === x.id);
                if (pl && abans.get(x.id) === LlistesComunes.petja(x)) return pl;
                const nova = llistaDe(x);
                if (!pl) return nova;
                const clau = t => t.dlId || t.query || t.title, hi = new Map(pl.tracks.map(t => [clau(t), t]));
                const tracks = nova.tracks.map(t => hi.get(clau(t)) || t);
                refaLlista(pl, tracks);
                const { name, cover, cover0, nom0, url, type, fav } = nova;
                return Object.assign(pl, { name, cover, cover0, nom0, url, type, fav });
            });
            for (const pl of eren) if (!noves.includes(pl)) removePlaylist(pl.id);
            state.playlists = noves;
            if (!state.playlist) state.playlist = noves[0] || null;
            const pref = llistes.find(x => x.id === PREFERIDES);
            if (pref) { favs = pref.tracks.filter(f => f && f.id); desaFavs(); }
            syncPlaylistWithLibrary();
            const be = savePlaylistLocal();
            if (!be) notify('⚠ ' + lang().noDesa);
            omplePortades(); onPreferides(); onBiblioteca();
            render();
            return be;
        }

        // ---------- Preferides de Spoty ----------
        // Les cançons es desen aquí i les llistes porten la marca `fav`. No tenen res a
        // veure amb les emissores preferides de la ràdio, ni el seu límit.
        const LS_FAVS = 'radioTracksFavs';
        const PREFERIDES = 'preferides', SOLTES = 'soltes', TRIA = 'tria:';
        let favs = [];                                   // [{ id, title }], la darrera al davant
        try { favs = (JSON.parse(localStorage.getItem(LS_FAVS) || '[]') || []).filter(f => f && f.id); } catch {}
        const prefs = { id: PREFERIDES, name: '', tracks: [] };   // fa de llista, per poder-la fer sonar
        const desaFavs = () => { try { localStorage.setItem(LS_FAVS, JSON.stringify(favs)); } catch {} comparteix(); };
        const idDe = uuid => String(uuid || '').replace(/^trk-/, '');
        const esPreferida = uuid => favs.some(f => f.id === idDe(uuid));

        /** Les preferides que hi ha baixades. Si se n'ha tornat a baixar una, té un altre codi: es busca pel títol. */
        function cansPreferides() {
            const surten = [];
            let canvi = false;
            for (const f of favs) {
                let x = state.library.find(y => y.id === f.id);
                if (!x && f.title && (x = state.library.find(y => y.title === f.title && !favs.some(g => g.id === y.id)))) { f.id = x.id; canvi = true; }
                if (x) surten.push(x);
            }
            if (canvi) desaFavs();
            return surten;
        }

        function refaPreferides() {
            const cans = cansPreferides();
            if (cans.length === prefs.tracks.length && cans.every((x, i) => prefs.tracks[i].dlId === x.id)) return;
            refaLlista(prefs, cans.map(x => prefs.tracks.find(y => y.dlId === x.id) || comAPista(x)));
        }

        /** El cor d'una cançó. Torna si ha quedat com a preferida. */
        function commutaPreferida(station) {
            const id = idDe(station.stationuuid), hiEra = esPreferida(id);
            if (esDeCarpeta(id)) { notify(lang().carpetaCor); return false; }
            const item = state.library.find(x => x.id === id);
            favs = hiEra ? favs.filter(f => f.id !== id) : [{ id, title: (item && item.title) || station.name || '' }, ...favs];
            desaFavs();
            refaPreferides();
            render();
            onPreferides();
            return !hiEra;
        }

        // ---------- El títol que hi ha posat qui escolta ----------
        // Amb el motor de l'ordinador, també és el nom de l'arxiu, i el mateix a tot arreu (`x.nom`). Al mòbil només canvia
        // el que es veu. Per saber de quina llista és cada cançó se segueix mirant el seu títol de sempre.
        const LS_NOMS = 'radioTracksNoms';
        let noms = {};                                   // id → títol
        try { noms = JSON.parse(localStorage.getItem(LS_NOMS) || '{}') || {}; } catch {}
        const nomDe = x => x.nom || noms[x.id] || estandard(x);
        /** Els noms que es veuen, al motor: ell els posa als arxius. */
        const desaNoms = xs => api('/api/library/noms', { method: 'POST', body: { noms: xs } });
        /** Un cop el disc va ordenat com la Biblioteca, les que encara no tenen nom posat: es baixen amb el que duien. */
        function enviaNoms() {
            if (native || !state.config || !state.config.ordenada) return;
            const xs = state.library.filter(x => !x.nom && nets[x.id] !== undefined);
            if (!xs.length) return;
            const nous = Object.fromEntries(xs.map(x => [x.id, nomDe(x)]));
            desaNoms(nous).then(() => { for (const x of xs) x.nom = nous[x.id]; }, () => {});
        }

        // ---------- «Artista - Títol (Mescla)», totes iguals ----------
        // El que cada fitxer porta escrit a dins es llegeix un sol cop, a estones, i es recorda ja posat en net.
        const LS_NETS = 'radioTracksNets', CAP = 262144;
        let nets = {};                                   // id → títol en net; '' si a dins no hi diu res
        try { nets = JSON.parse(localStorage.getItem(LS_NETS) || '{}') || {}; } catch {}
        const delFitxer = new Map();                     // mentre no s'ha llegit: el que es pot treure del nom
        let mirantNoms = false;
        const cruDe = x => x.title || x.titol || x.filename || '';
        const albumDe = x => x.album || String(x.sub || '').split(' · ').slice(0, -1).join(' · ');
        function estandard(x) {
            if (nets[x.id]) return nets[x.id];
            const { trk } = aLaLlista(x.id), clau = [x.id, cruDe(x), trk && trk.artist, trk && trk.title].join('|');
            if (!delFitxer.has(clau)) { if (delFitxer.size > 20000) delFitxer.clear(); delFitxer.set(clau, Noms.estandard({ nom: cruDe(x), album: albumDe(x), pista: trk })); }
            return delFitxer.get(clau);
        }
        /** Els primers bytes d'una cançó, i prou. */
        async function capDe(x, n = CAP) {
            if (carpeta && carpeta.te(x.id)) return carpeta.cap(x.id, n);
            const r = await fetch(adrecaDe(x));
            if (!r.ok || !r.body) throw new Error('cap ' + r.status);
            return Noms.primers(r.body, n);
        }
        /** Llegeix les que encara no se sap com es diuen, d'una en una, sense fer esperar res. */
        async function aprenNoms() {
            if (mirantNoms) return;
            mirantNoms = true;
            const fallen = new Set();
            let nous = 0;
            const desa = () => { try { localStorage.setItem(LS_NETS, JSON.stringify(nets)); } catch {} };
            try {
                for (;;) {
                    const x = laPrimera(totesHi(), y => nets[y.id] === undefined && !fallen.has(y.id));
                    if (!x || fallen.size > 5) break;
                    try {
                        const e = Noms.etiquetes(await capDe(x)), abans = nomDe(x);
                        nets[x.id] = e ? Noms.estandard({ nom: cruDe(x), album: albumDe(x), etiquetes: e, pista: aLaLlista(x.id).trk }) : '';
                        if (nomDe(x) !== abans) { onNom(x.id, nomDe(x)); nous++; }
                    } catch { fallen.add(x.id); }
                    if (nous && nous % 25 === 0) { nous = 0; desa(); scheduleRender(); }
                    await new Promise(ok => setTimeout(ok, 15));
                }
            } finally { mirantNoms = false; desa(); if (nous) scheduleRender(); enviaNoms(); }
        }

        /** Canvia el títol d'una cançó; buit, torna el de sempre. */
        function posaTitol(id, nom) {
            const item = troba(id), nou = String(nom || '').replace(/\s+/g, ' ').trim().slice(0, 200);
            if (!item || nou === nomDe(item)) return;
            const seu = estandard(item);
            if (!nou || nou === seu) delete noms[id]; else noms[id] = nou;
            if (!native && state.config && state.config.noms && state.library.includes(item)) {
                item.nom = nou || seu;
                desaNoms({ [id]: item.nom }).catch(e => notify('⚠ ' + e.message));
            }
            try { localStorage.setItem(LS_NOMS, JSON.stringify(noms)); } catch {}
            if (portades[id] === '') { delete portades[id]; portadesNoAbans = 0; }   // amb un nom més bo, potser ara es troba
            onNom(id, nomDe(item));
            render();
        }

        // ---------- La portada de cada cançó ----------
        const LS_PORTADES = 'radioTracksPortades';
        let portades = {};                               // id → adreça; '' si no se n'ha trobat cap
        try { portades = JSON.parse(localStorage.getItem(LS_PORTADES) || '{}') || {}; } catch {}
        const desaPortades = () => { try { localStorage.setItem(LS_PORTADES, JSON.stringify(portades)); } catch {} };
        let omplint = false, portadesNoAbans = 0;
        const mirades = new Set();                       // d'una llista i sense portada: un cop per sessió

        /** On surt una cançó: la seva fitxa i la llista que la té. */
        function aLaLlista(id) {
            for (const pl of state.playlists) {
                const trk = pl.tracks.find(x => x.dlId === id);
                if (trk) return { pl, trk };
            }
            return {};
        }

        /** La seva; mentre no se sap, o si no n'hi ha, la de la llista. */
        const portadaDe = id => portades[id] || portadaLlista(state.playlists.find(pl => portadaLlista(pl) && pl.tracks.some(x => x.dlId === id))) || '';
        /** La que va venir amb la llista. La imatge que hi posa l'usuari és un `data:` i no es pot enviar a un altaveu. */
        const portadaLlista = pl => (pl && [pl.cover0, pl.cover].find(x => /^https?:/.test(x || ''))) || '';

        // La que porta el mateix fitxer és la seva de debò: a la pantalla passa davant de la que es troba pel nom, que pot ser la d'un altre
        // disc. Es llegeix un sol cop i se'n desa una de petita. L'altra encara cal: una tele o un altaveu volen una adreça de la xarxa.
        const LS_PROPIES = 'radioTracksPropies', MAX_PROPIA = 12e6, clauPropia = id => 'https://propia.invalid/' + encodeURIComponent(id);
        let propies = {}, mirantPropies = false;         // id → 1 si en porta, 0 si no
        try { propies = JSON.parse(localStorage.getItem(LS_PROPIES) || '{}') || {}; } catch {}
        const desaPropies = () => { try { localStorage.setItem(LS_PROPIES, JSON.stringify(propies)); } catch {} };
        const vistes = new Map(), llegint = new Map();   // id → adreça de la copia oberta; id → el que s'està llegint
        const portadaVista = id => vistes.get(id) || portadaDe(id);

        async function llegeixPropia(x) {
            let n = CAP, r = null;
            for (let v = 0; v < 6 && n <= MAX_PROPIA; v++) {
                const cap = await capDe(x, n);
                r = Noms.imatge(cap);
                if (!r || !r.cal) break;
                if (cap.byteLength < n) { r = null; break; }                  // el fitxer s'acaba abans del que diu
                n = Math.max(r.cal, n + 1); r = null;
            }
            if (r) await (await caches.open(MEM_PORTADES)).put(clauPropia(x.id), new Response(await redueix(new Blob([r.dades], { type: r.mena }))));
            propies[x.id] = r ? 1 : 0;
            return Boolean(r);
        }
        /** Si en porta, que sigui a punt per ensenyar-la. */
        async function ambPropia(x) {
            if (typeof caches === 'undefined' || !x || propies[x.id] === 0) return false;
            if (vistes.has(x.id)) return true;
            if (!llegint.has(x.id)) llegint.set(x.id, (async () => {
                let u = propies[x.id] ? await portadaDesada(clauPropia(x.id)) : '';
                if (!u && await llegeixPropia(x)) u = await portadaDesada(clauPropia(x.id));
                if (u) { vistes.set(x.id, u); onPropia(x.id); }
                return Boolean(u);
            })().finally(() => llegint.delete(x.id)));
            return llegint.get(x.id);
        }
        // Les que el DJ té ara a la vista: les seves portades van davant de tot
        let aLaVista = [];
        const totesHi = () => [...state.library, ...grupsCarpeta().flatMap(g => g.items)];
        const laPrimera = (xs, falta) => {
            for (const id of aLaVista) { const x = troba(id); if (x && falta(x)) return x; }
            return xs.find(y => y.id === state.playingId && falta(y)) || xs.find(falta);
        };
        /** Totes, d'una en una i sense pressa; les que es veuen i la que sona, primer. */
        async function aprenPropies() {
            if (mirantPropies || typeof caches === 'undefined') return;
            mirantPropies = true;
            const fallen = new Set();
            let noves = 0;
            try {
                for (;;) {
                    const x = laPrimera(totesHi(), y => propies[y.id] !== 0 && !vistes.has(y.id) && !fallen.has(y.id));
                    if (!x || fallen.size > 5) break;
                    const era = propies[x.id];
                    try { if (await ambPropia(x)) noves++; else if (propies[x.id] !== 0) fallen.add(x.id); } catch { fallen.add(x.id); }
                    if (noves && noves % 25 === 0) { noves = 0; desaPropies(); scheduleRender(); }
                    if (era === undefined) await new Promise(ok => setTimeout(ok, 40));
                }
            } finally { mirantPropies = false; desaPropies(); if (noves) scheduleRender(); omplePortades(); }
        }

        async function buscaPortada(id) {
            const { pl, trk } = aLaLlista(id);
            if (trk) mirades.add(id);
            const item = troba(id);
            let url = (trk && trk.cover) || (pl && pl.type === 'album' && portadaLlista(pl)) || '';
            if (!url) {
                const text = trk && trk.artist ? trk.artist + ' ' + trk.title : String((item && nomDe(item)) || '').replace(/^\d+[\s.-]+/, '');
                const netTitol = trk ? (senseAfegits(trk.title) || trk.title) : (senseAfegits(text) || text);
                const curt = trk && trk.artist ? trk.artist.split(',')[0] + ' ' + senseCua(netTitol) : senseCua(netTitol);
                if (curt) {
                    let haContestat = false, ultimErr = null;
                    try {
                        const dz = await demanaDeezer('search/track?limit=10&q=' + encodeURIComponent(curt));
                        haContestat = true;
                        url = triaPortada(dz && dz.data, text);
                    } catch (e) { ultimErr = e; }
                    if (!url) {
                        try {
                            const it = await demanaItunes('search?media=music&entity=song&limit=10&term=' + encodeURIComponent(curt));
                            if (it && Array.isArray(it.results)) {
                                haContestat = true;
                                url = triaPortadaItunes(it.results, text);
                            }
                        } catch (e) { ultimErr = ultimErr || e; }
                    }
                    if (!url && !haContestat && ultimErr) throw ultimErr;
                }
            }
            if (url) onPortada(id, url);
            if (url || portadaLlista(pl)) await desaPortada(url || portadaLlista(pl));
            portades[id] = url;
            desaPortades();
        }

        /**
         * D'una en una i sense pressa. Si falla (sense xarxa), es torna a provar més tard.
         * De les d'una carpeta teva, només es busquen les que no en porten cap a dins, i quan ja se sap com es diuen.
         */
        async function omplePortades() {
            if (omplint || Date.now() < portadesNoAbans) return;
            omplint = true;
            let noves = 0;
            const pinta = () => { if (noves) { noves = 0; scheduleRender(); } };
            try {
                for (;;) {
                    await new Promise(r => setTimeout(r, portadesCadaMs));
                    const deCarpeta = new Set(grupsCarpeta().flatMap(g => g.items).map(y => y.id));
                    // Una solta no sempre diu de qui és; quan entra en una llista, es torna a mirar
                    const falta = x => (deCarpeta.has(x.id)
                        ? !(x.id in portades) && !vistes.has(x.id) && (propies[x.id] === 0 || !mirantPropies) && (nets[x.id] !== undefined || !mirantNoms)
                        : !(x.id in portades) || (!portades[x.id] && !mirades.has(x.id) && aLaLlista(x.id).trk));
                    const x = laPrimera(totesHi(), falta);
                    if (!x) {
                        // Encara s'estan llegint fitxers: potser ara en surt alguna que no en porta
                        if (deCarpeta.size && (mirantPropies || mirantNoms)) { pinta(); continue; }
                        break;
                    }
                    await buscaPortada(x.id);
                    if (portades[x.id] && ++noves >= 8) pinta();
                }
            } catch { portadesNoAbans = Date.now() + 60000; }
            omplint = false;
            pinta();
        }

        /** Les carpetes teves: quan n'hi ha una de nova, se n'aprenen els noms i les portades. Un sol cop, vingui de la Biblioteca o del DJ. */
        let vigilada = false;
        const aprenCarpetes = () => { aprenNoms(); aprenPropies(); if (grupsCarpeta().length) omplePortades(); };
        function vigilaCarpetes() {
            if (vigilada || !carpeta) return;
            vigilada = true;
            carpeta.escolta(() => { scheduleRender(); aprenCarpetes(); });
            carpeta.recorda().catch(() => {});
        }

        /** Les de les cançons esborrades, fora; la imatge també, si no la fa servir ningú més. */
        function oblidaPortades(ids) {
            const eren = new Set([...ids].map(id => portades[id]).filter(Boolean));
            for (const id of ids) {
                delete portades[id]; delete noms[id]; delete nets[id]; delete propies[id];
                if (vistes.has(id)) URL.revokeObjectURL(vistes.get(id));
                vistes.delete(id);
                if (typeof caches !== 'undefined') caches.open(MEM_PORTADES).then(c => c.delete(clauPropia(id))).catch(() => {});
            }
            desaPropies();
            desaPortades();
            try { localStorage.setItem(LS_NOMS, JSON.stringify(noms)); } catch {}
            const queden = new Set([...Object.values(portades), ...state.playlists.map(portadaLlista)]);
            if (typeof caches === 'undefined') return;
            for (const url of eren) if (!queden.has(url)) caches.open(MEM_PORTADES).then(c => c.delete(url)).catch(() => {});
        }

        function syncPlaylistWithLibrary() {
            const perId = new Map(), perFitxer = new Map();
            for (const x of state.library) { if (!perId.has(x.id)) perId.set(x.id, x); if (!perFitxer.has(x.filename)) perFitxer.set(x.filename, x); }
            for (const pl of state.playlists) {
                if (!pl || !Array.isArray(pl.tracks)) continue;
                for (const trk of pl.tracks) {
                    if (trk.status === 'playing' || trk.status === 'searching' || trk.status === 'downloading') continue;
                    const hit = perId.get(trk.dlId) || (trk.fitxer ? perFitxer.get(trk.fitxer) : findLibraryMatch(state.library, trk));
                    if (hit) {
                        trk.dlId = hit.id;
                        trk.trackUuid = 'trk-' + hit.id;
                        trk.status = 'ready';
                        trk.progress = 1;
                        trk.badge = formatBadge({ ext: String(hit.localPath || hit.filename || '').split('.').pop(), bitrate: hit.bitrate });
                    }
                }
            }
            refaPreferides();
            savePlaylistLocal();
            omplePortades();
        }

        let esborrant = 0;
        /** Esborra cançons de la Biblioteca, arxiu inclòs, i les treu de les llistes on són. */
        async function deleteFromLibrary(ids) {
            const gone = new Set();
            // El motor avisa que la Biblioteca ha canviat, i un d'abans ho fa per cada cançó: repassar-la i repintar-la cada cop
            // deixava l'app encallada. Es mira un sol cop, al final.
            esborrant++;
            try {
                if (!native && ids.length > 1 && state.config && state.config.esborra) {
                    try { for (const id of (await api('/api/library/esborra', { method: 'POST', body: { ids } })).ids) gone.add(id); } catch {}
                } else for (const id of ids) {
                    try {
                        await api('/api/library/' + id + '?deleteFile=1', { method: 'DELETE' });
                        gone.add(id);
                    } catch {}
                }
            } finally { esborrant--; }
            if (gone.has(state.playingId) || gone.has(state.pausedId)) stopActiveTrack();
            for (const pl of state.playlists) {
                // Esborrada a mà no és que falti: surt de la llista, i no es torna a demanar de baixar
                const seves = pl.tracks.filter(x => gone.has(x.dlId));
                for (const x of seves) Object.assign(x, { status: 'pending', dlId: null });
                if (seves.length) treuEntrades(pl, seves);
            }
            state.library = state.library.filter(x => !gone.has(x.id));
            oblidaPortades(gone);
            refaPreferides();
            savePlaylistLocal();
            if (gone.size < ids.length) notify('⚠ ' + lang().libDelFail.replace('{n}', ids.length - gone.size));
            await loadAll();
        }

        let container = null;
        const armat = Botons.creaArmat({ onCanvi: () => render() });
        let ws = null;
        let wsRetry = null;
        let nativeListenerAdded = false;
        let autoLoginTried = false;

        // ---------- Entrar sol (app d'Android) ----------
        // El motor prova d'entrar un cop en arrencar. Si llavors no hi ha xarxa, o si
        // Android talla la connexió amb l'app al fons, ningú no hi tornava i calia prémer
        // "Entrar". Amb les dades desades, s'hi torna sol fins que entra.
        const ESPERES = [2, 5, 10, 20, 30];   // segons entre intents
        const PENJADA = 40;                   // segons sense resposta: es torna a començar
        let tabTriada = false;                // ha triat una pestanya: no se la mou de lloc
        let entraTimer = null, entraIntents = 0, comprovant = false;
        let noEntris = '';                    // 'clau' (dades dolentes), 'usuari' (ho ha triat), 'altre' (un altre aparell)

        const potEntrarSol = () => Boolean(native && state.config && state.config.username && state.config.hasPassword
            && !noEntris && !state.submittingAuth);

        function programaEntrada(segons, penjada = false) {
            clearTimeout(entraTimer);
            entraTimer = setTimeout(() => entraSol(penjada), segons * 1000);
        }

        /** Què toca fer segons com ha quedat la connexió. */
        function miraEntrada(st) {
            if (!native || !st) return;
            const err = String(st.lastError || '');
            if (st.status === 'connected') {
                clearTimeout(entraTimer);
                entraIntents = 0;
                noEntris = '';
                return;
            }
            if (st.status === 'error' && /INVALID|BANNED/i.test(err)) {
                noEntris = 'clau';
                state.authMode = state.submittingAuth ? state.authMode : 'login';
                state.error = friendlyAuthError(err, state.authMode === 'signup', lang());
            } else if (st.status === 'error' && err === 'RELOGGED') noEntris = 'altre';
            if (!potEntrarSol()) { clearTimeout(entraTimer); return; }
            if (st.status === 'connecting') programaEntrada(PENJADA, true);
            else programaEntrada(ESPERES[Math.min(entraIntents, ESPERES.length - 1)]);
        }

        /** `hiEs`: la persona acaba d'obrir l'app; encara que un altre aparell l'hagués fet fora, hi torna. */
        async function entraSol(penjada = false, hiEs = false) {
            clearTimeout(entraTimer);
            if (!native || comprovant) return;
            comprovant = true;
            let st;
            try { st = await api('/api/status'); } catch { st = { status: 'error' }; } finally { comprovant = false; }
            const canvia = st.status !== state.status;
            state.engineInfo = st;
            state.status = st.status || 'disconnected';
            miraEntrada(st);
            if (hiEs && noEntris === 'altre') noEntris = '';
            if (st.status === 'connected' || (st.status === 'connecting' && !penjada) || !potEntrarSol()) {
                if (canvia) render();
                return;
            }
            entraIntents++;
            obreDesades();
            state.status = 'connecting';
            state.error = '';
            programaEntrada(PENJADA, true);
            render();
            // Com acaba ho diuen els avisos d'estat; això és per si algun es perd
            api('/api/connect', { method: 'POST' }).catch(e => ({ status: 'error', lastError: e.message })).then(r => {
                if (!r || !r.status || state.status !== 'connecting') return;
                state.engineInfo = r;
                state.status = r.status;
                miraEntrada(r);
                render();
            });
        }

        // ---------- Tornar a entrar sol (app del Mac) ----------
        // Si la xarxa no deixa arribar a Soulseek, s'hi torna quan canvia i de tant en tant. Sense repintar fins que
        // hi és: potser algú està escrivint la contrasenya
        const CADA_MAC = [5, 15, 30, 60];     // segons entre intents: si era un tall curt, de seguida
        let macTimer = null, macEscolta = false, macIntents = 0;
        const programaMac = () => { clearTimeout(macTimer); macTimer = setTimeout(tornaAlMac, CADA_MAC[Math.min(macIntents++, CADA_MAC.length - 1)] * 1000); };
        async function tornaAlMac() {
            clearTimeout(macTimer);
            const pot = () => !native && !noEntris && !state.submittingAuth && state.status !== 'connected' && state.config && state.config.username && state.config.hasPassword;
            if (!pot()) return;
            try {
                let st = await api('/api/status');
                if (/INVALID|BANNED|RELOGGED/i.test(String(st.lastError || '')) || !pot()) return;
                if (st.status !== 'connected' && st.status !== 'connecting') st = await api('/api/connect', { method: 'POST' });
                if (st.status === 'connected') { state.error = ''; state.status = st.status; state.engineInfo = st; render(); return; }
            } catch (e) { if (!esXarxaTancada(e.message)) return; }
            programaMac();
        }
        /** No s'ha pogut entrar: es diu per què, i si és cosa de la xarxa, s'hi tornarà. */
        function noHaEntrat(e, isSignup = false) {
            state.error = friendlyAuthError(e.message, isSignup, lang());
            if (native || !esXarxaTancada(e.message)) return;
            programaMac();
            if (macEscolta || typeof window === 'undefined' || !window.addEventListener) return;
            macEscolta = true;
            window.addEventListener('online', tornaAlMac);
        }

        /** En tornar a l'app, o quan torna la xarxa: ara mateix, sense esperar el torn. */
        function despertaEntrada() {
            if (noEntris === 'altre') noEntris = '';
            entraIntents = 0;
            if (potEntrarSol()) entraSol(false, true);
        }

        let pollSearchTimer = null;
        let searchPollTimers = [];
        let renderRaf = null;
        let lastSlskSearchAt = 0;
        let slskSearchChain = Promise.resolve();
        const pendingAutoPlay = new Set(); // download ids waiting for first playable chunk
        const autoPlayTimers = new Map();  // download id -> stuck-at-0% watchdog timer
        const singleFallbacks = new Map(); // standalone download id -> { title, peers, triedUsers }
        const retriedCompleted = new Set(); // download ids already retried once after completion
        const cancelades = new Set(); // les que ha cancel·lat l'usuari: es veuen fins que les elimina
        const viues = new Set(); // han començat a sonar mentre es baixaven
        const nomesSencera = new Set(); // han fallat a mig baixar: només sonaran senceres
        const STREAM_START_BYTES = 131072; // 128 KB default buffer before launching progressive <audio>

        function scheduleRender() {
            if (renderRaf) return;
            renderRaf = setTimeout(() => {
                renderRaf = null;
                render();
            }, 90);
        }

        // Spaces automated playlist/prefetch searches by 2.4s AND respects Soulseek's anti-flood window (TOPALL/FINESTRA)
        // so server.slsknet.org never silently drops queries on 30-100 track playlists!
        function pacedSearch(query, jaCancelada = null) {
            const job = slskSearchChain.then(async () => {
                if (jaCancelada && jaCancelada()) return null;
                const wait = Math.max(0, cercaCadaMs - (Date.now() - lastSlskSearchAt), quantFalta(TOPALL_LLISTES));
                if (wait > 0) await new Promise(r => setTimeout(r, wait));
                if (jaCancelada && jaCancelada()) return null;
                lastSlskSearchAt = Date.now();
                comptaCerca();
                return api('/api/search', { method: 'POST', body: { query } });
            });
            slskSearchChain = job.catch(() => {});
            return job;
        }

        function isPlaylistManagedDownload(dlId) {
            if (!dlId) return false;
            if (state.queue.active && state.queue.currentDlId === dlId) return true;
            for (const pl of state.playlists) {
                if (pl && Array.isArray(pl.tracks) && pl.tracks.some(t => t.dlId === dlId)) return true;
            }
            return false;
        }

        // Surgical in-place progress update: ZERO innerHTML rebuilds, ZERO cover-image reload, ZERO screen flicker!
        function patchDownloadInDOM(dl) {
            if (!container || !dl || !dl.id) return false;
            const pct = Math.round((dl.progress || 0) * 100);
            const t = lang();
            let touched = false;
            container.querySelectorAll('[data-dl-bar]').forEach(el => {
                if (el.dataset.dlBar === dl.id) {
                    el.style.width = Math.max(2, pct) + '%';
                    touched = true;
                }
            });
            container.querySelectorAll('[data-dl-meta]').forEach(el => {
                if (el.dataset.dlMeta === dl.id) {
                    const mode = el.dataset.dlMetaMode || 'short';
                    if (mode === 'full') {
                        const stateLabel = t[dl.state] || dl.state;
                        el.textContent = dl.username + ' · ' + stateLabel
                            + (dl.queuePlace ? ' #' + dl.queuePlace : '')
                            + ' · ' + fmtSize(dl.downloaded) + (dl.size ? ' / ' + fmtSize(dl.size) : '')
                            + (dl.speed ? ' · ' + fmtSpeed(dl.speed) : '')
                            + (dl.espera ? ' · ' + t.esperaXarxa : dl.reason ? ' · ' + dl.reason : '');
                    } else {
                        el.textContent = dl.state === 'downloading'
                            ? (pct + '%' + (dl.speed ? ' · ' + fmtSpeed(dl.speed) : ''))
                            : ((t[dl.state] || dl.state) + (dl.queuePlace ? ' #' + dl.queuePlace : ''));
                    }
                    touched = true;
                }
            });
            return touched;
        }

        function clearSearchPolls() {
            for (const tm of searchPollTimers) clearTimeout(tm);
            searchPollTimers = [];
        }

        function clearAutoPlayTimer(id) {
            const tm = autoPlayTimers.get(id);
            if (tm) { clearTimeout(tm); autoPlayTimers.delete(id); }
        }

        function tryNextSinglePeer(dlId, reasonMsg) {
            const meta = singleFallbacks.get(dlId);
            if (!meta || !Array.isArray(meta.peers)) return false;
            const next = meta.peers.find(p => p && p.username && p.playable !== false && !meta.triedUsers.has(p.username));
            if (!next) return false;
            meta.triedUsers.add(next.username);
            singleFallbacks.delete(dlId);
            api('/api/downloads/' + dlId, { method: 'DELETE' }).catch(() => {});
            notify('⚡ ' + (reasonMsg || lang().switchingSource) + ' · ' + (meta.title || 'Track'));
            grabTrack(next, meta.peers.filter(p => p && p.username && !meta.triedUsers.has(p.username)), true, meta.triedUsers);
            return true;
        }

        function armAutoPlayWatchdog(dl) {
            clearAutoPlayTimer(dl.id);
            const needBytes = streamStartThreshold(dl);
            // If the current track is still stuck below playable threshold after 8.5s (playlist) or 10s (single), auto-switch!
            const isQueueTrack = Boolean(state.queue.active && state.queue.currentDlId === dl.id && state.playlist);
            const delay = isQueueTrack ? 8500 : 10000;
            const tm = setTimeout(() => {
                autoPlayTimers.delete(dl.id);
                if (!pendingAutoPlay.has(dl.id)) return;
                const latest = state.downloads.find(d => d.id === dl.id);
                if (latest && latest.state === 'downloading' && !nomesSencera.has(dl.id) && (latest.downloaded || 0) >= needBytes) {
                    pendingAutoPlay.delete(dl.id);
                    playItem(latest);
                    return;
                }
                if (latest && latest.state === 'completed') {
                    pendingAutoPlay.delete(dl.id);
                    playItem(latest);
                    return;
                }
                // Still actively receiving bytes? Wait one short grace cycle before giving up.
                if (latest && latest.state === 'downloading' && (latest.downloaded || 0) > 0 && (latest.speed || 0) > 0) {
                    armAutoPlayWatchdog(latest);
                    return;
                }
                pendingAutoPlay.delete(dl.id);
                if (state.queue.active && state.queue.currentDlId === dl.id && state.playlist) {
                    const idx = state.queue.order[state.queue.cursor];
                    const trk = state.playlist.tracks[idx];
                    if (trk) {
                        if (!trk.failedUsers) trk.failedUsers = new Set();
                        if (latest && latest.username) trk.failedUsers.add(latest.username);
                        else if (dl.username) trk.failedUsers.add(dl.username);
                        api('/api/downloads/' + dl.id, { method: 'DELETE' }).catch(() => {});
                        if ((trk.reSearches || 0) < 2) {
                            trk.dlId = null;
                            trk.reSearches = (trk.reSearches || 0) + 1;
                            const runId = state.queue.runId;
                            notify('⚡ ' + trk.title + ' (' + lang().switchingSource + ')');
                            resolvePlaylistTrack(idx, runId, true).then(newDl => {
                                if (runId !== state.queue.runId || trk.status === 'cancelled') return;
                                if (newDl) {
                                    state.queue.currentDlId = newDl.id;
                                    trk.status = 'playing';
                                    if (!newDl.state || newDl.state === 'completed' || (newDl.downloaded || 0) >= streamStartThreshold(newDl)) playItem(newDl);
                                    else { pendingAutoPlay.add(newDl.id); armAutoPlayWatchdog(newDl); }
                                    render();
                                } else {
                                    playQueueAt(state.queue.cursor + 1);
                                }
                            }).catch(() => playQueueAt(state.queue.cursor + 1));
                            return;
                        }
                    }
                    playQueueAt(state.queue.cursor + 1);
                } else {
                    if (!tryNextSinglePeer(dl.id, lang().switchingSource)) {
                        notify('⚠ ' + (dl.title || 'Track') + ' — ' + lang().trackUnavailable);
                    }
                }
            }, delay);
            autoPlayTimers.set(dl.id, tm);
        }

        /** Un text amb quantes n'hi ha; en singular, si en té (`clau1`). */
        const quants = (clau, n, t) => (n === 1 && t[clau + '1']) || t[clau].replace('{n}', n);
        const lang = () => tr((getLang && getLang()) || 'ca');
        const notify = msg => { if (toast) toast(msg); };
        const saveConn = () => localStorage.setItem(LS_KEY, JSON.stringify(conn));

        function upsertDownload(dl) {
            if (!dl || !dl.id) return false;
            const idx = state.downloads.findIndex(d => d.id === dl.id);
            if (idx >= 0) {
                const prev = state.downloads[idx];
                const changed = prev.state !== dl.state || prev.username !== dl.username || Boolean(prev.reason) !== Boolean(dl.reason) || Boolean(prev.espera) !== Boolean(dl.espera);
                state.downloads[idx] = dl;
                return changed;
            }
            state.downloads.unshift(dl);
            return true;
        }

        function maybeAutoPlay(dl) {
            if (!dl || !pendingAutoPlay.has(dl.id)) return;
            if (dl.state === 'failed' || dl.state === 'cancelled') {
                pendingAutoPlay.delete(dl.id);
                clearAutoPlayTimer(dl.id);
                if (dl.state === 'failed' && tryNextSinglePeer(dl.id, lang().switchingSource)) return;
                if (dl.state !== 'cancelled' && !isPlaylistManagedDownload(dl.id)) {
                    notify('⚠ ' + (dl.reason || lang().trackUnavailable));
                }
                scheduleRender();
                return;
            }
            const needBytes = streamStartThreshold(dl);
            if (dl.state === 'completed' || (!nomesSencera.has(dl.id) && (dl.downloaded || 0) >= needBytes)) {
                pendingAutoPlay.delete(dl.id);
                clearAutoPlayTimer(dl.id);
                playItem(dl);
                if (state.queue.active && state.queue.currentDlId === dl.id) {
                    prefetchAhead(state.queue.cursor, state.queue.runId);
                }
                scheduleRender();
            }
        }

        async function apiNative(path, opts = {}) {
            const method = (opts.method || 'GET').toUpperCase();
            const body = opts.body && typeof opts.body === 'string' ? JSON.parse(opts.body) : (opts.body || {});
            const [route, qs] = path.split('?');
            const q = new URLSearchParams(qs || '');

            if (route === '/api/status') return native.status();
            if (route === '/api/config' && method === 'GET') return native.config();
            if (route === '/api/config' && method === 'PUT') return native.saveConfig(body);
            if (route === '/api/connect') return native.connect();
            if (route === '/api/disconnect') return native.disconnect();
            if (route === '/api/shares/rescan') return { folders: 0, files: 0 };
            if (route === '/api/search' && method === 'POST') return native.search(body);
            let m = /^\/api\/search\/(\d+)$/.exec(route);
            if (m) return native.searchResults({
                token: Number(m[1]),
                format: q.get('format') || 'all',
                minBitrate: Number(q.get('minBitrate') || 0),
                maxBitrate: Number(q.get('maxBitrate') || 0),
                freeSlotOnly: q.get('freeSlotOnly') === '1',
                limit: Number(q.get('limit') || 100),
                ...(q.get('q') ? { query: q.get('q') } : {}),
            });
            m = /^\/api\/browse\/([^/]+)$/.exec(route);
            if (m) return native.browse({ username: decodeURIComponent(m[1]) });
            m = /^\/api\/folder\/([^/]+)$/.exec(route);
            if (m) {
                if (!native.folder) throw new Error('not implemented');
                return native.folder({ username: decodeURIComponent(m[1]), dir: q.get('dir') || '' });
            }
            m = /^\/api\/user\/([^/]+)\/info$/.exec(route);
            if (m) return native.userInfo({ username: decodeURIComponent(m[1]) });
            if (route === '/api/downloads' && method === 'GET') return native.downloads();
            if (route === '/api/downloads' && method === 'POST') return native.enqueueDownload(body);
            m = /^\/api\/downloads\/([^/]+)\/retry$/.exec(route);
            if (m && method === 'POST') return native.retryDownload({ id: m[1] });
            m = /^\/api\/downloads\/([^/]+)$/.exec(route);
            if (m && method === 'DELETE') return native.cancelDownload({ id: m[1] });
            if (route === '/api/uploads') return { uploads: [] };
            if (route === '/api/library' && method === 'GET') return native.library();
            m = /^\/api\/library\/([^/]+)$/.exec(route);
            if (m && method === 'DELETE') return native.deleteLibrary({ id: m[1] });
            if (route === '/api/rooms') return native.rooms();
            m = /^\/api\/rooms\/([^/]+)\/join$/.exec(route);
            if (m) return native.joinRoom({ room: decodeURIComponent(m[1]) });
            m = /^\/api\/rooms\/([^/]+)\/leave$/.exec(route);
            if (m) return native.leaveRoom({ room: decodeURIComponent(m[1]) });
            m = /^\/api\/rooms\/([^/]+)\/messages$/.exec(route);
            if (m) return native.sayInRoom({ room: decodeURIComponent(m[1]), message: body.message });
            if (route === '/api/pm') return { threads: [] };
            if (route === '/api/friends' && method === 'GET') return native.friends();
            if (route === '/api/friends' && method === 'POST') return native.addFriend(body);
            m = /^\/api\/friends\/([^/]+)$/.exec(route);
            if (m && method === 'DELETE') return native.removeFriend({ username: decodeURIComponent(m[1]) });
            if (route === '/api/wishlist' && method === 'GET') return native.wishlist();
            if (route === '/api/wishlist' && method === 'POST') return native.addWishlist(body);
            if (route === '/api/wishlist' && method === 'DELETE') return native.removeWishlist(body);
            if (route === '/api/spotify/parse' && method === 'POST') return native.spotifyParse(body);
            throw new Error('Unsupported native route: ' + route);
        }

        let bootstrapPromise = null;
        async function ensureAutoToken(base, force = false) {
            if (!force && conn.token) return conn.token;
            if (bootstrapPromise) return bootstrapPromise;
            bootstrapPromise = fetch(base + '/api/bootstrap')
                .then(r => (r.ok ? r.json() : null))
                .then(d => {
                    if (d && d.token) {
                        conn.token = d.token;
                        saveConn();
                        return d.token;
                    }
                    return '';
                })
                .catch(() => '')
                .finally(() => { bootstrapPromise = null; });
            return bootstrapPromise;
        }

        async function api(path, opts = {}) {
            if (native) return apiNative(path, opts);
            const base = normalizeBaseUrl(conn.url);
            if (!base) throw new Error('Invalid engine URL');
            if (!conn.token) await ensureAutoToken(base, false);
            const doFetch = () => {
                const headers = { ...(opts.headers || {}) };
                if (conn.token) headers.Authorization = 'Bearer ' + conn.token;
                if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
                return fetch(base + path, {
                    ...opts,
                    headers,
                    body: opts.body && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body,
                });
            };
            let res = await doFetch();
            if (res.status === 401) {
                const newTok = await ensureAutoToken(base, true);
                if (newTok) {
                    connectWs();
                    res = await doFetch();
                }
            }
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
            return data;
        }

        function connectWs() {
            if (native) {
                if (!nativeListenerAdded && native.addListener) {
                    nativeListenerAdded = true;
                    native.addListener('tracksEvent', payload => {
                        if (payload && payload.event) handleWsEvent(payload.event, payload.data);
                    });
                    if (typeof document !== 'undefined' && document.addEventListener) {
                        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') despertaEntrada(); });
                    }
                    if (window.addEventListener) window.addEventListener('online', despertaEntrada);
                }
                return;
            }
            if (ws) { try { ws.close(); } catch {} ws = null; }
            if (wsRetry) { clearTimeout(wsRetry); wsRetry = null; }
            const url = wsUrlFromBase(conn.url, conn.token);
            if (!url) return;
            senseComunes = false;
            try {
                ws = new WebSocket(url);
                ws.onmessage = ev => {
                    try {
                        const msg = JSON.parse(ev.data);
                        handleWsEvent(msg.event, msg.data);
                    } catch {}
                };
                ws.onclose = () => {
                    wsRetry = setTimeout(() => {
                        if (container && !container.classList.contains('hidden')) connectWs();
                    }, 5000);
                };
            } catch {}
        }

        function handleWsEvent(event, data) {
            if (event === 'status') {
                const abans = state.status;
                state.engineInfo = data;
                state.status = data.status || 'disconnected';
                miraEntrada(data);
                if (!native && !noEntris && !state.submittingAuth && abans !== 'disconnected' && (state.status === 'disconnected'
                    || (state.status === 'error' && esXarxaTancada(data.lastError)))) {
                    noHaEntrat({ message: data.lastError || 'Connection closed' });
                }
                if (!native && state.status === 'connected') { clearTimeout(macTimer); macIntents = 0; state.error = ''; }
                if (state.status === 'connected' && abans !== 'connected') {
                    for (const pl of state.playlists) if (persistents.has(pl.id)) programaReintentLlista(pl, true);
                    reprenLlistes();
                }
                render();
            } else if (event === 'search_results') {
                if (data && (data.token === state.searchToken || activeSearchTokens.includes(data.token))) {
                    state.totalRaw = Math.max(state.totalRaw, data.totalRaw || 0);
                    scheduleSearchRefresh();
                }
            } else if (event === 'download') {
                // Un avís que ja venia de camí no ressuscita la que s'acaba de cancel·lar
                if (cancelades.has(data.id) && data.state !== 'cancelled' && data.state !== 'completed') return;
                const stateChanged = upsertDownload(data);
                let plStateChanged = false;
                for (const pl of state.playlists) {
                    if (!pl || !Array.isArray(pl.tracks)) continue;
                    for (const trk of pl.tracks) {
                        if (trk.dlId !== data.id) continue;
                        if (trk.status === 'cancelled' && data.state !== 'completed') { trk.speed = 0; continue; }
                        trk.progress = data.progress || 0;
                        trk.speed = data.speed || 0;
                        const prevSt = trk.status;
                        if (data.state === 'completed') {
                            aturaMilloraCua(trk);
                            if (data.username) marcaPeerBo(data.username, pl);
                            trk.progress = 1;
                            trk.speed = 0;
                            if (trk.status !== 'playing') trk.status = 'ready';
                            if (state.queue.active && state.playlist === pl) prefetchAhead(state.queue.cursor, state.queue.runId);
                            programaReintentLlista(pl);
                        } else if (data.state === 'failed' || data.state === 'cancelled') {
                            aturaMilloraCua(trk);
                            trk.speed = 0;
                            if (!trk.failedUsers) trk.failedUsers = new Set();
                            if (!trk.hardFailedUsers) trk.hardFailedUsers = new Set();
                            if (data.username) {
                                trk.failedUsers.add(data.username);
                                const esBloqueig = /not\s*shared|banned|denied|share|leech/i.test(data.reason || '');
                                if (esBloqueig) {
                                    trk.hardFailedUsers.add(data.username);
                                }
                                marcaPeerFallit(data.username, esBloqueig);
                            }
                            if (data.state === 'failed' && !pl.origen && !trk._resolving && (trk.reSearches || 0) < 2) {
                                trk.dlId = null;
                                oblida(data.id); // la que ha fallat ja no compta: se'n busca una altra
                                trk.reSearches = (trk.reSearches || 0) + 1;
                                const wasCurrent = state.queue.active && state.playlist === pl && state.queue.currentDlId === data.id;
                                const idx = pl.tracks.indexOf(trk);
                                const runId = state.queue.runId;
                                resolvePlaylistTrack(idx, runId, true, pl).then(newDl => {
                                    if (trk.status === 'cancelled') return;
                                    if (newDl && wasCurrent && runId === state.queue.runId) {
                                        state.queue.currentDlId = newDl.id;
                                        trk.status = 'playing';
                                        if (!newDl.state || newDl.state === 'completed' || (newDl.downloaded || 0) >= streamStartThreshold(newDl)) {
                                            playItem(newDl);
                                            prefetchAhead(state.queue.cursor, runId);
                                        } else {
                                            pendingAutoPlay.add(newDl.id);
                                            armAutoPlayWatchdog(newDl);
                                        }
                                        scheduleRender();
                                    } else if (!newDl) {
                                        if (wasCurrent && runId === state.queue.runId) playQueueAt(state.queue.cursor + 1);
                                        programaReintentLlista(pl);
                                    }
                                }).catch(() => {
                                    if (wasCurrent && runId === state.queue.runId) playQueueAt(state.queue.cursor + 1);
                                    programaReintentLlista(pl);
                                });
                            } else if (data.state === 'cancelled' && !trk._resolving) {
                                if (trk.status !== 'playing') trk.status = 'missing'; // l'app l'ha deixat córrer
                            } else if (data.state === 'failed' && !trk._resolving) {
                                trk.status = 'missing';
                                if (state.queue.active && state.playlist === pl && state.queue.currentDlId === data.id) {
                                    playQueueAt(state.queue.cursor + 1);
                                } else if (state.queue.active && state.playlist === pl) {
                                    prefetchAhead(state.queue.cursor, state.queue.runId);
                                }
                                programaReintentLlista(pl);
                            }
                        } else {
                            if (trk.status !== 'playing') trk.status = 'downloading';
                            if (data.state === 'queued' && !(data.downloaded > 0)) {
                                armaMilloraCua(pl, trk, data.id);
                            } else if (data.downloaded > 0) {
                                aturaMilloraCua(trk);
                            }
                        }
                        if (trk.status !== prevSt) plStateChanged = true;
                    }
                }
                maybeAutoPlay(data);
                if (state.subTab === 'settings') return;
                if (stateChanged || plStateChanged) {
                    scheduleRender();
                } else {
                    patchDownloadInDOM(data);
                }
            } else if (event === 'upload') {
                const idx = state.uploads.findIndex(u => u.id === data.id);
                if (idx >= 0) state.uploads[idx] = data;
                else state.uploads.unshift(data);
                if (state.subTab === 'transfers') render();
            } else if (event === 'llistes') {
                comparteix(true);
            } else if (event === 'library') {
                if (esborrant) return;
                state.library = Array.isArray(data) ? data : [];
                syncPlaylistWithLibrary();
                aprenNoms(); aprenPropies();
                if (state.subTab !== 'settings') render();
            } else if (event === 'room_message') {
                const room = state.rooms.joined.find(r => r.name === data.room);
                if (room) {
                    room.messages.push(data);
                    if (room.messages.length > 80) room.messages.shift();
                    if (state.subTab === 'community') render();
                }
            } else if (event === 'pm') {
                let th = state.pmThreads.find(t => t.username === (data.outgoing ? data.to : data.from));
                if (!th) {
                    th = { username: data.outgoing ? data.to : data.from, messages: [] };
                    state.pmThreads.unshift(th);
                }
                th.messages.push(data);
                if (state.subTab === 'community') render();
            } else if (event === 'friend') {
                const idx = state.friends.findIndex(f => f.username === data.username);
                if (idx >= 0) state.friends[idx] = data;
                else state.friends.push(data);
                if (state.subTab === 'community') render();
            }
        }

        function scheduleSearchRefresh() {
            if (pollSearchTimer) return;
            pollSearchTimer = setTimeout(async () => {
                pollSearchTimer = null;
                await loadSearchResults();
            }, 600);
        }

        let senseMotor = false;   // al Mac: l'app Ràdio és tancada
        /** Sense res més que el dispositiu: ni xarxa, ni compte, ni la resta de dades. */
        async function carregaDesades() {
            try {
                state.library = (await api('/api/library')).items || [];
                senseMotor = false; desadesLlegides = true;
                syncPlaylistWithLibrary();
                aprenNoms(); aprenPropies();
                onBiblioteca();
                comparteix(true);
            } catch (e) { senseMotor = isEngineUnreachableError(e.message); }
        }

        const hiHaDesades = async () => { await carregaDesades(); return state.library.length > 0; };

        /**
         * Si no es pot entrar a Spoty, a la lupa no hi ha res a fer: s'obre la Biblioteca,
         * que sona sense connexió ni compte. Si la persona ja ha triat pestanya, no es toca.
         */
        function obreDesades() {
            if (tabTriada || state.subTab !== 'search' || state.status === 'connected' || !state.library.length) return;
            const senseXarxa = typeof navigator !== 'undefined' && navigator.onLine === false;
            if (senseXarxa || entraIntents > 1 || (state.status !== 'connecting' && !potEntrarSol())) state.subTab = 'library';
        }

        async function loadAll() {
            state.error = '';
            const desades = carregaDesades();
            try {
                const [st, cfg, dls, ups, wish, friends] = await Promise.all([
                    api('/api/status'),
                    api('/api/config'),
                    api('/api/downloads'),
                    api('/api/uploads'),
                    api('/api/wishlist'),
                    api('/api/friends'),
                ]);
                state.engineInfo = st;
                state.status = st.status || 'disconnected';
                state.config = cfg;
                if (!native && cfg && cfg.muda && !mudant(state.muda)) segueixMuda();
                if (cfg && cfg.username && cfg.hasPassword) {
                    state.authMode = 'login';
                    if (!native && !autoLoginTried && state.status === 'disconnected') {
                        autoLoginTried = true;
                        state.status = 'connecting';
                        api('/api/connect', { method: 'POST' })
                            .then(newSt => {
                                if (newSt && newSt.status) {
                                    state.engineInfo = newSt;
                                    state.status = newSt.status;
                                }
                                render();
                            })
                            .catch(async e => {
                                state.status = 'disconnected';
                                noHaEntrat(e);
                                await desades;
                                obreDesades();
                                render();
                            });
                    }
                }
                // En engegar-se, el motor del Mac ja ho ha provat: si no ha pogut, que se sàpiga per què
                if (!native && st.status === 'error' && st.lastError && !/MISSING_CREDENTIALS/.test(st.lastError)) noHaEntrat({ message: st.lastError });
                state.downloads = dls.downloads || [];
                state.uploads = ups.uploads || [];
                await desades;
                state.wishlist = wish.wishlist || [];
                state.friends = friends.friends || [];
                connectWs();
                if (native) entraSol(false, true);
                if (state.status === 'connected') reprenLlistes();
            } catch (e) {
                await desades;
                state.status = 'disconnected';
                state.error = e.message || String(e);
            }
            obreDesades();
            render();
        }

        // ---------- Moure la Biblioteca a una altra carpeta (muda.mjs, a l'ordinador) ----------
        const mudant = m => Boolean(m && (m.estat === 'tria' || m.estat === 'va'));
        let mudaTimer = null, mudaFalla = 0;
        /** Com va: es pregunta fins que acaba, i llavors es diu com ha anat. */
        async function segueixMuda(demana = () => api('/api/muda')) {
            clearTimeout(mudaTimer);
            const abans = state.muda;
            let m = null;
            try { m = await demana(); mudaFalla = 0; } catch { if (mudant(abans) && ++mudaFalla < 20) { mudaTimer = setTimeout(segueixMuda, 1000); return; } }
            state.muda = mudant(m) ? m : null;
            if (mudant(m)) mudaTimer = setTimeout(segueixMuda, 500);
            else if (mudant(abans) && m) {
                avisaMuda(m);
                if (m.estat === 'fet' || m.estat === 'mig') try { state.config = await api('/api/config'); } catch {}
            }
            if (mudant(m) || mudant(abans)) scheduleRender();
        }
        function avisaMuda(m) {
            const t = lang(), text = { fet: t.mudaFet, mateixa: t.mudaMateixa, no: t.mudaNo, espai: t.mudaEspai, mig: t.mudaMig, error: t.mudaError }[m.estat];
            if (!text) return;
            const posa = x => x.replace('{on}', m.nom || '').replace('{de}', m.de || '').replace('{cal}', m.cal || '').replace('{hiHa}', m.hiHa || '');
            notify(m.estat === 'fet' ? '✓ ' + posa(text) + (m.queden ? ' ' + posa(t.mudaQueden).replace('{n}', m.queden) : '') : posa(text).replace('{n}', m.falten || 0));
        }
        const mouBiblioteca = () => { if (!mudant(state.muda)) return segueixMuda(() => api('/api/muda', { method: 'POST', body: { lang: (getLang && getLang()) || 'ca', noms: Object.fromEntries(state.library.map(x => [x.id, nomDe(x)])) } })); };

        let errorCerca = false, lectura = 0;
        let grupsDe = null; // la cerca d'on surten els resultats que es veuen
        let activeSearchTokens = [];
        async function loadSearchResults() {
            const token = state.searchToken;
            if (!token) return;
            const tokens = activeSearchTokens.length ? [...activeSearchTokens] : [token];
            const queryActual = cercada;
            const torn = ++lectura;
            const p = new URLSearchParams({
                format: state.filters.format,
                freeSlotOnly: state.filters.freeSlotOnly ? '1' : '0',
                minBitrate: String(state.filters.minBitrate || 0),
                maxBitrate: String(state.filters.maxBitrate || 0),
                limit: '120',
                ...(queryActual ? { q: queryActual } : {}),
            });
            try {
                const respostes = await Promise.all(tokens.map((tok, idx) =>
                    api('/api/search/' + tok + '?' + p.toString()).catch(err => {
                        if (idx === 0) throw err;
                        return { groups: [], totalRaw: 0 };
                    })
                ));
                if (token !== state.searchToken || torn !== lectura) return;
                errorCerca = false;
                // Fins que la cerca nova no troba res, es queden els d'abans: la pantalla no fa pampallugues
                const fusionats = tokens.length > 1
                    ? fusionaGrupsCerca(respostes.map(d => nomesSoulseek(d.groups)))
                    : nomesSoulseek(respostes[0] && respostes[0].groups);
                const nous = ordenaGrupsCerca(fusionats, queryActual).slice(0, 120);
                const totalRaw = respostes.reduce((acc, d) => acc + (Number(d && d.totalRaw) || 0), 0);
                const filtrat = state.filters.format !== 'all' || state.filters.freeSlotOnly || state.filters.minBitrate || state.filters.maxBitrate;
                if (nous.length || !state.searching || grupsDe === state.searchToken) { state.searchGroups = nous; grupsDe = state.searchToken; }
                state.totalRaw = nous.length || filtrat ? totalRaw : 0;
                render();
            } catch {
                if (token !== state.searchToken || torn !== lectura) return;
                errorCerca = true;
                render();
            }
        }

        async function loadCommunity() {
            try {
                const [rooms, pm, friends, wish] = await Promise.all([
                    api('/api/rooms'),
                    api('/api/pm'),
                    api('/api/friends'),
                    api('/api/wishlist'),
                ]);
                state.rooms = rooms;
                if (!state.activeRoom && rooms.joined && rooms.joined[0]) state.activeRoom = rooms.joined[0].name;
                state.pmThreads = pm.threads || [];
                state.friends = friends.friends || [];
                state.wishlist = wish.wishlist || [];
                render();
            } catch (e) {
                notify(e.message);
            }
        }

        function stopActiveTrack(cancelId = null) {
            if (cancelId) {
                pendingAutoPlay.delete(cancelId);
                clearAutoPlayTimer(cancelId);
            } else {
                for (const id of pendingAutoPlay) clearAutoPlayTimer(id);
                pendingAutoPlay.clear();
            }
            if (state.queue.active) {
                if (state.playlist) {
                    for (const tr of state.playlist.tracks) {
                        if (tr.status === 'playing') tr.status = tr.progress >= 1 ? 'ready' : (tr.dlId ? 'downloading' : 'pending');
                    }
                }
                state.queue.active = false;
                state.queue.currentDlId = null;
                state.queue.runId++;
            }
            state.playingId = null;
            state.pausedId = null;
            if (onStopTrack) onStopTrack();
            render();
        }

        /** Pausa sense perdre la cua ni el punt on era. */
        function pauseTrack(id) {
            state.playingId = null;
            state.pausedId = id;
            if (onStopTrack) onStopTrack();
            render();
        }

        /** Torna false si el reproductor ja està en una altra cosa. */
        function resumeTrack(id) {
            if (state.pausedId !== id || !onResumeTrack || !onResumeTrack(id)) return false;
            state.pausedId = null;
            state.playingId = id;
            render();
            return true;
        }

        /** El que fa el botó de play d'una cançó: pausa, continua o comença. */
        // ---------- Les carpetes de l'ordinador o del mòbil (carpeta.js), les mateixes que al DJ ----------
        const esDeCarpeta = id => Boolean(carpeta && carpeta.te(id));
        const grupsCarpeta = () => (carpeta ? carpeta.grups() : []);
        /** Una cançó de les que es veuen, sigui d'on sigui. */
        const troba = id => state.library.find(x => x.id === id) || state.downloads.find(x => x.id === id) || (carpeta && carpeta.fitxa(id)) || null;
        let tornCarpeta = 0, adrecaCarpeta = '', barrejada = null;           // barrejada: { k, ids }, la que sona a l'atzar

        const arbres = new WeakMap();                    // amb milers de cançons, no es refà a cada repintat
        /** Una carpeta com a seccions, amb les de dins. */
        function arbreDe(g, t) {
            if (!arbres.has(g.items)) arbres.set(g.items, DJSessio.arbre(g.items, '', g.arrel));
            return { ...arbres.get(g.items), nom: g.nom || t.carpetaNom, k: g.k, tancada: g.tancada, quantes: g.quantes };
        }
        /** Les cançons en l'ordre en què es veuen: primer les de les carpetes de dins. */
        const enFila = s => [...s.dins.flatMap(enFila), ...s.seves];

        /** S'ha tocat el play d'una llista sencera: en sonar la primera, el disc es veu en gran. Una cançó sola no el treu. */
        let ambDisc = false;
        function engega(station) {
            if (onPlayTrack) onPlayTrack(station);
            if (ambDisc) { ambDisc = false; onDisc(); }
        }

        async function sonaDeCarpeta(item) {
            const torn = ++tornCarpeta;
            segueix = 'carpeta';
            state.playingId = item.id;
            state.pausedId = null;
            const nova = await carpeta.adreca(item.id).catch(() => null);
            if (torn !== tornCarpeta) { if (nova && nova.blob) URL.revokeObjectURL(nova.url); return; }
            if (!nova) { state.playingId = null; notify('⚠ ' + nomDe(item) + ' — ' + lang().playFail); return render(); }
            if (adrecaCarpeta) URL.revokeObjectURL(adrecaCarpeta);
            adrecaCarpeta = nova.blob ? nova.url : '';
            engega({ stationuuid: 'trk-' + item.id, name: nomDe(item), url_resolved: nova.url, country: item.sub || '', favicon: '', episodi: true });
        }

        /** Fa sonar una carpeta a l'atzar; si ja hi sona, torna a l'ordre de sempre. */
        function barrejaCarpeta(k) {
            const g = grupsCarpeta().find(x => x.k === k);
            if (barrejada && barrejada.k === k) { barrejada = null; return render(); }
            if (!g || !g.items.length) return;
            barrejada = { k, ids: buildQueueOrder(g.items.length, true).map(i => g.items[i].id) };
            ambDisc = true;
            playItem(carpeta.fitxa(barrejada.ids[0]), 'carpeta');
            render();
        }

        // ---------- Posar-hi una carpeta i triar què se'n veu ----------
        /** Una de nova s'obre tota marcada: amb un toc hi va sencera, i si no, se'n desmarca el que no es vol. */
        async function obreCarpeta(com, k) {
            const r = await (com === 'obre' ? carpeta.obre(k) : carpeta.tria()).catch(() => ({ estat: 'error' }));
            const avis = { buida: 'carpetaBuida', error: 'carpetaError', vella: 'carpetaVella' }[r.estat];
            if (avis) notify(lang()[avis]);
            if (r.estat !== 'be') return;
            state.libFilter = '';
            state.menu = '';
            if (com === 'obre' && !r.nova) { obreSeccio('dir' + r.k + ':', true); return render(); }
            triaDe(r.k, r.nova);
        }
        function triaDe(k, nova = false) {
            const c = carpeta.sencera(k);
            if (!c) return;
            state.tria = { k, nova, fora: c.fora, obertes: new Set([TRIA]) };
            render();
            if (container.scrollTo) container.scrollTo({ top: 0 });
        }
        async function acabaTria(val) {
            const x = state.tria;
            if (!x) return;
            state.tria = null;
            if (val) {
                obreSeccio('dir' + x.k + ':', true);
                await carpeta.posa(x.k, x.fora);
                if (x.nova) notify('✓ ' + lang().carpetaPosada);
            } else if (x.nova) await carpeta.treu(x.k);
            render();
        }
        /** Marca o desmarca una cançó, o tot el que hi ha en una carpeta de dins. */
        function marcaTria(ids) {
            const { fora } = state.tria, totes = ids.every(id => !fora.has(id));
            for (const id of ids) if (totes) fora.add(id); else fora.delete(id);
            render();
        }

        // ---------- Treure i esborrar ----------
        /** Treure no toca cap fitxer; esborrar sempre demana un segon toc. */
        async function esborraDeCarpeta(k, ids) {
            if (ids.some(id => id === state.playingId || id === state.pausedId)) stopActiveTrack();
            const fets = await carpeta.esborra(k, ids).catch(() => []);
            oblidaPortades(new Set(fets));
            if (fets.length < ids.length) notify('⚠ ' + lang().libDelFail.replace('{n}', ids.length - fets.length));
            return fets.length === ids.length;
        }
        async function treuCarpeta(k, ambFitxers = false) {
            const g = grupsCarpeta().find(x => x.k === k), ids = g ? g.items.map(x => x.id) : [];
            state.menu = '';
            if (ambFitxers ? !await esborraDeCarpeta(k, ids) : false) return render();
            if (!ambFitxers && ids.some(id => id === state.playingId || id === state.pausedId)) stopActiveTrack();
            await carpeta.treu(k);
            if (!ambFitxers) notify('✓ ' + lang().treta);
            render();
        }
        async function treuCancoCarpeta(id) {
            state.menu = '';
            await carpeta.treuCanco(id);
            notify('✓ ' + lang().treta);
            render();
        }
        /** Obre un dels menús, o el tanca si ja ho era. */
        function obreMenu(clau) {
            state.menu = state.menu === clau ? '' : clau;
            armat.desarma();
            render();
            const m = state.menu && container.querySelector('.bib-menu');
            if (m && m.scrollIntoView) m.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }

        function toggleItem(item, on = null) {
            if (!item) return;
            if (state.playingId === item.id) pauseTrack(item.id);
            else if (!resumeTrack(item.id)) { playItem(item, on); render(); }
        }

        function onPlaybackState(station, playing) {
            if (!station || !String(station.stationuuid || '').startsWith('trk-')) {
                if (state.playingId || state.pausedId) { state.playingId = state.pausedId = null; scheduleRender(); }
                return;
            }
            const id = String(station.stationuuid).slice(4);
            const next = playing ? id : null, paused = playing || pendingAutoPlay.has(id) ? null : id; // esperant no és en pausa
            if (state.playingId !== next || state.pausedId !== paused) {
                state.playingId = next;
                state.pausedId = paused;
                scheduleRender();
            }
        }

        const sencera = id => esDeCarpeta(id) || state.library.some(x => x.id === id) || state.downloads.some(d => d.id === id && d.state === 'completed');

        /** Com és el fitxer del que sona: si ja hi és tot, i si es va engegar abans d'hora. */
        function estatFitxer(station) {
            const id = String((station && station.stationuuid) || '').slice(4);
            return { sencera: sencera(id), viu: viues.has(id) };
        }

        const adrecaDe = item => (native
            ? new URL('__tracks__/' + item.id, location.href).href
            : streamUrlWithToken(conn.url, item.streamUrl || ('/api/stream/' + item.id), conn.token));

        /** La Biblioteca, tal com la vol la pestanya DJ: tot junt, preferides i cada llista. */
        const perDJ = {
            carrega: carregaDesades,
            /** On s'emet el DJ perquè surti per AirPlay (antena.js); '' si el motor d'aquest ordinador no en sap. */
            async emissora() {
                const base = native ? '' : normalizeBaseUrl(conn.url);
                if (!base) return '';
                try {
                    const h = await (await fetch(base + '/health', { cache: 'no-store' })).json();
                    if (!h.emissora) return '';
                    await ensureAutoToken(base, false);
                    return streamUrlWithToken(conn.url, '/api/emissora', conn.token);
                } catch (e) { return ''; }
            },
            grups() {
                const fitxa = x => ({ id: x.id, titol: nomDe(x), sub: [x.album, formatBadge(x)].filter(Boolean).join(' · '), cami: x.filename || '', portada: portadaVista(x.id) });
                const { groups, loose } = groupLibrary(state.library, state.playlists);
                const vistes = new Set(), totes = groups.flatMap(g => g.items).concat(ordenaSoltes(loose)).filter(x => !vistes.has(x.id) && vistes.add(x.id));
                const pref = state.library.filter(x => esPreferida(x.id));
                return [{ id: 'totes', nom: '', items: totes.map(fitxa) }]
                    .concat(pref.length ? [{ id: 'preferides', nom: '', items: pref.map(fitxa) }] : [])
                    // Les buides també: s'hi poden deixar cançons
                    .concat(state.playlists.map(pl => ({ id: pl.id, nom: pl.name, portada: pl.cover || '', items: (groups.find(g => g.playlist === pl) || { items: [] }).items.map(fitxa) })));
            },
            /** El títol d'una cançó, i canviar-lo: el mateix a tot arreu. */
            nom: x => nomDe(x), posaTitol,
            /** La Biblioteca s'ha pogut llegir, encara que sigui buida. */
            llesta: () => desadesLlegides,
            /** Les carpetes del telèfon, amb els títols posats en net. */
            carpetes: () => grupsCarpeta().map(g => ({ ...g, items: g.items.map(x => ({ ...x, titol: nomDe(x) })) })),
            /** Les llistes es fan i s'omplen també des del DJ: són les mateixes que les de la Biblioteca. */
            llistes: {
                textos: () => { const t = lang(); return { nova: t.novaLlista, nom: t.novaNom, crea: t.novaCrea, buida: t.novaBuida, treu: t.libTreu, titol: t.canviaTitol, titolNou: t.titolNou }; },
                crea: nom => afegeixPropia(nom),
                arrossega: escoltaArrossega,
                movent: () => Boolean(mou),
            },
            url: id => adrecaDe(state.library.find(x => x.id === id) || { id }),
            /**
             * Al Mac, les cançons les dona el motor de l'app Ràdio. Si no respon, s'obre l'app (des
             * del navegador; dins l'app ja es refà ell sol) i s'espera. Diu si torna a respondre.
             */
            desperta: native ? null : async () => {
                const base = normalizeBaseUrl(conn.url), aqui = /^https?:\/\/(127\.0\.0\.1|localhost)(:|$)/.test(base);
                if (aqui && location.origin !== base && platformOf(navigator) === 'mac') location.href = 'donutradio://obre';
                for (let i = 0; i < 40; i++) {
                    await new Promise(r => setTimeout(r, 500));
                    if (await fetch(base + '/', { mode: 'no-cors', cache: 'no-store' }).then(() => true, () => false)) return true;
                }
                return false;
            },
            /** La Biblioteca és buida perquè no hi ha qui la doni, i no perquè no hi hagi cançons. */
            tancat: () => !native && senseMotor && !state.library.length && platformOf(navigator) === 'mac',
            /** La que porta el fitxer, per ensenyar-la, i qui la demana la tanca; '' si no en porta. */
            propia: async id => (await ambPropia(troba(id)).catch(() => false) ? portadaDesada(clauPropia(id)) : ''),
            /** La que es pot ensenyar ara mateix a la llista, sense esperar res; '' si encara no n'hi ha. */
            imatge: portadaVista,
            /** Les cançons que el DJ té a la vista: les seves portades es baixen abans que cap altra. */
            mira(ids) { aLaVista = ids; vigilaCarpetes(); aprenCarpetes(); },
            /** La del fitxer; si no, la que hi ha desada, i si no, la de la xarxa. */
            async portada(id) {
                const seva = await perDJ.propia(id);
                if (seva) return seva;
                if (!portades[id]) await buscaPortada(id).catch(() => {});
                const u = portadaDe(id);
                return u ? (await portadaDesada(u)) || u : '';
            },
        };

        /**
         * Sense cap llista en marxa, en acabar una cançó ve la de sota: a la Biblioteca o a les
         * preferides, segons d'on s'hagi engegat. null: ve de la cerca, i sona sola.
         */
        let segueix = 'library';
        function enOrdre(on = segueix) {
            const hiEs = id => state.library.find(x => x.id === id);
            if (on === 'favs') return prefs.tracks.map(x => hiEs(x.dlId)).filter(Boolean);
            if (on === 'carpeta') return barrejada ? barrejada.ids.map(id => carpeta.fitxa(id)).filter(Boolean) : grupsCarpeta().flatMap(g => enFila(arbreDe(g, lang())));
            if (!on) return [];
            const { groups, loose } = groupLibrary(state.library, state.playlists);
            return [...new Set([...groups.flatMap(g => g.items), ...ordenaSoltes(loose)])];
        }
        /** Engega la de sota (o la de sobre) de la cançó `id`. Torna false si no n'hi ha cap més. */
        function sonaVeina(id, delta = 1) {
            const xs = enOrdre(), i = xs.findIndex(x => x.id === id), y = i < 0 ? null : xs[i + delta];
            if (!y) return false;
            playItem(y, segueix);
            render();
            return true;
        }
        const aVista = () => (['library', 'favs'].includes(state.subTab) ? state.subTab : null);

        /**
         * El play gran de baix, amb la Biblioteca a la pantalla: totes, una darrere l'altra. Si
         * al reproductor ja hi ha una cançó, la continua ell (torna false) i després segueixen
         * les altres; si no hi ha res, o una emissora parada, comença per la primera.
         */
        function playDeBaix(station, sona) {
            const on = aVista(), id = String((station && station.stationuuid) || '');
            if (!on || sona || state.queue.active) return false;
            const xs = enOrdre(on);
            if (!xs.length) return false;
            if (id.startsWith('trk-') && sencera(id.slice(4))) {
                segueix = esDeCarpeta(id.slice(4)) ? 'carpeta' : xs.some(x => x.id === id.slice(4)) ? on : 'library';
                return false;
            }
            playItem(xs[0], on);
            render();
            return true;
        }

        function playItem(item, on = null) {
            tornCarpeta++;
            if (barrejada && !barrejada.ids.includes(item.id)) barrejada = null;
            if (esDeCarpeta(item.id)) return void sonaDeCarpeta(item);
            const url = adrecaDe(item);
            if (!url) return;
            segueix = on;
            state.playingId = item.id;
            state.pausedId = null;
            if (sencera(item.id)) viues.delete(item.id); else viues.add(item.id);
            const rawAlbum = String(item.album || '').trim();
            const subtitleBase = rawAlbum.length > 1 ? rawAlbum : (item.username || 'Soulseek');
            engega({
                stationuuid: 'trk-' + item.id,
                name: nomDe(item) || 'Track',
                url_resolved: url,
                country: subtitleBase + (item.bitrate ? ' · ' + item.bitrate + 'k' : ''),
                favicon: portadaDe(item.id),
                episodi: true,
            });
        }

        /** `falta`: s'ha comprovat que el fitxer ja no hi és. Sense saber-ho, no s'esborra mai res. */
        function onTrackError(station, falta = false) {
            if (!station || !String(station.stationuuid || '').startsWith('trk-')) return false;
            const id = String(station.stationuuid).slice(4);
            if (esDeCarpeta(id)) {
                state.playingId = state.pausedId = null;
                notify('⚠ ' + station.name + ' — ' + lang().playFail);
                scheduleRender();
                return false;
            }
            const dl = state.downloads.find(d => d.id === id);
            // A mig baixar no sona (el format no ho permet, o s'ha tallat): s'espera que
            // hi sigui sencera. Tornar-ho a provar a cada avís de progrés feia
            // engegar-la i fallar tres cops per segon, amb tota la pantalla parpellejant.
            if (dl && (dl.state === 'queued' || dl.state === 'connecting' || dl.state === 'downloading')) {
                nomesSencera.add(id);
                pendingAutoPlay.add(id);
                armAutoPlayWatchdog(dl); // si la baixada s'encalla, una altra font
                state.playingId = state.pausedId = null;
                scheduleRender();
                if (!retriedCompleted.has(id)) {
                    retriedCompleted.add(id);
                    notify('⏳ ' + (dl.title || station.name || 'Track') + '…');
                }
                return true;
            }
            if (!falta && state.library.some(x => x.id === id)) {
                const q = state.queue;
                state.playingId = state.pausedId = null;
                notify('⚠ ' + (station.name ? station.name + ' — ' : '') + lang().playFail);
                if (q.active && q.currentDlId === id && q.cursor + 1 < q.order.length) { playQueueAt(q.cursor + 1); return true; }
                scheduleRender();
                return false;
            }
            // Standalone search result failed playback? Try the next peer automatically!
            if (tryNextSinglePeer(id, lang().switchingSource)) return true;

            // Purge broken/missing library entry so it NEVER poisons future playlist or search plays!
            const libIdx = state.library.findIndex(x => x.id === id);
            const libItem = libIdx >= 0 ? state.library[libIdx] : null;
            if (libItem) {
                state.library.splice(libIdx, 1);
                state.downloads = state.downloads.filter(d => d.id !== id);
                api('/api/library/' + id + '?deleteFile=1', { method: 'DELETE' }).catch(() => {});
            }

            // Active playlist? Self-heal in-place WITHOUT jumping away to Cerca!
            if (state.queue.active && state.playlist) {
                const idx = state.queue.order[state.queue.cursor];
                const trk = state.playlist.tracks[idx];
                if (trk && (trk.dlId === id || !trk.dlId)) {
                    if (!trk.failedUsers) trk.failedUsers = new Set();
                    if (libItem && libItem.username) trk.failedUsers.add(libItem.username);
                    if (dl && dl.username) trk.failedUsers.add(dl.username);
                    trk.dlId = null;
                    trk.progress = 0;
                    trk.status = 'playing';
                    const runId = state.queue.runId;
                    notify('⚡ ' + trk.title + ' (' + lang().switchingSource + ')');
                    scheduleRender();
                    resolvePlaylistTrack(idx, runId, true).then(newDl => {
                        if (runId !== state.queue.runId || !state.queue.active || trk.status === 'cancelled') return;
                        if (newDl) {
                            state.queue.currentDlId = newDl.id;
                            trk.status = 'playing';
                            if (!newDl.state || newDl.state === 'completed' || (newDl.downloaded || 0) >= streamStartThreshold(newDl)) {
                                playItem(newDl);
                                prefetchAhead(state.queue.cursor, runId);
                            } else {
                                pendingAutoPlay.add(newDl.id);
                                armAutoPlayWatchdog(newDl);
                            }
                            scheduleRender();
                        } else {
                            playQueueAt(state.queue.cursor + 1);
                        }
                    }).catch(() => playQueueAt(state.queue.cursor + 1));
                    return true;
                }
            }

            if (libItem && libItem.title) {
                const cleanTitle = String(libItem.title).replace(/^\d{1,2}[-._\s]+\d{0,2}[-._\s]*/, '').trim() || libItem.title;
                notify('⚠ ' + lang().fileMissing);
                state.subTab = 'search';
                runSearch(cleanTitle);
                return false;
            }
            notify('⚠ ' + lang().trackUnavailable);
            return false;
        }

        // ---------- El quadre de Spoty: una cançó, un enllaç de cançó o un de llista ----------
        // Soulseek bloqueja una estona qui fa massa cerques seguides. Escrivint, se'n fa una
        // quan hi ha una pausa, i mai més de TOPALL cada FINESTRA; amb Retorn, sempre.
        const PAUSA = 650, TOPALL = 28, FINESTRA = 220_000;
        const TOPALL_LLISTES = 21;            // les llistes que es baixen no se les gasten totes: si no, el que s'escriu s'hauria d'esperar minuts
        const MOSTRA = 4;                     // cançons d'una llista que s'ensenyen abans d'afegir-la
        let fetes = [], cercaTimer = null, cercaNum = 0, cercada = '';
        const comptaCerca = () => { fetes = [...fetes.filter(q => Date.now() - q < FINESTRA), Date.now()]; };
        const quantFalta = (topall = TOPALL) => {
            const vives = fetes.filter(q => Date.now() - q < FINESTRA);
            return vives.length < topall ? 0 : vives[vives.length - topall] + FINESTRA - Date.now();
        };
        const cercant = () => Boolean(state.searching || cercaTimer || (state.enllac && state.enllac.carrega));
        const aturaPausa = () => { clearTimeout(cercaTimer); cercaTimer = null; };

        function netejaCerca() {
            aturaPausa();
            clearSearchPolls();
            cercaNum++;
            cercada = '';
            activeSearchTokens = [];
            Object.assign(state, { searchQuery: '', searchToken: null, searchGroups: [], totalRaw: 0, searching: false, enllac: null, llistes: [], llistaOberta: null, totesLlistes: '' });
        }

        /** Cada lletra que s'escriu, o el que s'enganxa. `ja`: s'ha premut Retorn. */
        function escriu(valor, ja = false) {
            aturaPausa();
            const q = valor.trim(), enllac = llegeixEnllac(valor), obert = state.enllac;
            if (!q) { netejaCerca(); return render(); }
            if (obert && obert.tipus === 'fitxer' && valor === state.searchQuery) return ja && obert.dades ? afegeixLlista(obert.dades) : render();
            if (/\r|\n/.test(valor) && LlistaFitxer) {
                const llistaText = LlistaFitxer.llegeix(valor, lang().etLlista);
                if (llistaText && llistaText.tracks && llistaText.tracks.length >= 2) {
                    netejaCerca();
                    const resum = llistaText.tracks[0].title + '… (' + llistaText.tracks.length + ')';
                    Object.assign(state, { searchQuery: resum, enllac: { tipus: 'fitxer', url: '', dades: { ...llistaText, type: 'fitxer' }, error: '' } });
                    return ja ? afegeixLlista(state.enllac.dades) : render();
                }
            }
            state.searchQuery = valor;
            if (enllac) return obreEnllac(enllac, ja);
            const web = LlistaWeb && /^(https?:|www\.)/i.test(q) ? LlistaWeb.adreca(q) : '';
            // D'aquestes ja se sap quins enllaços valen: la resta no porten cap llista, i alguna no vol programes
            if (web && !/(^|\.)(spotify\.(com|link)|youtube\.com|youtu\.be|beatport\.com|deezer\.com|music\.apple\.com)$/i.test(new URL(web).hostname)) {
                const info = { tipus: 'web', url: web, font: new URL(web).hostname.replace(/^www\./, '') };
                if (ja || (obert && obert.url === web)) return obreEnllac(info, ja);
                // Escrivint-la, a mitges ja sembla una adreça: s'espera que s'aturi
                netejaCerca();
                state.searchQuery = valor;
                cercaTimer = setTimeout(() => { cercaTimer = null; obreEnllac(info); }, PAUSA);
                return render();
            }
            if (/^(https?:|spotify:|www\.)/i.test(q)) {
                netejaCerca();
                Object.assign(state, { searchQuery: valor, enllac: { error: 'enllacNo' } });
                return render();
            }
            state.enllac = null;
            if (ja) return cercaTot(q);
            if (q.length > 2 && q !== cercada) cercaTimer = setTimeout(() => { cercaTimer = null; cercaTot(q); }, Math.max(PAUSA, quantFalta()));
            render();
        }

        /** Cançons a Soulseek i, alhora, àlbums i llistes de Deezer i Apple Music. */
        function cercaTot(q) {
            const cancons = runSearch(q, { llistes: true });
            cercaLlistes(q, cercaNum);
            return cancons;
        }

        function cercaLlistes(q, meva) {
            let dzAlbums = [], itAlbums = [];
            const fusionaAlbums = () => {
                if (meva !== cercaNum) return;
                const vistos = new Set(dzAlbums.map(x => x.nom + '|' + x.de));
                const extra = itAlbums.filter(x => !vistos.has(x.nom + '|' + x.de));
                const albums = [...dzAlbums, ...extra].slice(0, 14);
                const llistes = state.llistes.filter(x => x.type !== 'album');
                Object.assign(state, { llistes: [...albums, ...llistes], llistaOberta: null, totesLlistes: '' });
                render();
            };
            demanaDeezer('search/album?limit=50&q=' + encodeURIComponent(q))
                .then(r => triaLlistes(r.data, q, true), () => [])
                .then(noves => { dzAlbums = noves; fusionaAlbums(); });
            demanaItunes('search?media=music&entity=album&limit=35&term=' + encodeURIComponent(q))
                .then(r => triaAlbumsItunes(r && r.results, q), () => [])
                .then(noves => { if (noves.length) { itAlbums = noves; fusionaAlbums(); } });
            demanaDeezer('search/playlist?limit=50&q=' + encodeURIComponent(q))
                .then(r => triaLlistes(r.data, q, false), () => [])
                .then(noves => {
                    if (meva !== cercaNum) return;
                    const albums = state.llistes.filter(x => x.type === 'album');
                    Object.assign(state, { llistes: [...albums, ...noves], llistaOberta: null, totesLlistes: '' });
                    render();
                });
        }

        /** Tocar una llista trobada: ensenya què té. Tornar-hi, la plega. */
        async function obreLlista(clau) {
            const x = state.llistes.find(y => y.clau === clau);
            if (!x) return;
            state.llistaOberta = state.llistaOberta === clau ? null : clau;
            x.error = false;
            render();
            if (x.tracks || state.llistaOberta !== clau) return;
            try {
                if (x.font === 'Apple Music') {
                    const { results } = await demanaItunes('lookup?id=' + x.id + '&entity=song&limit=200');
                    x.tracks = (results || []).filter(y => y && (y.wrapperType === 'track' || y.kind === 'song')).map(y => {
                        const title = String(y.trackName || '').trim(), artist = String(y.artistName || x.qui || '').trim();
                        const durationMs = Number(y.trackTimeMillis) || 0, duration = durationMs > 0 ? Math.round(durationMs / 1000) : 0;
                        const cover = portadaItunesGran(y.artworkUrl100) || x.cover || '';
                        return { title, artist, duration, durationMs, query: (artist.split(',')[0].trim() + ' ' + title).trim(), ...(cover ? { cover } : {}) };
                    }).filter(y => y.title);
                } else {
                    const { data } = await demanaDeezer(x.type + '/' + x.id + '/tracks?limit=400');
                    x.tracks = data.map(y => {
                        const title = String((y && y.title) || '').trim(), artist = String((y && y.artist && y.artist.name) || '').trim(), duration = Number(y && y.duration) || 0;
                        const cover = (y && y.album && y.album.cover_big) || '';
                        return { title, artist, duration, durationMs: duration * 1000, query: (artist + ' ' + title).trim(), ...(/^https:/.test(cover) ? { cover } : {}) };
                    }).filter(y => y.title);
                }
            } catch { x.error = true; }
            render();
        }

        /** Una llista desada en un fitxer: s'ensenya igual que la d'un enllaç. */
        async function obreFitxer(f) {
            let x = { error: 'fitxerNo' };
            try { if (f.size < 5e6) x = LlistaFitxer.llegeix(LlistaFitxer.text(await f.arrayBuffer()), f.name); } catch {}
            if (x.enllac) return escriu(x.enllac);
            netejaCerca();
            Object.assign(state, { searchQuery: f.name, enllac: { tipus: 'fitxer', url: '', dades: x.tracks && { ...x, type: 'fitxer' }, error: x.error || '' } });
            render();
        }

        /** El text d'una pàgina de fora: el baixa el motor o, al telèfon, l'app. El navegador sol no hi pot entrar. */
        async function baixaPagina(url) {
            const t = lang(), diu = { tancada: t.webTancada, tipus: t.webRes, adreca: t.webNo, no: t.webNo };
            if (!native) {
                try { return await api('/api/pagina', { method: 'POST', body: { url } }); } catch (e) {
                    const m = /^pagina-(\w+)$/.exec(e.message);
                    throw new Error(m ? diu[m[1]] || t.webNo : /route not found|HTTP 404/i.test(e.message) ? t.webApp : e.message);
                }
            }
            const H = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CapacitorHttp;
            if (!H) throw new Error(t.webApp);
            let r;
            try { r = await H.get({ url, responseType: 'text', connectTimeout: 12000, readTimeout: 15000, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DonutRadio/1.8)', Accept: 'text/html,application/xhtml+xml' } }); } catch { throw new Error(t.webNo); }
            if (r.status !== 200) throw new Error([401, 403, 429, 451, 503].includes(r.status) ? t.webTancada : t.webNo);
            return { url: r.url || url, html: typeof r.data === 'string' ? r.data : '<script type="application/json">' + JSON.stringify(r.data) + '</script>' };
        }

        /** La primera imatge que s'obre: n'hi ha de les webs que només es veuen des d'allà. */
        async function portadaBona(urls) {
            for (const src of urls.filter(Boolean)) {
                if (typeof Image === 'undefined') return src;
                if (await new Promise(r => { const img = new Image(); img.onload = () => r(true); img.onerror = () => r(false); setTimeout(() => r(false), 4000); img.src = src; })) return src;
            }
            return '';
        }

        /** «Una cosa - Una altra»: hi ha webs que posen el títol davant. Unes quantes, preguntades a Deezer, ho aclareixen. */
        async function posaAlDret(tracks) {
            const n = Math.min(5, tracks.length), mostra = Array.from({ length: n }, (_, i) => tracks[Math.floor(i * tracks.length / n)]);
            const hiEs = async (a, b) => {
                const net1 = x => x.replace(/["()[\]]/g, ' ').replace(/\s+/g, ' ').trim();
                try { const { data } = await demanaDeezer('search?limit=1&q=' + encodeURIComponent('artist:"' + net1(a) + '" track:"' + net1(b) + '"')); return data && data.length ? 1 : 0; } catch { return 0; }
            };
            const punts = await Promise.all(mostra.map(async x => await hiEs(x.title, x.artist) - await hiEs(x.artist, x.title)));
            return punts.reduce((p, q) => p + q, 0) > 0 ? LlistaWeb.gira(tracks) : tracks;
        }

        /** Una llista o un àlbum de Deezer, amb la portada de cada cançó. */
        async function llistaDeezer(tipus, id) {
            const [meta, llistaResp] = await Promise.all([
                demanaDeezer(tipus + '/' + id).catch(() => null),
                demanaDeezer(tipus + '/' + id + '/tracks?limit=400'),
            ]);
            const rawList = (llistaResp && llistaResp.data) || (meta && meta.tracks && meta.tracks.data) || [];
            const coverMeta = (meta && (meta.cover_big || meta.picture_big || meta.cover_medium || meta.picture_medium)) || '';
            const tracks = rawList.map(y => {
                const title = String((y && y.title) || '').trim();
                const artist = String((y && y.artist && y.artist.name) || (meta && meta.artist && meta.artist.name) || '').trim();
                const duration = Number(y && y.duration) || 0;
                const cover = (y && y.album && y.album.cover_big) || coverMeta;
                return { title, artist, duration, durationMs: duration * 1000, query: (artist.split(',')[0].trim() + ' ' + title).trim(), ...(/^https:/.test(cover) ? { cover } : {}) };
            }).filter(y => y.title);
            if (!tracks.length) throw new Error(lang().llistaNo);
            const name = String((meta && meta.title) || 'Deezer').trim();
            return { type: tipus, source: 'Deezer', name, cover: /^https:/.test(coverMeta) ? coverMeta : '', total: tracks.length, tracks };
        }

        async function obreEnllac(infoEnllac, ja = false) {
            const { tipus, url, font, id } = infoEnllac;
            const hiEra = state.enllac;
            if (hiEra && hiEra.url === url && !(ja && hiEra.error)) {
                if (ja && hiEra.dades && tipus !== 'track') return afegeixLlista({ ...hiEra.dades, url });
                return render();
            }
            const text = state.searchQuery;
            netejaCerca();
            const nomBp = font === 'Beatport' ? nomBeatport(url) : '';
            if (nomBp && tipus !== 'playlist') return tipus === 'album' ? cercaTot(nomBp) : runSearch(nomBp);
            const e = { tipus, url, font: font || '', carrega: true, dades: null, error: '' };
            Object.assign(state, { searchQuery: text, enllac: e });
            render();
            try {
                if (tipus === 'web') {
                    const p = await baixaPagina(url), x = LlistaWeb.llegeix(p.html, p.url || url);
                    if (!x) throw new Error(LlistaWeb.barrada(p.html) ? lang().webTancada : lang().webRes);
                    const tracks = x.dubte ? await posaAlDret(x.tracks) : x.tracks;
                    const cover = await portadaBona([x.cover, ...tracks.slice(0, 2).map(y => y.cover)]);
                    recordaEnllac(e.dades = { type: 'playlist', source: font, name: x.name, cover, total: tracks.length, tracks }, url);
                } else if (font === 'Beatport') {
                    // Primer l'original, amb l'ordre, les versions i les portades de Beatport.
                    let original;
                    try {
                        const pagina = await baixaPagina(url);
                        if (!pagina.url || pagina.url === url || llegeixEnllac(pagina.url)?.url === url) {
                            original = LlistaFitxer.paginaBeatport(pagina.html, url);
                        }
                    } catch {}
                    if (state.enllac !== e) return;
                    if (original) {
                        e.dades = { ...original, name: original.name || nomBp || 'Beatport', type: 'playlist', source: 'Beatport', total: original.tracks.length };
                    } else {
                        // Si no hi ha accés, indiquem la procedència de la còpia o oferim enganxar la pàgina.
                        try {
                            const cerca = async q => (await demanaDeezer('search/playlist?limit=50&q=' + encodeURIComponent(q))).data || [];
                            const top = topBeatport(url), que = top && ('beatport top 100 ' + top.genere).trim();
                            // El Top 100 canvia cada dia i Deezer no ordena per data: es pregunta de més d'una manera
                            const x = top ? triaTop100((await Promise.all([que, que + ' daily updated', que + ' tracks auto generated'].map(q => cerca(q).catch(() => [])))).flat(), top.genere)
                                : nomBp && triaBeatport(await cerca(nomBp), nomBp);
                            if (x) {
                                e.dades = await llistaDeezer('playlist', x.id);
                                if (top) e.dades.name = top.nom;
                                e.viaDeezer = (top && /^\d{4}-\d\d-\d\d/.exec(x.mod_date || x.creation_date || '') || [''])[0].split('-').reverse().join('-') || true;
                            }
                        } catch {}
                        if (!e.dades) Object.assign(e, { tipus: 'copia', avis: '' });
                    }
                } else if (font === 'Deezer') {
                    if (tipus === 'track') {
                        const d = await demanaDeezer('track/' + id);
                        const title = String((d && d.title) || '').trim(), artist = String((d && d.artist && d.artist.name) || '').trim();
                        if (!title) throw new Error();
                        const cover = (d && d.album && (d.album.cover_big || d.album.cover_medium)) || '';
                        e.dades = { name: (artist ? artist + ' ' : '') + title, cover: /^https:/.test(cover) ? cover : '' };
                    } else {
                        recordaEnllac(e.dades = await llistaDeezer(tipus, id), url);
                    }
                } else if (font === 'Apple Music') {
                    const { results } = await demanaItunes('lookup?id=' + id + '&entity=song&limit=200');
                    const items = Array.isArray(results) ? results : [];
                    if (tipus === 'track') {
                        const song = items.find(y => String(y.trackId) === String(id)) || items.find(y => y.wrapperType === 'track' || y.kind === 'song');
                        if (!song || !song.trackName) throw new Error();
                        const artist = String(song.artistName || '').trim(), title = String(song.trackName || '').trim();
                        e.dades = { name: (artist ? artist.split(',')[0].trim() + ' ' : '') + title, cover: portadaItunesGran(song.artworkUrl100) };
                    } else {
                        const col = items.find(y => y.wrapperType === 'collection') || items[0];
                        const cover = portadaItunesGran(col && col.artworkUrl100);
                        const tracks = items.filter(y => y && (y.wrapperType === 'track' || y.kind === 'song')).map(y => {
                            const title = String(y.trackName || '').trim(), artist = String(y.artistName || (col && col.artistName) || '').trim();
                            const durationMs = Number(y.trackTimeMillis) || 0, duration = durationMs > 0 ? Math.round(durationMs / 1000) : 0;
                            const trkCover = portadaItunesGran(y.artworkUrl100) || cover;
                            return { title, artist, duration, durationMs, query: (artist.split(',')[0].trim() + ' ' + title).trim(), ...(trkCover ? { cover: trkCover } : {}) };
                        }).filter(y => y.title);
                        if (!tracks.length) throw new Error(lang().llistaNo);
                        recordaEnllac(e.dades = { type: 'album', source: 'Apple Music', name: String((col && col.collectionName) || 'Apple Music').replace(/\s*-\s*(?:Single|EP)$/i, '').trim(), cover, total: tracks.length, tracks }, url);
                    }
                } else if (font === 'YouTube' || font === 'SoundCloud') {
                    const endpoint = font === 'YouTube'
                        ? 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(url)
                        : 'https://soundcloud.com/oembed?format=json&url=' + encodeURIComponent(url);
                    let d = null;
                    try {
                        const r = await fetch(endpoint);
                        if (r.ok) d = await r.json();
                    } catch {}
                    if (d && d.title) {
                        const query = netejaTitolVideo(d.title, d.author_name || '');
                        if (!query) throw new Error();
                        e.dades = { name: query, cover: /^https:/.test(d.thumbnail_url || '') ? d.thumbnail_url : '' };
                    } else {
                        const parsed = await api('/api/spotify/parse', { method: 'POST', body: { url } });
                        if (!parsed || !parsed.name) throw new Error();
                        e.dades = parsed;
                    }
                } else if (tipus === 'track' && !font) {
                    // Els motors només llegeixen llistes; el nom d'una cançó, Spotify el dona a tothom
                    const r = await fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent(url));
                    const d = r.ok ? await r.json() : null;
                    if (!d || !d.title) throw new Error();
                    e.dades = { name: String(d.title), cover: /^https:/.test(d.thumbnail_url || '') ? d.thumbnail_url : '' };
                } else {
                    const parsed = await api('/api/spotify/parse', { method: 'POST', body: { url } });
                    e.dades = parsed;
                    if (parsed && parsed.type === 'track') {
                        e.tipus = 'track';
                    } else {
                        recordaEnllac(parsed, url);
                    }
                }
            } catch (err) {
                e.error = e.tipus === 'track' ? 'enllacCancoNo' : (err.message || String(err));
            }
            e.carrega = false;
            if (state.enllac !== e) return;   // mentrestant s'ha escrit una altra cosa
            if (e.tipus === 'track' && e.dades) {
                const cerca = (e.dades.tracks && e.dades.tracks[0] && e.dades.tracks[0].query) || e.dades.name;
                return runSearch(cerca, { deEnllac: true });
            }
            render();
        }

        /** Una pàgina de Beatport copiada. Un sol tema només val si s'estava esperant: podria ser un títol per cercar. */
        function enganxaBeatport(html) {
            const e = state.enllac && state.enllac.tipus === 'copia' ? state.enllac : null;
            const ll = LlistaFitxer && LlistaFitxer.beatport(html);
            if (!ll || (ll.tracks.length < 2 && !e)) return false;
            const url = (e && e.url) || ll.url;
            const name = ll.name || (url.replace(/^https:\/\/[^/]+\//, '').split('/').filter(x => x && !/^\d+$/.test(x)).slice(-2).join(' ').replace(/-/g, ' ')) || 'Beatport';
            netejaCerca();
            Object.assign(state, { searchQuery: name, enllac: { tipus: 'fitxer', font: 'Beatport', url, dades: { ...ll, name, url, source: 'Beatport', type: 'fitxer' }, error: '' } });
            render();
            return true;
        }

        /** El botó d'enganxar. On el navegador no ho deixa fer, ho ha de fer la persona al quadre. */
        async function llegeixPortaretalls() {
            const e = state.enllac;
            if (!e || e.tipus !== 'copia') return;
            let html = null;
            try {
                html = '';
                for (const x of await navigator.clipboard.read()) if (x.types.includes('text/html')) html += await (await x.getType('text/html')).text();
            } catch { html = null; }
            if (state.enllac !== e || (html && enganxaBeatport(html))) return;
            e.avis = html === null ? 'bpMa' : 'bpNo';
            render();
            const camp = html === null && container.querySelector('#trk-q');
            if (camp && camp.focus) { camp.focus(); if (camp.select) camp.select(); }
        }

        /** `deEnllac`: el quadre conserva l'enllaç i no el nom que se n'ha llegit. */
        async function runSearch(rawQuery, { deEnllac = false, llistes = false } = {}) {
            const q = String(rawQuery || '').trim();
            if (!q) return;
            const info = analitzaCerca(q);
            aturaPausa();
            clearSearchPolls();
            if (!deEnllac) {
                state.enllac = null;
                if (state.searchQuery.trim() !== q) state.searchQuery = q;   // si és el que s'escriu, ni un espai
            }
            if (!llistes) state.llistes = [];
            const meva = ++cercaNum;
            if (cercada !== q) Object.assign(state, { blocs: {}, totesCarpetes: false });
            cercada = q;
            errorCerca = false;
            state.searchToken = null;
            activeSearchTokens = [];
            state.totalRaw = 0;
            if (!info.consulta) {
                state.searching = false;
                state.searchGroups = [];
                render();
                return;
            }
            state.searching = true;
            state.subTab = 'search';
            render();
            comptaCerca();
            try {
                // Regla 1 + Regla 2 + Regla 5: consulta normalitzada (la base si hi ha versió, o l'exacta si és simple o genèrica)
                const res = await api('/api/search', { method: 'POST', body: { query: info.consulta } });
                if (meva !== cercaNum) return;
                let myToken = state.searchToken = res.token;
                activeSearchTokens = [res.token];
                // Regla 2: si combina artista/títol + versió, també llancem l'específica per reunir totes les còpies sense ocultar la resta de mescles
                if (info.teVersio && info.extra && quantFalta(TOPALL_LLISTES) === 0) {
                    comptaCerca();
                    api('/api/search', { method: 'POST', body: { query: info.extra } })
                        .then(rExtra => {
                            if (meva === cercaNum && rExtra && rExtra.token && !activeSearchTokens.includes(rExtra.token)) {
                                activeSearchTokens.push(rExtra.token);
                            }
                        })
                        .catch(() => {});
                }
                const variants = info.esGenerica ? [] : consultesSoulseek({ title: info.consulta }).map(normalitzaCerca).filter(Boolean);
                const alt = variants.find(v => v !== info.consulta && v !== info.extra) || '';
                let provadaAlt = info.esGenerica || !alt;
                const schedule = [500, 1200, 2200, 3800, 6500];
                schedule.forEach((ms, i) => {
                    const tm = setTimeout(async () => {
                        if (meva !== cercaNum || state.searchToken !== myToken) return;
                        await loadSearchResults();
                        if (meva !== cercaNum || state.searchToken !== myToken) return;
                        const ultim = i === schedule.length - 1;
                        if (grupsDe !== myToken && (ultim || i >= 1)) state.searchGroups = [];
                        // Si el títol duia apòstrofs o afegits i Soulseek no torna res, es prova la variant sense perdre tokens anteriors (mai per a cerques genèriques, Regla 5)
                        if (!ultim && !errorCerca && !provadaAlt && i >= 1 && state.totalRaw === 0 && state.searchGroups.length === 0 && quantFalta() === 0) {
                            provadaAlt = true;
                            try {
                                comptaCerca();
                                const r2 = await api('/api/search', { method: 'POST', body: { query: alt } });
                                if (meva !== cercaNum) return;
                                if (r2 && r2.token) {
                                    if (!activeSearchTokens.includes(r2.token)) activeSearchTokens.push(r2.token);
                                    myToken = state.searchToken = r2.token;
                                }
                            } catch {}
                        }
                        if (ultim) state.searching = false;
                        render();
                    }, ms);
                    searchPollTimers.push(tm);
                });
            } catch (e) {
                if (meva !== cercaNum) return;
                state.searching = false;
                state.searchGroups = [];
                errorCerca = true;
                notify(e.message);
                render();
            }
        }

        async function grabTrack(best, fallbacks = [], autoPlay = false, priorTried = null, callat = false) {
            if (!best) return;
            // Instant 0.01s playback if this exact track is already in the local library!
            if (autoPlay) {
                const libHit = findLibraryMatchForFile(state.library, best);
                if (libHit) {
                    notify('♪ ' + (libHit.title || best.title || 'Track'));
                    playItem(libHit);
                    render();
                    return;
                }
            }
            try {
                const dl = await api('/api/downloads', {
                    method: 'POST',
                    body: {
                        username: best.username,
                        filename: best.filename,
                        size: best.size,
                        bitrate: best.bitrate,
                        duration: best.duration,
                        ...(best.url ? { url: best.url } : {}),
                        fallbacks,
                    },
                });
                upsertDownload(dl);
                if (autoPlay) {
                    const tried = priorTried ? new Set(priorTried) : new Set();
                    tried.add(best.username);
                    singleFallbacks.set(dl.id, {
                        title: dl.title || best.title || 'Track',
                        peers: Array.isArray(fallbacks) ? fallbacks.slice() : [],
                        triedUsers: tried,
                    });
                    retriedCompleted.delete(dl.id);
                    if (dl.state === 'completed' || (dl.downloaded || 0) >= streamStartThreshold(dl)) {
                        playItem(dl);
                    } else {
                        pendingAutoPlay.add(dl.id);
                        armAutoPlayWatchdog(dl);
                        notify('⏳ ' + (dl.title || 'track') + '…');
                    }
                } else if (!callat) {
                    notify('↓ ' + (dl.title || 'track'));
                }
                render();
                return true;
            } catch (e) {
                if (!callat) notify(e.message);
            }
        }

        // ---------- Les carpetes d'un usuari de Soulseek ----------
        const compartides = new Map(); // usuari -> l'arbre del que comparteix: entrar i sortir-ne no ho torna a demanar
        const MOSTRA_CARPETA = 200;
        /** Si fa fer cua o no, segons l'última cerca on ha sortit; si no hi és, no se sap. */
        const cuaDe = username => state.searchGroups.flatMap(g => [g.best, ...(g.peers || [])]).find(p => p.username === username) || null;
        async function llegeixCompartides(username) {
            const arbre = arbreCarpetes((await api('/api/browse/' + encodeURIComponent(username))).dirs);
            compartides.delete(username);
            compartides.set(username, arbre);
            if (compartides.size > 6) compartides.delete(compartides.keys().next().value);
            return arbre;
        }

        // Una carpeta sola, sense demanar tot el que comparteix: per dir quantes en té i baixar-la d'un toc
        const carpetes = new Map(), demanant = new Map(), carpetesBaixant = new Set(); // «usuari|camí» -> { cami, fitxers } o { falla }
        const MOLTES = 100, ALHORA = 3;
        let motorSapCarpetes = true, comptant = 0, tempsCompta = null;
        /** El que se'n sap ja, sense demanar res. */
        const carpetaSabuda = (usuari, cami) => (compartides.get(usuari) && compartides.get(usuari).get(cami)) || carpetes.get(usuari + '|' + cami);
        function demanaCarpeta(usuari, cami) {
            const k = usuari + '|' + cami, sabuda = carpetaSabuda(usuari, cami);
            if (sabuda && !sabuda.falla) return Promise.resolve(sabuda);
            if (demanant.has(k)) return demanant.get(k);
            const p = (async () => {
                let node = null;
                try {
                    const r = await api('/api/folder/' + encodeURIComponent(usuari) + '?dir=' + encodeURIComponent(cami));
                    node = arbreCarpetes([{ name: cami, files: r && r.files }]).get(cami) || null;
                } catch (e) {
                    // Un motor d'abans no en sap: no s'hi insisteix a cada fila
                    if (/route not found|not implemented|unimplemented/i.test((e.message || '') + ' ' + (e.code || ''))) motorSapCarpetes = false;
                }
                demanant.delete(k);
                carpetes.set(k, node || { falla: true });
                if (carpetes.size > 500) carpetes.delete(carpetes.keys().next().value);
                return node;
            })();
            demanant.set(k, p);
            return p;
        }
        function comptaAviat() {
            if (motorSapCarpetes && !tempsCompta && state.subTab === 'search' && state.searchGroups.length) tempsCompta = setTimeout(comptaVisibles, 400);
        }
        /** Pregunta quantes cançons hi ha a la carpeta dels resultats que es veuen, de tres en tres. */
        function comptaVisibles() {
            tempsCompta = null;
            if (!motorSapCarpetes || !container || state.subTab !== 'search' || state.status !== 'connected' || (typeof document !== 'undefined' && document.hidden)) return;
            const alt = window.innerHeight || Infinity;
            for (const el of container.querySelectorAll('[data-trk-dir]')) {
                if (comptant >= ALHORA) return;
                if (!el.getBoundingClientRect) continue;
                const r = el.getBoundingClientRect(), [usuari, cami] = el.dataset.trkDir.split('|').map(decodeURIComponent);
                if (!(r.height > 0 && r.bottom > 0 && r.top < alt) || carpetaSabuda(usuari, cami) || demanant.has(usuari + '|' + cami)) continue;
                comptant++;
                demanaCarpeta(usuari, cami).then(() => { comptant--; if (state.subTab === 'search') render(); });
            }
        }
        /** Baixa la carpeta d'un resultat. Si és molt grossa, diu quantes en són i espera un segon toc. */
        async function baixaCarpetaDe(usuari, cami) {
            const k = usuari + '|' + cami;
            if (carpetesBaixant.has(k)) return;
            carpetesBaixant.add(k);
            render();
            let node = await demanaCarpeta(usuari, cami);
            if (!node) { try { node = (await llegeixCompartides(usuari)).get(cami); } catch {} }
            carpetesBaixant.delete(k);
            render();
            if (!node || !node.fitxers.length) return notify(lang().errCarpetes.replace('{u}', usuari));
            const xs = quinesFalten(node, usuari), t = lang();
            if (xs.length > MOLTES && !armat.toca('carpeta:' + k)) {
                return notify(t.carpetaGran.replace('{n}', quants('nCanc', xs.length, t)).replace('{mida}', fmtSize(xs.reduce((n, x) => n + (Number(x.size) || 0), 0))));
            }
            return baixaFitxers(xs, node, usuari);
        }
        /** El botó que la baixa, amb quantes en té així que se sap. `minim`: les que ja se n'han vist. */
        function botoBaixaCarpeta(x, t, minim = 0) {
            const cami = carpetaDe(x.filename);
            if (!esSoulseek(x) || !cami) return '';
            const k = x.username + '|' + cami, node = carpetaSabuda(x.username, cami), n = node && !node.falla ? node.fitxers.length : 0, dades = { 'trk-dir': [x.username, cami].map(encodeURIComponent).join('|') };
            if (armat.es('carpeta:' + k)) return boto({ led: 'verd', ico: 'fet', compta: String(n), titol: t.baixaCarpeta + ' · ' + quants('nCanc', n, t), dades, classe: 'led-m armat', estil: '--fet:-' + armat.fa() + 'ms' });
            const va = carpetesBaixant.has(k);
            return boto({ led: 'blau', ico: va ? 'gira' : 'carpetaBaixa', compta: n ? String(n) : minim ? minim + '+' : '', titol: t.baixaCarpeta + (n ? ' · ' + quants('nCanc', n, t) : ''), dades, classe: (va ? 'encen carrega ' : '') + 'led-m' });
        }

        /** Obre el que comparteix algú, a la carpeta `cami` (o la més propera que hi hagi). `marca`: la cançó d'on es ve. */
        async function openBrowse(username, cami = '', marca = '') {
            const br = state.browse = { username, cami, marca, arbre: compartides.get(username) || null, error: false, mostra: MOSTRA_CARPETA, cua: cuaDe(username) };
            state.subTab = 'browse';
            const situa = () => { while (br.cami && !br.arbre.has(br.cami)) br.cami = carpetaDe(br.cami); };
            if (br.arbre) situa();
            render();
            if (container.scrollTo) container.scrollTo({ top: 0 });
            if (br.arbre) return;
            try {
                br.arbre = await llegeixCompartides(username);
                situa();
            } catch { br.error = true; }
            if (state.browse === br) render();
        }
        function vesACarpeta(cami) {
            if (!state.browse) return;
            Object.assign(state.browse, { cami, mostra: MOSTRA_CARPETA });
            render();
            if (container.scrollTo) container.scrollTo({ top: 0 });
        }
        const nodeObert = () => { const br = state.browse; return (br && br.arbre && br.arbre.get(br.cami)) || null; };
        const fitxerDe = (f, node, username = state.browse.username) => ({ ...f, username, filename: (node.cami ? node.cami + '\\' : '') + f.filename, title: f.filename.replace(/\.[a-z0-9]{2,5}$/i, '') });
        const baixadaDe = x => state.downloads.find(d => d.username === x.username && d.filename === x.filename && d.state !== 'failed' && d.state !== 'cancelled');
        /** Les cançons de la carpeta oberta (les de dins, no) que encara no es tenen ni es baixen. */
        async function baixaCarpeta() {
            const node = nodeObert();
            return node && baixaFitxers(quinesFalten(node, state.browse.username), node, state.browse.username);
        }
        const nomFitxer = s => String(s || '').split(/[\\/]/).pop().toLowerCase();
        /** La cançó de la Biblioteca que és aquest fitxer. De «01 - Intro.mp3» n'hi ha a molts discos: si ve d'un altre lloc, ha de pesar igual. */
        const jaHiEs = x => state.library.find(y => y.username === x.username && y.filename === x.filename)
            || state.library.find(y => y.size && y.size === x.size && nomFitxer(y.filename) === nomFitxer(x.filename));
        const quinesFalten = (node, usuari) => node.fitxers.map(f => fitxerDe(f, node, usuari)).filter(x => !jaHiEs(x) && !baixadaDe(x));
        /**
         * La carpeta, com una llista: agrupada a Descàrregues, a la Biblioteca i al disc. Les cançons que ja es tenien
         * també hi són. `origen` diu d'on ve: les que fallin es tornen a demanar allà, i no una altra versió a un altre lloc.
         */
        function llistaDeCarpeta(node, usuari) {
            const origen = usuari + '|' + node.cami, nom = nomCarpeta(node.cami) || usuari, de = /^(?!(?:va|v\.a\.?|vari\S*|\d+) - )(.{2,60}?) - /i.exec(nom);
            let pl = state.playlists.find(x => x.origen === origen);
            if (!pl) {
                for (const p of state.playlists) p.expanded = false;
                pl = { id: 'pl-' + Date.now(), name: nom, cover: '', url: '', type: 'propia', origen, expanded: true, tracks: [] };
                state.playlists.unshift(pl);
            }
            for (const f of node.fitxers) {
                const x = fitxerDe(f, node, usuari);
                if (pl.tracks.some(y => y.fitxer === x.filename)) continue;
                const trams = Noms.estandard({ nom: x.title, album: nom }).split(' - '), artist = trams.length > 1 ? trams.shift() : de ? de[1] : '', title = trams.join(' - ');
                pl.tracks.push({ artist, title, duration: x.duration || 0, query: (artist || nom) + ' ' + title, fitxer: x.filename, status: 'pending', dlId: null, trackUuid: null, progress: 0, speed: 0, badge: '' });
            }
            return pl;
        }
        /** Lliga cada cançó de la llista amb el fitxer que ja es té o la baixada que li toca. */
        function lligaCarpeta(pl, xs) {
            for (const x of xs) {
                const trk = pl.tracks.find(y => y.fitxer === x.filename), hi = trk && jaHiEs(x), dl = trk && !hi && baixadaDe(x), va = hi || dl;
                if (!va || trk.status === 'playing' || trk.status === 'cancelled') continue;
                Object.assign(trk, { dlId: va.id, trackUuid: 'trk-' + va.id, badge: formatBadge(x), speed: 0 },
                    hi || dl.state === 'completed' ? { status: 'ready', progress: 1 } : { status: 'downloading', progress: dl.progress || 0 });
            }
        }
        /** Torna a demanar al mateix usuari les cançons que falten. Fals, si ja no les hi té. */
        async function tornaCarpeta(pl, falten, viva) {
            const i = pl.origen.indexOf('|'), usuari = pl.origen.slice(0, i), node = await demanaCarpeta(usuari, pl.origen.slice(i + 1));
            const seves = new Map((node && node.fitxers || []).map(f => fitxerDe(f, node, usuari)).map(x => [x.filename, x]));
            let fets = 0;
            for (const trk of falten) {
                const x = seves.get(trk.fitxer);
                if (!viva()) return true;
                if (!x || !pl.tracks.includes(trk) || trk.status === 'cancelled' || enMarxa(trk) || esDesada(trk)) continue;
                if (!jaHiEs(x) && !baixadaDe(x)) {
                    deixa(trk);
                    trk.dlId = null;
                    if (!await grabTrack(x, [], false, null, true)) continue;
                }
                lligaCarpeta(pl, [x]);
                fets++;
            }
            savePlaylistLocal();
            return fets > 0;
        }
        async function baixaFitxers(xs, node, usuari) {
            const pl = node.fitxers.length > 1 ? llistaDeCarpeta(node, usuari) : null, totes = node.fitxers.map(f => fitxerDe(f, node, usuari));
            if (pl) {
                recupera(pl);
                lligaCarpeta(pl, totes);
                savePlaylistLocal();
                render();
            }
            if (!xs.length) return notify(lang().jaHiSon);
            if (pl) { pl._rondes = 0; persistents.add(pl.id); desaBaixant(pl.id); demanades.add(pl.id); }
            let fets = 0;
            for (const x of xs) {
                const trk = pl && pl.tracks.find(y => y.fitxer === x.filename);
                // Mentre es demanaven s'ha pogut treure la llista, o cancel·lar-ne alguna
                if (pl && (!state.playlists.includes(pl) || !trk || trk.status === 'cancelled')) continue;
                if (!await grabTrack(x, [], false, null, true)) continue;
                fets++;
                if (!pl) continue;
                if (state.playlists.includes(pl) && trk.status !== 'cancelled') lligaCarpeta(pl, [x]);
                else { const dl = baixadaDe(x); if (dl) oblida(dl.id); }
            }
            if (pl) { savePlaylistLocal(); programaReintentLlista(pl); render(); }
            notify(fets ? '↓ ' + quants('nCanc', fets, lang()) : '⚠ ' + lang().errCarpetes.replace('{u}', xs[0].username));
        }

        // ---------- Rendering ----------

        function statusPill(t) {
            const dot = state.status === 'connected' ? 'bg-emerald-400'
                : state.status === 'connecting' ? 'bg-amber-400 animate-pulse' : 'bg-rose-400';
            const label = state.status === 'connected' ? t.connected
                : state.status === 'connecting' ? t.connecting : t.offline;
            return '<span class="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-white/80">' +
                '<span class="w-2 h-2 rounded-full ' + dot + '"></span>' + esc(label) +
                (state.engineInfo && state.engineInfo.username && state.status === 'connected'
                    ? ' <span class="text-white/40">· ' + esc(state.engineInfo.username) + '</span>' : '') +
                '</span>';
        }

        // ---------- Spotify Playlist Queue Engine ----------

        function afegeixLlista(data) {
            const newPl = {
                id: 'pl-' + Date.now(),
                name: data.name || 'Spotify Playlist',
                cover: data.cover || '',
                url: data.url || '',
                type: data.type || 'playlist',
                expanded: true,
                tracks: (data.tracks || []).map(tr => ({ ...tr, status: 'pending', dlId: null, trackUuid: null, progress: 0, speed: 0, badge: '' })),
            };
            for (const p of state.playlists) p.expanded = false;
            state.playlists.unshift(newPl);
            state.playlist = newPl;
            syncPlaylistWithLibrary();
            savePlaylistLocal();
            netejaCerca();
            state.subTab = 'library'; // allà hi ha els botons; el progrés, a Descàrregues
            render();
        }

        const urlDeezer = x => 'https://www.deezer.com/' + x.type + '/' + x.id;
        const urlCataleg = x => (x && x.font === 'Apple Music' ? 'https://music.apple.com/album/' + x.id : urlDeezer(x));

        /** Les importades abans no duien l'enllaç: si se'n torna a llegir un amb les mateixes cançons, és el seu. */
        function recordaEnllac(data, url) {
            const titols = new Set(((data && data.tracks) || []).map(x => plega(x.title)));
            for (const pl of state.playlists) {
                if (pl.url || pl.type === 'propia' || !pl.tracks.length) continue;
                if (pl.tracks.filter(x => titols.has(plega(x.title))).length >= .8 * Math.max(pl.tracks.length, titols.size)) pl.url = url;
            }
            savePlaylistLocal();
        }

        /** Les de Deezer es poden retrobar soles: el mateix nom i la mateixa portada. */
        async function buscaEnllac(pl) {
            const foto = /\/images\/\w+\/(\w{20,})\//.exec(portadaLlista(pl));
            if (!foto || !/dzcdn|deezer/.test(portadaLlista(pl))) return '';
            const album = pl.type === 'album';
            const { data } = await demanaDeezer('search/' + (album ? 'album' : 'playlist') + '?limit=50&q=' + encodeURIComponent(pl.nom0 || pl.name));
            const x = (data || []).find(y => String((album ? y.cover_medium : y.picture_medium) || '').includes(foto[1]));
            return x ? urlDeezer({ type: album ? 'album' : 'playlist', id: x.id }) : '';
        }

        async function copiaText(text) {
            try { await navigator.clipboard.writeText(text); return true; } catch {}
            const a = document.createElement('textarea');
            a.value = text; a.style.cssText = 'position:fixed;opacity:0';
            document.body.appendChild(a); a.select();
            let fet = false;
            try { fet = document.execCommand('copy'); } catch {}
            a.remove();
            return fet;
        }

        /** Té enllaç, o en pot tenir: les fetes aquí i les d'un fitxer, no. */
        const potTenirUrl = pl => pl.type !== 'propia' && (pl.type !== 'fitxer' || Boolean(pl.url));

        /** La llista en un fitxer CSV, d'Excel, de Spotify (Exportify) i que la lupa sap tornar a llegir. */
        async function exportaCsv(pl) {
            const nom = (pl.name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '') || 'llista') + '.csv';
            const csv = LlistaFitxer.escriu(pl.tracks.map(x => (noms[x.dlId] ? { ...x, ...artistaTitol(noms[x.dlId]) } : x)));
            const t = lang();
            try {
                const r = desaFitxer ? await desaFitxer(nom, csv) : native ? (await native.desaFitxer({ nom, text: csv, tipus: 'text/csv' })).desat : baixaFitxer(nom, csv);
                if (r) notify('✓ ' + t.csvFet);
            } catch (e) { notify('⚠ ' + (e && e.code === 'UNIMPLEMENTED' ? t.csvApp : t.csvNo)); }
        }

        /** Al navegador, a les baixades. A l'app per a Mac surt el quadre de desar, i no cal dir res més. */
        function baixaFitxer(nom, text) {
            const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
            a.href = url; a.download = nom; a.style.display = 'none';
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 60000);
            return !(root.__RADIO_MAC__ || root.__TRACKS_BOOTSTRAP__);
        }

        async function copiaEnllac(pl) {
            if (!pl.url) {
                pl.url = await buscaEnllac(pl).catch(() => '');
                if (pl.url) savePlaylistLocal();
            }
            if (!pl.url) return notify(lang().enllacFalta);
            if (!await copiaText(pl.url)) return notify(pl.url);
            notify('✓ ' + lang().enllacCopiat);
            state.copiat = pl.id;
            render();
            setTimeout(() => { if (state.copiat === pl.id) { state.copiat = ''; render(); } }, 1400);
        }

        // ---------- Llistes pròpies: nom i imatge ----------
        /** De la foto que sigui, un quadrat petit: es desa amb la llista, i hi han de cabre totes. */
        async function fotoPetita(fitxer) {
            const src = URL.createObjectURL(fitxer);
            try {
                const img = new Image();
                await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = src; });
                const w = img.naturalWidth, h = img.naturalHeight, c = Math.min(w, h), tela = document.createElement('canvas');
                if (!c) throw new Error('foto');
                tela.width = tela.height = 256;
                const g = tela.getContext('2d');
                g.fillStyle = '#18181b';
                g.fillRect(0, 0, 256, 256);
                g.drawImage(img, (w - c) / 2, (h - c) / 2, c, c, 0, 0, 256, 256);
                return tela.toDataURL('image/jpeg', .85);
            } finally { URL.revokeObjectURL(src); }
        }

        /** Tria un fitxer del dispositiu. */
        function triaUn(accept, fes) {
            const camp = document.createElement('input');
            Object.assign(camp, { type: 'file', accept });
            camp.style.display = 'none';
            camp.oncancel = () => camp.remove();
            camp.onchange = async () => {
                const f = camp.files && camp.files[0];
                camp.remove();
                if (f) await fes(f);
            };
            document.body.appendChild(camp);
            camp.click();
        }

        /** Tria una imatge del dispositiu per a la llista `id`, o per a la que s'està creant. */
        const triaFoto = id => triaUn('image/*', async f => {
            let foto;
            try { foto = await fotoPetita(f); } catch { return notify('⚠ ' + lang().fotoNo); }
            posaFoto(id, foto);
        });

        function posaFoto(id, foto) {
            const pl = state.playlists.find(x => x.id === id);
            if (pl) {
                const abans = { cover: pl.cover, cover0: pl.cover0 };
                Object.assign(pl, { cover0: portadaLlista(pl), cover: foto });
                if (!savePlaylistLocal()) { Object.assign(pl, abans); savePlaylistLocal(); notify('⚠ ' + lang().noDesa); }
            } else if (state.nova) state.nova.cover = foto;
            render();
        }

        const enfoca = (sel, tot) => { const c = container.querySelector(sel); if (c && c.focus) { c.focus(); if (tot && c.select) c.select(); } };

        function creaLlista() {
            const nom = state.nova ? state.nova.nom.trim() : '';
            if (!nom) return enfoca('#trk-nova-nom');
            const { cover } = state.nova;
            state.nova = null;
            state.libFilter = '';
            afegeixPropia(nom, cover);
        }
        function afegeixPropia(name, cover = '') {
            const pl = { id: 'pl-' + Date.now(), name, cover, url: '', type: 'propia', expanded: false, tracks: [] };
            state.playlists.unshift(pl);
            obreSeccio(pl.id, true);      // oberta: es veu on s'han de deixar les cançons
            if (!savePlaylistLocal()) notify('⚠ ' + lang().noDesa);
            render();
            return pl.id;
        }

        /** Acaba de canviar el nom. Sense nom, es queda el que tenia. */
        function acabaNom(val) {
            const e = state.edita, pl = e && state.playlists.find(x => x.id === e.id);
            if (!e) return;
            state.edita = null;
            const nom = e.nom.trim();
            if (val && pl && nom && nom !== pl.name) {
                pl.nom0 = pl.nom0 || pl.name;
                pl.name = nom;
                savePlaylistLocal();
            }
            scheduleRender();
        }

        function removePlaylist(plId) {
            const idx = state.playlists.findIndex(p => p.id === plId);
            if (idx === -1) return;
            const removing = state.playlists[idx];
            aturaPersistencia(plId);
            for (const trk of (removing && removing.tracks) || []) aturaMilloraCua(trk);
            const removingActive = state.playlist && state.playlist.id === plId;
            state.playlists.splice(idx, 1);
            if (removingActive) {
                state.playlist = state.playlists[0] || null;
                if (state.queue.active) {
                    state.queue.active = false;
                    state.queue.runId++;
                }
            }
            savePlaylistLocal();
            render();
        }

        function selectPlaylist(plId) {
            const found = plId === PREFERIDES ? prefs : state.playlists.find(p => p.id === plId);
            if (found) {
                state.playlist = found;
                found.expanded = true; // que a Descàrregues se'n vegi el progrés
            }
            return found || null;
        }

        /** Treu-la del motor sense dir res: un cop cancel·lada, a Descàrregues no hi surt. */
        const oblida = id => api('/api/downloads/' + id, { method: 'DELETE' }).catch(() => {});

        /** La cançó ja no vol la baixada que tenia: que no surti com una de solta. */
        function deixa(trk) {
            if (!trk.dlId || esDesada(trk)) return;
            cancelades.delete(trk.dlId);
            oblida(trk.dlId);
        }

        /** Tornar a engegar una llista (o una cançó) desfà el que s'hi havia cancel·lat. */
        function recupera(pl, idx = -1) {
            pl.tracks.forEach((x, i) => {
                if (x.status !== 'cancelled' || (idx >= 0 && i !== idx)) return;
                deixa(x);
                Object.assign(x, { status: 'pending', dlId: null, progress: 0, speed: 0 });
            });
            if (persistents.has(pl.id)) desaBaixant(pl.id);
        }

        const enMarxa = trk => ['searching', 'downloading', 'playing'].includes(trk.status);

        /** Atura una baixada. Si és la que sona, la llista passa a la següent. */
        async function cancelaBaixada(id) {
            const dl = state.downloads.find(d => d.id === id);
            if (!dl || dl.state === 'completed') return;
            const abans = dl.state;
            cancelades.add(id);
            pendingAutoPlay.delete(id);
            clearAutoPlayTimer(id);
            singleFallbacks.delete(id);
            upsertDownload({ ...dl, state: 'cancelled', speed: 0 });
            const eraDeLaCua = state.queue.active && state.queue.currentDlId === id;
            if (!eraDeLaCua && (state.playingId === id || state.pausedId === id)) stopActiveTrack();
            render();
            try {
                await api('/api/downloads/' + id, { method: 'DELETE' });
            } catch (e) {
                cancelades.delete(id);
                const ara = state.downloads.find(d => d.id === id);
                if (ara && ara.state === 'cancelled') upsertDownload({ ...ara, state: abans });
                notify('⚠ ' + (e.message || e));
                render();
            }
        }

        function cancelaCancons(pl, cancons) {
            const actual = state.queue.active && state.playlist === pl ? pl.tracks[state.queue.order[state.queue.cursor]] : null;
            for (const trk of cancons) {
                aturaMilloraCua(trk);
                Object.assign(trk, { status: 'cancelled', speed: 0 });
                if (trk.dlId) cancelaBaixada(trk.dlId);
            }
            if (persistents.has(pl.id)) desaBaixant(pl.id);
            if (cancons.includes(actual)) {
                const queden = state.queue.order.slice(state.queue.cursor + 1).some(i => pl.tracks[i].status !== 'cancelled');
                if (queden) playQueueAt(state.queue.cursor + 1); else stopActiveTrack();
            } else if (actual) prefetchAhead(state.queue.cursor, state.queue.runId);
            render();
        }

        /** Treu cançons de la llista. La cua apunta per posició: es refà perquè no salti. */
        function treuEntrades(pl, cancons) {
            const q = state.queue, deLaCua = state.playlist === pl;
            const cua = deLaCua ? q.order.map(i => pl.tracks[i]) : [];
            const abans = cua.slice(0, q.cursor).filter(x => !cancons.includes(x)).length;
            cancons.forEach(x => { aturaMilloraCua(x); deixa(x); });
            pl.tracks = pl.tracks.filter(x => !cancons.includes(x));
            if (deLaCua) {
                q.order = cua.filter(x => !cancons.includes(x)).map(x => pl.tracks.indexOf(x));
                q.cursor = abans;
            }
            if (pl.tracks.every(x => esDesada(x) || x.status === 'cancelled')) aturaPersistencia(pl.id);
        }

        function treuCancons(pl, cancons) {
            treuEntrades(pl, cancons);
            if (!pl.tracks.length && (pl.type !== 'propia' || pl.origen)) return removePlaylist(pl.id);
            savePlaylistLocal();
            render();
        }

        /** Canvia les cançons d'una llista. La cua apunta per posició: si sona aquesta, es refà. */
        function refaLlista(pl, tracks) {
            const q = state.queue, deLaCua = q.active && state.playlist === pl;
            const cua = deLaCua ? q.order.map(i => pl.tracks[i]) : [], ara = cua[q.cursor];
            const abans = cua.slice(0, Math.max(0, q.cursor)).filter(x => tracks.includes(x)).length;
            const segueixen = [...cua.filter(x => tracks.includes(x)), ...tracks.filter(x => !pl.tracks.includes(x))];
            pl.tracks = tracks;
            if (!deLaCua) return;
            // En ordre, segueix el nou; en aleatori, el que ja tenia
            q.order = q.shuffle ? segueixen.map(x => tracks.indexOf(x))
                : ordreCua(pl, false, q.desades, q.natural).filter(i => segueixen.includes(tracks[i]));
            q.cursor = tracks.includes(ara) ? q.order.indexOf(tracks.indexOf(ara)) : abans - 1;
        }

        // Les que no són de cap llista també tenen l'ordre que se'ls posa
        const LS_SOLTES = 'radioTracksSoltes';
        let ordreSoltes = [];
        try { ordreSoltes = JSON.parse(localStorage.getItem(LS_SOLTES) || '[]') || []; } catch {}
        /** Les noves, al davant; les altres, on s'han deixat. */
        const ordenaSoltes = xs => [...xs.filter(x => !ordreSoltes.includes(x.id)),
            ...xs.filter(x => ordreSoltes.includes(x.id)).sort((a, b) => ordreSoltes.indexOf(a.id) - ordreSoltes.indexOf(b.id))];

        /** Una cançó de la Biblioteca, com a cançó de llista. */
        /** «Artista - Títol», en dos trossos. */
        function artistaTitol(nom) {
            const [artist, ...resta] = nom.split(' - ');
            return { title: resta.join(' - ') || artist, artist: resta.length ? artist : '' };
        }
        function comAPista(item) {
            const { title, artist } = artistaTitol(nomDe(item));
            return { title, artist, duration: item.duration || 0, query: (artist ? artist + ' ' : '') + title,
                dlId: item.id, trackUuid: 'trk-' + item.id, status: 'ready', progress: 1, speed: 0, badge: '' };
        }

        /**
         * Mou la cançó `id` de la llista `deId` a la `aId`, just abans de `abansDe` (o al
         * final, si és null). Llista null: les soltes. No s'esborra mai cap fitxer.
         * D'una llista importada a una de pròpia s'hi copia: la importada es queda sencera.
         */
        function mouCanco(deId, id, abansDe, aId = deId) {
            const de = state.playlists.find(x => x.id === deId), a = state.playlists.find(x => x.id === aId);
            const item = state.library.find(x => x.id === id);
            const seves = de ? de.tracks.filter(x => x.dlId === id) : [];
            if ((deId && !seves.length) || (aId && !a) || !item || id === abansDe) return;
            const sense = pl => pl.tracks.filter(x => x.dlId !== id);
            if (a) {
                const resta = sense(a), jaHiEs = a.tracks.filter(x => x.dlId === id);
                const on = abansDe == null ? resta.length : resta.findIndex(x => x.dlId === abansDe);
                if (on < 0) return;
                const posa = jaHiEs.length ? jaHiEs : [seves.length ? { ...seves[0], status: 'ready' } : comAPista(item)];
                refaLlista(a, [...resta.slice(0, on), ...posa, ...resta.slice(on)]);
            }
            const copia = a && a.type === 'propia' && de && de.type !== 'propia';
            if (de && de !== a && !copia) refaLlista(de, sense(de));
            if (!a) {
                const ids = ordenaSoltes(groupLibrary(state.library, state.playlists).loose).map(x => x.id).filter(x => x !== id);
                const on = abansDe == null ? -1 : ids.indexOf(abansDe);
                ids.splice(on < 0 ? ids.length : on, 0, id);
                ordreSoltes = ids;
                try { localStorage.setItem(LS_SOLTES, JSON.stringify(ids)); } catch {}
            }
            savePlaylistLocal();
            render();
        }

        // ---------- Mantenir premuda una cançó i arrossegar-la ----------
        // La fila es queda a la pàgina fent de forat, i se'n mou una còpia sota el dit: així
        // el forat pot canviar de llista i la resta de files es posen soles a lloc.
        const PREMUDA = 400;      // ms quiet abans d'agafar-la
        const TREMOLOR = 10;      // px que es pot moure el dit sense que compti
        const VORA = 70;          // px de dalt i de baix on la llista corre sola
        const OBRE = 600;         // ms a sobre d'una llista plegada perquè s'obri
        let mou = null;           // { fila, copia, ... } mentre s'arrossega
        let pintaDespres = false; // s'ha demanat un repintat mentre s'arrossegava

        /**
         * `corre()`: el que fa córrer; `obre(id)`: desplega una llista ('' són les soltes) i la repinta;
         * `surt(fila, x, y)`: si torna cert, se l'ha quedat un altre (el DJ, cap a un plat); `pinta()`: després de moure'n una. Sense res, la Biblioteca de Spoty; també la fa servir la del DJ.
         */
        function escoltaArrossega(el, { corre: caixaQueCorre = () => el, ample = 700, surt = null, obre = id => { obreSeccio(id || SOLTES, true); render(); }, pinta = () => {} } = {}) {
            if (!el.addEventListener || el.__mou) return;
            el.__mou = true;
            let espera = null, x0 = 0, y0 = 0, x = 0, y = 0, acabada = false, bucle = 0;

            const deixaEsperar = () => { clearTimeout(espera); espera = null; };
            const files = caixa => [...caixa.children].filter(f => f.dataset.trkMou);

            function comenca(fila) {
                espera = null;
                if (!fila.isConnected) return;
                const r = fila.getBoundingClientRect(), copia = fila.cloneNode(true);
                copia.classList.add('agafada', 'copia');
                Object.assign(copia.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
                document.body.appendChild(copia);
                mou = { fila, copia, y0: y, mig: r.top + r.height / 2, de: fila.parentNode, seguent: fila.nextSibling, sobre: null, plegada: null, des: 0, x0: x,
                    columnes: caixaQueCorre().clientWidth >= ample };      // en una pantalla ampla hi ha llistes i cançons de costat
                fila.classList.add('forat');
                el.classList.add('movent');
                try { if (navigator.vibrate) navigator.vibrate(18); } catch {}
                bucle = requestAnimationFrame(corre);
            }

            /** Porta el forat a `caixa`, davant d'`abans`, i les altres hi llisquen. */
            function posaForat(caixa, abans) {
                const { fila } = mou;
                const tocades = [...new Set([...files(fila.parentNode), ...files(caixa)])].filter(f => f !== fila);
                const eren = tocades.map(f => f.getBoundingClientRect());
                caixa.insertBefore(fila, abans);
                tocades.forEach((f, k) => {
                    const r = f.getBoundingClientRect(), dx = mou.columnes ? eren[k].left - r.left : 0, dy = eren[k].top - r.top;
                    if ((dx || dy) && f.animate) f.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 150, easing: 'ease-out' });
                });
            }

            /** Una llista plegada s'obre si s'hi espera a sobre, per poder triar el lloc. */
            function desplega(id) {
                const m = mou;
                m.de.insertBefore(m.fila, m.seguent);
                mou = null;
                obre(id);
                mou = m;
                m.de = m.fila.parentNode;
                m.seguent = m.fila.nextSibling;
                m.fila.classList.add('forat');
            }

            function situa(potObrir = true) {
                const { fila, copia } = mou, baixa = y - mou.y0, mig = mou.mig + baixa;
                copia.style.transform = 'translate(' + (mou.columnes ? x - mou.x0 : 0) + 'px,' + baixa + 'px) scale(1.03)';
                let sobre = null, prop = Infinity;
                for (const cau of el.querySelectorAll('[data-trk-cau]')) {
                    const r = cau.getBoundingClientRect(), dx = mou.columnes ? Math.max(r.left - x, x - r.right, 0) : 0;
                    const d = !r.height ? Infinity : Math.hypot(Math.max(r.top - mig, mig - r.bottom, 0), dx);
                    if (d < prop) { prop = d; sobre = cau; }
                }
                if (!sobre) return;
                if (sobre !== mou.sobre && mou.sobre) mou.sobre.classList.remove('cau');
                mou.sobre = sobre;
                sobre.classList.add('cau');
                const caixa = sobre.querySelector('[data-trk-mou-pl]');
                if (!caixa) {
                    if (mou.plegada !== sobre) { mou.plegada = sobre; mou.des = Date.now(); }
                    else if (potObrir && Date.now() - mou.des > OBRE) { mou.des = Infinity; desplega(sobre.dataset.trkCau); }
                    return;
                }
                mou.plegada = null;
                // offsetTop no compta el que encara llisca
                const c = caixa.getBoundingClientRect(), dalt = c.top - caixa.offsetTop, esq = c.left - caixa.offsetLeft;
                // Amb columnes, l'ordre és el de lectura: d'esquerra a dreta i cap avall
                const abans = files(caixa).find(f => f !== fila && (mou.columnes
                    ? dalt + f.offsetTop > mig || (dalt + f.offsetTop + f.offsetHeight > mig && esq + f.offsetLeft + f.offsetWidth / 2 > x)
                    : dalt + f.offsetTop + f.offsetHeight / 2 > mig)) || null;
                const seguent = files(caixa)[files(caixa).indexOf(fila) + 1] || null;
                if (fila.parentNode !== caixa || seguent !== abans) posaForat(caixa, abans);
            }

            /** Prop de la vora, la llista corre perquè s'hi pugui arribar. */
            function corre() {
                if (!mou) return;
                const vista = caixaQueCorre(), c = vista.getBoundingClientRect();
                const vora = Math.min(VORA, c.height * .2);         // en una de baixeta ha de quedar lloc per estar-s'hi quiet
                const v = y < c.top + vora ? y - c.top - vora : y > c.bottom - vora ? y - c.bottom + vora : 0;
                if (v) vista.scrollTop += Math.max(-14, Math.min(14, v / 5));
                situa();
                bucle = requestAnimationFrame(corre);
            }

            function deixaAnar(val) {
                deixaEsperar();
                if (!mou) return;
                cancelAnimationFrame(bucle);
                if (val) situa(false);
                const { fila, copia, de, seguent, sobre, plegada } = mou, id = fila.dataset.trkMou;
                const caixa = fila.parentNode, veines = files(caixa);
                const abans = plegada ? null : veines.slice(veines.indexOf(fila) + 1).find(f => f.dataset.trkMou !== id);
                const deId = de.dataset.trkMouPl, aId = plegada ? plegada.dataset.trkCau : caixa.dataset.trkMouPl;
                const moguda = val && (aId !== deId || fila.nextSibling !== seguent);
                // Tot com era: qui la mou de debò és el repintat
                de.insertBefore(fila, seguent);
                mou = null;
                copia.remove();
                fila.classList.remove('forat');
                el.classList.remove('movent');
                if (sobre) sobre.classList.remove('cau');
                // El clic que ve en deixar-la anar no l'ha de fer sonar
                acabada = true;
                setTimeout(() => { acabada = false; }, 60);
                if (moguda) {
                    mouCanco(deId || null, id, abans ? abans.dataset.trkMou : null, aId || null);
                    const pl = plegada && state.playlists.find(x => x.id === aId);
                    if (pl) notify('✓ ' + pl.name);
                }
                if (pintaDespres) { pintaDespres = false; render(); }
                pinta();
            }

            function prem(ev, px, py) {
                deixaAnar(false);
                const fila = ev.target.closest && ev.target.closest('[data-trk-mou]');
                if (!fila || ev.target.closest('button, input, .bib-menu')) return;
                x0 = x = px; y0 = y = py;
                espera = setTimeout(() => comenca(fila), PREMUDA);
            }
            function segueix(ev, px, py) {
                x = px; y = py;
                if (mou) { if (ev.cancelable) ev.preventDefault(); if (surt && surt(mou.fila, x, y)) deixaAnar(false); return; }
                if (espera && Math.hypot(px - x0, py - y0) > TREMOLOR) deixaEsperar();
            }

            el.addEventListener('touchstart', ev => {
                if (ev.touches.length > 1) return deixaAnar(false);
                prem(ev, ev.touches[0].clientX, ev.touches[0].clientY);
            }, { passive: true });
            // No passiu: si no, el navegador faria córrer la pàgina en comptes de moure-la
            el.addEventListener('touchmove', ev => segueix(ev, ev.touches[0].clientX, ev.touches[0].clientY), { passive: false });
            el.addEventListener('touchend', ev => { if (mou && ev.cancelable) ev.preventDefault(); deixaAnar(true); });
            el.addEventListener('touchcancel', () => deixaAnar(false));
            el.addEventListener('pointerdown', ev => { if (ev.pointerType === 'mouse' && ev.button === 0) prem(ev, ev.clientX, ev.clientY); });
            window.addEventListener('pointermove', ev => { if (ev.pointerType === 'mouse') segueix(ev, ev.clientX, ev.clientY); });
            window.addEventListener('pointerup', ev => { if (ev.pointerType === 'mouse') deixaAnar(true); });
            // El menú de premuda llarga del mòbil
            el.addEventListener('contextmenu', ev => { if (mou || (espera && ev.target.closest('[data-trk-mou]'))) ev.preventDefault(); });
            el.addEventListener('click', ev => { if (acabada) { ev.stopPropagation(); ev.preventDefault(); } }, true);
        }

        /** Tota la llista: atura el que baixa i el que encara havia de baixar. */
        function cancelaLlista(pl) {
            state.bulk.delete(pl.id);
            demanades.delete(pl.id);
            aturaPersistencia(pl.id);
            cancelaCancons(pl, pl.tracks.filter(x => !esDesada(x)));
        }

        const llistaEnMarxa = pl => state.bulk.has(pl.id) || pl.tracks.some(x => !esDesada(x) && enMarxa(x));

        const prefetchInFlight = new Set();
        const PREFETCH_CONCURRENCY = 2;

        function prefetchAhead(cursor, runId) {
            const pl = state.playlist;
            const q = state.queue;
            if (!pl || !q.active || runId !== q.runId) return;
            let activeAhead = 0;
            for (let offset = 1; offset <= 4; offset++) {
                const c = cursor + offset;
                if (c >= q.order.length) break;
                const idx = q.order[c];
                const trk = pl.tracks[idx];
                if (!trk) continue;
                if (trk.status === 'searching' || trk.status === 'downloading' || prefetchInFlight.has(trk)) {
                    activeAhead++;
                }
            }
            for (let offset = 1; offset <= 4 && activeAhead < PREFETCH_CONCURRENCY; offset++) {
                const c = cursor + offset;
                if (c >= q.order.length) break;
                const idx = q.order[c];
                const trk = pl.tracks[idx];
                if (!trk || trk.status === 'ready' || trk.status === 'missing' || trk.status === 'cancelled') continue;
                if (trk.status === 'searching' || trk.status === 'downloading' || prefetchInFlight.has(trk)) continue;
                activeAhead++;
                prefetchInFlight.add(trk);
                resolvePlaylistTrack(idx, runId, false)
                    .catch(() => {})
                    .finally(() => {
                        prefetchInFlight.delete(trk);
                        if (runId === state.queue.runId && state.queue.active) {
                            prefetchAhead(state.queue.cursor, runId);
                        }
                    });
            }
        }

        const demanades = new Set(); // llistes on s'ha premut descarregar (visibilitat del botó durant la passada activa)
        const persistents = new Set(); // llistes que s'han d'anar reintentant soles fins a tenir-les senceres
        const reintentsLlista = new Map(); // pl.id -> timer de la propera passada automàtica
        const cuaTimers = new Map(); // trk -> timer que busca una font sense cua mentre espera a 0%
        const cercantMillora = new Set(); // trk que ja estan buscant una font més ràpida en segon pla
        const instanciaMorta = () => Boolean(native && getNativePlugin() !== native);

        // Les llistes demanades es recorden en tancar, amb les cançons que s'hi han cancel·lat a mà.
        // Només en aquest aparell: si anessin amb les llistes comunes, cada un les baixaria pel seu compte.
        const LS_BAIXANT = 'radioTracksBaixant';
        const clauCanco = x => x.query || x.artist + ' - ' + x.title;
        function llegeixBaixant() {
            try { const x = JSON.parse(localStorage.getItem(LS_BAIXANT) || '{}'); return x && typeof x === 'object' ? x : {}; } catch { return {}; }
        }
        function desaBaixant(plId) {
            const x = llegeixBaixant(), pl = state.playlists.find(y => y.id === plId);
            if (pl && persistents.has(plId)) x[plId] = pl.tracks.filter(y => y.status === 'cancelled').map(clauCanco);
            else if (plId in x) delete x[plId];
            else return;
            try { localStorage.setItem(LS_BAIXANT, JSON.stringify(x)); } catch {}
        }

        /** Les que es van quedar a mitges l'altre dia continuen soles. Amb unes quantes pestanyes obertes, només en una. */
        let tornMeu = false, tornDemanat = false;
        function reprenLlistes() {
            const panys = window.navigator && window.navigator.locks;
            if (tornMeu || !panys) return reprenAra();
            if (tornDemanat) return;
            tornDemanat = true;
            panys.request(LS_BAIXANT, () => { tornMeu = true; reprenAra(); return new Promise(() => {}); }).catch(() => { tornDemanat = false; });
        }
        function reprenAra() {
            // Sense cap cançó quan n'hi havia, el disc no hi és: no s'ha de tornar a baixar tot
            if (state.status !== 'connected' || !desadesLlegides || (tenienBaixades && !state.library.length)) return;
            const x = llegeixBaixant(), vives = state.downloads.filter(d => ['queued', 'connecting', 'downloading'].includes(d.state));
            for (const pl of state.playlists) {
                if (!Array.isArray(x[pl.id]) || persistents.has(pl.id)) continue;
                persistents.add(pl.id);
                for (const trk of pl.tracks) {
                    if (esDesada(trk) || enMarxa(trk)) continue;
                    if (x[pl.id].includes(clauCanco(trk))) { trk.status = 'cancelled'; continue; }
                    // El motor pot haver continuat baixant-la amb la pàgina tancada
                    const dl = vives.find(d => d.id === trk.dlId) || (trk.fitxer ? vives.find(d => d.filename === trk.fitxer) : findLibraryMatch(vives, trk));
                    if (dl) Object.assign(trk, { dlId: dl.id, status: 'downloading', progress: dl.progress || 0 });
                }
                programaReintentLlista(pl, true);
            }
            scheduleRender();
        }

        function aturaPersistencia(plId) {
            persistents.delete(plId);
            desaBaixant(plId);
            const tm = reintentsLlista.get(plId);
            if (tm) { clearTimeout(tm); reintentsLlista.delete(plId); }
        }

        function aturaMilloraCua(trk) {
            const tm = cuaTimers.get(trk);
            if (tm) { clearTimeout(tm); cuaTimers.delete(trk); }
        }

        const peerStats = new Map();        // username -> { ok, fail, blocked }
        const memBrowsePeers = new Map();   // username -> Promise<dirs[]>

        function marcaPeerBo(username, pl = null) {
            if (!username) return;
            const cur = peerStats.get(username) || { ok: 0, fail: 0, blocked: false };
            cur.ok = (cur.ok || 0) + 1;
            cur.fail = Math.max(0, (cur.fail || 0) - 1);
            peerStats.set(username, cur);
            if (pl && !String(username).startsWith('@')) {
                if (!Array.isArray(pl._bonsPeers)) pl._bonsPeers = [];
                pl._bonsPeers = [username, ...pl._bonsPeers.filter(u => u !== username)].slice(0, 6);
            }
        }

        function marcaPeerFallit(username, bloquejat = false) {
            if (!username || String(username).startsWith('@')) return;
            const cur = peerStats.get(username) || { ok: 0, fail: 0, blocked: false };
            cur.fail = (cur.fail || 0) + 1;
            if (bloquejat) cur.blocked = true;
            peerStats.set(username, cur);
        }

        /**
         * Si una cançó d'un àlbum o llista no ha sortit a la cerca global de Soulseek (per exemple
         * perquè el fitxer es diu «04 - Titol.flac» sense el nom de l'artista), explora les carpetes
         * dels usuaris que ja ens han servit altres cançons d'aquesta mateixa llista.
         */
        async function cercaEnPeersDeLaLlista(pl, trk, exclosos, ocupats, aturat) {
            const candidats = Array.isArray(pl && pl._bonsPeers)
                ? pl._bonsPeers.filter(u => u && !String(u).startsWith('@') && !(exclosos && exclosos.has(u)))
                : [];
            if (!candidats.length) return null;
            const grups = [];
            for (const username of candidats.slice(0, 2)) {
                if (aturat && aturat()) return null;
                let pDirs = memBrowsePeers.get(username);
                if (!pDirs) {
                    if (memBrowsePeers.size >= 15) {
                        const antic = memBrowsePeers.keys().next().value;
                        if (antic !== undefined) memBrowsePeers.delete(antic);
                    }
                    pDirs = api('/api/browse/' + encodeURIComponent(username)).then(r => (r && r.dirs) || [], () => []);
                    memBrowsePeers.set(username, pDirs);
                }
                const dirs = await pDirs;
                if (!Array.isArray(dirs) || !dirs.length) continue;
                const peers = [];
                for (const d of dirs) {
                    const dirName = String((d && d.name) || '');
                    const album = dirName.split(/[\\/]/).filter(Boolean).pop() || '';
                    for (const f of (d && d.files) || []) {
                        if (!f || !f.filename) continue;
                        const ext = String(f.ext || (/\.([a-z0-9]{2,5})$/i.exec(f.filename) || [])[1] || '').toLowerCase();
                        if (!/^(flac|wav|mp3|m4a|aac|ogg|opus)$/.test(ext)) continue;
                        const full = dirName ? dirName + '\\' + f.filename : f.filename;
                        peers.push({
                            username,
                            filename: full,
                            title: String(f.filename).replace(/\.[a-z0-9]{2,5}$/i, ''),
                            album,
                            ext,
                            lossless: ext === 'flac' || ext === 'wav',
                            playable: true,
                            size: Number(f.size) || 0,
                            bitrate: Number(f.bitrate) || 0,
                            duration: Number(f.duration) || 0,
                            slotFree: true,
                            queueLen: 0,
                            score: ext === 'flac' ? 88 : (Number(f.bitrate) >= 320 ? 78 : 65),
                        });
                    }
                }
                if (peers.length) grups.push({ best: peers[0], peers });
            }
            return grups.length ? pickFreshCandidate(grups, exclosos, trk, ocupats, peerStats) : null;
        }

        /** Quantes baixades actives o en cua tenim ara mateix amb cada usuari de Soulseek, per repartir la càrrega. */
        function usuarisOcupats(ignoraDlId = null) {
            const m = new Map();
            for (const d of state.downloads) {
                if (!d || !d.username || d.id === ignoraDlId) continue;
                if (d.state === 'connecting' || d.state === 'downloading' || d.state === 'queued') {
                    m.set(d.username, (m.get(d.username) || 0) + 1);
                }
            }
            return m;
        }

        /**
         * Mentre una cançó d'una llista espera en cua a 0% en un usuari ocupat, busca en segon pla
         * una altra font amb slot lliure o amb una cua força més curta, sense perdre el lloc actual
         * si no apareix ningú millor.
         */
        function armaMilloraCua(pl, trk, dlId, multiplicador = 1) {
            if (!pl || pl.origen || !trk || !dlId || cuaTimers.has(trk) || cercantMillora.has(trk)) return;
            const esperaMs = Math.max(20, cuaCanviMs * multiplicador);
            const tm = setTimeout(async () => {
                cuaTimers.delete(trk);
                if (instanciaMorta() || !state.playlists.includes(pl)) return;
                if (trk.dlId !== dlId || trk.status === 'cancelled' || esDesada(trk) || state.status !== 'connected') return;
                const dl = state.downloads.find(d => d.id === dlId);
                if (!dl || dl.state !== 'queued' || (dl.downloaded || 0) > 0) return;

                cercantMillora.add(trk);
                let tornarAArmar = false;
                try {
                    const aturat = () => instanciaMorta() || trk.dlId !== dlId || trk.status === 'cancelled' || esDesada(trk)
                        || !(() => { const ara = state.downloads.find(d => d.id === dlId); return ara && ara.state === 'queued' && !(ara.downloaded > 0); })();
                    const queries = consultesSoulseek(trk);
                    const exclosos = new Set([...(trk.failedUsers || []), dl.username]);
                    const totsGrups = [];
                    let picked = null;

                    for (let qi = 0; qi < queries.length; qi++) {
                        if (aturat()) return;
                        const srch = await pacedSearch(queries[qi], aturat);
                        if (!srch || !srch.token || aturat()) return;
                        let darrers = [];
                        for (let attempt = 0; attempt < 3; attempt++) {
                            await new Promise(r => setTimeout(r, pollCercaMs));
                            if (aturat()) return;
                            const res = await api('/api/search/' + srch.token + '?limit=80');
                            darrers = res.groups || [];
                            const cand = pickFreshCandidate([...totsGrups, ...darrers], exclosos, trk, usuarisOcupats(dlId), peerStats);
                            if (cand && cand.best && cand.best.slotFree && !(usuarisOcupats(dlId).get(cand.best.username) > 0)) {
                                picked = cand;
                                break;
                            }
                        }
                        totsGrups.push(...darrers);
                        if (!picked) picked = pickFreshCandidate(totsGrups, exclosos, trk, usuarisOcupats(dlId), peerStats);
                        if (picked && picked.best && picked.best.slotFree && !(usuarisOcupats(dlId).get(picked.best.username) > 0)) break;
                    }

                    if (aturat() || !picked || !picked.best) {
                        if (!aturat()) tornarAArmar = true;
                        return;
                    }

                    const millor = picked.best;
                    const ocupats = usuarisOcupats(dlId);
                    const ocupat = (ocupats.get(millor.username) || 0) > 0;
                    const llocActual = Number(dl.queuePlace) > 0 ? Number(dl.queuePlace) : 6;
                    const llocNou = millor.slotFree ? 0 : (Number(millor.queueLen) > 0 ? Number(millor.queueLen) : 50);
                    const esMillor = !ocupat && (millor.slotFree || llocNou + 2 < llocActual);

                    if (!esMillor) {
                        tornarAArmar = true;
                        return;
                    }

                    const reservaActual = { username: dl.username, filename: dl.filename, size: dl.size, bitrate: dl.bitrate, slotFree: false, queueLen: llocActual };
                    const nouDl = await api('/api/downloads', {
                        method: 'POST',
                        body: {
                            username: millor.username,
                            filename: millor.filename,
                            size: millor.size,
                            bitrate: millor.bitrate,
                            duration: millor.duration || trk.duration || 0,
                            ...(millor.url ? { url: millor.url } : {}),
                            fallbacks: [...(picked.peers || []), reservaActual],
                        },
                    });
                    if (trk.status === 'cancelled' || esDesada(trk)) { oblida(nouDl.id); return; }
                    upsertDownload(nouDl);
                    const eraActual = state.queue.active && state.playlist === pl && state.queue.currentDlId === dlId;
                    cancelades.delete(dlId);
                    state.downloads = state.downloads.filter(d => d.id !== dlId || d.id === nouDl.id);
                    if (nouDl.id !== dlId) oblida(dlId);
                    trk.dlId = nouDl.id;
                    trk.trackUuid = 'trk-' + nouDl.id;
                    trk.badge = formatBadge(millor);
                    trk.progress = nouDl.progress || 0;
                    if (eraActual) {
                        state.queue.currentDlId = nouDl.id;
                        if (pendingAutoPlay.delete(dlId)) {
                            clearAutoPlayTimer(dlId);
                            pendingAutoPlay.add(nouDl.id);
                            armAutoPlayWatchdog(nouDl);
                        }
                    }
                    if (trk.status !== 'playing') {
                        trk.status = nouDl.state === 'completed' ? 'ready' : 'downloading';
                    }
                    if (nouDl.state === 'queued' && !(nouDl.downloaded > 0)) {
                        cercantMillora.delete(trk);
                        armaMilloraCua(pl, trk, nouDl.id, 1);
                    }
                    scheduleRender();
                } catch {
                    if (trk.dlId === dlId && trk.status !== 'cancelled' && !esDesada(trk)) {
                        tornarAArmar = true;
                    }
                } finally {
                    cercantMillora.delete(trk);
                    if (tornarAArmar) armaMilloraCua(pl, trk, dlId, Math.min(3, multiplicador + 1));
                }
            }, esperaMs);
            if (tm.unref) tm.unref();
            cuaTimers.set(trk, tm);
        }

        /**
         * Si una llista on s'ha demanat «Baixar llista» encara té cançons pendents o no trobades,
         * programa una nova passada automàtica fins que tota la llista estigui descarregada.
         */
        function programaReintentLlista(pl, aviat = false) {
            if (!pl || !persistents.has(pl.id) || instanciaMorta() || !state.playlists.includes(pl)) return;
            if (pl.tracks.every(x => esDesada(x) || x.status === 'cancelled')) {
                aturaPersistencia(pl.id);
                return;
            }
            if (reintentsLlista.has(pl.id)) return;
            if (state.bulk.has(pl.id)) return;
            const queden = pl.tracks.some(x => !esDesada(x) && x.status !== 'cancelled' && !enMarxa(x));
            if (!queden || state.status !== 'connected') return;

            const rondes = pl._rondes || 0;
            const retard = aviat ? Math.min(1500, reintentLlistaMs) : Math.round(reintentLlistaMs * Math.min(5, Math.pow(1.6, rondes)));
            const tm = setTimeout(() => {
                reintentsLlista.delete(pl.id);
                if (instanciaMorta() || !persistents.has(pl.id) || !state.playlists.includes(pl)) return;
                if (state.status !== 'connected' || state.bulk.has(pl.id)) return;
                pl._rondes = (pl._rondes || 0) + 1;
                for (const trk of pl.tracks) {
                    if (esDesada(trk) || trk.status === 'cancelled' || enMarxa(trk)) continue;
                    trk.reSearches = 0;
                    trk.failedUsers = (pl._rondes % 3 === 0) ? new Set() : new Set(trk.hardFailedUsers || []);
                }
                downloadEntirePlaylist(pl, true);
            }, Math.max(15, retard));
            if (tm.unref) tm.unref();
            reintentsLlista.set(pl.id, tm);
        }

        /** El botó només hi sobra mentre baixa: en acabar, si en falta alguna, torna. */
        const baixantLlista = pl => {
            if (!llistaEnMarxa(pl)) demanades.delete(pl.id);
            return demanades.has(pl.id);
        };

        // Baixant més d'una llista alhora se'n busquen dues cançons, com amb una de sola: les llistes s'hi van tornant
        let tornsLliures = 2;
        const esperenTorn = [];
        const agafaTorn = () => (tornsLliures > 0 ? (tornsLliures--, Promise.resolve()) : new Promise(r => esperenTorn.push(r)));
        const deixaTorn = () => { const seguent = esperenTorn.shift(); if (seguent) seguent(); else tornsLliures++; };

        async function downloadEntirePlaylist(plTarget = state.playlist, esReintent = false) {
            const pl = plTarget;
            if (!pl || !pl.tracks.length) return;
            if (state.bulk.has(pl.id)) return;
            if (state.status !== 'connected') {
                if (!esReintent) {
                    if (potEntrarSol()) { notify(lang().connecting); despertaEntrada(); return; }
                    state.subTab = 'settings';
                    render();
                    notify(lang().loginHint);
                }
                return;
            }
            persistents.add(pl.id);
            const prevTm = reintentsLlista.get(pl.id);
            if (prevTm) { clearTimeout(prevTm); reintentsLlista.delete(pl.id); }
            if (!esReintent) {
                pl._rondes = 0;
                recupera(pl);
                for (const trk of pl.tracks) {
                    if (!esDesada(trk) && !enMarxa(trk) && trk.status !== 'cancelled') {
                        trk.reSearches = 0;
                        trk.failedUsers = new Set(trk.hardFailedUsers || []);
                    }
                }
                desaBaixant(pl.id);
            }
            const falten = pl.tracks.filter(x => !esDesada(x) && x.status !== 'ready' && x.status !== 'playing' && x.status !== 'cancelled' && !enMarxa(x));
            if (!falten.length) {
                programaReintentLlista(pl);
                return;
            }
            const passada = {}, viva = () => state.bulk.get(pl.id) === passada && !instanciaMorta();
            state.bulk.set(pl.id, passada);
            demanades.add(pl.id);
            const runId = state.queue.runId;
            render();
            if (!esReintent) notify(lang().spDownloadingAll);
            // La d'una carpeta es torna a demanar allà mateix; si a la tercera no ha pogut ser, es busca com qualsevol altra
            if (pl.origen && (pl._rondes || 0) < 3 && await tornaCarpeta(pl, falten, viva)) {
                if (viva()) state.bulk.delete(pl.id);
                programaReintentLlista(pl);
                return render();
            }

            const MAX_ACTIVES = 4, MAX_EN_VOL = 10;
            const esperaLloc = async () => {
                const pas = Math.min(250, Math.max(10, pollCercaMs));
                while (viva()) {
                    let actives = 0, enVol = 0;
                    for (const d of state.downloads) {
                        if (!d) continue;
                        if (d.state === 'connecting' || d.state === 'downloading') { actives++; enVol++; }
                        else if (d.state === 'queued') enVol++;
                    }
                    if (actives < MAX_ACTIVES && enVol < MAX_EN_VOL) break;
                    await new Promise(r => setTimeout(r, pas));
                }
            };

            let nextPtr = 0;
            const worker = async () => {
                while (viva() && nextPtr < falten.length) {
                    await agafaTorn();
                    try {
                        await esperaLloc();
                        if (!viva()) break;
                        const trk = falten[nextPtr++];
                        if (!trk) break;
                        const idx = pl.tracks.indexOf(trk);
                        if (idx < 0 || esDesada(trk) || ['ready', 'playing', 'cancelled'].includes(trk.status) || enMarxa(trk)) continue;
                        await resolvePlaylistTrack(idx, runId, false, pl).catch(() => {});
                    } finally { deixaTorn(); }
                }
            };
            try {
                await Promise.all([worker(), worker()]);
            } finally {
                if (state.bulk.get(pl.id) === passada) state.bulk.delete(pl.id);
                programaReintentLlista(pl);
                for (const altre of state.playlists) {
                    if (altre !== pl && persistents.has(altre.id)) programaReintentLlista(altre);
                }
                render();
            }
        }

        async function resolvePlaylistTrack(idx, runId, freshSearch = false, pl = state.playlist) {
            if (!pl || !pl.tracks[idx]) return null;
            const trk = pl.tracks[idx];
            if (trk._resolving && !freshSearch) return trk._resolving;
            if (!trk.failedUsers) trk.failedUsers = new Set();

            const task = (async () => {
                if (!freshSearch) {
                    const libHit = trk.dlId
                        ? (state.downloads.find(d => d.id === trk.dlId && d.state !== 'failed' && d.state !== 'cancelled') || state.library.find(l => l.id === trk.dlId))
                        : findLibraryMatch(state.library, trk);
                    if (libHit) {
                        trk.dlId = libHit.id;
                        trk.trackUuid = 'trk-' + libHit.id;
                        trk.progress = libHit.state === 'completed' || !libHit.state ? 1 : (libHit.progress || 0);
                        trk.badge = trk.badge || formatBadge({ ext: String(libHit.filename || '').split('.').pop(), bitrate: libHit.bitrate });
                        if (trk.status !== 'playing') trk.status = (libHit.state === 'downloading' || libHit.state === 'connecting' || libHit.state === 'queued') ? 'downloading' : 'ready';
                        scheduleRender();
                        return libHit;
                    }
                }
                if (trk.status !== 'playing') trk.status = 'searching';
                scheduleRender();
                try {
                    const aturat = () => instanciaMorta() || trk.status === 'cancelled' || (runId !== state.queue.runId && !state.bulk.has(pl.id));
                    const queries = consultesSoulseek(trk);
                    const totsGrups = [];
                    let picked = null;
                    for (let qi = 0; qi < queries.length; qi++) {
                        if (aturat()) return null;
                        const srch = await pacedSearch(queries[qi], aturat);
                        if (!srch || !srch.token || aturat()) return null;
                        const maxAttempts = qi === 0 ? (freshSearch ? 7 : 6) : 4;
                        let darrers = [];
                        for (let attempt = 0; attempt < maxAttempts; attempt++) {
                            await new Promise(r => setTimeout(r, pollCercaMs));
                            if (aturat()) return null;
                            const res = await api('/api/search/' + srch.token + '?limit=80');
                            darrers = res.groups || [];
                            const ocupats = usuarisOcupats();
                            picked = pickFreshCandidate([...totsGrups, ...darrers], trk.failedUsers, trk, ocupats, peerStats);
                            if (picked && picked.best && picked.best.slotFree && !(ocupats.get(picked.best.username) > 0) && attempt >= 1) break;
                            if (qi < queries.length - 1 && attempt >= 2 && (!res.totalRaw || (!picked && attempt >= 3))) break;
                        }
                        totsGrups.push(...darrers);
                        const ocupats = usuarisOcupats();
                        picked = pickFreshCandidate(totsGrups, trk.failedUsers, trk, ocupats, peerStats);
                        // Si ja tenim una font amb slot lliure (o una cua curtíssima), no cal provar més variants; si només hi ha cues llargues, provem la següent variant per trobar una font lliure
                        if (picked && picked.best && (picked.best.slotFree || (Number(picked.best.queueLen) || 0) <= 2) && !(ocupats.get(picked.best.username) > 1)) break;
                    }
                    if (!picked && !aturat()) {
                        picked = await cercaEnPeersDeLaLlista(pl, trk, trk.failedUsers, usuarisOcupats(), aturat);
                    }
                    if (trk.status === 'cancelled') return null;
                    if (!picked || !picked.best) {
                        trk.status = 'missing';
                        programaReintentLlista(pl);
                        scheduleRender();
                        return null;
                    }
                    const dl = await api('/api/downloads', {
                        method: 'POST',
                        body: {
                            username: picked.best.username,
                            filename: picked.best.filename,
                            size: picked.best.size,
                            bitrate: picked.best.bitrate,
                            duration: picked.best.duration || trk.duration || 0,
                            ...(picked.best.url ? { url: picked.best.url } : {}),
                            fallbacks: picked.peers,
                        },
                    });
                    if (trk.status === 'cancelled') { oblida(dl.id); return null; }
                    upsertDownload(dl);
                    if (trk.dlId !== dl.id) deixa(trk);
                    trk.dlId = dl.id;
                    trk.trackUuid = 'trk-' + dl.id;
                    trk.badge = formatBadge(picked.best);
                    trk.progress = dl.progress || 0;
                    if (trk.status !== 'playing') {
                        trk.status = dl.state === 'completed' ? 'ready' : 'downloading';
                    }
                    if (dl.state === 'queued' && !(dl.downloaded > 0)) {
                        armaMilloraCua(pl, trk, dl.id);
                    }
                    scheduleRender();
                    return dl;
                } catch {
                    if (trk.status !== 'cancelled') {
                        trk.status = 'missing';
                        programaReintentLlista(pl);
                    }
                    scheduleRender();
                    return null;
                }
            })();

            trk._resolving = task;
            try {
                return await task;
            } finally {
                if (trk._resolving === task) trk._resolving = null;
            }
        }

        async function playQueueAt(cursor) {
            const pl = state.playlist;
            if (!pl || !pl.tracks.length) return;
            const q = state.queue;
            if (cursor < 0 || cursor >= q.order.length) {
                q.active = false;
                render();
                return;
            }
            for (const t of pl.tracks) {
                if (t.status === 'playing') t.status = t.progress >= 1 ? 'ready' : (t.dlId ? 'downloading' : 'pending');
            }
            const runId = q.runId;
            q.active = true;
            q.cursor = cursor;
            const idx = q.order[cursor];
            const trk = pl.tracks[idx];
            if (trk.status === 'cancelled') return playQueueAt(cursor + 1);
            trk.status = 'playing';
            render();

            const dl = await resolvePlaylistTrack(idx, runId);
            // Mentre es buscava s'ha passat a una altra (o s'ha cancel·lat aquesta)
            if (runId !== state.queue.runId || !state.queue.active || pl.tracks[q.order[q.cursor]] !== trk) return;
            cursor = q.cursor;
            if (!dl) {
                if (cursor + 1 < q.order.length) playQueueAt(cursor + 1);
                else { q.active = false; render(); }
                return;
            }
            q.currentDlId = dl.id;
            trk.status = 'playing';
            if (!dl.state || dl.state === 'completed' || (dl.downloaded || 0) >= streamStartThreshold(dl)) {
                playItem(dl);
                prefetchAhead(cursor, runId);
            } else {
                pendingAutoPlay.add(dl.id);
                armAutoPlayWatchdog(dl);
            }
            scheduleRender();
        }

        const esDesada = trk => Boolean(trk.dlId && state.library.some(x => x.id === trk.dlId));

        const llistesPendents = () => state.playlists.filter(pl => !pl.tracks.every(esDesada));

        /**
         * L'ordre de la cua. En ordre: primer les que ja hi són, tal com es veuen a la
         * Biblioteca, i al darrere les que falten (allà no es veuen, i si n'hi havia una
         * al davant, començava per ella). `desades`: només les que ja hi són. `natural`:
         * s'ha tocat una cançó concreta a Descàrregues, i segueix la llista des d'allà.
         */
        function ordreCua(pl, shuffle, desades, natural = false) {
            const ordre = buildQueueOrder(pl.tracks.length, shuffle);
            const hiSon = ordre.filter(i => esDesada(pl.tracks[i]));
            if (desades) return hiSon;
            return shuffle || natural ? ordre : [...hiSon, ...ordre.filter(i => !hiSon.includes(i))];
        }

        function startPlaylistQueue(shuffle, startIndex = -1, desades = false) {
            const pl = state.playlist;
            if (!pl || !pl.tracks.length) return;
            if (!desades && state.status !== 'connected') {
                if (potEntrarSol()) { notify(lang().connecting); despertaEntrada(); return; }
                state.subTab = 'settings';
                render();
                notify(lang().loginHint);
                return;
            }
            const natural = !shuffle && startIndex >= 0;
            const order = ordreCua(pl, shuffle, desades, natural);
            if (!order.length) return;
            recupera(pl, startIndex);
            let cursor = 0;
            if (startIndex >= 0 && !shuffle) cursor = startIndex;
            else if (startIndex >= 0 && shuffle) {
                const pos = order.indexOf(startIndex);
                if (pos > 0) { order.splice(pos, 1); order.unshift(startIndex); }
            }
            state.queue = { active: true, shuffle, desades, natural, order, cursor: 0, currentDlId: null, runId: state.queue.runId + 1 };
            playQueueAt(cursor);
        }

        function queuePrev() {
            if (!state.queue.active) return;
            let i = Math.max(0, state.queue.cursor - 1);
            while (i > 0 && state.playlist.tracks[state.queue.order[i]].status === 'cancelled') i--;
            playQueueAt(i);
        }

        function queueNext() {
            if (!state.queue.active) return;
            playQueueAt(state.queue.cursor + 1);
        }

        /** Passa de cançó si el que hi ha al reproductor és de la cua. Diu si ho ha fet. */
        function saltaCua(station, delta) {
            if (!station || !String(station.stationuuid || '').startsWith('trk-')) return false;
            if (!state.queue.active) {
                const id = station.stationuuid.slice(4);
                if (!enOrdre().some(x => x.id === id)) return false;
                sonaVeina(id, delta);              // a la primera i a l'última es queda on és
                return true;
            }
            if (delta > 0) queueNext(); else queuePrev();
            return true;
        }

        function queueStop() {
            stopActiveTrack();
        }

        function queueSetShuffle(shuffle) {
            const pl = state.playlist;
            if (!pl || !pl.tracks.length) return;
            const currIdx = state.queue.active && state.queue.order[state.queue.cursor] !== undefined
                ? state.queue.order[state.queue.cursor]
                : -1;
            if (!state.queue.active) {
                startPlaylistQueue(shuffle);
                return;
            }
            // Live switch between sequential and shuffled order without interrupting the playing song!
            const nextOrder = ordreCua(pl, shuffle, state.queue.desades);
            let nextCursor = 0;
            if (currIdx >= 0) {
                if (shuffle) {
                    const pos = nextOrder.indexOf(currIdx);
                    if (pos > 0) { nextOrder.splice(pos, 1); nextOrder.unshift(currIdx); }
                    nextCursor = 0;
                } else {
                    nextCursor = Math.max(0, nextOrder.indexOf(currIdx));
                }
            }
            state.queue.shuffle = Boolean(shuffle);
            state.queue.natural = false;
            state.queue.order = nextOrder;
            state.queue.cursor = nextCursor;
            prefetchAhead(nextCursor, state.queue.runId);
            render();
        }

        function onTrackEnded(station) {
            if (station && state.playingId && station.stationuuid === 'trk-' + state.playingId) {
                state.playingId = null;
                scheduleRender();
            }
            if (!station || !String(station.stationuuid || '').startsWith('trk-')) return false;
            const dlId = String(station.stationuuid).slice(4);
            if (!state.queue.active) return sonaVeina(dlId);
            if (state.queue.currentDlId && dlId !== state.queue.currentDlId) return false;
            const nextCursor = state.queue.cursor + 1;
            if (nextCursor < state.queue.order.length) {
                playQueueAt(nextCursor);
                return true;
            }
            state.queue.active = false;
            render();
            return false;
        }

        const boto = Botons.html;
        const confirma = (k, dades, o) => boto({
            led: 'vermell', ico: armat.es(k) ? 'fet' : 'paperera', dades, ...o,
            titol: armat.es(k) ? o.segur : o.titol,
            classe: (o.classe || '') + (armat.es(k) ? ' armat' : ''),
            estil: armat.es(k) ? '--fet:-' + armat.fa() + 'ms' : '',
        });
        /**
         * El botó de reproduir, sempre el mateix: play → carregant (tocant-lo,
         * ho deixa) → pausa → continuar. `dades` és el que fa quan és play.
         */
        function botoPlay(id, dades, t, { espera = false, atura = { 'trk-stop': id || '' }, titol = t.play, classe = '' } = {}) {
            if (espera) return boto({ cristall: true, ico: 'gira', titol: t.spStop, dades: atura, classe: classe + ' carrega' });
            if (id && state.playingId === id) return boto({ cristall: true, ico: 'pausa', titol: t.pause, dades: { 'trk-pausa': id }, classe: classe + ' encen viu' });
            const pausat = id && state.pausedId === id;
            return boto({ cristall: true, ico: 'play', titol: pausat ? t.resume : titol, dades: pausat ? { 'trk-cont': id } : dades, classe: classe + (pausat ? ' encen viu' : '') });
        }
        /**
         * El botó AUTO del DJ, al costat del play: porta això als plats i comença la sessió. `ids`: d'on tria (cap, tota la
         * Biblioteca), i `primera`, per quina cançó es comença.
         */
        const autos = new Map();
        function botoAuto(clau, ids, t, primera = '', pot = true) {
            if (!onAuto || !root.DJ) return '';
            autos.set(clau, () => ({ ids: ids(), primera }));
            return root.DJ.htmlComenca('data-trk-auto="' + esc(clau) + '" title="' + esc(t.autoDJ) + '" aria-label="' + esc(t.autoDJ) + '"' + (pot ? '' : ' disabled'));
        }
        const idsDe = xs => () => xs.map(x => x.id);
        const ICO_SPIN = '<svg viewBox="0 0 24 24" class="w-4 h-4 animate-spin stroke-current" fill="none" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9"/></svg>';
        const ICO_SEARCH_NAV = '<svg viewBox="0 0 24 24" class="w-4 h-4 stroke-current" fill="none" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.6 15.6L20 20"/></svg>';
        const ICO_DOWN = '<svg viewBox="0 0 24 24" class="w-4 h-4 stroke-current" fill="none" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19.5h14"/></svg>';
        const ICO_GEAR = '<svg viewBox="0 0 24 24" class="w-4 h-4 stroke-current" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.2.6.7 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
        /** El marc d'arc de Sant Martí dels cercadors: el de la portada, el de la Biblioteca i, a dj.js, el del DJ. */
        const PRISMA = '<span class="prisma-aura"></span><span class="prisma-aura dos"></span><span class="prisma-llum"></span>';
        const ICO_SEARCH = '<svg viewBox="0 0 24 24" class="w-4 h-4 stroke-current" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
        // Un prestatge de discos, amb la nota
        const ICO_LIB = '<svg viewBox="0 0 24 24" class="w-4 h-4 stroke-current" fill="none" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4v16M8.5 4v16"/><path d="M14.5 17.5V6l6-1.6v11.2"/><circle cx="12.7" cy="17.6" r="1.9"/><circle cx="18.7" cy="15.8" r="1.9"/></svg>';
        const ICO_NOTA = '<svg viewBox="0 0 24 24" class="w-4 h-4 stroke-current" fill="none" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V6l10-2.2v12"/><circle cx="6.6" cy="18" r="2.4"/><circle cx="16.6" cy="15.8" r="2.4"/></svg>';
        const ICO_CADENA = '<svg viewBox="0 0 24 24" class="w-4 h-4 stroke-current" fill="none" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3.3-3.3a4 4 0 0 0-5.7-5.7L12 6.3M14 10a4 4 0 0 0-5.7 0L5 13.3A4 4 0 0 0 10.7 19L12 17.7"/></svg>';
        const ICO_FITXER = '<svg viewBox="0 0 24 24" class="w-4 h-4 stroke-current" fill="none" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5z"/><path d="M13.5 3.5v5h5M9 13h6M9 16.5h4"/></svg>';
        const ICO_HEART = '<svg viewBox="0 0 24 24" class="w-3.5 h-3.5 stroke-current" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9z"/></svg>';

        /** El cercador de la Biblioteca i els botons de les carpetes, entre les icones de dalt; en un mòbil no hi caben, i van a sota. */
        function cercaBib(t) {
            if (!state.library.length && !state.playlists.length && !grupsCarpeta().length && !state.tria) return '';
            const botoCarpeta = carpeta ? boto({ ico: 'carpetaMes', led: 'or', titol: t.carpetaTria, dades: { 'trk-carpeta': 'tria' }, classe: 'led-m' }) : '';
            const va = mudant(state.muda), on = String((state.config || {}).downloadDir || '').replace(/^\/Users\/[^/]+/, '~');
            const botoMuda = state.config && state.config.muda ? boto({ ico: va ? 'gira' : 'mou', led: 'blau', titol: t.muda + (on ? ' · ' + t.mudaAra.replace('{on}', on) : ''), dades: { 'trk-muda': '1' }, classe: 'led-m' + (va ? ' encen carrega' : '') }) : '';
            if (state.library.length < 6 && !botoCarpeta && !botoMuda) return '';
            return '<div data-fila="filtre" class="nav-cerca"><div class="prisma">' + PRISMA +
                '<div class="prisma-cos"><span class="pl-3 text-white shrink-0">' + ICO_SEARCH + '</span>' +
                '<input id="trk-lib-filter" type="text" value="' + esc(state.libFilter) + '" placeholder="' + esc(t.subSearch + ' ' + t.subLibrary.toLowerCase() + '…') + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" class="flex-1 min-w-0 bg-transparent mx-2.5 text-base font-semibold text-white placeholder-white/60 focus:outline-none">' +
                (state.libFilter ? '<button type="button" id="trk-lib-clear" class="mr-1 btn-led led-xs" aria-label="×">×</button>' : '') +
                '</div></div>' + botoCarpeta + botoMuda + '</div>';
        }

        function renderSubNav(t) {
            const bib = state.subTab === 'library', cerca = bib ? cercaBib(t) : '';
            const dlCount = state.downloads.filter(d => d.state === 'downloading' || d.state === 'connecting' || d.state === 'queued').length;
            const dot = state.status === 'connected' ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                : state.status === 'connecting' ? 'bg-amber-400 animate-pulse' : 'bg-rose-400';
            const statusTitle = (state.status === 'connected' ? t.connected : state.status === 'connecting' ? t.connecting : t.offline)
                + (state.engineInfo && state.engineInfo.username && state.status === 'connected' ? ' · ' + state.engineInfo.username : '');
            const pill = (id, titol, label, active, sino = '') =>
                '<button type="button" data-trk-tab="' + id + '" title="' + esc(titol) + '" aria-label="' + esc(titol) + '" class="btn-led led-text led-m ' + (active ? 'led-or encen' : sino) + '">' +
                label + '</button>';
            const badge = n => n > 0 ? ' <span class="opacity-70 text-[10px] font-bold">' + n + '</span>' : '';
            const searchActive = state.subTab === 'search' || state.subTab === 'browse';
            return '<div class="' + (cerca ? 'nav-bib ' : '') + 'flex items-center gap-1.5 mb-2.5 pb-2 border-b border-white/10 overflow-x-auto px-2 -mx-2 pt-2 -mt-2">' +
                '<button type="button" data-trk-tab="search" title="' + esc(t.subSearch) + '" aria-label="' + esc(t.subSearch) + '" class="btn-led led-m' + (searchActive ? ' led-or encen' : '') + '">' +
                ICO_SEARCH_NAV + '</button>' +
                pill('library', t.subLibrary, ICO_LIB + badge(state.library.length), state.subTab === 'library') +
                pill('favs', t.subFavs, Botons.ICO.cor + badge(prefs.tracks.length + state.playlists.filter(pl => pl.fav).length), state.subTab === 'favs', 'led-rosa encen') +
                cerca + (bib ? boto({ ico: 'mes', led: state.nova ? 'or' : 'verd', titol: t.novaLlista, dades: { 'trk-nova': '1' }, premut: Boolean(state.nova), classe: 'led-m ml-auto' + (state.nova ? ' encen' : '') }) : '') +
                '<button type="button" data-trk-tab="transfers" title="' + esc(t.subTransfers) + '" aria-label="' + esc(t.subTransfers) + '" class="' + (state.subTab === 'library' ? '' : 'ml-auto ') + 'btn-led led-text led-m' + (state.subTab === 'transfers' ? ' led-or encen' : dlCount ? ' led-blau carrega' : '') + '">' +
                ICO_DOWN + (dlCount ? '<span class="text-[10px] font-bold">' + dlCount + '</span>' : '') + '</button>' +
                '<button type="button" data-trk-tab="settings" title="' + esc(t.subSettings + ' · ' + statusTitle) + '" aria-label="' + esc(t.subSettings) + '" class="btn-led led-text led-m' + (state.subTab === 'settings' || state.subTab === 'community' ? ' led-or encen' : '') + '">' +
                '<span class="w-2 h-2 rounded-full ' + dot + '"></span>' + ICO_GEAR + '</button></div>';
        }

        function renderShareBanner(t) {
            if (state.status !== 'connected' || !state.engineInfo) return '';
            const count = Math.max(Number(state.engineInfo.sharedFiles) || 0, native ? state.library.length : 0);
            if (count > 0) return '';
            return '<div class="mb-2 flex items-center justify-between gap-2 rounded-lg bg-amber-500/15 border border-amber-500/35 px-2.5 py-1.5 text-[11px] text-amber-100">' +
                '<span class="truncate">⚠ ' + esc(t.sharingZero) + '</span>' +
                (native ? '' : '<button type="button" id="trk-share-music" class="btn-led led-text led-xs led-ambre encen">' + esc(t.shareMusicBtn) + '</button>') +
                '</div>';
        }

        function renderOnboardingCard(t) {
            const cfg = state.config || {};
            const isSignup = state.authMode === 'signup';
            const inputType = state.showPass ? 'text' : 'password';
            return '<div class="max-w-md mx-auto rounded-2xl bg-gradient-to-br from-emerald-500/15 via-black/40 to-sky-500/15 border border-white/15 p-5 shadow-[0_12px_40px_rgba(0,0,0,0.45)] space-y-4">' +
                '<div class="text-center space-y-1.5">' +
                '<div class="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-sky-400 shadow-lg mb-1">' +
                '<svg class="w-7 h-7 text-black" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 15v-4m4 6V6m5 11v-7m5 5v-3"/></svg>' +
                '</div>' +
                '<h2 class="text-lg font-extrabold text-white tracking-tight">' + esc(t.heroTitle) + '</h2>' +
                '<div class="flex flex-wrap justify-center gap-1.5 pt-1">' +
                '<span class="px-2 py-0.5 rounded-full bg-white/10 text-[10px] text-white/85">🎧 ' + esc(t.heroPerk1) + '</span>' +
                '<span class="px-2 py-0.5 rounded-full bg-emerald-400/15 text-[10px] text-emerald-200">🟢 ' + esc(t.heroPerk2) + '</span>' +
                '<span class="px-2 py-0.5 rounded-full bg-sky-400/15 text-[10px] text-sky-200">⚡ ' + esc(t.heroPerk3) + '</span>' +
                '</div></div>' +
                (state.error ? '<div class="rounded-lg bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200 text-center">' + esc(state.error) + '</div>' : '') +
                '<form id="trk-onboard-form" class="space-y-3">' +
                '<div class="grid grid-cols-2 rounded-xl bg-black/40 p-1 border border-white/10">' +
                '<button type="button" data-trk-auth="signup" class="btn-led led-text led-m' + (isSignup ? ' led-or encen' : '') + '">' + esc(t.newAccount) + '</button>' +
                '<button type="button" data-trk-auth="login" class="btn-led led-text led-m' + (!isSignup ? ' led-or encen' : '') + '">' + esc(t.haveAccount) + '</button>' +
                '</div>' +
                '<div class="space-y-1">' +
                '<label class="block text-[11px] font-semibold text-white/70">' + esc(t.slskUser) + '</label>' +
                '<div class="flex gap-1.5">' +
                '<input id="trk-ob-user" type="text" autocomplete="username" value="' + esc(cfg.username || '') + '" placeholder="donut_vinyl42" class="flex-1 bg-black/45 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[#ffd600]">' +
                (isSignup ? '<button type="button" id="trk-ob-suggest" class="btn-led led-text h-auto">🎲 ' + esc(t.suggestBtn) + '</button>' : '') +
                '</div></div>' +
                '<div class="space-y-1">' +
                '<label class="block text-[11px] font-semibold text-white/70">' + esc(t.slskPass) + '</label>' +
                '<div class="relative">' +
                '<input id="trk-ob-pass" type="' + inputType + '" autocomplete="' + (isSignup ? 'new-password' : 'current-password') + '" placeholder="' + (!isSignup && cfg.hasPassword ? '••••••••' : '••••••') + '" class="w-full bg-black/45 border border-white/15 rounded-xl pl-3.5 pr-10 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[#ffd600]">' +
                '<button type="button" id="trk-ob-eye" class="absolute right-1.5 top-1/2 -translate-y-1/2 btn-led led-m" aria-label="Mostrar">' + (state.showPass ? '🙈' : '👁') + '</button>' +
                '</div></div>' +
                (isSignup ? '<div class="space-y-1">' +
                '<label class="block text-[11px] font-semibold text-white/70">' + esc(t.slskPass2) + '</label>' +
                '<input id="trk-ob-pass2" type="' + inputType + '" autocomplete="new-password" placeholder="••••••" class="w-full bg-black/45 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[#ffd600]">' +
                '</div>' : '') +
                '<button type="submit" ' + (state.submittingAuth ? 'disabled' : '') + ' class="w-full h-11 btn-led led-text led-or encen">' +
                esc(state.submittingAuth ? t.connecting : (isSignup ? t.signupCta : t.loginCta)) + '</button>' +
                '<div class="text-center text-[11px] text-emerald-200/80">' + esc(isSignup ? t.heroFreeBadge : t.loginHint) + '</div>' +
                '</form></div>';
        }

        function renderBrowserBridgeCard(t) {
            return '<div class="max-w-md mx-auto rounded-2xl bg-gradient-to-br from-emerald-500/15 via-black/45 to-amber-500/10 border border-white/15 p-5 text-xs text-white/80 space-y-3.5 shadow-xl">' +
                '<div class="text-base font-extrabold text-white">' + esc(t.heroTitle) + '</div>' +
                '<p class="text-white/70 leading-relaxed">' + esc(t.errEngineOffline) + '</p>' +
                '<div class="flex flex-col gap-2 pt-1">' +
                bridgeButtons(platformOf(navigator)).map(b =>
                    '<a href="' + b.href + '" data-trk-app="' + b.id + '" class="w-full h-11 btn-led led-text ' + b.led + '">' + b.ico + ' ' + esc(t[b.text]) + '</a>').join('') +
                '</div></div>';
        }

        /** Amb les dades desades no es demana res: s'està entrant. */
        function renderEntrant(t) {
            const u = state.config && state.config.username;
            return '<div class="max-w-md mx-auto rounded-2xl bg-black/35 border border-white/15 p-6 text-center space-y-3" role="status">' +
                '<div class="inline-block w-3 h-3 rounded-full bg-amber-400 animate-pulse"></div>' +
                '<div class="text-base font-extrabold text-white">' + esc(t.connecting) + '</div>' +
                (u ? '<p class="text-xs text-white/70">' + esc(entraIntents > 2 ? t.entrantLent : t.entrant.replace('{u}', () => u)) + '</p>' +
                    '<button type="button" data-trk-tab="settings" class="btn-led led-text led-m">' + esc(t.altreCompte) + '</button>' : '') +
                '</div>';
        }

        /** Verd: qui la té l'envia ara mateix. Taronja: cal fer cua. */
        const esLliure = x => Boolean(x.slotFree) && !(x.queueLen > 0);
        const colorCua = x => (esLliure(x) ? 'lliure' : 'amb-cua');
        const textCua = (x, t) => '<span class="text-cua">' + esc(esLliure(x) ? t.senseCua : x.queueLen > 0 ? t.ambCua.replace('{n}', x.queueLen) : t.ambCua0) + '</span>';
        /** Obre la carpeta d'on surt una cançó; les fonts obertes no en tenen. */
        const botoCarpetaDe = (x, t) => (esSoulseek(x)
            ? boto({ led: 'or', ico: 'carpeta', titol: t.veureCarpeta.replace('{u}', x.username), dades: { 'trk-browse': [x.username, x.filename].map(encodeURIComponent).join('|') }, classe: 'led-m' }) : '');

        function renderSearch(t) {
            if (state.status !== 'connected') {
                if (potEntrarSol() || (native && !state.config && !state.error)) return renderEntrant(t);
                if (native || (state.config && !isEngineUnreachableError(state.error))) {
                    return renderOnboardingCard(t);
                }
                return renderBrowserBridgeCard(t);
            }

            const filterBtn = (label, active, attr) =>
                '<button type="button" ' + attr + ' aria-pressed="' + (active ? 'true' : 'false') + '" class="btn-led led-text led-xs' + (active ? ' led-or encen' : '') + '">' +
                esc(label) + '</button>';

            const isAllFmt = state.filters.format === 'all' && !state.filters.minBitrate && !state.filters.maxBitrate;
            const buit = !state.searchQuery && !state.searchGroups.length;
            let html = renderShareBanner(t) +
                (buit ? '<h2 data-fila="cerca-titol" class="prisma-text text-center text-2xl font-black tracking-tight mt-5 mb-5">' + esc(t.cercaTitol) + '</h2>' : '') +
                '<form id="trk-search-form" data-fila="cerca" class="prisma' + (cercant() ? ' cercant' : '') + '">' +
                PRISMA +
                '<div class="prisma-cos">' +
                '<span class="pl-4 text-white shrink-0">' + (cercant() ? ICO_SPIN : ICO_SEARCH) + '</span>' +
                '<input id="trk-q" type="search" value="' + esc(state.searchQuery) + '" placeholder="' + esc(t.searchPh) + '" aria-label="' + esc(t.searchPh) + '" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" class="flex-1 min-w-0 bg-transparent ml-3 mr-3 py-3.5 text-base font-semibold text-white placeholder-white/60 focus:outline-none">' +
                (state.searchQuery ? '<button type="button" id="trk-q-clear" class="mr-3 btn-led led-m" aria-label="×">×</button>' : '') +
                '</div></form>' + renderEnllac(t) + renderLlistes(t);
            if (buit) {
                const pista = (ico, text, to) => '<label for="trk-q" class="pista" style="--h:' + to + '">' + ico + '<span>' + esc(text) + '</span></label>';
                return html + '<div data-fila="cerca-pistes">' + ones('') + '<div class="trk-pistes flex flex-col gap-2 max-w-xs mx-auto">' +
                    pista(ICO_NOTA, t.cercaCanco, 48) + pista(ICO_LIB, t.cercaLlista, 285) + pista(ICO_CADENA, t.cercaEnllac, 190) + '</div>' +
                    '<div class="flex justify-center mt-3"><button type="button" data-trk-fitxer="1" class="w-full max-w-xs h-11 btn-led led-text led-verd">' + ICO_FITXER + '<span class="ml-2">' + esc(t.cercaFitxer) + '</span></button></div></div>';
            }
            if (state.enllac && state.enllac.tipus !== 'track') return html;
            if (state.enllac && (state.enllac.error || state.enllac.carrega)) return html;
            if (cercant() && !state.searchGroups.length) return html + '<div data-fila="cerca-ones" role="status" class="text-center text-xs font-semibold text-white/80">' + ones('corre') + esc(t.searching) + '</div>';
            html +=
                '<div class="flex items-center gap-1.5 mb-0.5 overflow-x-auto px-2 -mx-2 py-2 -mt-2">' +
                filterBtn(t.all, isAllFmt, 'data-trk-fmt="all"') +
                filterBtn(t.lossless, state.filters.format === 'lossless', 'data-trk-fmt="lossless"') +
                filterBtn('320k', state.filters.minBitrate >= 320, 'data-trk-fmt="320"') +
                filterBtn('128k', state.filters.maxBitrate > 0, 'data-trk-fmt="128"') +
                filterBtn(t.freeSlot, state.filters.freeSlotOnly, 'data-trk-slot="1"') +
                (!state.enllac ? '<button type="button" data-trk-wish-add="' + esc(state.searchQuery) + '" title="' + esc(t.addWish) + '" aria-label="' + esc(t.addWish) + '" class="ml-auto btn-led led-m led-rosa">' + ICO_HEART + '</button>' : '') +
                '</div>';


            if (state.searchGroups.length === 0) {
                if (errorCerca && !state.searching) return html + '<p role="alert" class="py-8 text-center text-xs">' + esc(t.errorCerca) + '</p>';
                const hasFilter = !isAllFmt || state.filters.freeSlotOnly;
                if (state.totalRaw > 0 && hasFilter) {
                    return html + '<div class="py-8 text-center space-y-2.5">' +
                        '<p class="text-xs text-white/60">' + esc(t.noFilterMatches) + '</p>' +
                        '<button type="button" data-trk-clear-filter="1" class="btn-led led-text led-or encen">' + esc(t.showAll) + '</button>' +
                        '</div>';
                }
                if (state.searching || !state.searchToken) {
                    return html;
                }
                return html + '<p class="py-8 text-center text-xs text-white/45">' + esc(t.senseCancons) + '</p>';
            }

            const trobades = state.enllac ? [] : triaCarpetes(state.searchGroups, cercada), blocs = trobades.length > 0 || (state.llistes.length > 0 && !state.enllac);
            html += renderCarpetes(trobades, t);
            if (blocs) html += capBloc('s', ICO_NOTA, state.searchGroups.length, blocObert('s'), t);
            if (blocs && !blocObert('s')) return html;
            html += '<div class="trk-graella flex flex-col gap-2">';
            for (const g of state.searchGroups) {
                const b = g.best;
                const expanded = state.expandedGroups.has(g.key);
                const libHit = findLibraryMatchForFile(state.library, b);
                const dlHit = state.downloads.find(d => d.filename === b.filename || (g.peers && g.peers.some(p => p.username === d.username && p.filename === d.filename)));
                const isPlayingRow = Boolean((libHit && state.playingId === libHit.id) || (dlHit && state.playingId === dlHit.id));
                const isDownloading = Boolean(dlHit && (dlHit.state === 'queued' || dlHit.state === 'connecting' || dlHit.state === 'downloading'));
                const pct = dlHit ? Math.round((dlHit.progress || 0) * 100) : 0;
                const unplayable = b.playable === false;

                const isWaitingPlay = Boolean(dlHit && pendingAutoPlay.has(dlHit.id));
                const isActivePlay = isPlayingRow || isWaitingPlay;

                // El títol, sencer i a tot l'ample; els botons, al costat de les dades
                const toca = 'data-trk-play-grab="' + esc(g.key) + '"';
                html += '<div data-fila="' + esc(g.key) + '" class="fila-cerca ' + colorCua(b) + (isActivePlay ? ' sonant' : '') + ' rounded-lg pl-3.5 pr-2.5 py-1.5 leading-tight transition-colors border">' +
                    '<div ' + toca + ' class="cursor-pointer text-[13px] font-semibold text-white break-words">' +
                    (isPlayingRow ? '<span class="text-[#ffd600] text-xs">♪</span> ' : '') + esc(g.title) + '</div>' +
                    '<div class="flex items-center gap-2 mt-0.5">' +
                    '<div ' + toca + ' class="min-w-0 flex-1 cursor-pointer text-[10.5px] text-white/45">' +
                    '<div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">' +
                    etiqueta('Soulseek', 150) + etiquetaCanco(b) +
                    '<span>' + esc(fmtSize(b.size)) + '</span>' +
                    (g.duration ? '<span>' + esc(fmtDur(g.duration)) + '</span>' : '') +
                    (b.avgSpeed ? '<span>' + esc(fmtSpeed(b.avgSpeed)) + '</span>' : '') +
                    (libHit ? '<span class="px-1 rounded bg-emerald-500/20 text-emerald-300 font-semibold text-[9.5px]">✓ ' + esc(t.inLibrary) + '</span>' : '') +
                    (isPlayingRow ? '<span class="text-[#ffd600] font-semibold">' + esc(t.playingNow) + '</span>' : '') +
                    (isDownloading ? '<span data-dl-meta="' + esc(dlHit.id) + '" class="text-sky-300 font-semibold">' + (dlHit.state === 'downloading' ? pct + '%' + (dlHit.speed ? ' · ' + esc(fmtSpeed(dlHit.speed)) : '') : esc(t[dlHit.state] || dlHit.state) + (dlHit.queuePlace ? ' #' + dlHit.queuePlace : '')) + '</span>' : '') +
                    (unplayable ? '<span class="text-rose-300">' + esc(t.unplayableFmt) + '</span>' : '') +
                    (g.peerCount > 1 ? '<button type="button" data-trk-expand="' + esc(g.key) + '" class="btn-led led-text led-xs">+' + (g.peerCount - 1) + ' ' + esc(t.peers) + '</button>' : '') +
                    '</div>' +
                    '<div class="truncate">' + textCua(b, t) + ' · ' + esc(b.username) +
                    (g.album ? ' · ' + esc(g.album) : '') + '</div></div>' +
                    '<div class="flex items-center gap-1.5 shrink-0">' + botoCarpetaDe(b, t) + botoBaixaCarpeta(b, t) +
                    (libHit
                        ? boto({ led: 'verd', ico: 'fet', titol: t.inLibrary, classe: 'encen led-m', inactiu: true })
                        : isDownloading
                            ? boto({ led: 'blau', ico: 'gira', titol: t.cancel, dades: { 'trk-cancel': dlHit.id }, classe: 'encen carrega led-m' })
                            : boto({ led: 'blau', ico: 'baixa', titol: t.grab, dades: { 'trk-grab': g.key }, classe: 'led-m' })) +
                    botoPlay((libHit && libHit.id) || (dlHit && dlHit.id), { 'trk-play-grab': g.key }, t, { espera: isWaitingPlay, atura: { 'trk-stop': (dlHit && dlHit.id) || '' }, classe: 'led-m' }) +
                    '</div></div>' +
                    (isDownloading ? '<div class="mt-1 h-[3px] rounded-full bg-white/10 overflow-hidden"><div data-dl-bar="' + esc(dlHit.id) + '" class="h-full rounded-full bg-sky-400 transition-all duration-200" style="width:' + Math.max(2, pct) + '%"></div></div>' : '');

                if (expanded) {
                    html += '<div class="mt-2 pt-2 border-t border-white/10 flex flex-col gap-1">';
                    for (const p of g.peers.slice(0, 12)) {
                        html += '<div class="' + colorCua(p) + ' flex items-center justify-between text-[11px] text-white/65 py-1 px-2 rounded-lg bg-black/25 gap-2">' +
                            '<div class="truncate flex-1">' + textCua(p, t) + ' · ' + esc(p.username) + ' · ' +
                            esc(etiquetaSo(p)) + (p.playable === false ? ' ⚠' : '') + ' · ' + esc(fmtSize(p.size)) + '</div>' +
                            '<div class="flex items-center gap-1.5 shrink-0">' +
                            botoCarpetaDe(p, t) +
                            boto({ led: 'blau', ico: 'baixa', titol: t.grab, dades: { 'trk-grab-peer': g.key + '|' + p.username }, classe: 'led-m' }) +
                            boto({ cristall: true, ico: 'play', titol: t.play, dades: { 'trk-play-peer': g.key + '|' + p.username }, classe: 'led-m' }) +
                            '</div></div>';
                    }
                    html += '</div>';
                }
                html += '</div>';
            }
            return html + '</div>';
        }

        function renderTransfers(t) {
            const llistes = renderPendents(t);
            const deLlista = new Set(llistesPendents().flatMap(pl => pl.tracks.map(x => x.dlId)));
            const activeDownloads = state.downloads.filter(d => d.state !== 'completed' && (d.state !== 'cancelled' || cancelades.has(d.id)) && !deLlista.has(d.id));
            if (!llistes && activeDownloads.length === 0 && state.uploads.length === 0) {
                return '<p class="text-xs text-white/40 py-8 text-center">' + esc(t.noTransfers) + '</p>';
            }
            let html = '<div class="trk-graella flex flex-col gap-2">' + llistes;
            for (const d of activeDownloads) {
                const pct = Math.round((d.progress || 0) * 100);
                const stateLabel = t[d.state] || d.state;
                // Sense botons: tocant-la sona, o si ha fallat, es torna a provar
                const toc = d.state === 'downloading' ? 'data-trk-stream' : d.state === 'failed' ? 'data-trk-retry' : '';
                html += '<div data-fila="' + esc(d.id) + '"' + (toc ? ' ' + toc + '="' + esc(d.id) + '"' : '') + ' class="' + (toc ? 'cursor-pointer ' : '') + 'rounded-lg bg-white/[0.04] border border-white/10 px-2.5 py-1 leading-tight">' +
                    '<div class="flex items-center gap-2"><div class="min-w-0 flex-1">' +
                    '<div class="text-xs font-semibold text-white truncate">' + esc(d.title || d.filename) + '</div>' +
                    '<div data-dl-meta="' + esc(d.id) + '" data-dl-meta-mode="full" class="text-[10.5px] text-white/45">' + esc(d.username) + ' · ' + esc(stateLabel) +
                    (d.queuePlace ? ' #' + d.queuePlace : '') +
                    ' · ' + esc(fmtSize(d.downloaded)) + (d.size ? ' / ' + esc(fmtSize(d.size)) : '') +
                    (d.speed ? ' · ' + esc(fmtSpeed(d.speed)) : '') +
                    (d.espera ? ' · ' + esc(t.esperaXarxa) : d.reason ? ' · ' + esc(d.reason) : '') +
                    '</div>' +
                    (d.state === 'failed' ? '<div class="text-[10.5px] text-[#ffd600]">' + esc(t.tapRetry) + '</div>' : '') +
                    '</div>' + (d.state === 'failed' || d.state === 'cancelled'
                        ? boto({ led: 'vermell', text: t.treu, dades: { 'trk-dl-treu': d.id }, classe: 'led-xs' })
                        : boto({ led: 'ambre', text: t.cancel, dades: { 'trk-cancel': d.id }, classe: 'led-xs' })) + '</div>' +
                    '<div class="mt-1 h-[3px] rounded-full bg-white/10 overflow-hidden">' +
                    '<div data-dl-bar="' + esc(d.id) + '" class="h-full rounded-full bg-[#ffd600] transition-all duration-200" style="width:' + pct + '%"></div>' +
                    '</div></div>';
            }
            if (state.uploads.length > 0) {
                html += '<div class="text-[11px] font-bold text-white/40 uppercase mt-3 mb-1">Uploads</div>';
                for (const u of state.uploads) {
                    html += '<div class="rounded-lg bg-white/[0.03] border border-white/10 px-3 py-2 text-[11px] text-white/60 flex justify-between">' +
                        '<span class="truncate">' + esc(u.username) + ' ← ' + esc(u.filename) + '</span>' +
                        '<span class="shrink-0 ml-2">' + esc(u.state) + ' · ' + esc(fmtSize(u.sent)) + '</span></div>';
                }
            }
            return html + '</div>';
        }

        const sonaLlista = pl => Boolean(state.queue.active && state.playlist && state.playlist.id === pl.id);
        /** En cua però ni sona ni està en pausa: encara es prepara. */
        const preparaLlista = pl => sonaLlista(pl) && !(state.queue.currentDlId && (state.playingId === state.queue.currentDlId || state.pausedId === state.queue.currentDlId));
        const cor = (dades, posat, t, classe = 'led-m') => boto({ led: 'rosa', ico: 'cor', titol: posat ? t.favTreu : t.favPosa, dades, premut: posat, classe: classe + (posat ? ' encen' : '') });

        /** El que envolta una fila que sona. */
        const arc = id => (state.playingId === id || state.pausedId === id ? '<span class="arc-sona' + (state.pausedId === id ? ' quiet' : '') + '" aria-hidden="true"><i></i><b></b></span>' : '');
        const sonaFila = id => (state.playingId === id || state.pausedId === id ? ' fila-sona' : '');
        const imatge = src => (src ? '<img src="' + esc(src) + '" alt="" loading="lazy">' : '<s></s>');

        /** El cercador mira el títol que s'hi ha posat i també el de sempre. */
        const lliga = (x, q) => quantLliga({ ...x, title: nomDe(x) + ' ' + (x.title || '') }, q);

        /** El títol d'una fila: es toca i sona, o és el camp on se li canvia. */
        const textFila = (item, sub, clau, t) => (state.titol && state.titol.clau === clau
            ? '<div><input id="trk-can-nom" type="text" maxlength="200" autocomplete="off" enterkeyhint="done" value="' + esc(state.titol.nom) + '" placeholder="' + esc(estandard(item) || t.titolNou) + '" aria-label="' + esc(t.titolNou) + '" class="llista-nom"></div>'
            : '<div data-trk-lib-play="' + esc(item.id) + '"><b>' + esc(nomDe(item)) + '</b><small>' + esc(sub) + '</small></div>');
        const botoMenu = (clau, t, ico = 'punts', titol = t.opcions) => boto({ ico, led: ico === 'paperera' ? 'vermell' : '', titol, dades: { 'trk-menu': clau }, premut: state.menu === clau, classe: 'led-m' + (state.menu === clau ? ' encen' : '') });
        /** L'opció d'esborrar fitxers: el primer toc diu què passarà, i el segon ho fa. */
        const opEsborra = (clau, dades, text, avis, t) => boto({ text: armat.es(clau) ? t.sure : text, led: 'vermell', dades, classe: 'led-m' + (armat.es(clau) ? ' armat' : ''), estil: armat.es(clau) ? '--fet:-' + armat.fa() + 'ms' : '' }) +
            (armat.es(clau) ? '<p role="status">' + esc(avis) + '</p>' : '');
        const avisEsborra = (n, t, paperera = false) => quants(paperera ? 'esbPaperera' : 'esbAvis', n, t);
        const menu = dins => '<div class="bib-menu" role="menu">' + dins + '</div>';

        /**
         * La fila d'una cançó desada, com les del DJ. `on`: la llista on surt; '' si és solta.
         * A les preferides no hi ha res que l'esborri.
         */
        function filaCanco(item, t, preferida = false, on = '') {
            const sub = [String(item.album || item.username || '').trim(), item.bitrate ? item.bitrate + 'k' : '', fmtSize(item.size)].filter(Boolean).join(' · ');
            const clau = 'canco|' + (preferida ? PREFERIDES : on) + '|' + item.id, obert = state.menu === clau;
            const altres = obert ? state.playlists.filter(pl => pl.id !== on && pl.tracks.some(x => x.dlId === item.id)).length : 0;
            return '<div data-fila="' + esc(item.id) + '"' + (preferida ? '' : ' data-trk-mou="' + esc(item.id) + '"') + ' class="bib-fila' + sonaFila(item.id) + (obert ? ' amb-menu' : '') + '">' +
                botoPlay(item.id, { 'trk-lib-play': item.id }, t, { classe: 'led-m' }) +
                botoAuto(clau, () => (preferida ? state.library.filter(x => esPreferida(x.id)) : on ? desadesDe(on) : []).map(x => x.id), t, item.id) + imatge(portadaVista(item.id)) + textFila(item, sub, clau, t) +
                cor({ 'trk-fav': item.id }, esPreferida(item.id), t) + botoMenu(clau, t) +
                (obert ? menu(boto({ text: t.canviaTitol, dades: { 'trk-titol': clau }, classe: 'led-m' }) +
                    (preferida ? '' : (on ? boto({ text: t.treuDeLlista, dades: { 'trk-lib-treu': on + '|' + item.id }, classe: 'led-m' }) : '') +
                    opEsborra('can:' + item.id, { 'trk-lib-del': item.id }, t.esbCanco, avisEsborra(1, t) + (altres ? ' ' + t.libShared.replace('{n}', altres) : '') + (on || altres ? ' ' + t.esbSurt : ''), t))) : '') +
                arc(item.id) + '</div>';
        }

        /** Les cançons d'una llista que ja són a la Biblioteca. */
        const desadesDe = id => (groupLibrary(state.library, state.playlists).groups.find(g => g.playlist.id === id) || { items: [] }).items;

        /** La d'una carpeta: el fitxer no és de l'app, i per això es pot treure de la vista sense esborrar-lo. */
        function filaCarpeta(item, t) {
            const clau = 'dirc|' + item.id, obert = state.menu === clau, pot = carpeta.pot();
            return '<div data-fila="' + esc(item.id) + '" class="bib-fila' + sonaFila(item.id) + (obert ? ' amb-menu' : '') + '">' +
                botoPlay(item.id, { 'trk-lib-play': item.id }, t, { classe: 'led-m' }) +
                botoAuto(clau, () => (grupsCarpeta().find(g => g.items.some(x => x.id === item.id)) || { items: [] }).items.map(x => x.id), t, item.id) + imatge(portadaVista(item.id)) + textFila(item, item.sub, clau, t) + botoMenu(clau, t) +
                (obert ? menu(boto({ text: t.canviaTitol, dades: { 'trk-titol': clau }, classe: 'led-m' }) + boto({ text: t.treuBib, dades: { 'trk-dir-treu-canco': item.id }, classe: 'led-m' }) +
                    (pot ? opEsborra('can:' + item.id, { 'trk-dir-del-canco': item.id }, t.esbCanco, avisEsborra(1, t, pot === 'paperera'), t) : '')) : '') +
                arc(item.id) + '</div>';
        }

        /**
         * La capçalera d'una secció, com les del DJ: es toca i es desplega. `ico`: el dibuix si no hi ha
         * portada; `davant`: el play; `darrere`: els botons de sempre; `mes`: els que en un mòbil només
         * surten amb la secció oberta.
         */
        function capSeccio({ id, nom, sota, portada = '', ico = '', davant = '', darrere = '', mes = '', obert, fons = 0, menu = '', plec = 'trk-lib-toggle', tria = null }) {
            const plega = ' data-' + plec + '="' + esc(id) + '"';
            return '<div class="bib-cap' + (tria ? tria.classe : '') + (obert ? ' obert' : '') + (menu ? ' amb-menu' : '') + '"' + (fons ? ' style="margin-left:' + Math.min(fons, 6) * 14 + 'px"' : '') + '>' + davant +
                '<button type="button" class="bib-plega"' + (tria ? tria.dades : plega + ' aria-expanded="' + Boolean(obert) + '"') + '>' + (portada ? imatge(portada) : '<s>' + ico + '</s>') +
                '<span><b>' + esc(nom) + '</b><small>' + sota + '</small></span></button>' + darrere + (mes ? '<div class="bib-mes">' + mes + '</div>' : '') +
                '<button type="button" class="bib-fletxa"' + plega + (tria ? ' aria-expanded="' + Boolean(obert) + '" aria-label="' + esc(nom) + '">' : ' tabindex="-1" aria-hidden="true">') + FLETXA + '</button>' + menu + '</div>';
        }
        const FLETXA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg>';

        const MAX_SECCIO = 600;                     // pintar-ne milers encallaria el mòbil
        const mesAvis = (n, t) => (n > 0 ? '<p data-fila="mes" class="bib-avis">' + esc(t.enllacMes.replace('{n}', n)) + '</p>' : '');

        /** La imatge d'una llista: la seva; en una de pròpia sense imatge, la de la primera cançó que en tingui. */
        const imatgeDe = pl => pl.cover || (pl.type === 'propia' && (pl.tracks || []).map(x => portades[x.dlId]).find(Boolean)) || '';
        function quadre(pl, mes = '') {
            const src = imatgeDe(pl);
            return src ? '<img src="' + esc(src) + '" alt="" class="w-9 h-9 rounded-lg object-cover shrink-0 bg-black/40' + mes + '">'
                : '<span class="llista-sense w-9 h-9 rounded-lg shrink-0' + mes + '">' + ICO_NOTA + '</span>';
        }

        /** El quadre d'escriure el nom, amb la imatge al costat per canviar-la. Per crear i per editar. */
        const campNom = (pl, camp, nom, t) => '<button type="button" data-trk-pl-foto="' + esc(pl.id) + '" title="' + esc(t.triaFoto) + '" aria-label="' + esc(t.triaFoto) + '" class="llista-foto shrink-0">' + quadre(pl) + '<i>' + Botons.ICO.foto + '</i></button>' +
            '<input id="' + camp + '" type="text" maxlength="120" autocomplete="off" enterkeyhint="done" value="' + esc(nom) + '" placeholder="' + esc(t.novaNom) + '" aria-label="' + esc(t.novaNom) + '" class="llista-nom min-w-0 flex-1">';

        const formNova = t => !state.nova ? '' : '<div data-fila="nova" class="bib-cap mb-2">' +
            campNom({ id: 'nova', cover: state.nova.cover }, 'trk-nova-nom', state.nova.nom, t) +
            boto({ led: 'verd', text: t.novaCrea, dades: { 'trk-nova-crea': '1' }, classe: 'led-m' }) + '</div>';

        /** El play i l'aleatori d'una llista, per a la seva capçalera. */
        function playLlista(pl, t) {
            const sona = sonaLlista(pl);
            return sona ? botoPlay(state.queue.currentDlId, {}, t, { espera: preparaLlista(pl), atura: { 'trk-pl-stop': pl.id }, classe: 'led-m' })
                : boto({ cristall: true, ico: 'play', titol: t.spPlayOrder, dades: { 'trk-lib-order': pl.id }, inactiu: !pl.tracks.length, classe: 'led-m' });
        }
        function barrejaLlista(pl, t) {
            const barreja = sonaLlista(pl) && state.queue.shuffle;
            return boto({ led: barreja ? 'or' : '', ico: 'barreja', titol: t.spPlayShuffle, dades: { 'trk-lib-shuffle': pl.id }, inactiu: !pl.tracks.length, premut: barreja, classe: 'led-m' + (barreja ? ' encen viu ple' : '') });
        }

        /** Què se'n pot copiar: la URL, si en té, i el CSV. */
        const menuCopia = (pl, t) => menu(
            (potTenirUrl(pl) ? boto({ text: t.copiaUrl, dades: { 'trk-pl-url': pl.id }, classe: 'led-m' }) : '') +
            boto({ text: t.copiaCsv, dades: { 'trk-pl-csv': pl.id }, classe: 'led-m' }));

        /** Una llista: la capçalera i, si és oberta, les seves cançons. */
        function targetaLlista(pl, items, shown, open, t, groups) {
            const propia = pl.type === 'propia', buida = propia && !items.length, copiada = state.copiat === pl.id;
            // Per entrades: la mateixa cançó dos cops a la llista no vol dir que en falti cap
            const ids = new Set(items.map(x => x.id)), tenim = pl.tracks.filter(x => ids.has(x.dlId)).length, sencera = tenim === pl.tracks.length;
            const copia = state.menu === 'copia|' + pl.id && pl.tracks.length > 0, treu = state.menu === 'llista|' + pl.id;
            let html = '<div data-fila="' + esc(pl.id) + '" data-trk-cau="' + esc(pl.id) + '" class="bib-sec' + (open ? ' oberta' : '') + '">';
            if (state.edita && state.edita.id === pl.id) html += '<div class="bib-cap obert">' + campNom(pl, 'trk-pl-nom', state.edita.nom, t) + '</div>';
            else html += capSeccio({
                id: pl.id, nom: pl.name, portada: imatgeDe(pl), ico: ICO_NOTA, obert: open,
                sota: (pl.fav ? '<i class="bib-cor">♥</i> ' : '') + esc(sencera ? quants('enllacN', tenim, t) : t.libOf.replace('{n}', tenim).replace('{total}', pl.tracks.length)),
                davant: playLlista(pl, t) + botoAuto('llista|' + pl.id, idsDe(items), t, '', items.length > 0),
                darrere: barrejaLlista(pl, t) +
                    (sencera ? '' : baixantLlista(pl) ? baixantAra(pl, t) : boto({ led: 'blau', ico: 'baixa', titol: t.spDownloadAll, dades: { 'trk-pl-all': pl.id }, classe: 'led-m' })),
                mes: boto({ ico: 'llapis', titol: t.canviaLlista, dades: { 'trk-pl-nom': pl.id }, classe: 'led-m' }) +
                    (pl.tracks.length ? boto({ led: copiada ? 'verd' : '', ico: copiada ? 'fet' : 'enllac', titol: t.copiaEnllac, dades: { 'trk-pl-enllac': pl.id }, premut: copia, classe: 'led-m' + (copiada || copia ? ' encen' : '') }) : '') +
                    cor({ 'trk-pl-fav': pl.id }, Boolean(pl.fav), t) + botoMenu('llista|' + pl.id, t, 'paperera', t.opTreu),
                menu: copia ? menuCopia(pl, t) : treu ? menuLlista(pl, items, groups, t) : '',
            });
            if (open) html += '<div data-trk-mou-pl="' + esc(pl.id) + '" class="bib-dins">' + shown.map(x => filaCanco(x, t, false, pl.id)).join('') + (buida ? '<p data-fila="buida" class="llista-buida">' + esc(t.novaBuida) + '</p>' : '') + '</div>';
            return html + '</div>';
        }

        /** Les cançons que només són en aquesta llista: esborrar-la no pot deixar cap altra coixa. */
        const nomesSeves = (g, groups) => g.items.filter(x => !groups.some(y => y.playlist !== g.playlist && y.items.some(z => z.id === x.id)));
        /** Treure la llista i prou, o amb els fitxers de les cançons que no són en cap altra. */
        function menuLlista(pl, items, groups, t) {
            const seves = nomesSeves({ playlist: pl, items }, groups).length, altres = items.length - seves, queda = altres ? quants('libQueda', altres, t) : '';
            return menu(boto({ text: t.treuLlista, dades: { 'trk-lib-treu-list': pl.id }, classe: 'led-m' }) +
                (seves ? opEsborra('llista:' + pl.id, { 'trk-lib-del-list': pl.id }, quants('esbLlista', seves, t), avisEsborra(seves, t) + (queda ? ' ' + queda : ''), t) : queda ? '<p>' + esc(queda) + '</p>' : ''));
        }

        /** Totes les soltes de cop, fitxers inclosos. Si n'hi ha amb ♥, es diu abans. */
        function menuSoltes(loose, t) {
            const cors = loose.filter(x => esPreferida(x.id)).length;
            return menu(opEsborra('soltes', { 'trk-del-soltes': '1' }, quants('esbSoltes', loose.length, t), avisEsborra(loose.length, t) + (cors ? ' ' + t.esbCors.replace('{n}', cors) : ''), t));
        }

        /**
         * Eliminar una llista de Descàrregues: només el que hi faltava, i les baixades es queden a la Biblioteca, o tot, fitxers
         * inclosos. Les que també són en una altra llista no s'esborren mai.
         */
        function menuPendents(pl, t) {
            const { groups } = groupLibrary(state.library, state.playlists), g = groups.find(x => x.playlist === pl), items = g ? g.items : [];
            const seves = g ? nomesSeves(g, groups).length : 0, altres = items.length - seves, queda = altres ? quants('libQueda', altres, t) : '';
            return '<div class="bib-menu dins" role="menu">' + boto({ text: t.baixTreu, dades: { 'trk-pl-treu': pl.id }, classe: 'led-m' }) +
                (seves ? opEsborra('llista:' + pl.id, { 'trk-lib-del-list': pl.id }, t.baixTot.replace('{n}', seves), avisEsborra(seves, t), t)
                    : items.length ? boto({ text: t.treuLlista, dades: { 'trk-lib-treu-list': pl.id }, classe: 'led-m' }) : '') + (queda ? '<p>' + esc(queda) + '</p>' : '') + '</div>';
        }

        /** Una carpeta, amb les de dins una sota l'altra. Cercant, només el que lliga. */
        function targetaCarpeta(s, t, fons = 0, tot = false) {
            const buscant = Boolean(state.libFilter.trim()), hiEs = tot || !buscant || teParaules({ title: s.nom }, state.libFilter);
            const surt = x => hiEs || lliga({ id: x.id, title: x.titol, album: x.sub }, state.libFilter);
            const items = hiEs ? s.items : triaLliga(s.items, surt), dalt = !fons;
            if (buscant && !items.length && !(s.tancada && hiEs)) return '';
            const obert = !s.tancada && ((buscant && !hiEs) || esOberta(s.id)), ara = items.find(x => x.id === state.playingId || x.id === state.pausedId) || (items.length ? enFila(s).find(surt) : null);
            const atzar = dalt && barrejada && barrejada.k === s.k && barrejada.ids.includes(state.playingId || state.pausedId), clau = 'dir|' + s.k, treu = dalt && state.menu === clau, pot = carpeta.pot();
            const cap = capSeccio({ id: s.id, nom: s.nom, ico: '📁', obert, fons,
                sota: esc(s.tancada ? t.carpetaObre : quants('enllacN', items.length, t)),
                davant: s.tancada ? boto({ ico: 'carpeta', led: 'or', titol: t.carpetaObre, dades: { 'trk-carpeta': 'obre|' + s.k }, classe: 'led-m' }) : ara ? botoPlay(ara.id, { 'trk-lib-play': ara.id, 'trk-disc': '1' }, t, { classe: 'led-m' }) + botoAuto('dir|' + s.id, () => enFila(s).map(x => x.id), t) : '',
                darrere: dalt && items.length ? boto({ led: atzar ? 'or' : '', ico: 'barreja', titol: t.spPlayShuffle, dades: { 'trk-dir-atzar': s.k }, premut: Boolean(atzar), classe: 'led-m' + (atzar ? ' encen viu ple' : '') }) : '',
                mes: dalt ? (s.tancada ? '' : boto({ ico: 'llapis', titol: t.triaEdita, dades: { 'trk-dir-tria': s.k }, classe: 'led-m' })) + botoMenu(clau, t, 'paperera', t.opTreu) : '',
                menu: treu ? menu(boto({ text: t.treuBib, dades: { 'trk-dir-treu': s.k }, classe: 'led-m' }) +
                    (pot && s.items.length ? opEsborra('dir:' + s.k, { 'trk-dir-del': s.k }, quants('esbCarpeta', s.items.length, t), avisEsborra(s.items.length, t, pot === 'paperera'), t) : '')) : '' });
            if (!obert) return '<div data-fila="' + esc(s.id) + '" class="bib-sec">' + cap + '</div>';
            const seves = s.seves.filter(surt);
            return '<div data-fila="' + esc(s.id) + '" class="bib-sec oberta">' + cap + '<div class="bib-dins">' + s.dins.map(x => targetaCarpeta(x, t, fons + 1, hiEs && buscant)).join('') +
                seves.slice(0, MAX_SECCIO).map(x => filaCarpeta(x, t)).join('') + mesAvis(seves.length - MAX_SECCIO, t) + (items.length ? '' : '<p class="bib-avis">' + esc(t.carpetaCap) + '</p>') + '</div></div>';
        }

        /** Triar què se'n veu, d'una carpeta: cada cançó i cada carpeta de dins és un botó sencer, com al DJ, i la fletxa l'obre. */
        function targetaTria(t) {
            const x = state.tria, c = x && carpeta.sencera(x.k);
            if (!c) return '';
            const tot = DJSessio.arbre(c.items, c.nom || t.carpetaNom, TRIA), quantes = s => s.items.reduce((n, y) => n + (x.fora.has(y.id) ? 0 : 1), 0), son = quantes(tot);
            const classe = (n, de) => ' triable' + (n && n === de ? ' triada' : n ? ' mig' : ''), dades = (nom, id, n, de) => ' data-' + nom + '="' + esc(id) + '" title="' + esc(t.triaMarca) + '" aria-pressed="' + (n && n === de ? 'true' : n ? 'mixed' : 'false') + '"';
            const seccio = (s, fons) => {
                const n = quantes(s), obert = x.obertes.has(s.id), dalt = !fons;
                return '<div data-fila="' + esc(s.id) + '" class="bib-sec oberta">' + capSeccio({ id: s.id, nom: s.nom, ico: '📁', obert, fons, plec: 'trk-tria-plega', sota: esc(n + ' / ' + s.items.length), tria: { classe: classe(n, s.items.length), dades: dades('trk-tria-dir', s.id, n, s.items.length) },
                    mes: dalt ? boto({ text: t.cancel, dades: { 'trk-tria-no': '1' }, classe: 'led-m' }) + boto({ text: quants(!x.nova ? 'triaDesa' : son === c.items.length ? 'triaSencera' : 'triaUnes', son, t), led: 'verd', dades: { 'trk-tria-fet': '1' }, inactiu: !son, classe: 'led-m encen' }) : '' }) +
                    (obert ? '<div class="bib-dins">' + s.dins.map(y => seccio(y, fons + 1)).join('') + s.seves.slice(0, MAX_SECCIO).map(y =>
                        '<button type="button" data-fila="tria-' + esc(y.id) + '" class="bib-fila' + classe(x.fora.has(y.id) ? 0 : 1, 1) + '"' + dades('trk-tria-canco', y.id, x.fora.has(y.id) ? 0 : 1, 1) +
                        '><div><b>' + esc(nomDe(y)) + '</b><small>' + esc(y.sub) + '</small></div></button>').join('') + mesAvis(s.seves.length - MAX_SECCIO, t) + '</div>' : '') + '</div>';
            };
            return '<div data-fila="tria" class="bib bib-tria">' + seccio(tot, 0) + '</div>';
        }

        function renderPreferides(t) {
            const cans = prefs.tracks.map(x => state.library.find(y => y.id === x.dlId)).filter(Boolean);
            const llistes = state.playlists.filter(pl => pl.fav);
            if (!cans.length && !llistes.length) return '<p class="text-xs text-white/50 py-8 px-4 text-center">' + esc(t.noFavs) + '</p>';
            let html = '<div class="bib">';
            // Les cançons d'una llista només són a la Biblioteca: aquí hi ha la drecera, i no es repeteix res
            for (const pl of llistes) {
                html += '<div data-fila="' + esc(pl.id) + '" class="bib-sec"><div class="bib-cap">' + playLlista(pl, t) +
                    '<button type="button" class="bib-plega" data-trk-fav-obre="' + esc(pl.id) + '" title="' + esc(t.favObre) + '">' + (imatgeDe(pl) ? imatge(imatgeDe(pl)) : '<s>' + ICO_NOTA + '</s>') +
                    '<span><b>' + esc(pl.name) + '</b><small>' + esc(t.favObre) + ' ›</small></span></button>' +
                    barrejaLlista(pl, t) + cor({ 'trk-pl-fav': pl.id }, true, t) + '</div></div>';
            }
            if (cans.length) {
                html += '<div data-fila="' + PREFERIDES + '" class="bib-sec oberta"><div class="bib-cap obert">' + playLlista(prefs, t) +
                    '<div class="bib-plega"><s>♥</s><span><b>' + esc(t.favCancons) + '</b><small>' + esc(quants('enllacN', cans.length, t)) + '</small></span></div>' + barrejaLlista(prefs, t) + '</div>' +
                    '<div class="bib-dins">' + cans.map(x => filaCanco(x, t, true)).join('') + '</div></div>';
            }
            return html + '</div>';
        }

        /** La Biblioteca, com la llista «Cançons» del DJ: cada llista, les soltes i la carpeta, que es despleguen. */
        function renderLibrary(t) {
            const dirs = grupsCarpeta().map(g => arbreDe(g, t)), res = state.library.length === 0 && state.playlists.length === 0;
            if (res && !dirs.length && !state.tria) {
                return formNova(t) + '<p class="text-xs text-white/40 pt-8 pb-3 text-center">' + esc(t.noLibrary) + '</p>' +
                    (carpeta ? '<div class="flex justify-center pb-8">' + boto({ led: 'or', text: t.carpetaTria, titol: t.carpetaTria, dades: { 'trk-carpeta': 'tria' } }) + '</div>' : '');
            }
            const matches = x => lliga(x, state.libFilter);
            const { groups: ambCancons, loose } = groupLibrary(state.library, state.playlists);
            // Les acabades d'importar també hi són, encara que no en tinguin cap de baixada
            const groups = state.playlists.map(pl => ambCancons.find(g => g.playlist === pl) || { playlist: pl, items: [] });
            const va = mudant(state.muda);
            let html = formNova(t) + targetaTria(t);
            if (va && state.muda.estat === 'va') {
                html += '<div data-fila="muda" class="bib-muda" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + state.muda.pct + '" style="--p:' + state.muda.pct + '%"><span>' + esc(t.mudaVa.replace('{on}', state.muda.nom)) + '</span><b>' + state.muda.pct + ' %</b></div>';
            }

            html += '<div class="bib">';
            for (const { playlist: pl, items } of groups) {
                // Si el que es busca és el nom de la llista, hi surten totes
                const byName = teParaules({ title: pl.name }, state.libFilter);
                const shown = byName ? items : triaLliga(items, matches);
                if (shown.length === 0 && !byName) continue;
                const open = shown.length > 0 ? esOberta(pl.id) || !byName : pl.type === 'propia' && esOberta(pl.id);
                html += targetaLlista(pl, items, shown, open, t, groups);
            }
            const looseShown = triaLliga(ordenaSoltes(loose), matches), sola = !groups.length && !dirs.length;
            const obertes = sola || Boolean(state.libFilter.trim()) || esOberta(SOLTES);
            // Sense cap de solta no es veu fins que se n'arrossega una: és on es treuen de la llista
            if (groups.length || looseShown.length) {
                const ara = looseShown.find(x => x.id === state.playingId || x.id === state.pausedId) || looseShown[0];
                html += '<div data-fila="soltes" data-trk-cau="" class="bib-sec soltes' + (obertes ? ' oberta' : '') + (looseShown.length ? '' : ' buida') + '">' +
                    (sola ? '' : capSeccio({ id: SOLTES, nom: t.libLoose, ico: '♪', obert: obertes, sota: esc(looseShown.length ? quants('enllacN', looseShown.length, t) : t.libTreu),
                        davant: ara ? botoPlay(ara.id, { 'trk-lib-play': ara.id, 'trk-disc': '1' }, t, { classe: 'led-m' }) + botoAuto('soltes', idsDe(loose), t) : '',
                        // Cercant només se'n veuen unes quantes, i el botó va per totes
                        darrere: ara && !state.libFilter.trim() ? botoMenu('soltes', t, 'paperera', quants('esbSoltes', loose.length, t)) : '',
                        menu: ara && !state.libFilter.trim() && state.menu === 'soltes' ? menuSoltes(loose, t) : '' })) +
                    (obertes ? '<div data-trk-mou-pl="" class="bib-dins">' + looseShown.map(x => filaCanco(x, t)).join('') + '</div>' : '') + '</div>';
            }
            return html + dirs.map(s => targetaCarpeta(s, t)).join('') + '</div>';
        }

        function renderBrowse(t) {
            const br = state.browse;
            if (!br) return '';
            const node = nodeObert(), trams = br.cami ? br.cami.split('\\') : [], posa = x => esc(x.replace('{u}', br.username));
            // El camí, amb cada carpeta per tornar-hi; «@@abc» és com Soulseek amaga l'arrel, i no diu res
            const passos = [[br.username, ''], ...trams.map((x, i) => [x, trams.slice(0, i + 1).join('\\')]).filter(([x]) => !/^@@/.test(x))];
            let html = '<div data-fila="carpetes-cap" class="flex items-center gap-2 mt-2 mb-3">' +
                boto({ text: '←', titol: t.tornaCerca, dades: { 'trk-tab': 'search' }, classe: 'led-m' }) +
                '<nav class="cami min-w-0 flex-1">' + etiqueta('Soulseek', 150) + passos.map(([nom, cami], i) => (i ? '<i>›</i>' : '') +
                    (i === passos.length - 1 ? '<b>' + esc(nom) + '</b>' : '<button type="button" data-trk-ves="' + esc(cami) + '">' + esc(nom) + '</button>')).join('') + '</nav>' +
                (node && node.fitxers.length > 1 ? boto({ led: 'blau', ico: 'baixa', titol: t.baixaCarpeta + ' · ' + quants('nCanc', node.fitxers.length, t), dades: { 'trk-grab-dir': '1' }, classe: 'led-m' }) : '') + '</div>';
            if (br.error) return html + '<div class="py-8 text-center space-y-3"><p role="alert" class="text-xs text-white/70">' + posa(t.errCarpetes) + '</p>' +
                boto({ led: 'or', text: t.reprova, dades: { 'trk-browse': encodeURIComponent(br.username) + '|' + encodeURIComponent(br.marca || (br.cami ? br.cami + '\\' : '')) }, classe: 'encen' }) + '</div>';
            if (!node) return html + '<div role="status" class="text-center text-xs font-semibold text-white/80">' + ones('corre') + posa(t.carregaCarpetes) + '</div>';
            if (!node.total) return html + '<p class="text-xs text-white/50 py-8 text-center">' + esc(t.senseCarpetes) + '</p>';
            // Les carpetes que només en tenen una altra a dins s'obren d'un cop
            const salta = n => { while (!n.fitxers.length && n.dins.length === 1) n = n.dins[0]; return n; };
            html += '<div class="trk-graella flex flex-col gap-2">' + node.dins.map(d => '<button type="button" data-fila="d:' + esc(d.cami) + '" data-trk-ves="' + esc(salta(d).cami) + '" class="fila-carpeta">' +
                Botons.ICO.carpeta + '<b>' + esc(/^@@/.test(d.nom) ? salta(d).nom : d.nom) + '</b><small>' + esc(quants('nCanc', d.total, t)) + '</small></button>').join('');
            node.fitxers.slice(0, br.mostra).forEach((f, i) => {
                const x = fitxerDe(f, node), libHit = findLibraryMatchForFile(state.library, x), dl = baixadaDe(x), va = Boolean(dl && dl.state !== 'completed'), id = (libHit && libHit.id) || (dl && dl.id);
                const sona = Boolean(id && (state.playingId === id || pendingAutoPlay.has(id)));
                html += '<div data-fila="f:' + esc(x.filename) + '" class="fila-cerca ' + (br.cua ? colorCua(br.cua) : '') + (sona || x.filename === br.marca ? ' sonant' : '') + ' rounded-lg pl-3.5 pr-2.5 py-1.5 leading-tight border">' +
                    '<div data-trk-play-file="' + i + '" class="cursor-pointer text-[13px] font-semibold text-white break-words">' + esc(x.title) + '</div>' +
                    '<div class="flex items-center gap-2 mt-0.5"><div class="min-w-0 flex-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-white/45">' + (br.cua ? textCua(br.cua, t) : '') + etiquetaCanco(x) + '<span>' + esc(fmtSize(x.size)) + '</span>' +
                    (x.duration ? '<span>' + esc(fmtDur(x.duration)) + '</span>' : '') + (va ? '<span data-dl-meta="' + esc(dl.id) + '" class="text-sky-300 font-semibold">' + (dl.state === 'downloading' ? Math.round((dl.progress || 0) * 100) + '%' : esc(t[dl.state] || dl.state)) + '</span>' : '') + '</div>' +
                    '<div class="flex items-center gap-1.5 shrink-0">' + (libHit ? boto({ led: 'verd', ico: 'fet', titol: t.inLibrary, classe: 'encen led-m', inactiu: true })
                        : va ? boto({ led: 'blau', ico: 'gira', titol: t.cancel, dades: { 'trk-cancel': dl.id }, classe: 'encen carrega led-m' })
                            : boto({ led: 'blau', ico: 'baixa', titol: t.grab, dades: { 'trk-grab-file': i }, classe: 'led-m' })) +
                    botoPlay(id, { 'trk-play-file': i }, t, { espera: Boolean(dl && pendingAutoPlay.has(dl.id)), classe: 'led-m' }) + '</div></div></div>';
            });
            const queden = node.fitxers.length - br.mostra;
            return html + '</div>' + (queden > 0 ? '<div class="flex justify-center mt-3">' + boto({ text: t.mesCancons.replace('{n}', queden), dades: { 'trk-mes-fitxers': '1' } }) + '</div>' : '');
        }

        function renderCommunity(t) {
            const joined = state.rooms.joined || [];
            const active = joined.find(r => r.name === state.activeRoom) || joined[0];
            return '<div class="grid grid-cols-1 md:grid-cols-2 gap-3">' +
                '<div class="rounded-xl bg-white/[0.04] border border-white/10 p-3">' +
                '<div class="text-xs font-bold text-white/80 mb-2">' + esc(t.rooms) + '</div>' +
                '<form id="trk-room-join" class="flex gap-1.5 mb-2">' +
                '<input id="trk-room-name" placeholder="electronic" class="flex-1 bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white">' +
                '<button class="btn-led led-text led-or encen">' + esc(t.join) + '</button></form>' +
                '<div class="flex flex-wrap gap-1 mb-2">' + joined.map(r =>
                    '<button data-trk-room="' + esc(r.name) + '" class="btn-led led-text led-xs' + (active && active.name === r.name ? ' led-or encen' : '') + '">' + esc(r.name) + '</button>'
                ).join('') + '</div>' +
                (active ? '<div class="h-36 overflow-y-auto bg-black/30 rounded-lg p-2 text-[11px] space-y-1 mb-2">' +
                    (active.messages || []).map(m => '<div><span class="text-[#ffd600] font-semibold">' + esc(m.username) + ':</span> <span class="text-white/80">' + esc(m.message) + '</span></div>').join('') +
                    '</div><form id="trk-room-say" class="flex gap-1.5">' +
                    '<input id="trk-room-msg" class="flex-1 bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white">' +
                    '<button class="btn-led led-text">' + esc(t.send) + '</button></form>' : '') +
                '</div>' +
                '<div class="space-y-3">' +
                '<div class="rounded-xl bg-white/[0.04] border border-white/10 p-3">' +
                '<div class="text-xs font-bold text-white/80 mb-2">' + esc(t.wishlist) + '</div>' +
                '<form id="trk-wish-form" class="flex gap-1.5 mb-2">' +
                '<input id="trk-wish-input" placeholder="Daft Punk FLAC" class="flex-1 bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white">' +
                '<button class="btn-led led-text led-or encen">+</button></form>' +
                '<div class="flex flex-wrap gap-1">' + state.wishlist.map(q =>
                    '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 text-[11px] text-white/80">' + esc(q) +
                    '<button data-trk-wish-del="' + esc(q) + '" class="btn-led led-text led-xs led-vermell">×</button></span>'
                ).join('') + '</div></div>' +
                '<div class="rounded-xl bg-white/[0.04] border border-white/10 p-3">' +
                '<div class="text-xs font-bold text-white/80 mb-2">' + esc(t.friends) + '</div>' +
                '<form id="trk-friend-form" class="flex gap-1.5 mb-2">' +
                '<input id="trk-friend-input" placeholder="username" class="flex-1 bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white">' +
                '<button class="btn-led led-text led-or encen">+</button></form>' +
                '<div class="space-y-1">' + state.friends.map(f =>
                    '<div class="flex items-center justify-between text-[11px] text-white/75">' +
                    '<span>' + (f.status === 2 ? '🟢' : f.status === 1 ? '🟡' : '⚪') + ' ' + esc(f.username) + '</span>' +
                    '<div class="flex gap-2"><button data-trk-browse="' + esc(encodeURIComponent(f.username)) + '" class="btn-led led-text led-xs">' + esc(t.veureCarpeta.replace('{u}', f.username)) + '</button>' +
                    '<button data-trk-friend-del="' + esc(f.username) + '" class="btn-led led-text led-xs led-vermell">×</button></div></div>'
                ).join('') + '</div></div>' +
                '</div></div>';
        }

        function renderSettings(t) {
            const cfg = state.config || {};
            const unreachable = !native && (!state.config || isEngineUnreachableError(state.error));
            const engineReachable = Boolean(state.config) && !unreachable;
            const isSignup = state.authMode === 'signup' && state.status !== 'connected';
            const sharedCount = (state.engineInfo && Number(state.engineInfo.sharedFiles)) || 0;
            if (unreachable && !state.showAdvanced) {
                return '<div class="max-w-lg mx-auto space-y-3">' +
                    renderBrowserBridgeCard(t) +
                    '<button type="button" id="trk-adv-toggle" class="w-full btn-led led-text">' + esc(t.advanced) + ' ▸</button>' +
                    '</div>';
            }
            const errText = state.error ? friendlyAuthError(state.error, isSignup, t) : '';
            return '<form id="trk-settings-form" class="max-w-lg mx-auto space-y-2.5">' +
                '<div class="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2.5">' +
                '<div class="min-w-0">' + statusPill(t) +
                (state.status === 'connected' ? '<div class="text-[10px] text-emerald-200/75 mt-1 truncate">📤 ' + esc(t.sharingOk.replace('{n}', String(sharedCount))) + '</div>' : '') +
                '</div>' +
                '<button type="button" data-trk-tab="community" class="btn-led led-text led-m">' + esc(t.subCommunity) + ' →</button>' +
                '</div>' +
                (errText ? '<div class="rounded-lg bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200">' + esc(errText) + '</div>' : '') +
                '<div class="rounded-xl bg-white/[0.04] border border-white/10 p-4 space-y-3">' +
                (state.status === 'connected' ? '' :
                    '<div class="inline-flex rounded-lg bg-black/40 p-0.5 border border-white/10">' +
                    '<button type="button" data-trk-auth="login" class="btn-led led-text led-m' + (!isSignup ? ' led-or encen' : '') + '">' + esc(t.modeLogin) + '</button>' +
                    '<button type="button" data-trk-auth="signup" class="btn-led led-text led-m' + (isSignup ? ' led-or encen' : '') + '">' + esc(t.modeSignup) + '</button>' +
                    '</div>') +
                '<div><div class="text-sm font-bold text-white">' + esc(isSignup ? t.modeSignup : t.loginTitle) + '</div>' +
                '<div class="text-[11px] text-white/45 mt-0.5">' + esc(isSignup ? t.signupHint : t.loginHint) + '</div></div>' +
                '<label class="block text-[11px] text-white/60">' + esc(t.slskUser) +
                '<input id="trk-cfg-user" type="text" autocomplete="username" value="' + esc(cfg.username || '') + '" class="mt-1 w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#ffd600]/60"></label>' +
                '<label class="block text-[11px] text-white/60">' + esc(t.slskPass) +
                '<input id="trk-cfg-pass" type="password" autocomplete="' + (isSignup ? 'new-password' : 'current-password') + '" placeholder="' + (!isSignup && cfg.hasPassword ? '••••••••' : '') + '" class="mt-1 w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#ffd600]/60"></label>' +
                (isSignup ? '<label class="block text-[11px] text-white/60">' + esc(t.slskPass2) +
                '<input id="trk-cfg-pass2" type="password" autocomplete="new-password" class="mt-1 w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#ffd600]/60"></label>' : '') +
                '<div class="flex flex-wrap items-center gap-2 pt-1">' +
                '<button type="submit" id="trk-btn-login" class="btn-led led-text led-or encen">' +
                esc(state.status === 'connected' ? t.save : (isSignup ? t.signupBtn : t.connect)) + '</button>' +
                (state.status === 'connected'
                    ? '<button type="button" id="trk-btn-connect" class="btn-led led-text led-verd">' + esc(t.disconnect) + '</button>'
                    : '') +
                (cfg.downloadDir ? '<span class="text-[10px] text-white/40 ml-auto truncate max-w-[200px]" title="' + esc(cfg.downloadDir) + '">📁 ' + esc(cfg.downloadDir) + '</span>' : '') +
                '</div></div>' +
                (native ? '' : '<div class="rounded-xl bg-white/[0.03] border border-white/10 p-3 text-xs text-white/70">' +
                '<button type="button" id="trk-adv-toggle" class="w-full btn-led led-text">' +
                '<span>' + esc(t.advanced) + '</span><span>' + (state.showAdvanced || (!engineReachable && !boot) ? '▾' : '▸') + '</span></button>' +
                (state.showAdvanced || (!engineReachable && !boot)
                    ? '<div class="mt-3 space-y-2.5">' +
                    '<label class="block text-[11px] text-white/50">' + esc(t.downloadDir) +
                    '<input id="trk-cfg-dldir" type="text" value="' + esc(cfg.downloadDir || '') + '" class="mt-1 w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-xs text-white"></label>' +
                    '<label class="block text-[11px] text-white/50">' + esc(t.sharedDirs) +
                    '<textarea id="trk-cfg-shares" rows="2" class="mt-1 w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-xs text-white">' + esc((cfg.sharedDirs || []).join('\n')) + '</textarea></label>' +
                    '<label class="flex items-center gap-2 text-xs text-white/75">' +
                    '<input id="trk-cfg-fallback" type="checkbox"' + (cfg.autoFallback !== false ? ' checked' : '') + '> ' + esc(t.autoFallback) + '</label>' +
                    '<button type="button" id="trk-btn-rescan" class="btn-led led-text led-m">' + esc(t.rescan) + '</button>' +
                    '<div class="pt-2 border-t border-white/10 space-y-2">' +
                    '<label class="block text-[11px] text-white/50">' + esc(t.engineUrl) +
                    '<input id="trk-cfg-url" type="text" value="' + esc(conn.url) + '" class="mt-1 w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-xs text-white"></label>' +
                    '<label class="block text-[11px] text-white/50">' + esc(t.apiToken) +
                    '<input id="trk-cfg-token" type="password" value="' + esc(conn.token) + '" class="mt-1 w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-xs text-white"></label>' +
                    '</div></div>'
                    : '') +
                '</div>') + '</form>';
        }

        const ONES = Array.from({ length: 32 }, (_, i) => '<i style="--i:' + i + '"></i>').join('');
        const ones = classe => '<div class="ones ' + classe + '" aria-hidden="true">' + ONES + '</div>';

        /** El que hi ha darrere d'un enllaç musical: es toca i s'afegeix, o se'n busca la cançó. */
        function renderEnllac(t) {
            const e = state.enllac;
            if (!e) return '';
            if (e.error) return '<div data-fila="enllac" class="rounded-xl bg-rose-500/15 border border-rose-500/40 p-3 mb-3 text-xs text-rose-100" role="alert">' + esc(t[e.error] || e.error) + '</div>';
            if (e.carrega) return '<div data-fila="enllac" class="text-center text-xs font-semibold text-white/80 mb-3" role="status">' + ones('corre') + esc(e.tipus === 'web' ? t.webLlegint : t.enllacLlegint) + '</div>';
            if (e.tipus === 'copia') return renderCopia(e, t);
            const d = e.dades, cancons = d.tracks || [], llista = e.tipus !== 'track';
            const que = llista ? (e.tipus === 'album' ? t.etAlbum : t.etLlista) : t.etCanco;
            const nomFont = e.font || (d && d.source) || 'Spotify';
            const toFont = nomFont === 'Deezer' ? 275 : nomFont === 'Apple Music' ? 345 : nomFont === 'Bandcamp' ? 195 : nomFont === 'MusicBrainz' ? 32 : nomFont === 'Beatport' ? 150 : 141;
            const cap = '<div class="flex items-center gap-3">' +
                (d.cover ? '<img src="' + esc(d.cover) + '" alt="" class="w-16 h-16 rounded-xl object-cover shrink-0 bg-black/40 shadow-lg">' : '') +
                '<div class="min-w-0">' + etiqueta(e.tipus === 'fitxer' && !e.font ? que : que + ' ' + nomFont, toFont) + '<div class="text-base font-extrabold leading-tight text-white break-words mt-1">' + esc(d.name) + '</div>' +
                (llista ? '<div class="text-xs text-white/70 mt-0.5">' + esc(quants('enllacN', cancons.length, t) + (e.viaDeezer ? ' · ' + t.bpVia + (e.viaDeezer === true ? '' : ' (' + e.viaDeezer + ')') : '')) + '</div>' : '') + '</div></div>';
            if (!llista) return '<div data-fila="enllac" class="targeta-enllac mb-3">' + cap + '</div>';
            return '<div data-fila="enllac" data-trk-enllac-afegeix="1" class="targeta-enllac mb-3 cursor-pointer">' + cap + dinsLlista(cancons, t, '', e.tipus === 'web') + '</div>';
        }

        /** Una de Beatport que no és enlloc més: com es copia la pàgina, i els dos botons que calen. */
        function renderCopia(e, t) {
            const dits = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
            const mac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || ''), tecla = x => '<kbd class="px-1.5 py-0.5 rounded-md bg-white/15 border border-white/20 font-bold text-white">' + (mac ? '⌘ ' : 'Ctrl ') + x + '</kbd>';
            const passos = [esc(t.bpPas1), dits ? esc(t.bpDits) : esc(t.bpTecles).replace('{a}', tecla('A')).replace('{c}', tecla('C')), esc(t.bpPas3)];
            return '<div data-fila="enllac" class="targeta-enllac mb-3">' + etiqueta('Beatport', 150) +
                '<div class="text-base font-extrabold leading-tight text-white mt-1">' + esc(t.bpTitol) + '</div>' +
                '<ol class="mt-2.5 space-y-2 text-xs text-white/80 leading-relaxed">' + passos.map((x, i) => '<li class="flex gap-2"><b class="shrink-0 w-5 h-5 rounded-full bg-white/15 text-white text-center leading-5">' + (i + 1) + '</b><span>' + x + '</span></li>').join('') + '</ol>' +
                (e.avis ? '<div class="mt-2.5 text-xs font-semibold text-amber-200" role="alert">' + esc(t[e.avis]) + '</div>' : '') +
                '<div class="mt-3 grid grid-cols-2 gap-2"><a href="' + esc(e.url) + '" target="_blank" rel="noopener noreferrer" class="h-11 btn-led led-text led-blau encen">' + esc(t.bpObre) + '</a>' +
                '<button type="button" data-trk-copia-enganxa="1" class="h-11 btn-led led-text led-verd encen">' + esc(t.bpEnganxa) + '</button></div></div>';
        }

        /** De quin tipus és un resultat. */
        const etiqueta = (text, to) => '<span class="etiqueta" style="--h:' + to + '">' + esc(text) + '</span>';
        const etiquetaCanco = b => { const x = etiquetaSo(b); return etiqueta(x, b.playable === false ? 350 : x.includes('kbps') ? 48 : 190); };

        /** Les primeres cançons d'una llista, o totes (d'una web cal veure què s'hi ha trobat), i el botó que l'afegeix. */
        const dinsLlista = (cancons, t, dades = '', totes = false) =>
            '<ol class="mt-2.5 text-xs text-white/80 leading-relaxed' + (totes ? ' max-h-80 overflow-y-auto overscroll-contain' : '') + '">' + cancons.slice(0, totes ? cancons.length : MOSTRA).map(x => '<li class="truncate">' + esc(x.title) + (x.artist ? ' <span class="text-white/50">· ' + esc(x.artist) + '</span>' : '') + '</li>').join('') +
            (!totes && cancons.length > MOSTRA ? '<li class="text-white/50">' + esc(t.enllacMes.replace('{n}', cancons.length - MOSTRA)) + '</li>' : '') + '</ol>' +
            '<button type="button"' + dades + ' class="mt-3 w-full h-11 btn-led led-text led-verd encen">' + esc(t.enllacAfegeix) + '</button>';

        const POQUES = 2;                     // àlbums, llistes o carpetes que es veuen abans de demanar-los tots
        const COLOR_BLOC = { d: 330, c: 48, s: 150 };
        /** El cap d'un bloc de la cerca: sempre hi és, i tocant-lo s'obre o es plega. */
        function capBloc(k, ico, n, obert, t, portades = []) {
            return '<button type="button" data-fila="bloc-' + k + '" data-trk-bloc="' + k + '" aria-expanded="' + obert + '" class="bloc-cerca" style="--h:' + COLOR_BLOC[k] + '">' + ico +
                '<b>' + esc(t['bloc' + k.toUpperCase()]) + '</b><small>' + n + '</small>' +
                (!obert && portades.length ? '<span class="mostra">' + portades.map(x => '<img src="' + esc(x) + '" alt="">').join('') + '</span>' : '') + '<i class="fletxa">▸</i></button>';
        }
        /** S'ha escrit el nom d'un disc: discos i carpetes, oberts. Si no, plegats. Les cançons, obertes sempre; i qui mana és el que es toca. */
        const blocObert = k => (k in state.blocs ? state.blocs[k] : k === 's' || buscaDisc(state.llistes, cercada) || (k === 'd' && !state.searchGroups.length && !cercant()));

        function renderCarpetes(trobades, t) {
            if (!trobades.length) return '';
            const obert = blocObert('c'), surten = state.totesCarpetes ? trobades.slice(0, 40) : trobades.slice(0, POQUES + 1), queden = Math.min(40, trobades.length) - surten.length;
            return capBloc('c', Botons.ICO.carpeta, trobades.length, obert, t) + (!obert ? '' : '<div data-fila="cerca-carpetes" class="mb-3"><div class="trk-graella flex flex-col gap-2">' + surten.map(x => {
                const obre = 'data-trk-browse="' + esc([x.username, x.cami + '\\'].map(encodeURIComponent).join('|')) + '"';
                return '<div data-fila="dir:' + esc(x.username + '|' + x.cami) + '" class="fila-cerca ' + colorCua(x.mostra) + ' rounded-lg pl-3.5 pr-2.5 py-1.5 leading-tight border">' +
                    '<div ' + obre + ' class="cursor-pointer text-[13px] font-semibold text-white break-words">' + esc(x.titol) + '</div>' +
                    '<div class="flex items-center gap-2 mt-0.5"><div ' + obre + ' class="min-w-0 flex-1 cursor-pointer text-[10.5px] text-white/45"><div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">' +
                    etiqueta('Soulseek', 150) + etiquetaCanco(x.mostra) + (x.mostra.avgSpeed ? '<span>' + esc(fmtSpeed(x.mostra.avgSpeed)) + '</span>' : '') + '</div>' +
                    '<div class="truncate">' + textCua(x.mostra, t) + ' · ' + esc(x.username) + '</div></div>' +
                    '<div class="flex items-center gap-1.5 shrink-0">' + botoCarpetaDe(x.mostra, t) + botoBaixaCarpeta(x.mostra, t, x.fitxers.length) + '</div></div></div>';
            }).join('') + '</div>' + (queden ? '<div class="flex justify-center mt-2"><button type="button" data-trk-carpetes-totes="1" class="btn-led led-text led-xs">+' + queden + ' ' + esc(t.mesCarpetes) + '</button></div>' : '') + '</div>');
        }

        function renderLlistes(t) {
            if (!state.llistes.length || state.enllac) return '';
            const obert = blocObert('d'), cap = capBloc('d', ICO_LIB, state.llistes.length, obert, t, state.llistes.map(x => x.cover).filter(Boolean).slice(0, 4));
            if (!obert) return cap;
            const grups = [['a', 'album', t.mesAlbums], ['l', 'playlist', t.mesLlistes]].map(([g, type, mes]) => {
                const totes = state.llistes.filter(x => x.type === type), surten = state.totesLlistes.includes(g) ? totes : totes.filter((x, i) => x.clau === state.llistaOberta || i < POQUES);
                return { g, mes, surten, tots: totes.length, queden: totes.length - surten.length };
            });
            const botons = grups.filter(x => x.queden).map(x => '<button type="button" data-trk-llistes-totes="' + x.g + '" class="btn-led led-text led-xs">' + (x.queden < x.tots ? '+' : '') + x.queden + ' ' + esc(x.mes) + '</button>').join('');
            return cap + '<div data-fila="cerca-llistes" class="flex flex-col gap-2 mb-3">' + grups.flatMap(x => x.surten).map(x => {
                const oberta = state.llistaOberta === x.clau, album = x.type === 'album';
                return '<div data-fila="dz' + x.clau + '" style="--h:' + (album ? 330 : 270) + '" class="' + (oberta ? 'targeta-enllac' : 'llista-trobada') + '">' +
                    '<div data-trk-llista="' + x.clau + '" role="button" aria-expanded="' + oberta + '" class="flex items-center gap-2.5 cursor-pointer">' +
                    (x.cover ? '<img src="' + esc(x.cover) + '" alt="" class="w-11 h-11 rounded-lg object-cover shrink-0 bg-black/40">' : '') +
                    '<div class="min-w-0 flex-1"><div class="text-[13px] font-bold leading-tight text-white break-words">' + esc(x.name) + '</div>' +
                    '<div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1 text-[10.5px] text-white/60">' + etiqueta((album ? t.etAlbum : t.etLlista) + ' ' + (x.font || 'Deezer'), x.font === 'Apple Music' ? 345 : (album ? 330 : 270)) +
                    '<span>' + esc(quants('enllacN', x.total, t)) + '</span>' + (x.qui ? '<span class="truncate max-w-[9rem]">' + esc(t.deQui.replace('{qui}', x.qui)) + '</span>' : '') + '</div></div>' +
                    '<span class="text-white/60 text-xs shrink-0 px-1">' + (oberta ? '▾' : '▸') + '</span></div>' +
                    (!oberta ? '' : x.error || (x.tracks && !x.tracks.length) ? '<p class="mt-2 text-xs text-rose-200">' + esc(t.llistaNo) + '</p>'
                        : x.tracks ? dinsLlista(x.tracks, t, ' data-trk-llista-afegeix="' + x.clau + '"') : ones('corre')) + '</div>';
            }).join('') + (botons ? '<div class="flex justify-center gap-2">' + botons + '</div>' : '') + '</div>';
        }

        /**
         * Les llistes importades, a Descàrregues, amb les cançons que falten. Les
         * baixades ja són a la Biblioteca; si el fitxer desapareix del disc, tornen aquí.
         */
        /** Una fletxa que cau mentre arriba alguna cançó de la llista; si totes encara es busquen o fan cua, en ambre i més a poc a poc. */
        function baixantAra(pl, t) {
            const seus = new Set(pl.tracks.map(x => x.dlId).filter(Boolean)), arriba = state.downloads.some(d => d.state === 'downloading' && seus.has(d.id));
            const text = arriba ? t.downloading : pl.tracks.some(x => x.status === 'searching') || state.bulk.has(pl.id) ? t.searching : t.queued;
            return '<span class="baixant-ara' + (arriba ? '' : ' espera') + '" role="img" title="' + esc(text) + '" aria-label="' + esc(text) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="cau" d="M12 3v11m0 0l-4.5-4.5M12 14l4.5-4.5"/><path d="M5 19.5h14"/></svg></span>';
        }

        function renderPendents(t) {
            const pendents = llistesPendents();
            if (pendents.length === 0) return '';
            const q = state.queue;

            let html = '<div data-fila="llistes" class="flex flex-col gap-3">';
            for (const pl of pendents) {
                const isPlayingThis = sonaLlista(pl);
                const readyCount = pl.tracks.filter(esDesada).length;
                // Entre una passada i la següent espera: també es pot cancel·lar, i es diu
                const baixa = llistaEnMarxa(pl), espera = !baixa && persistents.has(pl.id);

                html += '<div data-fila="' + esc(pl.id) + '" class="rounded-xl bg-white/[0.04] border ' + (isPlayingThis ? 'border-[#ffd600]/45 shadow-[0_0_20px_rgba(255,214,0,0.08)]' : 'border-emerald-400/20') + ' overflow-hidden">' +
                    '<div class="p-3 flex items-center gap-2.5">' +
                    '<button type="button" data-trk-pl-toggle="' + esc(pl.id) + '" aria-expanded="' + (pl.expanded ? 'true' : 'false') + '" class="flex items-center gap-2.5 min-w-0 flex-1 text-left group">' +
                    (pl.cover ? '<img src="' + esc(pl.cover) + '" alt="" class="w-11 h-11 rounded-lg object-cover shrink-0 bg-black/40">' : '') +
                    '<div class="min-w-0 flex-1">' +
                    '<div class="text-sm font-bold text-white truncate">' + esc(pl.name) + '</div>' +
                    '<div class="text-[11px] text-white/50 truncate">' + esc(readyCount ? t.libOf.replace('{n}', readyCount).replace('{total}', pl.tracks.length) : pl.tracks.length + ' tracks') +
                    (espera ? ' · <span class="text-[#ffd600]">' + esc(t.llistaSola) + '</span>' : '') +
                    (isPlayingThis ? ' · <span class="text-[#ffd600] font-semibold">' + esc(t.spQueue) + ' ' + (q.cursor + 1) + '/' + q.order.length + '</span>' : '') +
                    '</div></div></button>' +
                    '<div class="flex justify-end items-center gap-2 shrink-0">' +
                    (baixa ? baixantAra(pl, t) : boto({ led: 'or', ico: 'torna', titol: t.llistaTorna, dades: { 'trk-pl-torna': pl.id }, classe: 'led-m' + (espera ? ' encen' : '') })) + (baixa || espera
                        ? boto({ led: 'ambre', text: t.cancel, dades: { 'trk-pl-cancel': pl.id }, classe: 'led-m' })
                        : boto({ led: 'vermell', text: t.treu, dades: { 'trk-menu': 'pendents|' + pl.id }, premut: state.menu === 'pendents|' + pl.id, classe: 'led-m' + (state.menu === 'pendents|' + pl.id ? ' encen' : '') })) +
                    '</div></div>' + (state.menu === 'pendents|' + pl.id && !baixa && !espera ? menuPendents(pl, t) : '');

                if (pl.expanded) {
                    html += '<div class="px-2 py-1.5 border-t border-white/10 flex flex-col gap-1">';
                    pl.tracks.forEach((tr, i) => {
                        if (esDesada(tr)) return;
                        const isCurr = Boolean(isPlayingThis && q.order[q.cursor] === i);
                        const dl = tr.dlId && state.downloads.find(d => d.id === tr.dlId);
                        const enCua = Boolean(dl && dl.state === 'queued' && !(dl.downloaded > 0));
                        const pct = Math.round((tr.progress || 0) * 100);
                        const showBar = !enCua && (tr.status === 'downloading' || (isCurr && tr.progress > 0 && tr.progress < 1)) && tr.dlId;
                        const nota = tr.status === 'cancelled' ? '<span>' + esc(t.cancelled) + '</span>' : tr.dlId && (tr.status === 'downloading' || (isCurr && tr.progress < 1))
                            ? '<span data-dl-meta="' + esc(tr.dlId) + '" class="' + (enCua ? 'text-amber-300' : 'text-sky-300') + '">' + (enCua ? esc((t.queued || 'Queued') + (dl.queuePlace ? ' #' + dl.queuePlace : '')) : pct + '%' + (tr.speed ? ' · ' + esc(fmtSpeed(tr.speed)) : '')) + '</span>'
                            : tr.status === 'searching' || (isCurr && tr._resolving) ? '<span class="text-[#ffd600]">' + esc(t.searching) + '</span>'
                            : tr.status === 'missing' ? '<span class="text-rose-300">' + esc(t.spMissing) + '</span>' : '';
                        // Sense botons: tocant la fila, sona
                        html += '<div data-fila="' + i + '" data-trk-sp-play="' + esc(pl.id) + ':' + i + '" class="cursor-pointer rounded-lg px-2.5 py-1 text-xs leading-tight transition-colors ' +
                            (isCurr ? 'bg-[#ffd600]/15 border border-[#ffd600]/45' : 'bg-white/[0.03] border border-white/5 hover:border-white/15') + '">' +
                            '<div class="flex items-center gap-2"><div class="min-w-0 flex-1">' +
                            '<div class="text-white font-medium truncate">' + esc(tr.title) + '</div>' +
                            '<div class="text-[10.5px] text-white/45 flex items-center gap-x-1 [&>*]:shrink-0">' +
                            '<span class="truncate !shrink min-w-0">' + esc(tr.artist) + '</span>' +
                            (tr.duration ? '<span>' + (tr.artist ? '· ' : '') + esc(fmtDur(tr.duration)) + '</span>' : '') +
                            (tr.badge ? '<span class="px-1 rounded bg-white/10 text-[9.5px] font-bold text-white/75">' + esc(tr.badge) + '</span>' : '') +
                            nota + '</div></div>' +
                            (isCurr || enMarxa(tr) ? boto({ led: 'ambre', text: t.cancel, dades: { 'trk-sp-cancel': pl.id + ':' + i }, classe: 'led-xs' })
                                : tr.status === 'cancelled' || tr.status === 'missing' ? boto({ led: 'vermell', text: t.treu, dades: { 'trk-sp-treu': pl.id + ':' + i }, classe: 'led-xs' }) : '') +
                            '</div>' +
                            (showBar
                                ? '<div class="mt-1 h-[3px] rounded-full bg-white/10 overflow-hidden"><div data-dl-bar="' + esc(tr.dlId) + '" class="h-full bg-sky-400 transition-all duration-200" style="width:' + Math.max(2, pct) + '%"></div></div>'
                                : '') +
                            '</div>';
                    });
                    html += '</div>';
                }
                html += '</div>';
            }
            return html + '</div>';
        }

        function render() {
            onBiblioteca();
            if (!container) return;
            if (mou) { pintaDespres = true; return; }
            const t = lang();
            let body = '';
            autos.clear();
            if (state.subTab === 'search') body = renderSearch(t);
            else if (state.subTab === 'transfers') body = renderTransfers(t);
            else if (state.subTab === 'library') body = renderLibrary(t);
            else if (state.subTab === 'favs') body = renderPreferides(t);
            else if (state.subTab === 'browse') body = renderBrowse(t);
            else if (state.subTab === 'community') body = renderCommunity(t);
            else body = renderSettings(t);

            if (onAuto && root.DJ && typeof document !== 'undefined' && document.head && !document.getElementById('dj-estil-auto')) { const s = document.createElement('style'); s.id = 'dj-estil-auto'; s.textContent = root.DJ.ESTIL_AUTO; document.head.appendChild(s); }
            posaHtml(container, '<div class="pb-14">' + renderSubNav(t) + '<div data-fila="' + state.subTab + '">' + body + '</div></div>');
            bindEvents();
            comptaAviat();
            // Cançó nova (o pestanya nova): cap a ella, si no hi ha ningú remenant la llista
            const sona = state.playingId ? state.subTab + '|' + state.playingId : '';
            if (sona !== seguida && !remenant && (!sona || vesASona())) seguida = sona;
        }

        // ---------- La llista segueix la cançó que sona ----------
        // Qui la remena mana; quan fa cinc segons que no toca res, hi torna.
        let seguida = '', remenant = null, dit = false, llisca = null;

        /** Porta a la vista la fila que sona. Diu si n'hi ha cap a la pantalla. */
        function vesASona() {
            const files = state.playingId ? [...container.querySelectorAll('.fila-sona')] : [];
            if (!files.length || !container.clientHeight || mou) return false;
            // Si surt en més d'una llista, la de la llista que s'escolta
            const pl = state.playlists.find(sonaLlista);
            const fila = (pl && files.find(f => f.parentNode && f.parentNode.dataset && f.parentNode.dataset.trkMouPl === pl.id)) || files[0];
            const f = fila.getBoundingClientRect(), c = container.getBoundingClientRect();
            if (f.top >= c.top + 8 && f.bottom <= c.bottom - 8) return true;
            const suau = !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
            marcaLlisca();
            container.scrollTo({ top: Math.max(0, container.scrollTop + f.top - c.top - (c.height - f.height) / 2), behavior: suau ? 'smooth' : 'auto' });
            return true;
        }

        /** Mentre es mou sola, els «scroll» no són de ningú. */
        function marcaLlisca() {
            clearTimeout(llisca);
            llisca = setTimeout(() => { llisca = null; }, 250);
        }

        function remena() {
            clearTimeout(remenant);
            remenant = setTimeout(() => {
                remenant = null;
                const camp = typeof document !== 'undefined' && document.activeElement;
                if (dit || mou || (camp && camp.tagName === 'INPUT' && container.contains(camp))) return remena();   // encara hi és
                vesASona();
            }, tornaEnMs);
        }

        function escoltaRemenar(el) {
            if (!el.addEventListener || el.__remena) return;
            el.__remena = true;
            const toca = avall => () => { dit = avall; clearTimeout(llisca); llisca = null; remena(); };
            const passiu = { passive: true };
            el.addEventListener('touchstart', toca(true), passiu);
            for (const e of ['touchend', 'touchcancel', 'wheel', 'mousedown', 'keydown']) el.addEventListener(e, toca(false), passiu);
            el.addEventListener('scroll', () => { if (llisca) marcaLlisca(); else remena(); }, passiu);
        }

        function bindEvents() {
            container.querySelectorAll('[data-trk-tab]').forEach(btn => {
                btn.onclick = () => {
                    state.subTab = btn.dataset.trkTab;
                    clearTimeout(remenant);
                    remenant = null;   // en entrar a la Biblioteca, de dret a la que sona
                    tabTriada = true;
                    armat.desarma();
                    if (state.subTab === 'community' && state.status === 'connected') loadCommunity();
                    render();
                };
            });

            container.querySelectorAll('[data-trk-quick]').forEach(btn => {
                btn.onclick = () => runSearch(btn.dataset.trkQuick);
            });
            container.querySelectorAll('[data-trk-clear-filter]').forEach(btn => {
                btn.onclick = () => {
                    state.filters = { format: 'all', freeSlotOnly: false, minBitrate: 0, maxBitrate: 0 };
                    loadSearchResults();
                    render();
                };
            });

            const obSuggest = container.querySelector('#trk-ob-suggest');
            if (obSuggest) obSuggest.onclick = () => {
                const inp = container.querySelector('#trk-ob-user');
                if (inp) inp.value = suggestUsername();
            };
            const obEye = container.querySelector('#trk-ob-eye');
            if (obEye) obEye.onclick = () => {
                state.showPass = !state.showPass;
                const u = container.querySelector('#trk-ob-user')?.value || '';
                const p = container.querySelector('#trk-ob-pass')?.value || '';
                const p2 = container.querySelector('#trk-ob-pass2')?.value || '';
                render();
                if (container.querySelector('#trk-ob-user')) container.querySelector('#trk-ob-user').value = u;
                if (container.querySelector('#trk-ob-pass')) container.querySelector('#trk-ob-pass').value = p;
                if (container.querySelector('#trk-ob-pass2')) container.querySelector('#trk-ob-pass2').value = p2;
            };
            const obForm = container.querySelector('#trk-onboard-form');
            if (obForm) obForm.onsubmit = async ev => {
                ev.preventDefault();
                const t = lang();
                const isSignup = state.authMode === 'signup';
                const username = container.querySelector('#trk-ob-user').value.trim();
                const password = container.querySelector('#trk-ob-pass').value;
                const p2El = container.querySelector('#trk-ob-pass2');
                const confirmPassword = p2El ? p2El.value : '';
                const vErr = validateAuthForm({
                    username,
                    password,
                    confirmPassword,
                    hasSavedPassword: Boolean(state.config && state.config.hasPassword),
                    isSignup,
                });
                if (vErr) {
                    state.error = friendlyAuthError(vErr, isSignup, t);
                    render();
                    return;
                }
                state.submittingAuth = true;
                noEntris = '';
                state.error = '';
                render();
                const patch = { username };
                if (password) patch.password = password;
                try {
                    state.config = await api('/api/config', { method: 'PUT', body: patch });
                    await api('/api/connect', { method: 'POST' });
                    state.authMode = 'login';
                    state.subTab = 'search';
                    notify('🎉 ' + t.welcomeToast);
                    await loadAll();
                } catch (e) {
                    noHaEntrat(e, isSignup);
                } finally {
                    state.submittingAuth = false;
                    render();
                }
            };

            const qClear = container.querySelector('#trk-q-clear');
            if (qClear) qClear.onclick = () => {
                netejaCerca();
                render();
                const camp = container.querySelector('#trk-q');
                if (camp && camp.focus) camp.focus();
            };
            const libFilter = container.querySelector('#trk-lib-filter');
            if (libFilter) libFilter.oninput = ev => {
                const pos = ev.target.selectionStart || 0;
                state.libFilter = ev.target.value;
                render();
                const next = container.querySelector('#trk-lib-filter');
                if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch {} }
            };
            const libClear = container.querySelector('#trk-lib-clear');
            if (libClear) libClear.onclick = () => { state.libFilter = ''; render(); };
            const camp = container.querySelector('#trk-q');
            if (camp) {
                camp.oninput = ev => escriu(ev.target.value);
                camp.onpaste = ev => {
                    const html = ev && ev.clipboardData && ev.clipboardData.getData && ev.clipboardData.getData('text/html');
                    if (html && enganxaBeatport(html)) return ev.preventDefault();
                    const enganxat = ev && ev.clipboardData && ev.clipboardData.getData && ev.clipboardData.getData('text');
                    if (enganxat && /\r|\n/.test(enganxat) && LlistaFitxer) {
                        const ll = LlistaFitxer.llegeix(enganxat, lang().etLlista);
                        if (ll && ll.tracks && ll.tracks.length >= 2) {
                            ev.preventDefault();
                            escriu(enganxat);
                        }
                    }
                };
            }
            const sf = container.querySelector('#trk-search-form');
            if (sf) sf.onsubmit = ev => {
                ev.preventDefault();
                if (camp.blur) camp.blur();   // amaga el teclat: es veuen els resultats
                return escriu(camp.value, true);
            };
            container.querySelectorAll('[data-trk-llista]').forEach(el => {
                el.onclick = () => obreLlista(el.dataset.trkLlista);
            });
            container.querySelectorAll('[data-trk-llista-afegeix]').forEach(btn => {
                btn.onclick = () => {
                    const x = state.llistes.find(y => y.clau === btn.dataset.trkLlistaAfegeix);
                    if (x && x.tracks) afegeixLlista({ ...x, url: urlCataleg(x) });
                };
            });
            container.querySelectorAll('[data-trk-llistes-totes]').forEach(btn => {
                btn.onclick = () => { state.totesLlistes += btn.dataset.trkLlistesTotes; render(); };
            });
            container.querySelectorAll('[data-trk-fitxer]').forEach(btn => {
                btn.onclick = () => triaUn('.csv,.tsv,.txt,.m3u,.m3u8,.pls,.xspf,.jspf,.json,text/*,application/json,application/xspf+xml,application/vnd.ms-excel,audio/x-mpegurl,audio/x-scpls', obreFitxer);
            });
            container.querySelectorAll('[data-trk-copia-enganxa]').forEach(btn => { btn.onclick = llegeixPortaretalls; });
            container.querySelectorAll('[data-trk-enllac-afegeix]').forEach(el => {
                el.onclick = () => { if (state.enllac && state.enllac.dades) afegeixLlista({ ...state.enllac.dades, url: state.enllac.url }); };
            });
            container.querySelectorAll('[data-trk-pl-toggle]').forEach(btn => {
                btn.onclick = () => {
                    const pl = state.playlists.find(p => p.id === btn.dataset.trkPlToggle);
                    if (pl) {
                        pl.expanded = !pl.expanded;
                        savePlaylistLocal();
                        render();
                    }
                };
            });
            container.querySelectorAll('[data-trk-lib-order]').forEach(btn => {
                btn.onclick = () => {
                    if (selectPlaylist(btn.dataset.trkLibOrder)) { startPlaylistQueue(false, -1, nomesDesades()); ambDisc = state.queue.active; }
                };
            });
            container.querySelectorAll('[data-trk-pl-stop]').forEach(btn => {
                btn.onclick = ev => {
                    ev.stopPropagation();
                    queueStop();
                };
            });
            // Sense connexió, o si ja hi són totes, no cal buscar-ne cap
            const nomesDesades = () => state.playlist.tracks.every(esDesada) || (state.status !== 'connected' && state.playlist.tracks.some(esDesada));
            const barreja = plId => {
                if (state.playlist && state.playlist.id === plId && state.queue.active) queueSetShuffle(!state.queue.shuffle);
                else if (selectPlaylist(plId)) { startPlaylistQueue(true, -1, nomesDesades()); ambDisc = state.queue.active; }
            };
            container.querySelectorAll('[data-trk-lib-shuffle]').forEach(btn => {
                btn.onclick = () => barreja(btn.dataset.trkLibShuffle);
            });
            container.querySelectorAll('[data-trk-pl-all]').forEach(btn => {
                btn.onclick = () => {
                    if (selectPlaylist(btn.dataset.trkPlAll)) downloadEntirePlaylist();
                };
            });
            container.querySelectorAll('[data-trk-sp-play]').forEach(btn => {
                btn.onclick = () => {
                    const [plId, idxStr] = btn.dataset.trkSpPlay.split(':');
                    const idx = Number(idxStr);
                    if (state.playlist && state.playlist.id === plId && state.queue.active && state.queue.order[state.queue.cursor] === idx) {
                        const id = state.queue.currentDlId;
                        if (id && state.playingId === id) pauseTrack(id);
                        else if (!id || !resumeTrack(id)) queueStop();
                        return;
                    }
                    ambDisc = false;
                    if (selectPlaylist(plId)) startPlaylistQueue(Boolean(state.queue.shuffle), idx);
                };
            });
            container.querySelectorAll('[data-trk-stop]').forEach(btn => {
                btn.onclick = ev => {
                    ev.stopPropagation();
                    stopActiveTrack(btn.dataset.trkStop || null);
                };
            });

            container.querySelectorAll('[data-trk-fmt]').forEach(btn => {
                btn.onclick = () => {
                    const f = btn.dataset.trkFmt;
                    if (f === '320') {
                        state.filters.format = 'all';
                        state.filters.maxBitrate = 0;
                        state.filters.minBitrate = state.filters.minBitrate >= 320 ? 0 : 320;
                    } else if (f === '128') {
                        state.filters.format = 'all';
                        state.filters.minBitrate = 0;
                        state.filters.maxBitrate = state.filters.maxBitrate > 0 ? 0 : 192;
                    } else {
                        state.filters.format = (f === 'lossless' && state.filters.format === 'lossless') ? 'all' : f;
                        state.filters.minBitrate = 0;
                        state.filters.maxBitrate = 0;
                    }
                    loadSearchResults();
                    render();
                };
            });

            container.querySelectorAll('[data-trk-slot]').forEach(btn => {
                btn.onclick = () => {
                    state.filters.freeSlotOnly = !state.filters.freeSlotOnly;
                    loadSearchResults();
                    render();
                };
            });

            container.querySelectorAll('[data-trk-expand]').forEach(btn => {
                btn.onclick = ev => {
                    ev.stopPropagation();
                    const k = btn.dataset.trkExpand;
                    if (state.expandedGroups.has(k)) state.expandedGroups.delete(k);
                    else state.expandedGroups.add(k);
                    render();
                };
            });

            container.querySelectorAll('[data-trk-grab]').forEach(btn => {
                btn.onclick = ev => {
                    ev.stopPropagation();
                    const g = state.searchGroups.find(x => x.key === btn.dataset.trkGrab);
                    if (g) grabTrack(g.best, g.peers, false);
                };
            });
            container.querySelectorAll('[data-trk-play-grab]').forEach(btn => {
                btn.onclick = ev => {
                    if (ev.target && ev.target.closest && ev.target.closest('[data-trk-expand]')) return;
                    const g = state.searchGroups.find(x => x.key === btn.dataset.trkPlayGrab);
                    if (g) grabTrack(g.best, g.peers, true);
                };
            });
            container.querySelectorAll('[data-trk-grab-peer]').forEach(btn => {
                btn.onclick = ev => {
                    ev.stopPropagation();
                    const [key, user] = btn.dataset.trkGrabPeer.split('|');
                    const g = state.searchGroups.find(x => x.key === key);
                    const p = g && g.peers.find(x => x.username === user);
                    if (p) grabTrack(p, g.peers, false);
                };
            });
            container.querySelectorAll('[data-trk-play-peer]').forEach(btn => {
                btn.onclick = ev => {
                    ev.stopPropagation();
                    const [key, user] = btn.dataset.trkPlayPeer.split('|');
                    const g = state.searchGroups.find(x => x.key === key);
                    const p = g && g.peers.find(x => x.username === user);
                    if (p) grabTrack(p, g.peers, true);
                };
            });
            container.querySelectorAll('[data-trk-browse]').forEach(btn => {
                btn.onclick = ev => {
                    if (ev && ev.stopPropagation) ev.stopPropagation();
                    const [usuari, fitxer = ''] = btn.dataset.trkBrowse.split('|').map(decodeURIComponent);
                    return openBrowse(usuari, carpetaDe(fitxer), fitxer);
                };
            });
            container.querySelectorAll('[data-trk-dir]').forEach(btn => {
                btn.onclick = ev => {
                    if (ev && ev.stopPropagation) ev.stopPropagation();
                    return baixaCarpetaDe(...btn.dataset.trkDir.split('|').map(decodeURIComponent));
                };
            });
            container.querySelectorAll('[data-trk-bloc]').forEach(btn => {
                btn.onclick = () => { state.blocs[btn.dataset.trkBloc] = btn.getAttribute('aria-expanded') !== 'true'; render(); };
            });
            container.querySelectorAll('[data-trk-carpetes-totes]').forEach(btn => { btn.onclick = () => { state.totesCarpetes = true; render(); }; });
            container.querySelectorAll('[data-trk-stream]').forEach(btn => {
                btn.onclick = () => {
                    toggleItem(state.downloads.find(x => x.id === btn.dataset.trkStream));
                };
            });
            container.querySelectorAll('[data-trk-retry]').forEach(btn => {
                btn.onclick = async () => {
                    await api('/api/downloads/' + btn.dataset.trkRetry + '/retry', { method: 'POST' }).catch(e => notify(e.message));
                };
            });
            // Van dins d'una fila que també es toca: que no soni
            const clic = (attr, fes) => container.querySelectorAll('[' + attr + ']').forEach(btn => {
                btn.onclick = ev => { ev.stopPropagation(); return fes(btn.getAttribute(attr)); };
            });
            const canco = (k, fes) => {
                const [plId, i] = k.split(':'), pl = state.playlists.find(x => x.id === plId);
                if (pl && pl.tracks[i]) fes(pl, [pl.tracks[i]]);
            };
            const llista = (id, fes) => { const pl = state.playlists.find(x => x.id === id); if (pl) fes(pl); };
            clic('data-trk-cancel', id => {
                for (const pl of state.playlists) {
                    const seva = pl.tracks.filter(x => x.dlId === id && !esDesada(x));
                    if (seva.length) return cancelaCancons(pl, seva);
                }
                return cancelaBaixada(id);
            });
            clic('data-trk-dl-treu', id => {
                cancelades.delete(id);
                state.downloads = state.downloads.filter(d => d.id !== id);
                render();
                return oblida(id);
            });
            clic('data-trk-sp-cancel', k => canco(k, cancelaCancons));
            clic('data-trk-sp-treu', k => canco(k, treuCancons));
            clic('data-trk-pl-cancel', id => llista(id, cancelaLlista));
            clic('data-trk-pl-torna', id => llista(id, pl => { downloadEntirePlaylist(pl); }));
            // Les baixades es queden a la Biblioteca: només es treu el que faltava
            clic('data-trk-pl-treu', id => { state.menu = ''; llista(id, pl => treuCancons(pl, pl.tracks.filter(x => !esDesada(x)))); });
            container.querySelectorAll('[data-trk-auto]').forEach(btn => {
                btn.onclick = () => { const f = autos.get(btn.dataset.trkAuto); if (f) { const { ids, primera } = f(); onAuto(ids, primera); } };
            });
            container.querySelectorAll('[data-trk-lib-play]').forEach(btn => {
                btn.onclick = () => {
                    ambDisc = Boolean(btn.dataset.trkDisc);
                    toggleItem(troba(btn.dataset.trkLibPlay), aVista());
                };
            });
            // En obrir l'app, aquesta pàgina també s'hi connecta sense haver-la de recarregar
            container.querySelectorAll('[data-trk-app="obre-mac"]').forEach(a => {
                a.onclick = () => {
                    for (const s of [3, 6, 10, 15]) setTimeout(() => { if (!state.config) loadAll(); }, s * 1000);
                };
            });
            container.querySelectorAll('[data-trk-pausa]').forEach(btn => {
                btn.onclick = ev => { ev.stopPropagation(); pauseTrack(btn.dataset.trkPausa); };
            });
            container.querySelectorAll('[data-trk-cont]').forEach(btn => {
                btn.onclick = ev => {
                    ev.stopPropagation();
                    const id = btn.dataset.trkCont;
                    toggleItem(troba(id), aVista());
                };
            });
            container.querySelectorAll('[data-trk-lib-del]').forEach(btn => {
                btn.onclick = () => {
                    const id = btn.dataset.trkLibDel;
                    if (armat.toca('can:' + id)) { state.menu = ''; return deleteFromLibrary([id]); }
                };
            });
            container.querySelectorAll('[data-trk-fav]').forEach(btn => {
                btn.onclick = () => commutaPreferida({ stationuuid: btn.dataset.trkFav });
            });
            container.querySelectorAll('[data-trk-fav-obre]').forEach(btn => {
                btn.onclick = () => {
                    const id = btn.dataset.trkFavObre;
                    obreSeccio(id, true);
                    state.libFilter = '';
                    state.subTab = 'library';
                    render();
                    const targeta = [...(container.querySelectorAll('[data-trk-cau]') || [])].find(x => x.dataset.trkCau === id);
                    if (targeta && targeta.scrollIntoView) targeta.scrollIntoView({ block: 'start' });
                };
            });
            container.querySelectorAll('[data-trk-pl-fav]').forEach(btn => {
                btn.onclick = () => {
                    const pl = state.playlists.find(x => x.id === btn.dataset.trkPlFav);
                    if (!pl) return;
                    pl.fav = !pl.fav;
                    savePlaylistLocal();
                    render();
                };
            });
            container.querySelectorAll('[data-trk-lib-toggle]').forEach(btn => {
                btn.onclick = () => {
                    const id = btn.dataset.trkLibToggle, g = grupsCarpeta().find(x => x.arrel === id);
                    if (g && g.tancada) return obreCarpeta('obre', g.k);
                    obreSeccio(id);
                    render();
                };
            });
            clic('data-trk-pl-enllac', id => { obreMenu('copia|' + id); });
            const delMenu = fes => id => { state.menu = ''; render(); return llista(id, fes); };
            clic('data-trk-pl-url', delMenu(copiaEnllac));
            clic('data-trk-pl-csv', delMenu(exportaCsv));
            clic('data-trk-menu', obreMenu);
            clic('data-trk-titol', clau => { const id = clau.slice(clau.startsWith('dirc|') ? 5 : clau.indexOf('|', 6) + 1), x = troba(id); state.menu = ''; state.titol = x && { clau, id, nom: nomDe(x) }; render(); enfoca('#trk-can-nom', true); });
            clic('data-trk-lib-treu', x => { const i = x.indexOf('|'); state.menu = ''; mouCanco(x.slice(0, i), x.slice(i + 1), null, null); });
            clic('data-trk-muda', mouBiblioteca);
            clic('data-trk-carpeta', x => obreCarpeta(...x.split('|')));
            clic('data-trk-dir-atzar', barrejaCarpeta);
            clic('data-trk-dir-tria', k => triaDe(k));
            clic('data-trk-dir-treu', k => treuCarpeta(k));
            clic('data-trk-dir-del', k => { if (armat.toca('dir:' + k)) return treuCarpeta(k, true); });
            clic('data-trk-dir-treu-canco', treuCancoCarpeta);
            clic('data-trk-dir-del-canco', id => { if (armat.toca('can:' + id)) { state.menu = ''; return esborraDeCarpeta((grupsCarpeta().find(g => g.items.some(x => x.id === id)) || {}).k, [id]).then(render); } });
            clic('data-trk-tria-canco', id => marcaTria([id]));
            clic('data-trk-tria-dir', id => {
                const c = carpeta.sencera(state.tria.k), busca = s => (s.id === id ? s : s.dins.map(busca).find(Boolean));
                marcaTria(busca(DJSessio.arbre(c.items, '', TRIA)).items.map(x => x.id));
            });
            clic('data-trk-tria-plega', id => { const o = state.tria.obertes; if (!o.delete(id)) o.add(id); render(); });
            clic('data-trk-tria-no', () => acabaTria(false));
            clic('data-trk-tria-fet', () => acabaTria(true));
            clic('data-trk-nova', () => { state.nova = state.nova ? null : { nom: '', cover: '' }; render(); enfoca('#trk-nova-nom'); });
            clic('data-trk-nova-crea', creaLlista);
            clic('data-trk-pl-nom', id => llista(id, pl => { state.edita = { id, nom: pl.name }; render(); enfoca('#trk-pl-nom', true); }));
            clic('data-trk-pl-foto', triaFoto);
            // Que en tocar la imatge el nom no perdi el focus: es tancaria l'edició
            container.querySelectorAll('[data-trk-pl-foto]').forEach(btn => { btn.onmousedown = ev => ev.preventDefault(); });
            const escriuNom = (sel, desa, acaba, deixaHo) => {
                const c = container.querySelector(sel);
                if (!c) return null;
                c.oninput = () => desa(c.value);
                c.onkeydown = ev => { if (ev.isComposing) return; if (ev.key === 'Enter') { ev.preventDefault(); acaba(); } else if (ev.key === 'Escape') deixaHo(); };
                return c;
            };
            escriuNom('#trk-nova-nom', v => { if (state.nova) state.nova.nom = v; }, creaLlista, () => { state.nova = null; render(); });
            const nomObert = escriuNom('#trk-pl-nom', v => { if (state.edita) state.edita.nom = v; }, () => acabaNom(true), () => acabaNom(false));
            if (nomObert) nomObert.onblur = () => acabaNom(true);
            const acabaTitol = val => { const x = state.titol; if (!x) return; state.titol = null; if (val) posaTitol(x.id, x.nom); scheduleRender(); };
            const titolObert = escriuNom('#trk-can-nom', v => { if (state.titol) state.titol.nom = v; }, () => acabaTitol(true), () => acabaTitol(false));
            if (titolObert) titolObert.onblur = () => acabaTitol(true);
            /** Treu la llista. Les cançons s'hi queden, soltes, si no es demana d'esborrar-ne els fitxers. */
            const treuLlista = async (plId, ambFitxers) => {
                const { groups } = groupLibrary(state.library, state.playlists), g = groups.find(x => x.playlist.id === plId), seves = g ? nomesSeves(g, groups).map(x => x.id) : [];
                state.menu = '';
                state.bulk.delete(plId);
                // El que encara estava baixant tampoc no ha d'arribar
                for (const x of (state.playlists.find(q => q.id === plId) || { tracks: [] }).tracks) {
                    if (!esDesada(x)) { x.status = 'cancelled'; deixa(x); }
                }
                if (!ambFitxers) return removePlaylist(plId);
                if (seves.length) await deleteFromLibrary(seves);
                // Si alguna no s'ha pogut esborrar, la llista es queda amb ella
                if (!state.library.some(x => seves.includes(x.id))) removePlaylist(plId);
            };
            clic('data-trk-del-soltes', async () => {
                if (!armat.toca('soltes')) return;
                state.menu = '';
                const soltes = () => groupLibrary(state.library, state.playlists).loose.map(x => x.id), eren = new Set(soltes());
                // En un altre navegador poden haver entrat en una llista: llavors ja no ho són
                await comparteix(true);
                return deleteFromLibrary(soltes().filter(id => eren.has(id)));
            });
            clic('data-trk-lib-treu-list', id => treuLlista(id, false));
            clic('data-trk-lib-del-list', id => { if (armat.toca('llista:' + id)) return treuLlista(id, true); });
            const fitxerObert = i => { const node = nodeObert(), f = node && node.fitxers[Number(i)]; return f && fitxerDe(f, node); };
            clic('data-trk-grab-file', i => grabTrack(fitxerObert(i)));
            clic('data-trk-play-file', i => grabTrack(fitxerObert(i), [], true));
            clic('data-trk-grab-dir', baixaCarpeta);
            clic('data-trk-ves', vesACarpeta);
            clic('data-trk-mes-fitxers', () => { state.browse.mostra += MOSTRA_CARPETA; render(); });

            // Community forms
            const rj = container.querySelector('#trk-room-join');
            if (rj) rj.onsubmit = async ev => {
                ev.preventDefault();
                const room = container.querySelector('#trk-room-name').value.trim();
                if (!room) return;
                await api('/api/rooms/' + encodeURIComponent(room) + '/join', { method: 'POST' }).catch(e => notify(e.message));
                state.activeRoom = room;
                setTimeout(loadCommunity, 500);
            };
            container.querySelectorAll('[data-trk-room]').forEach(btn => {
                btn.onclick = () => { state.activeRoom = btn.dataset.trkRoom; render(); };
            });
            const rs = container.querySelector('#trk-room-say');
            if (rs) rs.onsubmit = async ev => {
                ev.preventDefault();
                const msg = container.querySelector('#trk-room-msg').value.trim();
                if (!msg || !state.activeRoom) return;
                await api('/api/rooms/' + encodeURIComponent(state.activeRoom) + '/messages', { method: 'POST', body: { message: msg } }).catch(e => notify(e.message));
                container.querySelector('#trk-room-msg').value = '';
            };
            const wf = container.querySelector('#trk-wish-form');
            if (wf) wf.onsubmit = async ev => {
                ev.preventDefault();
                const q = container.querySelector('#trk-wish-input').value.trim();
                if (!q) return;
                const res = await api('/api/wishlist', { method: 'POST', body: { query: q } }).catch(e => notify(e.message));
                if (res && res.wishlist) { state.wishlist = res.wishlist; render(); }
            };
            container.querySelectorAll('[data-trk-wish-add]').forEach(btn => {
                btn.onclick = async () => {
                    const res = await api('/api/wishlist', { method: 'POST', body: { query: btn.dataset.trkWishAdd } }).catch(e => notify(e.message));
                    if (res && res.wishlist) { state.wishlist = res.wishlist; notify('+ Wishlist'); }
                };
            });
            container.querySelectorAll('[data-trk-wish-del]').forEach(btn => {
                btn.onclick = async () => {
                    const res = await api('/api/wishlist', { method: 'DELETE', body: { query: btn.dataset.trkWishDel } }).catch(e => notify(e.message));
                    if (res && res.wishlist) { state.wishlist = res.wishlist; render(); }
                };
            });
            const ff = container.querySelector('#trk-friend-form');
            if (ff) ff.onsubmit = async ev => {
                ev.preventDefault();
                const u = container.querySelector('#trk-friend-input').value.trim();
                if (!u) return;
                await api('/api/friends', { method: 'POST', body: { username: u } }).catch(e => notify(e.message));
                loadCommunity();
            };
            container.querySelectorAll('[data-trk-friend-del]').forEach(btn => {
                btn.onclick = async () => {
                    await api('/api/friends/' + encodeURIComponent(btn.dataset.trkFriendDel), { method: 'DELETE' }).catch(() => {});
                    loadCommunity();
                };
            });

            const advToggle = container.querySelector('#trk-adv-toggle');
            if (advToggle) advToggle.onclick = () => {
                state.showAdvanced = !state.showAdvanced;
                render();
            };

            container.querySelectorAll('[data-trk-auth]').forEach(btn => {
                btn.onclick = () => {
                    state.authMode = btn.dataset.trkAuth === 'signup' ? 'signup' : 'login';
                    state.error = '';
                    render();
                };
            });

            const shareMusicBtn = container.querySelector('#trk-share-music');
            if (shareMusicBtn) shareMusicBtn.onclick = async () => {
                try {
                    const st = await api('/api/shares/add-music', { method: 'POST' });
                    notify('📤 ' + st.files + ' files / ' + st.folders + ' folders');
                    await loadAll();
                } catch (e) { notify(e.message); }
            };

            // Settings form (single-click save + connect / create account!)
            const cfgForm = container.querySelector('#trk-settings-form');
            if (cfgForm) cfgForm.onsubmit = async ev => {
                ev.preventDefault();
                const t = lang();
                const isSignup = state.authMode === 'signup' && state.status !== 'connected';
                const username = container.querySelector('#trk-cfg-user').value.trim();
                const pass = container.querySelector('#trk-cfg-pass').value;
                const pass2El = container.querySelector('#trk-cfg-pass2');
                const confirmPassword = pass2El ? pass2El.value : '';

                const vErr = validateAuthForm({
                    username,
                    password: pass,
                    confirmPassword,
                    hasSavedPassword: Boolean(state.config && state.config.hasPassword),
                    isSignup,
                });
                if (vErr) {
                    state.error = friendlyAuthError(vErr, isSignup, t);
                    render();
                    return;
                }

                const urlEl = container.querySelector('#trk-cfg-url');
                const tokEl = container.querySelector('#trk-cfg-token');
                if (urlEl && urlEl.value.trim()) conn.url = urlEl.value.trim();
                if (tokEl && tokEl.value.trim()) conn.token = tokEl.value.trim();
                saveConn();
                const fbEl = container.querySelector('#trk-cfg-fallback');
                const patch = {
                    username,
                    autoFallback: fbEl ? fbEl.checked : true,
                };
                const dlEl = container.querySelector('#trk-cfg-dldir');
                if (dlEl && dlEl.value.trim()) patch.downloadDir = dlEl.value.trim();
                const shEl = container.querySelector('#trk-cfg-shares');
                if (shEl) patch.sharedDirs = shEl.value.split('\n').map(s => s.trim()).filter(Boolean);
                if (pass) patch.password = pass;
                try {
                    state.error = '';
                    state.config = await api('/api/config', { method: 'PUT', body: patch });
                    if (state.status !== 'connected') {
                        noEntris = '';
                        await api('/api/connect', { method: 'POST' });
                        state.authMode = 'login';
                        state.subTab = 'search';
                    }
                    notify('✓');
                    await loadAll();
                } catch (e) {
                    state.error = friendlyAuthError(e.message, isSignup, t);
                    render();
                }
            };
            const btnConn = container.querySelector('#trk-btn-connect');
            if (btnConn) btnConn.onclick = async () => {
                try {
                    noEntris = state.status === 'connected' ? 'usuari' : '';
                    if (state.status === 'connected') await api('/api/disconnect', { method: 'POST' });
                    else await api('/api/connect', { method: 'POST' });
                    loadAll();
                } catch (e) {
                    state.error = e.message;
                    render();
                }
            };
            const btnRescan = container.querySelector('#trk-btn-rescan');
            if (btnRescan) btnRescan.onclick = async () => {
                try {
                    const st = await api('/api/shares/rescan', { method: 'POST' });
                    notify(st.files + ' files / ' + st.folders + ' folders');
                } catch (e) { notify(e.message); }
            };
        }

        /** El menú de copiar es tanca tocant a qualsevol altre lloc, o amb Escape. */
        function escoltaMenu(el) {
            if (typeof document === 'undefined' || !document.addEventListener || el.__menu) return;
            el.__menu = true;
            const tanca = () => { if (state.menu) { state.menu = ''; render(); } };
            document.addEventListener('click', ev => { if (!ev.target.closest || !ev.target.closest('.bib-menu, [data-trk-pl-enllac], [data-trk-menu]')) tanca(); });
            document.addEventListener('keydown', ev => { if (ev.key === 'Escape') tanca(); });
        }

        function mount(el) {
            container = el;
            escoltaMenu(el);
            vigilaCarpetes();
            escoltaArrossega(el);
            escoltaRemenar(el);
            if (el.addEventListener) el.addEventListener('scroll', comptaAviat, { passive: true });
            render();
            loadAll();
        }

        return { mount, render, loadAll, hiHaDesades, perDJ, onTrackEnded, onTrackError, onPlaybackState, queuePrev, queueNext, queueStop, queueSetShuffle, saltaCua, playDeBaix, mouCanco, esPreferida, commutaPreferida, estatFitxer, text: k => lang()[k] };
    }

    const Tracks = {
        esc,
        normalizeBaseUrl,
        streamUrlWithToken,
        wsUrlFromBase,
        extractPairingParams,
        validateAuthForm,
        friendlyAuthError,
        suggestUsername,
        llegeixEnllac,
        nomBeatport,
        triaBeatport,
        topBeatport,
        triaTop100,
        buildQueueOrder,
        streamStartThreshold,
        findLibraryMatchForFile,
        findLibraryMatch,
        teParaules,
        senseVersio,
        normalitzaCerca,
        analitzaCerca,
        fusionaGrupsCerca,
        ordenaGrupsCerca,
        quantLliga,
        senseAfegits,
        netejaSoulseek,
        consultesSoulseek,
        groupLibrary,
        bridgeButtons,
        pickFreshCandidate,
        fmtSize,
        fmtSpeed,
        fmtDur,
        formatBadge,
        etiquetaSo,
        nomesSoulseek,
        arbreCarpetes,
        triaCarpetes,
        nomCarpeta,
        buscaDisc,
        triaPortada,
        triaPortadaItunes,
        triaAlbumsItunes,
        netejaTitolVideo,
        portadaDesada,
        tr,
        createUI,
    };

    root.Tracks = Tracks;
    if (typeof module !== 'undefined' && module.exports) module.exports = Tracks;
})(typeof window !== 'undefined' ? window : globalThis);
