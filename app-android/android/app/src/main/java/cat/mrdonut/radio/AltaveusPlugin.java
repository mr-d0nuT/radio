package cat.mrdonut.radio;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.MulticastSocket;
import java.net.NetworkInterface;
import java.net.SocketException;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * El connector natiu de l'app: el que una pàgina web no pot fer.
 *  - ssdp / http: buscar i manar altaveus UPnP (Sonos, DLNA) a la WiFi.
 *  - cast*: Chromecast amb el SDK de Google (CastControl).
 *  - notificacio / volumTecles: seguir sonant amb el mòbil bloquejat, i les
 *    tecles de volum per a l'altaveu, com a Spotify.
 * La web (altaveus.js i index.html) hi parla amb Capacitor.Plugins.Altaveus.
 */
@CapacitorPlugin(name = "Altaveus")
public class AltaveusPlugin extends Plugin {

    private static volatile AltaveusPlugin instancia;
    private static volatile boolean teclesActives = false;
    private static final int PERMIS_NOTIFICACIONS = 7101;
    private static final int MAX_COS = 2 * 1024 * 1024;

    private final ExecutorService feina = Executors.newCachedThreadPool();
    private final Handler principal = new Handler(Looper.getMainLooper());
    private CastControl cast;
    private boolean serveiViu = false;
    /** La web ha parlat amb el cotxe (cotxe()): sap fer sonar el que s'hi tria. */
    private volatile boolean cotxeActiu = false;
    /** "ip:port" dels altaveus que ha trobat la cerca: l'única cosa a què parla http(). */
    private final Set<String> conegudes = Collections.synchronizedSet(new HashSet<>());

    @Override
    public void load() {
        instancia = this;
        conegudes.addAll(prefs().getStringSet("conegudes", new HashSet<>()));
        cast = new CastControl(getContext(), principal);
    }

    @Override
    protected void handleOnDestroy() {
        if (instancia == this) instancia = null;
        teclesActives = false;
        // Sense WebView no queda ningú que faci sonar res: fora la notificació.
        aturaServei();
        if (cast != null) cast.allibera();
        feina.shutdownNow();
    }

    // ---------- Buscar altaveus (SSDP) ----------

    @PluginMethod
    public void ssdp(PluginCall call) {
        JSArray targets = call.getArray("targets", new JSArray());
        int timeout = Math.max(500, Math.min(call.getInt("timeoutMs", 3000), 10000));
        feina.execute(() -> {
            try {
                List<String> sts = new java.util.ArrayList<>();
                for (Object st : targets.toList()) if (Xarxa.stPermes((String) st)) sts.add((String) st);
                JSObject r = new JSObject();
                r.put("respostes", cercaSsdp(sts, timeout));
                call.resolve(r);
            } catch (Exception e) {
                call.reject("SSDP: " + e.getMessage(), "INABASTABLE");
            }
        });
    }

    private JSArray cercaSsdp(List<String> targets, int timeoutMs) throws IOException {
        WifiManager wifi = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        // Sense aquest pany, molts mòbils llencen els paquets multicast per estalviar bateria.
        WifiManager.MulticastLock pany = wifi.createMulticastLock("radio-ssdp");
        pany.setReferenceCounted(false);
        pany.acquire();
        JSArray out = new JSArray();
        Set<String> vistos = new HashSet<>();
        try (MulticastSocket s = new MulticastSocket(0)) {
            NetworkInterface wlan = interficieWifi();
            if (wlan != null) s.setNetworkInterface(wlan);
            s.setTimeToLive(4);
            s.setSoTimeout(200);
            InetAddress grup = InetAddress.getByName("239.255.255.250");
            long inici = System.currentTimeMillis();
            long fi = inici + timeoutMs;
            envia(s, grup, targets);
            boolean segona = false;
            byte[] buf = new byte[8192];
            while (System.currentTimeMillis() < fi) {
                // Una segona crida per si la primera s'ha perdut (UDP no avisa).
                if (!segona && System.currentTimeMillis() - inici >= 400) {
                    envia(s, grup, targets);
                    segona = true;
                }
                DatagramPacket p = new DatagramPacket(buf, buf.length);
                try {
                    s.receive(p);
                } catch (SocketTimeoutException e) {
                    continue;
                }
                String t = new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8);
                String location = Xarxa.capcalera(t, "location");
                String st = Xarxa.capcalera(t, "st");
                if (location.isEmpty() || !vistos.add(location + " " + st)) continue;
                JSObject r = new JSObject();
                r.put("ip", p.getAddress().getHostAddress());
                r.put("location", location);
                r.put("st", st);
                r.put("server", Xarxa.capcalera(t, "server"));
                r.put("usn", Xarxa.capcalera(t, "usn"));
                out.put(r);
                recorda(location);
            }
        } finally {
            pany.release();
        }
        return out;
    }

    private void recorda(String location) {
        String c = Xarxa.clau(location);
        if (c == null || !Xarxa.esLocal(location) || !conegudes.add(c)) return;
        synchronized (conegudes) {
            prefs().edit().putStringSet("conegudes", new HashSet<>(conegudes)).apply();
        }
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences("altaveus", Context.MODE_PRIVATE);
    }

    private static void envia(MulticastSocket s, InetAddress grup, List<String> targets) throws IOException {
        for (String st : targets) {
            byte[] m = Xarxa.mSearch(st).getBytes(StandardCharsets.UTF_8);
            s.send(new DatagramPacket(m, m.length, grup, 1900));
        }
    }

    /** La WiFi (wlan0...), perquè la cerca no surti per les dades mòbils o per una VPN. */
    private static NetworkInterface interficieWifi() {
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback() || !ni.supportsMulticast() || !ni.getName().startsWith("wlan")) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (a instanceof Inet4Address) return ni;
                }
            }
        } catch (SocketException e) {
            // Sense llista d'interfícies: la del sistema.
        }
        return null;
    }

    // ---------- Parlar amb un altaveu (HTTP/SOAP) ----------

    @PluginMethod
    public void http(PluginCall call) {
        String url = call.getString("url", "");
        // Només altaveus: qualsevol script de la pàgina podria cridar-ho, i no
        // ha de poder parlar amb el router o la NAS.
        String metode = call.getString("method", "GET");
        if (!Xarxa.permesa(url, conegudes) || !("GET".equals(metode) || "POST".equals(metode))) {
            call.reject("Només altaveus de la xarxa local", "NO_LOCAL");
            return;
        }
        feina.execute(() -> {
            HttpURLConnection c = null;
            try {
                int timeout = Math.max(500, Math.min(call.getInt("timeoutMs", 5000), 30000));
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setRequestMethod(metode);
                // Una redirecció podria portar la petició fora dels altaveus.
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(timeout);
                c.setReadTimeout(timeout);
                c.setUseCaches(false);
                JSObject capcaleres = call.getObject("headers", new JSObject());
                Iterator<String> claus = capcaleres.keys();
                while (claus.hasNext()) {
                    String k = claus.next();
                    c.setRequestProperty(k, capcaleres.getString(k));
                }
                String cos = call.getString("body");
                if (cos != null) {
                    byte[] b = cos.getBytes(StandardCharsets.UTF_8);
                    c.setDoOutput(true);
                    c.setFixedLengthStreamingMode(b.length);
                    try (OutputStream o = c.getOutputStream()) {
                        o.write(b);
                    }
                }
                int status = c.getResponseCode();
                // Els errors SOAP (UPnP) arriben com a 500 amb el detall al cos.
                InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
                JSObject r = new JSObject();
                r.put("status", status);
                r.put("body", in == null ? "" : llegeix(in));
                call.resolve(r);
            } catch (IOException | RuntimeException e) {
                call.reject("No respon: " + e.getMessage(), "INABASTABLE");
            } finally {
                if (c != null) c.disconnect();
            }
        });
    }

    private static String llegeix(InputStream in) throws IOException {
        try (InputStream i = in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = i.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > MAX_COS) throw new IOException("resposta massa gran");
            }
            return out.toString("UTF-8");
        }
    }

    // ---------- Chromecast ----------

    @PluginMethod
    public void castRutes(PluginCall call) {
        alPrincipal(call, cast::rutes);
    }

    @PluginMethod
    public void castReprodueix(PluginCall call) {
        alPrincipal(call, cast::reprodueix);
    }

    @PluginMethod
    public void castControl(PluginCall call) {
        alPrincipal(call, cast::control);
    }

    @PluginMethod
    public void castVolum(PluginCall call) {
        alPrincipal(call, cast::volum);
    }

    @PluginMethod
    public void castEstat(PluginCall call) {
        alPrincipal(call, cast::estat);
    }

    /** Al fil principal, i una excepció del SDK de Cast no tomba l'app (ni el so d'aquí). */
    private void alPrincipal(PluginCall call, java.util.function.Consumer<PluginCall> feina) {
        principal.post(() -> {
            try {
                feina.accept(call);
            } catch (RuntimeException e) {
                call.reject("Chromecast: " + e.getMessage(), "INABASTABLE");
            }
        });
    }

    // ---------- Notificació i segon pla ----------

    /**
     * { titol, subtitol, logo, sona, remot } arrenca o actualitza el servei
     * amb la notificació; { atura: true } el para.
     */
    @PluginMethod
    public void notificacio(PluginCall call) {
        if (call.getBoolean("atura", false)) {
            aturaServei();
            call.resolve();
            return;
        }
        boolean sona = call.getBoolean("sona", false);
        if (sona) demanaPermisNotificacions();
        // El servei és públic (el cotxe s'hi connecta): l'estat no va dins l'intent,
        // que qualsevol app podria falsificar, sinó per aquí dins.
        ReproService.posaEstatWeb(new ReproService.EstatWeb(call.getString("titol", ""), call.getString("subtitol", ""),
            call.getString("logo", ""), call.getString("canco", ""), sona, call.getBoolean("remot", false),
            emissoraDe(call.getObject("emissora")), call.getBoolean("dj", false)));
        Intent i = new Intent(getContext(), ReproService.class).setAction(ReproService.ACCIO_WEB);
        try {
            if (!serveiViu) {
                // Només s'arrenca quan alguna cosa sona; després, ja és viu.
                if (!sona) {
                    call.resolve();
                    return;
                }
                ContextCompat.startForegroundService(getContext(), i);
                serveiViu = true;
            } else {
                getContext().startService(i);
            }
            call.resolve();
        } catch (RuntimeException e) {
            // Android pot negar-ho si l'app és al fons sense permís: no és greu.
            call.reject("No s'ha pogut mostrar la notificació: " + e.getMessage());
        }
    }

    /** La web ja no vol notificació. El que soni des del cotxe (ReproNatiu), segueix. */
    private void aturaServei() {
        serveiViu = false;
        ReproService.webAturada();
    }

    /** El servei s'ha aturat sol (s'ha tret l'app de recents o massa estona en pausa). */
    static void serveiAturat() {
        AltaveusPlugin p = instancia;
        if (p != null) p.serveiViu = false;
    }

    /** Android 13+: sense aquest permís, la notificació no surt (el so, sí). */
    private void demanaPermisNotificacions() {
        if (Build.VERSION.SDK_INT < 33 || getActivity() == null) return;
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return;
        SharedPreferences prefs = prefs();
        if (prefs.getBoolean("permisDemanat", false)) return;
        prefs.edit().putBoolean("permisDemanat", true).apply();
        ActivityCompat.requestPermissions(getActivity(), new String[] { Manifest.permission.POST_NOTIFICATIONS }, PERMIS_NOTIFICACIONS);
    }

    // ---------- Botons i tecles cap a la web ----------

    @PluginMethod
    public void volumTecles(PluginCall call) {
        teclesActives = call.getBoolean("actiu", false);
        call.resolve();
    }

    static boolean teclesActives() {
        return teclesActives && instancia != null;
    }

    /** Botons de la notificació, de la pantalla de bloqueig o dels auriculars. */
    static void emetBoto(String accio) {
        AltaveusPlugin p = instancia;
        if (p == null || accio == null) return;
        JSObject d = new JSObject();
        d.put("accio", accio);
        p.notifyListeners("mediaBoto", d);
    }

    // ---------- Android Auto ----------

    /**
     * La web passa al cotxe les seves llistes: { preferides, emissores, regio,
     * podcasts, baixats }, cadascuna opcional, d'elements com els fa
     * emissoraCotxe (altaveus.js), i `musica`, que va a part: { cancons, llistes }; regio és el país de la graella. Es desen:
     * el cotxe les té encara que la web no s'obri.
     */
    @PluginMethod
    public void cotxe(PluginCall call) {
        cotxeActiu = true;
        JSObject d = call.getData();
        final List<Emissora> pref = llistaDe(d.optJSONArray("preferides"));
        final List<Emissora> totes = llistaDe(d.optJSONArray("emissores"));
        final String regio = d.optString("regio", null);
        final List<Emissora> pods = llistaDe(d.optJSONArray("podcasts"));
        final List<Emissora> baix = llistaDe(d.optJSONArray("baixats"));
        final Musica mus = musicaDe(d.optJSONObject("musica"));
        CatalegDesat.canvia(getContext(), c -> {
            boolean canvi = mus != null && c.posaMusica(mus);
            if (pref != null) canvi |= c.posaPreferides(pref);
            if (totes != null) canvi |= c.posaEmissores(totes, regio);
            if (pods != null) canvi |= c.posaPodcasts(pods);
            if (baix != null) canvi |= c.posaBaixats(baix);
            return canvi;
        });
        JSObject r = new JSObject();
        r.put("musica", true);                 // aquesta app en sap: que la pàgina l'enviï
        call.resolve(r);
    }

    /** El cor tocat al cotxe amb la web tancada: { afegir: [...], treure: [...] }. Després, ja no hi és. */
    @PluginMethod
    public void cotxePendents(PluginCall call) {
        Cataleg.Pendents p = CatalegDesat.llegeix(getContext(), c -> c.tePendents() ? c.prenPendents() : null);
        if (p != null) CatalegDesat.canvia(getContext(), c -> true);
        JSObject r = new JSObject();
        JSArray afegir = new JSArray(), treure = new JSArray();
        if (p != null) {
            for (Emissora e : p.afegir) afegir.put(js(e));
            for (Emissora e : p.treure) treure.put(js(e));
        }
        r.put("afegir", afegir);
        r.put("treure", treure);
        call.resolve(r);
    }

    private static List<Emissora> llistaDe(org.json.JSONArray a) {
        if (a == null) return null;
        List<Emissora> out = new java.util.ArrayList<>();
        for (int i = 0; i < a.length(); i++) {
            Emissora e = emissoraDe(a.optJSONObject(i));
            if (e != null) out.add(e);
        }
        return out;
    }

    /** La Biblioteca de Spotyseek: les cançons un sol cop, i de cada llista { id, nom, logo, ids }. */
    private static Musica musicaDe(org.json.JSONObject o) {
        if (o == null) return null;
        List<Musica.Llista> ll = new java.util.ArrayList<>();
        org.json.JSONArray a = o.optJSONArray("llistes");
        for (int i = 0; a != null && i < a.length(); i++) {
            org.json.JSONObject l = a.optJSONObject(i);
            org.json.JSONArray x = l == null ? null : l.optJSONArray("ids");
            if (x == null) continue;
            List<String> ids = new java.util.ArrayList<>();
            for (int k = 0; k < x.length(); k++) ids.add(x.optString(k, ""));
            ll.add(new Musica.Llista(l.optString("id", ""), l.optString("nom", ""), l.optString("logo", ""), ids));
        }
        return new Musica(llistaDe(o.optJSONArray("cancons")), ll);
    }

    static Emissora emissoraDe(org.json.JSONObject o) {
        if (o == null) return null;
        String tipus = o.optString("tipus", "e");
        List<String> fonts = new java.util.ArrayList<>();
        org.json.JSONArray f = o.optJSONArray("fonts");
        if (f != null) for (int i = 0; i < f.length(); i++) fonts.add(f.optString(i, ""));
        Emissora e = new Emissora(tipus.isEmpty() ? 'e' : tipus.charAt(0), o.optString("id", ""), o.optString("nom", ""),
            o.optString("logo", ""), o.optString("subtitol", ""), o.optString("url", ""), o.optString("baixada", ""), fonts);
        return e.valida() ? e : null;
    }

    private static JSObject js(Emissora e) {
        JSObject o = new JSObject();
        o.put("tipus", String.valueOf(e.tipus));
        o.put("id", e.id);
        o.put("nom", e.nom);
        o.put("logo", e.logo);
        o.put("subtitol", e.subtitol);
        o.put("url", e.url);
        o.put("baixada", e.baixada);
        return o;
    }

    /** Hi ha una web viva que escolta els botons. */
    static boolean webViva() {
        return instancia != null;
    }

    /** I a més entén el cotxe (una web d'abans no sabria què fer amb "mediaTria"). */
    static boolean webEntenCotxe() {
        AltaveusPlugin p = instancia;
        return p != null && p.cotxeActiu;
    }

    /** Han triat al cotxe una emissora o un episodi: que soni a la web. */
    static void emetTria(Emissora e) {
        AltaveusPlugin p = instancia;
        if (p != null && e != null) p.notifyListeners("mediaTria", js(e));
    }

    /** Han tocat el cor al cotxe: la web la posa o la treu de preferides. */
    static void emetPreferida(Emissora e) {
        AltaveusPlugin p = instancia;
        if (p != null && e != null) p.notifyListeners("mediaPreferida", js(e));
    }

    static void emetTeclaVolum(int delta) {
        AltaveusPlugin p = instancia;
        if (p == null) return;
        JSObject d = new JSObject();
        d.put("delta", delta);
        p.notifyListeners("teclaVolum", d);
    }
    // ---------- La versió nova de l'app ----------

    /** Si l'app es va tancar sola i encara no s'ha dit: { motiu: 'memoria' | 'error' | 'penjada', informe }. Si no, res. */
    @PluginMethod
    public void tancament(PluginCall call) {
        JSObject r = new JSObject();
        String[] x = Tancament.pendent(getContext());
        if (x != null) r.put("motiu", x[0]).put("informe", x[1]);
        call.resolve(r);
    }

    /** Ja s'ha dit: no hi tornem. Amb `comparteix`, obre el menú d'Android per enviar l'informe a qui es vulgui. */
    @PluginMethod
    public void tancamentVist(PluginCall call) {
        String informe = call.getString("comparteix", "");
        if (informe != null && !informe.isEmpty() && getActivity() != null) {
            Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, "Ràdio").putExtra(Intent.EXTRA_TEXT, informe);
            try {
                getActivity().startActivity(Intent.createChooser(i, null));
            } catch (RuntimeException e) {
                call.reject("No s'ha pogut compartir");
                return;
            }
        }
        Tancament.vist(getContext());
        call.resolve();
    }

    /** La versió d'aquesta app (versionName): la web la compara amb la publicada. */
    @PluginMethod
    public void versio(PluginCall call) {
        JSObject r = new JSObject();
        try {
            r.put("versio", getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0).versionName);
        } catch (Exception e) {
            r.put("versio", "");
        }
        call.resolve(r);
    }

    /**
     * Baixa l'APK nova de GitHub i obre l'instal·lador: { ok: true }. Si
     * Android encara no deixa que Ràdio instal·li apps, n'obre el permís:
     * { permis: true }; en tornar, la web ho torna a demanar i la baixada ja hi és.
     */
    @PluginMethod
    public void actualitza(PluginCall call) {
        final String url = call.getString("url", "");
        if (!Actualitzacio.urlPermesa(url)) {
            call.reject("URL no permesa", "URL");
            return;
        }
        final Context c = getContext();
        new Thread(() -> {
            java.io.File apk;
            try {
                apk = Actualitzacio.baixa(c, url);
            } catch (IOException e) {
                call.reject("No s'ha pogut baixar", "BAIXADA");
                return;
            }
            new Handler(Looper.getMainLooper()).post(() -> {
                JSObject r = new JSObject();
                try {
                    if (!Actualitzacio.potInstallar(c)) {
                        Actualitzacio.demanaPermis(c);
                        r.put("permis", true);
                    } else {
                        Actualitzacio.installa(c, apk);
                        r.put("ok", true);
                    }
                    call.resolve(r);
                } catch (RuntimeException e) {
                    call.reject("No s'ha pogut obrir l'instal·lador", "INSTAL");
                }
            });
        }, "actualitzacio").start();
    }
}
