package cat.mrdonut.radio;

import android.content.Context;
import android.os.SystemClock;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Baixar episodis de podcast per escoltar-los sense connexió.
 *
 * Una pàgina web només pot baixar l'àudio que el servidor li deixa llegir
 * (CORS); iVoox i d'altres no. Aquí el baixa el mòbil, sense aquest límit.
 * Desa a files/baixades/<id> (i <id>.img, la caràtula) i ClientRadio ho
 * serveix a la pàgina a …/__baixades__/<id>.
 * La web hi parla amb Capacitor.Plugins.Baixades (baixades.js, creaBaixadorNatiu):
 *   baixa({id,url,art,ua}) · cancela({id}) · esborra({id}) · llista()
 *   esdeveniments: progres {id,rebut,total} · fet {id,bytes,art} · error {id,codi}
 */
@CapacitorPlugin(name = "Baixades")
public class BaixadesPlugin extends Plugin {

    /** El que ha de quedar lliure al mòbil després de baixar. */
    private static final long MARGE = 50L * 1024 * 1024;
    private static final int MAX_CARATULA = 5 * 1024 * 1024;

    private final ExecutorService feina = Executors.newCachedThreadPool();
    private final Map<String, Estat> enCurs = new ConcurrentHashMap<>();

    private static final class Estat {
        volatile long rebut, total;
        volatile boolean cancelat;
        volatile HttpURLConnection conn;
    }

    private static final class Falla extends Exception {
        final String codi;
        Falla(String codi) { super(codi); this.codi = codi; }
    }

    static File carpeta(Context c) {
        File d = new File(c.getFilesDir(), "baixades");
        if (!d.isDirectory()) d.mkdirs();
        return d;
    }

    @Override
    public void load() {
        // Una baixada a mitges d'una sessió que ja no hi és no s'acabarà mai.
        File[] fs = carpeta(getContext()).listFiles();
        if (fs != null) for (File f : fs) if (f.getName().endsWith(".part")) f.delete();
    }

    @PluginMethod
    public void baixa(PluginCall call) {
        String id = call.getString("id", "");
        String url = call.getString("url", "");
        String art = call.getString("art", "");
        String ua = call.getString("ua", "");
        if (!Baixada.idValid(id) || !(url.startsWith("http://") || url.startsWith("https://"))) {
            call.reject("Id o adreça no vàlids", "NO_VALID");
            return;
        }
        Estat e = new Estat();
        if (enCurs.putIfAbsent(id, e) != null) { call.resolve(); return; }
        call.resolve();
        feina.execute(() -> fes(id, url, art == null ? "" : art, ua == null ? "" : ua, e));
    }

    @PluginMethod
    public void cancela(PluginCall call) {
        Estat e = enCurs.get(call.getString("id", ""));
        if (e != null) atura(e);
        call.resolve();
    }

    @PluginMethod
    public void esborra(PluginCall call) {
        String id = call.getString("id", "");
        if (!Baixada.idValid(id)) { call.reject("Id no vàlid", "NO_VALID"); return; }
        Estat e = enCurs.get(id);
        if (e != null) atura(e);
        File d = carpeta(getContext());
        new File(d, id).delete();
        new File(d, id + ".img").delete();
        new File(d, id + ".part").delete();
        call.resolve();
    }

    @PluginMethod
    public void llista(PluginCall call) {
        File d = carpeta(getContext());
        JSArray fets = new JSArray();
        File[] fs = d.listFiles();
        if (fs != null) {
            for (File f : fs) {
                String nom = f.getName();
                if (!Baixada.idValid(nom) || enCurs.containsKey(nom)) continue;
                JSObject x = new JSObject();
                x.put("id", nom);
                x.put("bytes", f.length());
                x.put("art", new File(d, nom + ".img").isFile());
                fets.put(x);
            }
        }
        JSArray curs = new JSArray();
        for (Map.Entry<String, Estat> en : enCurs.entrySet()) {
            JSObject x = new JSObject();
            x.put("id", en.getKey());
            x.put("rebut", en.getValue().rebut);
            x.put("total", en.getValue().total);
            curs.put(x);
        }
        JSObject r = new JSObject();
        r.put("fets", fets);
        r.put("enCurs", curs);
        r.put("lliure", d.getUsableSpace());
        call.resolve(r);
    }

    private void atura(Estat e) {
        e.cancelat = true;
        HttpURLConnection c = e.conn;
        // Desbloqueja el read() del fil que baixa.
        if (c != null) feina.execute(c::disconnect);
    }

    // ---------- La baixada ----------

    private void fes(String id, String url, String art, String ua, Estat e) {
        File d = carpeta(getContext());
        File part = new File(d, id + ".part"), fitxer = new File(d, id);
        try {
            HttpURLConnection c = obre(url, ua, e);
            try {
                int st = c.getResponseCode();
                if (st < 200 || st >= 300) throw new Falla("http");
                long total = c.getContentLengthLong();
                e.total = Math.max(0, total);
                if (total > 0 && d.getUsableSpace() < total + MARGE) throw new Falla("espai");
                long darrer = 0;
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part)) {
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        if (e.cancelat) throw new Falla("cancel");
                        out.write(buf, 0, n);
                        e.rebut += n;
                        long ara = SystemClock.elapsedRealtime();
                        if (ara - darrer >= 500) {
                            darrer = ara;
                            avisa("progres", id, e);
                        }
                    }
                }
            } finally {
                c.disconnect();
            }
            if (e.cancelat) throw new Falla("cancel");
            // Tallada a mitges: el servidor havia dit quant feia.
            if (e.total > 0 && e.rebut < e.total) throw new Falla("xarxa");
            if (!part.renameTo(fitxer)) throw new Falla("espai");
            boolean teArt = !art.isEmpty() && caratula(art, ua, new File(d, id + ".img"), e);
            enCurs.remove(id);
            JSObject x = new JSObject();
            x.put("id", id);
            x.put("bytes", fitxer.length());
            x.put("art", teArt);
            // Es guarda si ara no escolta ningú (la pàgina es recarrega).
            notifyListeners("fet", x, true);
        } catch (Falla f) {
            falla(id, e.cancelat ? "cancel" : f.codi, part);
        } catch (IOException | RuntimeException x) {
            String m = String.valueOf(x.getMessage());
            falla(id, e.cancelat ? "cancel" : (m.contains("ENOSPC") || m.contains("No space") ? "espai" : "xarxa"), part);
        }
    }

    private void falla(String id, String codi, File part) {
        part.delete();
        enCurs.remove(id);
        JSObject x = new JSObject();
        x.put("id", id);
        x.put("codi", codi);
        notifyListeners("error", x, true);
    }

    private void avisa(String nom, String id, Estat e) {
        JSObject x = new JSObject();
        x.put("id", id);
        x.put("rebut", e.rebut);
        x.put("total", e.total);
        notifyListeners(nom, x);
    }

    /** La caràtula, de mida raonable; si no es pot, no passa res. */
    private boolean caratula(String url, String ua, File desti, Estat e) {
        if (!(url.startsWith("http://") || url.startsWith("https://"))) return false;
        HttpURLConnection c = null;
        try {
            c = obre(url, ua, e);
            if (c.getResponseCode() / 100 != 2) return false;
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(desti)) {
                byte[] buf = new byte[16 * 1024];
                int n, total = 0;
                while ((n = in.read(buf)) > 0) {
                    total += n;
                    if (total > MAX_CARATULA || e.cancelat) throw new IOException("caràtula");
                    out.write(buf, 0, n);
                }
            }
            return true;
        } catch (Exception x) {
            desti.delete();
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /**
     * Segueix les redireccions a mà: HttpURLConnection no passa d'https a http
     * pel seu compte, i els comptadors de podcasts (podtrac, chartable…) en fan.
     */
    private static HttpURLConnection obre(String url, String ua, Estat e) throws IOException, Falla {
        String u = url;
        for (int i = 0; i < 10; i++) {
            if (e.cancelat) throw new Falla("cancel");
            HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20000);
            c.setReadTimeout(60000);
            c.setRequestProperty("Accept-Encoding", "identity");
            if (!ua.isEmpty()) c.setRequestProperty("User-Agent", ua);
            e.conn = c;
            int st = c.getResponseCode();
            if (st >= 300 && st < 400 && st != 304) {
                String on = c.getHeaderField("Location");
                c.disconnect();
                u = on == null ? null : Baixada.resol(u, on);
                if (u == null) throw new Falla("http");
                continue;
            }
            return c;
        }
        throw new Falla("http");
    }
}
