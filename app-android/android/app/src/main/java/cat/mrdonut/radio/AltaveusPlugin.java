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
        Intent i = new Intent(getContext(), ReproService.class)
            .putExtra(ReproService.EXTRA_TITOL, call.getString("titol", ""))
            .putExtra(ReproService.EXTRA_SUBTITOL, call.getString("subtitol", ""))
            .putExtra(ReproService.EXTRA_LOGO, call.getString("logo", ""))
            .putExtra(ReproService.EXTRA_SONA, sona)
            .putExtra(ReproService.EXTRA_REMOT, call.getBoolean("remot", false));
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

    private void aturaServei() {
        serveiViu = false;
        try {
            getContext().stopService(new Intent(getContext(), ReproService.class));
        } catch (RuntimeException e) {
            // Ja estava aturat.
        }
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

    static void emetTeclaVolum(int delta) {
        AltaveusPlugin p = instancia;
        if (p == null) return;
        JSObject d = new JSObject();
        d.put("delta", delta);
        p.notifyListeners("teclaVolum", d);
    }
}
