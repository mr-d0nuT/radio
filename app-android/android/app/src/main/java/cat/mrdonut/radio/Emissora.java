package cat.mrdonut.radio;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;

/**
 * El que el cotxe pot mostrar: una emissora, un episodi de podcast, una cançó
 * de Spotyseek o un canal de podcast (que no sona: s'obre i hi ha els episodis). Sense Android, per
 * poder-ho provar a l'ordinador.
 */
final class Emissora {

    static final char EMISSORA = 'e';
    static final char EPISODI = 'p';
    static final char CANAL = 'c';
    /** De la Biblioteca o d'una carpeta del telèfon: sona del fitxer (Cancons), mai d'internet. */
    static final char CANCO = 's';

    final char tipus;
    final String id, nom, logo, subtitol;
    /** L'url de la web (url_resolved), o el feed si és un canal. */
    final String url;
    /** Nom del fitxer baixat (16 hex), o "". */
    final String baixada;
    /** Per on pot sonar, per ordre: només http(s). */
    final List<String> fonts;

    Emissora(String id, String nom, String logo, String subtitol, String url, List<String> fonts) {
        this(EMISSORA, id, nom, logo, subtitol, url, "", fonts);
    }

    Emissora(char tipus, String id, String nom, String logo, String subtitol, String url, String baixada, List<String> fonts) {
        this.tipus = tipus == EPISODI || tipus == CANAL || tipus == CANCO ? tipus : EMISSORA;
        this.id = text(id);
        this.nom = text(nom);
        this.logo = text(logo);
        this.subtitol = text(subtitol);
        this.url = text(url);
        this.baixada = Baixada.idValid(baixada) ? baixada : "";
        List<String> f = new ArrayList<>();
        if (fonts != null) for (String u : fonts) if (esHttp(u) && !f.contains(u)) f.add(u);
        if (f.isEmpty() && this.tipus != CANAL && esHttp(this.url)) f.add(this.url);
        this.fonts = Collections.unmodifiableList(f);
    }

    boolean esCanal() {
        return tipus == CANAL;
    }

    boolean esEpisodi() {
        return tipus == EPISODI;
    }

    boolean esCanco() {
        return tipus == CANCO;
    }

    /** S'hi pot avançar i anar enrere: té principi i final. */
    boolean teFinal() {
        return esEpisodi() || esCanco();
    }

    /** Té on anar a buscar el so (o els episodis, si és un canal). */
    boolean valida() {
        if (id.isEmpty()) return false;
        return esCanal() ? esHttp(url) : !fonts.isEmpty();
    }

    static boolean esHttp(String u) {
        if (u == null) return false;
        String l = u.toLowerCase(java.util.Locale.ROOT);
        return (l.startsWith("https://") || l.startsWith("http://")) && l.length() > 8;
    }

    private static String text(String s) {
        return s == null ? "" : s;
    }

    // ---------- Desar: una línia per element, camps separats per tabuladors ----------

    static String codifica(List<Emissora> llista) {
        StringBuilder sb = new StringBuilder();
        if (llista == null) return "";
        for (Emissora e : llista) {
            if (e == null) continue;
            sb.append(e.tipus).append('\t').append(escapa(e.id)).append('\t').append(escapa(e.nom)).append('\t')
                .append(escapa(e.logo)).append('\t').append(escapa(e.subtitol)).append('\t').append(escapa(e.url))
                .append('\t').append(e.baixada);
            for (String f : e.fonts) sb.append('\t').append(escapa(f));
            sb.append('\n');
        }
        return sb.toString();
    }

    static List<Emissora> descodifica(String s) {
        List<Emissora> out = new ArrayList<>();
        if (s == null || s.isEmpty()) return out;
        for (String linia : s.split("\n")) {
            String[] c = linia.split("\t", -1);
            if (c.length < 7 || c[0].length() != 1) continue;
            List<String> fonts = new ArrayList<>();
            for (int i = 7; i < c.length; i++) fonts.add(desescapa(c[i]));
            Emissora e = new Emissora(c[0].charAt(0), desescapa(c[1]), desescapa(c[2]), desescapa(c[3]),
                desescapa(c[4]), desescapa(c[5]), c[6], fonts);
            if (e.valida()) out.add(e);
        }
        return out;
    }

    static String escapa(String s) {
        StringBuilder sb = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch == '\\') sb.append("\\\\");
            else if (ch == '\t') sb.append("\\t");
            else if (ch == '\n') sb.append("\\n");
            else if (ch == '\r') sb.append("\\r");
            else sb.append(ch);
        }
        return sb.toString();
    }

    static String desescapa(String s) {
        StringBuilder sb = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch != '\\' || i + 1 >= s.length()) {
                sb.append(ch);
                continue;
            }
            char n = s.charAt(++i);
            sb.append(n == 't' ? '\t' : n == 'n' ? '\n' : n == 'r' ? '\r' : n);
        }
        return sb.toString();
    }

    @Override
    public boolean equals(Object o) {
        if (!(o instanceof Emissora)) return false;
        Emissora e = (Emissora) o;
        return tipus == e.tipus && id.equals(e.id) && nom.equals(e.nom) && logo.equals(e.logo) && subtitol.equals(e.subtitol)
            && url.equals(e.url) && baixada.equals(e.baixada) && fonts.equals(e.fonts);
    }

    @Override
    public int hashCode() {
        return Objects.hash(tipus, id, nom, url);
    }

    @Override
    public String toString() {
        return tipus + ":" + id + " " + nom;
    }
}
