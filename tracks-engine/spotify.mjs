/**
 * Zero-key public Spotify playlist / album importer (zero dependencies).
 * Uses Spotify's public SSR embed page (__NEXT_DATA__) so users only paste
 * a playlist/album link — no Spotify Developer API keys or OAuth needed.
 *
 * Note: works for public playlists/albums (embed typically exposes up to 100 tracks).
 */

const SPOTIFY_URI_RE = /^spotify:(playlist|album):([A-Za-z0-9]{15,32})$/i;
const SPOTIFY_URL_RE = /^https?:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(?:embed\/)?(playlist|album)\/([A-Za-z0-9]{15,32})/i;

export function parseSpotifyUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    let m = SPOTIFY_URI_RE.exec(s);
    if (m) return { type: m[1].toLowerCase(), id: m[2] };
    m = SPOTIFY_URL_RE.exec(s);
    if (m) return { type: m[1].toLowerCase(), id: m[2] };
    return null;
}

export function cleanSpotifyText(s) {
    return String(s || '')
        .replace(/\u00a0/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function parseSpotifyEmbedHtml(html, fallbackType = 'playlist') {
    const src = String(html || '');
    const m = /<script\s+id="__NEXT_DATA__"\s+type="application\/json">([\s\S]*?)<\/script>/i.exec(src);
    if (!m) {
        throw new Error('No se pudo leer la lista de Spotify (¿es privada o cambió el formato?)');
    }
    let data;
    try {
        data = JSON.parse(m[1]);
    } catch {
        throw new Error('Respuesta inválida de Spotify');
    }
    const entity = data?.props?.pageProps?.state?.data?.entity;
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
                'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml',
            },
        });
        if (!res.ok) throw new Error(`Spotify devolvió HTTP ${res.status}`);
        const html = await res.text();
        return parseSpotifyEmbedHtml(html, parsed.type);
    } finally {
        clearTimeout(timer);
    }
}
