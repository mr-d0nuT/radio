package cat.mrdonut.radio;

import org.junit.Test;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

public class SoulseekEngineTest {

    @Test
    public void protocolRoundtripAndCoalescedFraming() throws Exception {
        byte[] f1 = SoulseekProtocol.encodePeerInit("alice", "F", 777);
        byte[] raw = new byte[]{1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12};
        byte[] joined = new byte[f1.length + raw.length];
        System.arraycopy(f1, 0, joined, 0, f1.length);
        System.arraycopy(raw, 0, joined, f1.length, raw.length);

        SoulseekProtocol.FrameDecoder dec = new SoulseekProtocol.FrameDecoder();
        byte[] first = dec.popOne(joined, joined.length);
        assertNotNull(first);
        SoulseekProtocol.ByteReader r = new SoulseekProtocol.ByteReader(first);
        assertEquals(SoulseekProtocol.PI_PEER_INIT, r.u8());
        assertEquals("alice", r.str());
        assertEquals("F", r.str());
        assertEquals(777, r.i32());
        assertArrayEquals(raw, dec.trailingBytes());

        assertEquals("127.0.0.1", SoulseekProtocol.ipFromU32LE(SoulseekProtocol.ipToU32("127.0.0.1")));

        SoulseekProtocol.FileEntry fe = new SoulseekProtocol.FileEntry(
                "Music\\Daft\\One More Time.flac", 123456L, "flac", 980, 320, false, 16);
        byte[] sr = SoulseekProtocol.encodeFileSearchResponse("dj", 42, Collections.singletonList(fe), true, 900000, 1);
        byte[] srFrame = new SoulseekProtocol.FrameDecoder().push(sr, sr.length).get(0);
        SoulseekProtocol.ByteReader srReader = new SoulseekProtocol.ByteReader(srFrame);
        assertEquals(SoulseekProtocol.P_FILE_SEARCH_RESPONSE, srReader.i32());
        SoulseekProtocol.SearchResponse decoded = SoulseekProtocol.decodeFileSearchResponse(srReader.rest());
        assertEquals("dj", decoded.username);
        assertEquals(42, decoded.token);
        assertTrue(decoded.slotFree);
        assertEquals(1, decoded.files.size());
        assertEquals(980, decoded.files.get(0).bitrate);
    }

    @Test
    public void rankingGroupsAndSelectsFallback() {
        SoulseekRanking.Candidate low = new SoulseekRanking.Candidate(
                "slow", "a\\01 - Song.mp3", 3_000_000, 128, 200, false, 0, false, 20_000, 25);
        SoulseekRanking.Candidate hi = new SoulseekRanking.Candidate(
                "fast", "b\\Song [FLAC].flac", 28_000_000, 960, 200, false, 16, true, 900_000, 0);
        SoulseekRanking.Candidate nonAudio = new SoulseekRanking.Candidate(
                "pic", "b\\cover.jpg", 50_000, 0, 0, false, 0, true, 900_000, 0);

        List<SoulseekRanking.Group> groups = SoulseekRanking.groupAndRank(
                Arrays.asList(low, hi, nonAudio), "song", "all", 0, false, 50);
        assertEquals(1, groups.size());
        assertEquals("fast", groups.get(0).best.username);
        assertEquals(2, groups.get(0).peers.size());

        Set<String> tried = new HashSet<>();
        tried.add("fast\0b\\Song [FLAC].flac");
        SoulseekRanking.Candidate fb = SoulseekRanking.nextFallback(groups.get(0).peers, tried);
        assertNotNull(fb);
        assertEquals("slow", fb.username);

        assertEquals(
                SoulseekRanking.normalizeTrackKey("Music\\Beyoncé\\01 - Don't Stop Déjà Vu - Remastered 2011.flac"),
                SoulseekRanking.normalizeTrackKey("Shared\\Beyonce\\2-01 - Dont_Stop Deja Vu (Original Mix).mp3")
        );
        assertEquals("группа крови", SoulseekRanking.normalizeTrackKey("Music\\Кино\\01 - Группа крови.flac"));

        SoulseekRanking.Candidate albumIntro = new SoulseekRanking.Candidate(
                "u1", "Music\\Banda Blava\\Mar Endins\\01 - Intro.flac", 20_000_000, 950, 60, false, 16, true, 500_000, 0);
        SoulseekRanking.Candidate titleTrack = new SoulseekRanking.Candidate(
                "u2", "Music\\Banda Blava\\Mar Endins\\03 - Mar Endins.flac", 25_000_000, 950, 210, false, 16, true, 500_000, 0);
        assertTrue(SoulseekRanking.score(titleTrack, "banda blava mar endins")
                > SoulseekRanking.score(albumIntro, "banda blava mar endins"));

        SoulseekRanking.Candidate deepFlac = new SoulseekRanking.Candidate(
                "deep", "x\\Song.flac", 28_000_000, 980, 200, false, 16, false, 900_000, 45);
        SoulseekRanking.Candidate shortMp3 = new SoulseekRanking.Candidate(
                "short", "x\\Song.mp3", 8_000_000, 320, 200, false, 0, false, 400_000, 2);
        assertEquals("short", SoulseekRanking.nextFallback(Arrays.asList(deepFlac, shortMp3), new HashSet<>()).username);
    }

    @Test
    public void searchRulesNormalizationFallbackFullPathTieBreakAndGenericStrict() {
        for (String q : Arrays.asList(
                "Chicane - Saltwater (chicane club edit)",
                "Chicane - Saltwater chicane club edit",
                "Chicane - Saltwater [chicane club edit]",
                "CHICANE_-_SALTWATER_(CHICANE_CLUB_EDIT)",
                "Chicane - Saltwater - Chicane Club Edit"
        )) {
            SoulseekRanking.QueryInfo info = SoulseekRanking.analyzeSearchQuery(q);
            assertTrue(q, info.hasVersion);
            assertTrue(q, !info.isGenericVersion);
            assertEquals("chicane saltwater", info.baseQuery);
            assertEquals("chicane saltwater club edit", info.exactQuery);
        }

        List<SoulseekRanking.Candidate> swarm = Arrays.asList(
                new SoulseekRanking.Candidate("offshore", "Music\\Chicane\\03-offshore.flac", 28_000_000, 980, 240, false, 16, true, 700_000, 0),
                new SoulseekRanking.Candidate("radio_q", "Shared\\Chicane - Saltwater (Radio Edit).mp3", 6_000_000, 192, 200, false, 0, false, 100_000, 20),
                new SoulseekRanking.Candidate("tomski_320", "Shared\\Chicane - Saltwater (Tomski Remix).mp3", 12_000_000, 320, 420, false, 0, true, 400_000, 0),
                new SoulseekRanking.Candidate("folder_flac", "Music\\Chicane\\01-saltwater.flac", 30_000_000, 960, 210, false, 16, true, 500_000, 0),
                new SoulseekRanking.Candidate("club_queued_flac", "Shared\\Chicane - Saltwater (Chicane Club Edit).flac", 34_000_000, 970, 350, false, 16, false, 600_000, 9),
                new SoulseekRanking.Candidate("club_free_320", "Shared\\Chicane - Saltwater [Chicane Club Edit].mp3", 11_000_000, 320, 350, false, 0, true, 350_000, 0),
                new SoulseekRanking.Candidate("club_folder_flac", "Music\\Chicane\\02-saltwater (chicane club edit).flac", 35_000_000, 990, 350, false, 16, true, 650_000, 0)
        );

        List<SoulseekRanking.Group> withParens = SoulseekRanking.groupAndRank(
                swarm, "Chicane - Saltwater (chicane club edit)", "all", 0, false, 50);
        List<SoulseekRanking.Group> withoutParens = SoulseekRanking.groupAndRank(
                swarm, "Chicane - Saltwater chicane club edit", "all", 0, false, 50);

        assertEquals(5, withParens.size());
        assertEquals(withParens.size(), withoutParens.size());
        for (int i = 0; i < withParens.size(); i++) {
            assertEquals(withParens.get(i).best.username, withoutParens.get(i).best.username);
        }
        assertEquals("club_folder_flac", withParens.get(0).best.username);
        assertEquals("club_free_320", withParens.get(1).best.username);
        assertEquals("folder_flac", withParens.get(2).best.username);
        assertEquals("tomski_320", withParens.get(3).best.username);
        assertEquals("radio_q", withParens.get(4).best.username);

        // Rule 5: generic version-only query ("club mix") performs no fallback/expansion
        List<SoulseekRanking.Candidate> mixPool = Arrays.asList(
                new SoulseekRanking.Candidate("sub_false", "Music\\Nightclub\\Mixtape.mp3", 9_000_000, 320, 200, false, 0, true, 400_000, 0),
                new SoulseekRanking.Candidate("salt", "Music\\Chicane\\01-saltwater.flac", 30_000_000, 960, 210, false, 16, true, 500_000, 0),
                new SoulseekRanking.Candidate("true_cm", "Music\\House\\Anthem (Club Mix).flac", 29_000_000, 950, 340, false, 16, true, 500_000, 0)
        );
        List<SoulseekRanking.Group> strict = SoulseekRanking.groupAndRank(mixPool, "(club mix)", "all", 0, false, 50);
        assertEquals(1, strict.size());
        assertEquals("true_cm", strict.get(0).best.username);
    }

    @Test
    public void growingFileStreamTailsUntilDone() throws Exception {
        File tmp = Files.createTempFile("trk-grow-", ".mp3").toFile();
        tmp.deleteOnExit();
        try (FileOutputStream fos = new FileOutputStream(tmp)) {
            fos.write("PART1-".getBytes(StandardCharsets.UTF_8));
        }
        AtomicBoolean active = new AtomicBoolean(true);
        Thread writer = new Thread(() -> {
            try {
                Thread.sleep(150);
                try (FileOutputStream fos = new FileOutputStream(tmp, true)) {
                    fos.write("PART2-END".getBytes(StandardCharsets.UTF_8));
                }
                active.set(false);
            } catch (Exception ignored) {}
        });
        writer.start();

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (InputStream in = new SoulseekEngine.GrowingFileInputStream(tmp, active::get)) {
            byte[] buf = new byte[64];
            int n;
            while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
        }
        assertEquals("PART1-PART2-END", out.toString(StandardCharsets.UTF_8.name()));
        tmp.delete();
    }

    @Test
    public void fullLoopbackLoginSearchDownloadWithFallback() throws Exception {
        byte[] payload = "ID3-ANDROID-NATIVE-SOULSEEK-AUDIO-0123456789".getBytes(StandardCharsets.UTF_8);
        File tmpDir = Files.createTempDirectory("trk-java-e2e-").toFile();

        ServerSocket goodPeer = new ServerSocket(0);
        ServerSocket badPeer = new ServerSocket(0);
        ServerSocket slskSrv = new ServerSocket(0);

        CompletableFuture<SoulseekEngine.DownloadEntry> dlDone = new CompletableFuture<>();
        SoulseekEngine engine = new SoulseekEngine(tmpDir, new SoulseekEngine.EventListener() {
            @Override public void onStatusChanged() {}
            @Override public void onSearchResults(int token, String query, int added, int totalRaw) {}
            @Override public void onDownloadUpdated(SoulseekEngine.DownloadEntry entry) {
                if ("completed".equals(entry.state)) dlDone.complete(entry);
            }
            @Override public void onLibraryChanged() {}
            @Override public void onRoomMessage(String room, String username, String message, long ts) {}
            @Override public void onPrivateMessage(SoulseekEngine.ChatMsg msg) {}
            @Override public void onFriendUpdated(SoulseekEngine.FriendEntry friend) {}
        });

        // Good peer server
        Thread goodThread = new Thread(() -> {
            try {
                while (!goodPeer.isClosed()) {
                    Socket s = goodPeer.accept();
                    new Thread(() -> {
                        try {
                            SoulseekProtocol.FrameDecoder dec = new SoulseekProtocol.FrameDecoder();
                            InputStream in = s.getInputStream();
                            OutputStream out = s.getOutputStream();
                            byte[] buf = new byte[4096];
                            byte[] first = null;
                            while (first == null) {
                                int n = in.read(buf);
                                if (n == -1) return;
                                first = dec.popOne(buf, n);
                            }
                            SoulseekProtocol.ByteReader r = new SoulseekProtocol.ByteReader(first);
                            r.u8(); r.str();
                            String type = r.str();
                            if ("F".equals(type)) {
                                // Drain 4-byte ticket + 8-byte offset
                                byte[] lead = dec.trailingBytes();
                                int got = lead.length;
                                while (got < 12) {
                                    int n = in.read(buf);
                                    if (n == -1) return;
                                    got += n;
                                }
                                out.write(payload);
                                out.flush();
                                s.close();
                                return;
                            }
                            for (byte[] f : dec.push(null, 0)) handleMockGoodFrame(f, out, payload.length);
                            int n;
                            while ((n = in.read(buf)) != -1) {
                                for (byte[] f : dec.push(buf, n)) handleMockGoodFrame(f, out, payload.length);
                            }
                        } catch (Exception ignored) {}
                    }).start();
                }
            } catch (Exception ignored) {}
        });
        goodThread.start();

        // Bad peer denies transfer
        Thread badThread = new Thread(() -> {
            try {
                Socket s = badPeer.accept();
                SoulseekProtocol.FrameDecoder dec = new SoulseekProtocol.FrameDecoder();
                InputStream in = s.getInputStream();
                OutputStream out = s.getOutputStream();
                byte[] buf = new byte[4096];
                boolean init = false;
                int n;
                while ((n = in.read(buf)) != -1) {
                    for (byte[] f : dec.push(buf, n)) {
                        if (!init) { init = true; continue; }
                        SoulseekProtocol.ByteReader r = new SoulseekProtocol.ByteReader(f);
                        if (r.i32() == SoulseekProtocol.P_TRANSFER_REQUEST) {
                            r.i32();
                            int tok = r.i32();
                            out.write(SoulseekProtocol.encodeTransferReply(tok, false, "File not shared."));
                            out.flush();
                        }
                    }
                }
            } catch (Exception ignored) {}
        });
        badThread.start();

        // Mock Soulseek server
        Thread srvThread = new Thread(() -> {
            try {
                Socket s = slskSrv.accept();
                SoulseekProtocol.FrameDecoder dec = new SoulseekProtocol.FrameDecoder();
                InputStream in = s.getInputStream();
                OutputStream out = s.getOutputStream();
                byte[] buf = new byte[4096];
                int n;
                while ((n = in.read(buf)) != -1) {
                    for (byte[] f : dec.push(buf, n)) {
                        SoulseekProtocol.ByteReader r = new SoulseekProtocol.ByteReader(f);
                        int code = r.i32();
                        if (code == SoulseekProtocol.S_LOGIN) {
                            out.write(new SoulseekProtocol.ByteWriter()
                                    .bool(true).str("Welcome Android").u32(SoulseekProtocol.ipToU32("127.0.0.1"))
                                    .str("h").bool(false).frame32(SoulseekProtocol.S_LOGIN));
                            out.flush();
                        } else if (code == SoulseekProtocol.S_GET_PEER_ADDRESS) {
                            String u = r.str();
                            int port = "bad".equals(u) ? badPeer.getLocalPort() : goodPeer.getLocalPort();
                            out.write(new SoulseekProtocol.ByteWriter()
                                    .str(u).u32(SoulseekProtocol.ipToU32("127.0.0.1")).u32(port)
                                    .u32(0).u16(0).frame32(SoulseekProtocol.S_GET_PEER_ADDRESS));
                            out.flush();
                        } else if (code == SoulseekProtocol.S_FILE_SEARCH) {
                            int tok = r.i32();
                            try (Socket p = new Socket("127.0.0.1", engine.listenPort)) {
                                SoulseekProtocol.FileEntry fe = new SoulseekProtocol.FileEntry(
                                        "Music\\Native.mp3", payload.length, "mp3", 320, 180, false, 0);
                                p.getOutputStream().write(SoulseekProtocol.encodePeerInit("good", "P", 55));
                                p.getOutputStream().write(SoulseekProtocol.encodeFileSearchResponse(
                                        "good", tok, Collections.singletonList(fe), true, 500000, 0));
                                p.getOutputStream().flush();
                            }
                        }
                    }
                }
            } catch (Exception ignored) {}
        });
        srvThread.start();

        try {
            engine.config.serverHost = "127.0.0.1";
            engine.config.serverPort = slskSrv.getLocalPort();
            engine.config.username = "android_user";
            engine.config.password = "pw";
            engine.connect().get(5, TimeUnit.SECONDS);
            assertTrue(engine.isConnected());

            SoulseekEngine.SearchSession ss = engine.startSearch("native", false);
            Thread.sleep(200);
            List<SoulseekRanking.Group> groups = engine.getSearchGroups(ss.token, "all", 0, false, 10);
            assertEquals(1, groups.size());
            assertEquals("good", groups.get(0).best.username);

            SoulseekRanking.Candidate badC = new SoulseekRanking.Candidate("bad", "Music\\Native.mp3", payload.length, 320, 180, false, 0, true, 1000, 0);
            SoulseekRanking.Candidate goodC = new SoulseekRanking.Candidate("good", "Music\\Native.mp3", payload.length, 320, 180, false, 0, true, 500000, 0);
            engine.enqueueDownload("bad", "Music\\Native.mp3", payload.length, 320, 180, Arrays.asList(badC, goodC));

            SoulseekEngine.DownloadEntry done = dlDone.get(5, TimeUnit.SECONDS);
            assertEquals("good", done.username);
            assertEquals(payload.length, done.localFile.length());
            assertArrayEquals(payload, Files.readAllBytes(done.localFile.toPath()));
            assertEquals(1, engine.sharedFileCount());
            assertEquals(1, engine.buildSharedDirs().size());
            assertEquals("DonutTracks", engine.buildSharedDirs().get(0).name);
        } finally {
            engine.shutdown();
            goodPeer.close();
            badPeer.close();
            slskSrv.close();
            File[] fs = tmpDir.listFiles();
            if (fs != null) for (File f : fs) f.delete();
            tmpDir.delete();
        }
    }

    private static void handleMockGoodFrame(byte[] frame, OutputStream out, long size) throws Exception {
        SoulseekProtocol.ByteReader r = new SoulseekProtocol.ByteReader(frame);
        if (r.i32() == SoulseekProtocol.P_TRANSFER_REQUEST) {
            r.i32();
            int tok = r.i32();
            byte[] reply = new SoulseekProtocol.ByteWriter()
                    .u32(tok).bool(true).u64(size).frame32(SoulseekProtocol.P_TRANSFER_REPLY);
            out.write(reply);
            out.flush();
        }
    }

    // ---------- Entrar sol: connexions que es tallen o es repeteixen ----------

    /** Un servidor que rep connexions i, si `respon`, les deixa entrar. */
    private static ServerSocket servidor(boolean respon, List<Socket> rebuts) throws Exception {
        ServerSocket srv = new ServerSocket(0, 10, java.net.InetAddress.getByName("127.0.0.1"));
        Thread fil = new Thread(() -> {
            while (!srv.isClosed()) {
                try {
                    Socket s = srv.accept();
                    s.getInputStream().read(new byte[4096]);
                    if (respon) {
                        s.getOutputStream().write(new SoulseekProtocol.ByteWriter().bool(true).str("hola")
                                .u32(SoulseekProtocol.ipToU32("127.0.0.1")).frame32(SoulseekProtocol.S_LOGIN));
                        s.getOutputStream().flush();
                    }
                    rebuts.add(s);
                } catch (Exception e) { return; }
            }
        });
        fil.setDaemon(true);
        fil.start();
        return srv;
    }

    private static SoulseekEngine motor(ServerSocket srv, List<String> estats) throws Exception {
        SoulseekEngine[] m = new SoulseekEngine[1];
        SoulseekEngine.EventListener oient = (SoulseekEngine.EventListener) java.lang.reflect.Proxy.newProxyInstance(
                SoulseekEngineTest.class.getClassLoader(), new Class<?>[] { SoulseekEngine.EventListener.class },
                (p, metode, a) -> {
                    if (metode.getName().equals("onStatusChanged") && m[0] != null) estats.add(m[0].status);
                    return null;
                });
        m[0] = new SoulseekEngine(Files.createTempDirectory("slsk").toFile(), oient);
        m[0].config.serverHost = "127.0.0.1";
        m[0].config.serverPort = srv.getLocalPort();
        m[0].config.username = "veina";
        m[0].config.password = "secret";
        return m[0];
    }

    @Test
    public void tornarAConnectarNoHeretaLErrorDeLaConnexioVella() throws Exception {
        List<String> estats = new java.util.concurrent.CopyOnWriteArrayList<>();
        try (ServerSocket srv = servidor(true, new java.util.concurrent.CopyOnWriteArrayList<>())) {
            SoulseekEngine m = motor(srv, estats);
            for (int i = 0; i < 5; i++) m.connect().get(5, TimeUnit.SECONDS);
            Thread.sleep(300);
            assertEquals("connected", m.status);
            assertTrue(estats.toString(), !estats.contains("error"));
            m.disconnect();
            Thread.sleep(300);
            assertEquals("desconnectar no és cap error", "disconnected", m.status);
            m.shutdown();
        }
    }

    @Test
    public void unServidorQueNoContestaAcabaEnError() throws Exception {
        try (ServerSocket srv = servidor(false, new java.util.concurrent.CopyOnWriteArrayList<>())) {
            SoulseekEngine m = motor(srv, new java.util.concurrent.CopyOnWriteArrayList<>());
            m.loginTimeoutMs = 300;
            try {
                m.connect().get(5, TimeUnit.SECONDS);
                org.junit.Assert.fail("no hauria d'entrar");
            } catch (java.util.concurrent.ExecutionException esperada) {
                assertEquals("error", m.status);
            }
            m.shutdown();
        }
    }

    @Test
    public void unCopADinsNoCaducaEncaraQueNoArribiRes() throws Exception {
        List<Socket> rebuts = new java.util.concurrent.CopyOnWriteArrayList<>();
        try (ServerSocket srv = servidor(true, rebuts)) {
            SoulseekEngine m = motor(srv, new java.util.concurrent.CopyOnWriteArrayList<>());
            m.loginTimeoutMs = 300;
            m.connect().get(5, TimeUnit.SECONDS);
            Thread.sleep(900);
            assertEquals("connected", m.status);
            rebuts.get(0).close();
            Thread.sleep(300);
            assertTrue("el tall es veu: " + m.status, !"connected".equals(m.status));
            m.shutdown();
        }
    }

    /** Una cerca molt popular: contesten centenars d'usuaris, i cadascun deixa la connexió oberta. */
    @Test
    public void unaCercaMoltPopularNoOmpleElTelefonDeFils() throws Exception {
        final int gent = 400;
        List<Socket> oberts = new java.util.concurrent.CopyOnWriteArrayList<>(), rebuts = new java.util.concurrent.CopyOnWriteArrayList<>();
        try (ServerSocket srv = servidor(true, rebuts); ServerSocket veins = new ServerSocket(0, gent)) {
            SoulseekEngine m = motor(srv, new java.util.concurrent.CopyOnWriteArrayList<>());
            m.connect().get(5, TimeUnit.SECONDS);
            SoulseekEngine.SearchSession cerca = m.startSearch("metallica sandman", false);
            java.util.concurrent.atomic.AtomicInteger qui = new java.util.concurrent.atomic.AtomicInteger();
            Thread t = new Thread(() -> {
                try {
                    while (true) {
                        Socket s = veins.accept();
                        oberts.add(s);
                        String nom = "vei" + qui.incrementAndGet();
                        s.getOutputStream().write(SoulseekProtocol.encodeFileSearchResponse(nom, cerca.token, Collections.singletonList(
                                new SoulseekProtocol.FileEntry("Musica\\Metallica - Enter Sandman.mp3", 8_000_000L, "mp3", 320, 331, false, 0)), true, 100_000, 0));
                        s.getOutputStream().flush();
                    }
                } catch (java.io.IOException tancat) { /* s'ha acabat la prova */ }
            });
            t.start();
            int abans = Thread.activeCount(), pic = 0;
            for (int i = 0; i < gent; i++) {
                rebuts.get(0).getOutputStream().write(new SoulseekProtocol.ByteWriter().str("vei" + (i + 1)).str("P")
                        .u32(SoulseekProtocol.ipToU32("127.0.0.1")).u32(veins.getLocalPort()).u32(5000 + i).frame32(SoulseekProtocol.S_CONNECT_TO_PEER));
            }
            rebuts.get(0).getOutputStream().flush();
            long fins = System.currentTimeMillis() + 15_000;
            while (System.currentTimeMillis() < fins && cerca.results.size() < gent) { pic = Math.max(pic, Thread.activeCount() - abans); Thread.sleep(5); }
            pic = Math.max(pic, Thread.activeCount() - abans);
            assertEquals("no se'n perd cap resposta", gent, cerca.results.size());
            assertTrue("fils alhora: " + pic, pic <= 100);
            // Es tria la d'un que ja havia contestat: se li demana per la mateixa connexió, sense tornar-hi a trucar
            Thread.sleep(500);
            int trucades = oberts.size();
            Socket seu = oberts.get(gent - 1);
            m.enqueueDownload("vei" + gent, "Musica\\Metallica - Enter Sandman.mp3", 8_000_000L, 320, 331, null);
            seu.setSoTimeout(5_000);
            SoulseekProtocol.FrameDecoder dec = new SoulseekProtocol.FrameDecoder();
            byte[] b = new byte[4096];
            boolean demanada = false;
            while (!demanada) {
                int n = seu.getInputStream().read(b);
                assertTrue("la connexió segueix oberta", n > 0);
                for (byte[] f : dec.push(b, n)) demanada |= f.length > 4 && new SoulseekProtocol.ByteReader(f).i32() == SoulseekProtocol.P_TRANSFER_REQUEST;
            }
            assertEquals(trucades, oberts.size());
            m.shutdown();
            for (Socket s : oberts) s.close();
        }
    }

    /** La WebView només entén IOException: qualsevol altra cosa, llegint, tanca l'app. */
    @Test
    public void deixarUnaCancoMentreEsLlegeixNoPetaMai() throws Exception {
        File f = Files.createTempFile("trk-tanca-", ".mp3").toFile();
        f.deleteOnExit();
        Files.write(f.toPath(), new byte[3_000_000]);
        for (int volta = 0; volta < 300; volta++) {
            InputStream in = new SoulseekEngine.GrowingFileInputStream(f, () -> true);
            CompletableFuture<Throwable> com = new CompletableFuture<>();
            Thread llegeix = new Thread(() -> {
                try { byte[] b = new byte[512]; while (in.read(b) > 0) { /* fins que el tanquin */ } com.complete(null); }
                catch (Throwable e) { com.complete(e); }
            });
            llegeix.start();
            Thread.sleep(0, 200_000 + volta * 1000);
            in.close();
            Throwable e = com.get(5, TimeUnit.SECONDS);
            assertTrue("volta " + volta + ": " + e, e == null || e instanceof java.io.IOException);
        }
    }

    @Test
    public void fontsObertesJsonEnllacosISeguretatUrl() throws Exception {
        assertTrue(FontsObertes.esUrlAudioSegura("https://archive.org/download/synth/01.flac", false));
        assertTrue(!FontsObertes.esUrlAudioSegura("http://archive.org/download/synth/01.flac", false));
        assertTrue(!FontsObertes.esUrlAudioSegura("https://127.0.0.1/a.mp3", false));
        assertTrue(!FontsObertes.esUrlAudioSegura("https://192.168.1.10/a.mp3", false));
        assertTrue(FontsObertes.esUrlAudioSegura("http://127.0.0.1:8080/a.mp3", true));

        String[] meta = FontsObertes.netejaMetaVideo("Daft Punk - One More Time (Official Video) [4K Remaster]", "DaftPunkVEVO");
        assertEquals("Daft Punk", meta[0]);
        assertEquals("One More Time", meta[1]);
        assertEquals("Daft Punk One More Time", meta[2]);

        String bcHtml = "<html><head><script type=\"application/ld+json\">"
                + "{\"@type\":\"MusicAlbum\",\"name\":\"Mar Endins\",\"image\":\"https://f4.bcbits.com/img/a1.jpg\","
                + "\"byArtist\":{\"name\":\"Banda Blava\"},\"track\":{\"itemListElement\":["
                + "{\"item\":{\"name\":\"Port Vell\",\"duration\":\"PT03M25S\"}}]}}"
                + "</script></head></html>";
        FontsObertes.ParsedLink bc = FontsObertes.parseBandcampHtml(bcHtml, "album");
        assertEquals("Bandcamp", bc.source);
        assertEquals("Mar Endins", bc.name);
        assertEquals(1, bc.tracks.size());
        assertEquals(205, bc.tracks.get(0).duration);
        assertEquals("Banda Blava Port Vell", bc.tracks.get(0).query);

        String mbJson = "{\"title\":\"Nits\",\"artist-credit\":[{\"name\":\"Gel\"}],"
                + "\"media\":[{\"tracks\":[{\"title\":\"Boira\",\"length\":180000}]}]}";
        FontsObertes.ParsedLink mb = FontsObertes.parseMusicBrainzJson(
                FontsObertes.parseJson(mbJson), "release", "123e4567-e89b-12d3-a456-426614174000");
        assertEquals("MusicBrainz", mb.source);
        assertEquals(1, mb.tracks.size());
        assertEquals(180, mb.tracks.get(0).duration);
    }
}
