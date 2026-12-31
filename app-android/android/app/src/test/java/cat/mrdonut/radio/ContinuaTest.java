package cat.mrdonut.radio;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.BooleanSupplier;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;

/** Quan Soulseek es talla, les baixades s'esperen, i en tornar continuen soles on eren. */
public class ContinuaTest {
    private static final byte[] SO = new byte[60_000];
    static { for (int i = 0; i < SO.length; i++) SO[i] = (byte) ((i * 7) % 251); }

    private ServerSocket srv, vei;
    private final List<Socket> servidor = new CopyOnWriteArrayList<>(), veins = new CopyOnWriteArrayList<>();
    private final List<Long> offsets = new CopyOnWriteArrayList<>();
    private volatile int para = SO.length;
    private final AtomicInteger demanades = new AtomicInteger(), connexions = new AtomicInteger();
    private volatile boolean callat;
    private File dir;
    private SoulseekEngine m;

    private interface Feina { void fes(Socket s) throws Exception; }

    private static ServerSocket escolta(List<Socket> rebuts, Feina f) throws IOException {
        ServerSocket s = new ServerSocket(0, 20, InetAddress.getByName("127.0.0.1"));
        fil(() -> { while (true) { Socket c = s.accept(); rebuts.add(c); fil(() -> f.fes(c)); } });
        return s;
    }

    private interface Pas { void fes() throws Exception; }
    private static void fil(Pas p) {
        Thread t = new Thread(() -> { try { p.fes(); } catch (Exception ignored) {} });
        t.setDaemon(true);
        t.start();
    }

    private static void talla(List<Socket> xs) throws IOException { for (Socket s : xs) s.close(); xs.clear(); }

    private static void fins(String que, BooleanSupplier b) throws Exception {
        for (long t = System.currentTimeMillis(); !b.getAsBoolean(); Thread.sleep(10)) assertTrue(que, System.currentTimeMillis() - t < 8000);
    }

    private void serveix(Socket s) throws Exception {
        SoulseekProtocol.FrameDecoder dec = new SoulseekProtocol.FrameDecoder();
        InputStream in = s.getInputStream();
        byte[] buf = new byte[4096];
        for (int n; (n = in.read(buf)) != -1; ) for (byte[] f : dec.push(buf, n)) {
            SoulseekProtocol.ByteReader r = new SoulseekProtocol.ByteReader(f);
            int codi = r.i32();
            SoulseekProtocol.ByteWriter w = new SoulseekProtocol.ByteWriter();
            if (codi == SoulseekProtocol.S_LOGIN) w.bool(true).str("hola").u32(SoulseekProtocol.ipToU32("127.0.0.1"));
            else if (codi == SoulseekProtocol.S_GET_PEER_ADDRESS) w.str(r.str()).u32(SoulseekProtocol.ipToU32("127.0.0.1")).u32(vei.getLocalPort()).u32(0).u16(0);
            else continue;
            s.getOutputStream().write(w.frame32(codi));
        }
    }

    private void envia(Socket s) throws Exception {
        SoulseekProtocol.FrameDecoder dec = new SoulseekProtocol.FrameDecoder();
        InputStream in = s.getInputStream();
        OutputStream out = s.getOutputStream();
        byte[] buf = new byte[4096], primer = null;
        while (primer == null) { int n = in.read(buf); if (n < 0) return; primer = dec.popOne(buf, n); }
        SoulseekProtocol.ByteReader r = new SoulseekProtocol.ByteReader(primer);
        r.u8(); r.str();
        if ("F".equals(r.str())) {
            byte[] tot = dec.trailingBytes();
            while (tot.length < 12) {
                int n = in.read(buf);
                if (n < 0) return;
                int era = tot.length;
                tot = Arrays.copyOf(tot, era + n);
                System.arraycopy(buf, 0, tot, era, n);
            }
            long de = 0;
            for (int i = 11; i >= 4; i--) de = de << 8 | (tot[i] & 0xFF);
            offsets.add(de);
            if (para > de) out.write(SO, (int) de, para - (int) de);
            return;                                    // i es queda oberta
        }
        connexions.incrementAndGet();
        List<byte[]> trames = dec.push(null, 0);
        while (true) {
            for (byte[] f : trames) {
                SoulseekProtocol.ByteReader p = new SoulseekProtocol.ByteReader(f);
                if (p.i32() != SoulseekProtocol.P_TRANSFER_REQUEST) continue;
                p.i32();
                demanades.incrementAndGet();
                if (!callat) out.write(new SoulseekProtocol.ByteWriter().u32(p.i32()).bool(true).u64(SO.length).frame32(SoulseekProtocol.P_TRANSFER_REPLY));
            }
            int n = in.read(buf);
            if (n < 0) return;
            trames = dec.push(buf, n);
        }
    }

    @Before
    public void obre() throws Exception {
        srv = escolta(servidor, this::serveix);
        vei = escolta(veins, this::envia);
        dir = Files.createTempDirectory("continua").toFile();
        m = new SoulseekEngine(dir, (SoulseekEngine.EventListener) java.lang.reflect.Proxy.newProxyInstance(
                ContinuaTest.class.getClassLoader(), new Class<?>[] { SoulseekEngine.EventListener.class }, (p, metode, a) -> null));
        m.config.serverHost = "127.0.0.1";
        m.config.serverPort = srv.getLocalPort();
        m.config.username = "veina";
        m.config.password = "secret";
        m.connect().get(5, TimeUnit.SECONDS);
    }

    @After
    public void tanca() throws Exception {
        m.shutdown();
        srv.close();
        vei.close();
        talla(servidor);
        talla(veins);
        File[] fs = dir.listFiles();
        if (fs != null) for (File f : fs) f.delete();
        dir.delete();
    }

    private SoulseekEngine.DownloadEntry demana(String nom) {
        return m.enqueueDownload("amic", "M\\" + nom + ".mp3", SO.length, 320, 180, Collections.singletonList(
                new SoulseekRanking.Candidate("altre", "M\\" + nom + ".mp3", SO.length, 320, 180, false, 0, true, 1000, 0)));
    }

    private void sencera(SoulseekEngine.DownloadEntry d) throws Exception {
        fins("acaba: " + d.state + " " + d.reason, () -> "completed".equals(d.state));
        assertArrayEquals(SO, Files.readAllBytes(d.localFile.toPath()));
        assertEquals("no ha gastat cap altra font", "amic", d.username);
        assertFalse(d.espera);
    }

    @Test
    public void aMitjaCancoContinuaOnEra() throws Exception {
        para = 25_000;
        SoulseekEngine.DownloadEntry d = demana("A");
        fins("el primer tros", () -> d.downloaded == 25_000);
        talla(servidor);
        talla(veins);
        fins("s'espera", () -> d.espera && "queued".equals(d.state));
        assertEquals(25_000, d.localFile.length());
        Thread.sleep(300);
        assertTrue(d.espera);
        para = SO.length;
        m.connect().get(5, TimeUnit.SECONDS);
        sencera(d);
        assertEquals(Arrays.asList(0L, 25_000L), offsets);
    }

    @Test
    public void lesQueFeienCuaILesNovesTambeILaCancelladaNo() throws Exception {
        callat = true;
        SoulseekEngine.DownloadEntry a = demana("A"), b = demana("B"), c = demana("C");
        fins("demanades", () -> demanades.get() >= 3);
        talla(servidor);
        fins("totes esperen", () -> a.espera && b.espera && c.espera);
        SoulseekEngine.DownloadEntry d = demana("D");
        assertTrue("la nova també s'espera", d.espera);
        m.cancelDownload(b.id);
        callat = false;
        m.connect().get(5, TimeUnit.SECONDS);
        for (SoulseekEngine.DownloadEntry x : Arrays.asList(a, c, d)) sencera(x);
        assertEquals("cancelled", b.state);
    }

    /** Una carpeta sencera es demana de cop: totes les cançons van per la mateixa connexió, i no se'n perd cap. */
    @Test
    public void moltesDeCopALaMateixaPersonaVanPerUnaSolaConnexio() throws Exception {
        callat = true;
        for (int i = 0; i < 12; i++) demana("X" + i);
        fins("demanades: " + demanades, () -> demanades.get() >= 12);
        assertEquals(1, connexions.get());
    }

    @Test
    public void nomesElQueEsDeLaXarxaSEspera() {
        for (String r : new String[] { "Transfer ended prematurely", "Socket closed", "Connection reset", "Peer address timeout", null }) assertTrue(r, SoulseekEngine.potSerXarxa(r));
        for (String r : new String[] { "File not shared.", "write failed: ENOSPC (No space left on device)", "HTTP 404", "Queued #4", "Banned" }) assertFalse(r, SoulseekEngine.potSerXarxa(r));
    }
}
