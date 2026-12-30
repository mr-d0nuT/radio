/*
 * LLISTA D'UNA WEB — les cançons que hi ha en una pàgina qualsevol, per a la lupa de Spotyseek
 *
 * Del text de la pàgina se'n treuen parelles d'artista i títol, de sis maneres: les dades que la mateixa web posa
 * per als cercadors, les que porta per pintar-se, les taules, les files on l'artista i el títol estan marcats, i les
 * línies «Artista - Títol». Guanya la que en troba més i més segures. La pàgina no s'executa ni es pinta mai.
 */
(function (root) {
    'use strict';

    const Fitxer = root.LlistaFitxer || (typeof require !== 'undefined' ? require('./llista-fitxer.js') : null);
    const { net, pla, segons, tema } = Fitxer.eines;
    // Les lletres amb nom: `&oacute;`, `&Ntilde;`, `&ndash;`…
    const MARQUES = { acute: '\u0301', grave: '\u0300', circ: '\u0302', uml: '\u0308', tilde: '\u0303', cedil: '\u0327', ring: '\u030a', caron: '\u030c' };
    const SIGNES = { ndash: '–', mdash: '—', nbsp: ' ', laquo: '«', raquo: '»', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', middot: '·', bull: '•', sdot: '·', szlig: 'ß', aelig: 'æ', AElig: 'Æ', oslash: 'ø', Oslash: 'Ø', oelig: 'œ', iquest: '¿', iexcl: '¡', deg: '°', times: '×', dagger: '†', ordf: 'ª', ordm: 'º' };
    const desescapaXml = s => { s = String(s || ''); return s.includes('&') ? Fitxer.eines.desescapaXml(s.replace(/&([a-z])(acute|grave|circ|uml|tilde|cedil|ring|caron);/gi, (_, l, m) => (l + MARQUES[m.toLowerCase()]).normalize('NFC')).replace(/&([a-z]+);/gi, (x, n) => SIGNES[n] || x)) : s; };
    const MAX = 500, MIDA = 5e6, FONS = 150;

    // ---------- La pàgina, en un arbre ----------
    const BUITS = /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/;
    const TROS = /<!--[\s\S]*?(?:-->|$)|<(script|style|noscript|template|svg|textarea|iframe)\b([^>]*)>([\s\S]*?)(?:<\/\1\s*>|$)|<(\/?)([a-z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+|<)/gi;
    const TANCA = { li: /^(ul|ol|menu)$/, tr: /^(table|tbody|thead|tfoot)$/, td: /^(tr|table)$/, th: /^(tr|table)$/, dt: /^dl$/, dd: /^dl$/, p: /^(div|section|article|li|td|body)$/, option: /^select$/ };
    const BLOC = /^(address|article|aside|blockquote|body|br|dd|div|dl|dt|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|table|tbody|td|tfoot|th|thead|tr|ul|html)$/;
    const FORA = /^(nav|footer|head|sup|select)$/;

    function arbre(html) {
        const arrel = { tag: 'html', at: '', fills: [], pare: null, fons: 0 }, dades = [];
        let on = arrel, s = String(html || '').slice(0, MIDA);
        // Una etiqueta que no s'acaba mai no és cap etiqueta
        const fi = s.lastIndexOf('>') + 1;
        s = s.slice(0, fi) + s.slice(fi).replace(/<[\s\S]*/, '');
        for (const m of s.matchAll(TROS)) {
            if (m[1]) { if (/^script$/i.test(m[1]) && /json|__NEXT_DATA__/i.test(m[2])) dades.push(m[3]); continue; }
            if (m[7]) { on.fills.push(m[7]); continue; }
            if (!m[5]) continue;
            const tag = m[5].toLowerCase();
            if (m[4]) {
                let n = on;
                while (n && n.tag !== tag) n = n.pare;
                if (n && n.pare) on = n.pare;
                continue;
            }
            if (TANCA[tag]) for (let n = on; n && n.pare && !TANCA[tag].test(n.tag); n = n.pare) if (n.tag === tag || (tag[0] === 't' && /^t[dh]$/.test(n.tag))) { on = n.pare; if (tag !== 'tr') break; }
            const nou = { tag, at: m[6] || '', fills: [], pare: on, fons: on.fons + 1 };
            on.fills.push(nou);
            if (!BUITS.test(tag) && !/\/$/.test(nou.at) && nou.fons < FONS) on = nou;
        }
        return { arrel, dades };
    }

    const atribut = (n, nom) => { const m = new RegExp('(?:^|\\s)' + nom + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s"\'>]+))', 'i').exec(n.at); return m ? net(desescapaXml(m[1] ?? m[2] ?? m[3])) : ''; };
    /** Tots els de dins, en l'ordre de la pàgina. */
    function* tots(n) {
        const pila = [[n, 0]];
        while (pila.length) {
            const dalt = pila[pila.length - 1], f = dalt[0].fills[dalt[1]++];
            if (f === undefined) pila.pop(); else if (typeof f !== 'string') { yield f; pila.push([f, 0]); }
        }
    }
    function text(n) {
        let s = '';
        const va = x => { for (const f of x.fills) if (typeof f === 'string') s += f; else if (!FORA.test(f.tag)) { if (BLOC.test(f.tag)) s += ' '; va(f); if (BLOC.test(f.tag)) s += ' '; } };
        va(n);
        return net(desescapaXml(s));
    }
    const senseCometes = s => { const x = s.replace(/\s*[†‡*§♦]+$/, ''), m = /^["'«“”‘„](.+)["'»”’“]$/.exec(x); return m ? net(m[1]) : x; };
    const absoluta = (u, base) => { if (!u) return ''; try { const x = new URL(u, base); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };

    // ---------- 1 i 2. Les dades que porta la pàgina ----------
    const nomDe = v => net(desescapaXml(typeof v === 'string' ? v : Array.isArray(v) ? v.map(nomDe).filter(Boolean).join(', ') : v && typeof v === 'object' ? nomDe(v.name || v.artist_name || v.artistName || v.title || (v.artist !== v ? v.artist : '') || '') : ''));
    const fotoDe = (v, base) => { const x = Array.isArray(v) ? v[v.length - 1] : v; return typeof x === 'string' ? (/^(https:|\/)/.test(x) && /\.(jpe?g|png|webp|avif)|image|cover|img/i.test(x) ? absoluta(x, base) : '') : x && typeof x === 'object' ? fotoDe(x.url || x.uri || x.src || x.contentUrl || '', base) : ''; };
    function temps(v) {
        const m = /^P(?:T|0D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)(?:\.\d+)?S)?$/i.exec(String(v || ''));
        const n = m ? (m[1] || 0) * 3600 + (m[2] || 0) * 60 + Number(m[3] || 0) : segons(v);
        return n > 20 && n < 36000 ? n : 0;
    }

    function deDada(o, artista, base) {
        for (const k of ['item', 'track', 'song', 'recording', 'node']) if (o && o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) return deDada(o[k], artista, base) || deDada({ ...o, [k]: null }, artista, base);
        if (!o || typeof o !== 'object' || /album|person|group|event|product|breadcrumb|article/i.test(String(o['@type'] || o.type || ''))) return null;
        const titol = nomDe([o.title, o.trackName, o.track_name, o.songTitle, o.song_title, o.trackTitle, o.track_title, typeof o.song === 'string' ? o.song : '', typeof o.track === 'string' ? o.track : '', o.name].find(x => typeof x === 'string' && x.trim()));
        const qui = nomDe(o.byArtist || o.artists || o.artist || o.artistName || o.artist_name || o.artistNames || o.performer || o.performers || o.trackArtist || o.interpret || '') || artista;
        if (!titol || !qui || titol.length > 200 || qui.length > 200) return null;
        const versio = net(o.mix_name || o.mixName || o.version || ''), t = versio && !pla(titol).includes(pla(versio)) && !/^original( mix)?$/i.test(versio) && versio.length < 60 ? titol + ' (' + versio + ')' : titol;
        const cover = fotoDe(o.image || o.cover || o.artwork || o.artworkUrl || o.coverUrl || o.thumbnail || o.images || '', base);
        return { ...tema(t, qui, temps(o.duration || o.durationMs || o.duration_ms || o.length || 0)), ...(cover ? { cover } : {}) };
    }

    function deJson(dades, base) {
        const surt = [];
        for (const cru of dades) {
            let d;
            try { d = JSON.parse(cru.replace(/^\s*<!--|-->\s*$/g, '')); } catch { continue; }
            const ld = /schema\.org/i.test(cru.slice(0, 400));
            let passos = 0;
            const va = (x, artista, fons) => {
                if (!x || typeof x !== 'object' || fons > 30 || ++passos > 200000) return;
                if (Array.isArray(x)) {
                    const ts = x.map(y => deDada(y, artista, base)).filter(Boolean);
                    if (ts.length > 1 && ts.length >= x.length * .6) surt.push({ tracks: ts, pes: ld ? 1.6 : 1.2 });
                    for (const y of x) va(y, artista, fons + 1);
                } else {
                    const seu = nomDe(x.byArtist || '') || artista;
                    for (const k in x) va(x[k], seu, fons + 1);
                }
            };
            va(d, '', 0);
        }
        return surt;
    }

    /** Les marques `itemprop` dels cercadors. */
    function deMarques(nodes) {
        const seus = nodes.filter(n => /MusicRecording/i.test(atribut(n, 'itemtype')) || /^tracks?$/.test(atribut(n, 'itemprop')));
        const valor = (n, p) => { for (const f of tots(n)) if (atribut(f, 'itemprop') === p) { const v = atribut(f, 'content') || text(f); if (v) return v; } return ''; };
        const ts = seus.map(n => {
            const qui = valor(n, 'byArtist'), nom = valor(n, 'name');
            if (!nom) return null;
            const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(nom);
            return m && (!qui || pla(m[1]) === pla(qui)) ? tema(m[2], m[1], temps(valor(n, 'duration'))) : qui ? tema(nom, qui, temps(valor(n, 'duration'))) : null;
        }).filter(Boolean);
        return ts.length > 1 ? [{ tracks: ts, pes: 1.6 }] : [];
    }

    // ---------- 3. Les taules ----------
    const ES_ARTISTA = /\b(artists?|artista|artistas|artiste|artistes|interprete?s?|performers?|singers?|band|cantante|grup|grupo)\b/, ES_TITOL = /\b(songs?|title|track|tracks|track ?name|titol|titulo|titre|titolo|titel|canco|cancion|canciones|cancons|tema|chanson|lied|single|sencillo|name)\b/;
    /** De qui és el disc d'aquesta pàgina: «Studio album by …», «Álbum de estudio de …», «Bosc (Pi album)». */
    function autorDisc(nodes) {
        for (const n of nodes) {
            if (!/^(th|td|h1|h2|title|div|p)$/.test(n.tag)) continue;
            const s = n.fills.length < 12 ? text(n) : '';
            const m = s.length < 120 && (/\b(?:album|EP|mixtape|soundtrack)\s+(?:by|von|par)\s+([^,(]{2,60})$/i.exec(s) || /^(?:à|á|a)lbum(?: d['e]\s?\p{L}+)? (?:de|di)\s+(?!estudi|studio)([^,(]{2,60})$/iu.exec(s) || /\(([^()]{2,50}) (?:album|EP|mixtape)\)/i.exec(s));
            if (m) return net(m[1]);
        }
        return '';
    }

    function deTaules(nodes) {
        const juntes = new Map();
        let autor = null;
        for (const taula of nodes) {
            if (taula.tag !== 'table') continue;
            const files = [], penja = [];
            for (const f of tots(taula)) {
                if (f.tag !== 'tr') continue;
                const fila = [];
                const posa = () => { while (penja[fila.length] && penja[fila.length].n > 0) { penja[fila.length].n--; fila.push(penja[fila.length].t); } };
                for (const c of f.fills) if (typeof c !== 'string' && /^t[dh]$/.test(c.tag)) {
                    posa();
                    const t = text(c), n = Math.min(500, Number(atribut(c, 'rowspan')) || 1), ample = Math.min(20, Number(atribut(c, 'colspan')) || 1);
                    for (let i = 0; i < ample; i++) { penja[fila.length] = { n: n - 1, t }; fila.push(t); }
                }
                posa();
                files.push(fila);
            }
            let cap = -1, a = -1, t = -1, d = -1;
            files.slice(0, 6).some((f, i) => {
                const noms = f.map(x => pla(x).slice(0, 60));
                a = noms.findIndex(x => ES_ARTISTA.test(x));
                t = noms.findIndex((x, j) => j !== a && ES_TITOL.test(x));
                d = noms.findIndex(x => /\b(durat|durac|durada|length|time)/.test(x));
                if (t >= 0 && (a >= 0 || d >= 0)) cap = i;
                return cap >= 0;
            });
            if (cap < 0) continue;
            if (a < 0 && !(autor = autor ?? autorDisc(nodes))) continue;
            const noms = files[cap].map(pla), titol = x => senseCometes(a < 0 ? x.replace(/^(["“«][^"”»]+["”»]).*$/, '$1') : x);
            const ts = files.slice(cap + 1).map(f => {
                const qui = a < 0 ? autor : f[a], nom = f[t] && titol(f[t]);
                return qui && nom && !/^total\b|^[\d:]+$/i.test(nom + (a < 0 ? '' : ' ')) && qui !== f[t] && qui.length < 160 && nom.length < 200 && pla(f[t]) !== noms[t] && (a >= 0 || temps(f[d])) ? tema(nom, qui, d >= 0 ? temps(f[d]) : 0) : null;
            }).filter(Boolean);
            // Una llista llarga, partida en unes quantes taules iguals
            const clau = noms.join('|');
            if (ts.length) juntes.set(clau, [...(juntes.get(clau) || []), ...ts]);
        }
        return [...juntes.values()].filter(ts => ts.length > 1).map(tracks => ({ tracks, pes: 1.5 }));
    }

    // ---------- 4. Files on cada cosa està marcada: class="artist", /artist/… ----------
    function deFiles(nodes, base) {
        const pista = n => { const h = atribut(n, 'href'); return [atribut(n, 'class'), atribut(n, 'itemprop'), atribut(n, 'data-testid'), (/\/(artist|track|song|title)s?\//i.exec(h) || [''])[0]].join(' '); };
        const mena = new Map();
        for (const n of nodes) {
            if (!n.at) continue;
            const p = pista(n);
            const m = /artist|performer|interpret/i.test(p) ? 'a' : /title|titol|titulo|song|track|name/i.test(p) ? 't' : '';
            if (m) mena.set(n, m);
        }
        const dinsSeu = n => { for (const f of tots(n)) if (mena.has(f)) return true; return false; };
        const valen = [...mena].filter(([n]) => !dinsSeu(n)).map(([n, m]) => ({ n, m, t: senseCometes(text(n)) })).filter(x => x.t && x.t.length < 160 && !/^[\d\s.:#]+$/.test(x.t));
        // De cada artista, la fila: el primer de fora que també té un títol
        const perNode = new Map(), quants = n => perNode.get(n) || { a: 0, t: 0, seus: [] };
        for (const x of valen) { let n = x.n; for (let i = 0; i < 7 && n; i++, n = n.pare) { if (!perNode.has(n)) perNode.set(n, { a: 0, t: 0, seus: [] }); const q = perNode.get(n); q[x.m]++; q.seus.push(x); } }
        const grups = new Map(), fetes = new Set(), models = new Map(), classe = n => n.tag + '.' + atribut(n, 'class').split(' ')[0];
        const germa = n => { const f = n.pare.fills, g = f.slice(f.indexOf(n) + 1, f.indexOf(n) + 4).find(y => typeof y !== 'string'); return g && { n: g }; };
        for (const x of valen) {
            if (x.m !== 'a') continue;
            let n = x.n, i = 0;
            while (n && i < 7 && !quants(n).t) { n = n.pare; i++; }
            if (!n || i >= 7 || fetes.has(n)) continue;
            fetes.add(n);
            const { seus, a: quantsA } = quants(n), as = [...new Set(seus.filter(y => y.m === 'a').map(y => y.t))], ts = seus.filter(y => y.m === 't' && !as.includes(y.t));
            if (!ts.length || as.length > 8) continue;
            const titol = (ts.find(y => /title|titol|titulo|song|\/track/i.test(pista(y.n))) || ts[0]).t;
            let cover = '', durada = 0;
            for (let f = n, j = 0; f && j < 3 && !cover; f = f.pare, j++) {
                if (j && quants(f).a !== quantsA) break;
                for (const y of tots(f)) if (y.tag === 'img') { cover = absoluta(atribut(y, 'data-src') || atribut(y, 'src'), base); break; }
            }
            const td = /(?:^|\s)(\d{1,2}:\d\d)(?:\s|$)/.exec(text(n));
            if (td) durada = temps(td[1]);
            const clau = n.tag + '|' + atribut(n, 'class').split(' ')[0];
            if (!grups.has(clau)) grups.set(clau, []);
            grups.get(clau).push({ ...tema(titol, as.join(', '), durada), ...(cover ? { cover } : {}) });
            // Com es posen l'un al costat de l'altre, per trobar les files on l'artista no porta cap marca
            const nt = ts.find(y => y.t === titol).n, va = germa(nt);
            if (va && va.n && (va.n === x.n || [...tots(va.n)].includes(x.n))) { const k = classe(nt) + '>' + classe(va.n); models.set(k, (models.get(k) || 0) + 1); }
        }
        const surt = [...grups.values()];
        for (const [k, n] of models) {
            if (n < 5) continue;
            const ts = [];
            for (const x of nodes) {
                const g = x.at && k.startsWith(classe(x) + '>') && germa(x);
                if (!g || k !== classe(x) + '>' + classe(g.n)) continue;
                const t = senseCometes(text(x)), a = text(g.n);
                if (t && a && t.length < 160 && a.length < 160) ts.push(tema(t, a));
            }
            surt.push(ts);
        }
        return surt.filter(ts => ts.length > 2).map(tracks => ({ tracks, pes: 1.25 }));
    }

    // ---------- 5. Línies «Artista - Títol» ----------
    const HORA = /^[[(]?(?:\d{1,2}:)?\d{1,3}:\d\d[\])]?\s*(?:[-–—|:.]\s*)?/, NUM = /^(?:#|n[ºo°.]\s*)?\d{1,3}\s*(?:[.)\]:/|]|[-–—](?=\s))?\s+/i;
    function deLinia(cru) {
        let s = net(cru).replace(/^(listen|watch|stream|escucha|escolta|video|now playing)\s*:\s*/i, ''), amb = 0, dubte = true, titular = false;
        if (s.length < 5 || s.length > 220 || /https?:|www\.|©|@\w/i.test(s)) return null;
        for (let i = 0; i < 2; i++) for (const r of [HORA, NUM]) { const t = s.replace(r, ''); if (t !== s && t) { s = t; amb = 1; } }
        const dur = /\s*[[(]?\b(\d{1,2}:\d\d)\b[\])]?$/.exec(s);
        if (dur) s = s.slice(0, dur.index).trim();
        s = s.replace(/\s*\[(?![^\]]*\b(?:mix|remix|edit|dub|version|bootleg|vip|feat)\b)[^\]]*\]$/i, '').trim();
        const cometes = /^["«“„]([^"»”“]{1,120})["»”“]\s*(?:[-–—,]|by|de|per|von)\s+(.{1,100})$/i.exec(s) || null, dosPunts = !cometes && /^(.{1,100}?)\s*[-–—:,]\s*["«“„]([^"»”“]{1,120})["»”“](.{0,40})$/.exec(s);
        let artista, titol;
        if (cometes) { [, titol, artista] = cometes; dubte = false; }
        else if (dosPunts) { artista = dosPunts[1]; titol = dosPunts[2] + dosPunts[3]; dubte = false; titular = !amb && /:\s*["«“„]/.test(s); }
        else {
            const m = /^(.{1,100}?)\s+[-–—]\s+(.{1,160})$/.exec(s) || (amb && /^(.{1,100}?)\s*[–—]\s*(.{1,160})$/.exec(s));
            const by = !m && amb && /^(.{1,120}?)\s+by\s+(.{1,100})$/.exec(s);
            if (by) { [, titol, artista] = by; dubte = false; } else if (m) [, artista, titol] = m; else return null;
        }
        // Una agenda de concerts o de sessions no és cap llista de temes
        if (/\b(?:19|20)\d\d-\d\d-\d\d|\b[a-z]{3,9}\.? \d{1,2},? 20\d\d\b/i.test(s)) return null;
        const paraules = s.split(' ').length;
        if (!amb && (paraules > 18 || /[.!?:]$/.test(s.replace(/\b(feat|vs|jr|mr|dr|st)\.$/i, '')))) return null;
        if (!/[\p{L}\p{N}]/u.test(artista) || !/[\p{L}\p{N}]/u.test(titol) || /^id$/i.test(titol) || /^\d+([.,]\d+)?$/.test(artista) && !amb) return null;
        return { t: tema(senseCometes(titol), senseCometes(artista), dur ? temps(dur[1]) : 0), amb, dubte, titular };
    }

    function deLinies(arrel) {
        const linies = [''];
        const va = n => { for (const f of n.fills) if (typeof f === 'string') f.split(n.tag === 'pre' ? /\r?\n/ : /$^/).forEach((x, i) => { if (i) linies.push(''); linies[linies.length - 1] += x; }); else if (!FORA.test(f.tag) && !/tracklabel|record-?label/i.test(atribut(f, 'class'))) { const b = BLOC.test(f.tag); if (b) linies.push(''); va(f); if (b) linies.push(''); } };
        va(arrel);
        const surt = [], plenes = linies.map(x => net(desescapaXml(x))).filter(x => x && !/^[\d\s:.,#|[\]()/–—-]+$/.test(x));
        let tros = [], buides = 0;
        const acaba = () => {
            // «Algú: “una frase”» també és com es fan els titulars: en calen moltes
            if (tros.length > (tros.filter(x => x.titular).length > tros.length / 2 ? 9 : 2)) { const amb = tros.filter(x => x.amb).length / tros.length; surt.push({ tracks: tros.map(x => x.t), pes: amb > .6 ? 1.1 : .8, dubte: tros.filter(x => x.dubte).length > tros.length / 2 }); }
            tros = []; buides = 0;
        };
        for (const l of plenes) {
            const x = deLinia(l);
            if (x) { tros.push(x); buides = 0; } else if (tros.length && ++buides > 5) acaba();
        }
        acaba();
        return surt;
    }

    // ---------- La millor ----------
    /** `{ name, cover, tracks, dubte }`, o `null` si no hi ha cançons. `dubte`: potser el títol va davant de l'artista. */
    function llegeix(html, url = '') {
        const { arrel, dades } = arbre(html), nodes = [...tots(arrel)];
        const totes = [...deJson(dades, url), ...deMarques(nodes), ...deTaules(nodes), ...deFiles(nodes, url), ...deLinies(arrel)].map(x => {
            const vist = new Set(), tracks = x.tracks.filter(t => { const c = t && pla(t.artist + '|' + t.title); return c && !vist.has(c) && vist.add(c); }).slice(0, MAX);
            return { ...x, tracks, punts: tracks.length * x.pes };
        }).filter(x => x.tracks.length > 1).sort((p, q) => q.punts - p.punts);
        if (!totes.length) return null;
        const meta = p => { const n = nodes.find(x => x.tag === 'meta' && (atribut(x, 'property') === p || atribut(x, 'name') === p)); return n ? atribut(n, 'content') : ''; };
        const primer = tag => { const n = nodes.find(x => x.tag === tag); return n ? text(n) : ''; };
        let lloc = '';
        try { lloc = new URL(url).hostname.replace(/^www\./, ''); } catch {}
        const { tracks, dubte = false } = totes[0], name = (meta('og:title') || primer('h1') || primer('title') || lloc).slice(0, 120);
        return { name, cover: absoluta(meta('og:image') || '', url), tracks, dubte };
    }

    /** La pàgina que surt quan una web no vol programes, encara que digui que tot va bé. */
    const barrada = html => String(html || '').length < 30000 && /captcha|cf-chl|just a moment|enable javascript|are you (?:a )?(?:robot|human)|access denied|unusual traffic/i.test(html);

    /** Una adreça que es pot anar a buscar: http o https, amb nom de debò; res de casa. */
    function adreca(raw) {
        let u;
        const s = net(raw).split(' ').find(x => /^(https?:\/\/|www\.)/i.test(x));
        try { u = new URL(/^www\./i.test(s || '') ? 'https://' + s : s); } catch { return ''; }
        if (!/^https?:$/.test(u.protocol) || u.username || u.password || !/^[^.].*\.[a-z][a-z0-9-]+$/i.test(u.hostname) || /\.(local|localhost|internal|lan|home|test|invalid)$/i.test(u.hostname)) return '';
        u.hash = '';
        return u.href;
    }

    /** Girar-les totes: el que semblava l'artista era el títol. */
    const gira = tracks => tracks.map(x => ({ ...x, ...tema(x.artist, x.title, x.duration) }));

    const api = { llegeix, adreca, gira, barrada };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.LlistaWeb = api;
})(typeof window !== 'undefined' ? window : globalThis);
