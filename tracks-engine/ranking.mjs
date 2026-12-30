/**
 * Smart search scoring, deduplication, and automatic peer-fallback ordering.
 * Makes Tracks cleaner and faster to pick from than a raw 2,000-row P2P table.
 */
import { splitVirtualPath, fileExt } from './protocol.mjs';

export const AUDIO_EXTS = new Set(['flac', 'wav', 'aiff', 'aif', 'alac', 'mp3', 'm4a', 'aac', 'ogg', 'opus', 'wma']);
export const LOSSLESS_EXTS = new Set(['flac', 'wav', 'aiff', 'aif', 'alac']);
export const BROWSER_PLAYABLE_EXTS = new Set(['flac', 'wav', 'mp3', 'm4a', 'aac', 'ogg', 'opus']);

export const MIME_BY_EXT = Object.freeze({
    mp3: 'audio/mpeg',
    flac: 'audio/flac',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
    ogg: 'audio/ogg',
    opus: 'audio/ogg',
    wav: 'audio/wav',
    aiff: 'audio/aiff',
    aif: 'audio/aiff',
    alac: 'audio/mp4',
    wma: 'audio/x-ms-wma',
});

export function isAudioFile(filename) {
    return AUDIO_EXTS.has(fileExt(filename));
}

export function mimeForFile(filename) {
    return MIME_BY_EXT[fileExt(filename)] || 'application/octet-stream';
}

const APOSTROPHES_RE = /['’‘`´ʼ‛′＇]/g;
const CONTRACTIONS_RE = /\b(?:(don|can|won|shan|ain|isn|aren|wasn|weren|hasn|haven|hadn|doesn|didn|wouldn|couldn|shouldn)\s+t|(i)\s+m|(it|that|what|there|here|where|who|how|he|she|let)\s+s|(you|we|they)\s+(re|ve|ll|d)|(i)\s+(ve|ll|d)|(y)\s+all)\b/g;

export function foldSearchText(raw) {
    const s = String(raw || '')
        .replace(/(l)[·•∙⋅](l)/gi, '$1$2')
        .replace(/[ŀĿ]/g, 'l')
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
    const joined = s.replace(APOSTROPHES_RE, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
        .replace(CONTRACTIONS_RE, (_, nt, im, s1, ywt, ywt2, i1, i2, ya) =>
            nt ? `${nt}t` : im ? 'im' : s1 ? `${s1}s` : ywt ? `${ywt}${ywt2}` : i1 ? `${i1}${i2}` : `${ya}all`);
    return joined;
}

export function normalizeTrackKey(filename) {
    const { name } = splitVirtualPath(filename);
    const noExt = name.replace(/\.[a-z0-9]{2,5}$/i, '');
    const stripped = noExt
        .replace(/^(?:(?:cd|disc)\s*\d+\s*[-._]\s*|\d{1,2}\s*-\s*)?\d{1,3}\s*[-._)]\s*/i, '') // strip leading disc/track numbers
        .replace(/\[[^\]]*\]|\([^)]*(?:flac|320|mp3|v0|remaster|original\s+mix|album\s+version|single\s+version|radio\s+edit|official\s*(?:music\s*)?(?:video|audio)|lyric\s*video|lyrics?|visualizer|web|cd)[^)]*\)/gi, ' ')
        .replace(/\s+[-–—]\s+(?:\d{4}\s*[-–—]?\s*)?(?:digital(?:ly)?\s+)?remaster(?:ed|izado|izada|itzat)?(?:\s+\d{4})?\s*$/i, ' ');
    return foldSearchText(stripped);
}

export function extractAlbumName(filename) {
    const { dir } = splitVirtualPath(filename);
    if (!dir) return '';
    const parts = dir.split('\\').filter(Boolean);
    return parts[parts.length - 1] || '';
}

/**
 * Computes a quality + reliability score (0–100+) for a search result candidate.
 * Prioritizes: lossless / high bitrate, free upload slot, short queue, fast peer, matching query.
 */
export function scoreResult(item, query = '') {
    let score = 0;
    const ext = fileExt(item.filename || '');
    const bitrate = Number(item.bitrate) || 0;

    // Codec & quality (browser/WebView playable formats always win over WMA/AIFF/ALAC)
    const playable = BROWSER_PLAYABLE_EXTS.has(ext);
    if (LOSSLESS_EXTS.has(ext)) {
        score += ext === 'flac' ? 50 : (playable ? 44 : 18);
        if ((item.bitDepth || 0) >= 24 && playable) score += 4;
    } else if (bitrate >= 320) {
        score += playable ? 38 : 10;
    } else if (bitrate >= 256 || (item.vbr && bitrate >= 220)) {
        score += playable ? 31 : 8;
    } else if (bitrate >= 192) {
        score += playable ? 22 : 6;
    } else if (bitrate >= 128) {
        score += playable ? 12 : 2;
    } else if (isAudioFile(item.filename)) {
        score += playable ? 16 : 2; // unknown bitrate
    } else {
        score -= 40; // non-audio
    }
    if (isAudioFile(item.filename) && !playable) {
        score -= 25;
    }
    const sz = Number(item.size) || 0;
    if (sz > 0 && sz < 100_000) {
        score -= 30; // likely corrupt, preview clip, or broken stub file
    }

    // Slot availability & queue length (classic Soulseek UX killer)
    if (item.slotFree) score += 26;
    const queue = Math.max(0, Number(item.queueLen) || 0);
    if (item.slotFree && queue === 0) score += 10;
    else if (queue === 0) score += 6;
    else if (queue <= 2) score += 4 - queue * 2;
    else score -= Math.min(48, Math.round(queue * 1.8));

    // Peer speed (bytes/s)
    const speedKB = (Number(item.avgSpeed) || 0) / 1024;
    if (speedKB > 0) score += Math.min(18, Math.log10(speedKB + 1) * 5);

    // Query relevance (accent- & apostrophe-insensitive, rewarding matches in the track's own filename over folder-only matches)
    if (query) {
        const fullRaw = String(item.filename || '');
        const baseRaw = splitVirtualPath(fullRaw).name.replace(/\.[a-z0-9]{2,5}$/i, '');
        const hayFull = `${foldSearchText(fullRaw)} ${foldSearchText(fullRaw.replace(APOSTROPHES_RE, ' '))}`;
        const hayBase = `${foldSearchText(baseRaw)} ${foldSearchText(baseRaw.replace(APOSTROPHES_RE, ' '))}`;
        const terms = foldSearchText(query).split(/\s+/).filter(Boolean);
        if (terms.length > 0) {
            let fullHits = 0;
            let baseHits = 0;
            for (const term of terms) {
                if (hayFull.includes(term)) fullHits++;
                if (hayBase.includes(term)) baseHits++;
            }
            score += (fullHits / terms.length) * 10 + (baseHits / terms.length) * 8;
        }
    }

    // Small boost for having duration metadata; keep direct P2P studio releases slightly ahead of open web mirrors on ties
    if ((Number(item.duration) || 0) > 0) score += 2;
    if (String(item.username || '').startsWith('@')) score -= 6;

    return Math.round(score * 10) / 10;
}

/**
 * Groups identical/similar tracks across peers, sorts alternatives by score,
 * and returns ranked track groups ready for a clean UI & instant peer fallback.
 */
export function groupAndRankResults(results, { query = '', audioOnly = true, format = 'all', minBitrate = 0, maxBitrate = 0, freeSlotOnly = false } = {}) {
    const groups = new Map();

    for (const raw of results) {
        if (!raw || !raw.filename) continue;
        const ext = fileExt(raw.filename);
        if (audioOnly && !AUDIO_EXTS.has(ext)) continue;
        if (format && format !== 'all') {
            if (format === 'lossless' && !LOSSLESS_EXTS.has(ext)) continue;
            if (format !== 'lossless' && ext !== format.toLowerCase()) continue;
        }
        if (minBitrate > 0 && !LOSSLESS_EXTS.has(ext) && (Number(raw.bitrate) || 0) < minBitrate) continue;
        if (maxBitrate > 0) {
            if (LOSSLESS_EXTS.has(ext)) continue;
            const br = Number(raw.bitrate) || 0;
            if (br > maxBitrate) continue;
            if (br === 0 && (Number(raw.size) || 0) > 6_500_000) continue;
        }
        if (freeSlotOnly && !raw.slotFree) continue;

        const score = scoreResult(raw, query);
        const enriched = {
            ...raw,
            ext,
            lossless: LOSSLESS_EXTS.has(ext),
            playable: BROWSER_PLAYABLE_EXTS.has(ext),
            title: splitVirtualPath(raw.filename).name.replace(/\.[a-z0-9]{2,5}$/i, ''),
            folder: splitVirtualPath(raw.filename).dir,
            album: extractAlbumName(raw.filename),
            score,
        };

        const key = normalizeTrackKey(raw.filename) || `${raw.username}:${raw.filename}`;
        let group = groups.get(key);
        if (!group) {
            group = {
                key,
                title: enriched.title,
                album: enriched.album,
                duration: enriched.duration || 0,
                best: enriched,
                peers: [],
            };
            groups.set(key, group);
        }
        group.peers.push(enriched);
    }

    const out = [];
    for (const g of groups.values()) {
        g.peers.sort((a, b) => b.score - a.score);
        g.best = g.peers[0];
        g.title = g.best.title;
        g.album = g.best.album;
        g.duration = g.best.duration || g.duration || 0;
        g.peerCount = g.peers.length;
        g.freeSlotCount = g.peers.filter(p => p.slotFree).length;
        g.hasLossless = g.peers.some(p => p.lossless);
        out.push(g);
    }

    out.sort((a, b) => b.best.score - a.best.score || b.freeSlotCount - a.freeSlotCount);
    return out;
}

/**
 * Picks the next untried peer for the same track when a transfer fails or is queued,
 * strictly prioritizing peers with an immediately free slot or the shortest upload queue.
 */
export function nextFallbackPeer(candidates, triedKeys = new Set()) {
    const fallbackRank = c => (c.slotFree ? 1000 : 0)
        - Math.min(600, Math.max(0, Number(c.queueLen) || 0) * 15)
        + scoreResult(c);
    const sorted = [...candidates].sort((a, b) => fallbackRank(b) - fallbackRank(a));
    for (const c of sorted) {
        const id = `${c.username}\0${c.filename}`;
        if (!triedKeys.has(id)) return c;
    }
    return null;
}
