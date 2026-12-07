package cat.mrdonut.radio;

import java.text.Collator;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/**
 * Els països de les banderes de l'app (REGIONS a index.html), per navegar-los
 * al cotxe: el nom en l'idioma del mòbil i la bandera. Sense Android, per
 * poder-ho provar a l'ordinador.
 */
final class Paisos {

    static final String CATALUNYA = "Catalunya";
    /** Els mateixos codis, i en el mateix ordre, que REGIONS a index.html. */
    static final String[] CODIS = {"Catalunya", "ES", "DE", "AR", "BR", "CL", "CN", "CO", "US", "FR", "IT", "JP", "MA", "PT", "GB"};

    private Paisos() {}

    static boolean conegut(String codi) {
        return codi != null && Arrays.asList(CODIS).contains(codi);
    }

    static String nom(String codi, Locale idioma) {
        if (CATALUNYA.equals(codi)) return CATALUNYA;
        String n = new Locale("", codi).getDisplayCountry(idioma);
        return n == null || n.isEmpty() ? codi : n;
    }

    /** Com el desplegable de l'app: Catalunya i Espanya al davant, la resta per ordre alfabètic. */
    static List<String> ordre(Locale idioma) {
        List<String> resta = new ArrayList<>(Arrays.asList(CODIS));
        resta.remove(CATALUNYA);
        resta.remove("ES");
        Collator c = Collator.getInstance(idioma);
        resta.sort((a, b) -> c.compare(nom(a, idioma), nom(b, idioma)));
        List<String> out = new ArrayList<>(Arrays.asList(CATALUNYA, "ES"));
        out.addAll(resta);
        return out;
    }

    /** La bandera com a emoji (dues lletres «regionals»); la senyera no en té i es pinta. */
    static String emoji(String codi) {
        if (!conegut(codi) || codi.length() != 2) return null;
        StringBuilder sb = new StringBuilder();
        for (char ch : codi.toCharArray()) sb.appendCodePoint(0x1F1E6 + (ch - 'A'));
        return sb.toString();
    }
}
