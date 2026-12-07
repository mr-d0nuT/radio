package cat.mrdonut.radio;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * El catàleg del cotxe (Cataleg), desat al mòbil perquè el cotxe el tingui
 * encara que la web no s'hagi obert. El toquen el connector (la web), el
 * servei i el proveïdor de logos, cadascun des del seu fil: tot passa per aquí.
 */
final class CatalegDesat {

    interface Escolta {
        /** Ha canviat el que es veu al cotxe. */
        void canviat();
    }

    private static final String PREFS = "cotxe";
    private static final String CLAU = "cataleg";
    private static Cataleg cataleg;
    private static final List<Escolta> escoltes = new CopyOnWriteArrayList<>();
    private static final Handler principal = new Handler(Looper.getMainLooper());

    private CatalegDesat() {}

    interface Feina<T> {
        T fes(Cataleg c);
    }

    private static synchronized Cataleg carrega(Context ctx) {
        if (cataleg == null) cataleg = new Cataleg(prefs(ctx).getString(CLAU, null));
        return cataleg;
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Només llegir. */
    static <T> T llegeix(Context ctx, Feina<T> f) {
        synchronized (CatalegDesat.class) {
            return f.fes(carrega(ctx));
        }
    }

    /** Canviar: si la feina diu que ha canviat res, es desa i s'avisa el cotxe. */
    static boolean canvia(Context ctx, Feina<Boolean> f) {
        boolean canviat;
        synchronized (CatalegDesat.class) {
            Cataleg c = carrega(ctx);
            canviat = Boolean.TRUE.equals(f.fes(c));
            if (canviat) prefs(ctx).edit().putString(CLAU, c.codifica()).apply();
        }
        if (canviat) principal.post(() -> {
            for (Escolta e : escoltes) e.canviat();
        });
        return canviat;
    }

    static void escolta(Escolta e) {
        escoltes.add(e);
    }

    static void deixa(Escolta e) {
        escoltes.remove(e);
    }
}
