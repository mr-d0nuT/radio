package cat.mrdonut.radio;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Tot el que el cotxe pot navegar: preferides, recents, la graella
 * d'emissores, les emissores de cada país (com les banderes de l'app), els
 * podcasts (amb els episodis de cada canal), els episodis baixats, la música de
 * Spotyseek (Musica) i el resultat de la darrera cerca.
 *
 * Els ids del cotxe són "llista/id": així se sap de quina llista surt el que
 * sona, i el següent i l'anterior s'hi queden dins. Sense Android, per poder-ho
 * provar a l'ordinador.
 */
final class Cataleg {

    static final String PREFERIDES = "pref";
    static final String RECENTS = "rec";
    static final String EMISSORES = "totes";
    static final String PODCASTS = "pod";
    static final String BAIXATS = "baix";
    static final String CERCA = "cerca";
    /** La pestanya de Spotyseek; les seves llistes són "mus:<id>". */
    static final String MUSICA = "musica";
    /** La pestanya del DJ. El que s'hi toca és "dj/<què>" (Musica.quePunxa). */
    static final String DJ = "dj";
    private static final String LLISTA_MUSICA = "mus:";
    private static final String DARRER = "darrer";
    private static final String CANAL = "canal:";
    private static final String PAIS = "pais:";
    /** De quin país és la graella que ens ha passat la web. */
    private static final String REGIO = "regio";

    static final int MAX_RECENTS = 12;
    static final int MAX_EMISSORES = 200;
    /** El mateix màxim que la web (MAX_FAVS a index.html). */
    static final int MAX_PREFERIDES = 10;
    private static final int MAX_LLISTA = 100;
    private static final int MAX_CERCA = 25;

    /** Llistes que es desen, per ordre de cerca. */
    private static final String[] DESADES = { PREFERIDES, RECENTS, EMISSORES, PODCASTS, BAIXATS };
    private static final String AFEGIR = "+afegir", TREURE = "+treure";

    private final Map<String, List<Emissora>> llistes = new HashMap<>();
    /** Episodis de cada canal (per id de canal): només a la memòria, es tornen a llegir. */
    private final Map<String, List<Emissora>> episodis = new HashMap<>();
    /** Les emissores dels altres països (per codi): també només a la memòria. */
    private final Map<String, List<Emissora>> paisos = new HashMap<>();
    private String regioWeb = null;
    /** El darrer que s'ha fet sonar aquí, sigui el que sigui: és el que torna amb un play. */
    private String darrer = null;
    private Musica musica = new Musica();
    /** El cor tocat al cotxe, per quan torni la web. */
    private final List<Emissora> afegir = new ArrayList<>(), treure = new ArrayList<>();

    Cataleg() {
        for (String k : DESADES) llistes.put(k, new ArrayList<>());
        llistes.put(CERCA, new ArrayList<>());
    }

    Cataleg(String desat) {
        this();
        if (desat == null) return;
        String llista = null;
        StringBuilder tros = new StringBuilder();
        for (String linia : (desat + "\n#").split("\n")) {
            if (linia.startsWith("#")) {
                if (REGIO.equals(llista)) {
                    String r = tros.toString().trim();
                    regioWeb = Paisos.conegut(r) ? r : null;
                } else if (DARRER.equals(llista)) {
                    darrer = tros.toString().trim();
                    if (darrer.isEmpty()) darrer = null;
                } else if (llista != null) {
                    List<Emissora> l = Emissora.descodifica(tros.toString());
                    if (AFEGIR.equals(llista)) afegir.addAll(l);
                    else if (TREURE.equals(llista)) treure.addAll(l);
                    else if (llistes.containsKey(llista) && !CERCA.equals(llista)) llistes.put(llista, neta(l, limit(llista)));
                }
                llista = linia.substring(1);
                tros.setLength(0);
            } else {
                tros.append(linia).append('\n');
            }
        }
    }

    /** Tot el que cal desar, en un sol text. */
    String codifica() {
        StringBuilder sb = new StringBuilder();
        for (String k : DESADES) sb.append('#').append(k).append('\n').append(Emissora.codifica(llistes.get(k)));
        sb.append('#').append(AFEGIR).append('\n').append(Emissora.codifica(afegir));
        sb.append('#').append(TREURE).append('\n').append(Emissora.codifica(treure));
        if (regioWeb != null) sb.append('#').append(REGIO).append('\n').append(regioWeb).append('\n');
        if (darrer != null) sb.append('#').append(DARRER).append('\n').append(darrer).append('\n');
        return sb.toString();
    }

    private static int limit(String llista) {
        if (RECENTS.equals(llista)) return MAX_RECENTS;
        if (EMISSORES.equals(llista)) return MAX_EMISSORES;
        if (CERCA.equals(llista)) return MAX_CERCA;
        return MAX_LLISTA;
    }

    /** Sense res invàlid ni repetit, i no més de `max`. */
    private static List<Emissora> neta(List<Emissora> l, int max) {
        List<Emissora> out = new ArrayList<>();
        Set<String> vistos = new LinkedHashSet<>();
        if (l == null) return out;
        for (Emissora e : l) {
            if (out.size() >= max) break;
            if (e != null && e.valida() && vistos.add(e.id)) out.add(e);
        }
        return out;
    }

    private boolean posa(String llista, List<Emissora> l) {
        List<Emissora> nova = neta(l, limit(llista));
        if (nova.equals(llistes.get(llista))) return false;
        llistes.put(llista, nova);
        return true;
    }

    boolean posaPreferides(List<Emissora> l) {
        return posa(PREFERIDES, l);
    }

    boolean posaEmissores(List<Emissora> l) {
        return posa(EMISSORES, l);
    }

    /** La graella de la web i el país d'on és (un dels de Paisos; si no, de cap). */
    boolean posaEmissores(List<Emissora> l, String regio) {
        boolean canvi = posa(EMISSORES, l);
        String r = Paisos.conegut(regio) ? regio : null;
        if (r == null ? regioWeb == null : r.equals(regioWeb)) return canvi;
        regioWeb = r;
        return true;
    }

    String regioWeb() {
        return regioWeb;
    }

    /** Les emissores d'un país que no és el de la web, baixades de Radio Browser. */
    void posaPais(String codi, List<Emissora> l) {
        if (Paisos.conegut(codi)) paisos.put(codi, neta(l, MAX_LLISTA));
    }

    boolean posaPodcasts(List<Emissora> l) {
        return posa(PODCASTS, l);
    }

    boolean posaBaixats(List<Emissora> l) {
        return posa(BAIXATS, l);
    }

    boolean posaCerca(List<Emissora> l) {
        return posa(CERCA, l);
    }

    void posaEpisodis(String canal, List<Emissora> l) {
        if (canal != null) episodis.put(canal, neta(l, MAX_LLISTA));
    }

    List<Emissora> preferides() {
        return new ArrayList<>(llistes.get(PREFERIDES));
    }

    List<Emissora> recents() {
        return new ArrayList<>(llistes.get(RECENTS));
    }

    /** Ha sonat (aquí o a la web): al davant de les recents. Diu si ha canviat res. */
    boolean haSonat(Emissora e) {
        // Les cançons no: són a la seva pestanya, i de seguida taparien les emissores
        if (e == null || !e.valida() || e.esCanal() || e.esCanco()) return false;
        List<Emissora> r = llistes.get(RECENTS);
        if (!r.isEmpty() && r.get(0).equals(e)) return false;
        List<Emissora> nova = new ArrayList<>();
        nova.add(e);
        for (Emissora x : r) if (!x.id.equals(e.id)) nova.add(x);
        llistes.put(RECENTS, neta(nova, MAX_RECENTS));
        return true;
    }

    // ---------- La música de Spotyseek ----------

    Musica musica() {
        return musica;
    }

    /** Diu si ha canviat res. Es desa a part (CatalegDesat): és llarga i canvia poc. */
    boolean posaMusica(Musica m) {
        if (m == null || m.equals(musica)) return false;
        musica = m;
        return true;
    }

    /** El que s'ha engegat ara mateix. Diu si ha canviat. */
    boolean posaDarrer(String idMedia) {
        if (idMedia == null || idMedia.indexOf('\n') >= 0 || idMedia.equals(darrer)) return false;
        darrer = idMedia;
        return true;
    }

    static boolean esDJ(String idMedia) {
        return idMedia != null && idMedia.startsWith(DJ + "/");
    }

    static String llistaDeMusica(String id) {
        return LLISTA_MUSICA + id.replace("%", "%25").replace("/", "%2F");
    }

    /** La llista de Spotyseek d'una carpeta del cotxe, o null si no n'és cap. */
    static String musicaDeLlista(String llista) {
        if (llista == null || !llista.startsWith(LLISTA_MUSICA) || llista.indexOf('/') >= 0) return null;
        return llista.substring(LLISTA_MUSICA.length()).replace("%2F", "/").replace("%25", "%");
    }

    // ---------- Ids del cotxe ----------

    static String idMedia(String llista, String id) {
        return llista + "/" + id;
    }

    static String llistaDeCanal(String canal) {
        return CANAL + canal.replace("%", "%25").replace("/", "%2F");
    }

    static boolean esLlistaDeCanal(String llista) {
        return llista != null && llista.startsWith(CANAL) && llista.indexOf('/') < 0;
    }

    static String canalDeLlista(String llista) {
        if (!esLlistaDeCanal(llista)) return null;
        return llista.substring(CANAL.length()).replace("%2F", "/").replace("%25", "%");
    }

    static String llistaDePais(String codi) {
        return PAIS + codi;
    }

    /** El país d'una carpeta de país ("pais:ES"), o null si no n'és cap. */
    static String paisDeLlista(String llista) {
        if (llista == null || !llista.startsWith(PAIS)) return null;
        String codi = llista.substring(PAIS.length());
        return Paisos.conegut(codi) ? codi : null;
    }

    /** El canal d'on surt un id d'episodi ("canal:X/ep"), o null. */
    static String canalDeIdMedia(String idMedia) {
        String[] p = parteix(idMedia);
        return p == null ? null : canalDeLlista(p[0]);
    }

    private static String[] parteix(String idMedia) {
        if (idMedia == null) return null;
        int i = idMedia.indexOf('/');
        if (i <= 0) return null;
        return new String[] { idMedia.substring(0, i), idMedia.substring(i + 1) };
    }

    /** Els elements d'una llista del cotxe, o null si no n'és cap. */
    List<Emissora> llista(String llista) {
        if (llista == null) return null;
        if (esLlistaDeCanal(llista)) {
            List<Emissora> l = episodis.get(canalDeLlista(llista));
            return l == null ? null : new ArrayList<>(l);
        }
        String mus = musicaDeLlista(llista);
        if (mus != null) return musica.cancons(mus);
        String pais = paisDeLlista(llista);
        if (pais != null) {
            // El de l'app és la seva graella (amb les pròpies); els altres, els baixats.
            if (pais.equals(regioWeb) && !llistes.get(EMISSORES).isEmpty()) return new ArrayList<>(llistes.get(EMISSORES));
            List<Emissora> l = paisos.get(pais);
            return l == null ? null : new ArrayList<>(l);
        }
        List<Emissora> l = llistes.get(llista);
        return l == null ? null : new ArrayList<>(l);
    }

    private static Emissora busca(List<Emissora> l, String id) {
        if (l == null) return null;
        for (Emissora e : l) if (e.id.equals(id)) return e;
        return null;
    }

    Emissora troba(String idMedia) {
        String[] p = parteix(idMedia);
        if (p == null) return null;
        Emissora e = busca(llista(p[0]), p[1]);
        if (e != null) return e;
        // Ja no hi és en aquella llista (s'ha tret de preferides, per exemple): a qualsevol altra.
        for (String k : DESADES) if ((e = busca(llistes.get(k), p[1])) != null) return e;
        e = busca(llistes.get(CERCA), p[1]);
        if (e != null) return e;
        for (List<Emissora> l : episodis.values()) if ((e = busca(l, p[1])) != null) return e;
        for (List<Emissora> l : paisos.values()) if ((e = busca(l, p[1])) != null) return e;
        return musica.canco(p[1]);
    }

    private String llistaPerDefecte() {
        return llistes.get(PREFERIDES).isEmpty() ? RECENTS : PREFERIDES;
    }

    /** Una llista tal com sona: la música, barrejada si hi ha llavor. */
    List<Emissora> enOrdre(String llista, long llavor) {
        List<Emissora> l = llista(llista);
        return l != null && llavor != 0 && musicaDeLlista(llista) != null ? Musica.barreja(l, llavor) : l;
    }

    /** L'id de la que ve `delta` llocs més enllà, dins la mateixa llista i donant la volta. */
    String veina(String idMedia, int delta) {
        return veina(idMedia, delta, 0);
    }

    /** El mateix, amb la música barrejada: cada `llavor` és un ordre, sempre el mateix. 0: en ordre. */
    String veina(String idMedia, int delta, long llavor) {
        String[] p = parteix(idMedia);
        String nomLlista = p != null && llista(p[0]) != null ? p[0] : llistaPerDefecte();
        List<Emissora> l = new ArrayList<>();
        for (Emissora e : enOrdre(nomLlista, llavor)) if (!e.esCanal()) l.add(e);
        if (l.isEmpty()) return null;
        int i = -1;
        if (p != null && p[0].equals(nomLlista)) {
            for (int k = 0; k < l.size(); k++) if (l.get(k).id.equals(p[1])) i = k;
        }
        int n = l.size();
        int j = i < 0 ? (delta > 0 ? 0 : n - 1) : ((i + delta) % n + n) % n;
        return idMedia(nomLlista, l.get(j).id);
    }

    /** Què fer sonar amb un play sense res triat: la darrera que va sonar, o la primera preferida. */
    String perReprendre() {
        if (darrer != null && (esDJ(darrer) ? musica.esPotPunxar() : troba(darrer) != null)) return darrer;
        List<Emissora> r = llistes.get(RECENTS);
        if (!r.isEmpty()) return idMedia(RECENTS, r.get(0).id);
        List<Emissora> p = llistes.get(PREFERIDES);
        if (!p.isEmpty()) return idMedia(PREFERIDES, p.get(0).id);
        return null;
    }

    // ---------- Cerca (el botó de cercar i la veu) ----------

    static String clau(String s) {
        if (s == null) return "";
        String n = Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return n.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]", "");
    }

    /** Tot el que pot sonar i té aquest nom, sense repetir. */
    List<String> cercaLlista(String consulta) {
        List<String> out = new ArrayList<>();
        String q = clau(consulta);
        if (q.isEmpty()) return out;
        Set<String> vistos = new LinkedHashSet<>();
        List<String> ordre = new ArrayList<>(java.util.Arrays.asList(DESADES));
        ordre.add(CERCA);
        for (String k : ordre) {
            for (Emissora e : llistes.get(k)) {
                if (e.esCanal() || !clau(e.nom).contains(q) || !vistos.add(e.id)) continue;
                out.add(idMedia(k, e.id));
                if (out.size() >= MAX_CERCA) return out;
            }
        }
        // I la música: «posa <llista>» comença per la primera; després, cada cançó pel nom o per qui la canta
        for (Musica.Llista l : musica.llistes()) {
            if (clau(l.nom).equals(q) && !l.ids.isEmpty()) out.add(0, idMedia(llistaDeMusica(l.id), l.ids.get(0)));
        }
        for (Emissora e : musica.cancons(Musica.TOTES)) {
            if (out.size() >= MAX_CERCA) break;
            if (clau(e.subtitol + e.nom).contains(q) || clau(e.nom + e.subtitol).contains(q)) out.add(idMedia(llistaDeMusica(Musica.TOTES), e.id));
        }
        return out;
    }

    /** Per a la veu: la primera que hi vagi; si no n'hi ha cap, la de reprendre. */
    String cerca(String consulta) {
        List<String> r = cercaLlista(consulta);
        return r.isEmpty() ? perReprendre() : r.get(0);
    }

    // ---------- Logos (LogosProvider) ----------

    /** Una emissora coneguda, sigui a la llista que sigui; null si no en sabem res. */
    Emissora perId(String id) {
        if (id == null) return null;
        List<List<Emissora>> totes = new ArrayList<>(llistes.values());
        totes.addAll(episodis.values());
        totes.addAll(paisos.values());
        for (List<Emissora> l : totes) {
            Emissora e = busca(l, id);
            if (e != null) return e;
        }
        return musica.perId(id);
    }

    // ---------- El cor ----------

    boolean esPreferida(String id) {
        return musica.esPreferida(id) || busca(llistes.get(PREFERIDES), id) != null;
    }

    /** 1 si ara és preferida, -1 si s'ha tret, 0 si no s'ha pogut (no és emissora, o no hi cap). */
    int commutaPreferida(Emissora e) {
        if (e == null || !e.valida()) return 0;
        if (e.esCanco()) {
            // Les cançons tenen les seves preferides, sense límit
            if (!Musica.potSerPreferida(e.id)) return 0;
            treuId(afegir, e.id);
            treuId(treure, e.id);
            boolean ara = !musica.esPreferida(e.id);
            musica = musica.ambPreferida(e.id, ara);
            (ara ? afegir : treure).add(e);
            return ara ? 1 : -1;
        }
        if (e.tipus != Emissora.EMISSORA) return 0;
        List<Emissora> p = new ArrayList<>(llistes.get(PREFERIDES));
        treuId(afegir, e.id);
        treuId(treure, e.id);
        if (treuId(p, e.id)) {
            llistes.put(PREFERIDES, p);
            treure.add(e);
            return -1;
        }
        if (p.size() >= MAX_PREFERIDES) return 0;
        p.add(e);
        llistes.put(PREFERIDES, p);
        afegir.add(e);
        return 1;
    }

    private static boolean treuId(List<Emissora> l, String id) {
        for (int i = 0; i < l.size(); i++) {
            if (l.get(i).id.equals(id)) {
                l.remove(i);
                return true;
            }
        }
        return false;
    }

    static final class Pendents {
        final List<Emissora> afegir, treure;

        Pendents(List<Emissora> afegir, List<Emissora> treure) {
            this.afegir = afegir;
            this.treure = treure;
        }
    }

    /** El que s'ha tocat al cotxe i la web encara no sap; després ja no hi és. */
    Pendents prenPendents() {
        Pendents p = new Pendents(new ArrayList<>(afegir), new ArrayList<>(treure));
        afegir.clear();
        treure.clear();
        return p;
    }

    boolean tePendents() {
        return !afegir.isEmpty() || !treure.isEmpty();
    }
}
