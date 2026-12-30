package cat.mrdonut.radio;

import android.annotation.SuppressLint;
import android.content.Context;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.net.Uri;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.Process;
import android.os.SystemClock;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebMessagePortCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.getcapacitor.CapConfig;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * El DJ al cotxe. El motor és el de sempre, el de la web, però en una pàgina sense pantalla
 * (cotxe.html) que obre el servei: així punxa amb l'app tancada i el mòbil bloquejat.
 *
 * El so no surt per la WebView. Per cable, Android Auto no se l'emporta (vegeu QuiSona), i per
 * això la pàgina ens el dona a trossos i el fa sonar un AudioTrack d'aquí, com el de qualsevol
 * reproductor. La cua hi posa mig segon de marge: al cotxe no es nota, i cap encallada no se sent.
 */
final class DJCotxe {

    interface Escolta {
        void canvi();
    }

    private static final String PAGINA = "cotxe.html";
    private static final String BASE = "https://mr-d0nut.github.io/radio/";
    private static final long ESPERA_PAGINA_MS = 40000, ENTRE_CAIGUDES_MS = 60000;
    private static final int CANALS = 2;

    private final Context ctx;
    private final Escolta escolta;
    private final Handler principal = new Handler(Looper.getMainLooper());
    private final FocusAudio focus;

    private WebView web;
    private WebMessagePortCompat port;
    private HandlerThread fil;
    private volatile Sortida sortida;
    /** La pàgina ja ha contestat; abans, les ordres s'esperen a `pendent`. */
    private boolean aPunt = false;
    private JSONObject pendent;
    private long caiguda = -ENTRE_CAIGUDES_MS;

    /** Què punxa: l'id de la llista (Musica.perPunxar), o null si no hi ha DJ. */
    private String llista;
    private List<Emissora> cancons = new ArrayList<>();
    /** Ha de sonar (o ha de començar); i el que diu la pàgina. */
    private boolean vol = false, sona = false, fallada = false;
    private String id = "", linia = "";
    private int dosi = -1;

    private final Runnable noRespon = () -> falla();

    DJCotxe(Context ctx, Escolta escolta) {
        this.ctx = ctx;
        this.escolta = escolta;
        focus = new FocusAudio(ctx, new FocusAudio.Qui() {
            @Override
            public boolean anava() {
                return vol;
            }

            @Override
            public void pausa() {
                DJCotxe.this.pausa();
            }

            @Override
            public void play() {
                DJCotxe.this.play();
            }
        });
    }

    boolean actiu() {
        return llista != null;
    }

    String llista() {
        return llista;
    }

    /** Sona o s'està preparant: el que ensenya el botó de pausa. */
    boolean vol() {
        return vol;
    }

    boolean preparant() {
        return vol && !sona;
    }

    boolean fallada() {
        return fallada;
    }

    /** La cançó que porta la mescla, o "". */
    String canco() {
        return id;
    }

    /** El que diu la pàgina sota del títol: qui canta, o com s'està mesclant. */
    String linia() {
        return linia;
    }

    /** 0, 1 o 2; -1 mentre la pàgina no ho ha dit. */
    int dosi() {
        return dosi;
    }

    /** Punxa aquesta llista. `dosi`: la intensitat, o -1 per deixar la que hi havia. Si ja punxava, hi va mesclant. */
    void comenca(String llista, int dosi, List<Emissora> cancons) {
        this.llista = llista;
        this.cancons = cancons;
        if (dosi >= 0) this.dosi = dosi;
        fallada = false;
        focus.oblidaTorna();
        if (!focus.demana()) {
            vol = false;
            escolta.canvi();
            return;
        }
        vol = true;
        obreSortida();
        JSONObject o = ordre("comenca");
        try {
            // Tota la Biblioteca no és una tria: AUTO hi busca el que es balla
            o.put("tot", Musica.TOTES.equals(llista));
            JSONArray a = new JSONArray();
            for (Emissora e : cancons) {
                a.put(new JSONObject().put("id", e.id).put("titol", e.subtitol.isEmpty() ? e.nom : e.subtitol + " - " + e.nom).put("url", e.url));
            }
            o.put("cancons", a);
            if (dosi >= 0) o.put("dosi", dosi);
        } catch (JSONException e) {
            // Textos i nombres: sempre hi caben
        }
        envia(o);
        escolta.canvi();
    }

    void play() {
        if (!actiu()) return;
        if (web == null || fallada) {
            comenca(llista, dosi, cancons);
            return;
        }
        if (!focus.demana()) return;
        vol = true;
        obreSortida();
        envia(ordre("segueix"));
        escolta.canvi();
    }

    void pausa() {
        if (!actiu() || !vol) return;
        vol = sona = false;
        // Encara s'obria la pàgina: que no comenci quan hi sigui
        if (!aPunt) tancaPagina(); else envia(ordre("calla"));
        tancaSortida();
        escolta.canvi();
    }

    /** Que mescli ja la que ve. */
    void mescla() {
        if (!actiu()) return;
        if (!vol) play(); else if (sona) envia(ordre("seguent"));
    }

    void canviaDosi() {
        if (!actiu() || !aPunt) return;
        dosi = (Math.max(0, dosi) + 1) % 3;
        JSONObject o = ordre("dosi");
        try {
            o.put("dosi", dosi);
        } catch (JSONException e) {
            // Un nombre: hi cap
        }
        envia(o);
        escolta.canvi();
    }

    /** Ja no hi ha DJ: ni so, ni pàgina, ni la memòria de les cançons obertes. */
    void atura() {
        if (!actiu()) return;
        llista = null;
        vol = sona = fallada = false;
        id = linia = "";
        cancons = new ArrayList<>();
        tancaSortida();
        tancaPagina();
        focus.deixa();
        escolta.canvi();
    }

    void allibera() {
        atura();
        principal.removeCallbacksAndMessages(null);
    }

    private void falla() {
        vol = sona = false;
        fallada = true;
        tancaSortida();
        tancaPagina();
        escolta.canvi();
    }

    // ---------- La pàgina ----------

    private static JSONObject ordre(String fes) {
        JSONObject o = new JSONObject();
        try {
            o.put("fes", fes);
        } catch (JSONException e) {
            // Un text: hi cap
        }
        return o;
    }

    private void envia(JSONObject o) {
        if (web == null && !obrePagina()) {
            principal.post(noRespon);
            return;
        }
        if (!aPunt) {
            // Dues ordres abans d'hora: només compta l'última que diu què s'ha de punxar
            if (pendent == null || "comenca".equals(o.optString("fes"))) pendent = o;
            return;
        }
        try {
            port.postMessage(new WebMessageCompat(o.toString()));
        } catch (RuntimeException e) {
            // La pàgina acaba de caure: onRenderProcessGone ja ho recull
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private boolean obrePagina() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER)
                || !WebViewFeature.isFeatureSupported(WebViewFeature.CREATE_WEB_MESSAGE_CHANNEL)
                || !WebViewFeature.isFeatureSupported(WebViewFeature.POST_WEB_MESSAGE)) return false;
        String servidor = CapConfig.loadDefault(ctx).getServerUrl();
        final String base = servidor == null ? BASE : servidor.endsWith("/") ? servidor : servidor + "/";
        final String host = Uri.parse(base).getHost();
        aPunt = false;
        try {
            web = new WebView(ctx);
        } catch (RuntimeException e) {
            web = null;                                // el sistema està actualitzant la WebView
            return false;
        }
        final WebView meva = web;
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);  // aquí no hi ha cap dit que toqui la pàgina
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                return ClientRadio.respon(ctx, host, req);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                return true;                           // d'aquesta pàgina no se'n surt
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                if (v == web && !aPunt && url != null && url.startsWith(base)) obrePort(Uri.parse(base));
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                Tancament.apunta(ctx, detail.didCrash() ? Tancament.ERROR : Tancament.MEMORIA, "Ha caigut la pàgina del DJ del cotxe");
                if (v == web) haCaigut();
                return true;                           // sense això, Android tancaria l'app sencera
            }
        });
        principal.postDelayed(noRespon, ESPERA_PAGINA_MS);
        meva.loadUrl(base + PAGINA);
        return true;
    }

    /** Un cop, es torna a obrir i segueix punxant. Si torna a caure de seguida, no. */
    private void haCaigut() {
        long ara = SystemClock.elapsedRealtime();
        boolean altre = vol && ara - caiguda > ENTRE_CAIGUDES_MS;
        caiguda = ara;
        tancaPagina();
        if (altre) {
            sona = false;
            comenca(llista, dosi, cancons);
        } else if (actiu()) {
            falla();
        }
    }

    private void obrePort(Uri origen) {
        tancaPort();
        fil = new HandlerThread("cotxe-dj", Process.THREAD_PRIORITY_AUDIO);
        fil.start();
        final WebView meva = web;
        WebMessagePortCompat[] p = WebViewCompat.createWebMessageChannel(web);
        port = p[0];
        port.setWebMessageCallback(new Handler(fil.getLooper()), new WebMessagePortCompat.WebMessageCallbackCompat() {
            @Override
            public void onMessage(@NonNull WebMessagePortCompat de, @Nullable WebMessageCompat m) {
                if (m == null) return;
                if (m.getType() == WebMessageCompat.TYPE_ARRAY_BUFFER) {
                    Sortida s = sortida;
                    if (s != null) s.cua.posa(m.getArrayBuffer(), 0);
                    return;
                }
                final String text = m.getData();
                principal.post(() -> {
                    if (web == meva) diu(text);
                });
            }
        });
        WebViewCompat.postWebMessage(web, new WebMessageCompat("cotxe", new WebMessagePortCompat[] { p[1] }),
            Uri.parse(origen.getScheme() + "://" + origen.getEncodedAuthority()));
    }

    /** El que explica la pàgina: { punt } en obrir-se, i després { id, linia, sona, dosi, error }. */
    private void diu(String text) {
        JSONObject o;
        try {
            o = new JSONObject(text);
        } catch (JSONException | NullPointerException e) {
            return;
        }
        if (o.optBoolean("punt")) {
            principal.removeCallbacks(noRespon);
            aPunt = true;
            JSONObject x = pendent;
            pendent = null;
            if (x != null) envia(x);
            return;
        }
        if (o.optBoolean("error")) {
            if (vol) falla();
            return;
        }
        if (!actiu()) return;
        id = o.optString("id", id);
        linia = o.optString("linia", linia);
        dosi = o.optInt("dosi", dosi);
        sona = vol && o.optBoolean("sona");
        if (vol) obreSortida();                        // si Android havia tallat la d'abans
        escolta.canvi();
    }

    private void tancaPort() {
        if (port != null) {
            try {
                port.close();
            } catch (RuntimeException e) {
                // La pàgina ja no hi era
            }
            port = null;
        }
        if (fil != null) {
            fil.quitSafely();
            fil = null;
        }
    }

    private void tancaPagina() {
        principal.removeCallbacks(noRespon);
        tancaPort();
        aPunt = false;
        pendent = null;
        WebView w = web;
        web = null;
        if (w != null) w.destroy();
    }

    // ---------- El so ----------

    private void obreSortida() {
        if (sortida != null && !sortida.trencada) return;
        tancaSortida();
        try {
            Sortida s = new Sortida();
            s.start();
            sortida = s;
        } catch (RuntimeException e) {
            // Sense sortida de so no hi ha DJ: es veu que no sona
        }
    }

    private void tancaSortida() {
        Sortida s = sortida;
        sortida = null;
        if (s != null) s.viu = false;
    }

    /** Buida la cua cap a l'altaveu que toqui, al ritme que marca ell. */
    private static final class Sortida extends Thread {
        /** La freqüència de la pàgina (cotxe.html). */
        static final int HZ = 48000;
        final CuaAudio cua = new CuaAudio(HZ / 2, CANALS);
        volatile boolean viu = true, trencada = false;
        private final AudioTrack pista;

        Sortida() {
            super("cotxe-so");
            AudioFormat f = new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(HZ)
                .setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).build();
            int minim = AudioTrack.getMinBufferSize(HZ, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT);
            pista = new AudioTrack.Builder().setAudioAttributes(FocusAudio.atributs()).setAudioFormat(f)
                .setTransferMode(AudioTrack.MODE_STREAM).setBufferSizeInBytes(Math.max(minim, HZ / 10 * CANALS * 2)).build();
        }

        @Override
        public void run() {
            Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);
            short[] bloc = new short[HZ / 100 * CANALS];                 // 10 ms
            try {
                pista.play();
                while (viu) {
                    cua.treu(bloc);
                    if (pista.write(bloc, 0, bloc.length, AudioTrack.WRITE_BLOCKING) < 0) {
                        trencada = true;
                        break;
                    }
                }
                pista.pause();
                pista.flush();
            } catch (IllegalStateException e) {
                trencada = true;
            }
            pista.release();
        }
    }
}
