package cat.mrdonut.radio;

import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Per què s'ha tancat sola l'app. Android 11 i després ho guarda, i aquí s'hi afegeix el que ell no
 * diu prou bé: l'error exacte de l'app, i si qui ha caigut és la pàgina (el procés de la WebView). En
 * tornar a obrir, la web ho pregunta un sol cop i ofereix compartir-ho. No surt res del mòbil si no es comparteix.
 */
final class Tancament {

    static final String MEMORIA = "memoria", ERROR = "error", PENJADA = "penjada";
    // ApplicationExitInfo, que no existeix abans d'Android 11
    private static final int SENYAL = 2, POCA_MEMORIA = 3, PETA = 4, PETA_NATIU = 5, NO_RESPON = 6, NO_ARRENCA = 7, MASSA_RECURSOS = 9;
    /** Fins aquí l'app es veia o sonava (IMPORTANCE_PERCEPTIBLE); més enllà, Android la tanca quan vol i és normal. */
    private static final int ES_NOTAVA = 230;
    private static final int TROS = 6000, QUANTS = 3;
    private static final String CALAIX = "tancament", VIST = "vist", FITXER = "tancament.txt";
    private static boolean vigilat = false;

    private Tancament() {}

    /** Quina mena d'avaria és, o null si no n'és cap (l'has tancada tu, s'ha actualitzat, dormia…). */
    static String motiu(int rao, int importancia) {
        switch (rao) {
            case PETA: case PETA_NATIU: case NO_ARRENCA: return ERROR;
            case NO_RESPON: return PENJADA;
            case POCA_MEMORIA: case MASSA_RECURSOS: case SENYAL: return importancia <= ES_NOTAVA ? MEMORIA : null;
            default: return null;
        }
    }

    /** El que es pot llegir d'un rastre. El d'un error natiu és binari: se'n treuen els textos. */
    static String llegible(byte[] dades, int max) {
        StringBuilder surt = new StringBuilder(), tros = new StringBuilder();
        for (int i = 0; i <= dades.length && surt.length() < max; i++) {
            int b = i < dades.length ? dades[i] & 0xff : 0;
            if (b == '\t' || (b >= 32 && b < 127)) { tros.append((char) b); continue; }
            if (tros.toString().trim().length() >= 5) surt.append(tros).append('\n');
            tros.setLength(0);
        }
        return surt.length() > max ? surt.substring(0, max) : surt.toString();
    }

    /** D'un bloqueig, Android ho escriu tot; el que compta és el fil principal. */
    static String principal(String rastre, int max) {
        int i = rastre.indexOf("\"main\"");
        String t = i > 0 ? rastre.substring(i) : rastre;
        return t.length() > max ? t.substring(0, max) : t;
    }

    static String pila(Throwable e, int max) {
        StringWriter w = new StringWriter();
        e.printStackTrace(new PrintWriter(w));
        String t = w.toString();
        // El principi diu què ha passat; el final, d'on ve
        return t.length() <= max ? t : t.substring(0, max / 2) + "\n…\n" + t.substring(t.length() - max / 2);
    }

    // ---------- Al mòbil ----------

    /** Un error que tombaria l'app s'apunta abans que caigui. */
    static synchronized void vigila(Context c) {
        if (vigilat) return;
        vigilat = true;
        final Context app = c.getApplicationContext();
        final Thread.UncaughtExceptionHandler abans = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((fil, e) -> {
            try {
                apunta(app, e instanceof OutOfMemoryError ? MEMORIA : ERROR, "Fil " + fil.getName() + "\n" + pila(e, TROS));
            } catch (Throwable t) {
                // Ni això no es pot: que caigui com sempre
            }
            if (abans != null) abans.uncaughtException(fil, e);
        });
    }

    /** L'última que hem vist nosaltres: quan, de quina mena i el detall. */
    static void apunta(Context c, String mena, String detall) {
        try (FileOutputStream out = new FileOutputStream(new File(c.getFilesDir(), FITXER))) {
            out.write((System.currentTimeMillis() + "\n" + mena + "\n" + detall).getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) {
            // Sense lloc al disc: queda el que en digui Android
        }
    }

    /** { motiu, informe } de les avaries que encara no s'han ensenyat, o null. */
    static String[] pendent(Context c) {
        long vist = calaix(c).getLong(VIST, 0);
        StringBuilder t = new StringBuilder();
        String primer = null;
        try {
            byte[] b = llegeix(new FileInputStream(new File(c.getFilesDir(), FITXER)), 64 * 1024);
            String[] x = new String(b, StandardCharsets.UTF_8).split("\n", 3);
            if (x.length == 3 && Long.parseLong(x[0]) > vist) {
                primer = x[1];
                t.append('\n').append(hora(Long.parseLong(x[0]))).append(" · ").append(x[1]).append('\n').append(x[2]).append('\n');
            }
        } catch (IOException | NumberFormatException e) {
            // No n'hi ha cap d'apuntada
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            ActivityManager m = (ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE);
            int n = 0;
            try {
                for (ApplicationExitInfo x : m.getHistoricalProcessExitReasons(null, 0, 16)) {
                    String q = motiu(x.getReason(), x.getImportance());
                    if (q == null || x.getTimestamp() <= vist || n++ >= QUANTS) continue;
                    if (primer == null) primer = q;
                    t.append('\n').append(hora(x.getTimestamp())).append(" · ").append(q).append(" (Android ").append(x.getReason())
                        .append('/').append(x.getStatus()).append(", importància ").append(x.getImportance()).append(", ")
                        .append(x.getPss() / 1024).append(" MB) ").append(x.getProcessName()).append('\n');
                    if (x.getDescription() != null) t.append(x.getDescription()).append('\n');
                    t.append(rastre(x));
                }
            } catch (RuntimeException e) {
                // Hi ha marques que no ho deixen mirar
            }
        }
        return primer == null ? null : new String[] { primer, capcalera(c) + t };
    }

    static void vist(Context c) {
        calaix(c).edit().putLong(VIST, System.currentTimeMillis()).apply();
    }

    private static String rastre(ApplicationExitInfo x) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return "";
        try (InputStream in = x.getTraceInputStream()) {
            if (in == null) return "";
            byte[] b = llegeix(in, 1024 * 1024);
            return (x.getReason() == NO_RESPON ? principal(new String(b, StandardCharsets.UTF_8), TROS) : llegible(b, TROS)) + "\n";
        } catch (IOException e) {
            return "";
        }
    }

    private static String capcalera(Context c) {
        String versio = "?";
        try {
            versio = c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName;
        } catch (Exception e) {
            // La nostra hi és sempre
        }
        ActivityManager.MemoryInfo m = new ActivityManager.MemoryInfo();
        ((ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE)).getMemoryInfo(m);
        return "Ràdio " + versio + " · " + Build.MANUFACTURER + " " + Build.MODEL + " · Android " + Build.VERSION.RELEASE
            + " · " + m.totalMem / (1024 * 1024) + " MB\n";
    }

    private static SharedPreferences calaix(Context c) {
        return c.getSharedPreferences(CALAIX, Context.MODE_PRIVATE);
    }

    private static String hora(long t) {
        return new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.ROOT).format(new Date(t));
    }

    private static byte[] llegeix(InputStream in, int max) throws IOException {
        try (InputStream x = in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[16 * 1024];
            int r;
            while (out.size() < max && (r = x.read(b)) > 0) out.write(b, 0, Math.min(r, max - out.size()));
            return out.toByteArray();
        }
    }
}
