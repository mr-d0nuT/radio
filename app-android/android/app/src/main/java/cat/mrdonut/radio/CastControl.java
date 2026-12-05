package cat.mrdonut.radio;

import android.content.Context;
import android.net.Uri;
import android.os.Handler;

import androidx.annotation.NonNull;
import androidx.mediarouter.media.MediaRouteSelector;
import androidx.mediarouter.media.MediaRouter;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import com.google.android.gms.cast.CastDevice;
import com.google.android.gms.cast.CastMediaControlIntent;
import com.google.android.gms.cast.MediaInfo;
import com.google.android.gms.cast.MediaLoadRequestData;
import com.google.android.gms.cast.MediaMetadata;
import com.google.android.gms.cast.MediaSeekOptions;
import com.google.android.gms.cast.MediaStatus;
import com.google.android.gms.cast.framework.CastContext;
import com.google.android.gms.cast.framework.CastSession;
import com.google.android.gms.cast.framework.SessionManager;
import com.google.android.gms.cast.framework.SessionManagerListener;
import com.google.android.gms.cast.framework.media.RemoteMediaClient;
import com.google.android.gms.common.api.PendingResult;
import com.google.android.gms.common.images.WebImage;

/**
 * Chromecast amb el SDK de Google (Default Media Receiver). Tot el que toca
 * MediaRouter i CastContext corre al fil principal: el connector hi envia les
 * crides amb un Handler.
 */
final class CastControl {

    private static final long ESPERA_SESSIO_MS = 20000;
    private static final long ESPERA_RUTA_MS = 6000;
    private static final long ESPERA_SO_MS = 10000;

    private final Context ctx;
    private final Handler principal;
    private CastContext castContext;
    private boolean castProvat = false;
    private MediaRouteSelector selector;

    CastControl(Context ctx, Handler principal) {
        this.ctx = ctx.getApplicationContext();
        this.principal = principal;
    }

    /** null si el mòbil no té els serveis de Google (o no poden fer Cast). */
    @SuppressWarnings("deprecation")
    private CastContext context() {
        if (!castProvat) {
            castProvat = true;
            try {
                castContext = CastContext.getSharedInstance(ctx);
                selector = new MediaRouteSelector.Builder()
                    .addControlCategory(CastMediaControlIntent.categoryForCast(CastMediaControlIntent.DEFAULT_MEDIA_RECEIVER_APPLICATION_ID))
                    .build();
            } catch (RuntimeException e) {
                castContext = null;
            }
        }
        return castContext;
    }

    void allibera() {
        // Res a alliberar: les cerques acaben soles i la sessió és del sistema.
    }

    // ---------- Llistar ----------

    void rutes(PluginCall call) {
        if (context() == null) {
            JSObject r = new JSObject();
            r.put("rutes", new JSArray());
            call.resolve(r);
            return;
        }
        int timeout = Math.max(1000, Math.min(call.getInt("timeoutMs", 3000), 10000));
        MediaRouter router = MediaRouter.getInstance(ctx);
        MediaRouter.Callback cb = new MediaRouter.Callback() {};
        router.addCallback(selector, cb, MediaRouter.CALLBACK_FLAG_PERFORM_ACTIVE_SCAN);
        principal.postDelayed(() -> {
            JSArray out = new JSArray();
            for (MediaRouter.RouteInfo ruta : router.getRoutes()) {
                if (!esCast(ruta)) continue;
                CastDevice d = CastDevice.getFromBundle(ruta.getExtras());
                JSObject x = new JSObject();
                x.put("id", idDe(ruta));
                x.put("nom", ruta.getName());
                x.put("model", d != null && d.getModelName() != null ? d.getModelName() : "Chromecast");
                out.put(x);
            }
            router.removeCallback(cb);
            JSObject r = new JSObject();
            r.put("rutes", out);
            call.resolve(r);
        }, timeout);
    }

    private boolean esCast(MediaRouter.RouteInfo ruta) {
        return !ruta.isDefault() && ruta.isEnabled() && ruta.matchesSelector(selector);
    }

    /** L'identificador de l'aparell, que no canvia d'una cerca a l'altra. */
    private static String idDe(MediaRouter.RouteInfo ruta) {
        CastDevice d = CastDevice.getFromBundle(ruta.getExtras());
        return d != null ? d.getDeviceId() : ruta.getId();
    }

    private static String idDe(CastSession s) {
        CastDevice d = s.getCastDevice();
        return d != null ? d.getDeviceId() : "";
    }

    // ---------- Fer sonar ----------

    void reprodueix(PluginCall call) {
        CastContext cc = context();
        if (cc == null) {
            call.reject("Aquest mòbil no pot fer Cast", "INABASTABLE");
            return;
        }
        String id = call.getString("id", "");
        CastSession actual = cc.getSessionManager().getCurrentCastSession();
        if (actual != null && actual.isConnected() && id.equals(idDe(actual))) {
            carrega(actual, call);
            return;
        }
        buscaRuta(id, ruta -> {
            if (ruta == null) {
                call.reject("No trobo el Chromecast", "INABASTABLE");
                return;
            }
            esperaSessio(cc.getSessionManager(), call);
            MediaRouter.getInstance(ctx).selectRoute(ruta);
        });
    }

    private interface AmbRuta {
        void fet(MediaRouter.RouteInfo ruta);
    }

    /** La ruta pot haver caducat des que es va obrir el panell: si cal, es torna a buscar. */
    private void buscaRuta(String id, AmbRuta fet) {
        MediaRouter router = MediaRouter.getInstance(ctx);
        MediaRouter.RouteInfo ja = trobada(router, id);
        if (ja != null) {
            fet.fet(ja);
            return;
        }
        final boolean[] acabat = { false };
        MediaRouter.Callback cb = new MediaRouter.Callback() {
            private void mira(MediaRouter r) {
                MediaRouter.RouteInfo x = trobada(r, id);
                if (x == null || acabat[0]) return;
                acabat[0] = true;
                r.removeCallback(this);
                fet.fet(x);
            }

            @Override
            public void onRouteAdded(@NonNull MediaRouter r, @NonNull MediaRouter.RouteInfo route) {
                mira(r);
            }

            @Override
            public void onRouteChanged(@NonNull MediaRouter r, @NonNull MediaRouter.RouteInfo route) {
                mira(r);
            }
        };
        router.addCallback(selector, cb, MediaRouter.CALLBACK_FLAG_PERFORM_ACTIVE_SCAN);
        principal.postDelayed(() -> {
            if (acabat[0]) return;
            acabat[0] = true;
            router.removeCallback(cb);
            fet.fet(null);
        }, ESPERA_RUTA_MS);
    }

    private MediaRouter.RouteInfo trobada(MediaRouter router, String id) {
        for (MediaRouter.RouteInfo r : router.getRoutes()) {
            if (esCast(r) && id.equals(idDe(r))) return r;
        }
        return null;
    }

    private void esperaSessio(SessionManager sm, PluginCall call) {
        final boolean[] acabat = { false };
        SessionManagerListener<CastSession> l = new SessionManagerListener<CastSession>() {
            private void fi() {
                acabat[0] = true;
                sm.removeSessionManagerListener(this, CastSession.class);
            }

            @Override
            public void onSessionStarted(@NonNull CastSession s, @NonNull String sessionId) {
                if (acabat[0]) return;
                fi();
                carrega(s, call);
            }

            @Override
            public void onSessionResumed(@NonNull CastSession s, boolean wasSuspended) {
                if (acabat[0]) return;
                fi();
                carrega(s, call);
            }

            @Override
            public void onSessionStartFailed(@NonNull CastSession s, int error) {
                if (acabat[0]) return;
                fi();
                call.reject("El Chromecast no ha acceptat la connexió", "INABASTABLE");
            }

            @Override
            public void onSessionResumeFailed(@NonNull CastSession s, int error) {
                onSessionStartFailed(s, error);
            }

            @Override
            public void onSessionStarting(@NonNull CastSession s) {}

            @Override
            public void onSessionEnding(@NonNull CastSession s) {}

            @Override
            public void onSessionEnded(@NonNull CastSession s, int error) {}

            @Override
            public void onSessionResuming(@NonNull CastSession s, @NonNull String sessionId) {}

            @Override
            public void onSessionSuspended(@NonNull CastSession s, int reason) {}
        };
        sm.addSessionManagerListener(l, CastSession.class);
        principal.postDelayed(() -> {
            if (acabat[0]) return;
            acabat[0] = true;
            sm.removeSessionManagerListener(l, CastSession.class);
            call.reject("El Chromecast no respon", "INABASTABLE");
        }, ESPERA_SESSIO_MS);
    }

    private void carrega(CastSession s, PluginCall call) {
        RemoteMediaClient rmc = s.getRemoteMediaClient();
        if (rmc == null) {
            call.reject("El Chromecast no respon", "INABASTABLE");
            return;
        }
        String url = call.getString("url", "");
        boolean viu = call.getBoolean("viu", true);
        String tipus = call.getString("contentType");
        if (tipus == null || tipus.isEmpty()) tipus = tipusDe(url);
        MediaMetadata md = new MediaMetadata(MediaMetadata.MEDIA_TYPE_MUSIC_TRACK);
        md.putString(MediaMetadata.KEY_TITLE, call.getString("titol", ""));
        String logo = call.getString("logo", "");
        if (logo != null && logo.startsWith("http")) md.addImage(new WebImage(Uri.parse(logo)));
        MediaInfo info = new MediaInfo.Builder(url)
            .setStreamType(viu ? MediaInfo.STREAM_TYPE_LIVE : MediaInfo.STREAM_TYPE_BUFFERED)
            .setContentType(tipus)
            .setMetadata(md)
            .build();
        double inici = call.getDouble("inici", 0.0);
        MediaLoadRequestData req = new MediaLoadRequestData.Builder()
            .setMediaInfo(info)
            .setAutoplay(true)
            .setCurrentTime(viu ? 0 : (long) (inici * 1000))
            .build();
        rmc.load(req).setResultCallback(r -> {
            if (!r.getStatus().isSuccess()) {
                resol(call, false);
                return;
            }
            esperaSo(rmc, call, System.currentTimeMillis() + ESPERA_SO_MS);
        });
    }

    /** "Carregat" no vol dir "sona": esperem que el Chromecast ho confirmi o falli. */
    private void esperaSo(RemoteMediaClient rmc, PluginCall call, long limit) {
        try {
            esperaSoPas(rmc, call, limit);
        } catch (RuntimeException e) {
            resol(call, false);
        }
    }

    private void esperaSoPas(RemoteMediaClient rmc, PluginCall call, long limit) {
        int estat = rmc.getPlayerState();
        if (estat == MediaStatus.PLAYER_STATE_PLAYING) {
            resol(call, true);
            return;
        }
        if (estat == MediaStatus.PLAYER_STATE_IDLE && rmc.getIdleReason() == MediaStatus.IDLE_REASON_ERROR) {
            resol(call, false);
            return;
        }
        if (System.currentTimeMillis() > limit) {
            resol(call, estat == MediaStatus.PLAYER_STATE_BUFFERING || estat == MediaStatus.PLAYER_STATE_LOADING);
            return;
        }
        principal.postDelayed(() -> esperaSo(rmc, call, limit), 300);
    }

    private static void resol(PluginCall call, boolean ok) {
        JSObject r = new JSObject();
        r.put("ok", ok);
        call.resolve(r);
    }

    private static String tipusDe(String url) {
        String u = url.toLowerCase();
        if (u.contains(".m3u8")) return "application/x-mpegURL";
        if (u.contains("aac")) return "audio/aac";
        if (u.contains(".ogg")) return "audio/ogg";
        return "audio/mpeg";
    }

    // ---------- Comandament ----------

    private CastSession sessio() {
        CastContext cc = context();
        if (cc == null) return null;
        CastSession s = cc.getSessionManager().getCurrentCastSession();
        return s != null && s.isConnected() ? s : null;
    }

    void control(PluginCall call) {
        String accio = call.getString("accio", "");
        CastSession s = sessio();
        if ("desconnecta".equals(accio)) {
            CastContext cc = context();
            if (cc != null) cc.getSessionManager().endCurrentSession(true);
            call.resolve();
            return;
        }
        RemoteMediaClient rmc = s != null ? s.getRemoteMediaClient() : null;
        if (rmc == null) {
            if ("atura".equals(accio)) call.resolve();
            else call.reject("No hi ha cap Chromecast connectat", "INABASTABLE");
            return;
        }
        PendingResult<RemoteMediaClient.MediaChannelResult> p;
        switch (accio) {
            case "pausa":
                p = rmc.pause();
                break;
            case "continua":
                p = rmc.play();
                break;
            case "atura":
                p = rmc.stop();
                break;
            case "salta":
                p = rmc.seek(new MediaSeekOptions.Builder().setPosition((long) (call.getDouble("segons", 0.0) * 1000)).build());
                break;
            default:
                call.reject("Acció desconeguda: " + accio);
                return;
        }
        p.setResultCallback(r -> {
            if (r.getStatus().isSuccess()) call.resolve();
            else call.reject("El Chromecast no ho ha fet", "REBUTJAT");
        });
    }

    void volum(PluginCall call) {
        CastSession s = sessio();
        if (s == null) {
            call.reject("No hi ha cap Chromecast connectat", "INABASTABLE");
            return;
        }
        try {
            s.setVolume(Math.max(0.0, Math.min(1.0, call.getDouble("nivell", 0.5))));
            call.resolve();
        } catch (Exception e) {
            call.reject("No s'ha pogut canviar el volum", "INABASTABLE");
        }
    }

    void estat(PluginCall call) {
        CastSession s = sessio();
        JSObject r = new JSObject();
        RemoteMediaClient rmc = s != null ? s.getRemoteMediaClient() : null;
        if (rmc == null) {
            r.put("connectat", false);
            call.resolve(r);
            return;
        }
        String estat;
        switch (rmc.getPlayerState()) {
            case MediaStatus.PLAYER_STATE_PLAYING:
                estat = "PLAYING";
                break;
            case MediaStatus.PLAYER_STATE_PAUSED:
                estat = "PAUSED";
                break;
            case MediaStatus.PLAYER_STATE_BUFFERING:
            case MediaStatus.PLAYER_STATE_LOADING:
                estat = "BUFFERING";
                break;
            default:
                estat = "IDLE";
        }
        MediaInfo info = rmc.getMediaInfo();
        long durada = rmc.getStreamDuration();
        r.put("connectat", true);
        r.put("estat", estat);
        r.put("posicio", rmc.getApproximateStreamPosition() / 1000.0);
        r.put("durada", durada > 0 ? durada / 1000.0 : 0);
        r.put("id", idDe(s));
        r.put("url", info != null && info.getContentId() != null ? info.getContentId() : "");
        r.put("volum", s.getVolume());
        call.resolve(r);
    }
}
