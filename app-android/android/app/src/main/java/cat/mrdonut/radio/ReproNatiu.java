package cat.mrdonut.radio;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.os.PowerManager;

import java.io.File;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * El reproductor de l'app, per quan la web no hi és: el cotxe pot fer sonar
 * una emissora, un episodi o una cançó amb l'app tancada. MediaPlayer de tota la vida:
 * MP3, AAC i HLS. Si una font falla o el directe cau, prova la següent.
 */
final class ReproNatiu {

    interface Escolta {
        /** Ha canviat l'estat: cal tornar a pintar la sessió i la notificació. */
        void canvi();
        /** S'ha acabat una cançó: ve la següent. */
        void acabada();
    }

    private static final String UA = "Mozilla/5.0 (Linux; Android) Radio";
    private static final long ESPERA_REINTENT_MS = 1500;
    /** Una font que no és cap adreça: el fitxer de la cançó (Cancons). */
    private static final String CANCO = "canco:";

    private final Context ctx;
    private final Escolta escolta;
    private final Handler principal = new Handler(Looper.getMainLooper());
    private final FocusAudio focus;
    private final SharedPreferences posicions;

    private MediaPlayer mp;
    private Emissora emissora;
    private String idMedia;
    private Intents intents;
    private boolean sona = false, carregant = false, fallada = false;
    /** Per on anava la cançó que hi ha. Dels episodis es recorda per sempre; de les cançons, només mentre hi són. */
    private long posCanco = 0;

    private final Runnable desaPosicio = new Runnable() {
        @Override
        public void run() {
            guardaPosicio();
            if (sona) principal.postDelayed(this, 10000);
        }
    };

    ReproNatiu(Context ctx, Escolta escolta) {
        this.ctx = ctx;
        this.escolta = escolta;
        focus = new FocusAudio(ctx, new FocusAudio.Qui() {
            @Override
            public boolean anava() {
                return sona || carregant;
            }

            @Override
            public void pausa() {
                ReproNatiu.this.pausa();
            }

            @Override
            public void play() {
                ReproNatiu.this.play();
            }
        });
        posicions = ctx.getSharedPreferences("cotxePosicions", Context.MODE_PRIVATE);
    }

    Emissora emissora() {
        return emissora;
    }

    String idMedia() {
        return idMedia;
    }

    boolean teEmissora() {
        return emissora != null;
    }

    boolean sona() {
        return sona;
    }

    boolean carregant() {
        return carregant;
    }

    boolean fallada() {
        return fallada;
    }

    /** Fa sonar aquesta, deixant el que hi hagués. */
    void toca(String idMedia, Emissora e) {
        guardaPosicio();
        this.emissora = e;
        this.idMedia = idMedia;
        posCanco = 0;
        focus.oblidaTorna();
        play();
    }

    /** Torna a sonar el que hi havia (el directe, de nou; l'episodi, per on anava). */
    void play() {
        if (emissora == null) return;
        if (!focus.demana()) {
            fallada = false;
            escolta.canvi();
            return;
        }
        intents = new Intents(fonts(emissora), 2);
        fallada = false;
        obre(intents.seguent());
    }

    /** Per on pot sonar: el fitxer baixat, primer. */
    private List<String> fonts(Emissora e) {
        List<String> f = new ArrayList<>();
        if (e.esCanco()) {
            f.add(CANCO);
            return f;
        }
        if (!e.baixada.isEmpty()) {
            File local = new File(BaixadesPlugin.carpeta(ctx), e.baixada);
            if (local.isFile()) f.add("file:" + local.getAbsolutePath());
        }
        f.addAll(e.fonts);
        return f;
    }

    /** Una font i prou. Al directe, fer pausa i tornar vol dir tornar a connectar. */
    void pausa() {
        guardaPosicio();
        alliberaReproductor();
        sona = false;
        carregant = false;
        escolta.canvi();
    }

    /** Ja no hi ha res: ni so ni emissora. */
    void atura() {
        pausa();
        emissora = null;
        idMedia = null;
        fallada = false;
        focus.deixa();
        escolta.canvi();
    }

    long posicio() {
        if (mp != null && sona) {
            try {
                return mp.getCurrentPosition();
            } catch (IllegalStateException e) {
                return 0;
            }
        }
        if (emissora != null && emissora.esCanco()) return posCanco;
        return emissora != null && emissora.esEpisodi() ? posicions.getLong(emissora.url, 0) : 0;
    }

    long durada() {
        if (mp != null && sona && emissora != null && emissora.teFinal()) {
            try {
                int d = mp.getDuration();
                return d > 0 ? d : 0;
            } catch (IllegalStateException e) {
                return 0;
            }
        }
        return 0;
    }

    /** Els episodis i les cançons: el directe no té on anar. */
    void salta(long ms) {
        if (emissora == null || !emissora.teFinal()) return;
        long desti = Math.max(0, ms);
        long d = durada();
        if (d > 0) desti = Math.min(desti, d - 1000);
        if (mp != null && sona) {
            try {
                mp.seekTo((int) desti);
            } catch (IllegalStateException e) {
                // Encara no a punt.
            }
        }
        if (emissora.esCanco()) posCanco = desti;
        else posicions.edit().putLong(emissora.url, desti).apply();
        escolta.canvi();
    }

    void allibera() {
        atura();
        principal.removeCallbacksAndMessages(null);
    }

    private void obre(String font) {
        alliberaReproductor();
        if (font == null) {
            sona = false;
            carregant = false;
            fallada = true;
            escolta.canvi();
            return;
        }
        carregant = true;
        sona = false;
        escolta.canvi();
        final MediaPlayer p = new MediaPlayer();
        mp = p;
        try {
            p.setAudioAttributes(FocusAudio.atributs());
            p.setWakeMode(ctx, PowerManager.PARTIAL_WAKE_LOCK);
            if (font.equals(CANCO)) {
                try (ParcelFileDescriptor f = Cancons.obre(ctx, emissora)) {
                    p.setDataSource(f.getFileDescriptor());
                }
            } else if (font.startsWith("file:")) {
                p.setDataSource(font.substring(5));
            } else {
                Map<String, String> capcaleres = new HashMap<>();
                capcaleres.put("User-Agent", UA);
                p.setDataSource(ctx, Uri.parse(font), capcaleres);
            }
            p.setOnPreparedListener(x -> {
                if (mp != p) return;
                long on = posicio();                  // encara no sona: per on anava
                if (on > 0) p.seekTo((int) on);
                p.start();
                carregant = false;
                sona = true;
                intents.haSonat();
                principal.removeCallbacks(desaPosicio);
                principal.postDelayed(desaPosicio, 10000);
                escolta.canvi();
            });
            p.setOnErrorListener((x, what, extra) -> {
                if (mp == p) reintenta();
                return true;
            });
            p.setOnCompletionListener(x -> {
                if (mp != p) return;
                if (emissora != null && emissora.esCanco()) {
                    posCanco = 0;
                    alliberaReproductor();
                    sona = false;
                    escolta.acabada();
                } else if (emissora != null && emissora.esEpisodi()) {
                    // S'ha acabat l'episodi: la propera vegada, des del principi.
                    posicions.edit().remove(emissora.url).apply();
                    alliberaReproductor();
                    sona = false;
                    escolta.canvi();
                } else {
                    // Un directe no s'acaba: ha caigut la connexió.
                    reintenta();
                }
            });
            p.prepareAsync();
        } catch (Exception e) {
            reintenta();
        }
    }

    private void reintenta() {
        alliberaReproductor();
        carregant = true;
        sona = false;
        escolta.canvi();
        principal.postDelayed(() -> {
            if (carregant && mp == null && intents != null) obre(intents.seguent());
        }, ESPERA_REINTENT_MS);
    }

    private void guardaPosicio() {
        if (emissora == null || !emissora.teFinal() || mp == null || !sona) return;
        try {
            if (emissora.esCanco()) posCanco = mp.getCurrentPosition();
            else posicions.edit().putLong(emissora.url, mp.getCurrentPosition()).apply();
        } catch (IllegalStateException e) {
            // Sense posició encara.
        }
    }

    private void alliberaReproductor() {
        principal.removeCallbacks(desaPosicio);
        MediaPlayer p = mp;
        mp = null;
        if (p == null) return;
        try {
            p.reset();
        } catch (Exception e) {
            // Igualment es deixa.
        }
        p.release();
    }
}
