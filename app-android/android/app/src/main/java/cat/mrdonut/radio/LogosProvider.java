package cat.mrdonut.radio;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadataRetriever;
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
 * Les caràtules del cotxe: el logo de cada emissora dins d'un disc (PintaDisc).
 * Android Auto no carrega imatges d'internet: les vol en un content://. Aquí
 * es baixen un cop, es pinten i es guarden.
 * Només els de les emissores del catàleg (per id): no és un proxy obert per a
 * qualsevol altra app del mòbil. També les banderes dels països (PintaBandera),
 * que es pinten aquí mateix, sense internet.
 */
public class LogosProvider extends ContentProvider {

    static final String AUTORITAT = "cat.mrdonut.radio.logos";
    private static final long MAX_BYTES = 2 * 1024 * 1024;
    private static final long VIDA_MS = 7L * 24 * 3600 * 1000;

    private static final int COSTAT = 512;
    private static final String BANDERA = "bandera";
    private static final int COSTAT_BANDERA = 256;
    /** Si canvia com es pinten les banderes, puja: el cotxe en demanarà de noves. */
    private static final int VERSIO_BANDERA = 1;
    /** Un logo que no ha baixat: el disc amb la inicial es torna a provar d'aquí a una estona. */
    private static final long REINTENT_MS = 10 * 60 * 1000L;

    /**
     * El content:// de la caràtula d'una emissora (PintaDisc): el logo dins d'un
     * disc, o la inicial si no en té. La clau del dibuix va a l'adreça perquè el
     * cotxe, que les guarda, en demani una de nova si canvia el logo o el nom.
     */
    static Uri uri(Emissora e) {
        if (e == null || !e.valida()) return null;
        return new Uri.Builder().scheme("content").authority(AUTORITAT).appendPath(Disc.clau(e)).appendPath(e.id).build();
    }

    /** El content:// de la bandera d'un país de l'app (Paisos), o null. */
    static Uri uriBandera(String codi) {
        if (!Paisos.conegut(codi)) return null;
        return new Uri.Builder().scheme("content").authority(AUTORITAT)
            .appendPath(BANDERA).appendPath(String.valueOf(VERSIO_BANDERA)).appendPath(codi).build();
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException("només lectura");
        if (BANDERA.equals(uri.getPathSegments().isEmpty() ? null : uri.getPathSegments().get(0))) return bandera(uri);
        String id = uri.getLastPathSegment();
        Emissora e = CatalegDesat.llegeix(getContext(), c -> c.perId(id));
        if (e == null) throw new FileNotFoundException("emissora desconeguda");
        File disc = new File(carpeta(), "disc-" + Disc.clau(e) + ".png");
        if (!disc.isFile() || System.currentTimeMillis() - disc.lastModified() > VIDA_MS) pintaDisc(e, disc);
        if (!disc.isFile()) throw new FileNotFoundException("no s'ha pogut pintar");
        return ParcelFileDescriptor.open(disc, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    private ParcelFileDescriptor bandera(Uri uri) throws FileNotFoundException {
        String codi = uri.getLastPathSegment();
        if (!Paisos.conegut(codi) || uri.getPathSegments().size() != 3) throw new FileNotFoundException("país desconegut");
        File f = new File(carpeta(), "bandera-" + VERSIO_BANDERA + "-" + codi + ".png");
        if (!f.isFile()) desa(PintaBandera.pinta(codi, COSTAT_BANDERA), f);
        if (!f.isFile()) throw new FileNotFoundException("no s'ha pogut pintar");
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    private static void desa(Bitmap b, File f) {
        File tmp = new File(f.getPath() + ".part");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            b.compress(Bitmap.CompressFormat.PNG, 100, out);
        } catch (Exception ex) {
            tmp.delete();
            return;
        }
        if (!tmp.renameTo(f)) tmp.delete();
    }

    private void pintaDisc(Emissora e, File disc) {
        Bitmap logo = null;
        if (e.esCanco() && (logo = delFitxer(e)) != null) {
            desa(quadrada(logo), disc);
            return;
        }
        if (Emissora.esHttp(e.logo)) {
            File cru = new File(carpeta(), nomDe(e.logo));
            if (!cru.isFile() || System.currentTimeMillis() - cru.lastModified() > VIDA_MS) baixa(e.logo, cru);
            if (cru.isFile()) logo = llegeixImatge(cru);
        }
        // Una portada es veu sencera, com a l'app; el disc és per als logos i per al que no té res
        Bitmap b = e.esCanco() && logo != null ? quadrada(logo) : PintaDisc.pinta(logo, e.nom, COSTAT);
        File tmp = new File(disc.getPath() + ".part");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            b.compress(Bitmap.CompressFormat.PNG, 100, out);
        } catch (Exception ex) {
            tmp.delete();
            return;
        }
        if (!tmp.renameTo(disc)) {
            tmp.delete();
            return;
        }
        // Tenia logo però no ha baixat (sense xarxa?): aquest disc de la inicial, només una estona.
        if (Emissora.esHttp(e.logo) && logo == null) disc.setLastModified(System.currentTimeMillis() - VIDA_MS + REINTENT_MS);
    }

    /** La portada que porta escrita el fitxer de la cançó, o null. */
    private Bitmap delFitxer(Emissora e) {
        MediaMetadataRetriever m = new MediaMetadataRetriever();
        try (ParcelFileDescriptor f = Cancons.obre(getContext(), e)) {
            m.setDataSource(f.getFileDescriptor());
            byte[] b = m.getEmbeddedPicture();
            if (b == null) return null;
            BitmapFactory.Options mida = new BitmapFactory.Options();
            mida.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(b, 0, b.length, mida);
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inSampleSize = 1;
            while (Math.max(mida.outWidth, mida.outHeight) / (o.inSampleSize * 2) >= COSTAT) o.inSampleSize *= 2;
            return BitmapFactory.decodeByteArray(b, 0, b.length, o);
        } catch (Exception | OutOfMemoryError ex) {
            return null;
        } finally {
            try { m.release(); } catch (Exception ex) { /* ja ho era */ }
        }
    }

    /** El tros quadrat del mig, a la mida del cotxe. */
    static Bitmap quadrada(Bitmap b) {
        int m = Math.min(b.getWidth(), b.getHeight());
        Bitmap q = Bitmap.createBitmap(b, (b.getWidth() - m) / 2, (b.getHeight() - m) / 2, m, m);
        return m > COSTAT ? Bitmap.createScaledBitmap(q, COSTAT, COSTAT, true) : q;
    }

    /** El logo, reduït a la mida del disc. */
    private static Bitmap llegeixImatge(File f) {
        try {
            BitmapFactory.Options mida = new BitmapFactory.Options();
            mida.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(f.getPath(), mida);
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inSampleSize = 1;
            while (Math.max(mida.outWidth, mida.outHeight) / (o.inSampleSize * 2) >= COSTAT) o.inSampleSize *= 2;
            return BitmapFactory.decodeFile(f.getPath(), o);
        } catch (RuntimeException ex) {
            return null;
        }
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
        return "image/png";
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
