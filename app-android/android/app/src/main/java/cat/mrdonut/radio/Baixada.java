package cat.mrdonut.radio;

import java.net.URL;

/** Peces de les baixades sense Android, per poder-les provar a l'ordinador. */
final class Baixada {

    private Baixada() {}

    /** L'id que fa la pàgina (baixades.js, idDe): 16 hex. També és el nom del fitxer, així que res més. */
    static boolean idValid(String id) {
        return id != null && id.matches("[0-9a-f]{16}");
    }

    /**
     * "bytes=a-b", "bytes=a-" o "bytes=-n" sobre un fitxer de `total` bytes: {inici, fi} (fi inclòs),
     * o null si no es pot servir (fora del fitxer, mal escrit o més d'un tros).
     */
    static long[] rang(String capcalera, long total) {
        if (capcalera == null) return null;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("^\\s*bytes=(\\d*)-(\\d*)\\s*$").matcher(capcalera);
        if (!m.matches() || total <= 0) return null;
        String a = m.group(1), b = m.group(2);
        long inici, fi;
        try {
            if (a.isEmpty()) {
                if (b.isEmpty()) return null;
                long n = Long.parseLong(b);
                if (n <= 0) return null;
                inici = Math.max(0, total - n);
                fi = total - 1;
            } else {
                inici = Long.parseLong(a);
                fi = b.isEmpty() ? total - 1 : Math.min(Long.parseLong(b), total - 1);
            }
        } catch (NumberFormatException e) {
            return null;
        }
        if (inici >= total || fi < inici) return null;
        return new long[] { inici, fi };
    }

    /** Què hi ha desat, pels primers bytes: el servidor no ho diu sempre bé, i el fitxer no té extensió. */
    static String tipus(byte[] b) {
        int n = b == null ? 0 : b.length;
        if (n >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) return "image/jpeg";
        if (n >= 4 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return "image/png";
        if (n >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return "image/webp";
        if (n >= 3 && b[0] == 'I' && b[1] == 'D' && b[2] == '3') return "audio/mpeg";
        if (n >= 8 && b[4] == 'f' && b[5] == 't' && b[6] == 'y' && b[7] == 'p') return "audio/mp4";
        if (n >= 4 && b[0] == 'O' && b[1] == 'g' && b[2] == 'g' && b[3] == 'S') return "audio/ogg";
        if (n >= 2 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xE0) == 0xE0) {
            // ADTS: capa 00 (els bits 2-1 del segon byte); l'MP3 hi té 01, 10 o 11.
            return (b[1] & 0x06) == 0 ? "audio/aac" : "audio/mpeg";
        }
        return "application/octet-stream";
    }

    /** El nom d'un fitxer que l'app pot fer sonar: els mateixos que carpeta.js. */
    static boolean esCanco(String nom) {
        return nom != null && nom.matches("(?i).+\\.(mp3|m4a|aac|flac|wav|ogg|oga|opus)");
    }

    /** On porta una redirecció (relativa o no); null si no és http(s). */
    static String resol(String base, String location) {
        try {
            URL u = new URL(new URL(base), location);
            String p = u.getProtocol();
            return "http".equals(p) || "https".equals(p) ? u.toString() : null;
        } catch (Exception e) {
            return null;
        }
    }
}
