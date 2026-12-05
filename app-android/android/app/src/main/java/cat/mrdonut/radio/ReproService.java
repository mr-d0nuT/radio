package cat.mrdonut.radio;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Servei en primer pla mentre hi ha alguna cosa a la ràdio: manté viu el
 * WebView amb el mòbil bloquejat i posa la notificació multimèdia (títol,
 * logotip, anterior / play-pausa / següent) i els controls de la pantalla de
 * bloqueig. Els botons van cap a la web com a esdeveniments "mediaBoto".
 */
public class ReproService extends Service {

    static final String EXTRA_TITOL = "titol";
    static final String EXTRA_SUBTITOL = "subtitol";
    static final String EXTRA_LOGO = "logo";
    static final String EXTRA_SONA = "sona";
    static final String EXTRA_REMOT = "remot";

    private static final String CANAL = "reproduccio";
    private static final int ID_NOTIFICACIO = 7;
    /** En pausa tanta estona, la notificació se'n va sola. */
    private static final long PAUSA_MAXIMA_MS = 30 * 60 * 1000L;

    private final Handler principal = new Handler(Looper.getMainLooper());
    private final ExecutorService imatges = Executors.newSingleThreadExecutor();
    private final Runnable tancaPerPausa = this::tanca;

    private MediaSessionCompat sessio;
    private PowerManager.WakeLock wake;
    private WifiManager.WifiLock wifi;

    private String titol = "", subtitol = "", logo = "";
    private boolean sona = false, remot = false;
    private String logoDemanat = null, logoCarregat = null;
    private Bitmap bitmap = null;
    private boolean destruit = false;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel c = new NotificationChannel(CANAL, getString(R.string.canal_reproduccio), NotificationManager.IMPORTANCE_LOW);
            c.setShowBadge(false);
            getSystemService(NotificationManager.class).createNotificationChannel(c);
        }
        sessio = new MediaSessionCompat(this, "Radio");
        sessio.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlay() {
                AltaveusPlugin.emetBoto("play");
            }

            @Override
            public void onPause() {
                AltaveusPlugin.emetBoto("pausa");
            }

            @Override
            public void onStop() {
                AltaveusPlugin.emetBoto("pausa");
            }

            @Override
            public void onSkipToNext() {
                AltaveusPlugin.emetBoto("seguent");
            }

            @Override
            public void onSkipToPrevious() {
                AltaveusPlugin.emetBoto("anterior");
            }
        });
        sessio.setSessionActivity(obreApp());
        sessio.setActive(true);

        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "radio:reproduccio");
        wake.setReferenceCounted(false);
        WifiManager wm = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
        wifi = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "radio:reproduccio");
        wifi.setReferenceCounted(false);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            titol = text(intent.getStringExtra(EXTRA_TITOL));
            subtitol = text(intent.getStringExtra(EXTRA_SUBTITOL));
            logo = text(intent.getStringExtra(EXTRA_LOGO));
            sona = intent.getBooleanExtra(EXTRA_SONA, false);
            remot = intent.getBooleanExtra(EXTRA_REMOT, false);
        }
        mostra();
        // Si Android mata el procés, el WebView també és mort: no té sentit tornar.
        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // Han tret l'app de recents: el WebView ja no hi és i res no pot sonar aquí.
        tanca();
    }

    @Override
    public void onDestroy() {
        destruit = true;
        principal.removeCallbacksAndMessages(null);
        // Si mai va arribar a primer pla, la notificació la vam posar a mà: fora.
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancel(ID_NOTIFICACIO);
        allibera();
        imatges.shutdownNow();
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

    private void mostra() {
        if (destruit) return;
        sessio.setPlaybackState(new PlaybackStateCompat.Builder()
            .setActions(PlaybackStateCompat.ACTION_PLAY | PlaybackStateCompat.ACTION_PAUSE | PlaybackStateCompat.ACTION_PLAY_PAUSE
                | PlaybackStateCompat.ACTION_SKIP_TO_NEXT | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS | PlaybackStateCompat.ACTION_STOP)
            .setState(sona ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED,
                PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN, sona ? 1f : 0f)
            .build());
        Bitmap art = logo.equals(logoCarregat) ? bitmap : null;
        MediaMetadataCompat.Builder md = new MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, titol)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, subtitol);
        if (art != null) md.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, art);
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
            .addAction(R.drawable.ic_anterior, getString(R.string.accio_anterior), boto("anterior"))
            .addAction(sona ? R.drawable.ic_pausa : R.drawable.ic_play,
                getString(sona ? R.string.accio_pausa : R.string.accio_play), boto(sona ? "pausa" : "play"))
            .addAction(R.drawable.ic_seguent, getString(R.string.accio_seguent), boto("seguent"))
            .addAction(R.drawable.ic_tanca, getString(R.string.accio_tanca), boto(Boto.TANCA))
            .setStyle(new androidx.media.app.NotificationCompat.MediaStyle()
                .setMediaSession(sessio.getSessionToken())
                .setShowActionsInCompactView(0, 1, 2));
        Notification notificacio = n.build();

        // En primer pla també en pausa: així tornar a fer play des de la
        // pantalla de bloqueig no topa amb les restriccions d'Android 12+.
        int tipus = Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK : 0;
        try {
            ServiceCompat.startForeground(this, ID_NOTIFICACIO, notificacio, tipus);
        } catch (RuntimeException e) {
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

    private void allibera() {
        if (wake != null && wake.isHeld()) wake.release();
        if (wifi != null && wifi.isHeld()) wifi.release();
    }

    private void carregaLogo() {
        final String url = logo;
        if (url.isEmpty() || url.equals(logoCarregat) || url.equals(logoDemanat) || !url.startsWith("http")) return;
        logoDemanat = url;
        imatges.execute(() -> {
            Bitmap b = baixa(url);
            principal.post(() -> {
                // El logotip pot arribar quan el servei ja s'ha tancat.
                if (destruit || !url.equals(logo)) return;
                logoCarregat = url;
                bitmap = b;
                if (b != null) mostra();
            });
        });
    }

    private static Bitmap baixa(String url) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(5000);
            c.setReadTimeout(5000);
            c.setInstanceFollowRedirects(true);
            if (c.getResponseCode() >= 400) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    if (out.size() > 4 * 1024 * 1024) return null;
                }
            }
            byte[] dades = out.toByteArray();
            BitmapFactory.Options mida = new BitmapFactory.Options();
            mida.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(dades, 0, dades.length, mida);
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inSampleSize = 1;
            while (Math.max(mida.outWidth, mida.outHeight) / (o.inSampleSize * 2) >= 256) o.inSampleSize *= 2;
            return BitmapFactory.decodeByteArray(dades, 0, dades.length, o);
        } catch (Exception e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private PendingIntent obreApp() {
        Intent i = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(this, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private PendingIntent boto(String accio) {
        Intent i = new Intent(this, Boto.class).setAction("cat.mrdonut.radio.BOTO." + accio).putExtra(Boto.ACCIO, accio);
        return PendingIntent.getBroadcast(this, accio.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Els botons de la notificació: un avís a la web, sense haver d'arrencar res. */
    public static class Boto extends BroadcastReceiver {
        static final String ACCIO = "accio";
        static final String TANCA = "tanca";

        @Override
        public void onReceive(Context context, Intent intent) {
            String accio = intent.getStringExtra(ACCIO);
            if (TANCA.equals(accio)) {
                AltaveusPlugin.emetBoto("pausa");
                context.stopService(new Intent(context, ReproService.class));
                AltaveusPlugin.serveiAturat();
                return;
            }
            AltaveusPlugin.emetBoto(accio);
        }
    }
}
