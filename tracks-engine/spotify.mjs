/**
 * Zero-key public music playlist / album / track importer (zero dependencies).
 * Supports:
 *  - Spotify public playlists & albums (SSR embed __NEXT_DATA__ + initial-state base64 fallback)
 *  - Bandcamp public albums & tracks (JSON-LD MusicAlbum/MusicRecording + data-tralbum fallback)
 *  - MusicBrainz public releases & recordings (WS/2 JSON API + Cover Art Archive)
 *  - YouTube / YouTube Music & SoundCloud public oEmbed track/playlist metadata
 */

const SPOTIFY_URI_RE = /^spotify:(playlist|album):([A-Za-z0-9]{15,32})$/i;
const SPOTIFY_URL_RE = /^https?:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(?:embed\/)?(playlist|album)\/([A-Za-z0-9]{15,32})/i;
const BANDCAMP_URL_RE = /^https?:\/\/([a-z0-9-]+\.bandcamp\.com)\/(album|track)\/([a-z0-9_-]+)/i;
const MUSICBRAINZ_URL_RE = /^https?:\/\/(?:beta\.)?musicbrainz\.org\/(release|recording)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;
const YOUTUBE_URL_RE = /^https?:\/\/(?:(?:www|m|music)\.)?(?:youtube\.com\/(?:watch\?[^\s]*\bv=|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i;
const SOUNDCLOUD_URL_RE = /^https?:\/\/(?:(?:www|m|on)\.)?soundcloud\.com\/([A-Za-z0-9_-]+)(?:\/(sets)\/([A-Za-z0-9_-]+)|\/([A-Za-z0-9_-]+))?/i;

const UA_BROWSER = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const UA_MB = 'DonutRadio/1.8 (https://github.com/mr-d0nuT/radio)';

const VIDEO_NOISE_RE = /\s*(?:[([]\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video|visualizer)|music\s*video|lyric\s*video|lyrics?|letra|visualizer|audio(?:\s+oficial)?|video\s+oficial|full\s+(?:video|audio|album)|hd|hq|4k(?:\s+remaster)?|mv|clip\s+officiel)\s*[)\]]|[-–—|]\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video|visualizer)|video\s+oficial|lyric\s*video|lyrics?|visualizer)\s*$)/gi;

export function parseSpotifyUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    let m = SPOTIFY_URI_RE.exec(s);
    if (m) return { type: m[1].toLowerCase(), id: m[2] };
    m = SPOTIFY_URL_RE.exec(s);
    if (m) return { type: m[1].toLowerCase(), id: m[2] };
    return null;
}

export function parseBandcampUrl(raw) {
    const m = BANDCAMP_URL_RE.exec(String(raw || '').trim());
    if (!m) return null;
    return {
        type: m[2].toLowerCase(),
        host: m[1].toLowerCase(),
        slug: m[3],
        url: `https://${m[1].toLowerCase()}/${m[2].toLowerCase()}/${m[3]}`,
    };
}

export function parseMusicBrainzUrl(raw) {
    const m = MUSICBRAINZ_URL_RE.exec(String(raw || '').trim());
    if (!m) return null;
    const kind = m[1].toLowerCase();
    return {
        type: kind === 'release' ? 'album' : 'track',
        kind,
        id: m[2].toLowerCase(),
    };
}

export function cleanSpotifyText(s) {
    return String(s || '')
        .replace(/\u00a0/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function cleanVideoTrackMeta(rawTitle, rawAuthor = '') {
    let author = cleanSpotifyText(rawAuthor)
        .replace(/\s+-\s+Topic$/i, '')
        .replace(/(?<=\p{L}{3})VEVO$/iu, '')
        .replace(/\s+Official(?:\s+Channel)?$/i, '')
        .trim();
    let title = cleanSpotifyText(rawTitle);
    for (let i = 0; i < 4; i++) {
        const next = title.replace(VIDEO_NOISE_RE, ' ').replace(/\s+/g, ' ').trim();
        if (next === title) break;
        title = next;
    }
    const split = /^(.+?)\s+[-–—]\s+(.+)$/.exec(title);
    if (split) {
        const left = cleanSpotifyText(split[1]);
        const right = cleanSpotifyText(split[2]).replace(/^["'«“](.+)["'»”]$/, '$1').trim();
        if (left && right) {
            return { artist: left, title: right, name: `${left} - ${right}`, query: `${left.split(',')[0].trim()} ${right}`.trim() };
        }
    }
    const cleanTitle = title.replace(/^["'«“](.+)["'»”]$/, '$1').trim() || cleanSpotifyText(rawTitle);
    const query = cleanSpotifyText(`${author ? author.split(',')[0].trim() : ''} ${cleanTitle}`);
    return {
        artist: author,
        title: cleanTitle,
        name: author ? `${author} - ${cleanTitle}` : cleanTitle,
        query,
    };
}

function decodeHtmlEntities(s) {
    return String(s || '')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
        .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));
}

function parseIsoDurationSec(raw) {
    const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i.exec(String(raw || '').trim());
    if (!m) return 0;
    const d = Number(m[1]) || 0;
    const h = Number(m[2]) || 0;
    const min = Number(m[3]) || 0;
    const sec = Number(m[4]) || 0;
    const total = ((d * 24 + h) * 60 + min) * 60 + sec;
    return total > 0 ? Math.round(total) : 0;
}

function extractSpotifyEntity(src) {
    const m = /<script\s+id="__NEXT_DATA__"\s+type="application\/json">([\s\S]*?)<\/script>/i.exec(src);
    if (m) {
        let data;
        try {
            data = JSON.parse(m[1]);
        } catch {
            throw new Error('Respuesta inválida de Spotify');
        }
        return data?.props?.pageProps?.state?.data?.entity || null;
    }
    const init = /<script\s+id="initial-state"\s+type="text\/plain">([\s\S]*?)<\/script>/i.exec(src);
    if (init) {
        try {
            const decoded = Buffer.from(init[1].trim(), 'base64').toString('utf8');
            const state = JSON.parse(decoded);
            const entities = state?.entities?.items || {};
            const first = Object.values(entities)[0];
            if (first) return first;
        } catch {
            throw new Error('Respuesta inválida de Spotify');
        }
    }
    throw new Error('No se pudo leer la lista de Spotify (¿es privada o cambió el formato?)');
}

export function parseSpotifyEmbedHtml(html, fallbackType = 'playlist') {
    const entity = extractSpotifyEntity(String(html || ''));
    if (!entity || typeof entity !== 'object') {
        throw new Error('Lista de Spotify no disponible o privada');
    }

    const name = cleanSpotifyText(entity.name || entity.title || 'Spotify Playlist');
    const cover =
        entity.visualIdentity?.image?.[0]?.url
        || entity.coverArt?.sources?.[0]?.url
        || entity.images?.[0]?.url
        || '';
    const rawTracks = Array.isArray(entity.trackList) ? entity.trackList : [];
    const tracks = rawTracks
        .map(item => {
            const title = cleanSpotifyText(item?.title || item?.name || '');
            const artist = cleanSpotifyText(item?.subtitle || '');
            const durationMs = Number(item?.duration) || 0;
            if (!title) return null;
            const query = cleanSpotifyText(`${artist.split(',')[0] || ''} ${title}`);
            return {
                title,
                artist,
                durationMs,
                duration: durationMs > 0 ? Math.round(durationMs / 1000) : 0,
                query,
            };
        })
        .filter(Boolean);

    if (tracks.length === 0) {
        throw new Error('La lista de Spotify está vacía o no es pública');
    }

    return {
        type: entity.type || fallbackType,
        name,
        cover,
        source: 'Spotify',
        total: tracks.length,
        tracks,
    };
}

export function parseBandcampHtml(html, fallbackType = 'album') {
    const src = String(html || '');
    // 1. JSON-LD MusicAlbum / MusicRecording
    const ldMatches = [...src.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    for (const m of ldMatches) {
        let ld;
        try { ld = JSON.parse(m[1].trim()); } catch { continue; }
        if (!ld || typeof ld !== 'object') continue;
        const kind = String(ld['@type'] || '');
        if (!/MusicAlbum|MusicRecording/i.test(kind)) continue;
        const albumArtist = cleanSpotifyText(ld.byArtist?.name || '');
        const name = cleanSpotifyText(ld.name || 'Bandcamp');
        const rawImg = Array.isArray(ld.image) ? ld.image[0] : ld.image;
        const cover = typeof rawImg === 'string' && /^https:/.test(rawImg) ? rawImg : '';

        if (/MusicRecording/i.test(kind)) {
            const dur = parseIsoDurationSec(ld.duration);
            const artist = albumArtist;
            const query = cleanSpotifyText(`${artist} ${name}`);
            return {
                type: 'track',
                source: 'Bandcamp',
                name: artist ? `${artist} - ${name}` : name,
                cover,
                total: 1,
                tracks: [{ title: name, artist, duration: dur, durationMs: dur * 1000, query, ...(cover ? { cover } : {}) }],
            };
        }

        const list = Array.isArray(ld.track?.itemListElement) ? ld.track.itemListElement : [];
        const tracks = list.map(el => {
            const item = el?.item || el;
            const title = cleanSpotifyText(item?.name || '');
            if (!title) return null;
            const artist = cleanSpotifyText(item?.byArtist?.name || albumArtist);
            const duration = parseIsoDurationSec(item?.duration);
            return {
                title,
                artist,
                duration,
                durationMs: duration * 1000,
                query: cleanSpotifyText(`${artist.split(',')[0] || ''} ${title}`),
                ...(cover ? { cover } : {}),
            };
        }).filter(Boolean);

        if (tracks.length > 0) {
            return {
                type: 'album',
                source: 'Bandcamp',
                name,
                qui: albumArtist,
                cover,
                total: tracks.length,
                tracks,
            };
        }
    }

    // 2. Fallback: data-tralbum attribute
    const trMatch = /data-tralbum="([^"]+)"/i.exec(src);
    if (trMatch) {
        let tr;
        try { tr = JSON.parse(decodeHtmlEntities(trMatch[1])); } catch { tr = null; }
        if (tr && Array.isArray(tr.trackinfo)) {
            const artist = cleanSpotifyText(tr.artist || '');
            const name = cleanSpotifyText(tr.current?.title || 'Bandcamp');
            const artId = tr.art_id;
            const cover = artId ? `https://f4.bcbits.com/img/a${artId}_16.jpg` : '';
            const tracks = tr.trackinfo.map(t => {
                const title = cleanSpotifyText(t?.title || '');
                if (!title) return null;
                const tArt = cleanSpotifyText(t?.artist || artist);
                const duration = Math.round(Number(t?.duration) || 0);
                return {
                    title,
                    artist: tArt,
                    duration,
                    durationMs: duration * 1000,
                    query: cleanSpotifyText(`${tArt.split(',')[0] || ''} ${title}`),
                    ...(cover ? { cover } : {}),
                };
            }).filter(Boolean);
            if (tracks.length > 0) {
                const type = fallbackType === 'track' && tracks.length === 1 ? 'track' : 'album';
                return {
                    type,
                    source: 'Bandcamp',
                    name: type === 'track' && artist ? `${artist} - ${tracks[0].title}` : name,
                    qui: artist,
                    cover,
                    total: tracks.length,
                    tracks,
                };
            }
        }
    }
    throw new Error('No se pudo leer el álbum o tema de Bandcamp');
}

function joinMbArtists(credits) {
    if (!Array.isArray(credits)) return '';
    return cleanSpotifyText(credits.map(c => (c?.name || c?.artist?.name || '') + (c?.joinphrase || '')).join(''));
}

export function parseMusicBrainzJson(data, kind = 'release', mbid = '') {
    if (!data || typeof data !== 'object') throw new Error('Respuesta inválida de MusicBrainz');
    if (kind === 'recording') {
        const title = cleanSpotifyText(data.title || '');
        if (!title) throw new Error('Grabación de MusicBrainz no disponible');
        const artist = joinMbArtists(data['artist-credit']);
        const durMs = Number(data.length) || 0;
        const duration = durMs > 0 ? Math.round(durMs / 1000) : 0;
        const relId = data.releases?.[0]?.id || '';
        const cover = relId ? `https://coverartarchive.org/release/${relId}/front-500` : '';
        const query = cleanSpotifyText(`${artist.split(',')[0] || ''} ${title}`);
        return {
            type: 'track',
            source: 'MusicBrainz',
            name: artist ? `${artist} - ${title}` : title,
            cover,
            total: 1,
            tracks: [{ title, artist, duration, durationMs: durMs, query, ...(cover ? { cover } : {}) }],
        };
    }

    const name = cleanSpotifyText(data.title || 'MusicBrainz Release');
    const relArtist = joinMbArtists(data['artist-credit']);
    const cover = mbid ? `https://coverartarchive.org/release/${mbid}/front-500` : '';
    const media = Array.isArray(data.media) ? data.media : [];
    const tracks = [];
    for (const disc of media) {
        const list = Array.isArray(disc?.tracks) ? disc.tracks : [];
        for (const t of list) {
            const title = cleanSpotifyText(t?.title || t?.recording?.title || '');
            if (!title) continue;
            const artist = joinMbArtists(t?.['artist-credit'] || t?.recording?.['artist-credit']) || relArtist;
            const durMs = Number(t?.length || t?.recording?.length) || 0;
            const duration = durMs > 0 ? Math.round(durMs / 1000) : 0;
            tracks.push({
                title,
                artist,
                duration,
                durationMs: durMs,
                query: cleanSpotifyText(`${artist.split(',')[0] || ''} ${title}`),
            });
        }
    }
    if (tracks.length === 0) throw new Error('El lanzamiento de MusicBrainz no tiene pistas');
    return {
        type: 'album',
        source: 'MusicBrainz',
        name,
        qui: relArtist,
        cover,
        total: tracks.length,
        tracks,
    };
}

export async function fetchSpotifyList(rawUrl, { fetchImpl = fetch, timeoutMs = 12_000 } = {}) {
    const parsed = parseSpotifyUrl(rawUrl);
    if (!parsed) throw new Error('Enlace de Spotify no válido (usa un link de playlist o álbum público)');
    const embedUrl = `https://open.spotify.com/embed/${parsed.type}/${parsed.id}`;
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    try {
        const res = await fetchImpl(embedUrl, {
            signal: ac.signal,
            headers: {
                'User-Agent': UA_BROWSER,
                Accept: 'text/html,application/xhtml+xml',
            },
        });
        if (!res.ok) throw new Error(`Spotify devolvió HTTP ${res.status}`);
        const html = await res.text();
        const out = parseSpotifyEmbedHtml(html, parsed.type);
        const { source, ...legacyCompatible } = out;
        return legacyCompatible;
    } finally {
        clearTimeout(timer);
    }
}

export async function fetchPublicMusicLink(rawUrl, { fetchImpl = fetch, timeoutMs = 12_000 } = {}) {
    const s = String(rawUrl || '').trim();
    if (parseSpotifyUrl(s)) {
        return fetchSpotifyList(s, { fetchImpl, timeoutMs });
    }

    const bc = parseBandcampUrl(s);
    if (bc) {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), timeoutMs);
        try {
            const res = await fetchImpl(bc.url, {
                signal: ac.signal,
                headers: { 'User-Agent': UA_BROWSER, Accept: 'text/html,application/xhtml+xml' },
            });
            if (!res.ok) throw new Error(`Bandcamp devolvió HTTP ${res.status}`);
            return parseBandcampHtml(await res.text(), bc.type);
        } finally {
            clearTimeout(timer);
        }
    }

    const mb = parseMusicBrainzUrl(s);
    if (mb) {
        const inc = mb.kind === 'release' ? 'recordings+artist-credits' : 'artist-credits+releases';
        const apiUrl = `https://musicbrainz.org/ws/2/${mb.kind}/${mb.id}?inc=${inc}&fmt=json`;
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), timeoutMs);
        try {
            const res = await fetchImpl(apiUrl, {
                signal: ac.signal,
                headers: { 'User-Agent': UA_MB, Accept: 'application/json' },
            });
            if (!res.ok) throw new Error(`MusicBrainz devolvió HTTP ${res.status}`);
            return parseMusicBrainzJson(await res.json(), mb.kind, mb.id);
        } finally {
            clearTimeout(timer);
        }
    }

    if (YOUTUBE_URL_RE.test(s) || SOUNDCLOUD_URL_RE.test(s)) {
        const isYt = YOUTUBE_URL_RE.test(s);
        const oembed = isYt
            ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(s)}`
            : `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(s)}`;
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), timeoutMs);
        try {
            const res = await fetchImpl(oembed, {
                signal: ac.signal,
                headers: { 'User-Agent': UA_BROWSER, Accept: 'application/json' },
            });
            if (!res.ok) throw new Error(`${isYt ? 'YouTube' : 'SoundCloud'} devolvió HTTP ${res.status}`);
            const d = await res.json();
            const meta = cleanVideoTrackMeta(d?.title || '', d?.author_name || '');
            if (!meta.title) throw new Error('No se pudo leer el título del enlace');
            const cover = typeof d?.thumbnail_url === 'string' && /^https:/.test(d.thumbnail_url) ? d.thumbnail_url : '';
            return {
                type: 'track',
                source: isYt ? 'YouTube' : 'SoundCloud',
                name: meta.query || meta.name,
                cover,
                total: 1,
                tracks: [{ title: meta.title, artist: meta.artist, duration: 0, durationMs: 0, query: meta.query }],
            };
        } finally {
            clearTimeout(timer);
        }
    }

    throw new Error('Enlace no compatible');
}
