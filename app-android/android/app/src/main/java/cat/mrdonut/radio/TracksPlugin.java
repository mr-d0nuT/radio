package cat.mrdonut.radio;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Native Soulseek P2P plugin for Capacitor Android.
 * Lets radio.apk search, stream progressively while downloading, browse, and chat
 * directly from the phone with ZERO Mac/server, ZERO URL, and ZERO API token —
 * the user only enters their Soulseek username and password.
 *
 * Audio files are served on the same origin at .../__tracks__/<id> by ClientRadio.java.
 */
@CapacitorPlugin(name = "Tracks")
public class TracksPlugin extends Plugin {

    private static final String PREFS = "radio_tracks";
    private static volatile SoulseekEngine sharedEngine;

    static File carpeta(Context c) {
        File d = new File(c.getFilesDir(), "tracks");
        if (!d.isDirectory()) d.mkdirs();
        return d;
    }

    static SoulseekEngine.DownloadEntry findDownload(String id) {
        SoulseekEngine e = sharedEngine;
        return e == null ? null : e.downloads.get(id);
    }

    static SoulseekEngine.LibraryItem findLibraryItem(String id) {
        SoulseekEngine e = sharedEngine;
        return e == null ? null : e.findLibraryItem(id);
    }

    private SoulseekEngine engine;
    private File libraryFile;

    @Override
    public void load() {
        Context ctx = getContext();
        File dir = carpeta(ctx);
        libraryFile = new File(dir, "library.json");

        engine = new SoulseekEngine(dir, new SoulseekEngine.EventListener() {
            @Override
            public void onStatusChanged() {
                emit("status", statusJson());
            }

            @Override
            public void onSearchResults(int token, String query, int added, int totalRaw) {
                JSObject o = new JSObject();
                o.put("token", token);
                o.put("query", query);
                o.put("added", added);
                o.put("totalRaw", totalRaw);
                emit("search_results", o);
            }

            @Override
            public void onDownloadUpdated(SoulseekEngine.DownloadEntry entry) {
                emit("download", downloadJson(entry));
            }

            @Override
            public void onLibraryChanged() {
                saveLibrary();
                emit("library", libraryArray());
                emit("status", statusJson());
            }

            @Override
            public void onRoomMessage(String room, String username, String message, long ts) {
                JSObject o = new JSObject();
                o.put("room", room);
                o.put("username", username);
                o.put("message", message);
                o.put("ts", ts);
                emit("room_message", o);
            }

            @Override
            public void onPrivateMessage(SoulseekEngine.ChatMsg msg) {
                JSObject o = new JSObject();
                o.put("id", msg.id);
                o.put("from", msg.from);
                o.put("to", msg.to);
                o.put("text", msg.text);
                o.put("timestamp", msg.timestamp);
                o.put("outgoing", msg.outgoing);
                emit("pm", o);
            }

            @Override
            public void onFriendUpdated(SoulseekEngine.FriendEntry friend) {
                JSObject o = new JSObject();
                o.put("username", friend.username);
                o.put("status", friend.status);
                o.put("avgSpeed", friend.avgSpeed);
                o.put("files", friend.files);
                o.put("dirs", friend.dirs);
                emit("friend", o);
            }
        });
        sharedEngine = engine;
        loadPrefs();
        loadLibrary();
        // Auto-login on app open whenever Soulseek credentials are already saved
        if (engine.config.username != null && !engine.config.username.trim().isEmpty()
                && engine.config.password != null && !engine.config.password.isEmpty()) {
            engine.connect();
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (engine != null) engine.shutdown();
        if (sharedEngine == engine) sharedEngine = null;
        super.handleOnDestroy();
    }

    private void emit(String event, Object data) {
        JSObject payload = new JSObject();
        payload.put("event", event);
        payload.put("data", data);
        notifyListeners("tracksEvent", payload);
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private void loadPrefs() {
        SharedPreferences p = prefs();
        engine.config.username = p.getString("username", "");
        engine.config.password = p.getString("password", "");
        engine.config.autoFallback = p.getBoolean("autoFallback", true);
        loadList(p, "friends", engine.config.friends);
        loadList(p, "rooms", engine.config.rooms);
        loadList(p, "wishlist", engine.config.wishlist);
    }

    private void savePrefs() {
        SharedPreferences.Editor ed = prefs().edit();
        ed.putString("username", engine.config.username);
        ed.putString("password", engine.config.password);
        ed.putBoolean("autoFallback", engine.config.autoFallback);
        ed.putString("friends", new JSONArray(engine.config.friends).toString());
        ed.putString("rooms", new JSONArray(engine.config.rooms).toString());
        ed.putString("wishlist", new JSONArray(engine.config.wishlist).toString());
        ed.apply();
    }

    private static void loadList(SharedPreferences p, String key, List<String> dest) {
        dest.clear();
        try {
            JSONArray arr = new JSONArray(p.getString(key, "[]"));
            for (int i = 0; i < arr.length(); i++) {
                String s = arr.optString(i, "").trim();
                if (!s.isEmpty()) dest.add(s);
            }
        } catch (Exception ignored) {}
    }

    private void loadLibrary() {
        if (!libraryFile.isFile()) return;
        try (FileInputStream fis = new FileInputStream(libraryFile)) {
            byte[] data = new byte[(int) libraryFile.length()];
            int n = fis.read(data);
            if (n <= 0) return;
            JSONArray arr = new JSONArray(new String(data, 0, n, StandardCharsets.UTF_8));
            boolean pruned = false;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                String lp = o.optString("localPath", "");
                File f = lp.isEmpty() ? null : new File(lp);
                if (f == null || !f.isFile() || f.length() <= 0) {
                    pruned = true;
                    continue;
                }
                engine.library.add(new SoulseekEngine.LibraryItem(
                        o.optString("id"), o.optString("title"), o.optString("album"),
                        o.optString("username"), o.optString("filename"), lp,
                        o.optString("mime", "audio/mpeg"), o.optLong("size"),
                        o.optInt("bitrate"), o.optInt("duration"), o.optLong("addedAt")
                ));
            }
            if (pruned) saveLibrary();
        } catch (Exception ignored) {}
    }

    private void saveLibrary() {
        try {
            JSONArray arr = new JSONArray();
            synchronized (engine.library) {
                for (SoulseekEngine.LibraryItem x : engine.library) {
                    JSONObject o = new JSONObject();
                    o.put("id", x.id);
                    o.put("title", x.title);
                    o.put("album", x.album);
                    o.put("username", x.username);
                    o.put("filename", x.filename);
                    o.put("localPath", x.localPath);
                    o.put("mime", x.mime);
                    o.put("size", x.size);
                    o.put("bitrate", x.bitrate);
                    o.put("duration", x.duration);
                    o.put("addedAt", x.addedAt);
                    arr.put(o);
                }
            }
            try (FileOutputStream fos = new FileOutputStream(libraryFile)) {
                fos.write(arr.toString().getBytes(StandardCharsets.UTF_8));
            }
        } catch (Exception ignored) {}
    }

    private JSObject statusJson() {
        JSObject o = new JSObject();
        o.put("status", engine.status);
        o.put("lastError", engine.lastError);
        o.put("username", engine.config.username);
        o.put("serverHost", engine.config.serverHost);
        o.put("serverPort", engine.config.serverPort);
        o.put("listenPort", engine.listenPort);
        int sf = engine.sharedFileCount();
        o.put("sharedFiles", sf);
        o.put("sharedFolders", sf > 0 ? 1 : 0);
        o.put("nativeAndroid", true);
        return o;
    }

    private static JSArray strArray(List<String> list) {
        JSArray arr = new JSArray();
        for (String s : list) arr.put(s);
        return arr;
    }

    private JSObject configJson() {
        JSObject o = new JSObject();
        o.put("username", engine.config.username);
        o.put("hasPassword", engine.config.password != null && !engine.config.password.isEmpty());
        o.put("downloadDir", engine.downloadDir.getAbsolutePath());
        o.put("sharedDirs", new JSArray());
        o.put("autoFallback", engine.config.autoFallback);
        o.put("wishlist", strArray(engine.config.wishlist));
        o.put("friends", strArray(engine.config.friends));
        o.put("rooms", strArray(engine.config.rooms));
        return o;
    }

    private static JSObject downloadJson(SoulseekEngine.DownloadEntry d) {
        JSObject o = new JSObject();
        o.put("id", d.id);
        o.put("username", d.username);
        o.put("filename", d.filename);
        o.put("title", d.title);
        o.put("album", d.album);
        o.put("mime", d.mime);
        o.put("size", d.size);
        o.put("downloaded", d.downloaded);
        o.put("progress", d.progress());
        o.put("speed", d.speed);
        o.put("bitrate", d.bitrate);
        o.put("duration", d.duration);
        o.put("state", d.state);
        o.put("queuePlace", d.queuePlace);
        o.put("reason", d.reason);
        o.put("streamUrl", d.streamUrl());
        o.put("createdAt", d.createdAt);
        o.put("updatedAt", d.updatedAt);
        return o;
    }

    private JSArray libraryArray() {
        JSArray arr = new JSArray();
        boolean pruned = false;
        synchronized (engine.library) {
            java.util.Iterator<SoulseekEngine.LibraryItem> it = engine.library.iterator();
            while (it.hasNext()) {
                SoulseekEngine.LibraryItem x = it.next();
                File f = x.localPath == null ? null : new File(x.localPath);
                if (f == null || !f.isFile() || f.length() <= 0) {
                    it.remove();
                    pruned = true;
                    continue;
                }
                JSObject o = new JSObject();
                o.put("id", x.id);
                o.put("title", x.title);
                o.put("album", x.album);
                o.put("username", x.username);
                o.put("filename", x.filename);
                o.put("mime", x.mime);
                o.put("size", x.size);
                o.put("bitrate", x.bitrate);
                o.put("duration", x.duration);
                o.put("streamUrl", "/__tracks__/" + x.id);
                o.put("addedAt", x.addedAt);
                arr.put(o);
            }
        }
        if (pruned) saveLibrary();
        return arr;
    }

    // ---------- Capacitor Bridge Methods ----------

    // ---------- Desar un fitxer on digui qui escolta (la llista en CSV) ----------
    @PluginMethod
    public void desaFitxer(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType(call.getString("tipus", "text/plain"));
        i.putExtra(Intent.EXTRA_TITLE, call.getString("nom", "llista"));
        try {
            startActivityForResult(call, i, "fitxerTriat");
        } catch (ActivityNotFoundException e) {
            call.reject("Aquest telèfon no deixa desar fitxers");
        }
    }

    @ActivityCallback
    private void fitxerTriat(PluginCall call, ActivityResult r) {
        if (call == null) return;
        Uri u = r.getResultCode() == Activity.RESULT_OK && r.getData() != null ? r.getData().getData() : null;
        JSObject o = new JSObject();
        o.put("desat", u != null);
        if (u == null) { call.resolve(o); return; }                    // s'ha deixat córrer
        execute(() -> {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(u, "wt")) {
                if (out == null) throw new java.io.IOException("no s'obre");
                out.write(call.getString("text", "").getBytes(StandardCharsets.UTF_8));
            } catch (Exception e) {
                call.reject("No s'ha pogut desar el fitxer");
                return;
            }
            call.resolve(o);
        });
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(statusJson());
    }

    @PluginMethod
    public void config(PluginCall call) {
        call.resolve(configJson());
    }

    @PluginMethod
    public void saveConfig(PluginCall call) {
        JSObject data = call.getData();
        if (data.has("username")) engine.config.username = call.getString("username", "").trim();
        if (data.has("password")) {
            String pw = call.getString("password", "");
            if (pw != null && !pw.isEmpty()) engine.config.password = pw;
        }
        if (data.has("autoFallback")) engine.config.autoFallback = call.getBoolean("autoFallback", true);
        savePrefs();
        call.resolve(configJson());
    }

    @PluginMethod
    public void connect(PluginCall call) {
        engine.connect().whenComplete((v, err) -> {
            if (err != null) call.reject(err.getMessage() == null ? "Connect failed" : err.getMessage());
            else call.resolve(statusJson());
        });
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        engine.runAsync(() -> {
            engine.disconnect();
            call.resolve(statusJson());
        });
    }

    @PluginMethod
    public void search(PluginCall call) {
        try {
            String q = call.getString("query", "");
            boolean wish = call.getBoolean("wishlist", false);
            SoulseekEngine.SearchSession s = engine.startSearch(q, wish);
            JSObject o = new JSObject();
            o.put("token", s.token);
            o.put("query", s.query);
            o.put("wishlist", s.wishlist);
            call.resolve(o);
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void searchResults(PluginCall call) {
        int token = call.getInt("token", 0);
        String format = call.getString("format", "all");
        int minBitrate = call.getInt("minBitrate", 0);
        int maxBitrate = call.getInt("maxBitrate", 0);
        boolean freeSlotOnly = call.getBoolean("freeSlotOnly", false);
        int limit = call.getInt("limit", 80);
        engine.runAsync(() -> {
            SoulseekEngine.SearchSession s = engine.searches.get(token);
            if (s == null) { call.reject("Search not found"); return; }
            List<SoulseekRanking.Group> groups = engine.getSearchGroups(token, format, minBitrate, maxBitrate, freeSlotOnly, limit);
            JSArray arr = new JSArray();
            for (SoulseekRanking.Group g : groups) {
                JSObject go = new JSObject();
                go.put("key", g.key);
                go.put("title", g.title);
                go.put("album", g.album);
                go.put("duration", g.duration);
                go.put("peerCount", g.peers.size());
                go.put("freeSlotCount", g.freeSlotCount);
                go.put("hasLossless", g.hasLossless);
                go.put("best", candidateJson(g.best));
                JSArray peers = new JSArray();
                for (int i = 0; i < Math.min(g.peers.size(), 10); i++) peers.put(candidateJson(g.peers.get(i)));
                go.put("peers", peers);
                arr.put(go);
            }
            JSObject res = new JSObject();
            res.put("token", token);
            res.put("query", s.query);
            res.put("totalRaw", s.results.size());
            res.put("groupCount", groups.size());
            res.put("groups", arr);
            call.resolve(res);
        });
    }

    private static JSObject candidateJson(SoulseekRanking.Candidate c) {
        JSObject o = new JSObject();
        o.put("username", c.username);
        o.put("filename", c.filename);
        o.put("title", c.title);
        o.put("album", c.album);
        o.put("ext", c.ext);
        o.put("lossless", c.lossless);
        o.put("playable", c.playable);
        o.put("size", c.size);
        o.put("bitrate", c.bitrate);
        o.put("duration", c.duration);
        o.put("vbr", c.vbr);
        o.put("slotFree", c.slotFree);
        o.put("avgSpeed", c.avgSpeed);
        o.put("queueLen", c.queueLen);
        o.put("score", c.score);
        return o;
    }

    @PluginMethod
    public void browse(PluginCall call) {
        String username = call.getString("username", "");
        engine.browseUser(username).whenComplete((dirs, err) -> {
            if (err != null) { call.reject(err.getMessage()); return; }
            JSArray darr = new JSArray();
            for (SoulseekProtocol.DirEntry d : dirs) {
                JSObject od = new JSObject();
                od.put("name", d.name);
                JSArray farr = new JSArray();
                for (SoulseekProtocol.FileEntry f : d.files) {
                    JSObject of = new JSObject();
                    of.put("filename", f.filename);
                    of.put("size", f.size);
                    of.put("ext", f.ext);
                    of.put("bitrate", f.bitrate);
                    of.put("duration", f.duration);
                    farr.put(of);
                }
                od.put("files", farr);
                darr.put(od);
            }
            JSObject out = new JSObject();
            out.put("username", username);
            out.put("dirs", darr);
            call.resolve(out);
        });
    }

    @PluginMethod
    public void userInfo(PluginCall call) {
        String username = call.getString("username", "");
        engine.getUserInfo(username).whenComplete((info, err) -> {
            if (err != null) { call.reject(err.getMessage()); return; }
            JSObject o = new JSObject();
            o.put("username", info.username);
            o.put("description", info.description);
            o.put("totalUploads", info.totalUploads);
            o.put("queueSize", info.queueSize);
            o.put("slotsFull", info.slotsFull);
            call.resolve(o);
        });
    }

    @PluginMethod
    public void downloads(PluginCall call) {
        JSArray arr = new JSArray();
        for (SoulseekEngine.DownloadEntry d : engine.listDownloads()) arr.put(downloadJson(d));
        JSObject o = new JSObject();
        o.put("downloads", arr);
        call.resolve(o);
    }

    @PluginMethod
    public void enqueueDownload(PluginCall call) {
        String username = call.getString("username", "");
        String filename = call.getString("filename", "");
        long size = call.getLong("size", 0L);
        int bitrate = call.getInt("bitrate", 0);
        int duration = call.getInt("duration", 0);
        JSArray fbArr = call.getArray("fallbacks");
        engine.runAsync(() -> {
            List<SoulseekRanking.Candidate> fallbacks = new ArrayList<>();
            if (fbArr != null) {
                for (int i = 0; i < fbArr.length(); i++) {
                    JSONObject fb = fbArr.optJSONObject(i);
                    if (fb == null) continue;
                    fallbacks.add(new SoulseekRanking.Candidate(
                            fb.optString("username"), fb.optString("filename"), fb.optLong("size"),
                            fb.optInt("bitrate"), fb.optInt("duration"), fb.optBoolean("vbr"),
                            fb.optInt("bitDepth"), fb.optBoolean("slotFree"),
                            fb.optLong("avgSpeed"), fb.optInt("queueLen")
                    ));
                }
            }
            SoulseekEngine.DownloadEntry d = engine.enqueueDownload(username, filename, size, bitrate, duration, fallbacks);
            call.resolve(downloadJson(d));
        });
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        String id = call.getString("id", "");
        engine.runAsync(() -> {
            engine.cancelDownload(id);
            call.resolve();
        });
    }

    @PluginMethod
    public void retryDownload(PluginCall call) {
        String id = call.getString("id", "");
        engine.runAsync(() -> {
            SoulseekEngine.DownloadEntry d = engine.retryDownload(id);
            if (d == null) call.reject("Download not found");
            else call.resolve(downloadJson(d));
        });
    }

    @PluginMethod
    public void library(PluginCall call) {
        JSObject o = new JSObject();
        o.put("items", libraryArray());
        call.resolve(o);
    }

    @PluginMethod
    public void deleteLibrary(PluginCall call) {
        String id = call.getString("id", "");
        SoulseekEngine.LibraryItem item = engine.findLibraryItem(id);
        if (item != null) {
            synchronized (engine.library) { engine.library.remove(item); }
            File f = new File(item.localPath);
            if (f.isFile()) f.delete();
            saveLibrary();
            emit("library", libraryArray());
        }
        call.resolve();
    }

    @PluginMethod
    public void rooms(PluginCall call) {
        JSArray joined = new JSArray();
        for (SoulseekEngine.RoomState rs : engine.rooms.values()) {
            JSObject ro = new JSObject();
            ro.put("name", rs.name);
            ro.put("userCount", rs.users.size());
            JSArray msgs = new JSArray();
            synchronized (rs.messages) {
                int start = Math.max(0, rs.messages.size() - 50);
                for (int i = start; i < rs.messages.size(); i++) {
                    SoulseekEngine.ChatMsg m = rs.messages.get(i);
                    JSObject mo = new JSObject();
                    mo.put("username", m.from);
                    mo.put("message", m.text);
                    mo.put("ts", m.timestamp);
                    msgs.put(mo);
                }
            }
            ro.put("messages", msgs);
            joined.put(ro);
        }
        JSObject o = new JSObject();
        o.put("joined", joined);
        o.put("available", new JSArray());
        call.resolve(o);
    }

    @PluginMethod
    public void joinRoom(PluginCall call) {
        engine.joinRoom(call.getString("room", ""));
        savePrefs();
        call.resolve();
    }

    @PluginMethod
    public void leaveRoom(PluginCall call) {
        engine.leaveRoom(call.getString("room", ""));
        savePrefs();
        call.resolve();
    }

    @PluginMethod
    public void sayInRoom(PluginCall call) {
        engine.sayInRoom(call.getString("room", ""), call.getString("message", ""));
        call.resolve();
    }

    @PluginMethod
    public void friends(PluginCall call) {
        JSArray arr = new JSArray();
        for (String u : engine.config.friends) {
            SoulseekEngine.FriendEntry fe = engine.friends.get(u);
            JSObject fo = new JSObject();
            fo.put("username", u);
            fo.put("status", fe == null ? 0 : fe.status);
            fo.put("avgSpeed", fe == null ? 0 : fe.avgSpeed);
            arr.put(fo);
        }
        JSObject o = new JSObject();
        o.put("friends", arr);
        call.resolve(o);
    }

    @PluginMethod
    public void addFriend(PluginCall call) {
        engine.watchFriend(call.getString("username", ""));
        savePrefs();
        friends(call);
    }

    @PluginMethod
    public void removeFriend(PluginCall call) {
        engine.removeFriend(call.getString("username", ""));
        savePrefs();
        friends(call);
    }

    @PluginMethod
    public void wishlist(PluginCall call) {
        JSObject o = new JSObject();
        o.put("wishlist", strArray(engine.config.wishlist));
        call.resolve(o);
    }

    @PluginMethod
    public void addWishlist(PluginCall call) {
        engine.addWishlist(call.getString("query", ""));
        savePrefs();
        wishlist(call);
    }

    @PluginMethod
    public void removeWishlist(PluginCall call) {
        engine.removeWishlist(call.getString("query", ""));
        savePrefs();
        wishlist(call);
    }

    // ---------- Spotify public playlist / album parser ----------

    private static final Pattern SPOTIFY_URI = Pattern.compile("^spotify:(playlist|album):([A-Za-z0-9]{15,32})$", Pattern.CASE_INSENSITIVE);
    private static final Pattern SPOTIFY_URL = Pattern.compile("^https?://open\\.spotify\\.com/(?:intl-[a-z]{2}(?:-[a-z]{2})?/)?(?:embed/)?(playlist|album)/([A-Za-z0-9]{15,32})", Pattern.CASE_INSENSITIVE);
    private static final Pattern NEXT_DATA = Pattern.compile("<script\\s+id=\"__NEXT_DATA__\"\\s+type=\"application/json\">([\\s\\S]*?)</script>", Pattern.CASE_INSENSITIVE);

    @PluginMethod
    public void spotifyParse(PluginCall call) {
        String raw = call.getString("url", "").trim();
        Matcher m = SPOTIFY_URI.matcher(raw);
        if (!m.find()) {
            m = SPOTIFY_URL.matcher(raw);
            if (!m.find()) {
                call.reject("Enlace de Spotify no válido");
                return;
            }
        }
        String type = m.group(1).toLowerCase();
        String id = m.group(2);
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                URL u = new URL("https://open.spotify.com/embed/" + type + "/" + id);
                conn = (HttpURLConnection) u.openConnection();
                conn.setConnectTimeout(10_000);
                conn.setReadTimeout(12_000);
                conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36");
                int code = conn.getResponseCode();
                if (code != 200) {
                    call.reject("Spotify devolvió HTTP " + code);
                    return;
                }
                InputStream in = conn.getInputStream();
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) != -1) bos.write(buf, 0, n);
                String html = bos.toString(StandardCharsets.UTF_8.name());
                Matcher dm = NEXT_DATA.matcher(html);
                if (!dm.find()) {
                    call.reject("No se pudo leer la lista de Spotify");
                    return;
                }
                JSONObject root = new JSONObject(dm.group(1));
                JSONObject entity = root.getJSONObject("props").getJSONObject("pageProps")
                        .getJSONObject("state").getJSONObject("data").getJSONObject("entity");
                String name = entity.optString("name", entity.optString("title", "Spotify Playlist")).replace('\u00a0', ' ').trim();
                String cover = "";
                JSONObject vi = entity.optJSONObject("visualIdentity");
                if (vi != null) {
                    JSONArray imgs = vi.optJSONArray("image");
                    if (imgs != null && imgs.length() > 0) cover = imgs.getJSONObject(0).optString("url", "");
                }
                JSONArray tl = entity.optJSONArray("trackList");
                JSArray tracks = new JSArray();
                if (tl != null) {
                    for (int i = 0; i < tl.length(); i++) {
                        JSONObject item = tl.getJSONObject(i);
                        String title = item.optString("title", item.optString("name", "")).replace('\u00a0', ' ').trim();
                        String artist = item.optString("subtitle", "").replace('\u00a0', ' ').trim();
                        long durMs = item.optLong("duration", 0);
                        if (title.isEmpty()) continue;
                        String firstArtist = artist.split(",")[0].trim();
                        String q = (firstArtist + " " + title).trim();
                        JSObject t = new JSObject();
                        t.put("title", title);
                        t.put("artist", artist);
                        t.put("durationMs", durMs);
                        t.put("duration", durMs > 0 ? Math.round(durMs / 1000f) : 0);
                        t.put("query", q);
                        tracks.put(t);
                    }
                }
                if (tracks.length() == 0) {
                    call.reject("La lista está vacía o no es pública");
                    return;
                }
                JSObject out = new JSObject();
                out.put("type", type);
                out.put("name", name);
                out.put("cover", cover);
                out.put("total", tracks.length());
                out.put("tracks", tracks);
                call.resolve(out);
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? "Error leyendo Spotify" : e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }
}
