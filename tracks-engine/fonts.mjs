/**
 * Fonts obertes d'àudio lliure de DRM (zero dependències, sense claus d'API):
 *  - Internet Archive (@archive.org): gravacions obertes, netlabels, directes, FLAC i MP3
 *  - HearThis.at (@hearthis.at): temes electrònics, indie, techno, house i sessions obertes
 *  - Wikimedia Commons (@wikimedia.org): àudio en domini públic i Creative Commons (FLAC/OGG/MP3)
 *
 * Es consulten en paral·lel amb Soulseek P2P i es baixen/reprodueixen en directe per HTTPS
 * cap a la mateixa Biblioteca local.
 */
import net from 'node:net';
import { AUDIO_EXTS, BROWSER_PLAYABLE_EXTS } from './ranking.mjs';

const UA = 'DonutRadio-TracksEngine/1.8 (+https://github.com/mr-d0nuT/radio)';

function netejaNomFitxer(s, max = 110) {
    return String(s || '')
        .replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max) || 'Audio';
}

function parseDurada(raw) {
    if (raw === null || raw === undefined) return 0;
    const s = String(raw).trim();
    if (!s) return 0;
    if (/^\d+(?::\d{1,2}){1,2}(?:\.\d+)?$/.test(s)) {
        return Math.round(s.split(':').reduce((acc, part) => acc * 60 + Number(part), 0));
    }
    const n = Number(s);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function extDeNomOUrl(nom, fallback = '') {
    const net = String(nom || '').split('?')[0].split('#')[0];
    const m = /\.([a-z0-9]{2,5})$/i.exec(net);
    const ext = m ? m[1].toLowerCase() : String(fallback || '').toLowerCase();
    return AUDIO_EXTS.has(ext) ? ext : '';
}

export function esIpPrivada(host) {
    const h = String(host || '').replace(/^\[|\]$/g, '').toLowerCase();
    if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local')) return true;
    const tipus = net.isIP(h);
    if (tipus === 4) {
        const p = h.split('.').map(Number);
        if (p[0] === 10 || p[0] === 127 || p[0] === 0) return true;
        if (p[0] === 169 && p[1] === 254) return true;
        if (p[0] === 192 && p[1] === 168) return true;
        if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
        if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true;
    } else if (tipus === 6) {
        if (h === '::1' || h === '::' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true;
        if (h.startsWith('::ffff:')) return esIpPrivada(h.slice(7));
    }
    return false;
}

/** Valida que una URL d'àudio sigui pública per HTTPS (o loopback en tests explícits). */
export function esUrlAudioSegura(rawUrl, { allowLoopback = false } = {}) {
    let u;
    try { u = new URL(String(rawUrl || '')); } catch { return false; }
    if (allowLoopback && (u.protocol === 'http:' || u.protocol === 'https:')) {
        const h = u.hostname.replace(/^\[|\]$/g, '');
        if (h === '127.0.0.1' || h === 'localhost' || h === '::1') return true;
    }
    if (u.protocol !== 'https:') return false;
    if (u.username || u.password) return false;
    return !esIpPrivada(u.hostname);
}

async function fetchJson(url, { fetchImpl = globalThis.fetch, timeoutMs = 5500 } = {}) {
    if (typeof fetchImpl !== 'function') return null;
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    if (timer.unref) timer.unref();
    try {
        const res = await fetchImpl(url, {
            signal: ac.signal,
            headers: { 'User-Agent': UA, Accept: 'application/json' },
        });
        if (!res.ok) return null;
        return await res.json();
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

function codificaCamiUrl(name) {
    return String(name || '').split('/').map(seg => encodeURIComponent(seg)).join('/');
}

/** 1. Internet Archive (archive.org): metadades i descàrrega directa HTTPS de FLAC/MP3/OGG. */
export async function cercaArchiveOrg(query, opts = {}) {
    const tokens = String(query || '').trim().split(/\s+/).filter(w => w.length >= 2).slice(0, 8);
    if (tokens.length === 0) return [];
    const lucene = `mediatype:(audio) AND NOT collection:(samples_only) AND (${tokens.map(t => `"${t.replace(/["\\]/g, '')}"`).join(' AND ')})`;
    const searchUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(lucene)}&fl[]=identifier&fl[]=title&fl[]=creator&rows=4&page=1&output=json`;
    const data = await fetchJson(searchUrl, opts);
    const docs = data?.response?.docs;
    if (!Array.isArray(docs) || docs.length === 0) return [];

    const metas = await Promise.all(docs.slice(0, 4).map(async doc => {
        const id = String(doc?.identifier || '').trim();
        if (!id || !/^[\w.-]+$/.test(id)) return null;
        const meta = await fetchJson(`https://archive.org/metadata/${encodeURIComponent(id)}`, opts);
        return meta && Array.isArray(meta.files) ? { id, doc, meta } : null;
    }));

    const out = [];
    for (const entry of metas) {
        if (!entry) continue;
        const { id, doc, meta } = entry;
        const md = meta.metadata || {};
        const creator = netejaNomFitxer(Array.isArray(md.creator) ? md.creator[0] : (md.creator || doc.creator || ''), 70);
        const album = netejaNomFitxer(Array.isArray(md.title) ? md.title[0] : (md.title || doc.title || id), 80);

        // Agrupem derivats (FLAC vs MP3 64kbps) per quedar-nos amb el millor format de cada tall
        const perTall = new Map();
        for (const f of meta.files) {
            if (!f || !f.name) continue;
            if (f.private === 'true' || f.private === true) continue;
            const ext = extDeNomOUrl(f.name);
            if (!ext || !BROWSER_PLAYABLE_EXTS.has(ext)) continue;
            if (/_64kb\.mp3$/i.test(f.name) || /sample/i.test(f.format || '')) continue;
            const size = Number(f.size) || 0;
            if (size > 0 && size < 70_000) continue;
            const stem = String(f.original || f.name).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_(?:vbr|64kb|128kb)$/i, '').toLowerCase();
            const rank = ext === 'flac' ? 5 : ext === 'wav' ? 4 : /320|vbr/i.test(f.format || '') ? 3 : ext === 'mp3' ? 2 : 1;
            const prev = perTall.get(stem);
            if (!prev || rank > prev.rank) {
                perTall.set(stem, { f, ext, size, rank });
            }
        }

        let afegits = 0;
        for (const { f, ext, size } of perTall.values()) {
            if (afegits >= 12) break;
            const rawTitle = netejaNomFitxer(f.title || String(f.name).split('/').pop().replace(/\.[a-z0-9]{2,5}$/i, ''), 95);
            const artist = netejaNomFitxer(f.creator || creator, 65);
            const displayName = (artist && artist !== 'Audio' && !rawTitle.toLowerCase().includes(artist.toLowerCase()))
                ? `${artist} - ${rawTitle}`
                : rawTitle;
            const duration = parseDurada(f.length);
            const bitrate = ext === 'flac' || ext === 'wav'
                ? 0
                : (Number(f.bitrate) ? Math.round(Number(f.bitrate)) : (duration > 0 && size > 0 ? Math.min(320, Math.round((size * 8) / duration / 1000)) : 192));
            const dlUrl = `https://archive.org/download/${encodeURIComponent(id)}/${codificaCamiUrl(f.name)}`;
            if (!esUrlAudioSegura(dlUrl, opts)) continue;
            out.push({
                username: '@archive.org',
                filename: `Archive.org\\${album}\\${displayName}.${ext}`,
                url: dlUrl,
                size,
                ext,
                bitrate,
                duration,
                vbr: /vbr/i.test(f.format || ''),
                sampleRate: 0,
                bitDepth: ext === 'flac' ? 16 : 0,
                slotFree: true,
                avgSpeed: 1_400_000,
                queueLen: 0,
            });
            afegits++;
        }
    }
    return out;
}

/** 2. HearThis.at (api-v2.hearthis.at): cerca oberta d'àudio independent i electrònic. */
export async function cercaHearThis(query, opts = {}) {
    const q = String(query || '').trim();
    if (q.length < 2) return [];
    const data = await fetchJson(`https://api-v2.hearthis.at/search/?t=${encodeURIComponent(q)}&page=1&count=12`, opts);
    if (!Array.isArray(data) || data.length === 0) return [];

    const out = [];
    for (const item of data) {
        if (!item || (!item.stream_url && !item.download_url)) continue;
        const canDirectDl = String(item.downloadable || '') === '1' && item.download_url;
        const rawUrl = canDirectDl ? item.download_url : item.stream_url;
        if (!esUrlAudioSegura(rawUrl, opts)) continue;
        const ext = extDeNomOUrl(canDirectDl ? (item.download_filename || rawUrl) : rawUrl, 'mp3') || 'mp3';
        if (!BROWSER_PLAYABLE_EXTS.has(ext)) continue;
        const title = netejaNomFitxer(item.title, 95);
        const artist = netejaNomFitxer(item.user?.username || '', 65);
        const genre = netejaNomFitxer(item.genre || artist || 'HearThis', 60);
        const duration = parseDurada(item.duration);
        if (duration > 0 && duration < 20) continue;
        const bitrate = ext === 'flac' || ext === 'wav' ? 0 : 256;
        const approxSize = duration > 0 ? Math.round((duration * (bitrate || 800) * 1000) / 8) : 0;
        const displayName = (artist && artist !== 'Audio' && !title.toLowerCase().includes(artist.toLowerCase()))
            ? `${artist} - ${title}`
            : title;
        out.push({
            username: '@hearthis.at',
            filename: `HearThis\\${genre}\\${displayName}.${ext}`,
            url: rawUrl,
            size: approxSize,
            ext,
            bitrate,
            duration,
            vbr: false,
            sampleRate: 0,
            bitDepth: 0,
            slotFree: true,
            avgSpeed: 1_200_000,
            queueLen: 0,
        });
    }
    return out;
}

/** 3. Wikimedia Commons (commons.wikimedia.org): àudio obert FLAC, OGG, OPUS i MP3. */
export async function cercaWikimedia(query, opts = {}) {
    const q = String(query || '').trim();
    if (q.length < 2) return [];
    const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=10&gsrsearch=${encodeURIComponent('filetype:audio ' + q)}&prop=imageinfo&iiprop=url|size|mime&format=json`;
    const data = await fetchJson(apiUrl, opts);
    const pages = data?.query?.pages;
    if (!pages || typeof pages !== 'object') return [];

    const out = [];
    for (const page of Object.values(pages)) {
        const info = Array.isArray(page?.imageinfo) ? page.imageinfo[0] : null;
        if (!info || !info.url || !esUrlAudioSegura(info.url, opts)) continue;
        const size = Number(info.size) || 0;
        if (size > 0 && size < 60_000) continue;
        const ext = extDeNomOUrl(info.url);
        if (!ext || !BROWSER_PLAYABLE_EXTS.has(ext)) continue;
        const cleanTitle = netejaNomFitxer(String(page.title || '').replace(/^File:/i, '').replace(/\.[a-z0-9]{2,5}$/i, ''), 105);
        out.push({
            username: '@wikimedia.org',
            filename: `Wikimedia\\Commons\\${cleanTitle}.${ext}`,
            url: info.url,
            size,
            ext,
            bitrate: ext === 'flac' || ext === 'wav' ? 0 : 192,
            duration: 0,
            vbr: false,
            sampleRate: 0,
            bitDepth: ext === 'flac' ? 16 : 0,
            slotFree: true,
            avgSpeed: 1_500_000,
            queueLen: 0,
        });
    }
    return out;
}

/** Cerca simultània a totes les fonts d'àudio obertes. */
export async function cercaFontsObertes(query, opts = {}) {
    const settled = await Promise.allSettled([
        cercaArchiveOrg(query, opts),
        cercaHearThis(query, opts),
        cercaWikimedia(query, opts),
    ]);
    const out = [];
    for (const r of settled) {
        if (r.status === 'fulfilled' && Array.isArray(r.value)) {
            out.push(...r.value);
        }
    }
    return out;
}
