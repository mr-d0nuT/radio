package cat.mrdonut.radio;

import android.content.Context;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.webkit.RenderProcessGoneDetail;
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
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * El client de la WebView de Capacitor, més els episodis baixats.
 *
 * La pàgina demana …/__baixades__/<id> (o <id>.img) al seu mateix origen i
 * aquí se li dona el fitxer de files/baixades. Amb Range de debò, que és el que
 * deixa avançar dins un episodi: qui salta fins al byte demanat és la mateixa
 * WebView (vegeu Tros). També per al service worker (sw.js), que
 * fa les seves peticions per un altre cami.
 */
final class ClientRadio extends BridgeWebViewClient {

    private static final String RUTA = "/__baixades__/";
    private static final String RUTA_TRACKS = "/__tracks__/";
    private static final String RUTA_CARPETA = "/__carpeta__/";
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

    /** La pàgina s'ha quedat sense memòria: Android tancaria l'app sencera. Es torna a obrir sola. */
    @Override
    public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
        Tancament.apunta(view.getContext(), detail.didCrash() ? Tancament.ERROR : Tancament.MEMORIA, "Ha caigut la pàgina (WebView)" + (detail.didCrash() ? ", per un error seu" : ": Android n'ha volgut la memòria"));
        if (super.onRenderProcessGone(view, detail)) return true;
        if (bridge.getActivity() == null) return false;
        bridge.getActivity().recreate();
        return true;
    }

    /** La resposta per a un episodi baixat, o null si la petició no és d'això. */
    private static WebResourceResponse respon(Bridge bridge, WebResourceRequest req) {
        String servidor = bridge.getServerUrl();
        return respon(bridge.getContext(), servidor != null ? Uri.parse(servidor).getHost() : bridge.getHost(), req);
    }

    /** El mateix sense Capacitor, per a la pàgina del DJ del cotxe (DJCotxe). `propi`: el servidor de la pàgina. */
    static WebResourceResponse respon(Context ctx, String propi, WebResourceRequest req) {
        Uri u = req.getUrl();
        String cami = u.getPath();
        if (cami == null || !"GET".equals(req.getMethod()) || req.isForMainFrame()) return null;
        int it = cami.indexOf(RUTA_TRACKS);
        if (it >= 0 && deLaPagina(propi, u)) {
            return responTrack(ctx, req, cami.substring(it + RUTA_TRACKS.length()));
        }
        if (cami.endsWith(RUTA_CARPETA) && deLaPagina(propi, u)) return responCarpeta(ctx, req, u);
        int i = cami.indexOf(RUTA);
        if (i < 0 || !deLaPagina(propi, u)) return null;
        String nom = cami.substring(i + RUTA.length());
        String id = nom.endsWith(".img") ? nom.substring(0, nom.length() - 4) : nom;
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        h.put("Accept-Ranges", "bytes");
        File f = new File(BaixadesPlugin.carpeta(ctx), nom);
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
            long llarg = r[1] - r[0] + 1;
            h.put("Content-Range", "bytes " + r[0] + "-" + r[1] + "/" + total);
            h.put("Content-Length", String.valueOf(llarg));
            return new WebResourceResponse(tipus, null, 206, "Partial Content", h, Tros.perLaWebView(in, r));
        } catch (IOException e) {
            return buida(500, "Error", h);
        }
    }

    /** Serveix un track de Soulseek (TracksPlugin), amb streaming en viu mentre es baixa o Range quan ja ha acabat. */
    private static WebResourceResponse responTrack(Context ctx, WebResourceRequest req, String id) {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        if (!Baixada.idValid(id)) return buida(404, "Not Found", h);

        SoulseekEngine.DownloadEntry dl = TracksPlugin.findDownload(id);
        String[] lib = dl == null ? Cancons.fitxer(ctx, id) : null;
        String mime = dl != null ? dl.mime : (lib != null ? lib[1] : "audio/mpeg");
        File f = dl != null ? dl.localFile : (lib != null ? new File(lib[0]) : null);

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
            long llarg = r[1] - r[0] + 1;
            h.put("Content-Range", "bytes " + r[0] + "-" + r[1] + "/" + total);
            h.put("Content-Length", String.valueOf(llarg));
            return new WebResourceResponse(mime, null, 206, "Partial Content", h, Tros.perLaWebView(in, r));
        } catch (IOException e) {
            return buida(500, "Error", h);
        }
    }

    /** Una cançó d'una carpeta del telèfon (CarpetaPlugin): només de les que s'han triat. */
    private static WebResourceResponse responCarpeta(Context ctx, WebResourceRequest req, Uri u) {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        Uri arbre = CarpetaPlugin.seva(ctx, u.getQueryParameter("t"));
        String doc = u.getQueryParameter("d");
        if (arbre == null || doc == null) return buida(404, "Not Found", h);
        try {
            Uri document = DocumentsContract.buildDocumentUriUsingTree(arbre, doc);
            String mime = ctx.getContentResolver().getType(document);
            if (mime == null || !mime.startsWith("audio/")) mime = "audio/mpeg";    // la WebView se'l mira igualment
            ParcelFileDescriptor fd = CarpetaPlugin.obre(ctx, document);
            if (fd == null) return buida(404, "Not Found", h);
            long total = fd.getStatSize();
            InputStream in = new ParcelFileDescriptor.AutoCloseInputStream(fd);
            if (total <= 0) return new WebResourceResponse(mime, null, 200, "OK", h, in);
            h.put("Accept-Ranges", "bytes");
            String rang = capcalera(req, "Range");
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
            h.put("Content-Range", "bytes " + r[0] + "-" + r[1] + "/" + total);
            h.put("Content-Length", String.valueOf(r[1] - r[0] + 1));
            return new WebResourceResponse(mime, null, 206, "Partial Content", h, Tros.perLaWebView(in, r));
        } catch (IOException | RuntimeException e) {                   // ja no hi és, o no és d'aquella carpeta
            return buida(404, "Not Found", h);
        }
    }

    /** Del mateix servidor que la pàgina (GitHub Pages, o el Mac a les proves). */
    private static boolean deLaPagina(String propi, Uri u) {
        return u.getHost() != null && u.getHost().equalsIgnoreCase(propi);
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
}
