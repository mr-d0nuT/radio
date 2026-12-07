package cat.mrdonut.radio;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * La versió nova de l'app: es baixa de GitHub (les publicacions del projecte i
 * res més) i s'obre l'instal·lador d'Android. La primera vegada, Android vol
 * que se li digui que Ràdio pot instal·lar apps.
 */
final class Actualitzacio {

    private static final String PREFIX = "https://github.com/mr-d0nuT/radio/releases/";
    private static final String TIPUS_APK = "application/vnd.android.package-archive";
    /** Una baixada tan recent es fa servir tal qual (tornar del permís no la repeteix). */
    private static final long FRESCA_MS = 15 * 60 * 1000L;

    private Actualitzacio() {}

    static boolean urlPermesa(String url) {
        return url != null && url.startsWith(PREFIX) && !url.contains("..") && url.endsWith(".apk");
    }

    /** Una APK és un ZIP: comença per "PK\3\4". Una pàgina d'error, no. */
    static boolean esApk(byte[] cap) {
        return cap != null && cap.length >= 4 && cap[0] == 'P' && cap[1] == 'K' && cap[2] == 3 && cap[3] == 4;
    }

    /** A la memòria cau de l'app, que el FileProvider ja comparteix (file_paths.xml). */
    private static File fitxer(Context c) {
        File d = new File(c.getCacheDir(), "actualitzacio");
        if (!d.isDirectory() && !d.mkdirs()) d = c.getCacheDir();
        return new File(d, "radio.apk");
    }

    /** La baixa sencera; GitHub redirigeix i HttpURLConnection ho segueix (https a https). */
    static File baixa(Context c, String url) throws IOException {
        if (!urlPermesa(url)) throw new IOException("URL no permesa");
        File desti = fitxer(c);
        if (desti.isFile() && System.currentTimeMillis() - desti.lastModified() < FRESCA_MS) return desti;
        File part = new File(desti.getParentFile(), "radio.apk.part");
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        con.setInstanceFollowRedirects(true);
        con.setConnectTimeout(15000);
        con.setReadTimeout(30000);
        try {
            if (con.getResponseCode() != 200) throw new IOException("HTTP " + con.getResponseCode());
            byte[] cap = new byte[4];
            int n = 0;
            try (InputStream in = con.getInputStream(); OutputStream out = new FileOutputStream(part)) {
                byte[] buf = new byte[64 * 1024];
                int r;
                while ((r = in.read(buf)) > 0) {
                    for (int i = 0; i < r && n < 4; i++) cap[n++] = buf[i];
                    out.write(buf, 0, r);
                }
            }
            if (!esApk(cap)) throw new IOException("No és una APK");
            if (desti.exists() && !desti.delete()) throw new IOException("No es pot substituir");
            if (!part.renameTo(desti)) throw new IOException("No es pot desar");
            return desti;
        } finally {
            con.disconnect();
            if (part.exists()) part.delete();
        }
    }

    /** Android 8 i després: cal el permís "instal·lar apps desconegudes" per a Ràdio. */
    static boolean potInstallar(Context c) {
        return Build.VERSION.SDK_INT < 26 || c.getPackageManager().canRequestPackageInstalls();
    }

    /** La pantalla d'Android on es dona aquest permís a Ràdio. */
    static void demanaPermis(Context c) {
        Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + c.getPackageName()))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        c.startActivity(i);
    }

    /** L'instal·lador d'Android, amb l'APK baixada. */
    static void installa(Context c, File apk) {
        Uri u = FileProvider.getUriForFile(c, c.getPackageName() + ".fileprovider", apk);
        Intent i = new Intent(Intent.ACTION_VIEW)
            .setDataAndType(u, TIPUS_APK)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        c.startActivity(i);
    }
}
