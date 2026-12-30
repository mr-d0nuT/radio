package cat.mrdonut.radio;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;

import androidx.core.content.ContextCompat;

/**
 * El torn per sonar: es demana al sistema (i és el que fa que Android Auto porti el so al
 * cotxe), es deixa si entra una trucada i es recupera quan s'acaba. Si es desconnecten els
 * auriculars o el cotxe, pausa: que no surti per l'altaveu del mòbil.
 */
final class FocusAudio {

    interface Qui {
        /** Sona, o està a punt de fer-ho. */
        boolean anava();
        void pausa();
        void play();
    }

    private final Context ctx;
    private final Qui qui;
    private final AudioManager audio;
    private final AudioFocusRequest focus;
    /** S'ha aturat per una trucada (pèrdua de focus temporal): torna sol. */
    private boolean torna = false;
    private boolean sorollRegistrat = false;

    private final BroadcastReceiver soroll = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(i.getAction())) FocusAudio.this.qui.pausa();
        }
    };

    FocusAudio(Context ctx, Qui qui) {
        this.ctx = ctx;
        this.qui = qui;
        audio = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(atributs())
            .setOnAudioFocusChangeListener(this::canvi, new Handler(Looper.getMainLooper()))
            .build();
    }

    static AudioAttributes atributs() {
        return new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build();
    }

    private void canvi(int canvi) {
        if (canvi == AudioManager.AUDIOFOCUS_LOSS) {
            torna = false;
            qui.pausa();
        } else if (canvi == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            boolean anava = qui.anava();
            qui.pausa();
            torna = anava;
        } else if (canvi == AudioManager.AUDIOFOCUS_GAIN && torna) {
            torna = false;
            qui.play();
        }
    }

    /** Ho ha demanat qui escolta: el que hi hagués pendent d'una trucada ja no compta. */
    void oblidaTorna() {
        torna = false;
    }

    /** Diu si es pot sonar. */
    boolean demana() {
        if (audio.requestAudioFocus(focus) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) return false;
        if (!sorollRegistrat) {
            ContextCompat.registerReceiver(ctx, soroll, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
                ContextCompat.RECEIVER_NOT_EXPORTED);
            sorollRegistrat = true;
        }
        return true;
    }

    void deixa() {
        torna = false;
        audio.abandonAudioFocusRequest(focus);
        if (!sorollRegistrat) return;
        try {
            ctx.unregisterReceiver(soroll);
        } catch (IllegalArgumentException e) {
            // Ja no hi era.
        }
        sorollRegistrat = false;
    }
}
