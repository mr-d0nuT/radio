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

    private SoulseekRanking() {}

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

    static String normalizeTrackKey(String filename) {
        String name = SoulseekProtocol.stripExt(SoulseekProtocol.splitVirtualPath(filename)[1]);
        String s = name.replaceFirst("(?i)^(?:(?:cd|disc)\\s*\\d+\\s*[-._]\\s*|\\d{1,2}\\s*-\\s*)?\\d{1,3}\\s*[-._)]\\s*", "");
        s = s.replaceAll("(?i)\\[[^\\]]*\\]|\\([^)]*(?:flac|320|mp3|v0|remaster|original\\s+mix|album\\s+version|single\\s+version|radio\\s+edit|official\\s*(?:music\\s*)?(?:video|audio)|lyric\\s*video|lyrics?|visualizer|web|cd)[^)]*\\)", " ");
        s = s.replaceAll("(?i)\\s+[-–—]\\s+(?:\\d{4}\\s*[-–—]?\\s*)?(?:digital(?:ly)?\\s+)?remaster(?:ed|izado|izada|itzat)?(?:\\s+\\d{4})?\\s*$", " ");
        return foldSearchText(s);
    }

    static double score(Candidate c, String query) {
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
            s -= 40;
        }
        if (isAudioFile(c.filename) && !c.playable) {
            s -= 25;
        }
        if (c.size > 0 && c.size < 100_000L) {
            s -= 30;
        }

        if (c.slotFree) s += 26;
        int q = Math.max(0, c.queueLen);
        if (c.slotFree && q == 0) s += 10;
        else if (q == 0) s += 6;
        else if (q <= 2) s += 4 - q * 2;
        else s -= Math.min(48, Math.round(q * 1.8));

        double speedKB = Math.max(0, c.avgSpeed) / 1024.0;
        if (speedKB > 0) s += Math.min(18, Math.log10(speedKB + 1) * 5);

        if (query != null && !query.trim().isEmpty()) {
            String fullRaw = c.filename == null ? "" : c.filename;
            String baseRaw = c.title == null ? "" : c.title;
            String hayFull = foldSearchText(fullRaw) + " " + foldSearchText(fullRaw.replaceAll("['’‘`´ʼ‛′＇]", " "));
            String hayBase = foldSearchText(baseRaw) + " " + foldSearchText(baseRaw.replaceAll("['’‘`´ʼ‛′＇]", " "));
            String foldedQ = foldSearchText(query);
            String[] terms = foldedQ.isEmpty() ? new String[0] : foldedQ.split("\\s+");
            if (terms.length > 0) {
                int fullHits = 0;
                int baseHits = 0;
                for (String t : terms) {
                    if (hayFull.contains(t)) fullHits++;
                    if (hayBase.contains(t)) baseHits++;
                }
                s += ((double) fullHits / terms.length) * 10.0 + ((double) baseHits / terms.length) * 8.0;
            }
        }

        if (c.duration > 0) s += 2;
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

            c.score = score(c, query);
            String key = c.normKey;
            Group g = map.get(key);
            if (g == null) {
                g = new Group(key);
                map.put(key, g);
            }
            g.peers.add(c);
        }

        List<Group> out = new ArrayList<>(map.values());
        for (Group g : out) {
            g.peers.sort((a, b) -> Double.compare(b.score, a.score));
            g.best = g.peers.get(0);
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

        out.sort(Comparator.<Group>comparingDouble(g -> g.best.score).reversed()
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
