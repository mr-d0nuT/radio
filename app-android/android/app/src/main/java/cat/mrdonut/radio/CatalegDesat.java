package cat.mrdonut.radio;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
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
    private static final String MUSICA = "cotxe-musica.txt";
    private static Cataleg cataleg;
    /** La que hi ha al disc: només es torna a escriure si és una altra. */
    private static Musica musicaDesada;
    private static final List<Escolta> escoltes = new CopyOnWriteArrayList<>();
    private static final Handler principal = new Handler(Looper.getMainLooper());

    private CatalegDesat() {}

    interface Feina<T> {
        T fes(Cataleg c);
    }

    private static synchronized Cataleg carrega(Context ctx) {
        if (cataleg == null) {
            cataleg = new Cataleg(prefs(ctx).getString(CLAU, null));
            cataleg.posaMusica(Musica.descodifica(llegeixText(new File(ctx.getFilesDir(), MUSICA))));
            musicaDesada = cataleg.musica();
        }
        return cataleg;
    }

    private static String llegeixText(File f) {
        if (!f.isFile()) return "";
        try (FileInputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[16 * 1024];
            int n;
            while ((n = in.read(b)) > 0) out.write(b, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return "";
        }
    }

    /** Primer a part i després al seu lloc: si s'apaga el mòbil enmig, queda la d'abans. */
    private static void desaMusica(Context ctx, Musica m) {
        File f = new File(ctx.getFilesDir(), MUSICA), tmp = new File(f.getPath() + ".part");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            out.write(m.codifica().getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) {
            tmp.delete();
            return;
        }
        if (tmp.renameTo(f)) musicaDesada = m; else tmp.delete();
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
            if (canviat) {
                prefs(ctx).edit().putString(CLAU, c.codifica()).apply();
                if (c.musica() != musicaDesada) desaMusica(ctx, c.musica());
            }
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
