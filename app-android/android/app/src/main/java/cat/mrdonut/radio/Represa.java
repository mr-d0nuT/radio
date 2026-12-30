package cat.mrdonut.radio;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Baixar un fitxer gros i, si es talla, continuar on era (com represa.js). Sense Android, per provar-ho a l'ordinador.
 *
 * El que arriba s'escriu a `part`, que es queda encara que es talli o es tanqui l'app. Per continuar es demanen també els
 * últims bytes que ja es tenen: si no són els mateixos, el fitxer ha canviat i es comença de nou.
 */
final class Represa {

    static final int SOLAPA = 1024;
    private static final Pattern TROS = Pattern.compile("bytes (\\d+)-\\d+/(\\d+|\\*)");

    private Represa() {}

    /** Obre la connexió demanant el fitxer des del byte `des` (0: sencer), ja amb la resposta. */
    interface Obre { HttpURLConnection obre(long des) throws IOException; }
    /** Se li diu què porta a cada tros. Per aturar-la, que llanci una Atura. */
    interface Avanca { void va(long rebut, long total) throws IOException; }
    interface Dorm { void dorm(long ms) throws InterruptedException; }

    /** No s'ha de reintentar. */
    static class Atura extends IOException {
        Atura(String m) { super(m); }
    }
    static final class Http extends Atura {
        final int estat;
        Http(int estat) { super("HTTP " + estat); this.estat = estat; }
    }

    static boolean passatger(int st) {
        return st == 408 || st == 425 || st == 429 || st >= 500;
    }

    /** `reintents`: quants de seguits sense avançar gens. Si es rendeix, `part` es queda per a un altre dia. */
    static void baixa(Obre o, File part, Avanca a, int reintents, Dorm d) throws IOException {
        boolean sencer = false;
        for (int seguides = 0;;) {
            long abans = part.length();
            try {
                if (intent(o, part, a, sencer)) return;
                // Ha canviat, o el servidor no sap continuar: de nou
                if (!sencer) { sencer = true; continue; }
                throw new IOException("Tallada");
            } catch (Atura x) {
                throw x;
            } catch (IOException x) {
                String m = String.valueOf(x.getMessage());
                if (m.contains("ENOSPC") || m.contains("No space")) throw x;
                seguides = part.length() > abans ? 1 : seguides + 1;
                if (seguides > reintents) throw x;
                try {
                    d.dorm(Math.min(15000, 1000L << (seguides - 1)));
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    throw x;
                }
            }
        }
    }

    /** Un intent: cert si ja hi és tot, fals si no es pot continuar i s'ha de demanar sencer. */
    private static boolean intent(Obre o, File part, Avanca a, boolean sencer) throws IOException {
        long tinc = part.length(), des = !sencer && tinc > SOLAPA ? tinc - SOLAPA : 0;
        HttpURLConnection c = o.obre(des);
        try {
            int st = c.getResponseCode();
            if (des > 0 && st == 416) return false;
            if (st < 200 || st >= 300) {
                if (passatger(st)) throw new IOException("HTTP " + st);
                throw new Http(st);
            }
            long total = Math.max(0, c.getContentLengthLong());
            boolean segueix = des > 0 && st == 206;
            if (segueix) {
                Matcher m = TROS.matcher(String.valueOf(c.getHeaderField("Content-Range")));
                if (!m.find() || Long.parseLong(m.group(1)) != des) return false;
                total = "*".equals(m.group(2)) ? 0 : Long.parseLong(m.group(2));
            }
            try (InputStream in = c.getInputStream(); RandomAccessFile f = new RandomAccessFile(part, "rw")) {
                byte[] buf = new byte[64 * 1024];
                int n;
                if (segueix) {
                    byte[] cua = new byte[SOLAPA];
                    f.seek(des);
                    f.readFully(cua);
                    for (int vist = 0; vist < SOLAPA; vist += n) {
                        n = in.read(buf, 0, SOLAPA - vist);
                        if (n <= 0) throw new IOException("Tallada");
                        for (int i = 0; i < n; i++) if (buf[i] != cua[vist + i]) return false;
                    }
                    f.seek(tinc);
                } else {
                    f.setLength(0);
                    tinc = 0;
                }
                a.va(tinc, total);
                while ((n = in.read(buf)) > 0) {
                    f.write(buf, 0, n);
                    tinc += n;
                    a.va(tinc, total);
                }
            }
            // El servidor havia dit quant feia
            if (total > 0 && tinc < total) throw new IOException("Tallada");
            return true;
        } finally {
            c.disconnect();
        }
    }
}
