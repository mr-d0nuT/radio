package cat.mrdonut.radio;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;

/**
 * Com és la caràtula del cotxe: el logo dins d'un disc de vinil, com el que
 * gira a l'app (.vinyl-spin i .disc a index.html), però quiet, perquè al cotxe
 * no es pot animar res. Aquí només les mides, sense Android; PintaDisc el pinta.
 */
final class Disc {

    /** Puja-la si canvia el dibuix: el cotxe guarda les imatges per l'adreça. */
    private static final int VERSIO = 1;

    final float centre, radiResplendor, radi, vora, radiEtiqueta, radiForat;
    /** Radis dels solcs del vinil, de dins cap a fora. */
    final float[] solcs;

    private Disc(int costat) {
        centre = costat / 2f;
        radiResplendor = costat / 2f;
        radi = costat * 0.44f;
        vora = Math.max(2f, costat * 0.008f);
        radiEtiqueta = radi * 0.62f;
        radiForat = radiEtiqueta * 0.07f;
        int n = 6;
        solcs = new float[n];
        float dins = radiEtiqueta + (radi - radiEtiqueta) * 0.12f;
        float fora = radi - vora - (radi - radiEtiqueta) * 0.08f;
        for (int i = 0; i < n; i++) solcs[i] = dins + (fora - dins) * i / (n - 1);
    }

    static Disc de(int costat) {
        return new Disc(costat);
    }

    /** La lletra del disc d'una emissora sense logo: la primera lletra o xifra del nom. */
    static String inicial(String nom) {
        if (nom != null) {
            for (int i = 0; i < nom.length(); ) {
                int cp = nom.codePointAt(i);
                if (Character.isLetterOrDigit(cp)) return new String(Character.toChars(cp)).toUpperCase(Locale.ROOT);
                i += Character.charCount(cp);
            }
        }
        return "♪";
    }

    /** Canvia si canvia el que es pinta (el logo o el nom): va a l'adreça de la imatge. */
    static String clau(Emissora e) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-1")
                .digest((VERSIO + "\n" + e.logo + "\n" + e.nom).getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 8; i++) sb.append(String.format("%02x", h[i]));
            return sb.toString();
        } catch (Exception ex) {
            return Integer.toHexString((e.logo + e.nom).hashCode());
        }
    }
}
