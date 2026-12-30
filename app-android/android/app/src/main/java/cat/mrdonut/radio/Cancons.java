package cat.mrdonut.radio;

import android.content.Context;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.util.HashMap;
import java.util.Map;

/**
 * On és el fitxer de cada cançó. Amb l'app oberta ho sap el motor (TracksPlugin);
 * amb l'app tancada, al cotxe, es llegeix del mateix library.json que ell desa.
 */
final class Cancons {

    private static final String CARPETA = "/__carpeta__/";
    private static Map<String, String[]> desades = new HashMap<>();
    private static long llegit = -1, mida = -1;

    private Cancons() {}

    /** { camí, mime } d'una cançó de la Biblioteca, o null si no hi és. */
    static String[] fitxer(Context ctx, String id) {
        if (!Baixada.idValid(id)) return null;
        SoulseekEngine.LibraryItem x = TracksPlugin.findLibraryItem(id);
        String[] r = x != null ? new String[] { x.localPath, x.mime } : deLaDesada(ctx, id);
        return r != null && r[0] != null && new File(r[0]).isFile() ? r : null;
    }

    private static synchronized String[] deLaDesada(Context ctx, String id) {
        File f = new File(TracksPlugin.carpeta(ctx), "library.json");
        if (f.lastModified() != llegit || f.length() != mida) {
            try (FileInputStream in = new FileInputStream(f)) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] b = new byte[16 * 1024];
                int n;
                while ((n = in.read(b)) > 0) out.write(b, 0, n);
                JSONArray a = new JSONArray(out.toString("UTF-8"));
                Map<String, String[]> m = new HashMap<>();
                for (int i = 0; i < a.length(); i++) {
                    JSONObject o = a.getJSONObject(i);
                    m.put(o.optString("id"), new String[] { o.optString("localPath"), o.optString("mime", "audio/mpeg") });
                }
                desades = m;
                llegit = f.lastModified();
                mida = f.length();
            } catch (Exception e) {
                // S'està escrivint, o encara no n'hi ha: el que se sabia
            }
        }
        return desades.get(id);
    }

    /** Oberta per llegir, sigui de la Biblioteca o d'una carpeta triada del telèfon. */
    static ParcelFileDescriptor obre(Context ctx, Emissora e) throws FileNotFoundException {
        String[] f = fitxer(ctx, e.id);
        if (f != null) return ParcelFileDescriptor.open(new File(f[0]), ParcelFileDescriptor.MODE_READ_ONLY);
        Uri u = Uri.parse(e.url);
        if (u.getPath() != null && u.getPath().endsWith(CARPETA)) {
            Uri arbre = CarpetaPlugin.seva(ctx, u.getQueryParameter("t"));
            String doc = u.getQueryParameter("d");
            if (arbre != null && doc != null) {
                try {
                    ParcelFileDescriptor p = CarpetaPlugin.obre(ctx, DocumentsContract.buildDocumentUriUsingTree(arbre, doc));
                    if (p != null) return p;
                } catch (RuntimeException x) {
                    // La targeta no hi és, o ja no hi ha permís
                }
            }
        }
        throw new FileNotFoundException(e.id);
    }
}
