package cat.mrdonut.radio;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * Els logos de les emissores per al cotxe. Android Auto no carrega imatges
 * d'internet: les vol en un content://. Aquí es baixen un cop i es guarden.
 * Només els de les emissores del catàleg (per id): no és un proxy obert per a
 * qualsevol altra app del mòbil.
 */
public class LogosProvider extends ContentProvider {

    static final String AUTORITAT = "cat.mrdonut.radio.logos";
    private static final long MAX_BYTES = 2 * 1024 * 1024;
    private static final long VIDA_MS = 7L * 24 * 3600 * 1000;

    /** El content:// del logo d'una emissora, o null si no en té. */
    static Uri uri(Emissora e) {
        if (e == null || !Emissora.esHttp(e.logo)) return null;
        return new Uri.Builder().scheme("content").authority(AUTORITAT).appendPath(e.id).build();
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException("només lectura");
        String id = uri.getLastPathSegment();
        String logo = CatalegDesat.llegeix(getContext(), c -> c.logoDe(id));
        if (logo == null) throw new FileNotFoundException("logo desconegut");
        File f = new File(carpeta(), nomDe(logo));
        if (!f.isFile() || System.currentTimeMillis() - f.lastModified() > VIDA_MS) baixa(logo, f);
        if (!f.isFile()) throw new FileNotFoundException("no s'ha pogut baixar");
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    private File carpeta() {
        File d = new File(getContext().getCacheDir(), "logos");
        if (!d.isDirectory()) d.mkdirs();
        return d;
    }

    private static String nomDe(String url) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-1").digest(url.getBytes("UTF-8"));
            StringBuilder sb = new StringBuilder();
            for (byte b : h) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            return Integer.toHexString(url.hashCode());
        }
    }

    private static void baixa(String url, File desti) {
        File tmp = new File(desti.getPath() + ".part");
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(5000);
            c.setReadTimeout(5000);
            c.setInstanceFollowRedirects(true);
            if (c.getResponseCode() >= 400) return;
            long total = 0;
            try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(tmp)) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) {
                    total += n;
                    if (total > MAX_BYTES) return;
                    out.write(buf, 0, n);
                }
            }
            // Una pàgina d'error o un SVG (el cotxe no els sap pintar): fora.
            byte[] cap = capcalera(tmp);
            if (total > 0 && cap.length > 0 && cap[0] != '<') tmp.renameTo(desti);
        } catch (Exception e) {
            // Sense logo: el cotxe hi posa el seu.
        } finally {
            if (c != null) c.disconnect();
            tmp.delete();
        }
    }

    private static byte[] capcalera(File f) {
        byte[] b = new byte[1];
        try (java.io.FileInputStream in = new java.io.FileInputStream(f)) {
            int n = in.read(b);
            return n == b.length ? b : java.util.Arrays.copyOf(b, Math.max(0, n));
        } catch (Exception e) {
            return new byte[0];
        }
    }

    @Override
    public String getType(Uri uri) {
        return "image/*";
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        return null;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        return 0;
    }
}
