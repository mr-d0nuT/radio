package cat.mrdonut.radio;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.UiModeManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.support.v4.media.MediaBrowserCompat.MediaItem;
import android.support.v4.media.MediaDescriptionCompat;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import androidx.media.MediaBrowserServiceCompat;
import androidx.media.MediaSessionManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * La ràdio fora de la pantalla de l'app: la notificació multimèdia, la
 * pantalla de bloqueig i Android Auto.
 *
 * Mentre sona a la web, el servei en primer pla manté viu el WebView amb el
 * mòbil bloquejat i en mostra l'estat; els botons van cap a la web
 * ("mediaBoto"). Al cotxe, a més, es poden navegar les preferides, les
 * recents, la graella, els podcasts, els baixats i la música de Spotyseek
 * (Cataleg), triar-ne una, o que ho punxi tot el DJ (DJCotxe):
 * si la web és viva, la fa sonar ella ("mediaTria"); si no, sona aquí mateix
 * amb ReproNatiu. QuiSona decideix qui mana; mai sonen tots dos.
 */
public class ReproService extends MediaBrowserServiceCompat {

    static final String ACCIO_WEB = "cat.mrdonut.radio.WEB";
    private static final String ACCIO_NATIU = "cat.mrdonut.radio.NATIU";

    private static final String ARREL = "arrel";
    private static final String ARREL_RECENT = "arrelRecent";
    private static final String ACCIO_COR = "cor";
    private static final String ACCIO_DORMIR = "dormir";
    private static final String ACCIO_BARREJA = "barreja";
    private static final String ACCIO_DOSI = "dosi";
    /** El primer que hi ha a Spotyseek: totes, a l'atzar. */
    private static final String TOT_BARREJAT = "barrejat/tot";
    /** Una cua de centenars de cançons es faria sencera a cada canvi: les que té al voltant. */
    private static final int MAX_CUA = 60;
    private static final String ACCIO_ENRERE = "enrere";
    private static final String ACCIO_ENDAVANT = "endavant";

    // Android Auto: com es pinten les llistes (1 = llista, 2 = graella).
    private static final String ESTIL_SUPORTAT = "android.media.browse.CONTENT_STYLE_SUPPORTED";
    private static final String ESTIL_CARPETES = "android.media.browse.CONTENT_STYLE_BROWSABLE_HINT";
    private static final String ESTIL_ELEMENTS = "android.media.browse.CONTENT_STYLE_PLAYABLE_HINT";
    private static final String CERCA_SUPORTADA = "android.media.browse.SEARCH_SUPPORTED";
    private static final int LLISTA = 1, GRAELLA = 2;

    private static final String CANAL = "reproduccio";
    private static final int ID_NOTIFICACIO = 7;
    /** En pausa tanta estona, la notificació se'n va sola. */
    private static final long PAUSA_MAXIMA_MS = 30 * 60 * 1000L;
    private static final int MAX_EPISODIS = 50;

    /** El que diu la web, de la manera més segura: el servei és públic (el cotxe s'hi connecta). */
    static final class EstatWeb {
        final String titol, subtitol, logo, canco;
        /** `dj`: el que sona són els plats del mòbil. */
        final boolean sona, remot, dj;
        final Emissora emissora;

        EstatWeb(String titol, String subtitol, String logo, String canco, boolean sona, boolean remot, Emissora emissora, boolean dj) {
            this.titol = text(titol);
            this.subtitol = text(subtitol);
            this.logo = text(logo);
            this.canco = text(canco);
            this.sona = sona;
            this.remot = remot;
            this.dj = dj;
            this.emissora = emissora != null && emissora.valida() ? emissora : null;
        }
    }

    private static volatile EstatWeb webPendent;
    private static volatile ReproService instancia;

    private final Handler principal = new Handler(Looper.getMainLooper());
    private final ExecutorService imatges = Executors.newSingleThreadExecutor();
    private final ExecutorService xarxa = Executors.newSingleThreadExecutor();
    private DJCotxe dj;
    private Musica musicaVista = null;
    /** Les cançons, barrejades: cada llavor és un ordre. 0: tal com són a la llista. */
    private long llavor = 0;
    private final Runnable tancaPerPausa = () -> {
        // Lligat al cotxe, el servei no es tancaria: que la pàgina del DJ no s'hi quedi oberta
        if (dj.actiu()) dj.atura();
        tanca();
    };
    private final Runnable adormit = () -> {
        minutsDormir = 0;
        boto("pausa");
        mostra();
    };
    private final CatalegDesat.Escolta canviCataleg = () -> {
        for (String l : new String[] { Cataleg.PREFERIDES, Cataleg.RECENTS, Cataleg.EMISSORES, Cataleg.PODCASTS, Cataleg.BAIXATS }) {
            notifyChildrenChanged(l);
        }
        Musica m = CatalegDesat.llegeix(this, Cataleg::musica);
        if (m != musicaVista) {
            // Amb la primera cançó surten les pestanyes de Spotyseek i del DJ
            if (musicaVista == null || m.buida() != musicaVista.buida() || m.esPotPunxar() != musicaVista.esPotPunxar()) notifyChildrenChanged(ARREL);
            musicaVista = m;
            notifyChildrenChanged(Cataleg.MUSICA);
            notifyChildrenChanged(Cataleg.DJ);
            notifyChildrenChanged(Cataleg.llistaDeMusica(Musica.TOTES));
            notifyChildrenChanged(Cataleg.llistaDeMusica(Musica.PREFERIDES));
            for (Musica.Llista l : m.llistes()) notifyChildrenChanged(Cataleg.llistaDeMusica(l.id));
        }
        // La carpeta del país de l'app és la graella de la web.
        String regio = CatalegDesat.llegeix(this, Cataleg::regioWeb);
        if (regio != null) notifyChildrenChanged(Cataleg.llistaDePais(regio));
        mostra();
    };

    private MediaSessionCompat sessio;
    private ReproNatiu natiu;
    private PowerManager.WakeLock wake;
    private WifiManager.WifiLock wifi;

    private EstatWeb web = null;
    private String logo = "";
    private String logoDemanat = null, logoCarregat = null;
    private Bitmap bitmap = null;
    private Bitmap caratulaFeta = null;
    private String clauCaratula = null;
    private boolean destruit = false;
    private int minutsDormir = 0;
    private long fiDormir = 0;
    private List<String> cua = new ArrayList<>();

    // ---------- Des del connector (la web) ----------

    /** La web diu què sona. El connector, després, arrenca el servei amb ACCIO_WEB. */
    static void posaEstatWeb(EstatWeb e) {
        webPendent = e;
    }

    /** La web ja no hi és (s'ha tancat l'app) o no vol notificació: el que soni aquí, segueix. */
    static void webAturada() {
        webPendent = null;
        new Handler(Looper.getMainLooper()).post(() -> {
            ReproService s = instancia;
            if (s != null) s.oblidaWeb();
        });
    }

    private void oblidaWeb() {
        web = null;
        mostra();
    }

    // ---------- Cicle de vida ----------

    @Override
    public void onCreate() {
        super.onCreate();
        instancia = this;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel c = new NotificationChannel(CANAL, getString(R.string.canal_reproduccio), NotificationManager.IMPORTANCE_LOW);
            c.setShowBadge(false);
            getSystemService(NotificationManager.class).createNotificationChannel(c);
        }
        Tancament.vigila(this);                    // el cotxe el pot obrir sense la pantalla
        sessio = new MediaSessionCompat(this, "Radio");
        sessio.setCallback(new Ordres());
        sessio.setSessionActivity(obreApp());
        setSessionToken(sessio.getSessionToken());
        natiu = new ReproNatiu(this, new ReproNatiu.Escolta() {
            @Override
            public void canvi() {
                mostra();
            }

            @Override
            public void acabada() {
                boto("seguent", true);
            }
        });
        dj = new DJCotxe(this, this::mostra);
        musicaVista = CatalegDesat.llegeix(this, Cataleg::musica);
        // Sense res sonant, el play del cotxe ja ha de funcionar.
        sessio.setPlaybackState(estatBuit());
        sessio.setActive(true);
        CatalegDesat.escolta(canviCataleg);

        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "radio:reproduccio");
        wake.setReferenceCounted(false);
        WifiManager wm = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
        wifi = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "radio:reproduccio");
        wifi.setReferenceCounted(false);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACCIO_WEB.equals(intent.getAction()) && webPendent != null) {
            final EstatWeb w = webPendent;
            web = w;
            // La web torna a sonar: el reproductor d'aquí li deixa el lloc.
            if (w.sona && natiu.teEmissora()) natiu.atura();
            if (w.sona && dj.actiu()) dj.atura();
            if (w.sona && w.emissora != null) CatalegDesat.canvia(this, c -> {
                boolean nova = c.haSonat(w.emissora);
                return c.posaDarrer(Cataleg.idMedia(w.emissora.esCanco() ? Cataleg.llistaDeMusica(Musica.TOTES) : Cataleg.RECENTS, w.emissora.id)) | nova;
            });
        }
        mostra();
        if (!natiu.teEmissora() && !dj.actiu() && web == null) {
            // Ens han arrencat en primer pla i ja no hi ha res: Android vol veure
            // igualment la notificació un instant, o tomba l'app.
            try {
                ServiceCompat.startForeground(this, ID_NOTIFICACIO, new NotificationCompat.Builder(this, CANAL)
                    .setSmallIcon(R.drawable.ic_stat_radio).setContentTitle(getString(R.string.app_name)).build(),
                    Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK : 0);
            } catch (RuntimeException e) {
                // No hi era en primer pla.
            }
            tanca();
        }
        // Si Android mata el procés, ja no hi ha res sonant: no té sentit tornar.
        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // Han tret l'app de recents: el WebView ja no hi és. El que soni aquí, segueix.
        oblidaWeb();
    }

    @Override
    public void onDestroy() {
        destruit = true;
        instancia = null;
        CatalegDesat.deixa(canviCataleg);
        principal.removeCallbacksAndMessages(null);
        natiu.allibera();
        dj.allibera();
        // Si mai va arribar a primer pla, la notificació la vam posar a mà: fora.
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancel(ID_NOTIFICACIO);
        allibera();
        imatges.shutdownNow();
        xarxa.shutdownNow();
        sessio.setActive(false);
        sessio.release();
        AltaveusPlugin.serveiAturat();
        super.onDestroy();
    }

    private void tanca() {
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private static String text(String s) {
        return s == null ? "" : s;
    }

    // ---------- El cotxe navega ----------

    @Override
    public BrowserRoot onGetRoot(@NonNull String client, int uid, Bundle pistes) {
        // La reprise del sistema (Android 11+) només vol el darrer que va sonar.
        if (pistes != null && pistes.getBoolean(BrowserRoot.EXTRA_RECENT)) return new BrowserRoot(ARREL_RECENT, null);
        Bundle extres = new Bundle();
        extres.putBoolean(CERCA_SUPORTADA, true);
        extres.putBoolean(ESTIL_SUPORTAT, true);
        extres.putInt(ESTIL_CARPETES, LLISTA);
        extres.putInt(ESTIL_ELEMENTS, GRAELLA);
        return new BrowserRoot(ARREL, extres);
    }

    @Override
    public void onLoadChildren(@NonNull String pare, @NonNull Result<List<MediaItem>> result) {
        if (ARREL.equals(pare)) {
            List<MediaItem> l = new ArrayList<>();
            // Android Auto no ensenya més de quatre pestanyes: la ràdio és tota en una, amb les preferides a la vista.
            Musica m = CatalegDesat.llegeix(this, Cataleg::musica);
            l.add(carpeta(Cataleg.PREFERIDES, R.string.cotxe_radio, "ic_stat_radio", GRAELLA));
            l.add(carpeta(Cataleg.PODCASTS, R.string.cotxe_podcasts, "ic_podcast", LLISTA));
            if (!m.buida()) l.add(carpeta(Cataleg.MUSICA, R.string.cotxe_spotyseek, "ic_musica", LLISTA));
            if (m.esPotPunxar()) l.add(carpeta(Cataleg.DJ, R.string.cotxe_dj, "ic_dj", LLISTA));
            result.sendResult(l);
            return;
        }
        if (ARREL_RECENT.equals(pare)) {
            List<MediaItem> l = new ArrayList<>();
            String id = CatalegDesat.llegeix(this, Cataleg::perReprendre);
            Emissora e = id == null || Cataleg.esDJ(id) ? null : troba(id);
            if (e != null) l.add(element(id, e));
            else if (Cataleg.esDJ(id)) l.add(sona(id, getString(R.string.cotxe_dj), "", icona("ic_dj")));
            result.sendResult(l);
            return;
        }
        if (Cataleg.MUSICA.equals(pare)) {
            result.sendResult(spotyseek());
            return;
        }
        if (Cataleg.DJ.equals(pare)) {
            result.sendResult(quePunxar());
            return;
        }
        if (Cataleg.EMISSORES.equals(pare)) {
            result.sendResult(paisos());
            return;
        }
        String pais = Cataleg.paisDeLlista(pare);
        if (pais != null && CatalegDesat.llegeix(this, c -> c.llista(pare)) == null) {
            // Un país que no és el de l'app: les seves emissores, d'internet la primera vegada.
            result.detach();
            carregaPais(pais, () -> result.sendResult(elements(pare)));
            return;
        }
        String canal = Cataleg.canalDeLlista(pare);
        if (canal != null && CatalegDesat.llegeix(this, c -> c.llista(pare)) == null) {
            // Els episodis d'un canal es llegeixen d'internet la primera vegada.
            result.detach();
            carregaCanal(canal, () -> result.sendResult(elements(pare)));
            return;
        }
        List<MediaItem> l = new ArrayList<>();
        if (Cataleg.PREFERIDES.equals(pare)) {
            l.add(carpeta(Cataleg.RECENTS, R.string.cotxe_recents, "ic_rellotge", GRAELLA));
            // Les emissores, per països: una bandera per país, com a l'app.
            l.add(carpeta(Cataleg.EMISSORES, R.string.cotxe_emissores, "ic_stat_radio", GRAELLA, GRAELLA));
        }
        if (Cataleg.PODCASTS.equals(pare) && !CatalegDesat.llegeix(this, c -> c.llista(Cataleg.BAIXATS)).isEmpty()) {
            l.add(carpeta(Cataleg.BAIXATS, R.string.cotxe_baixats, "ic_baixat", LLISTA));
        }
        l.addAll(elements(pare));
        result.sendResult(l);
    }

    /** La Biblioteca: tot barrejat, les preferides, totes, i cada llista. */
    private List<MediaItem> spotyseek() {
        Musica m = CatalegDesat.llegeix(this, Cataleg::musica);
        List<MediaItem> out = new ArrayList<>();
        out.add(sona(TOT_BARREJAT, getString(R.string.cotxe_tot_barrejat), quantes(m.cancons(Musica.TOTES).size()), icona("ic_barreja")));
        int pref = m.cancons(Musica.PREFERIDES).size();
        if (pref > 0) out.add(llistaMusica(Musica.PREFERIDES, getString(R.string.cotxe_preferides), pref, icona("ic_cor_ple")));
        out.add(llistaMusica(Musica.TOTES, getString(R.string.cotxe_totes), m.cancons(Musica.TOTES).size(), icona("ic_musica")));
        for (Musica.Llista l : m.llistes()) {
            if (!Musica.PREFERIDES.equals(l.id)) out.add(llistaMusica(l.id, l.nom, l.ids.size(), LogosProvider.uri(Musica.caratula(l))));
        }
        return out;
    }

    private MediaItem llistaMusica(String id, String nom, int n, Uri icona) {
        Bundle estil = new Bundle();
        estil.putInt(ESTIL_ELEMENTS, LLISTA);
        return new MediaItem(new MediaDescriptionCompat.Builder().setMediaId(Cataleg.llistaDeMusica(id)).setTitle(nom)
            .setSubtitle(quantes(n)).setIconUri(icona).setExtras(estil).build(), MediaItem.FLAG_BROWSABLE);
    }

    /** Amb què pot punxar el DJ: tocar-ho ja el posa en marxa. */
    private List<MediaItem> quePunxar() {
        List<MediaItem> out = new ArrayList<>();
        for (Musica.Llista l : CatalegDesat.llegeix(this, Cataleg::musica).perPunxar()) {
            Uri ico = Musica.MARCADES.equals(l.id) || Musica.TOTES.equals(l.id) ? icona("ic_dj")
                : Musica.PREFERIDES.equals(l.id) ? icona("ic_cor_ple") : LogosProvider.uri(Musica.caratula(l));
            out.add(sona(Cataleg.idMedia(Cataleg.DJ, l.id), nomPunxa(l), quantes(l.ids.size()), ico));
        }
        return out;
    }

    private String nomPunxa(Musica.Llista l) {
        return Musica.MARCADES.equals(l.id) ? getString(R.string.cotxe_marcades) : Musica.TOTES.equals(l.id) ? getString(R.string.cotxe_totes)
            : Musica.PREFERIDES.equals(l.id) ? getString(R.string.cotxe_preferides) : l.nom;
    }

    private String quantes(int n) {
        return getString(R.string.cotxe_n_cancons, n);
    }

    private Uri icona(String nom) {
        return Uri.parse("android.resource://" + getPackageName() + "/drawable/" + nom);
    }

    private static MediaItem sona(String id, String titol, String subtitol, Uri icona) {
        return new MediaItem(new MediaDescriptionCompat.Builder().setMediaId(id).setTitle(titol).setSubtitle(subtitol).setIconUri(icona).build(), MediaItem.FLAG_PLAYABLE);
    }

    private List<MediaItem> elements(String llista) {
        List<MediaItem> out = new ArrayList<>();
        List<Emissora> l = CatalegDesat.llegeix(this, c -> c.llista(llista));
        if (l == null) return out;
        for (Emissora e : l) out.add(element(Cataleg.idMedia(llista, e.id), e));
        return out;
    }

    private MediaItem element(String idMedia, Emissora e) {
        MediaDescriptionCompat.Builder d = new MediaDescriptionCompat.Builder()
            .setTitle(e.nom)
            .setSubtitle(e.subtitol)
            .setIconUri(LogosProvider.uri(e));
        if (e.esCanal()) {
            Bundle estil = new Bundle();
            estil.putInt(ESTIL_ELEMENTS, LLISTA);
            d.setMediaId(Cataleg.llistaDeCanal(e.id)).setExtras(estil);
            return new MediaItem(d.build(), MediaItem.FLAG_BROWSABLE);
        }
        d.setMediaId(idMedia);
        return new MediaItem(d.build(), MediaItem.FLAG_PLAYABLE);
    }

    /** Una carpeta per país, amb la seva bandera, en l'ordre del desplegable de l'app. */
    private List<MediaItem> paisos() {
        Locale idioma = getResources().getConfiguration().getLocales().get(0);
        List<MediaItem> out = new ArrayList<>();
        for (String codi : Paisos.ordre(idioma)) {
            Bundle estil = new Bundle();
            estil.putInt(ESTIL_ELEMENTS, GRAELLA);
            MediaDescriptionCompat d = new MediaDescriptionCompat.Builder()
                .setMediaId(Cataleg.llistaDePais(codi))
                .setTitle(Paisos.nom(codi, idioma))
                .setIconUri(LogosProvider.uriBandera(codi))
                .setExtras(estil)
                .build();
            out.add(new MediaItem(d, MediaItem.FLAG_BROWSABLE));
        }
        return out;
    }

    private MediaItem carpeta(String id, int titol, String icona, int estilFills) {
        return carpeta(id, titol, icona, estilFills, LLISTA);
    }

    private MediaItem carpeta(String id, int titol, String icona, int estilFills, int estilCarpetes) {
        Bundle estil = new Bundle();
        estil.putInt(ESTIL_ELEMENTS, estilFills);
        estil.putInt(ESTIL_CARPETES, estilCarpetes);
        MediaDescriptionCompat d = new MediaDescriptionCompat.Builder()
            .setMediaId(id)
            .setTitle(getString(titol))
            .setIconUri(icona(icona))
            .setExtras(estil)
            .build();
        return new MediaItem(d, MediaItem.FLAG_BROWSABLE);
    }

    @Override
    public void onSearch(@NonNull String consulta, Bundle extres, @NonNull Result<List<MediaItem>> result) {
        result.detach();
        cercaArreu(consulta, ids -> {
            List<MediaItem> l = new ArrayList<>();
            for (String id : ids) {
                Emissora e = troba(id);
                if (e != null) l.add(element(id, e));
            }
            result.sendResult(l);
        });
    }

    private interface Despres<T> {
        void fet(T t);
    }

    /** El que hi ha al mòbil i, a més, el que troba Radio Browser. La resposta, al fil principal. */
    private void cercaArreu(String consulta, Despres<List<String>> despres) {
        final String q = text(consulta).trim();
        xarxa.execute(() -> {
            List<String> ids = CatalegDesat.llegeix(this, c -> c.cercaLlista(q));
            List<Emissora> fora = q.isEmpty() ? new ArrayList<>() : llegeixRadioBrowser(RadioBrowser.rutaCerca(q), false);
            CatalegDesat.canvia(this, c -> {
                c.posaCerca(fora);
                return false;
            });
            for (Emissora e : fora) {
                boolean ja = false;
                for (String id : ids) if (id.endsWith("/" + e.id)) ja = true;
                if (!ja) ids.add(Cataleg.idMedia(Cataleg.CERCA, e.id));
            }
            principal.post(() -> despres.fet(ids));
        });
    }

    /** Les cent més escoltades d'un país; després, `fet` al fil principal. Sense xarxa no se'n desa res. */
    private void carregaPais(String codi, Runnable fet) {
        xarxa.execute(() -> {
            List<Emissora> l = llegeixRadioBrowser(RadioBrowser.rutaPais(codi), true);
            if (!l.isEmpty()) {
                CatalegDesat.canvia(this, c -> {
                    c.posaPais(codi, l);
                    return false;
                });
            }
            principal.post(fet);
        });
    }

    /**
     * Emissores de Radio Browser. Dins d'un país, el país sobra: hi posem la
     * ciutat o la regió, si en diu.
     */
    private static List<Emissora> llegeixRadioBrowser(String ruta, boolean dunPais) {
        List<Emissora> out = new ArrayList<>();
        if (ruta == null) return out;
        for (String servidor : RadioBrowser.SERVIDORS) {
            try {
                byte[] cos = baixa(servidor + ruta, 1024 * 1024);
                if (cos == null) continue;
                JSONArray a = new JSONArray(new String(cos, StandardCharsets.UTF_8));
                for (int i = 0; i < a.length(); i++) {
                    JSONObject o = a.optJSONObject(i);
                    if (o == null) continue;
                    String lloc = dunPais ? o.optString("state").trim() : "";
                    Emissora e = new Emissora(o.optString("stationuuid"), o.optString("name").trim(), o.optString("favicon"),
                        lloc.isEmpty() ? o.optString("country") : lloc, o.optString("url_resolved"), null);
                    if (e.valida()) out.add(e);
                }
                return out;
            } catch (Exception e) {
                // L'altre servidor.
            }
        }
        return out;
    }

    /** Llegeix els episodis d'un canal i, després, `fet` al fil principal. */
    private void carregaCanal(String idCanal, Runnable fet) {
        Emissora canal = null;
        for (Emissora e : CatalegDesat.llegeix(this, c -> c.llista(Cataleg.PODCASTS))) {
            if (e.esCanal() && e.id.equals(idCanal)) canal = e;
        }
        if (canal == null) {
            principal.post(fet);
            return;
        }
        final Emissora c = canal;
        xarxa.execute(() -> {
            byte[] cos = baixa(c.url, 8 * 1024 * 1024);
            List<Emissora> eps = cos == null ? new ArrayList<>() : CanalRss.llegeix(new ByteArrayInputStream(cos), c, MAX_EPISODIS);
            CatalegDesat.canvia(this, cat -> {
                cat.posaEpisodis(c.id, eps);
                return false;
            });
            principal.post(fet);
        });
    }

    /** Un GET, seguint redireccions (també d'http a https, que HttpURLConnection no fa). */
    private static byte[] baixa(String url, int max) {
        String u = url;
        for (int salts = 0; salts < 6 && u != null; salts++) {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(u).openConnection();
                c.setConnectTimeout(8000);
                c.setReadTimeout(10000);
                c.setInstanceFollowRedirects(false);
                c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) Radio");
                int codi = c.getResponseCode();
                if (codi >= 300 && codi < 400) {
                    u = Baixada.resol(u, c.getHeaderField("Location"));
                    continue;
                }
                if (codi >= 400) return null;
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                try (InputStream in = c.getInputStream()) {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        if (out.size() > max) return null;
                    }
                }
                return out.toByteArray();
            } catch (IOException | RuntimeException e) {
                return null;
            } finally {
                if (c != null) c.disconnect();
            }
        }
        return null;
    }

    private Emissora troba(String idMedia) {
        return CatalegDesat.llegeix(this, c -> c.troba(idMedia));
    }

    // ---------- Ordres: cotxe, notificació, pantalla de bloqueig, auriculars ----------

    private final class Ordres extends MediaSessionCompat.Callback {
        @Override
        public void onPlay() {
            boto("play", ordreDelCotxe());
        }

        @Override
        public void onPause() {
            boto("pausa", ordreDelCotxe());
        }

        @Override
        public void onStop() {
            boto("pausa", ordreDelCotxe());
        }

        @Override
        public void onSkipToNext() {
            boto("seguent", ordreDelCotxe());
        }

        @Override
        public void onSkipToPrevious() {
            boto("anterior", ordreDelCotxe());
        }

        @Override
        public void onPlayFromMediaId(String idMedia, Bundle extres) {
            tria(idMedia, ordreDelCotxe());
        }

        @Override
        public void onPlayFromSearch(String consulta, Bundle extres) {
            // "Posa Catalunya Ràdio a Ràdio": el que hi ha al mòbil primer; si no, Radio Browser.
            String q = text(consulta).trim();
            boolean cotxe = ordreDelCotxe();
            String[] punxa = CatalegDesat.llegeix(ReproService.this, c -> c.musica().veuDJ(q));
            if (punxa != null) {
                punxa(punxa[0], punxa[1].isEmpty() ? -1 : Integer.parseInt(punxa[1]));
                return;
            }
            List<String> aqui = CatalegDesat.llegeix(ReproService.this, c -> c.cercaLlista(q));
            if (!aqui.isEmpty() || q.isEmpty()) {
                String id = aqui.isEmpty() ? CatalegDesat.llegeix(ReproService.this, Cataleg::perReprendre) : aqui.get(0);
                if (id != null) tria(id, cotxe);
                return;
            }
            cercaArreu(q, ids -> {
                String id = ids.isEmpty() ? CatalegDesat.llegeix(ReproService.this, Cataleg::perReprendre) : ids.get(0);
                if (id != null) tria(id, cotxe);
            });
        }

        @Override
        public void onSkipToQueueItem(long id) {
            if (id >= 0 && id < cua.size()) tria(cua.get((int) id), ordreDelCotxe());
        }

        @Override
        public void onSeekTo(long pos) {
            if (natiu.teEmissora()) natiu.salta(pos);
        }

        @Override
        public void onCustomAction(String accio, Bundle extres) {
            if (ACCIO_COR.equals(accio)) commutaCor();
            else if (ACCIO_DORMIR.equals(accio)) commutaDormir();
            else if (ACCIO_DOSI.equals(accio)) dj.canviaDosi();
            else if (ACCIO_BARREJA.equals(accio)) commutaBarreja();
            else if (ACCIO_ENRERE.equals(accio)) natiu.salta(natiu.posicio() - 15000);
            else if (ACCIO_ENDAVANT.equals(accio)) natiu.salta(natiu.posicio() + 30000);
        }
    }

    /** La notificació i el rellotge per dormir: no són el cotxe. */
    void boto(String accio) {
        boto(accio, false);
    }

    /** Play, pausa, següent o anterior: a qui mana ara (QuiSona). */
    void boto(String accio, boolean alCotxe) {
        if (accio == null) return;
        // Els plats del mòbil, i ara el cotxe: segueix el DJ d'aquí, que és el que s'hi sent
        boolean delsPlats = web != null && web.dj && !natiu.teEmissora() && !dj.actiu() && alCotxe;
        if (dj.actiu() || (delsPlats && !"pausa".equals(accio))) {
            if (!dj.actiu()) punxa("", -1);
            else if ("play".equals(accio)) { arrencaNatiu(); dj.play(); }
            else if ("pausa".equals(accio)) dj.pausa();
            else if ("seguent".equals(accio)) dj.mescla();
            return;
        }
        QuiSona.Qui qui = QuiSona.perBoto(natiu.teEmissora(), AltaveusPlugin.webViva(), web != null, alCotxe);
        if (qui == QuiSona.Qui.WEB) {
            AltaveusPlugin.emetBoto(accio);
            return;
        }
        // El que tenia la web (posat des del mòbil): al cotxe, ara el fa sonar l'app.
        final Emissora deLaWeb = web != null ? web.emissora : null;
        final String idDeLaWeb = deLaWeb != null ? Cataleg.idMedia(Cataleg.RECENTS, deLaWeb.id) : null;
        switch (accio) {
            case "play":
                if (natiu.teEmissora()) {
                    arrencaNatiu();
                    natiu.play();
                } else if (deLaWeb != null) {
                    fesSonar(idDeLaWeb, deLaWeb, alCotxe);
                } else {
                    String id = CatalegDesat.llegeix(this, Cataleg::perReprendre);
                    if (id != null) tria(id, alCotxe);
                }
                break;
            case "pausa":
                natiu.pausa();
                // Si sonava la web (posada des del mòbil), que també calli.
                if (web != null && web.sona && AltaveusPlugin.webViva()) AltaveusPlugin.emetBoto("pausa");
                break;
            case "seguent":
            case "anterior": {
                String base = natiu.idMedia() != null ? natiu.idMedia() : idDeLaWeb;
                String id = CatalegDesat.llegeix(this, c -> c.veina(base, "seguent".equals(accio) ? 1 : -1, llavor));
                if (id != null) tria(id, alCotxe);
                break;
            }
            default:
                break;
        }
    }

    /** Han triat una emissora o un episodi del cotxe. */
    void tria(String idMedia, boolean alCotxe) {
        if (Cataleg.esDJ(idMedia)) {
            punxa(idMedia.substring(Cataleg.DJ.length() + 1), -1);
            return;
        }
        if (TOT_BARREJAT.equals(idMedia)) {
            llavor = SystemClock.elapsedRealtime() | 1;
            String llista = Cataleg.llistaDeMusica(Musica.TOTES);
            List<Emissora> l = CatalegDesat.llegeix(this, c -> c.enOrdre(llista, llavor));
            if (!l.isEmpty()) fesSonar(Cataleg.idMedia(llista, l.get(0).id), l.get(0), alCotxe);
            return;
        }
        Emissora e = troba(idMedia);
        if (e == null) {
            // Un episodi d'un canal que encara no s'ha llegit (el procés era mort).
            String canal = Cataleg.canalDeIdMedia(idMedia);
            if (canal != null) carregaCanal(canal, () -> {
                Emissora x = troba(idMedia);
                if (x != null) fesSonar(idMedia, x, alCotxe);
            });
            return;
        }
        fesSonar(idMedia, e, alCotxe);
    }

    private void fesSonar(String idMedia, Emissora e, boolean alCotxe) {
        if (e.esCanal() || destruit) return;
        // Les cançons, sempre aquí: són al telèfon, i així la llista segueix sola
        if (!e.esCanco() && !dj.actiu() && QuiSona.perTria(natiu.teEmissora(), AltaveusPlugin.webEntenCotxe(), alCotxe) == QuiSona.Qui.WEB) {
            AltaveusPlugin.emetTria(e);
            return;
        }
        // Una web d'abans (sense cotxe) podria estar sonant: que calli, que no sonin les dues.
        if (web != null && web.sona && AltaveusPlugin.webViva()) AltaveusPlugin.emetBoto("pausa");
        arrencaNatiu();
        natiu.toca(idMedia, e);
        dj.atura();
        CatalegDesat.canvia(this, c -> {
            boolean nova = c.haSonat(e);
            return c.posaDarrer(idMedia) | nova;
        });
    }

    /** El DJ, amb una de les llistes de quePunxar(). `dosi`: la intensitat, o -1 per deixar la que hi havia. */
    private void punxa(String que, int dosi) {
        if (destruit) return;
        Musica m = CatalegDesat.llegeix(this, Cataleg::musica);
        String llista = m.quePunxa(que);
        if (llista == null) return;
        if (web != null && web.sona && AltaveusPlugin.webViva()) AltaveusPlugin.emetBoto("pausa");
        arrencaNatiu();
        dj.comenca(llista, dosi, m.cancons(llista));
        if (natiu.teEmissora()) natiu.atura();
        CatalegDesat.canvia(this, c -> c.posaDarrer(Cataleg.idMedia(Cataleg.DJ, llista)));
    }

    private void commutaBarreja() {
        llavor = llavor == 0 ? SystemClock.elapsedRealtime() | 1 : 0;
        mostra();
    }

    /**
     * Si l'ordre que s'atén ara ve del cotxe (QuiSona.esCotxe). Només val dins
     * d'una crida de la sessió: és quan se sap qui l'ha enviada.
     */
    private boolean ordreDelCotxe() {
        String paquet = null;
        try {
            MediaSessionManager.RemoteUserInfo qui = sessio.getCurrentControllerInfo();
            if (qui != null) paquet = qui.getPackageName();
        } catch (RuntimeException e) {
            // Fora d'una crida: no se sap.
        }
        UiModeManager ui = (UiModeManager) getSystemService(UI_MODE_SERVICE);
        boolean modeCotxe = ui != null && ui.getCurrentModeType() == Configuration.UI_MODE_TYPE_CAR;
        return QuiSona.esCotxe(paquet, modeCotxe);
    }

    /** Que el servei quedi engegat encara que el cotxe es desconnecti. */
    private void arrencaNatiu() {
        Intent i = new Intent(this, ReproService.class).setAction(ACCIO_NATIU);
        try {
            ContextCompat.startForegroundService(this, i);
        } catch (RuntimeException e) {
            try {
                startService(i);
            } catch (RuntimeException e2) {
                // Lligat al cotxe, igualment sona.
            }
        }
    }

    /** El que es veu ara: el reproductor d'aquí si té emissora; si no, la web. */
    private Emissora actual() {
        if (dj.actiu()) return CatalegDesat.llegeix(this, c -> c.musica().canco(dj.canco()));
        if (natiu.teEmissora()) return natiu.emissora();
        return web != null ? web.emissora : null;
    }

    private static boolean teCor(Emissora e) {
        return e.tipus == Emissora.EMISSORA || (e.esCanco() && Musica.potSerPreferida(e.id));
    }

    private void commutaCor() {
        Emissora e = actual();
        if (e == null || !teCor(e)) return;
        if (AltaveusPlugin.webEntenCotxe()) {
            // La web la marca i ens torna la llista nova (connector, cotxe()).
            AltaveusPlugin.emetPreferida(e);
            return;
        }
        // Sense web: aquí, i quan torni la web ho aplicarà (cotxePendents).
        CatalegDesat.canvia(this, c -> c.commutaPreferida(e) != 0);
    }

    private void commutaDormir() {
        minutsDormir = Dormir.seguent(minutsDormir);
        principal.removeCallbacks(adormit);
        if (minutsDormir > 0) {
            fiDormir = SystemClock.elapsedRealtime() + minutsDormir * 60000L;
            principal.postDelayed(adormit, minutsDormir * 60000L);
        }
        mostra();
    }

    // ---------- Pintar: sessió (cotxe, bloqueig) i notificació ----------

    private static final long ACCIONS = PlaybackStateCompat.ACTION_PLAY | PlaybackStateCompat.ACTION_PAUSE
        | PlaybackStateCompat.ACTION_PLAY_PAUSE | PlaybackStateCompat.ACTION_STOP
        | PlaybackStateCompat.ACTION_SKIP_TO_NEXT | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS
        | PlaybackStateCompat.ACTION_PLAY_FROM_MEDIA_ID | PlaybackStateCompat.ACTION_PLAY_FROM_SEARCH
        | PlaybackStateCompat.ACTION_SKIP_TO_QUEUE_ITEM;

    private PlaybackStateCompat estatBuit() {
        return new PlaybackStateCompat.Builder()
            .setActions(ACCIONS)
            .setState(PlaybackStateCompat.STATE_NONE, PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN, 0f)
            .build();
    }

    private void mostra() {
        if (destruit) return;
        boolean punxa = dj.actiu(), manaNatiu = !punxa && natiu.teEmissora();
        EstatWeb w = web;
        if (!punxa && !manaNatiu && w == null) {
            buida();
            return;
        }
        Emissora e = actual();
        String titol, subtitol;
        boolean sona, remot = false;
        int estat;
        String idActual = null;
        boolean ambFinal = manaNatiu && e.teFinal();
        if (punxa) {
            titol = e == null ? getString(R.string.cotxe_dj) : e.nom;
            subtitol = dj.fallada() ? getString(R.string.cotxe_no_sona)
                : dj.preparant() ? getString(R.string.cotxe_preparant) : dj.linia().isEmpty() && e != null ? e.subtitol : dj.linia();
            logo = logoDe(e);
            sona = dj.vol();
            estat = dj.fallada() ? PlaybackStateCompat.STATE_ERROR : dj.preparant() ? PlaybackStateCompat.STATE_BUFFERING
                : dj.vol() ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED;
            idActual = Cataleg.idMedia(Cataleg.DJ, dj.llista());
        } else if (manaNatiu) {
            titol = e.nom;
            subtitol = natiu.fallada() ? getString(R.string.cotxe_no_sona)
                : natiu.carregant() ? getString(R.string.cotxe_connectant) : e.subtitol;
            logo = logoDe(e);
            sona = natiu.sona() || natiu.carregant();
            estat = natiu.carregant() ? PlaybackStateCompat.STATE_BUFFERING
                : natiu.sona() ? PlaybackStateCompat.STATE_PLAYING
                : natiu.fallada() ? PlaybackStateCompat.STATE_ERROR : PlaybackStateCompat.STATE_PAUSED;
            idActual = natiu.idMedia();
        } else {
            titol = w.titol;
            // La cançó que diu la web, si en sap; si no, el país o l'altaveu.
            subtitol = w.canco.isEmpty() ? w.subtitol : w.canco;
            logo = w.logo;
            sona = w.sona;
            remot = w.remot;
            estat = w.sona ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED;
            if (e != null) {
                // La web, amb el següent i l'anterior, recorre les preferides (o la graella).
                String llista = CatalegDesat.llegeix(this, c -> c.preferides().isEmpty()) ? Cataleg.EMISSORES : Cataleg.PREFERIDES;
                idActual = Cataleg.idMedia(llista, e.id);
            }
        }

        PlaybackStateCompat.Builder pb = new PlaybackStateCompat.Builder()
            .setActions((punxa ? ACCIONS & ~PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS : ACCIONS) | (ambFinal ? PlaybackStateCompat.ACTION_SEEK_TO : 0));
        if (ambFinal) {
            pb.setState(estat, natiu.posicio(), natiu.sona() ? 1f : 0f, SystemClock.elapsedRealtime());
        } else {
            pb.setState(estat, PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN, sona ? 1f : 0f);
        }
        if (estat == PlaybackStateCompat.STATE_ERROR) {
            pb.setErrorMessage(PlaybackStateCompat.ERROR_CODE_UNKNOWN_ERROR, getString(R.string.cotxe_no_sona));
        }
        if (punxa && dj.dosi() >= 0) {
            int[] noms = { R.string.cotxe_precis, R.string.cotxe_club, R.string.cotxe_festival };
            int[] icones = { R.drawable.ic_dosi_1, R.drawable.ic_dosi_2, R.drawable.ic_dosi_3 };
            pb.addCustomAction(new PlaybackStateCompat.CustomAction.Builder(ACCIO_DOSI, getString(noms[dj.dosi()]), icones[dj.dosi()]).build());
        }
        if (e != null && teCor(e)) {
            boolean fav = CatalegDesat.llegeix(this, c -> c.esPreferida(e.id));
            pb.addCustomAction(new PlaybackStateCompat.CustomAction.Builder(ACCIO_COR,
                getString(fav ? R.string.cotxe_cor_treu : R.string.cotxe_cor_posa), fav ? R.drawable.ic_cor_ple : R.drawable.ic_cor).build());
        }
        if (manaNatiu && e.esCanco()) {
            pb.addCustomAction(new PlaybackStateCompat.CustomAction.Builder(ACCIO_BARREJA, getString(llavor == 0 ? R.string.cotxe_barreja : R.string.cotxe_en_ordre),
                llavor == 0 ? R.drawable.ic_barreja : R.drawable.ic_barreja_posada).build());
        } else if (ambFinal) {
            pb.addCustomAction(new PlaybackStateCompat.CustomAction.Builder(ACCIO_ENRERE, getString(R.string.cotxe_enrere), R.drawable.ic_enrere).build());
            pb.addCustomAction(new PlaybackStateCompat.CustomAction.Builder(ACCIO_ENDAVANT, getString(R.string.cotxe_endavant), R.drawable.ic_endavant).build());
        }
        String dormir = minutsDormir > 0
            ? getString(R.string.cotxe_dormir_min, Math.max(1, (int) Math.ceil((fiDormir - SystemClock.elapsedRealtime()) / 60000.0)))
            : getString(R.string.cotxe_dormir);
        pb.addCustomAction(new PlaybackStateCompat.CustomAction.Builder(ACCIO_DORMIR, dormir, R.drawable.ic_dormir).build());
        posaCua(idActual);
        int posCua = idActual == null ? -1 : cua.indexOf(idActual);
        if (posCua >= 0) pb.setActiveQueueItemId(posCua);
        sessio.setPlaybackState(pb.build());

        Bitmap art = logo.equals(logoCarregat) ? bitmap : null;
        // Al cotxe i a la pantalla de bloqueig, el logo dins del disc de l'app.
        boolean esperaLogo = esImatge(logo) && !logo.equals(logoCarregat);
        Bitmap caratula = caratula(art, e != null ? e.nom : titol, esperaLogo);
        MediaMetadataCompat.Builder md = new MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, idActual == null ? "" : idActual)
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, titol)
            .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_TITLE, titol)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, subtitol)
            .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_SUBTITLE, subtitol);
        Uri logoUri = LogosProvider.uri(e);
        if (logoUri != null) {
            md.putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_ICON_URI, logoUri.toString());
            md.putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, logoUri.toString());
        }
        if (caratula != null) md.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, caratula);
        if (ambFinal && natiu.durada() > 0) md.putLong(MediaMetadataCompat.METADATA_KEY_DURATION, natiu.durada());
        sessio.setMetadata(md.build());

        NotificationCompat.Builder n = new NotificationCompat.Builder(this, CANAL)
            .setSmallIcon(R.drawable.ic_stat_radio)
            .setContentTitle(titol)
            .setContentText(subtitol)
            .setLargeIcon(art)
            .setContentIntent(obreApp())
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setOngoing(true)
            .addAction(R.drawable.ic_anterior, getString(R.string.accio_anterior), botoNotificacio("anterior"))
            .addAction(sona ? R.drawable.ic_pausa : R.drawable.ic_play,
                getString(sona ? R.string.accio_pausa : R.string.accio_play), botoNotificacio(sona ? "pausa" : "play"))
            .addAction(R.drawable.ic_seguent, getString(R.string.accio_seguent), botoNotificacio("seguent"))
            .addAction(R.drawable.ic_tanca, getString(R.string.accio_tanca), botoNotificacio(Boto.TANCA))
            .setStyle(new androidx.media.app.NotificationCompat.MediaStyle()
                .setMediaSession(sessio.getSessionToken())
                .setShowActionsInCompactView(0, 1, 2));
        Notification notificacio = n.build();

        // En primer pla també en pausa: així tornar a fer play des de la
        // pantalla de bloqueig no topa amb les restriccions d'Android 12+.
        int tipus = Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK : 0;
        try {
            ServiceCompat.startForeground(this, ID_NOTIFICACIO, notificacio, tipus);
        } catch (RuntimeException ex) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            nm.notify(ID_NOTIFICACIO, notificacio);
        }

        principal.removeCallbacks(tancaPerPausa);
        if (sona && !remot) {
            // So en aquest mòbil: que ni la CPU ni la WiFi s'adormin.
            wake.acquire(6 * 60 * 60 * 1000L);
            wifi.acquire();
        } else {
            // Amb un altaveu, el so no passa pel mòbil: res a mantenir despert.
            allibera();
        }
        if (!sona) principal.postDelayed(tancaPerPausa, PAUSA_MAXIMA_MS);
        carregaLogo();
    }

    /** D'una cançó, la portada que pinta LogosProvider (la del fitxer, o la de la xarxa); de la resta, el logo. */
    private static String logoDe(Emissora e) {
        if (e == null) return "";
        return e.esCanco() ? String.valueOf(LogosProvider.uri(e)) : e.logo;
    }

    private static boolean esImatge(String url) {
        return url.startsWith("http") || url.startsWith("content:");
    }

    /** El disc de la caràtula, pintat un sol cop per logo i nom. Mentre el logo baixa, res. */
    private Bitmap caratula(Bitmap art, String nom, boolean esperaLogo) {
        if (art == null && esperaLogo) return null;
        String clau = System.identityHashCode(art) + "|" + nom;
        if (!clau.equals(clauCaratula)) {
            // La d'una cançó ja ve feta de LogosProvider
            caratulaFeta = art != null && logo.startsWith("content:") ? art : PintaDisc.pinta(art, nom, 320);
            clauCaratula = clau;
        }
        return caratulaFeta;
    }

    /** Res a mostrar: fora la notificació. Si el cotxe hi és connectat, el servei hi continua. */
    private void buida() {
        principal.removeCallbacks(tancaPerPausa);
        sessio.setPlaybackState(estatBuit());
        allibera();
        tanca();
        AltaveusPlugin.serveiAturat();
    }

    /** La llista d'on surt el que sona, perquè el cotxe la mostri com a cua. */
    private void posaCua(String idActual) {
        int barra = idActual == null ? -1 : idActual.indexOf('/');
        List<String> ids = new ArrayList<>();
        List<Emissora> seves = new ArrayList<>();
        if (barra > 0) {
            String llista = idActual.substring(0, barra);
            List<Emissora> l = CatalegDesat.llegeix(this, c -> c.enOrdre(llista, llavor));
            if (l != null) {
                for (Emissora e : l) {
                    if (e.esCanal()) continue;
                    seves.add(e);
                    ids.add(Cataleg.idMedia(llista, e.id));
                }
            }
            if (Cataleg.musicaDeLlista(llista) != null && ids.size() > MAX_CUA) {
                // Mentre la que sona hi sigui, la cua no es mou: només es torna a fer quan se'n surt
                if (cua.size() == MAX_CUA && cua.indexOf(idActual) >= 0 && ids.containsAll(cua)
                    && ids.indexOf(cua.get(MAX_CUA - 1)) - ids.indexOf(cua.get(0)) == MAX_CUA - 1) return;
                int des = Math.max(0, Math.min(ids.indexOf(idActual), ids.size() - MAX_CUA));
                ids = new ArrayList<>(ids.subList(des, des + MAX_CUA));
                seves = seves.subList(des, des + MAX_CUA);
            }
        }
        if (ids.equals(cua)) return;
        cua = ids;
        List<MediaSessionCompat.QueueItem> items = new ArrayList<>();
        for (int i = 0; i < ids.size(); i++) items.add(new MediaSessionCompat.QueueItem(element(ids.get(i), seves.get(i)).getDescription(), i));
        sessio.setQueue(items.isEmpty() ? null : items);
    }

    private void allibera() {
        if (wake != null && wake.isHeld()) wake.release();
        if (wifi != null && wifi.isHeld()) wifi.release();
    }

    private void carregaLogo() {
        final String url = logo;
        if (url.isEmpty() || url.equals(logoCarregat) || url.equals(logoDemanat) || !esImatge(url)) return;
        logoDemanat = url;
        imatges.execute(() -> {
            Bitmap b = url.startsWith("content:") ? obreImatge(Uri.parse(url)) : baixaImatge(url);
            principal.post(() -> {
                // El logotip pot arribar quan el servei ja s'ha tancat.
                if (destruit || !url.equals(logo)) return;
                logoCarregat = url;
                bitmap = b;
                if (b != null) mostra();
            });
        });
    }

    private Bitmap obreImatge(Uri u) {
        try (InputStream in = getContentResolver().openInputStream(u)) {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inSampleSize = 2;                        // de 512 a 256: és per a la notificació i el bloqueig
            return BitmapFactory.decodeStream(in, null, o);
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    private static Bitmap baixaImatge(String url) {
        byte[] dades = baixa(url, 4 * 1024 * 1024);
        if (dades == null) return null;
        try {
            BitmapFactory.Options mida = new BitmapFactory.Options();
            mida.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(dades, 0, dades.length, mida);
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inSampleSize = 1;
            while (Math.max(mida.outWidth, mida.outHeight) / (o.inSampleSize * 2) >= 256) o.inSampleSize *= 2;
            return BitmapFactory.decodeByteArray(dades, 0, dades.length, o);
        } catch (RuntimeException e) {
            return null;
        }
    }

    private PendingIntent obreApp() {
        Intent i = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(this, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private PendingIntent botoNotificacio(String accio) {
        Intent i = new Intent(this, Boto.class).setAction("cat.mrdonut.radio.BOTO." + accio).putExtra(Boto.ACCIO, accio);
        return PendingIntent.getBroadcast(this, accio.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Els botons de la notificació: van a qui mana (la web o el reproductor d'aquí). */
    public static class Boto extends BroadcastReceiver {
        static final String ACCIO = "accio";
        static final String TANCA = "tanca";

        @Override
        public void onReceive(Context context, Intent intent) {
            String accio = intent.getStringExtra(ACCIO);
            ReproService s = instancia;
            if (TANCA.equals(accio)) {
                AltaveusPlugin.emetBoto("pausa");
                if (s != null) {
                    s.web = null;
                    s.natiu.atura();
                    s.dj.atura();
                    s.buida();
                } else {
                    context.stopService(new Intent(context, ReproService.class));
                }
                AltaveusPlugin.serveiAturat();
                return;
            }
            if (s != null) s.boto(accio);
            else AltaveusPlugin.emetBoto(accio);
        }
    }
}
