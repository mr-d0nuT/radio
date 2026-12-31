package cat.mrdonut.radio;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.LinkedHashMap;
import java.net.SocketTimeoutException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.BooleanSupplier;

/**
 * Clean-room Soulseek P2P TCP client engine in pure Java (zero Android dependencies).
 * Powers standalone Android mode inside radio.apk with no Mac or external server.
 */
final class SoulseekEngine {

    interface EventListener {
        void onStatusChanged();
        void onSearchResults(int token, String query, int added, int totalRaw);
        void onDownloadUpdated(DownloadEntry entry);
        void onLibraryChanged();
        void onRoomMessage(String room, String username, String message, long ts);
        void onPrivateMessage(ChatMsg msg);
        void onFriendUpdated(FriendEntry friend);
    }

    static final class Config {
        volatile String serverHost = SoulseekProtocol.DEFAULT_HOST;
        volatile int serverPort = SoulseekProtocol.DEFAULT_PORT;
        volatile int listenPort = 0;
        volatile String username = "";
        volatile String password = "";
        volatile boolean autoFallback = true;
        final List<String> friends = new CopyOnWriteArrayList<>();
        final List<String> rooms = new CopyOnWriteArrayList<>();
        final List<String> wishlist = new CopyOnWriteArrayList<>();
    }

    static final class SearchSession {
        final int token;
        final String query;
        final boolean wishlist;
        final long createdAt = System.currentTimeMillis();
        final List<SoulseekRanking.Candidate> results = Collections.synchronizedList(new ArrayList<>());
        volatile long lastEmitAt = 0L;
        volatile boolean emitPending = false;

        SearchSession(int token, String query, boolean wishlist) {
            this.token = token;
            this.query = query;
            this.wishlist = wishlist;
        }
    }

    static final class DownloadEntry {
        final String id;
        volatile String username;
        volatile String filename;
        volatile String url = "";
        volatile String title;
        volatile String album;
        volatile File localFile;
        volatile String mime;
        volatile long size;
        volatile long downloaded;
        volatile long speed;
        volatile int bitrate;
        volatile int duration;
        volatile int samePeerRetries;
        volatile String state = "queued"; // queued | connecting | downloading | completed | failed | cancelled
        volatile int queuePlace;
        volatile String reason = "";
        volatile int transferToken;
        volatile boolean espera;   // Soulseek s'ha tallat: continuarà quan hi torni
        volatile int torn;         // cada intent és un torn: el que digui un de vell no compta
        volatile long base;        // el que ja tenia en començar l'intent
        volatile long queuedSince;
        volatile ScheduledFuture<?> queueWatchdog;
        volatile ScheduledFuture<?> queuePoller;
        final Set<String> triedKeys = ConcurrentHashMap.newKeySet();
        final Set<String> requeuedKeys = ConcurrentHashMap.newKeySet();
        final ConcurrentHashMap<String, SoulseekRanking.Candidate> queuedPeers = new ConcurrentHashMap<>();
        final List<SoulseekRanking.Candidate> fallbacks = new ArrayList<>();
        final long createdAt = System.currentTimeMillis();
        volatile long updatedAt = createdAt;
        volatile Socket activeSocket;
        volatile HttpURLConnection activeHttpConn;

        DownloadEntry(String id, String username, String filename, File localFile, long size, int bitrate, int duration) {
            this.id = id;
            this.username = username;
            this.filename = filename;
            String[] parts = SoulseekProtocol.splitVirtualPath(filename);
            this.title = SoulseekProtocol.stripExt(parts[1]);
            this.album = SoulseekRanking.extractAlbumName(parts[0]);
            this.localFile = localFile;
            this.mime = SoulseekProtocol.mimeForFile(parts[1]);
            this.size = size;
            this.bitrate = bitrate;
            this.duration = duration;
            this.triedKeys.add(username + "\0" + filename);
        }

        double progress() {
            return size > 0 ? Math.min(1.0, (double) downloaded / size) : 0.0;
        }

        boolean isActive() {
            return "queued".equals(state) || "connecting".equals(state) || "downloading".equals(state);
        }

        String streamUrl() {
            return "/__tracks__/" + id;
        }
    }

    static final class LibraryItem {
        final String id;
        final String title;
        final String album;
        final String username;
        final String filename;
        final String localPath;
        final String mime;
        final long size;
        final int bitrate;
        final int duration;
        final long addedAt;

        LibraryItem(String id, String title, String album, String username, String filename,
                    String localPath, String mime, long size, int bitrate, int duration, long addedAt) {
            this.id = id;
            this.title = title;
            this.album = album;
            this.username = username;
            this.filename = filename;
            this.localPath = localPath;
            this.mime = mime;
            this.size = size;
            this.bitrate = bitrate;
            this.duration = duration;
            this.addedAt = addedAt;
        }
    }

    static final class ChatMsg {
        final long id;
        final String from;
        final String to;
        final String text;
        final long timestamp;
        final boolean outgoing;

        ChatMsg(long id, String from, String to, String text, long timestamp, boolean outgoing) {
            this.id = id;
            this.from = from;
            this.to = to;
            this.text = text;
            this.timestamp = timestamp;
            this.outgoing = outgoing;
        }
    }

    static final class RoomState {
        final String name;
        final Set<String> users = ConcurrentHashMap.newKeySet();
        final List<ChatMsg> messages = Collections.synchronizedList(new ArrayList<>());

        RoomState(String name) {
            this.name = name;
        }
    }

    static final class FriendEntry {
        final String username;
        volatile int status;
        volatile long avgSpeed;
        volatile long files;
        volatile int dirs;

        FriendEntry(String username) {
            this.username = username;
        }
    }

    static final class UserInfo {
        final String username;
        final String description;
        final int totalUploads;
        final int queueSize;
        final boolean slotsFull;

        UserInfo(String username, String description, int totalUploads, int queueSize, boolean slotsFull) {
            this.username = username;
            this.description = description;
            this.totalUploads = totalUploads;
            this.queueSize = queueSize;
            this.slotsFull = slotsFull;
        }
    }

    private static final class PeerAddress {
        final String ip;
        final int port;
        final long ts = System.currentTimeMillis();

        PeerAddress(String ip, int port) {
            this.ip = ip;
            this.port = port;
        }
    }

    /**
     * InputStream that tails a file while a Soulseek download is actively writing to it.
     * Prevents premature EOF in Android WebView audio playback during progressive streaming.
     */
    static final class GrowingFileInputStream extends InputStream {
        private File file;
        private final DownloadEntry dl;
        private final BooleanSupplier isActive;
        private long pos = 0;
        private FileInputStream fis;
        private volatile boolean closed = false;

        private static volatile GrowingFileInputStream activeLive;

        static GrowingFileInputStream openSingleLive(DownloadEntry dl) {
            GrowingFileInputStream prev = activeLive;
            if (prev != null) prev.abort();
            GrowingFileInputStream next = new GrowingFileInputStream(dl);
            activeLive = next;
            return next;
        }

        static void abortActiveLive() {
            GrowingFileInputStream prev = activeLive;
            if (prev != null) prev.abort();
        }

        void abort() {
            closed = true;
        }

        GrowingFileInputStream(File file, BooleanSupplier isActive) {
            this.file = file;
            this.dl = null;
            this.isActive = isActive;
        }

        GrowingFileInputStream(DownloadEntry dl) {
            this.file = dl.localFile;
            this.dl = dl;
            this.isActive = dl::isActive;
        }

        private int ensureData() throws IOException {
            long idleStart = System.currentTimeMillis();
            while (!closed) {
                if (dl != null && dl.localFile != file) {
                    if (fis != null) { try { fis.close(); } catch (IOException ignored) {} fis = null; }
                    file = dl.localFile;
                    pos = 0;
                }
                long len = (file != null && file.isFile()) ? file.length() : 0L;
                if (len > pos) {
                    if (fis == null) {
                        fis = new FileInputStream(file);
                        if (pos > 0) fis.getChannel().position(pos);
                    }
                    return 1;
                }
                if (!isActive.getAsBoolean()) return -1;
                if (System.currentTimeMillis() - idleStart > 8_000) return -1;
                try {
                    Thread.sleep(100);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    return -1;
                }
            }
            return -1;
        }

        @Override
        public int read() throws IOException {
            byte[] one = new byte[1];
            int n = read(one, 0, 1);
            return n <= 0 ? -1 : (one[0] & 0xff);
        }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            if (len == 0) return 0;
            if (ensureData() < 0) return -1;
            FileInputStream f = fis;                                       // la WebView la pot tancar des d'un altre fil
            if (f == null) return -1;
            int n = f.read(b, off, len);
            if (n > 0) {
                pos += n;
                return n;
            }
            // Re-open on next read after EOF if still growing
            try { f.close(); } catch (IOException ignored) {}
            fis = null;
            return read(b, off, len);
        }

        @Override
        public void close() throws IOException {
            closed = true;
            if (fis != null) {
                fis.close();
                fis = null;
            }
        }
    }

    // ---------- Engine State ----------

    final Config config = new Config();
    final File downloadDir;
    private final EventListener listener;
    // Un fil que peta no s'endu l'app: la feina d'aquell fil es perd, i prou
    private static final ThreadFactory FILS = r -> {
        Thread t = new Thread(r, "soulseek");
        t.setUncaughtExceptionHandler((fil, e) -> System.err.println("[Soulseek] " + e));
        return t;
    };
    private final ExecutorService pool = Executors.newCachedThreadPool(FILS);
    /**
     * Els que contesten una cerca. Una de popular en porta centenars de cop, i amb un fil per cadascun Android
     * tancava l'app: se n'atenen uns quants alhora i els altres fan cua.
     */
    static final int VEINS_ALHORA = 48;
    private final ExecutorService veins = new ThreadPoolExecutor(VEINS_ALHORA, VEINS_ALHORA, 20, TimeUnit.SECONDS, new LinkedBlockingQueue<>(), FILS);
    { ((ThreadPoolExecutor) veins).allowCoreThreadTimeOut(true); }
    /** Connexions obertes que ara no fan falta: no gasten fil, i si es tria una cançó seva ja hi som. De la més vella a la més nova. */
    private static final int MAX_ADORMITS = 150;
    private final Map<Socket, String> adormits = new LinkedHashMap<>();
    private final ExecutorService serverWriter = Executors.newSingleThreadExecutor(FILS);
    private final ScheduledExecutorService scheduler = Executors.newSingleThreadScheduledExecutor(FILS);
    private final AtomicInteger tokenGen = new AtomicInteger(10000);
    private final AtomicInteger connectGen = new AtomicInteger(0);

    void runAsync(Runnable task) {
        pool.execute(task);
    }

    volatile String status = "disconnected"; // disconnected | connecting | connected | error
    volatile String lastError = "";
    volatile String serverGreeting = "";
    volatile String publicIp = "";
    volatile int listenPort = 0;

    private volatile Socket serverSocket;
    private volatile OutputStream serverOut;
    private volatile ServerSocket peerListener;
    private CompletableFuture<Void> loginFuture;
    private ScheduledFuture<?> ping;
    volatile int loginTimeoutMs = 15_000;

    private static final int MAX_UPLOAD_SLOTS = 2;
    private final AtomicInteger activeUploads = new AtomicInteger(0);
    private final Map<String, Long> shareDeniedPeers = new ConcurrentHashMap<>();
    private final Map<String, PeerAddress> peerAddrs = new ConcurrentHashMap<>();
    private final Map<String, List<CompletableFuture<PeerAddress>>> pendingAddr = new ConcurrentHashMap<>();
    private final Map<String, Socket> peerSockets = new ConcurrentHashMap<>();
    private final Map<Integer, CompletableFuture<Socket>> pendingPierce = new ConcurrentHashMap<>();

    final Map<Integer, SearchSession> searches = new ConcurrentHashMap<>();
    /** Qui espera una sola carpeta, per número de petició. */
    private static final class EsperaCarpeta {
        final String username, folder;
        final CompletableFuture<List<SoulseekProtocol.FileEntry>> cf = new CompletableFuture<>();
        EsperaCarpeta(String username, String folder) { this.username = username; this.folder = folder; }
    }
    final Map<Integer, EsperaCarpeta> folderWaiters = new ConcurrentHashMap<>();
    private final Map<String, List<CompletableFuture<List<SoulseekProtocol.DirEntry>>>> browseWaiters = new ConcurrentHashMap<>();
    private final Map<String, List<CompletableFuture<UserInfo>>> infoWaiters = new ConcurrentHashMap<>();

    final Map<String, DownloadEntry> downloads = new ConcurrentHashMap<>();
    private final Map<Integer, String> downloadsByToken = new ConcurrentHashMap<>();
    final List<LibraryItem> library = Collections.synchronizedList(new ArrayList<>());

    final Map<String, RoomState> rooms = new ConcurrentHashMap<>();
    final Map<String, List<ChatMsg>> privateMessages = new ConcurrentHashMap<>();
    final Map<String, FriendEntry> friends = new ConcurrentHashMap<>();
    final Map<String, String> httpUrlsByKey = new ConcurrentHashMap<>();
    volatile Boolean openSourcesOverride = null;
    volatile boolean allowLoopbackHttp = false;
    private volatile Socket parentSocket;
    private final AtomicInteger connectingParent = new AtomicInteger(0);

    SoulseekEngine(File downloadDir, EventListener listener) {
        this.downloadDir = downloadDir;
        this.listener = listener;
        if (!downloadDir.isDirectory()) downloadDir.mkdirs();
    }

    int nextToken() {
        int t = tokenGen.incrementAndGet() & 0x7fffffff;
        return Math.max(1000, t);
    }

    boolean isConnected() {
        Socket s = serverSocket;
        return "connected".equals(status) && s != null && !s.isClosed();
    }

    private void sendServer(byte[] frame) {
        if (frame == null || serverOut == null) return;
        serverWriter.execute(() -> {
            OutputStream out = serverOut;
            if (out == null) return;
            synchronized (out) {
                try {
                    out.write(frame);
                    out.flush();
                } catch (IOException ignored) {}
            }
        });
    }

    private void sendPeer(Socket sock, byte[] frame) {
        if (sock == null || sock.isClosed()) return;
        synchronized (sock) {
            try {
                OutputStream out = sock.getOutputStream();
                out.write(frame);
                out.flush();
            } catch (IOException ignored) {}
        }
    }

    // ---------- Connection Lifecycle ----------

    private void ensureListener() throws IOException {
        if (peerListener != null && !peerListener.isClosed()) return;
        ServerSocket ss;
        try {
            ss = new ServerSocket(config.listenPort > 0 ? config.listenPort : 0);
        } catch (IOException e) {
            ss = new ServerSocket(0);
        }
        peerListener = ss;
        listenPort = ss.getLocalPort();
        final ServerSocket server = ss;
        pool.execute(() -> {
            while (!server.isClosed()) {
                try {
                    Socket incoming = server.accept();
                    veins.execute(() -> handleIncomingSocket(incoming));
                } catch (IOException e) {
                    if (server.isClosed()) break;
                }
            }
        });
    }

    CompletableFuture<Void> connect() {
        String user = config.username == null ? "" : config.username.trim();
        String pass = config.password == null ? "" : config.password;
        if (user.isEmpty() || pass.isEmpty()) {
            status = "error";
            lastError = "MISSING_CREDENTIALS";
            listener.onStatusChanged();
            CompletableFuture<Void> f = new CompletableFuture<>();
            f.completeExceptionally(new IllegalArgumentException("Soulseek username and password are required"));
            return f;
        }
        disconnect();
        final int myGen = connectGen.incrementAndGet();
        CompletableFuture<Void> future = new CompletableFuture<>();
        loginFuture = future;
        status = "connecting";
        lastError = "";
        listener.onStatusChanged();

        pool.execute(() -> {
            try {
                ensureListener();
                Socket sock = new Socket();
                try {
                    sock.connect(new InetSocketAddress(config.serverHost, config.serverPort), 15_000);
                } catch (java.net.ConnectException | java.net.SocketTimeoutException e) {
                    sock.close();
                    if (myGen != connectGen.get() || !SoulseekProtocol.DEFAULT_HOST.equals(config.serverHost)
                            || config.serverPort != SoulseekProtocol.DEFAULT_PORT) throw e;
                    // Encara no hem enviat les credencials.
                    sock = new Socket();
                    try { sock.connect(new InetSocketAddress(SoulseekProtocol.DEFAULT_HOST, 2416), 15_000); }
                    catch (IOException segon) { sock.close(); throw segon; }
                }
                if (myGen != connectGen.get()) {
                    try { sock.close(); } catch (IOException ignored) {}
                    future.completeExceptionally(new IOException("Superseded"));
                    return;
                }
                sock.setSoTimeout(loginTimeoutMs);   // només fins que contesti si es pot entrar
                serverSocket = sock;
                serverOut = sock.getOutputStream();
                sendServer(SoulseekProtocol.encodeLogin(user, pass));

                SoulseekProtocol.FrameDecoder dec = new SoulseekProtocol.FrameDecoder();
                InputStream in = sock.getInputStream();
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) != -1) {
                    if (myGen != connectGen.get()) break;
                    boolean abans = future.isDone();
                    for (byte[] frame : dec.push(buf, n)) {
                        handleServerFrame(frame, future);
                    }
                    if (!abans && future.isDone()) sock.setSoTimeout(0);
                }
                if (myGen != connectGen.get()) {
                    future.completeExceptionally(new IOException("Superseded"));
                    return;
                }
                if (!future.isDone()) {
                    status = "error";
                    lastError = "Connection closed";
                    future.completeExceptionally(new IOException("Connection closed"));
                    listener.onStatusChanged();
                } else if (serverSocket == sock) {
                    serverSocket = null;
                    serverOut = null;
                    if (!"error".equals(status)) status = "disconnected";
                    listener.onStatusChanged();
                    aparca();
                }
            } catch (Exception e) {
                // Una connexió que ja s'ha deixat (disconnect o una de nova) no hi té res a dir
                if (myGen != connectGen.get()) {
                    future.completeExceptionally(e);
                    return;
                }
                Socket mort = serverSocket;
                serverSocket = null;
                serverOut = null;
                if (mort != null) { try { mort.close(); } catch (IOException ignored) {} }
                status = "error";
                if (!"RELOGGED".equals(lastError)) lastError = e.getMessage() == null ? e.toString() : e.getMessage();
                if (!future.isDone()) future.completeExceptionally(e);
                listener.onStatusChanged();
                aparca();
            }
        });
        return future;
    }

    void disconnect() {
        connectGen.incrementAndGet();
        Socket psParent = parentSocket;
        parentSocket = null;
        connectingParent.set(0);
        if (psParent != null) { try { psParent.close(); } catch (IOException ignored) {} }
        Socket s = serverSocket;
        serverSocket = null;
        serverOut = null;
        if (s != null) { try { s.close(); } catch (IOException ignored) {} }
        for (Socket ps : peerSockets.values()) {
            try { ps.close(); } catch (IOException ignored) {}
        }
        peerSockets.clear();
        synchronized (adormits) { adormits.clear(); }
        status = "disconnected";
        listener.onStatusChanged();
        aparca();
    }

    void shutdown() {
        disconnect();
        if (peerListener != null) {
            try { peerListener.close(); } catch (IOException ignored) {}
            peerListener = null;
        }
        GrowingFileInputStream.abortActiveLive();
        scheduler.shutdownNow();
        serverWriter.shutdownNow();
        veins.shutdownNow();
        pool.shutdownNow();
    }

    private void onLoggedIn() {
        if (listenPort > 0) sendServer(SoulseekProtocol.encodeSetWaitPort(listenPort));
        sendServer(SoulseekProtocol.encodeSetStatus(SoulseekProtocol.STATUS_ONLINE));
        advertiseShares();
        sendServer(SoulseekProtocol.encodeHaveNoParent(true));
        sendServer(SoulseekProtocol.encodeAcceptChildren(false));

        for (String f : config.friends) watchFriend(f);
        for (String r : config.rooms) joinRoom(r);

        if (ping != null) ping.cancel(false);
        ping = scheduler.scheduleAtFixedRate(() -> {
            if (isConnected()) sendServer(SoulseekProtocol.encodePing());
        }, 60, 60, TimeUnit.SECONDS);
        haEntrat = true;
        listener.onStatusChanged();
        continuaBaixades();
    }

    // ---------- Quan Soulseek es talla ----------
    // El mateix que fa el motor del Mac (client.mjs): sense servidor no s'arriba a ningú, i les baixades s'esperen amb el tros que
    // ja tenen en lloc de gastar totes les fonts. En tornar a entrar continuen soles.

    /** Ha estat mai a dins: si no, una baixada que falla no espera res. */
    private volatile boolean haEntrat;

    private void deixaEnEspera(DownloadEntry dl) {
        dl.torn++;
        dl.espera = true;
        clearQueueTimers(dl);
        Socket s = dl.activeSocket;
        if (s != null) { try { s.close(); } catch (IOException ignored) {} dl.activeSocket = null; }
        dl.speed = 0;
        setDownloadState(dl, "queued", "", 0);
    }

    private void aparca() {
        obrint.clear();                              // les que s'obrien ja no arribaran: en tornar, de noves
        if (!haEntrat) return;
        for (DownloadEntry dl : downloads.values()) {
            if (!dl.espera && dl.url.isEmpty() && ("connecting".equals(dl.state) || "queued".equals(dl.state))) deixaEnEspera(dl);
        }
    }

    private void continuaBaixades() {
        int i = 0;
        for (DownloadEntry dl : downloads.values()) {
            if (!dl.espera) continue;
            scheduler.schedule(() -> {           // d'una en una, que no surtin totes de cop
                if (!dl.espera || !"queued".equals(dl.state) || !isConnected()) return;
                dl.samePeerRetries = 0;
                kickDownload(dl);
            }, 200L * i++, TimeUnit.MILLISECONDS);
        }
    }

    /** És culpa de la connexió? No ho és si l'altre ha dit que no, si el disc no pot o si la web contesta un error. */
    static boolean potSerXarxa(String reason) {
        return !isShareBlockReason(reason) && !java.util.regex.Pattern.compile(
                "ENOSPC|EDQUOT|EACCES|EPERM|EROFS|ENOENT|No space|HTTP \\d|too small|blocked|not\\s*shared|denied|^queue",
                java.util.regex.Pattern.CASE_INSENSITIVE).matcher(reason == null ? "" : reason).find();
    }

    int sharedFileCount() {
        int count = 0;
        synchronized (library) {
            for (LibraryItem item : library) {
                if (item.localPath != null && new File(item.localPath).isFile()) count++;
            }
        }
        return count;
    }

    List<SoulseekProtocol.DirEntry> buildSharedDirs() {
        List<SoulseekProtocol.FileEntry> files = new ArrayList<>();
        synchronized (library) {
            for (LibraryItem item : library) {
                File f = item.localPath == null ? null : new File(item.localPath);
                if (f != null && f.isFile()) {
                    files.add(new SoulseekProtocol.FileEntry(
                            f.getName(), f.length(), SoulseekProtocol.fileExt(f.getName()),
                            item.bitrate, item.duration, false, 0
                    ));
                }
            }
        }
        if (files.isEmpty()) return Collections.emptyList();
        return Collections.singletonList(new SoulseekProtocol.DirEntry("DonutTracks", files));
    }

    private File resolveSharedVirtual(String virtualPath) {
        String name = SoulseekProtocol.splitVirtualPath(virtualPath)[1];
        synchronized (library) {
            for (LibraryItem item : library) {
                File f = item.localPath == null ? null : new File(item.localPath);
                if (f != null && f.isFile() && f.getName().equals(name)) return f;
            }
        }
        return null;
    }

    void advertiseShares() {
        int files = sharedFileCount();
        int folders = files > 0 ? 1 : 0;
        if (isConnected()) sendServer(SoulseekProtocol.encodeSharedFoldersFiles(folders, files));
    }

    private static boolean isShareBlockReason(String reason) {
        if (reason == null) return false;
        String r = reason.toLowerCase(Locale.US);
        return r.contains("share") || r.contains("leech") || r.contains("ban")
                || r.contains("0 files") || r.contains("no files") || r.contains("nothing shared");
    }

    // ---------- Server Frames ----------

    private void handleServerFrame(byte[] frame, CompletableFuture<Void> loginF) {
        SoulseekProtocol.ByteReader r = new SoulseekProtocol.ByteReader(frame);
        int code = r.i32();
        switch (code) {
            case SoulseekProtocol.S_LOGIN: {
                boolean ok = r.bool();
                if (ok) {
                    serverGreeting = r.remaining() >= 4 ? r.str() : "";
                    publicIp = r.remaining() >= 4 ? SoulseekProtocol.ipFromU32LE(r.u32()) : "";
                    status = "connected";
                    lastError = "";
                    onLoggedIn();
                    if (!loginF.isDone()) loginF.complete(null);
                } else {
                    String reason = r.remaining() >= 4 ? r.str() : "LOGIN_FAILED";
                    status = "error";
                    lastError = reason;
                    listener.onStatusChanged();
                    if (!loginF.isDone()) loginF.completeExceptionally(new IllegalStateException(reason));
                }
                break;
            }
            case SoulseekProtocol.S_GET_PEER_ADDRESS: {
                String username = r.str();
                String ip = SoulseekProtocol.ipFromU32LE(r.u32());
                int port = r.i32();
                PeerAddress addr = new PeerAddress(ip, port);
                peerAddrs.put(username, addr);
                List<CompletableFuture<PeerAddress>> list = pendingAddr.remove(username);
                if (list != null) {
                    for (CompletableFuture<PeerAddress> cf : list) cf.complete(addr);
                }
                break;
            }
            case SoulseekProtocol.S_CONNECT_TO_PEER: {
                String username = r.str();
                String connType = r.str();
                String ip = SoulseekProtocol.ipFromU32LE(r.u32());
                int port = r.i32();
                int token = r.i32();
                // Un fitxer que arriba no fa cua darrere dels que només contesten
                ("F".equals(connType) || necessari(username) ? pool : veins).execute(() -> handleReverseConnect(username, connType, ip, port, token));
                break;
            }
            case SoulseekProtocol.S_CANT_CONNECT_TO_PEER: {
                int token = r.i32();
                CompletableFuture<Socket> cf = pendingPierce.remove(token);
                if (cf != null) cf.completeExceptionally(new IOException("Peer unreachable"));
                break;
            }
            case SoulseekProtocol.S_WATCH_USER: {
                String username = r.str();
                if (r.bool()) {
                    FriendEntry fe = friends.computeIfAbsent(username, FriendEntry::new);
                    fe.status = r.i32();
                    fe.avgSpeed = r.u32();
                    fe.files = r.u64();
                    fe.dirs = r.i32();
                    listener.onFriendUpdated(fe);
                }
                break;
            }
            case SoulseekProtocol.S_GET_USER_STATUS: {
                String username = r.str();
                FriendEntry fe = friends.computeIfAbsent(username, FriendEntry::new);
                fe.status = r.i32();
                listener.onFriendUpdated(fe);
                break;
            }
            case SoulseekProtocol.S_GET_USER_STATS: {
                String username = r.str();
                FriendEntry fe = friends.computeIfAbsent(username, FriendEntry::new);
                fe.avgSpeed = r.u32();
                fe.files = r.u64();
                fe.dirs = r.i32();
                listener.onFriendUpdated(fe);
                break;
            }
            case SoulseekProtocol.S_JOIN_ROOM: {
                String room = r.str();
                RoomState rs = rooms.computeIfAbsent(room, RoomState::new);
                int uc = (int) Math.min(r.u32(), 5000);
                for (int i = 0; i < uc; i++) rs.users.add(r.str());
                break;
            }
            case SoulseekProtocol.S_SAY_IN_CHAT_ROOM: {
                String room = r.str();
                String user = r.str();
                String text = r.str();
                long ts = System.currentTimeMillis();
                RoomState rs = rooms.computeIfAbsent(room, RoomState::new);
                rs.messages.add(new ChatMsg(ts, user, room, text, ts, false));
                if (rs.messages.size() > 150) rs.messages.remove(0);
                listener.onRoomMessage(room, user, text, ts);
                break;
            }
            case SoulseekProtocol.S_MESSAGE_USER: {
                long id = r.u32();
                long ts = r.u32() * 1000L;
                String from = r.str();
                String text = r.str();
                sendServer(SoulseekProtocol.encodeMessageAcked(id));
                ChatMsg msg = new ChatMsg(id, from, config.username, text, ts > 0 ? ts : System.currentTimeMillis(), false);
                privateMessages.computeIfAbsent(from, k -> Collections.synchronizedList(new ArrayList<>())).add(msg);
                listener.onPrivateMessage(msg);
                break;
            }
            case SoulseekProtocol.S_FILE_SEARCH: {
                String requester = r.str();
                int token = r.i32();
                String query = r.str();
                pool.execute(() -> handleIncomingSearch(requester, token, query));
                break;
            }
            case SoulseekProtocol.S_POSSIBLE_PARENTS: {
                int count = (int) Math.min(r.u32(), 20);
                List<String[]> parents = new ArrayList<>(count);
                for (int i = 0; i < count && r.remaining() >= 12; i++) {
                    String pu = r.str();
                    String pip = SoulseekProtocol.ipFromU32LE(r.u32());
                    int pport = r.i32();
                    parents.add(new String[]{pu, pip, String.valueOf(pport)});
                }
                if (!parents.isEmpty()) veins.execute(() -> connectDistributedParent(parents));
                break;
            }
            case SoulseekProtocol.S_RELOGGED: {
                status = "error";
                lastError = "RELOGGED";
                listener.onStatusChanged();
                break;
            }
            default:
                break;
        }
    }

    // ---------- Peer Sockets ----------

    private CompletableFuture<PeerAddress> getPeerAddress(String username) {
        PeerAddress cached = peerAddrs.get(username);
        if (cached != null && cached.port > 0 && System.currentTimeMillis() - cached.ts < 120_000) {
            return CompletableFuture.completedFuture(cached);
        }
        CompletableFuture<PeerAddress> cf = new CompletableFuture<>();
        pendingAddr.computeIfAbsent(username, k -> Collections.synchronizedList(new ArrayList<>())).add(cf);
        sendServer(SoulseekProtocol.encodeGetPeerAddress(username));
        scheduler.schedule(() -> {
            if (!cf.isDone()) cf.completeExceptionally(new IOException("Peer address timeout"));
        }, 6, TimeUnit.SECONDS);
        return cf;
    }

    private void handleIncomingSocket(Socket sock) {
        try {
            sock.setSoTimeout(12_000);
            InputStream in = sock.getInputStream();
            SoulseekProtocol.FrameDecoder dec = new SoulseekProtocol.FrameDecoder();
            byte[] buf = new byte[8192];
            byte[] first = null;
            while (first == null) {
                int n = in.read(buf);
                if (n == -1) { sock.close(); return; }
                first = dec.popOne(buf, n);
            }
            sock.setSoTimeout(0);
            SoulseekProtocol.ByteReader r = new SoulseekProtocol.ByteReader(first);
            int code = r.u8();
            if (code == SoulseekProtocol.PI_PIERCE_FIREWALL) {
                int token = r.i32();
                CompletableFuture<Socket> cf = pendingPierce.remove(token);
                if (cf != null) {
                    cf.complete(sock);
                } else {
                    sock.close();
                }
                return;
            }
            if (code == SoulseekProtocol.PI_PEER_INIT) {
                String username = r.str();
                String connType = r.str();
                if ("P".equals(connType)) {
                    byte[] trailing = dec.trailingBytes();
                    dec.clearTrailing();
                    readPeerLoop(username, sock, trailing);
                } else if ("F".equals(connType)) {
                    byte[] resta = dec.trailingBytes();
                    pool.execute(() -> handleIncomingFileSocket(username, sock, resta));
                } else if ("D".equals(connType)) {
                    byte[] trailing = dec.trailingBytes();
                    dec.clearTrailing();
                    readDistributedLoop(sock, trailing, false);
                } else {
                    sock.close();
                }
            } else {
                sock.close();
            }
        } catch (Exception e) {
            try { sock.close(); } catch (IOException ignored) {}
        }
    }

    private void handleReverseConnect(String username, String connType, String ip, int port, int token) {
        try {
            Socket sock = new Socket();
            sock.connect(new InetSocketAddress(ip, port), 8_000);
            OutputStream out = sock.getOutputStream();
            out.write(SoulseekProtocol.encodePierceFirewall(token));
            out.flush();
            if ("P".equals(connType)) {
                readPeerLoop(username, sock, new byte[0]);
            } else if ("F".equals(connType)) {
                handleIncomingFileSocket(username, sock, new byte[0]);
            } else if ("D".equals(connType)) {
                readDistributedLoop(sock, new byte[0], false);
            } else {
                sock.close();
            }
        } catch (Exception e) {
            sendServer(SoulseekProtocol.encodeCantConnectToPeer(token, username));
        }
    }

    /** Les connexions que s'estan obrint. Una per usuari: amb dues alhora, la segona tancava la primera i el que s'hi havia demanat es perdia. */
    private final ConcurrentHashMap<String, CompletableFuture<Socket>> obrint = new ConcurrentHashMap<>();

    private CompletableFuture<Socket> ensurePeerSocket(String username) {
        CompletableFuture<Socket> ja = obrint.get(username);
        if (ja != null) return ja;
        Socket existing = peerSockets.get(username);
        boolean dormia;
        synchronized (adormits) { dormia = existing != null && adormits.remove(existing) != null; }
        if (existing != null && !existing.isClosed() && !dormia) {
            return CompletableFuture.completedFuture(existing);
        }
        if (!isConnected() && !dormia) {
            CompletableFuture<Socket> failed = new CompletableFuture<>();
            failed.completeExceptionally(new IOException("Not connected to Soulseek"));
            return failed;
        }
        CompletableFuture<Socket> nova = new CompletableFuture<>();
        ja = obrint.putIfAbsent(username, nova);
        if (ja != null) return ja;
        try {
            pool.execute(() -> {
                Socket s = null;
                Throwable error = null;
                try {
                    Socket oberta = peerSockets.get(username);       // una altra s'ha acabat d'obrir ara mateix
                    if (dormia && desperta(username, existing)) s = existing;
                    else s = oberta != null && oberta != existing && !oberta.isClosed() ? oberta : obrePeer(username);
                } catch (Throwable e) { error = e; }
                obrint.remove(username, nova);
                if (error == null) nova.complete(s); else nova.completeExceptionally(error);
            });
        } catch (java.util.concurrent.RejectedExecutionException tancant) {
            obrint.remove(username, nova);
            nova.completeExceptionally(tancant);
        }
        return nova;
    }

    private Socket obrePeer(String username) {
        try {
            PeerAddress addr = getPeerAddress(username).get(6, TimeUnit.SECONDS);
            if (addr.port > 0 && !"0.0.0.0".equals(addr.ip)) {
                Socket s = connectDirect(addr.ip, addr.port, "P", 5_000);
                peerSockets.put(username, s);
                pool.execute(() -> readPeerLoop(username, s, new byte[0]));
                return s;
            }
        } catch (Exception ignored) {}

        // Indirect fallback (PierceFirewall)
        int token = nextToken();
        CompletableFuture<Socket> pierce = new CompletableFuture<>();
        pendingPierce.put(token, pierce);
        sendServer(SoulseekProtocol.encodeConnectToPeer(token, username, "P"));
        try {
            Socket s = pierce.get(10, TimeUnit.SECONDS);
            peerSockets.put(username, s);
            pool.execute(() -> readPeerLoop(username, s, new byte[0]));
            return s;
        } catch (Exception e) {
            pendingPierce.remove(token);
            throw new RuntimeException("Could not connect to peer " + username, e);
        }
    }

    /** Si d'aquest usuari s'espera res: una cançó, les seves carpetes o la seva fitxa. */
    private boolean necessari(String username) {
        if (browseWaiters.containsKey(username) || infoWaiters.containsKey(username)) return true;
        for (EsperaCarpeta w : folderWaiters.values()) if (username.equals(w.username)) return true;
        for (DownloadEntry d : downloads.values()) if (d.isActive() && username.equals(d.username)) return true;
        return false;
    }

    /** Deixa la connexió oberta sense cap fil. Torna false si fa falta. */
    private boolean adorm(String username, Socket sock) {
        Socket vell = null;
        synchronized (adormits) {
            if (necessari(username) || sock.isClosed() || peerSockets.get(username) != sock) return false;
            adormits.put(sock, username);
            if (adormits.size() > MAX_ADORMITS) {
                vell = adormits.keySet().iterator().next();
                peerSockets.remove(adormits.remove(vell), vell);
            }
        }
        if (vell != null) { try { vell.close(); } catch (IOException ignored) {} }
        return true;
    }

    /** Torna a escoltar una connexió adormida. Torna false si a l'altra banda ja han penjat. */
    private boolean desperta(String username, Socket sock) {
        byte[] primer = new byte[0];
        try {
            sock.setSoTimeout(1);
            int b = sock.getInputStream().read();
            if (b < 0) throw new IOException("han penjat");
            primer = new byte[] { (byte) b };
        } catch (SocketTimeoutException hiEs) {
            // Ningú no diu res: és viva
        } catch (IOException e) {
            peerSockets.remove(username, sock);
            try { sock.close(); } catch (IOException ignored) {}
            return false;
        }
        byte[] resta = primer;
        pool.execute(() -> readPeerLoop(username, sock, resta));
        return true;
    }

    private Socket connectDirect(String ip, int port, String connType, int timeoutMs) throws IOException {
        Socket s = new Socket();
        s.connect(new InetSocketAddress(ip, port), timeoutMs);
        OutputStream out = s.getOutputStream();
        out.write(SoulseekProtocol.encodePeerInit(config.username, connType, nextToken()));
        out.flush();
        return s;
    }

    private void readPeerLoop(String username, Socket sock, byte[] leading) {
        Socket prev = peerSockets.put(username, sock);
        if (prev != null && prev != sock) {
            synchronized (adormits) { adormits.remove(prev); }
            try { prev.close(); } catch (IOException ignored) {}
        }
        boolean dorm = false;
        try {
            SoulseekProtocol.FrameDecoder dec = new SoulseekProtocol.FrameDecoder();
            if (leading != null && leading.length > 0) {
                for (byte[] f : dec.push(leading, leading.length)) handlePeerFrame(username, sock, f);
            }
            InputStream in = sock.getInputStream();
            byte[] buf = new byte[16384];
            while (true) {
                boolean cal = necessari(username);
                sock.setSoTimeout(cal ? 300_000 : 10_000);
                int n;
                try {
                    n = in.read(buf);
                } catch (SocketTimeoutException callat) {
                    if (!cal && necessari(username)) continue;             // l'acaben de triar
                    dorm = !cal && dec.trailingBytes().length == 0 && adorm(username, sock);
                    if (!dorm && !cal && necessari(username)) continue;
                    break;
                }
                if (n == -1) break;
                List<byte[]> trames = dec.push(buf, n);
                for (byte[] f : trames) handlePeerFrame(username, sock, f);
                // Ja ha dit el que volia: que deixi el lloc a un altre
                if (!trames.isEmpty() && dec.trailingBytes().length == 0 && adorm(username, sock)) { dorm = true; break; }
            }
        } catch (Exception ignored) {
        } finally {
            if (!dorm) {
                peerSockets.remove(username, sock);
                try { sock.close(); } catch (IOException ignored) {}
            }
        }
    }

    private void handlePeerFrame(String username, Socket sock, byte[] frame) {
        SoulseekProtocol.ByteReader r = new SoulseekProtocol.ByteReader(frame);
        int code = r.i32();
        try {
            switch (code) {
                case SoulseekProtocol.P_FILE_SEARCH_RESPONSE: {
                    SoulseekProtocol.SearchResponse resp = SoulseekProtocol.decodeFileSearchResponse(r.rest());
                    onSearchResponse(resp);
                    break;
                }
                case SoulseekProtocol.P_SHARES_REQUEST: {
                    sendPeer(sock, SoulseekProtocol.encodeSharesReply(buildSharedDirs()));
                    break;
                }
                case SoulseekProtocol.P_SHARES_REPLY: {
                    List<SoulseekProtocol.DirEntry> dirs = SoulseekProtocol.decodeSharesReply(r.rest());
                    List<CompletableFuture<List<SoulseekProtocol.DirEntry>>> list = browseWaiters.remove(username);
                    if (list != null) {
                        for (CompletableFuture<List<SoulseekProtocol.DirEntry>> cf : list) cf.complete(dirs);
                    }
                    break;
                }
                case SoulseekProtocol.P_FOLDER_REPLY: {
                    SoulseekProtocol.FolderReply resp = SoulseekProtocol.decodeFolderReply(r.rest());
                    EsperaCarpeta w = folderWaiters.get(resp.token);
                    if (w == null || !w.username.equals(username)) break;
                    List<SoulseekProtocol.FileEntry> files = new ArrayList<>();
                    for (SoulseekProtocol.DirEntry d : resp.dirs) {
                        if (senseBarra(d.name).equals(senseBarra(w.folder))) { files = d.files; break; }
                    }
                    w.cf.complete(files);
                    break;
                }
                case SoulseekProtocol.P_USER_INFO_REPLY: {
                    String desc = r.str();
                    boolean hasPic = r.bool();
                    if (hasPic && r.remaining() >= 4) {
                        int len = r.i32();
                        if (len > 0 && len <= r.remaining()) r.bytes(len);
                    }
                    int uploads = r.remaining() >= 4 ? r.i32() : 0;
                    int qSize = r.remaining() >= 4 ? r.i32() : 0;
                    boolean full = r.remaining() >= 1 && r.bool();
                    UserInfo info = new UserInfo(username, desc, uploads, qSize, full);
                    List<CompletableFuture<UserInfo>> list = infoWaiters.remove(username);
                    if (list != null) {
                        for (CompletableFuture<UserInfo> cf : list) cf.complete(info);
                    }
                    break;
                }
                case SoulseekProtocol.P_TRANSFER_REQUEST: {
                    int dir = r.i32();
                    int token = r.i32();
                    String filename = r.str();
                    long size = (dir == SoulseekProtocol.TRANSFER_UPLOAD && r.remaining() >= 8) ? r.u64() : 0;
                    if (dir == SoulseekProtocol.TRANSFER_UPLOAD) {
                        DownloadEntry dl = findActiveDownload(username, filename);
                        if (dl != null) {
                            if (size > 0) dl.size = size;
                            dl.transferToken = token;
                            downloadsByToken.put(token, dl.id);
                            armConnectingWatchdog(dl);
                            setDownloadState(dl, "connecting", "", 0);
                            sendPeer(sock, SoulseekProtocol.encodeTransferReply(token, true, null));
                        } else {
                            sendPeer(sock, SoulseekProtocol.encodeTransferReply(token, false, "File not queued."));
                        }
                    } else {
                        File shared = resolveSharedVirtual(filename);
                        if (shared == null) {
                            sendPeer(sock, SoulseekProtocol.encodeTransferReply(token, false, "File not shared."));
                        } else if (activeUploads.get() >= MAX_UPLOAD_SLOTS) {
                            sendPeer(sock, SoulseekProtocol.encodeTransferReply(token, false, "Queued"));
                        } else {
                            sendPeer(sock, SoulseekProtocol.encodeTransferReply(token, true, null));
                            pool.execute(() -> sendUploadStream(username, token, shared));
                        }
                    }
                    break;
                }
                case SoulseekProtocol.P_TRANSFER_REPLY: {
                    int token = r.i32();
                    boolean allowed = r.bool();
                    String dlId = downloadsByToken.get(token);
                    DownloadEntry dl = dlId == null ? null : downloads.get(dlId);
                    if (dl == null) return;
                    if (allowed) {
                        if (r.remaining() >= 8) dl.size = r.u64();
                        pool.execute(() -> openDownloadStream(dl, token));
                    } else {
                        String reason = r.remaining() >= 4 ? r.str() : "Denied";
                        if (reason.toLowerCase(Locale.US).contains("queued")) {
                            onDownloadQueued(dl, dl.queuePlace, reason);
                        } else {
                            handleDownloadFailure(dl, reason);
                        }
                    }
                    break;
                }
                case SoulseekProtocol.P_PLACE_IN_QUEUE: {
                    String filename = r.str();
                    int place = r.i32();
                    DownloadEntry dl = findActiveDownload(username, filename);
                    if (dl != null) onDownloadQueued(dl, place, dl.reason.isEmpty() ? "Queued" : dl.reason);
                    break;
                }
                case SoulseekProtocol.P_UPLOAD_DENIED: {
                    String filename = r.str();
                    String reason = r.remaining() >= 4 ? r.str() : "Denied";
                    DownloadEntry dl = findActiveDownload(username, filename);
                    if (dl != null) handleDownloadFailure(dl, reason);
                    break;
                }
                case SoulseekProtocol.P_UPLOAD_FAILED: {
                    String filename = r.str();
                    DownloadEntry dl = findActiveDownload(username, filename);
                    if (dl != null) handleDownloadFailure(dl, "Upload failed");
                    break;
                }
                default:
                    break;
            }
        } catch (Exception ignored) {}
    }

    private static boolean isLoopbackHost(String host) {
        if (host == null) return false;
        String h = host.trim().toLowerCase(Locale.US);
        return "127.0.0.1".equals(h) || "localhost".equals(h) || "::1".equals(h);
    }

    private void connectDistributedParent(List<String[]> parents) {
        if (parentSocket != null || isLoopbackHost(config.serverHost)) return;
        if (!connectingParent.compareAndSet(0, 1)) return;
        try {
            int limit = Math.min(5, parents.size());
            for (int i = 0; i < limit; i++) {
                if (!isConnected() || parentSocket != null) break;
                String[] p = parents.get(i);
                int port;
                try { port = Integer.parseInt(p[2]); } catch (Exception e) { continue; }
                if (port <= 0 || port >= 65536 || "0.0.0.0".equals(p[1])) continue;
                try {
                    Socket s = connectDirect(p[1], port, "D", 3500);
                    if (!isConnected()) { s.close(); break; }
                    parentSocket = s;
                    sendServer(SoulseekProtocol.encodeHaveNoParent(false));
                    veins.execute(() -> readDistributedLoop(s, new byte[0], true));
                    return;
                } catch (Exception ignored) {}
            }
        } finally {
            connectingParent.set(0);
        }
    }

    private void readDistributedLoop(Socket sock, byte[] leading, boolean isParent) {
        try {
            sock.setSoTimeout(300_000);
            SoulseekProtocol.FrameDecoder dec = new SoulseekProtocol.FrameDecoder();
            if (leading != null && leading.length > 0) {
                for (byte[] f : dec.push(leading, leading.length)) handleDistributedFrame(f, isParent);
            }
            InputStream in = sock.getInputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) != -1) {
                for (byte[] f : dec.push(buf, n)) handleDistributedFrame(f, isParent);
            }
        } catch (Exception ignored) {
        } finally {
            try { sock.close(); } catch (IOException ignored) {}
            if (isParent && parentSocket == sock) {
                parentSocket = null;
                if (isConnected()) sendServer(SoulseekProtocol.encodeHaveNoParent(true));
            }
        }
    }

    private void handleDistributedFrame(byte[] frame, boolean isParent) {
        if (frame == null || frame.length < 1) return;
        try {
            SoulseekProtocol.ByteReader r = new SoulseekProtocol.ByteReader(frame);
            int code = r.u8();
            if (code == SoulseekProtocol.D_SEARCH) {
                r.u32(); // unknown
                String username = r.str();
                int token = r.i32();
                String query = r.str();
                handleIncomingSearch(username, token, query);
            } else if (isParent && code == SoulseekProtocol.D_BRANCH_LEVEL) {
                sendServer(SoulseekProtocol.encodeBranchLevel(r.i32() + 1));
            } else if (isParent && code == SoulseekProtocol.D_BRANCH_ROOT) {
                String root = r.str();
                if (!root.isEmpty()) sendServer(SoulseekProtocol.encodeBranchRoot(root));
            }
        } catch (Exception ignored) {}
    }

    // ---------- Search ----------

    private boolean shouldUseOpenSources() {
        Boolean ov = openSourcesOverride;
        if (ov != null) return ov;
        return !isLoopbackHost(config.serverHost);
    }

    private void rememberHttpUrl(String username, String filename, String url) {
        if (username == null || filename == null || url == null || url.isEmpty()) return;
        if (httpUrlsByKey.size() > 4000) httpUrlsByKey.clear();
        httpUrlsByKey.put(username + "\0" + filename, url);
    }

    SearchSession startSearch(String query, boolean wishlist) {
        String clean = query == null ? "" : query.trim();
        if (clean.isEmpty()) throw new IllegalArgumentException("Empty query");
        boolean canOpen = !wishlist && shouldUseOpenSources();
        if (!isConnected() && !canOpen) throw new IllegalStateException("Not connected to Soulseek");
        int token = nextToken();
        SearchSession s = new SearchSession(token, clean, wishlist);
        if (searches.size() > 40) {
            int oldestTok = -1;
            long oldestTs = Long.MAX_VALUE;
            for (SearchSession old : searches.values()) {
                if (old.createdAt < oldestTs) { oldestTs = old.createdAt; oldestTok = old.token; }
            }
            if (oldestTok >= 0) searches.remove(oldestTok);
        }
        searches.put(token, s);
        if (isConnected()) {
            sendServer(wishlist
                    ? SoulseekProtocol.encodeWishlistSearch(token, clean)
                    : SoulseekProtocol.encodeFileSearch(token, clean));
        }
        if (canOpen) {
            pool.execute(() -> runOpenSourceSearch(s));
        }
        return s;
    }

    private void runOpenSourceSearch(SearchSession s) {
        try {
            List<SoulseekRanking.Candidate> items = FontsObertes.cercaTotes(s.query, pool, allowLoopbackHttp);
            if (items.isEmpty() || searches.get(s.token) != s) return;
            int added = 0;
            synchronized (s.results) {
                for (SoulseekRanking.Candidate c : items) {
                    rememberHttpUrl(c.username, c.filename, c.url);
                    if (s.results.size() >= 900) break;
                    s.results.add(c);
                    added++;
                }
            }
            if (added > 0) {
                s.lastEmitAt = System.currentTimeMillis();
                listener.onSearchResults(s.token, s.query, added, s.results.size());
            }
        } catch (Exception ignored) {}
    }

    private void onSearchResponse(SoulseekProtocol.SearchResponse resp) {
        SearchSession s = searches.get(resp.token);
        if (s == null) return;
        int added = 0;
        synchronized (s.results) {
            for (SoulseekProtocol.FileEntry f : resp.files) {
                if (s.results.size() >= 900) break;
                s.results.add(new SoulseekRanking.Candidate(
                        resp.username, f.filename, f.size, f.bitrate, f.duration,
                        f.vbr, f.bitDepth, resp.slotFree, resp.avgSpeed, resp.queueLen
                ));
                added++;
            }
        }
        if (added <= 0) return;
        long now = System.currentTimeMillis();
        if (now - s.lastEmitAt >= 450) {
            s.lastEmitAt = now;
            s.emitPending = false;
            listener.onSearchResults(resp.token, s.query, added, s.results.size());
        } else if (!s.emitPending) {
            s.emitPending = true;
            scheduler.schedule(() -> {
                if (s.emitPending) {
                    s.emitPending = false;
                    s.lastEmitAt = System.currentTimeMillis();
                    listener.onSearchResults(s.token, s.query, 1, s.results.size());
                }
            }, 450, TimeUnit.MILLISECONDS);
        }
    }

    List<SoulseekRanking.Group> getSearchGroups(int token, String format, int minBitrate, boolean freeSlotOnly, int limit) {
        return getSearchGroups(token, format, minBitrate, 0, freeSlotOnly, limit);
    }

    List<SoulseekRanking.Group> getSearchGroups(int token, String format, int minBitrate, int maxBitrate, boolean freeSlotOnly, int limit) {
        SearchSession s = searches.get(token);
        if (s == null) return Collections.emptyList();
        List<SoulseekRanking.Candidate> snap;
        synchronized (s.results) {
            snap = new ArrayList<>(s.results);
        }
        return SoulseekRanking.groupAndRank(snap, s.query, format, minBitrate, maxBitrate, freeSlotOnly, limit);
    }

    // ---------- Browse & Info ----------

    CompletableFuture<List<SoulseekProtocol.DirEntry>> browseUser(String username) {
        CompletableFuture<List<SoulseekProtocol.DirEntry>> cf = new CompletableFuture<>();
        browseWaiters.computeIfAbsent(username, k -> Collections.synchronizedList(new ArrayList<>())).add(cf);
        ensurePeerSocket(username).whenComplete((sock, err) -> {
            if (err != null) cf.completeExceptionally(err);
            else sendPeer(sock, SoulseekProtocol.encodeSharesRequest());
        });
        scheduler.schedule(() -> {
            if (!cf.isDone()) cf.completeExceptionally(new IOException("Browse timeout"));
        }, 20, TimeUnit.SECONDS);
        return cf;
    }

    private static String senseBarra(String cami) {
        int n = cami.length();
        while (n > 0 && cami.charAt(n - 1) == '\\') n--;
        return cami.substring(0, n);
    }

    /** Els fitxers d'una sola carpeta, sense demanar tot el que comparteix. */
    CompletableFuture<List<SoulseekProtocol.FileEntry>> browseFolder(String username, String folder) {
        return browseFolder(username, folder, 12_000);
    }

    CompletableFuture<List<SoulseekProtocol.FileEntry>> browseFolder(String username, String folder, long timeoutMs) {
        int token = nextToken();
        EsperaCarpeta w = new EsperaCarpeta(username, folder);
        folderWaiters.put(token, w);
        w.cf.whenComplete((x, err) -> folderWaiters.remove(token));
        ensurePeerSocket(username).whenComplete((sock, err) -> {
            if (err != null) w.cf.completeExceptionally(err);
            else sendPeer(sock, SoulseekProtocol.encodeFolderRequest(token, folder));
        });
        scheduler.schedule(() -> w.cf.completeExceptionally(new IOException("Folder timeout")), timeoutMs, TimeUnit.MILLISECONDS);
        return w.cf;
    }

    CompletableFuture<UserInfo> getUserInfo(String username) {
        CompletableFuture<UserInfo> cf = new CompletableFuture<>();
        infoWaiters.computeIfAbsent(username, k -> Collections.synchronizedList(new ArrayList<>())).add(cf);
        ensurePeerSocket(username).whenComplete((sock, err) -> {
            if (err != null) cf.completeExceptionally(err);
            else sendPeer(sock, SoulseekProtocol.encodeUserInfoRequest());
        });
        scheduler.schedule(() -> {
            if (!cf.isDone()) cf.completeExceptionally(new IOException("User info timeout"));
        }, 12, TimeUnit.SECONDS);
        return cf;
    }

    // ---------- Downloads (with Deduplication, Auto-Fallback & Live Streaming) ----------

    DownloadEntry enqueueDownload(String username, String filename, long size, int bitrate, int duration,
                                  List<SoulseekRanking.Candidate> fallbacks) {
        return enqueueDownload(username, filename, size, bitrate, duration, "", fallbacks);
    }

    DownloadEntry enqueueDownload(String username, String filename, long size, int bitrate, int duration,
                                  String url, List<SoulseekRanking.Candidate> fallbacks) {
        for (DownloadEntry existing : downloads.values()) {
            if (existing.username.equals(username) && existing.filename.equals(filename)) {
                boolean validCompleted = "completed".equals(existing.state)
                        && existing.localFile != null && existing.localFile.isFile();
                if (existing.isActive() || validCompleted) {
                    return existing;
                }
            }
        }
        String resolvedUrl = (url != null && !url.isEmpty()) ? url : httpUrlsByKey.getOrDefault(username + "\0" + filename, "");
        if (!resolvedUrl.isEmpty()) rememberHttpUrl(username, filename, resolvedUrl);
        String name = SoulseekProtocol.splitVirtualPath(filename)[1];
        String id = makeId(username + ":" + filename);
        File target = uniqueFile(downloadDir, name);
        DownloadEntry dl = new DownloadEntry(id, username, filename, target, size, bitrate, duration);
        dl.url = resolvedUrl;
        if (fallbacks != null) {
            for (SoulseekRanking.Candidate f : fallbacks) {
                if (f == null) continue;
                if (f.url == null || f.url.isEmpty()) {
                    f.url = httpUrlsByKey.getOrDefault(f.username + "\0" + f.filename, "");
                } else {
                    rememberHttpUrl(f.username, f.filename, f.url);
                }
                dl.fallbacks.add(f);
            }
        }
        downloads.put(id, dl);
        listener.onDownloadUpdated(dl);
        kickDownload(dl);
        return dl;
    }

    private void clearQueueTimers(DownloadEntry dl) {
        if (dl.queueWatchdog != null) { dl.queueWatchdog.cancel(false); dl.queueWatchdog = null; }
        if (dl.queuePoller != null) { dl.queuePoller.cancel(false); dl.queuePoller = null; }
    }

    void cancelDownload(String id) {
        DownloadEntry dl = downloads.get(id);
        if (dl == null) return;
        dl.state = "cancelled";
        dl.espera = false;
        dl.updatedAt = System.currentTimeMillis();
        Socket s = dl.activeSocket;
        if (s != null) { try { s.close(); } catch (IOException ignored) {} }
        HttpURLConnection hc = dl.activeHttpConn;
        if (hc != null) { try { hc.disconnect(); } catch (Exception ignored) {} dl.activeHttpConn = null; }
        clearQueueTimers(dl);
        listener.onDownloadUpdated(dl);
    }

    DownloadEntry retryDownload(String id) {
        DownloadEntry dl = downloads.get(id);
        if (dl == null || "completed".equals(dl.state)) return null;
        Socket s = dl.activeSocket;
        if (s != null) { try { s.close(); } catch (IOException ignored) {} dl.activeSocket = null; }
        HttpURLConnection hc = dl.activeHttpConn;
        if (hc != null) { try { hc.disconnect(); } catch (Exception ignored) {} dl.activeHttpConn = null; }
        clearQueueTimers(dl);
        dl.samePeerRetries = 0;
        dl.reason = "";
        kickDownload(dl);
        return dl;
    }

    private List<SoulseekRanking.Candidate> untriedFallbacks(DownloadEntry dl) {
        if (!config.autoFallback || dl.fallbacks.isEmpty()) return Collections.emptyList();
        long now = System.currentTimeMillis();
        List<SoulseekRanking.Candidate> out = new ArrayList<>();
        for (SoulseekRanking.Candidate f : dl.fallbacks) {
            if (f == null || f.username == null || f.filename == null) continue;
            if (dl.triedKeys.contains(f.username + "\0" + f.filename)) continue;
            Long blocked = shareDeniedPeers.get(f.username);
            if (blocked != null && now - blocked < 30L * 60_000L) continue;
            out.add(f);
        }
        return out;
    }

    private void armConnectingWatchdog(DownloadEntry dl) {
        clearQueueTimers(dl);
        final String startUser = dl.username;
        final String startFile = dl.filename;
        dl.queueWatchdog = scheduler.schedule(() -> {
            if (!startUser.equals(dl.username) || !startFile.equals(dl.filename)) return;
            if ("connecting".equals(dl.state) && dl.downloaded <= dl.base) {
                handleDownloadFailure(dl, "Peer stalled at 0% (timeout)");
            }
        }, 14, TimeUnit.SECONDS);
    }

    private void onDownloadQueued(DownloadEntry dl, int place, String reason) {
        if ("cancelled".equals(dl.state) || "completed".equals(dl.state) || dl.espera || dl.downloaded > dl.base) return;
        if (place > 0) dl.queuePlace = place;
        if (dl.queuedSince == 0) dl.queuedSince = System.currentTimeMillis();
        String key = dl.username + "\0" + dl.filename;
        dl.queuedPeers.put(key, new SoulseekRanking.Candidate(
                dl.username, dl.filename, dl.size, dl.bitrate, dl.duration,
                false, 0, false, 0, dl.queuePlace > 0 ? dl.queuePlace : 50
        ));
        setDownloadState(dl, "queued", reason, dl.queuePlace);

        // Amb un bon tros ja baixat, val més esperar aquest: una altra font el tornaria a començar
        List<SoulseekRanking.Candidate> untried = dl.base > 0 ? Collections.emptyList() : untriedFallbacks(dl);
        if (dl.queuePlace > 2) {
            for (SoulseekRanking.Candidate f : untried) {
                if (f.slotFree || Math.max(0, f.queueLen) + 2 < dl.queuePlace) {
                    handleDownloadFailure(dl, "Queued #" + dl.queuePlace);
                    return;
                }
            }
        }

        clearQueueTimers(dl);
        final String startUser = dl.username;
        final String startFile = dl.filename;
        if (!untried.isEmpty()) {
            dl.queueWatchdog = scheduler.schedule(() -> {
                if (!"queued".equals(dl.state) || dl.downloaded > dl.base
                        || !startUser.equals(dl.username) || !startFile.equals(dl.filename)) return;
                if (!untriedFallbacks(dl).isEmpty()) {
                    handleDownloadFailure(dl, dl.queuePlace > 0 ? ("Queued #" + dl.queuePlace) : "Queued");
                } else {
                    armPatientQueueHold(dl);
                }
            }, 15, TimeUnit.SECONDS);
            return;
        }
        armPatientQueueHold(dl);
    }

    private void armPatientQueueHold(DownloadEntry dl) {
        clearQueueTimers(dl);
        final String startUser = dl.username;
        final String startFile = dl.filename;
        if (dl.queuedSince == 0) dl.queuedSince = System.currentTimeMillis();
        dl.queuePoller = scheduler.scheduleAtFixedRate(() -> {
            if (!"queued".equals(dl.state) || dl.downloaded > dl.base
                    || !startUser.equals(dl.username) || !startFile.equals(dl.filename)) {
                clearQueueTimers(dl);
                return;
            }
            if (System.currentTimeMillis() - dl.queuedSince > 10L * 60_000L) {
                clearQueueTimers(dl);
                handleDownloadFailure(dl, "Queue wait timeout");
                return;
            }
            ensurePeerSocket(dl.username).whenComplete((sock, err) -> {
                if (!"queued".equals(dl.state) || !startUser.equals(dl.username)) return;
                if (err != null || sock == null) {
                    handleDownloadFailure(dl, "Queued peer disconnected");
                    return;
                }
                sendPeer(sock, SoulseekProtocol.encodeQueueUpload(dl.filename));
                sendPeer(sock, SoulseekProtocol.encodePlaceInQueueRequest(dl.filename));
            });
        }, 35, 35, TimeUnit.SECONDS);
    }

    private void kickDownload(DownloadEntry dl) {
        if ("cancelled".equals(dl.state) || "completed".equals(dl.state)) return;
        final int torn = ++dl.torn;
        dl.espera = false;
        dl.base = dl.downloaded;
        dl.queuedSince = 0;
        String directUrl = (dl.url != null && !dl.url.isEmpty())
                ? dl.url : httpUrlsByKey.getOrDefault(dl.username + "\0" + dl.filename, "");
        if (!directUrl.isEmpty() || (dl.username != null && dl.username.startsWith("@"))) {
            dl.url = directUrl;
            pool.execute(() -> kickHttpDownload(dl));
            return;
        }
        if (haEntrat && !isConnected()) { deixaEnEspera(dl); return; }
        setDownloadState(dl, "connecting", "", 0);
        armConnectingWatchdog(dl);
        ensurePeerSocket(dl.username).whenComplete((sock, err) -> {
            if (dl.torn != torn) return;
            if (err != null) {
                handleDownloadFailure(dl, err.getMessage());
                return;
            }
            if ("cancelled".equals(dl.state)) return;
            sendPeer(sock, SoulseekProtocol.encodeQueueUpload(dl.filename));
            int token = nextToken();
            dl.transferToken = token;
            downloadsByToken.put(token, dl.id);
            sendPeer(sock, SoulseekProtocol.encodeTransferRequest(SoulseekProtocol.TRANSFER_DOWNLOAD, token, dl.filename, 0));
        });
    }

    private void kickHttpDownload(DownloadEntry dl) {
        if ("cancelled".equals(dl.state) || "completed".equals(dl.state)) return;
        if (!FontsObertes.esUrlAudioSegura(dl.url, allowLoopbackHttp)) {
            handleDownloadFailure(dl, "Invalid or blocked audio URL");
            return;
        }
        setDownloadState(dl, "connecting", "", 0);
        HttpURLConnection conn = null;
        try {
            String currentUrl = dl.url;
            long existing = dl.localFile.exists() ? dl.localFile.length() : 0L;
            int code = 0;
            for (int hop = 0; hop < 5; hop++) {
                if (!FontsObertes.esUrlAudioSegura(currentUrl, allowLoopbackHttp)) {
                    throw new IOException("Blocked HTTP redirect");
                }
                conn = (HttpURLConnection) new URL(currentUrl).openConnection();
                dl.activeHttpConn = conn;
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(12_000);
                conn.setReadTimeout(25_000);
                conn.setRequestProperty("User-Agent", "DonutRadio-Android/2.1");
                if (existing > 0) conn.setRequestProperty("Range", "bytes=" + existing + "-");
                code = conn.getResponseCode();
                if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                    String loc = conn.getHeaderField("Location");
                    conn.disconnect();
                    if (loc == null || loc.isEmpty()) throw new IOException("Empty HTTP redirect");
                    currentUrl = new URL(new URL(currentUrl), loc).toString();
                    continue;
                }
                break;
            }
            if ("cancelled".equals(dl.state) || conn == null) return;
            if (code != 200 && code != 206) throw new IOException("HTTP " + code);

            boolean resuming = existing > 0 && code == 206;
            long startOff = resuming ? existing : 0L;
            long contentLen = conn.getContentLengthLong();
            if (contentLen > 0) dl.size = startOff + contentLen;
            dl.downloaded = startOff;
            setDownloadState(dl, "downloading", "", 0);

            long lastBytes = startOff;
            long lastTs = System.currentTimeMillis();
            try (InputStream in = conn.getInputStream();
                 FileOutputStream fos = new FileOutputStream(dl.localFile, resuming)) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) != -1) {
                    if ("cancelled".equals(dl.state)) return;
                    fos.write(buf, 0, n);
                    long prev = dl.downloaded;
                    dl.downloaded += n;
                    long now = System.currentTimeMillis();
                    boolean crossedStart = (prev < 131072 && dl.downloaded >= 131072)
                            || (prev < 262144 && dl.downloaded >= 262144);
                    if (crossedStart || now - lastTs >= 320) {
                        long dt = Math.max(1L, now - lastTs);
                        dl.speed = Math.round(((dl.downloaded - lastBytes) / (double) dt) * 1000.0);
                        lastBytes = dl.downloaded;
                        lastTs = now;
                        dl.updatedAt = now;
                        listener.onDownloadUpdated(dl);
                    }
                }
                fos.flush();
            }

            if ("cancelled".equals(dl.state)) return;
            if (dl.downloaded < 8192L) throw new IOException("HTTP audio file too small");
            dl.size = Math.max(dl.size, dl.downloaded);
            dl.speed = 0;
            addLibraryItem(new LibraryItem(
                    dl.id, dl.title, dl.album, dl.username, dl.filename,
                    dl.localFile.getAbsolutePath(), dl.mime, dl.size, dl.bitrate, dl.duration,
                    System.currentTimeMillis()
            ));
            advertiseShares();
            setDownloadState(dl, "completed", "", 0);
        } catch (Exception e) {
            if (!"cancelled".equals(dl.state)) {
                handleDownloadFailure(dl, e.getMessage() == null ? "HTTP download failed" : e.getMessage());
            }
        } finally {
            dl.activeHttpConn = null;
            if (conn != null) { try { conn.disconnect(); } catch (Exception ignored) {} }
        }
    }

    private void openDownloadStream(DownloadEntry dl, int token) {
        final int torn = dl.torn;
        Socket sock = null;
        try {
            PeerAddress addr = getPeerAddress(dl.username).get(5, TimeUnit.SECONDS);
            sock = connectDirect(addr.ip, addr.port, "F", 6_000);
        } catch (Exception e) {
            try {
                CompletableFuture<Socket> cf = new CompletableFuture<>();
                pendingPierce.put(token, cf);
                sendServer(SoulseekProtocol.encodeConnectToPeer(token, dl.username, "F"));
                sock = cf.get(10, TimeUnit.SECONDS);
            } catch (Exception e2) {
                pendingPierce.remove(token);
                if (dl.torn == torn) handleDownloadFailure(dl, "Could not open file transfer");
                return;
            }
        }
        if (dl.torn != torn) { try { sock.close(); } catch (IOException ignored) {} return; }
        receiveFileOnSocket(dl, sock, token, null, false);
    }

    private void handleIncomingFileSocket(String username, Socket sock, byte[] leading) {
        try {
            byte[] buf = leading == null ? new byte[0] : leading;
            InputStream in = sock.getInputStream();
            while (buf.length < 4) {
                byte[] tmp = new byte[4 - buf.length];
                int n = in.read(tmp);
                if (n <= 0) { sock.close(); return; }
                byte[] next = new byte[buf.length + n];
                System.arraycopy(buf, 0, next, 0, buf.length);
                System.arraycopy(tmp, 0, next, buf.length, n);
                buf = next;
            }
            int token = ByteBuffer.wrap(buf, 0, 4).order(ByteOrder.LITTLE_ENDIAN).getInt();
            String dlId = downloadsByToken.get(token);
            DownloadEntry dl = dlId == null ? null : downloads.get(dlId);
            if (dl == null || !dl.username.equals(username)) {
                sock.close();
                return;
            }
            byte[] rest = buf.length > 4 ? Arrays.copyOfRange(buf, 4, buf.length) : new byte[0];
            receiveFileOnSocket(dl, sock, token, rest, true);
        } catch (IOException e) {
            try { sock.close(); } catch (IOException ignored) {}
        }
    }

    private void receiveFileOnSocket(DownloadEntry dl, Socket sock, int token, byte[] leading, boolean skipTicket) {
        if ("cancelled".equals(dl.state)) {
            try { sock.close(); } catch (IOException ignored) {}
            return;
        }
        clearQueueTimers(dl);
        dl.espera = false;
        dl.activeSocket = sock;
        try {
            sock.setSoTimeout(22_000);
            OutputStream out = sock.getOutputStream();
            if (!skipTicket) out.write(SoulseekProtocol.encodeTransferTicket(token));
            long resume = dl.localFile.exists() ? dl.localFile.length() : 0;
            dl.downloaded = resume;
            out.write(SoulseekProtocol.encodeTransferOffset(resume));
            out.flush();

            setDownloadState(dl, "downloading", "", 0);
            long lastBytes = resume;
            long lastTs = System.currentTimeMillis();

            try (FileOutputStream fos = new FileOutputStream(dl.localFile, resume > 0)) {
                if (leading != null && leading.length > 0) {
                    fos.write(leading);
                    dl.downloaded += leading.length;
                }
                InputStream in = sock.getInputStream();
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) != -1) {
                    if ("cancelled".equals(dl.state)) return;
                    fos.write(buf, 0, n);
                    long prevBytes = dl.downloaded;
                    dl.downloaded += n;
                    long now = System.currentTimeMillis();
                    boolean crossedStart = (prevBytes < 131072 && dl.downloaded >= 131072)
                            || (prevBytes < 262144 && dl.downloaded >= 262144);
                    if (crossedStart || now - lastTs >= 320) {
                        long dt = Math.max(1, now - lastTs);
                        dl.speed = Math.round(((dl.downloaded - lastBytes) / (double) dt) * 1000.0);
                        lastBytes = dl.downloaded;
                        lastTs = now;
                        dl.updatedAt = now;
                        listener.onDownloadUpdated(dl);
                    }
                    if (dl.size > 0 && dl.downloaded >= dl.size) {
                        break;
                    }
                }
                fos.flush();
            }

            if ("cancelled".equals(dl.state)) return;
            if (dl.downloaded > 0 && (dl.size == 0 || dl.downloaded >= dl.size)) {
                dl.size = Math.max(dl.size, dl.downloaded);
                dl.speed = 0;
                addLibraryItem(new LibraryItem(
                        dl.id, dl.title, dl.album, dl.username, dl.filename,
                        dl.localFile.getAbsolutePath(), dl.mime, dl.size, dl.bitrate, dl.duration,
                        System.currentTimeMillis()
                ));
                advertiseShares();
                setDownloadState(dl, "completed", "", 0);
            } else {
                if (dl.activeSocket == sock) handleDownloadFailure(dl, "Transfer ended prematurely");
            }
        } catch (IOException e) {
            // Si el sòcol ja no és el de la baixada, l'ha tancat un altre: ja se n'ha ocupat
            if (dl.activeSocket == sock && !"cancelled".equals(dl.state)) handleDownloadFailure(dl, e.getMessage());
        } finally {
            if (dl.activeSocket == sock) dl.activeSocket = null;
            try { sock.close(); } catch (IOException ignored) {}
        }
    }

    private void handleDownloadFailure(DownloadEntry dl, String reason) {
        if ("cancelled".equals(dl.state) || "completed".equals(dl.state) || dl.espera) return;
        if (haEntrat && !isConnected() && potSerXarxa(reason)) { deixaEnEspera(dl); return; }
        clearQueueTimers(dl);
        Socket oldSock = dl.activeSocket;
        if (oldSock != null) { try { oldSock.close(); } catch (IOException ignored) {} dl.activeSocket = null; }
        HttpURLConnection oldHttp = dl.activeHttpConn;
        if (oldHttp != null) { try { oldHttp.disconnect(); } catch (Exception ignored) {} dl.activeHttpConn = null; }
        String rStr = reason == null ? "Failed" : reason;
        boolean shareBlocked = isShareBlockReason(rStr);
        String rl = rStr.toLowerCase(Locale.US);
        if (shareBlocked) {
            shareDeniedPeers.put(dl.username, System.currentTimeMillis());
            dl.queuedPeers.remove(dl.username + "\0" + dl.filename);
        } else if (rl.contains("not shared") || rl.contains("denied") || rl.contains("offline")
                || rl.contains("disconnected") || rl.contains("unreachable") || rl.contains("queue wait timeout")) {
            dl.queuedPeers.remove(dl.username + "\0" + dl.filename);
        }

        boolean isTransient = !shareBlocked && (rl.contains("premature") || rl.contains("socket")
                || rl.contains("timeout") || rl.contains("reset") || rl.contains("upload failed"));
        if (isTransient && dl.downloaded > 0 && dl.samePeerRetries < 2) {
            dl.samePeerRetries++;
            setDownloadState(dl, "queued", "Reintentando (" + dl.samePeerRetries + "/2)…", 0);
            scheduler.schedule(() -> {
                if (!"cancelled".equals(dl.state) && !"completed".equals(dl.state)) kickDownload(dl);
            }, 1200, TimeUnit.MILLISECONDS);
            return;
        }

        if (config.autoFallback && !dl.fallbacks.isEmpty()) {
            long now = System.currentTimeMillis();
            for (SoulseekRanking.Candidate f : dl.fallbacks) {
                Long blocked = shareDeniedPeers.get(f.username);
                if (blocked != null && now - blocked < 30L * 60_000L) {
                    dl.triedKeys.add(f.username + "\0" + f.filename);
                }
            }
            SoulseekRanking.Candidate next = SoulseekRanking.nextFallback(dl.fallbacks, dl.triedKeys);
            if (next != null) {
                dl.triedKeys.add(next.username + "\0" + next.filename);
                switchToCandidate(dl, next, shareBlocked ? "peer exige compartir" : rStr);
                return;
            }
        }

        if (config.autoFallback && !dl.queuedPeers.isEmpty()) {
            SoulseekRanking.Candidate bestQueued = null;
            String bestKey = null;
            for (Map.Entry<String, SoulseekRanking.Candidate> e : dl.queuedPeers.entrySet()) {
                if (dl.requeuedKeys.contains(e.getKey())) continue;
                if (shareDeniedPeers.containsKey(e.getValue().username)) continue;
                if (bestQueued == null || e.getValue().queueLen < bestQueued.queueLen) {
                    bestQueued = e.getValue();
                    bestKey = e.getKey();
                }
            }
            if (bestQueued != null) {
                dl.requeuedKeys.add(bestKey);
                String tag = bestQueued.queueLen > 0 ? ("cola más corta #" + bestQueued.queueLen) : "en cola";
                switchToCandidate(dl, bestQueued, tag);
                return;
            }
        }

        dl.speed = 0;
        setDownloadState(dl, "failed", rStr, 0);
    }

    private void switchToCandidate(DownloadEntry dl, SoulseekRanking.Candidate next, String tag) {
        if (dl.localFile != null && dl.localFile.exists()) dl.localFile.delete();
        String newName = SoulseekProtocol.splitVirtualPath(next.filename)[1];
        dl.localFile = uniqueFile(downloadDir, newName);
        dl.mime = SoulseekProtocol.mimeForFile(newName);
        dl.username = next.username;
        dl.filename = next.filename;
        dl.url = (next.url != null && !next.url.isEmpty())
                ? next.url : httpUrlsByKey.getOrDefault(next.username + "\0" + next.filename, "");
        if (next.size > 0) dl.size = next.size;
        if (next.bitrate > 0) dl.bitrate = next.bitrate;
        dl.downloaded = 0;
        dl.queuePlace = 0;
        dl.samePeerRetries = 0;
        setDownloadState(dl, "queued", "Fallback → " + next.username + " (" + tag + ")", 0);
        kickDownload(dl);
    }

    private void handleIncomingSearch(String requester, int token, String query) {
        if (requester == null || requester.equals(config.username) || query == null) return;
        String[] terms = query.toLowerCase(Locale.US).trim().split("\\s+");
        List<SoulseekProtocol.FileEntry> hits = new ArrayList<>();
        synchronized (library) {
            for (LibraryItem item : library) {
                File f = item.localPath == null ? null : new File(item.localPath);
                if (f == null || !f.isFile()) continue;
                String hay = ("donuttracks\\" + f.getName()).toLowerCase(Locale.US);
                boolean ok = true;
                for (String t : terms) {
                    if (!t.isEmpty() && !hay.contains(t)) { ok = false; break; }
                }
                if (ok) {
                    hits.add(new SoulseekProtocol.FileEntry(
                            "DonutTracks\\" + f.getName(), f.length(),
                            SoulseekProtocol.fileExt(f.getName()), item.bitrate, item.duration, false, 0
                    ));
                    if (hits.size() >= 30) break;
                }
            }
        }
        if (hits.isEmpty()) return;
        ensurePeerSocket(requester).whenComplete((sock, err) -> {
            if (err != null) return;
            boolean slotFree = activeUploads.get() < MAX_UPLOAD_SLOTS;
            sendPeer(sock, SoulseekProtocol.encodeFileSearchResponse(
                    config.username, token, hits, slotFree, 0, 0
            ));
        });
    }

    private void sendUploadStream(String username, int token, File shared) {
        activeUploads.incrementAndGet();
        Socket sock = null;
        try {
            PeerAddress addr = getPeerAddress(username).get(5, TimeUnit.SECONDS);
            sock = connectDirect(addr.ip, addr.port, "F", 6_000);
            OutputStream out = sock.getOutputStream();
            out.write(SoulseekProtocol.encodeTransferTicket(token));
            out.flush();
            InputStream in = sock.getInputStream();
            byte[] offBuf = new byte[8];
            int got = 0;
            while (got < 8) {
                int n = in.read(offBuf, got, 8 - got);
                if (n <= 0) return;
                got += n;
            }
            long start = Math.max(0L, ByteBuffer.wrap(offBuf).order(ByteOrder.LITTLE_ENDIAN).getLong());
            try (FileInputStream fis = new FileInputStream(shared)) {
                if (start > 0) fis.getChannel().position(start);
                byte[] buf = new byte[16384];
                int n;
                while ((n = fis.read(buf)) != -1) out.write(buf, 0, n);
                out.flush();
            }
        } catch (Exception ignored) {
        } finally {
            activeUploads.decrementAndGet();
            if (sock != null) { try { sock.close(); } catch (IOException ignored) {} }
        }
    }

    private void setDownloadState(DownloadEntry dl, String state, String reason, int queuePlace) {
        dl.state = state;
        dl.reason = reason == null ? "" : reason;
        dl.queuePlace = queuePlace;
        dl.updatedAt = System.currentTimeMillis();
        listener.onDownloadUpdated(dl);
    }

    private DownloadEntry findActiveDownload(String username, String filename) {
        for (DownloadEntry dl : downloads.values()) {
            if (dl.username.equals(username) && dl.filename.equals(filename) && dl.isActive()) return dl;
        }
        return null;
    }

    void addLibraryItem(LibraryItem item) {
        synchronized (library) {
            library.removeIf(x -> x.id.equals(item.id));
            library.add(0, item);
        }
        listener.onLibraryChanged();
    }

    LibraryItem findLibraryItem(String id) {
        synchronized (library) {
            for (LibraryItem x : library) if (x.id.equals(id)) return x;
        }
        return null;
    }

    // ---------- Community ----------

    void joinRoom(String room) {
        if (room == null || room.trim().isEmpty()) return;
        String r = room.trim();
        if (!config.rooms.contains(r)) config.rooms.add(r);
        if (isConnected()) sendServer(SoulseekProtocol.encodeJoinRoom(r));
    }

    void leaveRoom(String room) {
        config.rooms.remove(room);
        rooms.remove(room);
        if (isConnected()) sendServer(SoulseekProtocol.encodeLeaveRoom(room));
    }

    void sayInRoom(String room, String msg) {
        if (isConnected() && room != null && msg != null && !msg.trim().isEmpty()) {
            sendServer(SoulseekProtocol.encodeSayInRoom(room, msg.trim()));
        }
    }

    void watchFriend(String username) {
        if (username == null || username.trim().isEmpty()) return;
        String u = username.trim();
        if (!config.friends.contains(u)) config.friends.add(u);
        if (isConnected()) {
            sendServer(SoulseekProtocol.encodeWatchUser(u));
            sendServer(SoulseekProtocol.encodeGetUserStatus(u));
            sendServer(SoulseekProtocol.encodeGetUserStats(u));
        }
    }

    void removeFriend(String username) {
        config.friends.remove(username);
        friends.remove(username);
    }

    void addWishlist(String query) {
        if (query == null || query.trim().isEmpty()) return;
        String q = query.trim();
        if (!config.wishlist.contains(q)) {
            config.wishlist.add(q);
            if (isConnected()) startSearch(q, true);
        }
    }

    void removeWishlist(String query) {
        config.wishlist.remove(query);
    }

    // ---------- Helpers ----------

    private static String makeId(String seed) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] d = md.digest((seed + ":" + System.nanoTime()).getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(16);
            for (int i = 0; i < 8; i++) sb.append(String.format(Locale.US, "%02x", d[i] & 0xff));
            return sb.toString();
        } catch (Exception e) {
            return Long.toHexString(System.nanoTime());
        }
    }

    private static File uniqueFile(File dir, String rawName) {
        String safe = (rawName == null ? "track.bin" : rawName).replaceAll("[/\\\\?%*:|\"<>]", "_");
        if (safe.startsWith(".")) safe = "_" + safe.substring(1);
        if (safe.length() > 180) safe = safe.substring(0, 180);
        int dot = safe.lastIndexOf('.');
        String stem = dot > 0 ? safe.substring(0, dot) : safe;
        String ext = dot > 0 ? safe.substring(dot) : "";
        File candidate = new File(dir, safe);
        int i = 1;
        while (candidate.exists() && i < 1000) {
            candidate = new File(dir, stem + " (" + i + ")" + ext);
            i++;
        }
        return candidate;
    }

    List<DownloadEntry> listDownloads() {
        List<DownloadEntry> out = new ArrayList<>(downloads.values());
        out.sort(Comparator.comparingLong((DownloadEntry d) -> d.createdAt).reversed());
        return out;
    }
}
