package cat.mrdonut.radio;

import android.net.Uri;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * El client de la WebView de Capacitor, més els episodis baixats.
 *
 * La pàgina demana …/__baixades__/<id> (o <id>.img) al seu mateix origen i
 * aquí se li dona el fitxer de files/baixades. Amb Range de debò: el servidor
 * de fitxers de Capacitor no salta fins al byte demanat, i sense això no es
 * podria avançar dins un episodi. També per al service worker (sw.js), que
 * fa les seves peticions per un altre cami.
 */
final class ClientRadio extends BridgeWebViewClient {

    private static final String RUTA = "/__baixades__/";
    private static final String RUTA_TRACKS = "/__tracks__/";
    private final Bridge bridge;

    ClientRadio(Bridge bridge) {
        super(bridge);
        this.bridge = bridge;
    }

    static void installa(Bridge bridge) {
        bridge.setWebViewClient(new ClientRadio(bridge));
        try {
            ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebResourceRequest req) {
                    WebResourceResponse r = respon(bridge, req);
                    return r != null ? r : bridge.getLocalServer().shouldInterceptRequest(req);
                }
            });
        } catch (RuntimeException e) {
            // Sense service workers a la WebView: la pàgina va igual.
        }
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
        WebResourceResponse r = respon(bridge, req);
        return r != null ? r : super.shouldInterceptRequest(view, req);
    }

    /** La resposta per a un episodi baixat, o null si la petició no és d'això. */
    static WebResourceResponse respon(Bridge bridge, WebResourceRequest req) {
        Uri u = req.getUrl();
        String cami = u.getPath();
        if (cami == null || !"GET".equals(req.getMethod()) || req.isForMainFrame()) return null;
        int it = cami.indexOf(RUTA_TRACKS);
        if (it >= 0 && deLaPagina(bridge, u)) {
            return responTrack(bridge, req, cami.substring(it + RUTA_TRACKS.length()));
        }
        int i = cami.indexOf(RUTA);
        if (i < 0 || !deLaPagina(bridge, u)) return null;
        String nom = cami.substring(i + RUTA.length());
        String id = nom.endsWith(".img") ? nom.substring(0, nom.length() - 4) : nom;
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        h.put("Accept-Ranges", "bytes");
        File f = new File(BaixadesPlugin.carpeta(bridge.getContext()), nom);
        if (!Baixada.idValid(id) || !f.isFile()) return buida(404, "Not Found", h);
        try {
            long total = f.length();
            String tipus = Baixada.tipus(primers(f));
            String rang = capcalera(req, "Range");
            FileInputStream in = new FileInputStream(f);
            if (rang == null) {
                h.put("Content-Length", String.valueOf(total));
                return new WebResourceResponse(tipus, null, 200, "OK", h, in);
            }
            long[] r = Baixada.rang(rang, total);
            if (r == null) {
                in.close();
                h.put("Content-Range", "bytes */" + total);
                return buida(416, "Range Not Satisfiable", h);
            }
            in.getChannel().position(r[0]);
            long llarg = r[1] - r[0] + 1;
            h.put("Content-Range", "bytes " + r[0] + "-" + r[1] + "/" + total);
            h.put("Content-Length", String.valueOf(llarg));
            return new WebResourceResponse(tipus, null, 206, "Partial Content", h, new Tros(in, llarg));
        } catch (IOException e) {
            return buida(500, "Error", h);
        }
    }

    /** Serveix un track de Soulseek (TracksPlugin), amb streaming en viu mentre es baixa o Range quan ja ha acabat. */
    private static WebResourceResponse responTrack(Bridge bridge, WebResourceRequest req, String id) {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        if (!Baixada.idValid(id)) return buida(404, "Not Found", h);

        SoulseekEngine.DownloadEntry dl = TracksPlugin.findDownload(id);
        SoulseekEngine.LibraryItem lib = dl == null ? TracksPlugin.findLibraryItem(id) : null;
        String mime = dl != null ? dl.mime : (lib != null ? lib.mime : "audio/mpeg");
        File f = dl != null ? dl.localFile : (lib != null ? new File(lib.localPath) : null);

        if (dl != null && dl.isActive() && f != null && f.isFile() && f.length() > 0) {
            h.put("Accept-Ranges", "none");
            InputStream live = SoulseekEngine.GrowingFileInputStream.openSingleLive(dl);
            return new WebResourceResponse(mime, null, 200, "OK", h, live);
        }

        if (f == null || !f.isFile()) return buida(404, "Not Found", h);

        h.put("Accept-Ranges", "bytes");
        try {
            long total = f.length();
            String rang = capcalera(req, "Range");
            FileInputStream in = new FileInputStream(f);
            if (rang == null) {
                h.put("Content-Length", String.valueOf(total));
                return new WebResourceResponse(mime, null, 200, "OK", h, in);
            }
            long[] r = Baixada.rang(rang, total);
            if (r == null) {
                in.close();
                h.put("Content-Range", "bytes */" + total);
                return buida(416, "Range Not Satisfiable", h);
            }
            in.getChannel().position(r[0]);
            long llarg = r[1] - r[0] + 1;
            h.put("Content-Range", "bytes " + r[0] + "-" + r[1] + "/" + total);
            h.put("Content-Length", String.valueOf(llarg));
            return new WebResourceResponse(mime, null, 206, "Partial Content", h, new Tros(in, llarg));
        } catch (IOException e) {
            return buida(500, "Error", h);
        }
    }

    /** Del mateix servidor que la pàgina (GitHub Pages, o el Mac a les proves). */
    private static boolean deLaPagina(Bridge bridge, Uri u) {
        String host = u.getHost();
        if (host == null) return false;
        String servidor = bridge.getServerUrl();
        String propi = servidor != null ? Uri.parse(servidor).getHost() : bridge.getHost();
        return host.equalsIgnoreCase(propi);
    }

    private static String capcalera(WebResourceRequest req, String nom) {
        for (Map.Entry<String, String> e : req.getRequestHeaders().entrySet()) {
            if (e.getKey() != null && e.getKey().equalsIgnoreCase(nom)) return e.getValue();
        }
        return null;
    }

    private static byte[] primers(File f) throws IOException {
        byte[] b = new byte[12];
        try (FileInputStream in = new FileInputStream(f)) {
            int n = 0, k;
            while (n < b.length && (k = in.read(b, n, b.length - n)) > 0) n += k;
            if (n < b.length) {
                byte[] c = new byte[n];
                System.arraycopy(b, 0, c, 0, n);
                return c;
            }
            return b;
        }
    }

    private static WebResourceResponse buida(int estat, String motiu, Map<String, String> h) {
        return new WebResourceResponse("text/plain", "UTF-8", estat, motiu, h, new ByteArrayInputStream(new byte[0]));
    }

    /** Un tros d'un fitxer: com a molt `queden` bytes. */
    private static final class Tros extends FilterInputStream {
        private long queden;

        Tros(InputStream in, long llarg) {
            super(in);
            queden = llarg;
        }

        @Override
        public int read() throws IOException {
            if (queden <= 0) return -1;
            int c = super.read();
            if (c >= 0) queden--;
            return c;
        }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            if (queden <= 0) return -1;
            int n = super.read(b, off, (int) Math.min(len, queden));
            if (n > 0) queden -= n;
            return n;
        }

        @Override
        public long skip(long n) throws IOException {
            long s = super.skip(Math.min(n, queden));
            queden -= s;
            return s;
        }

        @Override
        public int available() throws IOException {
            return (int) Math.min(super.available(), queden);
        }
    }
}
