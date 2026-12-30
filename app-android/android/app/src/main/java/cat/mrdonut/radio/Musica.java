package cat.mrdonut.radio;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

/**
 * La música de Spotyseek per al cotxe: les cançons que hi ha al telèfon, un sol
 * cop, i les llistes, que només en diuen els ids. No canvia: per canviar-la se'n
 * fa una altra, i així es pot llegir des de qualsevol fil. Sense Android.
 */
final class Musica {

    static final String TOTES = "totes", PREFERIDES = "preferides";
    /** Les que s'han marcat al DJ del mòbil: no és cap llista, i només les fa servir el DJ. */
    static final String MARCADES = "marcades";
    static final int MAX_CANCONS = 2000;
    private static final int MAX_LLISTES = 200;

    static final class Llista {
        final String id, nom, logo;
        final List<String> ids;

        Llista(String id, String nom, String logo, Collection<String> ids) {
            this.id = id == null ? "" : id;
            this.nom = nom == null ? "" : nom;
            this.logo = Emissora.esHttp(logo) ? logo : "";
            this.ids = Collections.unmodifiableList(new ArrayList<>(ids));
        }

        @Override
        public boolean equals(Object o) {
            return o instanceof Llista && id.equals(((Llista) o).id) && nom.equals(((Llista) o).nom) && logo.equals(((Llista) o).logo) && ids.equals(((Llista) o).ids);
        }

        @Override
        public int hashCode() {
            return Objects.hash(id, nom, ids);
        }
    }

    private final Map<String, Emissora> cancons = new LinkedHashMap<>();
    private final Map<String, Llista> llistes = new LinkedHashMap<>();

    Musica() {}

    /** Sense res repetit, i a les llistes només el que hi és de debò. Una llista buida no surt. */
    Musica(List<Emissora> cans, List<Llista> ll) {
        if (cans != null) for (Emissora e : cans) {
            if (cancons.size() >= MAX_CANCONS) break;
            if (e != null && e.esCanco() && e.valida() && !cancons.containsKey(e.id)) cancons.put(e.id, e);
        }
        if (ll != null) for (Llista l : ll) {
            if (llistes.size() >= MAX_LLISTES) break;
            if (l == null || l.id.isEmpty() || TOTES.equals(l.id)) continue;
            LinkedHashSet<String> ids = new LinkedHashSet<>(l.ids);
            ids.retainAll(cancons.keySet());
            if (!ids.isEmpty()) llistes.put(l.id, new Llista(l.id, l.nom, l.logo, ids));
        }
    }

    boolean buida() {
        return cancons.isEmpty();
    }

    Emissora canco(String id) {
        return id == null ? null : cancons.get(id);
    }

    /** Les llistes que es veuen (les marcades del DJ, no). */
    List<Llista> llistes() {
        List<Llista> out = new ArrayList<>(llistes.values());
        out.removeIf(l -> MARCADES.equals(l.id));
        return out;
    }

    /** Les cançons d'una llista, o totes (TOTES); null si ja no hi és. */
    List<Emissora> cancons(String llista) {
        if (TOTES.equals(llista)) return new ArrayList<>(cancons.values());
        Llista l = llistes.get(llista);
        if (l == null) return PREFERIDES.equals(llista) ? new ArrayList<>() : null;
        List<Emissora> out = new ArrayList<>();
        for (String id : l.ids) out.add(cancons.get(id));
        return out;
    }

    private static final String CARATULA = "llista:";

    /** La portada d'una llista, amb la forma d'una cançó: és com LogosProvider les pinta. */
    static Emissora caratula(Llista l) {
        return new Emissora(Emissora.CANCO, CARATULA + l.id, l.nom.isEmpty() ? "♥" : l.nom, l.logo, "", "https://llista/", "", null);
    }

    /** Una cançó, o la portada d'una llista ("llista:<id>"). */
    Emissora perId(String id) {
        if (id == null || !id.startsWith(CARATULA)) return canco(id);
        Llista l = llistes.get(id.substring(CARATULA.length()));
        return l == null ? null : caratula(l);
    }

    // ---------- El cor ----------

    boolean esPreferida(String id) {
        Llista p = llistes.get(PREFERIDES);
        return p != null && p.ids.contains(id);
    }

    /** Les d'una carpeta del telèfon no en poden ser: a l'app tampoc. */
    static boolean potSerPreferida(String id) {
        return Baixada.idValid(id);
    }

    Musica ambPreferida(String id, boolean si) {
        Llista p = llistes.get(PREFERIDES);
        List<String> ids = new ArrayList<>(p == null ? Collections.<String>emptyList() : p.ids);
        ids.remove(id);
        if (si) ids.add(0, id);
        List<Llista> ll = new ArrayList<>();
        ll.add(new Llista(PREFERIDES, p == null ? "" : p.nom, "", ids));
        for (Llista l : llistes.values()) if (l != p) ll.add(l);
        return new Musica(new ArrayList<>(cancons.values()), ll);
    }

    // ---------- El DJ ----------

    /** Per mesclar en calen dues. */
    boolean esPotPunxar() {
        return cancons.size() > 1;
    }

    /** Amb què pot punxar: el que s'ha marcat al mòbil, tot, i cada llista de dues cançons o més. */
    List<Llista> perPunxar() {
        List<Llista> out = new ArrayList<>();
        if (!esPotPunxar()) return out;
        Llista m = llistes.get(MARCADES);
        if (m != null && m.ids.size() > 1) out.add(m);
        out.add(new Llista(TOTES, "", "", cancons.keySet()));
        for (Llista l : llistes()) if (l.ids.size() > 1) out.add(l);
        return out;
    }

    /** De "dj/<què>", amb què s'ha de punxar. Si aquella llista ja no hi és, o no s'ha dit, el primer de perPunxar(). */
    String quePunxa(String que) {
        List<Llista> l = perPunxar();
        for (Llista x : l) if (x.id.equals(que)) return que;
        return l.isEmpty() ? null : l.get(0).id;
    }

    /** «DJ», «DJ festival», «DJ <llista>» dit de viva veu: { què punxa, intensitat o "" }; null si no es demana el DJ. */
    String[] veuDJ(String consulta) {
        String q = consulta == null ? "" : consulta.trim();
        if (!q.toLowerCase(Locale.ROOT).matches("dj(\\s.*)?") || !esPotPunxar()) return null;
        String resta = Cataleg.clau(q.substring(2));
        if (resta.isEmpty()) return new String[] { quePunxa(""), "" };
        String[] dosis = { "precis", "club", "festival" };
        for (int i = 0; i < dosis.length; i++) if (resta.startsWith(dosis[i])) return new String[] { quePunxa(""), String.valueOf(i) };
        for (Llista l : perPunxar()) if (Cataleg.clau(l.nom).equals(resta)) return new String[] { l.id, "" };
        return null;                                   // una emissora que es digui així
    }

    // ---------- Barrejar ----------

    /** Un altre ordre, però sempre el mateix per a cada llavor: el següent i l'anterior s'han d'entendre. */
    static List<Emissora> barreja(List<Emissora> l, long llavor) {
        List<Emissora> out = new ArrayList<>(l);
        Collections.shuffle(out, new java.util.Random(llavor));
        return out;
    }

    // ---------- Desar ----------

    String codifica() {
        StringBuilder sb = new StringBuilder(Emissora.codifica(new ArrayList<>(cancons.values())));
        for (Llista l : llistes.values()) {
            sb.append("\n#").append(Emissora.escapa(l.id)).append('\t').append(Emissora.escapa(l.nom)).append('\t').append(Emissora.escapa(l.logo));
            for (String id : l.ids) sb.append('\t').append(Emissora.escapa(id));
        }
        return sb.toString();
    }

    static Musica descodifica(String s) {
        List<Llista> ll = new ArrayList<>();
        if (s == null || s.isEmpty()) return new Musica();
        for (String linia : s.split("\n")) {
            if (!linia.startsWith("#")) continue;
            String[] c = linia.substring(1).split("\t", -1);
            if (c.length < 4) continue;
            List<String> ids = new ArrayList<>();
            for (int i = 3; i < c.length; i++) ids.add(Emissora.desescapa(c[i]));
            ll.add(new Llista(Emissora.desescapa(c[0]), Emissora.desescapa(c[1]), Emissora.desescapa(c[2]), ids));
        }
        return new Musica(Emissora.descodifica(s), ll);
    }

    @Override
    public boolean equals(Object o) {
        return o instanceof Musica && new ArrayList<>(cancons.values()).equals(new ArrayList<>(((Musica) o).cancons.values()))
            && new ArrayList<>(llistes.values()).equals(new ArrayList<>(((Musica) o).llistes.values()));
    }

    @Override
    public int hashCode() {
        return Objects.hash(cancons.keySet(), llistes.keySet());
    }
}
