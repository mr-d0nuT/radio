package cat.mrdonut.radio;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;

/** Contra un servidor de debò que penja la connexió a mitges. */
public class RepresaTest {

    private ServerSocket srv;
    private File part;
    private volatile byte[] dades;
    private volatile boolean rang = true;
    private volatile int[] talls = {}, estats = {};
    private final List<Long> demanat = new ArrayList<>();

    private static byte[] fitxer(int n, int llavor) {
        byte[] b = new byte[n];
        for (int i = 0; i < n; i++) b[i] = (byte) (i * 31 + (i >> 8) * llavor + llavor);
        return b;
    }

    @Before
    public void obre() throws Exception {
        part = File.createTempFile("represa", ".part");
        part.delete();
        srv = new ServerSocket(0, 50, InetAddress.getLoopbackAddress());
        Thread t = new Thread(() -> {
            while (!srv.isClosed()) try (Socket s = srv.accept()) { contesta(s); } catch (IOException e) { /* penjada */ }
        });
        t.setDaemon(true);
        t.start();
    }

    @After
    public void tanca() throws Exception {
        srv.close();
        part.delete();
    }

    private void contesta(Socket s) throws IOException {
        InputStream in = s.getInputStream();
        StringBuilder q = new StringBuilder();
        for (int c; q.indexOf("\r\n\r\n") < 0 && (c = in.read()) >= 0;) q.append((char) c);
        Matcher m = Pattern.compile("(?i)range: bytes=(\\d+)-").matcher(q);
        long des = m.find() ? Long.parseLong(m.group(1)) : 0;
        int n;
        synchronized (demanat) { n = demanat.size(); demanat.add(des); }
        OutputStream out = s.getOutputStream();
        int estat = n < estats.length ? estats[n] : 0;
        if (estat > 0) {
            out.write(("HTTP/1.1 " + estat + " X\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            return;
        }
        byte[] d = dades;
        boolean tros = des > 0 && rang;
        byte[] cos = tros ? Arrays.copyOfRange(d, (int) des, d.length) : d;
        out.write(("HTTP/1.1 " + (tros ? "206 P\r\nContent-Range: bytes " + des + "-" + (d.length - 1) + "/" + d.length : "200 OK")
            + "\r\nContent-Length: " + cos.length + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
        out.write(cos, 0, n < talls.length && talls[n] >= 0 ? Math.min(talls[n], cos.length) : cos.length);
        out.flush();
    }

    private void baixa(int reintents, Represa.Avanca a) throws IOException {
        URL u = new URL("http://127.0.0.1:" + srv.getLocalPort() + "/ep.mp3");
        Represa.baixa(des -> {
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            if (des > 0) c.setRequestProperty("Range", "bytes=" + des + "-");
            return c;
        }, part, a, reintents, ms -> {});
    }

    private void igual(byte[] d) throws IOException { assertArrayEquals(d, Files.readAllBytes(part.toPath())); }

    @Test
    public void siEsTallaContinuaOnEra() throws Exception {
        dades = fitxer(200000, 7);
        talls = new int[] { 90000, 50000 };
        long[] ultim = { 0, 0 };
        baixa(3, (r, t) -> { ultim[0] = r; ultim[1] = t; });
        igual(dades);
        assertEquals(3, demanat.size());
        assertEquals(0L, (long) demanat.get(0));
        assertTrue("no torna a començar", demanat.get(1) > 0 && demanat.get(2) > demanat.get(1));
        assertArrayEquals(new long[] { 200000, 200000 }, ultim);
    }

    @Test
    public void siEsRendeixElQueTeEsQuedaPerAUnAltreDia() throws Exception {
        dades = fitxer(200000, 7);
        talls = new int[] { 90000 };
        estats = new int[] { 0, 503, 503, 503 };
        try { baixa(2, (r, t) -> {}); fail(); } catch (IOException e) { assertFalse(e instanceof Represa.Atura); }
        long tinc = part.length();
        assertTrue(tinc > Represa.SOLAPA && tinc <= 90000);
        int n = demanat.size();
        estats = new int[0];
        baixa(0, (r, t) -> {});
        igual(dades);
        assertEquals(tinc - Represa.SOLAPA, (long) demanat.get(n));
    }

    @Test
    public void siElFitxerHaCanviatONoSapContinuarComencaDeNou() throws Exception {
        Files.write(part.toPath(), fitxer(50000, 9));
        dades = fitxer(200000, 7);
        baixa(0, (r, t) -> {});
        igual(dades);
        Files.write(part.toPath(), Arrays.copyOf(dades, 50000));
        rang = false;
        baixa(0, (r, t) -> {});
        igual(dades);
        Files.write(part.toPath(), fitxer(300000, 9));       // més llarg que el d'ara
        rang = true;
        estats = new int[] { 0, 0, 0, 416 };
        baixa(0, (r, t) -> {});
        igual(dades);
    }

    @Test
    public void unQueJaHiEraSencerNoEsTornaABaixar() throws Exception {
        dades = fitxer(200000, 7);
        Files.write(part.toPath(), dades);
        baixa(0, (r, t) -> {});
        igual(dades);
        assertEquals(Arrays.asList(200000L - Represa.SOLAPA), demanat);
    }

    @Test
    public void un404OAturarLaNoEsReintenten() throws Exception {
        dades = fitxer(200000, 7);
        estats = new int[] { 404 };
        try { baixa(5, (r, t) -> {}); fail(); } catch (Represa.Http e) { assertEquals(404, e.estat); }
        assertEquals(1, demanat.size());
        estats = new int[0];
        try { baixa(5, (r, t) -> { if (r > 0) throw new Represa.Atura("cancel"); }); fail(); } catch (Represa.Atura e) { assertEquals("cancel", e.getMessage()); }
        assertEquals(2, demanat.size());
    }
}
