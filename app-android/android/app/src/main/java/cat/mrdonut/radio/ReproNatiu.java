package cat.mrdonut.radio;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;

import androidx.core.content.ContextCompat;

import java.io.File;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * El reproductor de l'app, per quan la web no hi és: el cotxe pot fer sonar
 * una emissora o un episodi amb l'app tancada. MediaPlayer de tota la vida:
 * MP3, AAC i HLS. Si una font falla o el directe cau, prova la següent.
 */
final class ReproNatiu {

    interface Escolta {
        /** Ha canviat l'estat: cal tornar a pintar la sessió i la notificació. */
        void canvi();
    }

    private static final String UA = "Mozilla/5.0 (Linux; Android) Radio";
    private static final long ESPERA_REINTENT_MS = 1500;

    private final Context ctx;
    private final Escolta escolta;
    private final Handler principal = new Handler(Looper.getMainLooper());
    private final AudioManager audio;
    private final AudioFocusRequest focus;
    private final SharedPreferences posicions;

    private MediaPlayer mp;
    private Emissora emissora;
    private String idMedia;
    private Intents intents;
    private boolean sona = false, carregant = false, fallada = false;
    /** S'ha aturat per una trucada (pèrdua de focus temporal): torna sol. */
    private boolean tornaAlFocus = false;
    private boolean sorollRegistrat = false;

    private final AudioManager.OnAudioFocusChangeListener canviFocus = canvi -> {
        if (canvi == AudioManager.AUDIOFOCUS_LOSS) {
            tornaAlFocus = false;
            pausa();
        } else if (canvi == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            boolean anava = sona || carregant;
            pausa();
            tornaAlFocus = anava;
        } else if (canvi == AudioManager.AUDIOFOCUS_GAIN && tornaAlFocus) {
            tornaAlFocus = false;
            play();
        }
    };

    /** Desconnectar els auriculars o el cotxe: que no surti pel altaveu del mòbil. */
    private final BroadcastReceiver soroll = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(i.getAction())) pausa();
        }
    };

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
        audio = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(atributs())
            .setOnAudioFocusChangeListener(canviFocus, principal)
            .build();
        posicions = ctx.getSharedPreferences("cotxePosicions", Context.MODE_PRIVATE);
    }

    private static AudioAttributes atributs() {
        return new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build();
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
        tornaAlFocus = false;
        play();
    }

    /** Torna a sonar el que hi havia (el directe, de nou; l'episodi, per on anava). */
    void play() {
        if (emissora == null) return;
        if (audio.requestAudioFocus(focus) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
            fallada = false;
            escolta.canvi();
            return;
        }
        if (!sorollRegistrat) {
            ContextCompat.registerReceiver(ctx, soroll, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
                ContextCompat.RECEIVER_NOT_EXPORTED);
            sorollRegistrat = true;
        }
        intents = new Intents(fonts(emissora), 2);
        fallada = false;
        obre(intents.seguent());
    }

    /** Per on pot sonar: el fitxer baixat, primer. */
    private List<String> fonts(Emissora e) {
        List<String> f = new ArrayList<>();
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
        audio.abandonAudioFocusRequest(focus);
        if (sorollRegistrat) {
            try {
                ctx.unregisterReceiver(soroll);
            } catch (IllegalArgumentException e) {
                // Ja no hi era.
            }
            sorollRegistrat = false;
        }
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
        return emissora != null && emissora.esEpisodi() ? posicions.getLong(emissora.url, 0) : 0;
    }

    long durada() {
        if (mp != null && sona && emissora != null && emissora.esEpisodi()) {
            try {
                int d = mp.getDuration();
                return d > 0 ? d : 0;
            } catch (IllegalStateException e) {
                return 0;
            }
        }
        return 0;
    }

    /** Només els episodis: el directe no té on anar. */
    void salta(long ms) {
        if (emissora == null || !emissora.esEpisodi()) return;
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
        posicions.edit().putLong(emissora.url, desti).apply();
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
            p.setAudioAttributes(atributs());
            p.setWakeMode(ctx, PowerManager.PARTIAL_WAKE_LOCK);
            if (font.startsWith("file:")) {
                p.setDataSource(font.substring(5));
            } else {
                Map<String, String> capcaleres = new HashMap<>();
                capcaleres.put("User-Agent", UA);
                p.setDataSource(ctx, Uri.parse(font), capcaleres);
            }
            p.setOnPreparedListener(x -> {
                if (mp != p) return;
                if (emissora != null && emissora.esEpisodi()) {
                    long on = posicions.getLong(emissora.url, 0);
                    if (on > 0) p.seekTo((int) on);
                }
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
                if (emissora != null && emissora.esEpisodi()) {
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
        if (emissora == null || !emissora.esEpisodi() || mp == null || !sona) return;
        try {
            posicions.edit().putLong(emissora.url, mp.getCurrentPosition()).apply();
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
