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

const DISTINCT_BRACKET_VERSION_RE = /\b(?:remix|rmx|edit|mix|dub|vip|bootleg|rework|mashup|megamix|live|acoustic|unplugged|instrumental|acapella|karaoke|version|versi[oó]n?)\b/i;
const DEFAULT_MIX_BRACKET_RE = /\b(?:original\s+(?:mix|version)|album\s+version|single\s+version|remaster(?:ed|izado|izada|itzat)?)\b/i;

const GENERIC_VERSION_TERMS = new Set([
    'mix', 'edit', 'remix', 'rmx', 'version', 'versio', 'bootleg', 'rework',
    'mashup', 'megamix', 'dub', 'vip', 'instrumental', 'acapella', 'karaoke',
    'remaster', 'remastered', 'remasterizado', 'remasterizada', 'remasteritzat',
    'live', 'acoustic', 'unplugged',
    'club', 'extended', 'radio', 'original', 'vocal', 'short', 'long', 'full',
    'album', 'single', 'special', 'main', 'festival', 'clean', 'explicit', 'deluxe',
]);

const VERSION_CORE_TAIL_RE = /(?:^|\s+)(?:[-–—]\s*)?(?:(?:club|extended|radio|original|dub|vocal|instrumental|short|long|full|album|single|special|main|festival|vip|clean|explicit|acoustic|live|unplugged)\s+)*(?:mix|edit|remix|rmx|version|versi[oó]n?|bootleg|rework|mashup|megamix)\s*$/i;
const VERSION_SOLO_TAIL_RE = /(?:^|\s+)(?:[-–—]\s*)?(?:remaster(?:ed|izado|izada|itzat)?(?:\s+\d{4})?|instrumental|acapella)\s*$/i;
const VERSION_DASH_SEG_RE = /\b(?:mix|edit|remix|rmx|version|versi[oó]n?|bootleg|rework|mashup|megamix|dub|vip|instrumental|acapella|remaster(?:ed|izado|izada|itzat)?|live|acoustic|unplugged)\s*$/i;

function uniqueTokens(tokens) {
    const seen = new Set();
    const out = [];
    for (const t of tokens) {
        if (t && !seen.has(t)) {
            seen.add(t);
            out.push(t);
        }
    }
    return out;
}

/**
 * Analyzes a raw search query into normalized exact & base terms:
 * - Rule 1: case-insensitive, strips interfering punctuation (-, (), [], _, etc.), identical with or without parens.
 * - Rule 2: detects artist/title + version queries so exact version ranks ahead of other versions of the same track.
 * - Rule 5: detects generic/version-only queries (e.g. "club mix") so no fallback/expansion is performed.
 */
export function analyzeSearchQuery(raw) {
    const src = String(raw || '');
    const allFolded = foldSearchText(src).split(/\s+/).filter(Boolean);
    const exactTerms = uniqueTokens(allFolded);
    if (exactTerms.length === 0) {
        return {
            hasQuery: false,
            isGenericVersion: false,
            hasVersion: false,
            exactQuery: '',
            baseQuery: '',
            exactTerms: [],
            baseTerms: [],
        };
    }

    const isGenericVersion = exactTerms.every(w => GENERIC_VERSION_TERMS.has(w));
    if (isGenericVersion) {
        const exactQuery = exactTerms.join(' ');
        return {
            hasQuery: true,
            isGenericVersion: true,
            hasVersion: false,
            exactQuery,
            baseQuery: '',
            exactTerms,
            baseTerms: [],
        };
    }

    let s = src.replace(/_+/g, ' ');
    const noParens = s.replace(/[([][^)\]]*(?:[)\]]|$)/g, ' ').replace(/\s+/g, ' ').trim();
    if (noParens) s = noParens;
    else s = s.replace(/[()[\]]+/g, ' ').replace(/\s+/g, ' ').trim();

    const dashParts = s.split(/\s+[-–—]\s+/);
    if (dashParts.length >= 3 && VERSION_DASH_SEG_RE.test(dashParts[dashParts.length - 1])) {
        s = dashParts.slice(0, -1).join(' - ').trim();
    }

    let strippedTail = false;
    const afterCore = s.replace(VERSION_CORE_TAIL_RE, ' ').replace(/\s+/g, ' ').trim();
    if (afterCore && afterCore !== s) {
        s = afterCore;
        strippedTail = true;
    } else {
        const afterSolo = s.replace(VERSION_SOLO_TAIL_RE, ' ').replace(/\s+/g, ' ').trim();
        if (afterSolo && afterSolo !== s && foldSearchText(afterSolo).split(/\s+/).filter(Boolean).length >= 2) {
            s = afterSolo;
            strippedTail = true;
        }
    }

    const rawBaseWords = foldSearchText(s).split(/\s+/).filter(Boolean);
    if (strippedTail) {
        while (rawBaseWords.length > 1 && rawBaseWords.slice(0, -1).includes(rawBaseWords[rawBaseWords.length - 1])) {
            rawBaseWords.pop();
        }
    }

    let baseTerms = uniqueTokens(rawBaseWords);
    if (baseTerms.length === 0 || baseTerms.every(w => GENERIC_VERSION_TERMS.has(w))) {
        baseTerms = [];
    }
    const hasVersion = baseTerms.length > 0 && baseTerms.length < exactTerms.length;
    const exactQuery = exactTerms.length >= 2 ? exactTerms.join(' ') : allFolded.join(' ');
    const baseQuery = hasVersion ? baseTerms.join(' ') : exactQuery;

    return {
        hasQuery: true,
        isGenericVersion: false,
        hasVersion,
        exactQuery,
        baseQuery,
        exactTerms,
        baseTerms: hasVersion ? baseTerms : exactTerms,
    };
}

function buildPathSearchIndex(virtualPath) {
    const raw = String(virtualPath || '');
    const separated = raw
        .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
        .replace(/(\d)(\p{L})/gu, '$1 $2')
        .replace(/(\p{L})(\d)/gu, '$1 $2');
    const foldedJoined = foldSearchText(separated);
    const foldedSplit = foldSearchText(separated.replace(APOSTROPHES_RE, ' '));
    const tokens = new Set();
    for (const w of foldedJoined.split(/\s+/)) if (w) tokens.add(w);
    for (const w of foldedSplit.split(/\s+/)) if (w) tokens.add(w);
    for (const m of raw.matchAll(/(?:^|[^\p{L}\p{N}])(?:[ldcjnsmt]|qu)['’‘`´ʼ‛′＇](\p{L}{2,})/giu)) {
        for (const w of foldSearchText(m[1]).split(/\s+/)) if (w) tokens.add(w);
    }
    for (const m of raw.matchAll(/\b(\p{L}{1,3})\/(\p{L}{1,3})\b/gu)) {
        const joinedSlash = foldSearchText(m[1] + m[2]);
        if (joinedSlash) tokens.add(joinedSlash);
    }
    if (/[&+]/.test(raw)) tokens.add('and');
    const list = [...tokens];
    const compact = foldedJoined.replace(/\s+/g, '');
    return { tokens, list, compact };
}

function indexMatchesTerms(idx, terms, strictWholeWord = false) {
    if (!terms || terms.length === 0) return false;
    if (strictWholeWord) {
        return terms.every(t => idx.tokens.has(t));
    }
    return terms.every(t =>
        idx.tokens.has(t)
        || (t.length >= 2 && idx.list.some(tok => tok.startsWith(t)))
        || (t.length >= 5 && idx.compact.includes(t))
    );
}

/**
 * Evaluates full virtual path (folder hierarchy + shared filename, Rule 3) against analyzed query:
 * - 2: matches all exact requested terms (including specific mix/edit version if requested)
 * - 1: matches base artist/title terms (another version of the requested track, Rule 2)
 * - 0: does not match
 */
export function matchQueryLevel(virtualPath, queryOrInfo) {
    const info = typeof queryOrInfo === 'string' ? analyzeSearchQuery(queryOrInfo) : queryOrInfo;
    if (!info || !info.hasQuery) return 2;
    const idx = buildPathSearchIndex(virtualPath);
    if (indexMatchesTerms(idx, info.exactTerms, info.isGenericVersion)) return 2;
    if (!info.isGenericVersion && info.hasVersion && indexMatchesTerms(idx, info.baseTerms, false)) return 1;
    return 0;
}

export function normalizeTrackKey(filename) {
    const { name } = splitVirtualPath(filename);
    const noExt = name.replace(/\.[a-z0-9]{2,5}$/i, '');
    const stripped = noExt
        .replace(/^(?:(?:cd|disc)\s*\d+\s*[-._]\s*|\d{1,2}\s*-\s*)?\d{1,3}\s*[-._)]\s*/i, '') // strip leading disc/track numbers
        .replace(/\[([^\]]*)\]/g, (_, inner) => (
            DISTINCT_BRACKET_VERSION_RE.test(inner) && !DEFAULT_MIX_BRACKET_RE.test(inner) ? ` ${inner} ` : ' '
        ))
        .replace(/\([^)]*(?:flac|320|mp3|v0|remaster|original\s+(?:mix|version)|album\s+version|single\s+version|official\s*(?:music\s*)?(?:video|audio)|lyric\s*video|lyrics?|visualizer|web|cd)[^)]*\)/gi, ' ')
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
 * Computes a quality + reliability + match-tier score for a search result candidate.
 * Order of priority (Rules 2, 3, 4, 5):
 * 1. Match tier across folder + filename (exact version first, then other versions of the track)
 * 2. Free upload slot
 * 3. Audio quality / bitrate / playable format (FLAC > WAV > 320k > 256k > 192k > 128k)
 * 4. Shorter upload queue & faster peer speed
 */
export function scoreResult(item, query = '') {
    let score = 0;
    const fullRaw = String((item && item.filename) || '');
    const ext = fileExt(fullRaw);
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
    } else if (isAudioFile(fullRaw)) {
        score += playable ? 16 : 2; // unknown bitrate
    } else {
        score -= 60; // non-audio
    }
    if (isAudioFile(fullRaw) && !playable) {
        score -= 90;
    }
    const sz = Number(item.size) || 0;
    if (sz > 0 && sz < 100_000) {
        score -= 90; // likely corrupt, preview clip, or broken stub file
    }

    // Slot availability & queue length (Rule 4: free slot prioritized within each match tier)
    const queue = Math.max(0, Number(item.queueLen) || 0);
    if (item.slotFree) {
        score += 65;
        if (queue === 0) score += 12;
        else score -= Math.min(20, queue * 2);
    } else if (queue === 0) {
        score += 6;
    } else if (queue <= 2) {
        score += 4 - queue * 2;
    } else {
        score -= Math.min(60, Math.round(queue * 2.2));
    }

    // Peer speed (bytes/s) — breaks ties within the same format/bitrate tier
    const speedKB = (Number(item.avgSpeed) || 0) / 1024;
    if (speedKB > 0) score += Math.min(6, Math.log10(speedKB + 1) * 1.8);

    // Query relevance across full virtual path (folder + filename) and tiered version matching
    const qInfo = typeof query === 'object' && query !== null ? query : analyzeSearchQuery(query);
    if (qInfo.hasQuery) {
        const level = matchQueryLevel(fullRaw, qInfo);
        if (level === 2) score += 400;
        else if (level === 1) score += 180;

        const baseRaw = splitVirtualPath(fullRaw).name.replace(/\.[a-z0-9]{2,5}$/i, '');
        const baseIdx = buildPathSearchIndex(baseRaw);
        const terms = qInfo.exactTerms;
        if (terms.length > 0) {
            let baseHits = 0;
            for (const term of terms) {
                if (baseIdx.tokens.has(term) || (term.length >= 2 && baseIdx.list.some(tok => tok.startsWith(term)))) {
                    baseHits++;
                }
            }
            score += (baseHits / terms.length) * 5;
        }
    }

    // Small boost for having duration metadata; keep direct P2P studio releases slightly ahead of open web mirrors on ties
    if ((Number(item.duration) || 0) > 0) score += 1.5;
    if (String(item.username || '').startsWith('@')) score -= 6;

    return Math.round(score * 10) / 10;
}

/**
 * Groups identical/similar tracks across peers, sorts alternatives by score,
 * and returns ranked track groups ready for a clean UI & instant peer fallback.
 */
export function groupAndRankResults(results, { query = '', audioOnly = true, format = 'all', minBitrate = 0, maxBitrate = 0, freeSlotOnly = false } = {}) {
    const groups = new Map();
    const qInfo = analyzeSearchQuery(query);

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

        const matchLevel = qInfo.hasQuery ? matchQueryLevel(raw.filename, qInfo) : 2;
        if (qInfo.hasQuery && matchLevel === 0) continue;

        const score = scoreResult(raw, qInfo);
        const enriched = {
            ...raw,
            ext,
            lossless: LOSSLESS_EXTS.has(ext),
            playable: BROWSER_PLAYABLE_EXTS.has(ext),
            title: splitVirtualPath(raw.filename).name.replace(/\.[a-z0-9]{2,5}$/i, ''),
            folder: splitVirtualPath(raw.filename).dir,
            album: extractAlbumName(raw.filename),
            matchLevel,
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
                matchLevel,
                best: enriched,
                peers: [],
            };
            groups.set(key, group);
        } else if (matchLevel > group.matchLevel) {
            group.matchLevel = matchLevel;
        }
        group.peers.push(enriched);
    }

    const out = [];
    for (const g of groups.values()) {
        g.peers.sort((a, b) => (b.matchLevel - a.matchLevel) || (b.score - a.score));
        g.best = g.peers[0];
        g.matchLevel = g.best.matchLevel;
        g.title = g.best.title;
        g.album = g.best.album;
        g.duration = g.best.duration || g.duration || 0;
        g.peerCount = g.peers.length;
        g.freeSlotCount = g.peers.filter(p => p.slotFree).length;
        g.hasLossless = g.peers.some(p => p.lossless);
        out.push(g);
    }

    out.sort((a, b) =>
        (b.matchLevel - a.matchLevel)
        || (b.best.score - a.best.score)
        || (b.freeSlotCount - a.freeSlotCount)
    );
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
