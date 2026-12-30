package cat.mrdonut.radio;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Fonts obertes d'àudio lliure de DRM i lector públic d'enllaços musicals en Java pur
 * (zero dependències d'Android ni org.json, perquè també funcioni als tests JUnit de JVM).
 */
final class FontsObertes {

    private static final String UA = "DonutRadio-Android/2.1 (+https://github.com/mr-d0nuT/radio)";
    private static final String UA_BROWSER = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36";

    private static final Set<String> PLAYABLE_EXTS = new HashSet<>(Arrays.asList(
            "flac", "wav", "mp3", "m4a", "aac", "ogg", "opus"
    ));

    private static final Pattern SPOTIFY_URI = Pattern.compile("^spotify:(playlist|album):([A-Za-z0-9]{15,32})$", Pattern.CASE_INSENSITIVE);
    private static final Pattern SPOTIFY_URL = Pattern.compile("^https?://open\\.spotify\\.com/(?:intl-[a-z]{2}(?:-[a-z]{2})?/)?(?:embed/)?(playlist|album)/([A-Za-z0-9]{15,32})", Pattern.CASE_INSENSITIVE);
    private static final Pattern BANDCAMP_URL = Pattern.compile("^https?://([a-z0-9-]+\\.bandcamp\\.com)/(album|track)/([a-z0-9_-]+)", Pattern.CASE_INSENSITIVE);
    private static final Pattern MUSICBRAINZ_URL = Pattern.compile("^https?://(?:beta\\.)?musicbrainz\\.org/(release|recording)/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})", Pattern.CASE_INSENSITIVE);
    private static final Pattern YOUTUBE_URL = Pattern.compile("^https?://(?:(?:www|m|music)\\.)?(?:youtube\\.com/(?:watch\\?[^\\s]*\\bv=|shorts/)|youtu\\.be/)([A-Za-z0-9_-]{11})", Pattern.CASE_INSENSITIVE);
    private static final Pattern SOUNDCLOUD_URL = Pattern.compile("^https?://(?:(?:www|m|on)\\.)?soundcloud\\.com/([A-Za-z0-9_-]+)(?:/(sets)/([A-Za-z0-9_-]+)|/([A-Za-z0-9_-]+))?", Pattern.CASE_INSENSITIVE);

    private static final Pattern NEXT_DATA = Pattern.compile("<script\\s+id=\"__NEXT_DATA__\"\\s+type=\"application/json\">([\\s\\S]*?)</script>", Pattern.CASE_INSENSITIVE);
    private static final Pattern INITIAL_STATE = Pattern.compile("<script\\s+id=\"initial-state\"\\s+type=\"text/plain\">([\\s\\S]*?)</script>", Pattern.CASE_INSENSITIVE);
    private static final Pattern LD_JSON = Pattern.compile("<script[^>]+type=[\"']application/ld\\+json[\"'][^>]*>([\\s\\S]*?)</script>", Pattern.CASE_INSENSITIVE);
    private static final Pattern TRALBUM_ATTR = Pattern.compile("data-tralbum=\"([^\"]+)\"", Pattern.CASE_INSENSITIVE);
    private static final Pattern ISO_DUR = Pattern.compile("^P(?:(\\d+)D)?T?(?:(\\d+)H)?(?:(\\d+)M)?(?:(\\d+(?:\\.\\d+)?)S)?$", Pattern.CASE_INSENSITIVE);
    private static final Pattern VIDEO_NOISE = Pattern.compile(
            "\\s*(?:[(\\[]\\s*(?:official\\s*(?:music\\s*)?(?:video|audio|lyric\\s*video|visualizer)|music\\s*video|lyric\\s*video|lyrics?|letra|visualizer|audio(?:\\s+oficial)?|video\\s+oficial|full\\s+(?:video|audio|album)|hd|hq|4k(?:\\s+remaster)?|mv|clip\\s+officiel)\\s*[)\\]]|[-–—|]\\s*(?:official\\s*(?:music\\s*)?(?:video|audio|lyric\\s*video|visualizer)|video\\s+oficial|lyric\\s*video|lyrics?|visualizer)\\s*$)",
            Pattern.CASE_INSENSITIVE
    );

    private FontsObertes() {}

    static final class TrackInfo {
        final String title;
        final String artist;
        final int duration;
        final long durationMs;
        final String query;
        final String cover;

        TrackInfo(String title, String artist, int duration, long durationMs, String query, String cover) {
            this.title = title;
            this.artist = artist;
            this.duration = duration;
            this.durationMs = durationMs;
            this.query = query;
            this.cover = cover == null ? "" : cover;
        }
    }

    static final class ParsedLink {
        final String type;
        final String source;
        final String name;
        final String cover;
        final List<TrackInfo> tracks;

        ParsedLink(String type, String source, String name, String cover, List<TrackInfo> tracks) {
            this.type = type;
            this.source = source;
            this.name = name;
            this.cover = cover == null ? "" : cover;
            this.tracks = tracks;
        }
    }

    // ---------- Validació segura d'URLs d'àudio ----------

    static boolean esUrlAudioSegura(String rawUrl, boolean allowLoopback) {
        if (rawUrl == null || rawUrl.isEmpty()) return false;
        URL u;
        try { u = new URL(rawUrl); } catch (Exception e) { return false; }
        String proto = u.getProtocol() == null ? "" : u.getProtocol().toLowerCase(Locale.US);
        String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.US);
        if (host.startsWith("[") && host.endsWith("]")) host = host.substring(1, host.length() - 1);
        if (host.isEmpty()) return false;
        if (u.getUserInfo() != null && !u.getUserInfo().isEmpty()) return false;

        if (allowLoopback && ("http".equals(proto) || "https".equals(proto))) {
            if ("127.0.0.1".equals(host) || "localhost".equals(host) || "::1".equals(host)) return true;
        }
        if (!"https".equals(proto)) return false;
        if ("localhost".equals(host) || host.endsWith(".localhost") || host.endsWith(".local")
                || "::1".equals(host) || "::".equals(host)) return false;
        if (host.matches("^\\d+\\.\\d+\\.\\d+\\.\\d+$")) {
            String[] p = host.split("\\.");
            int a = Integer.parseInt(p[0]);
            int b = Integer.parseInt(p[1]);
            if (a == 10 || a == 127 || a == 0) return false;
            if (a == 169 && b == 254) return false;
            if (a == 192 && b == 168) return false;
            if (a == 172 && b >= 16 && b <= 31) return false;
            if (a == 100 && b >= 64 && b <= 127) return false;
        }
        if (host.contains(":")) {
            try {
                InetAddress addr = InetAddress.getByName(host);
                if (addr.isLoopbackAddress() || addr.isLinkLocalAddress() || addr.isSiteLocalAddress() || addr.isAnyLocalAddress()) {
                    return false;
                }
            } catch (Exception e) {
                return false;
            }
        }
        return true;
    }

    // ---------- Cerca d'àudio obert ----------

    static List<SoulseekRanking.Candidate> cercaTotes(String query, ExecutorService exec, boolean allowLoopback) {
        String q = query == null ? "" : query.trim();
        if (q.length() < 2) return Collections.emptyList();
        List<Callable<List<SoulseekRanking.Candidate>>> tasks = Arrays.asList(
                () -> cercaArchiveOrg(q, allowLoopback),
                () -> cercaHearThis(q, allowLoopback),
                () -> cercaWikimedia(q, allowLoopback)
        );
        List<SoulseekRanking.Candidate> out = new ArrayList<>();
        try {
            List<Future<List<SoulseekRanking.Candidate>>> futures = exec.invokeAll(tasks, 6, TimeUnit.SECONDS);
            for (Future<List<SoulseekRanking.Candidate>> f : futures) {
                if (f.isDone() && !f.isCancelled()) {
                    try {
                        List<SoulseekRanking.Candidate> part = f.get();
                        if (part != null) out.addAll(part);
                    } catch (Exception ignored) {}
                }
            }
        } catch (Exception ignored) {}
        return out;
    }

    static List<SoulseekRanking.Candidate> cercaArchiveOrg(String query, boolean allowLoopback) {
        String[] rawTokens = query.trim().split("\\s+");
        List<String> toks = new ArrayList<>();
        for (String t : rawTokens) {
            String c = t.replace("\"", "").replace("\\", "").trim();
            if (c.length() >= 2) toks.add("\"" + c + "\"");
            if (toks.size() >= 8) break;
        }
        if (toks.isEmpty()) return Collections.emptyList();
        String lucene = "mediatype:(audio) AND NOT collection:(samples_only) AND (" + String.join(" AND ", toks) + ")";
        String searchUrl = "https://archive.org/advancedsearch.php?q=" + urlEnc(lucene)
                + "&fl[]=identifier&fl[]=title&fl[]=creator&rows=3&page=1&output=json";
        Object rootObj = fetchJson(searchUrl, UA, 5500);
        Map<String, Object> resp = asMap(getObj(asMap(rootObj), "response"));
        List<Object> docs = asList(getObj(resp, "docs"));
        if (docs.isEmpty()) return Collections.emptyList();

        List<SoulseekRanking.Candidate> out = new ArrayList<>();
        int countDocs = Math.min(3, docs.size());
        for (int i = 0; i < countDocs; i++) {
            Map<String, Object> doc = asMap(docs.get(i));
            String id = asStr(getObj(doc, "identifier")).trim();
            if (id.isEmpty() || !id.matches("^[\\w.-]+$")) continue;
            Map<String, Object> meta = asMap(fetchJson("https://archive.org/metadata/" + urlEnc(id), UA, 5500));
            List<Object> files = asList(getObj(meta, "files"));
            if (files.isEmpty()) continue;
            Map<String, Object> md = asMap(getObj(meta, "metadata"));
            String creator = cleanFilePart(firstStr(getObj(md, "creator"), asStr(getObj(doc, "creator"))), 70);
            String album = cleanFilePart(firstStr(getObj(md, "title"), asStr(getObj(doc, "title"))), 80);
            if ("Audio".equals(album)) album = cleanFilePart(id, 80);

            Map<String, Map<String, Object>> bestByStem = new LinkedHashMap<>();
            Map<String, Integer> rankByStem = new LinkedHashMap<>();
            for (Object fo : files) {
                Map<String, Object> f = asMap(fo);
                String name = asStr(getObj(f, "name"));
                if (name.isEmpty()) continue;
                String priv = asStr(getObj(f, "private"));
                if ("true".equalsIgnoreCase(priv)) continue;
                String ext = extOf(name, "");
                if (!PLAYABLE_EXTS.contains(ext)) continue;
                String fmt = asStr(getObj(f, "format")).toLowerCase(Locale.US);
                if (name.toLowerCase(Locale.US).endsWith("_64kb.mp3") || fmt.contains("sample")) continue;
                long size = asLong(getObj(f, "size"));
                if (size > 0 && size < 70_000L) continue;
                String orig = asStr(getObj(f, "original"));
                String base = (orig.isEmpty() ? name : orig)
                        .replaceAll("(?i)\\.[a-z0-9]{2,5}$", "")
                        .replaceAll("(?i)_(?:vbr|64kb|128kb)$", "")
                        .toLowerCase(Locale.US);
                int rank = "flac".equals(ext) ? 5 : "wav".equals(ext) ? 4
                        : (fmt.contains("320") || fmt.contains("vbr")) ? 3 : "mp3".equals(ext) ? 2 : 1;
                Integer prev = rankByStem.get(base);
                if (prev == null || rank > prev) {
                    rankByStem.put(base, rank);
                    bestByStem.put(base, f);
                }
            }

            int added = 0;
            for (Map<String, Object> f : bestByStem.values()) {
                if (added >= 10) break;
                String name = asStr(getObj(f, "name"));
                String ext = extOf(name, "");
                long size = asLong(getObj(f, "size"));
                String fTitle = asStr(getObj(f, "title"));
                if (fTitle.isEmpty()) {
                    int slash = name.lastIndexOf('/');
                    String bn = slash >= 0 ? name.substring(slash + 1) : name;
                    fTitle = bn.replaceAll("(?i)\\.[a-z0-9]{2,5}$", "");
                }
                String cleanTitle = cleanFilePart(fTitle, 95);
                String fArtist = cleanFilePart(firstStr(getObj(f, "creator"), creator), 65);
                String disp = (!fArtist.isEmpty() && !"Audio".equals(fArtist)
                        && !cleanTitle.toLowerCase(Locale.US).contains(fArtist.toLowerCase(Locale.US)))
                        ? (fArtist + " - " + cleanTitle) : cleanTitle;
                int dur = parseDuration(asStr(getObj(f, "length")));
                boolean lossless = "flac".equals(ext) || "wav".equals(ext);
                int br = lossless ? 0 : (int) asLong(getObj(f, "bitrate"));
                if (!lossless && br <= 0) {
                    br = (dur > 0 && size > 0) ? (int) Math.min(320L, Math.round((size * 8.0) / dur / 1000.0)) : 192;
                }
                String dlUrl = "https://archive.org/download/" + urlEnc(id) + "/" + encodePathSegments(name);
                if (!esUrlAudioSegura(dlUrl, allowLoopback)) continue;
                String fmt = asStr(getObj(f, "format")).toLowerCase(Locale.US);
                out.add(new SoulseekRanking.Candidate(
                        "@archive.org",
                        "Archive.org\\" + album + "\\" + disp + "." + ext,
                        size, br, dur, fmt.contains("vbr"), "flac".equals(ext) ? 16 : 0,
                        true, 1_400_000L, 0
                ).withUrl(dlUrl));
                added++;
            }
        }
        return out;
    }

    static List<SoulseekRanking.Candidate> cercaHearThis(String query, boolean allowLoopback) {
        String apiUrl = "https://api-v2.hearthis.at/search/?t=" + urlEnc(query) + "&page=1&count=12";
        List<Object> items = asList(fetchJson(apiUrl, UA, 5500));
        if (items.isEmpty()) return Collections.emptyList();
        List<SoulseekRanking.Candidate> out = new ArrayList<>();
        for (Object io : items) {
            Map<String, Object> item = asMap(io);
            boolean canDl = "1".equals(asStr(getObj(item, "downloadable"))) && !asStr(getObj(item, "download_url")).isEmpty();
            String rawUrl = canDl ? asStr(getObj(item, "download_url")) : asStr(getObj(item, "stream_url"));
            if (!esUrlAudioSegura(rawUrl, allowLoopback)) continue;
            String ext = extOf(canDl ? firstStr(getObj(item, "download_filename"), rawUrl) : rawUrl, "mp3");
            if (ext.isEmpty() || !PLAYABLE_EXTS.contains(ext)) ext = "mp3";
            int dur = parseDuration(asStr(getObj(item, "duration")));
            if (dur > 0 && dur < 20) continue;
            String title = cleanFilePart(asStr(getObj(item, "title")), 95);
            Map<String, Object> user = asMap(getObj(item, "user"));
            String artist = cleanFilePart(asStr(getObj(user, "username")), 65);
            String genre = cleanFilePart(firstStr(getObj(item, "genre"), artist), 60);
            int br = ("flac".equals(ext) || "wav".equals(ext)) ? 0 : 256;
            long approxSize = dur > 0 ? Math.round((dur * (br > 0 ? br : 800) * 1000.0) / 8.0) : 0L;
            String disp = (!artist.isEmpty() && !"Audio".equals(artist)
                    && !title.toLowerCase(Locale.US).contains(artist.toLowerCase(Locale.US)))
                    ? (artist + " - " + title) : title;
            out.add(new SoulseekRanking.Candidate(
                    "@hearthis.at",
                    "HearThis\\" + genre + "\\" + disp + "." + ext,
                    approxSize, br, dur, false, 0, true, 1_200_000L, 0
            ).withUrl(rawUrl));
        }
        return out;
    }

    static List<SoulseekRanking.Candidate> cercaWikimedia(String query, boolean allowLoopback) {
        String apiUrl = "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=10"
                + "&gsrsearch=" + urlEnc("filetype:audio " + query) + "&prop=imageinfo&iiprop=url|size|mime&format=json";
        Map<String, Object> root = asMap(fetchJson(apiUrl, UA, 5500));
        Map<String, Object> pages = asMap(getObj(asMap(getObj(root, "query")), "pages"));
        if (pages.isEmpty()) return Collections.emptyList();
        List<SoulseekRanking.Candidate> out = new ArrayList<>();
        for (Object po : pages.values()) {
            Map<String, Object> page = asMap(po);
            List<Object> ii = asList(getObj(page, "imageinfo"));
            if (ii.isEmpty()) continue;
            Map<String, Object> info = asMap(ii.get(0));
            String url = asStr(getObj(info, "url"));
            if (!esUrlAudioSegura(url, allowLoopback)) continue;
            long size = asLong(getObj(info, "size"));
            if (size > 0 && size < 60_000L) continue;
            String ext = extOf(url, "");
            if (!PLAYABLE_EXTS.contains(ext)) continue;
            String rawTitle = asStr(getObj(page, "title"))
                    .replaceFirst("(?i)^File:", "")
                    .replaceAll("(?i)\\.[a-z0-9]{2,5}$", "");
            String clean = cleanFilePart(rawTitle, 105);
            int br = ("flac".equals(ext) || "wav".equals(ext)) ? 0 : 192;
            out.add(new SoulseekRanking.Candidate(
                    "@wikimedia.org",
                    "Wikimedia\\Commons\\" + clean + "." + ext,
                    size, br, 0, false, "flac".equals(ext) ? 16 : 0, true, 1_500_000L, 0
            ).withUrl(url));
        }
        return out;
    }

    // ---------- Lector multiplataforma d'enllaços musicals ----------

    static ParsedLink llegeixEnllacPublic(String rawUrl) throws IOException {
        String s = rawUrl == null ? "" : rawUrl.trim();
        Matcher sp = SPOTIFY_URI.matcher(s);
        if (!sp.find()) sp = SPOTIFY_URL.matcher(s);
        if (sp.find()) {
            String type = sp.group(1).toLowerCase(Locale.US);
            String id = sp.group(2);
            String html = fetchText("https://open.spotify.com/embed/" + type + "/" + id, UA_BROWSER, "text/html", 12_000);
            return parseSpotifyHtml(html, type);
        }

        Matcher bc = BANDCAMP_URL.matcher(s);
        if (bc.find()) {
            String host = bc.group(1).toLowerCase(Locale.US);
            String type = bc.group(2).toLowerCase(Locale.US);
            String slug = bc.group(3);
            String html = fetchText("https://" + host + "/" + type + "/" + slug, UA_BROWSER, "text/html", 12_000);
            return parseBandcampHtml(html, type);
        }

        Matcher mb = MUSICBRAINZ_URL.matcher(s);
        if (mb.find()) {
            String kind = mb.group(1).toLowerCase(Locale.US);
            String id = mb.group(2).toLowerCase(Locale.US);
            String inc = "release".equals(kind) ? "recordings+artist-credits" : "artist-credits+releases";
            String json = fetchText("https://musicbrainz.org/ws/2/" + kind + "/" + id + "?inc=" + inc + "&fmt=json", UA, "application/json", 12_000);
            return parseMusicBrainzJson(parseJson(json), kind, id);
        }

        boolean isYt = YOUTUBE_URL.matcher(s).find();
        boolean isSc = !isYt && SOUNDCLOUD_URL.matcher(s).find();
        if (isYt || isSc) {
            String oembed = (isYt ? "https://www.youtube.com/oembed?format=json&url=" : "https://soundcloud.com/oembed?format=json&url=") + urlEnc(s);
            Map<String, Object> d = asMap(fetchJson(oembed, UA_BROWSER, 10_000));
            String[] meta = netejaMetaVideo(asStr(getObj(d, "title")), asStr(getObj(d, "author_name")));
            if (meta[1].isEmpty()) throw new IOException("No se pudo leer el título del enlace");
            String thumb = asStr(getObj(d, "thumbnail_url"));
            String cover = thumb.startsWith("https:") ? thumb : "";
            TrackInfo t = new TrackInfo(meta[1], meta[0], 0, 0L, meta[2], cover);
            return new ParsedLink("track", isYt ? "YouTube" : "SoundCloud", meta[2], cover, Collections.singletonList(t));
        }

        throw new IOException("Enlace no compatible");
    }

    static ParsedLink parseSpotifyHtml(String html, String fallbackType) throws IOException {
        Map<String, Object> entity = null;
        Matcher dm = NEXT_DATA.matcher(html == null ? "" : html);
        if (dm.find()) {
            Map<String, Object> root = asMap(parseJson(dm.group(1)));
            entity = asMap(getObj(asMap(getObj(asMap(getObj(asMap(getObj(root, "props")), "pageProps")), "state")), "data"));
            entity = asMap(getObj(entity, "entity"));
        } else {
            Matcher im = INITIAL_STATE.matcher(html == null ? "" : html);
            if (im.find()) {
                byte[] dec = Base64.getDecoder().decode(im.group(1).trim());
                Map<String, Object> st = asMap(parseJson(new String(dec, StandardCharsets.UTF_8)));
                Map<String, Object> items = asMap(getObj(asMap(getObj(st, "entities")), "items"));
                if (!items.isEmpty()) entity = asMap(items.values().iterator().next());
            }
        }
        if (entity == null || entity.isEmpty()) throw new IOException("No se pudo leer la lista de Spotify");
        String name = cleanText(firstStr(getObj(entity, "name"), asStr(getObj(entity, "title"))));
        if (name.isEmpty()) name = "Spotify Playlist";
        String cover = "";
        List<Object> viImgs = asList(getObj(asMap(getObj(entity, "visualIdentity")), "image"));
        if (!viImgs.isEmpty()) cover = asStr(getObj(asMap(viImgs.get(0)), "url"));
        if (cover.isEmpty()) {
            List<Object> ca = asList(getObj(asMap(getObj(entity, "coverArt")), "sources"));
            if (!ca.isEmpty()) cover = asStr(getObj(asMap(ca.get(0)), "url"));
        }
        List<Object> tl = asList(getObj(entity, "trackList"));
        List<TrackInfo> tracks = new ArrayList<>();
        for (Object io : tl) {
            Map<String, Object> item = asMap(io);
            String title = cleanText(firstStr(getObj(item, "title"), asStr(getObj(item, "name"))));
            if (title.isEmpty()) continue;
            String artist = cleanText(asStr(getObj(item, "subtitle")));
            long durMs = asLong(getObj(item, "duration"));
            int dur = durMs > 0 ? Math.round(durMs / 1000f) : 0;
            String firstArt = artist.split(",")[0].trim();
            String q = cleanText(firstArt + " " + title);
            tracks.add(new TrackInfo(title, artist, dur, durMs, q, ""));
        }
        if (tracks.isEmpty()) throw new IOException("La lista está vacía o no es pública");
        String type = cleanText(asStr(getObj(entity, "type")));
        return new ParsedLink(type.isEmpty() ? fallbackType : type, "Spotify", name, cover, tracks);
    }

    static ParsedLink parseBandcampHtml(String html, String fallbackType) throws IOException {
        String src = html == null ? "" : html;
        Matcher lm = LD_JSON.matcher(src);
        while (lm.find()) {
            Map<String, Object> ld = asMap(parseJson(lm.group(1).trim()));
            String kind = asStr(getObj(ld, "@type"));
            if (!kind.toLowerCase(Locale.US).contains("musicalbum") && !kind.toLowerCase(Locale.US).contains("musicrecording")) {
                continue;
            }
            String albumArtist = cleanText(asStr(getObj(asMap(getObj(ld, "byArtist")), "name")));
            String name = cleanText(firstStr(getObj(ld, "name"), "Bandcamp"));
            String rawImg = firstStr(getObj(ld, "image"), "");
            String cover = rawImg.startsWith("https:") ? rawImg : "";

            if (kind.toLowerCase(Locale.US).contains("musicrecording")) {
                int dur = parseIsoDuration(asStr(getObj(ld, "duration")));
                String q = cleanText(albumArtist + " " + name);
                TrackInfo ti = new TrackInfo(name, albumArtist, dur, dur * 1000L, q, cover);
                return new ParsedLink("track", "Bandcamp", albumArtist.isEmpty() ? name : (albumArtist + " - " + name), cover, Collections.singletonList(ti));
            }
            List<Object> list = asList(getObj(asMap(getObj(ld, "track")), "itemListElement"));
            List<TrackInfo> tracks = new ArrayList<>();
            for (Object eo : list) {
                Map<String, Object> el = asMap(eo);
                Map<String, Object> item = el.containsKey("item") ? asMap(getObj(el, "item")) : el;
                String title = cleanText(asStr(getObj(item, "name")));
                if (title.isEmpty()) continue;
                String tArt = cleanText(asStr(getObj(asMap(getObj(item, "byArtist")), "name")));
                if (tArt.isEmpty()) tArt = albumArtist;
                int dur = parseIsoDuration(asStr(getObj(item, "duration")));
                String q = cleanText(tArt.split(",")[0].trim() + " " + title);
                tracks.add(new TrackInfo(title, tArt, dur, dur * 1000L, q, cover));
            }
            if (!tracks.isEmpty()) return new ParsedLink("album", "Bandcamp", name, cover, tracks);
        }

        Matcher tm = TRALBUM_ATTR.matcher(src);
        if (tm.find()) {
            Map<String, Object> tr = asMap(parseJson(unescapeHtml(tm.group(1))));
            List<Object> info = asList(getObj(tr, "trackinfo"));
            if (!info.isEmpty()) {
                String artist = cleanText(asStr(getObj(tr, "artist")));
                String name = cleanText(firstStr(getObj(asMap(getObj(tr, "current")), "title"), "Bandcamp"));
                long artId = asLong(getObj(tr, "art_id"));
                String cover = artId > 0 ? ("https://f4.bcbits.com/img/a" + artId + "_16.jpg") : "";
                List<TrackInfo> tracks = new ArrayList<>();
                for (Object to : info) {
                    Map<String, Object> t = asMap(to);
                    String title = cleanText(asStr(getObj(t, "title")));
                    if (title.isEmpty()) continue;
                    String tArt = cleanText(firstStr(getObj(t, "artist"), artist));
                    int dur = (int) Math.round(asDouble(getObj(t, "duration")));
                    String q = cleanText(tArt.split(",")[0].trim() + " " + title);
                    tracks.add(new TrackInfo(title, tArt, dur, dur * 1000L, q, cover));
                }
                if (!tracks.isEmpty()) {
                    String type = ("track".equals(fallbackType) && tracks.size() == 1) ? "track" : "album";
                    return new ParsedLink(type, "Bandcamp", name, cover, tracks);
                }
            }
        }
        throw new IOException("No se pudo leer el enlace de Bandcamp");
    }

    static ParsedLink parseMusicBrainzJson(Object parsed, String kind, String mbid) throws IOException {
        Map<String, Object> data = asMap(parsed);
        if (data.isEmpty()) throw new IOException("Respuesta inválida de MusicBrainz");
        if ("recording".equals(kind)) {
            String title = cleanText(asStr(getObj(data, "title")));
            if (title.isEmpty()) throw new IOException("Grabación no disponible");
            String artist = joinMbCredits(asList(getObj(data, "artist-credit")));
            long durMs = asLong(getObj(data, "length"));
            int dur = durMs > 0 ? Math.round(durMs / 1000f) : 0;
            List<Object> rels = asList(getObj(data, "releases"));
            String relId = rels.isEmpty() ? "" : asStr(getObj(asMap(rels.get(0)), "id"));
            String cover = relId.isEmpty() ? "" : ("https://coverartarchive.org/release/" + relId + "/front-500");
            String q = cleanText(artist.split(",")[0].trim() + " " + title);
            return new ParsedLink("track", "MusicBrainz", artist.isEmpty() ? title : (artist + " - " + title), cover,
                    Collections.singletonList(new TrackInfo(title, artist, dur, durMs, q, cover)));
        }
        String name = cleanText(firstStr(getObj(data, "title"), "MusicBrainz Release"));
        String relArtist = joinMbCredits(asList(getObj(data, "artist-credit")));
        String cover = mbid.isEmpty() ? "" : ("https://coverartarchive.org/release/" + mbid + "/front-500");
        List<TrackInfo> tracks = new ArrayList<>();
        for (Object mo : asList(getObj(data, "media"))) {
            for (Object to : asList(getObj(asMap(mo), "tracks"))) {
                Map<String, Object> t = asMap(to);
                Map<String, Object> rec = asMap(getObj(t, "recording"));
                String title = cleanText(firstStr(getObj(t, "title"), asStr(getObj(rec, "title"))));
                if (title.isEmpty()) continue;
                String art = joinMbCredits(asList(getObj(t, "artist-credit")));
                if (art.isEmpty()) art = joinMbCredits(asList(getObj(rec, "artist-credit")));
                if (art.isEmpty()) art = relArtist;
                long durMs = asLong(getObj(t, "length"));
                if (durMs <= 0) durMs = asLong(getObj(rec, "length"));
                int dur = durMs > 0 ? Math.round(durMs / 1000f) : 0;
                String q = cleanText(art.split(",")[0].trim() + " " + title);
                tracks.add(new TrackInfo(title, art, dur, durMs, q, cover));
            }
        }
        if (tracks.isEmpty()) throw new IOException("El lanzamiento de MusicBrainz no tiene pistas");
        return new ParsedLink("album", "MusicBrainz", name, cover, tracks);
    }

    static String[] netejaMetaVideo(String rawTitle, String rawAuthor) {
        String author = cleanText(rawAuthor)
                .replaceAll("(?i)\\s+-\\s+Topic$", "")
                .replaceAll("(?i)(?<=\\p{L}{3})VEVO$", "")
                .replaceAll("(?i)\\s+Official(?:\\s+Channel)?$", "")
                .trim();
        String title = cleanText(rawTitle);
        for (int i = 0; i < 4; i++) {
            String next = VIDEO_NOISE.matcher(title).replaceAll(" ").replaceAll("\\s+", " ").trim();
            if (next.equals(title)) break;
            title = next;
        }
        String[] parts = title.split("\\s+[-–—]\\s+", 2);
        if (parts.length == 2 && !parts[0].trim().isEmpty() && !parts[1].trim().isEmpty()) {
            String left = cleanText(parts[0]);
            String right = cleanText(parts[1]).replaceAll("^[\"'«“](.+)[\"'»”]$", "$1").trim();
            return new String[]{left, right, cleanText(left.split(",")[0].trim() + " " + right)};
        }
        String cleanT = title.replaceAll("^[\"'«“](.+)[\"'»”]$", "$1").trim();
        return new String[]{author, cleanT, cleanText((author.isEmpty() ? "" : author.split(",")[0].trim() + " ") + cleanT)};
    }

    // ---------- Helpers HTTP & Text ----------

    private static String fetchText(String url, String ua, String accept, int timeoutMs) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setInstanceFollowRedirects(true);
        conn.setConnectTimeout(Math.min(8000, timeoutMs));
        conn.setReadTimeout(timeoutMs);
        conn.setRequestProperty("User-Agent", ua);
        conn.setRequestProperty("Accept", accept);
        try {
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) throw new IOException("HTTP " + code);
            try (InputStream in = conn.getInputStream()) {
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) != -1) {
                    if (bos.size() + n > 6 * 1024 * 1024) throw new IOException("Response too large");
                    bos.write(buf, 0, n);
                }
                return new String(bos.toByteArray(), StandardCharsets.UTF_8);
            }
        } finally {
            conn.disconnect();
        }
    }

    private static Object fetchJson(String url, String ua, int timeoutMs) {
        try {
            return parseJson(fetchText(url, ua, "application/json", timeoutMs));
        } catch (Exception e) {
            return null;
        }
    }

    private static String urlEnc(String s) {
        try {
            return URLEncoder.encode(s == null ? "" : s, "UTF-8").replace("+", "%20");
        } catch (Exception e) {
            return "";
        }
    }

    private static String encodePathSegments(String path) {
        String[] segs = (path == null ? "" : path).split("/");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < segs.length; i++) {
            if (i > 0) sb.append('/');
            sb.append(urlEnc(segs[i]));
        }
        return sb.toString();
    }

    private static String cleanText(String s) {
        return s == null ? "" : s.replace('\u00a0', ' ').replaceAll("\\s+", " ").trim();
    }

    private static String cleanFilePart(String s, int max) {
        String c = (s == null ? "" : s)
                .replaceAll("[\\u0000-\\u001f\\\\/:*?\"<>|]+", " ")
                .replaceAll("\\s+", " ")
                .trim();
        if (c.length() > max) c = c.substring(0, max).trim();
        return c.isEmpty() ? "Audio" : c;
    }

    private static String extOf(String nameOrUrl, String fallback) {
        String net = (nameOrUrl == null ? "" : nameOrUrl).split("[?#]")[0];
        int dot = net.lastIndexOf('.');
        if (dot >= 0 && dot < net.length() - 1) {
            String ext = net.substring(dot + 1).toLowerCase(Locale.US);
            if (SoulseekRanking.isAudioFile("x." + ext)) return ext;
        }
        return fallback == null ? "" : fallback.toLowerCase(Locale.US);
    }

    private static int parseDuration(String raw) {
        if (raw == null) return 0;
        String s = raw.trim();
        if (s.isEmpty()) return 0;
        if (s.matches("^\\d+(?::\\d{1,2}){1,2}(?:\\.\\d+)?$")) {
            String[] parts = s.split(":");
            double acc = 0;
            for (String p : parts) acc = acc * 60.0 + Double.parseDouble(p);
            return (int) Math.round(acc);
        }
        try {
            double v = Double.parseDouble(s);
            return v > 0 ? (int) Math.round(v) : 0;
        } catch (Exception e) {
            return 0;
        }
    }

    private static int parseIsoDuration(String raw) {
        if (raw == null) return 0;
        Matcher m = ISO_DUR.matcher(raw.trim());
        if (!m.find()) return 0;
        int d = m.group(1) == null ? 0 : Integer.parseInt(m.group(1));
        int h = m.group(2) == null ? 0 : Integer.parseInt(m.group(2));
        int min = m.group(3) == null ? 0 : Integer.parseInt(m.group(3));
        double sec = m.group(4) == null ? 0.0 : Double.parseDouble(m.group(4));
        return (int) Math.round(((d * 24 + h) * 60 + min) * 60 + sec);
    }

    private static String unescapeHtml(String s) {
        return (s == null ? "" : s)
                .replace("&quot;", "\"")
                .replace("&#39;", "'")
                .replace("&apos;", "'")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&amp;", "&");
    }

    private static String joinMbCredits(List<Object> credits) {
        if (credits.isEmpty()) return "";
        StringBuilder sb = new StringBuilder();
        for (Object co : credits) {
            Map<String, Object> c = asMap(co);
            String n = firstStr(getObj(c, "name"), asStr(getObj(asMap(getObj(c, "artist")), "name")));
            sb.append(n).append(asStr(getObj(c, "joinphrase")));
        }
        return cleanText(sb.toString());
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object o) {
        return (o instanceof Map) ? (Map<String, Object>) o : Collections.emptyMap();
    }

    @SuppressWarnings("unchecked")
    private static List<Object> asList(Object o) {
        return (o instanceof List) ? (List<Object>) o : Collections.emptyList();
    }

    private static Object getObj(Map<String, Object> m, String k) {
        return m == null ? null : m.get(k);
    }

    private static String asStr(Object o) {
        return o == null ? "" : String.valueOf(o);
    }

    private static String firstStr(Object o, String fallback) {
        if (o instanceof List) {
            List<?> l = (List<?>) o;
            return l.isEmpty() ? fallback : asStr(l.get(0));
        }
        String s = asStr(o);
        return s.isEmpty() ? fallback : s;
    }

    private static long asLong(Object o) {
        if (o instanceof Number) return ((Number) o).longValue();
        if (o == null) return 0L;
        try { return Math.round(Double.parseDouble(String.valueOf(o).trim())); } catch (Exception e) { return 0L; }
    }

    private static double asDouble(Object o) {
        if (o instanceof Number) return ((Number) o).doubleValue();
        if (o == null) return 0.0;
        try { return Double.parseDouble(String.valueOf(o).trim()); } catch (Exception e) { return 0.0; }
    }

    // ---------- Parser JSON lleuger en Java pur ----------

    static Object parseJson(String src) {
        if (src == null) return null;
        JsonReader r = new JsonReader(src);
        return r.readValue();
    }

    private static final class JsonReader {
        private final String s;
        private int i;

        JsonReader(String s) { this.s = s; }

        private void skipWs() {
            while (i < s.length()) {
                char c = s.charAt(i);
                if (c == ' ' || c == '\t' || c == '\r' || c == '\n') i++;
                else break;
            }
        }

        Object readValue() {
            skipWs();
            if (i >= s.length()) return null;
            char c = s.charAt(i);
            if (c == '{') return readObject();
            if (c == '[') return readArray();
            if (c == '"') return readString();
            if (c == 't' && s.startsWith("true", i)) { i += 4; return Boolean.TRUE; }
            if (c == 'f' && s.startsWith("false", i)) { i += 5; return Boolean.FALSE; }
            if (c == 'n' && s.startsWith("null", i)) { i += 4; return null; }
            return readNumber();
        }

        private Map<String, Object> readObject() {
            Map<String, Object> map = new LinkedHashMap<>();
            i++; // '{'
            skipWs();
            if (i < s.length() && s.charAt(i) == '}') { i++; return map; }
            while (i < s.length()) {
                skipWs();
                if (i >= s.length() || s.charAt(i) != '"') break;
                String key = readString();
                skipWs();
                if (i < s.length() && s.charAt(i) == ':') i++;
                Object val = readValue();
                map.put(key, val);
                skipWs();
                if (i < s.length() && s.charAt(i) == ',') { i++; continue; }
                if (i < s.length() && s.charAt(i) == '}') { i++; break; }
                break;
            }
            return map;
        }

        private List<Object> readArray() {
            List<Object> list = new ArrayList<>();
            i++; // '['
            skipWs();
            if (i < s.length() && s.charAt(i) == ']') { i++; return list; }
            while (i < s.length()) {
                list.add(readValue());
                skipWs();
                if (i < s.length() && s.charAt(i) == ',') { i++; continue; }
                if (i < s.length() && s.charAt(i) == ']') { i++; break; }
                break;
            }
            return list;
        }

        private String readString() {
            i++; // '"'
            StringBuilder sb = new StringBuilder();
            while (i < s.length()) {
                char c = s.charAt(i++);
                if (c == '"') break;
                if (c == '\\' && i < s.length()) {
                    char esc = s.charAt(i++);
                    switch (esc) {
                        case '"': case '\\': case '/': sb.append(esc); break;
                        case 'b': sb.append('\b'); break;
                        case 'f': sb.append('\f'); break;
                        case 'n': sb.append('\n'); break;
                        case 'r': sb.append('\r'); break;
                        case 't': sb.append('\t'); break;
                        case 'u':
                            if (i + 4 <= s.length()) {
                                try {
                                    sb.append((char) Integer.parseInt(s.substring(i, i + 4), 16));
                                } catch (Exception ignored) {}
                                i += 4;
                            }
                            break;
                        default: sb.append(esc); break;
                    }
                } else {
                    sb.append(c);
                }
            }
            return sb.toString();
        }

        private Number readNumber() {
            int start = i;
            while (i < s.length()) {
                char c = s.charAt(i);
                if ((c >= '0' && c <= '9') || c == '-' || c == '+' || c == '.' || c == 'e' || c == 'E') i++;
                else break;
            }
            String num = s.substring(start, i);
            try {
                if (num.contains(".") || num.contains("e") || num.contains("E")) return Double.parseDouble(num);
                return Long.parseLong(num);
            } catch (Exception e) {
                return 0L;
            }
        }
    }
}
