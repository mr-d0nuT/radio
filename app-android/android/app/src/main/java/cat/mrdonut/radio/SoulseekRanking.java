package cat.mrdonut.radio;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Smart search scoring, deduplication, album grouping, and peer fallback
 * in pure Java (zero Android dependencies).
 */
final class SoulseekRanking {

    private static final Set<String> AUDIO_EXTS = new HashSet<>(Arrays.asList(
            "flac", "wav", "aiff", "aif", "alac", "mp3", "m4a", "aac", "ogg", "opus", "wma"
    ));
    private static final Set<String> LOSSLESS_EXTS = new HashSet<>(Arrays.asList(
            "flac", "wav", "aiff", "aif", "alac"
    ));
    private static final Set<String> PLAYABLE_EXTS = new HashSet<>(Arrays.asList(
            "flac", "wav", "mp3", "m4a", "aac", "ogg", "opus"
    ));
    private static final Set<String> GENERIC_VERSION_TERMS = new HashSet<>(Arrays.asList(
            "mix", "edit", "remix", "rmx", "version", "versio", "bootleg", "rework",
            "mashup", "megamix", "dub", "vip", "instrumental", "acapella", "karaoke",
            "remaster", "remastered", "remasterizado", "remasterizada", "remasteritzat",
            "live", "acoustic", "unplugged",
            "club", "extended", "radio", "original", "vocal", "short", "long", "full",
            "album", "single", "special", "main", "festival", "clean", "explicit", "deluxe"
    ));

    private static final Pattern DISTINCT_BRACKET_VERSION_RE = Pattern.compile(
            "(?i)\\b(?:remix|rmx|edit|mix|dub|vip|bootleg|rework|mashup|megamix|live|acoustic|unplugged|instrumental|acapella|karaoke|version|versi[oó]n?)\\b");
    private static final Pattern DEFAULT_MIX_BRACKET_RE = Pattern.compile(
            "(?i)\\b(?:original\\s+(?:mix|version)|album\\s+version|single\\s+version|remaster(?:ed|izado|izada|itzat)?)\\b");
    private static final Pattern BRACKET_GROUP_RE = Pattern.compile("\\[([^\\]]*)\\]");
    private static final Pattern VERSION_CORE_TAIL_RE = Pattern.compile(
            "(?i)(?:^|\\s+)(?:[-–—]\\s*)?(?:(?:club|extended|radio|original|dub|vocal|instrumental|short|long|full|album|single|special|main|festival|vip|clean|explicit|acoustic|live|unplugged)\\s+)*(?:mix|edit|remix|rmx|version|versi[oó]n?|bootleg|rework|mashup|megamix)\\s*$");
    private static final Pattern VERSION_SOLO_TAIL_RE = Pattern.compile(
            "(?i)(?:^|\\s+)(?:[-–—]\\s*)?(?:remaster(?:ed|izado|izada|itzat)?(?:\\s+\\d{4})?|instrumental|acapella)\\s*$");
    private static final Pattern VERSION_DASH_SEG_RE = Pattern.compile(
            "(?i)\\b(?:mix|edit|remix|rmx|version|versi[oó]n?|bootleg|rework|mashup|megamix|dub|vip|instrumental|acapella|remaster(?:ed|izado|izada|itzat)?|live|acoustic|unplugged)\\s*$");
    private static final Pattern ELISION_RE = Pattern.compile(
            "(?iu)(?:^|[^\\p{L}\\p{N}])(?:[ldcjnsmt]|qu)['’‘`´ʼ‛′＇](\\p{L}{2,})");
    private static final Pattern SLASH_BAND_RE = Pattern.compile(
            "(?u)\\b(\\p{L}{1,3})/(\\p{L}{1,3})\\b");

    private SoulseekRanking() {}

    static final class QueryInfo {
        final boolean hasQuery;
        final boolean isGenericVersion;
        final boolean hasVersion;
        final String exactQuery;
        final String baseQuery;
        final List<String> exactTerms;
        final List<String> baseTerms;

        QueryInfo(boolean hasQuery, boolean isGenericVersion, boolean hasVersion,
                  String exactQuery, String baseQuery, List<String> exactTerms, List<String> baseTerms) {
            this.hasQuery = hasQuery;
            this.isGenericVersion = isGenericVersion;
            this.hasVersion = hasVersion;
            this.exactQuery = exactQuery;
            this.baseQuery = baseQuery;
            this.exactTerms = exactTerms;
            this.baseTerms = baseTerms;
        }
    }

    private static final class PathIndex {
        final Set<String> tokens;
        final List<String> list;
        final String compact;

        PathIndex(Set<String> tokens, List<String> list, String compact) {
            this.tokens = tokens;
            this.list = list;
            this.compact = compact;
        }
    }

    static final class Candidate {
        final String username;
        final String filename;
        final String title;
        final String folder;
        final String album;
        final String normKey;
        final String ext;
        final boolean lossless;
        final boolean playable;
        final long size;
        final int bitrate;
        final int duration;
        final boolean vbr;
        final int bitDepth;
        final boolean slotFree;
        final long avgSpeed;
        final int queueLen;
        String url = "";
        int matchLevel = 2;
        double score;

        Candidate(String username, String filename, long size, int bitrate, int duration,
                  boolean vbr, int bitDepth, boolean slotFree, long avgSpeed, int queueLen) {
            this.username = username;
            this.filename = filename;
            String[] parts = SoulseekProtocol.splitVirtualPath(filename);
            this.folder = parts[0];
            this.title = SoulseekProtocol.stripExt(parts[1]);
            this.album = extractAlbumName(parts[0]);
            String nk = normalizeTrackKey(filename);
            this.normKey = nk.isEmpty() ? (username + ":" + filename) : nk;
            this.ext = SoulseekProtocol.fileExt(filename);
            this.lossless = LOSSLESS_EXTS.contains(this.ext);
            this.playable = PLAYABLE_EXTS.contains(this.ext);
            this.size = size;
            this.bitrate = bitrate;
            this.duration = duration;
            this.vbr = vbr;
            this.bitDepth = bitDepth;
            this.slotFree = slotFree;
            this.avgSpeed = avgSpeed;
            this.queueLen = queueLen;
        }

        Candidate withUrl(String directUrl) {
            this.url = directUrl == null ? "" : directUrl;
            return this;
        }
    }

    static final class Group {
        final String key;
        String title;
        String album;
        int duration;
        int matchLevel = 2;
        Candidate best;
        final List<Candidate> peers = new ArrayList<>();
        int freeSlotCount;
        boolean hasLossless;

        Group(String key) {
            this.key = key;
        }
    }

    static boolean isAudioFile(String filename) {
        return AUDIO_EXTS.contains(SoulseekProtocol.fileExt(filename));
    }

    static String extractAlbumName(String dir) {
        if (dir == null || dir.isEmpty()) return "";
        String[] parts = dir.split("\\\\+");
        for (int i = parts.length - 1; i >= 0; i--) {
            if (!parts[i].isEmpty()) return parts[i];
        }
        return "";
    }

    static String foldSearchText(String raw) {
        if (raw == null || raw.isEmpty()) return "";
        String s = raw.replaceAll("(?i)(l)[·•∙⋅](l)", "$1$2")
                .replace('ŀ', 'l').replace('Ŀ', 'l');
        s = Normalizer.normalize(s, Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
                .toLowerCase(Locale.ROOT)
                .replace("ß", "ss")
                .replace("æ", "ae")
                .replace("œ", "oe")
                .replace("ø", "o")
                .replace("ł", "l")
                .replace("đ", "d").replace("ð", "d")
                .replace("þ", "th");
        s = s.replaceAll("['’‘`´ʼ‛′＇]", "")
                .replaceAll("[^\\p{L}\\p{N}]+", " ")
                .trim();
        s = s.replaceAll("\\b(don|can|won|shan|ain|isn|aren|wasn|weren|hasn|haven|hadn|doesn|didn|wouldn|couldn|shouldn)\\s+t\\b", "$1t")
                .replaceAll("\\bi\\s+m\\b", "im")
                .replaceAll("\\b(it|that|what|there|here|where|who|how|he|she|let)\\s+s\\b", "$1s")
                .replaceAll("\\b(you|we|they)\\s+(re|ve|ll|d)\\b", "$1$2")
                .replaceAll("\\bi\\s+(ve|ll|d)\\b", "i$1");
        return s;
    }

    private static List<String> splitFoldedWords(String raw) {
        String f = foldSearchText(raw);
        List<String> out = new ArrayList<>();
        if (f.isEmpty()) return out;
        for (String w : f.split("\\s+")) {
            if (!w.isEmpty()) out.add(w);
        }
        return out;
    }

    private static List<String> uniqueTokens(List<String> tokens) {
        Set<String> seen = new HashSet<>();
        List<String> out = new ArrayList<>();
        for (String t : tokens) {
            if (t != null && !t.isEmpty() && seen.add(t)) out.add(t);
        }
        return out;
    }

    private static String joinTokens(List<String> tokens) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < tokens.size(); i++) {
            if (i > 0) sb.append(' ');
            sb.append(tokens.get(i));
        }
        return sb.toString();
    }

    static QueryInfo analyzeSearchQuery(String raw) {
        String src = raw == null ? "" : raw;
        List<String> allFolded = splitFoldedWords(src);
        List<String> exactTerms = uniqueTokens(allFolded);
        if (exactTerms.isEmpty()) {
            return new QueryInfo(false, false, false, "", "", new ArrayList<>(), new ArrayList<>());
        }

        boolean allGeneric = true;
        for (String w : exactTerms) {
            if (!GENERIC_VERSION_TERMS.contains(w)) { allGeneric = false; break; }
        }
        if (allGeneric) {
            String exactQuery = joinTokens(exactTerms);
            return new QueryInfo(true, true, false, exactQuery, "", exactTerms, new ArrayList<>());
        }

        String s = src.replaceAll("_+", " ");
        String noParens = s.replaceAll("[(\\x5B][^)\\x5D]*(?:[)\\x5D]|$)", " ").replaceAll("\\s+", " ").trim();
        if (!noParens.isEmpty()) s = noParens;
        else s = s.replaceAll("[()\\[\\]]+", " ").replaceAll("\\s+", " ").trim();

        String[] dashParts = s.split("\\s+[-–—]\\s+");
        if (dashParts.length >= 3 && VERSION_DASH_SEG_RE.matcher(dashParts[dashParts.length - 1]).find()) {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < dashParts.length - 1; i++) {
                if (i > 0) sb.append(" - ");
                sb.append(dashParts[i]);
            }
            s = sb.toString().trim();
        }

        boolean strippedTail = false;
        String afterCore = VERSION_CORE_TAIL_RE.matcher(s).replaceFirst(" ").replaceAll("\\s+", " ").trim();
        if (!afterCore.isEmpty() && !afterCore.equals(s)) {
            s = afterCore;
            strippedTail = true;
        } else {
            String afterSolo = VERSION_SOLO_TAIL_RE.matcher(s).replaceFirst(" ").replaceAll("\\s+", " ").trim();
            if (!afterSolo.isEmpty() && !afterSolo.equals(s) && splitFoldedWords(afterSolo).size() >= 2) {
                s = afterSolo;
                strippedTail = true;
            }
        }

        List<String> rawBaseWords = splitFoldedWords(s);
        if (strippedTail) {
            while (rawBaseWords.size() > 1) {
                String last = rawBaseWords.get(rawBaseWords.size() - 1);
                boolean seenEarlier = false;
                for (int i = 0; i < rawBaseWords.size() - 1; i++) {
                    if (rawBaseWords.get(i).equals(last)) { seenEarlier = true; break; }
                }
                if (seenEarlier) rawBaseWords.remove(rawBaseWords.size() - 1);
                else break;
            }
        }

        List<String> baseTerms = uniqueTokens(rawBaseWords);
        boolean baseAllGeneric = true;
        for (String w : baseTerms) {
            if (!GENERIC_VERSION_TERMS.contains(w)) { baseAllGeneric = false; break; }
        }
        if (baseTerms.isEmpty() || baseAllGeneric) baseTerms = new ArrayList<>();

        boolean hasVersion = !baseTerms.isEmpty() && baseTerms.size() < exactTerms.size();
        String exactQuery = exactTerms.size() >= 2 ? joinTokens(exactTerms) : joinTokens(allFolded);
        String baseQuery = hasVersion ? joinTokens(baseTerms) : exactQuery;
        return new QueryInfo(true, false, hasVersion, exactQuery, baseQuery, exactTerms, hasVersion ? baseTerms : exactTerms);
    }

    private static PathIndex buildPathSearchIndex(String virtualPath) {
        String raw = virtualPath == null ? "" : virtualPath;
        String separated = raw
                .replaceAll("(?u)(\\p{Ll})(\\p{Lu})", "$1 $2")
                .replaceAll("(?u)(\\d)(\\p{L})", "$1 $2")
                .replaceAll("(?u)(\\p{L})(\\d)", "$1 $2");
        String foldedJoined = foldSearchText(separated);
        String foldedSplit = foldSearchText(separated.replaceAll("['’‘`´ʼ‛′＇]", " "));
        Set<String> tokens = new HashSet<>();
        if (!foldedJoined.isEmpty()) {
            for (String w : foldedJoined.split("\\s+")) if (!w.isEmpty()) tokens.add(w);
        }
        if (!foldedSplit.isEmpty()) {
            for (String w : foldedSplit.split("\\s+")) if (!w.isEmpty()) tokens.add(w);
        }
        Matcher el = ELISION_RE.matcher(raw);
        while (el.find()) {
            for (String w : splitFoldedWords(el.group(1))) tokens.add(w);
        }
        Matcher sl = SLASH_BAND_RE.matcher(raw);
        while (sl.find()) {
            String j = foldSearchText(sl.group(1) + sl.group(2));
            if (!j.isEmpty()) tokens.add(j);
        }
        if (raw.indexOf('&') >= 0 || raw.indexOf('+') >= 0) tokens.add("and");
        List<String> list = new ArrayList<>(tokens);
        String compact = foldedJoined.replaceAll("\\s+", "");
        return new PathIndex(tokens, list, compact);
    }

    private static boolean indexMatchesTerms(PathIndex idx, List<String> terms, boolean strictWholeWord) {
        if (terms == null || terms.isEmpty()) return false;
        if (strictWholeWord) {
            for (String t : terms) {
                if (!idx.tokens.contains(t)) return false;
            }
            return true;
        }
        for (String t : terms) {
            if (idx.tokens.contains(t)) continue;
            boolean ok = false;
            if (t.length() >= 2) {
                for (String tok : idx.list) {
                    if (tok.startsWith(t)) { ok = true; break; }
                }
            }
            if (!ok && t.length() >= 5 && idx.compact.contains(t)) ok = true;
            if (!ok) return false;
        }
        return true;
    }

    static int matchQueryLevel(String virtualPath, String query) {
        return matchQueryLevel(virtualPath, analyzeSearchQuery(query));
    }

    static int matchQueryLevel(String virtualPath, QueryInfo info) {
        if (info == null || !info.hasQuery) return 2;
        PathIndex idx = buildPathSearchIndex(virtualPath);
        if (indexMatchesTerms(idx, info.exactTerms, info.isGenericVersion)) return 2;
        if (!info.isGenericVersion && info.hasVersion && indexMatchesTerms(idx, info.baseTerms, false)) return 1;
        return 0;
    }

    static String normalizeTrackKey(String filename) {
        String name = SoulseekProtocol.stripExt(SoulseekProtocol.splitVirtualPath(filename)[1]);
        String s = name.replaceFirst("(?i)^(?:(?:cd|disc)\\s*\\d+\\s*[-._]\\s*|\\d{1,2}\\s*-\\s*)?\\d{1,3}\\s*[-._)]\\s*", "");
        Matcher m = BRACKET_GROUP_RE.matcher(s);
        StringBuffer sb = new StringBuffer();
        while (m.find()) {
            String inner = m.group(1);
            boolean keep = DISTINCT_BRACKET_VERSION_RE.matcher(inner).find()
                    && !DEFAULT_MIX_BRACKET_RE.matcher(inner).find();
            m.appendReplacement(sb, Matcher.quoteReplacement(keep ? (" " + inner + " ") : " "));
        }
        m.appendTail(sb);
        s = sb.toString();
        s = s.replaceAll("(?i)\\([^)]*(?:flac|320|mp3|v0|remaster|original\\s+(?:mix|version)|album\\s+version|single\\s+version|official\\s*(?:music\\s*)?(?:video|audio)|lyric\\s*video|lyrics?|visualizer|web|cd)[^)]*\\)", " ");
        s = s.replaceAll("(?i)\\s+[-–—]\\s+(?:\\d{4}\\s*[-–—]?\\s*)?(?:digital(?:ly)?\\s+)?remaster(?:ed|izado|izada|itzat)?(?:\\s+\\d{4})?\\s*$", " ");
        return foldSearchText(s);
    }

    static double score(Candidate c, String query) {
        return score(c, analyzeSearchQuery(query));
    }

    static double score(Candidate c, QueryInfo qInfo) {
        double s = 0;
        if (c.lossless) {
            s += "flac".equals(c.ext) ? 50 : (c.playable ? 44 : 18);
            if (c.bitDepth >= 24 && c.playable) s += 4;
        } else if (c.bitrate >= 320) {
            s += c.playable ? 38 : 10;
        } else if (c.bitrate >= 256 || (c.vbr && c.bitrate >= 220)) {
            s += c.playable ? 31 : 8;
        } else if (c.bitrate >= 192) {
            s += c.playable ? 22 : 6;
        } else if (c.bitrate >= 128) {
            s += c.playable ? 12 : 2;
        } else if (isAudioFile(c.filename)) {
            s += c.playable ? 16 : 2;
        } else {
            s -= 60;
        }
        if (isAudioFile(c.filename) && !c.playable) {
            s -= 90;
        }
        if (c.size > 0 && c.size < 100_000L) {
            s -= 90;
        }

        int q = Math.max(0, c.queueLen);
        if (c.slotFree) {
            s += 65;
            if (q == 0) s += 12;
            else s -= Math.min(20, q * 2);
        } else if (q == 0) {
            s += 6;
        } else if (q <= 2) {
            s += 4 - q * 2;
        } else {
            s -= Math.min(60, Math.round(q * 2.2));
        }

        double speedKB = Math.max(0, c.avgSpeed) / 1024.0;
        if (speedKB > 0) s += Math.min(6.0, Math.log10(speedKB + 1) * 1.8);

        if (qInfo != null && qInfo.hasQuery) {
            String fullRaw = c.filename == null ? "" : c.filename;
            int level = matchQueryLevel(fullRaw, qInfo);
            if (level == 2) s += 400.0;
            else if (level == 1) s += 180.0;

            String baseRaw = c.title == null ? "" : c.title;
            PathIndex baseIdx = buildPathSearchIndex(baseRaw);
            List<String> terms = qInfo.exactTerms;
            if (!terms.isEmpty()) {
                int baseHits = 0;
                for (String t : terms) {
                    boolean hit = baseIdx.tokens.contains(t);
                    if (!hit && t.length() >= 2) {
                        for (String tok : baseIdx.list) {
                            if (tok.startsWith(t)) { hit = true; break; }
                        }
                    }
                    if (hit) baseHits++;
                }
                s += ((double) baseHits / terms.size()) * 5.0;
            }
        }

        if (c.duration > 0) s += 1.5;
        if (c.username != null && c.username.startsWith("@")) s -= 6.0;
        return Math.round(s * 10.0) / 10.0;
    }

    static List<Group> groupAndRank(List<Candidate> raw, String query, String format,
                                    int minBitrate, boolean freeSlotOnly, int limit) {
        return groupAndRank(raw, query, format, minBitrate, 0, freeSlotOnly, limit);
    }

    static List<Group> groupAndRank(List<Candidate> raw, String query, String format,
                                    int minBitrate, int maxBitrate, boolean freeSlotOnly, int limit) {
        Map<String, Group> map = new LinkedHashMap<>();
        String fmt = format == null ? "all" : format.toLowerCase(Locale.US);
        QueryInfo qInfo = analyzeSearchQuery(query);

        for (Candidate c : raw) {
            if (c == null || c.filename == null || !AUDIO_EXTS.contains(c.ext)) continue;
            if (!"all".equals(fmt)) {
                if ("lossless".equals(fmt) && !c.lossless) continue;
                if (!"lossless".equals(fmt) && !fmt.equals(c.ext)) continue;
            }
            if (minBitrate > 0 && !c.lossless && c.bitrate < minBitrate) continue;
            if (maxBitrate > 0) {
                if (c.lossless) continue;
                if (c.bitrate > maxBitrate) continue;
                if (c.bitrate == 0 && c.size > 6_500_000L) continue;
            }
            if (freeSlotOnly && !c.slotFree) continue;

            int level = qInfo.hasQuery ? matchQueryLevel(c.filename, qInfo) : 2;
            if (qInfo.hasQuery && level == 0) continue;
            c.matchLevel = level;
            c.score = score(c, qInfo);
            String key = c.normKey;
            Group g = map.get(key);
            if (g == null) {
                g = new Group(key);
                g.matchLevel = level;
                map.put(key, g);
            } else if (level > g.matchLevel) {
                g.matchLevel = level;
            }
            g.peers.add(c);
        }

        List<Group> out = new ArrayList<>(map.values());
        for (Group g : out) {
            g.peers.sort((a, b) -> {
                int cmp = Integer.compare(b.matchLevel, a.matchLevel);
                return cmp != 0 ? cmp : Double.compare(b.score, a.score);
            });
            g.best = g.peers.get(0);
            g.matchLevel = g.best.matchLevel;
            g.title = g.best.title;
            g.album = g.best.album;
            g.duration = g.best.duration;
            int free = 0;
            boolean loss = false;
            for (Candidate p : g.peers) {
                if (p.slotFree) free++;
                if (p.lossless) loss = true;
            }
            g.freeSlotCount = free;
            g.hasLossless = loss;
        }

        out.sort(Comparator.<Group>comparingInt(g -> g.matchLevel).reversed()
                .thenComparing(Comparator.<Group>comparingDouble(g -> g.best.score).reversed())
                .thenComparing(Comparator.<Group>comparingInt(g -> g.freeSlotCount).reversed()));

        if (limit > 0 && out.size() > limit) return out.subList(0, limit);
        return out;
    }

    private static double fallbackRank(Candidate c) {
        return (c.slotFree ? 1000.0 : 0.0)
                - Math.min(600.0, Math.max(0, c.queueLen) * 15.0)
                + score(c, "");
    }

    static Candidate nextFallback(List<Candidate> candidates, Set<String> triedKeys) {
        if (candidates == null || candidates.isEmpty()) return null;
        List<Candidate> sorted = new ArrayList<>(candidates);
        sorted.sort((a, b) -> Double.compare(fallbackRank(b), fallbackRank(a)));
        for (Candidate c : sorted) {
            String key = c.username + "\0" + c.filename;
            if (!triedKeys.contains(key)) return c;
        }
        return null;
    }
}
