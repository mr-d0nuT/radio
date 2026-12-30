package cat.mrdonut.radio;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import org.junit.Test;

/** Android Auto: el que el cotxe veu i què sona quan s'hi toca, sense Android. */
public class CotxeTest {

    private static Emissora em(String id, String nom) {
        return new Emissora(id, nom, "https://logo/" + id + ".png", "Catalunya", "https://st/" + id,
            Collections.singletonList("https://st/" + id));
    }

    private static List<Emissora> llista(Emissora... e) {
        return new ArrayList<>(Arrays.asList(e));
    }

    // ---------- Emissora ----------

    @Test
    public void unaEmissoraNomesSonaPerHttp() {
        Emissora e = new Emissora("a", "A", "", "", "http://x/a",
            Arrays.asList("https://x/a", "file:///etc/passwd", "javascript:x", "", null, "https://x/a", "http://x/a"));
        assertEquals(Arrays.asList("https://x/a", "http://x/a"), e.fonts);
        assertTrue(e.valida());
    }

    @Test
    public void senseFontsFaServirLUrl() {
        Emissora e = new Emissora("a", "A", null, null, "https://x/a", null);
        assertEquals(Collections.singletonList("https://x/a"), e.fonts);
        assertEquals("", e.logo);
        assertEquals("", e.subtitol);
    }

    @Test
    public void senseIdOSenseSoNoEsValida() {
        assertFalse(new Emissora("", "A", "", "", "https://x/a", null).valida());
        assertFalse(new Emissora(null, "A", "", "", "https://x/a", null).valida());
        assertFalse(new Emissora("a", "A", "", "", "ftp://x/a", null).valida());
    }

    @Test
    public void esDesaIEsRecuperaTalQual() {
        Emissora rara = new Emissora("id\tamb\ntot", "Ràdio \\ «Sant Boi»\tFM", "https://l/ò.png", "País\nnou",
            "https://x/1", Arrays.asList("https://x/1", "https://x/2?a=1\tb"));
        List<Emissora> abans = llista(rara, em("b", "B"));
        List<Emissora> despres = Emissora.descodifica(Emissora.codifica(abans));
        assertEquals(abans, despres);
    }

    @Test
    public void unDesatEspatllatNoTombaRes() {
        assertTrue(Emissora.descodifica(null).isEmpty());
        assertTrue(Emissora.descodifica("").isEmpty());
        // Línies que no són emissores, i una de bona enmig.
        String bona = Emissora.codifica(llista(em("b", "B")));
        List<Emissora> r = Emissora.descodifica("brossa\n\t\t\n" + bona + "\nmés\tbrossa\\");
        assertEquals(llista(em("b", "B")), r);
    }

    // ---------- Catàleg: preferides i recents ----------

    @Test
    public void lesPreferidesSonLesDeLaWebEnElMateixOrdre() {
        Cataleg c = new Cataleg();
        assertTrue(c.posaPreferides(llista(em("b", "B"), em("a", "A"))));
        assertEquals(llista(em("b", "B"), em("a", "A")), c.preferides());
        // Les mateixes: no ha canviat res, el cotxe no cal que es refresqui.
        assertFalse(c.posaPreferides(llista(em("b", "B"), em("a", "A"))));
    }

    @Test
    public void lesPreferidesDolentesOrepetidesFora() {
        Cataleg c = new Cataleg();
        c.posaPreferides(llista(em("a", "A"), new Emissora("", "X", "", "", "https://x", null), em("a", "A2"), null));
        assertEquals(llista(em("a", "A")), c.preferides());
    }

    @Test
    public void elQueSonaVaAlDavantDeRecents() {
        Cataleg c = new Cataleg();
        assertTrue(c.haSonat(em("a", "A")));
        assertTrue(c.haSonat(em("b", "B")));
        assertTrue(c.haSonat(em("a", "A")));
        assertEquals(llista(em("a", "A"), em("b", "B")), c.recents());
        // Ja era la primera: res de nou.
        assertFalse(c.haSonat(em("a", "A")));
        assertFalse(c.haSonat(null));
        assertFalse(c.haSonat(new Emissora("", "X", "", "", "https://x", null)));
    }

    @Test
    public void unaRecentQueTornaASonarSActualitza() {
        Cataleg c = new Cataleg();
        c.haSonat(em("a", "A"));
        Emissora nova = new Emissora("a", "A nou nom", "", "", "https://st/a", null);
        assertTrue(c.haSonat(nova));
        assertEquals("A nou nom", c.recents().get(0).nom);
    }

    @Test
    public void recentsNoCreixSensePara() {
        Cataleg c = new Cataleg();
        for (int i = 0; i < 30; i++) c.haSonat(em("e" + i, "E" + i));
        assertEquals(Cataleg.MAX_RECENTS, c.recents().size());
        assertEquals("e29", c.recents().get(0).id);
    }

    @Test
    public void esDesaIEsRecuperaElCataleg() {
        Cataleg c = new Cataleg();
        c.posaPreferides(llista(em("a", "A"), em("b", "B")));
        c.haSonat(em("c", "C"));
        Cataleg d = new Cataleg(c.codifica());
        assertEquals(c.preferides(), d.preferides());
        assertEquals(c.recents(), d.recents());
    }

    // ---------- El que es veu al cotxe ----------

    @Test
    public void cadaLlistaTeElsSeusIds() {
        Cataleg c = new Cataleg();
        c.posaPreferides(llista(em("a", "A")));
        c.haSonat(em("a", "A"));
        assertEquals("pref/a", Cataleg.idMedia(Cataleg.PREFERIDES, "a"));
        assertEquals(llista(em("a", "A")), c.llista(Cataleg.PREFERIDES));
        assertEquals(llista(em("a", "A")), c.llista(Cataleg.RECENTS));
        assertNull(c.llista("res"));
        assertNull(c.llista(null));
    }

    @Test
    public void unIdDelCotxeTrobaLEmissora() {
        Cataleg c = new Cataleg();
        c.posaPreferides(llista(em("a", "A"), em("x/y", "Amb barra")));
        c.haSonat(em("r", "R"));
        assertEquals("A", c.troba("pref/a").nom);
        assertEquals("Amb barra", c.troba("pref/x/y").nom);
        assertEquals("R", c.troba("rec/r").nom);
        // Si ja no hi és en aquella llista, es busca a l'altra.
        assertEquals("R", c.troba("pref/r").nom);
        assertNull(c.troba("pref/cap"));
        assertNull(c.troba(null));
        assertNull(c.troba("sensebarra"));
    }

    @Test
    public void seguentIAnteriorDinsDeLaMateixaLlistaIDonantLaVolta() {
        Cataleg c = new Cataleg();
        c.posaPreferides(llista(em("a", "A"), em("b", "B"), em("c", "C")));
        c.haSonat(em("r1", "R1"));
        c.haSonat(em("r2", "R2"));
        assertEquals("pref/b", c.veina("pref/a", 1));
        assertEquals("pref/a", c.veina("pref/c", 1));
        assertEquals("pref/c", c.veina("pref/a", -1));
        // A recents, r2 és la primera i r1 la segona.
        assertEquals("rec/r1", c.veina("rec/r2", 1));
    }

    @Test
    public void seguentSenseResSonantComencaPerLesPreferides() {
        Cataleg c = new Cataleg();
        c.haSonat(em("r", "R"));
        // Sense preferides, les recents.
        assertEquals("rec/r", c.veina(null, 1));
        c.posaPreferides(llista(em("a", "A"), em("b", "B")));
        assertEquals("pref/a", c.veina(null, 1));
        assertEquals("pref/b", c.veina(null, -1));
        // Una que ja no hi és: també des del principi.
        assertEquals("pref/a", c.veina("pref/esborrada", 1));
        assertNull(new Cataleg().veina(null, 1));
    }

    @Test
    public void perReprendreLaDarreraQueVaSonar() {
        Cataleg c = new Cataleg();
        assertNull(c.perReprendre());
        c.posaPreferides(llista(em("a", "A")));
        assertEquals("pref/a", c.perReprendre());
        c.haSonat(em("r", "R"));
        assertEquals("rec/r", c.perReprendre());
    }

    @Test
    public void laVeuBuscaPelNomSenseAccentsNiMajuscules() {
        Cataleg c = new Cataleg();
        c.posaPreferides(llista(em("a", "Ràdio Sant Boi"), em("b", "Catalunya Ràdio")));
        c.haSonat(em("r", "RAC 1"));
        assertEquals("pref/b", c.cerca("catalunya radio"));
        assertEquals("rec/r", c.cerca("rac1"));
        assertEquals("pref/a", c.cerca("SANT BOI"));
        // Res que hi vagi: la de reprendre, que alguna cosa ha de sonar.
        assertEquals("rec/r", c.cerca("emissora que no existeix"));
        assertEquals("rec/r", c.cerca(""));
        assertEquals("rec/r", c.cerca(null));
    }

    @Test
    public void unaEmissoraPerIdSiguiOnSigui() {
        Cataleg c = new Cataleg();
        c.posaPreferides(llista(em("a", "A")));
        c.haSonat(em("r", "R"));
        c.posaEpisodis("p", llista(ep("e", "E", "")));
        assertEquals("A", c.perId("a").nom);
        assertEquals("R", c.perId("r").nom);
        assertEquals("E", c.perId("e").nom);
        // Només les que coneixem: el proveïdor de caràtules no és un proxy obert.
        assertNull(c.perId("cap"));
        assertNull(c.perId(null));
    }

    // ---------- Qui sona: la web o el reproductor de l'app ----------

    @Test
    public void ambLaWebVivaIAmbEmissoraManaLaWeb() {
        assertEquals(QuiSona.Qui.WEB, QuiSona.perBoto(false, true, true, false));
        assertEquals(QuiSona.Qui.WEB, QuiSona.perTria(false, true, false));
    }

    @Test
    public void senseWebSonaLApp() {
        assertEquals(QuiSona.Qui.NATIU, QuiSona.perBoto(false, false, false, false));
        assertEquals(QuiSona.Qui.NATIU, QuiSona.perBoto(false, false, true, false));
        assertEquals(QuiSona.Qui.NATIU, QuiSona.perTria(false, false, false));
    }

    @Test
    public void laWebVivaPeroSenseResCarregatNoPotFerPlay() {
        assertEquals(QuiSona.Qui.NATIU, QuiSona.perBoto(false, true, false, false));
        // Triar una emissora sí: la web la pot fer sonar.
        assertEquals(QuiSona.Qui.WEB, QuiSona.perTria(false, true, false));
    }

    @Test
    public void siJaSonaLAppSegueixManantLApp() {
        assertEquals(QuiSona.Qui.NATIU, QuiSona.perBoto(true, true, true, false));
        assertEquals(QuiSona.Qui.NATIU, QuiSona.perTria(true, true, false));
    }

    @Test
    public void elQueEsFaAlCotxeSonaALApp() {
        // Per cable, Android Auto no porta al cotxe el so del WebView: sonava
        // pel mòbil (7-12-2026). El que es tria o es toca al cotxe ho fa sonar
        // l'app, encara que la web sigui viva i tingui emissora.
        assertEquals(QuiSona.Qui.NATIU, QuiSona.perBoto(false, true, true, true));
        assertEquals(QuiSona.Qui.NATIU, QuiSona.perTria(false, true, true));
    }

    @Test
    public void quinesOrdresVenenDelCotxe() {
        assertTrue(QuiSona.esCotxe("com.google.android.projection.gearhead", false));
        // Amb el mòbil en mode cotxe, qualsevol ordre (el volant, l'assistent).
        assertTrue(QuiSona.esCotxe("com.google.android.googlequicksearchbox", true));
        assertFalse(QuiSona.esCotxe("com.android.systemui", false));
        assertFalse(QuiSona.esCotxe(null, false));
    }

    // ---------- Intents: d'un stream caigut al següent ----------

    @Test
    public void provaCadaFontIDonaLaVoltaLesVegadesQueToca() {
        Intents i = new Intents(Arrays.asList("u1", "u2"), 2);
        assertEquals("u1", i.seguent());
        assertEquals("u2", i.seguent());
        assertEquals("u1", i.seguent());
        assertEquals("u2", i.seguent());
        assertNull(i.seguent());
        assertNull(i.seguent());
    }

    @Test
    public void quanHaSonatTornaAComencarElCompte() {
        Intents i = new Intents(Arrays.asList("u1", "u2"), 1);
        assertEquals("u1", i.seguent());
        assertEquals("u2", i.seguent());
        // u2 ha sonat una estona i després ha caigut: torna a tenir totes les fonts.
        i.haSonat();
        assertEquals("u2", i.seguent());
        assertEquals("u1", i.seguent());
        assertNull(i.seguent());
    }

    @Test
    public void senseFontsNoHiHaIntents() {
        assertNull(new Intents(Collections.emptyList(), 3).seguent());
        assertNull(new Intents(null, 3).seguent());
    }

    // ---------- Podcasts, emissores de la graella, baixats i cerca ----------

    private static Emissora ep(String id, String nom, String baixada) {
        return new Emissora(Emissora.EPISODI, id, nom, "https://art/" + id, "El programa", "https://ep/" + id, baixada,
            Collections.singletonList("https://ep/" + id));
    }

    private static Emissora canal(String id, String nom) {
        return new Emissora(Emissora.CANAL, id, nom, "https://art/" + id, "", "https://feed/" + id, "", null);
    }

    @Test
    public void unCanalEsValidSiTeFeedIUnEpisodiSiTeSo() {
        assertTrue(canal("p", "P").valida());
        assertTrue(canal("p", "P").esCanal());
        assertFalse(new Emissora(Emissora.CANAL, "p", "P", "", "", "ftp://feed", "", null).valida());
        assertTrue(ep("e", "E", "").esEpisodi());
        assertTrue(ep("e", "E", "").valida());
        // La baixada és un nom de fitxer: només 16 hex, o res.
        assertEquals("0123456789abcdef", ep("e", "E", "0123456789abcdef").baixada);
        assertEquals("", ep("e", "E", "../../etc/passwd").baixada);
    }

    @Test
    public void totsElsTipusEsDesenIEsRecuperen() {
        List<Emissora> abans = llista(em("a", "A"), ep("e", "E", "0123456789abcdef"), canal("p", "P"));
        assertEquals(abans, Emissora.descodifica(Emissora.codifica(abans)));
    }

    @Test
    public void lesLlistesDeLaWebAlCotxe() {
        Cataleg c = new Cataleg();
        assertTrue(c.posaEmissores(llista(em("a", "A"), em("b", "B"))));
        assertTrue(c.posaPodcasts(llista(canal("p", "P"), ep("e", "E", ""))));
        assertTrue(c.posaBaixats(llista(ep("d", "D", "0123456789abcdef"))));
        assertEquals(2, c.llista(Cataleg.EMISSORES).size());
        assertEquals(2, c.llista(Cataleg.PODCASTS).size());
        assertEquals(1, c.llista(Cataleg.BAIXATS).size());
        assertFalse(c.posaEmissores(llista(em("a", "A"), em("b", "B"))));
        // Les emissores de la graella poden ser milers: al cotxe, les primeres.
        List<Emissora> moltes = new ArrayList<>();
        for (int i = 0; i < 1000; i++) moltes.add(em("e" + i, "E" + i));
        c.posaEmissores(moltes);
        assertEquals(Cataleg.MAX_EMISSORES, c.llista(Cataleg.EMISSORES).size());
        Cataleg d = new Cataleg(c.codifica());
        assertEquals(c.llista(Cataleg.PODCASTS), d.llista(Cataleg.PODCASTS));
        assertEquals(c.llista(Cataleg.BAIXATS), d.llista(Cataleg.BAIXATS));
        assertEquals(c.llista(Cataleg.EMISSORES), d.llista(Cataleg.EMISSORES));
    }

    @Test
    public void elsEpisodisDUnCanalTenenLaSevaLlista() {
        Cataleg c = new Cataleg();
        c.posaPodcasts(llista(canal("ap-1/2", "P")));
        String clau = Cataleg.llistaDeCanal("ap-1/2");
        assertTrue(Cataleg.esLlistaDeCanal(clau));
        assertEquals("ap-1/2", Cataleg.canalDeLlista(clau));
        assertFalse(Cataleg.esLlistaDeCanal(Cataleg.PODCASTS));
        assertNull(c.llista(clau));
        c.posaEpisodis("ap-1/2", llista(ep("e1", "E1", ""), ep("e2", "E2", "")));
        assertEquals(2, c.llista(clau).size());
        String id = Cataleg.idMedia(clau, "e1");
        assertEquals("E1", c.troba(id).nom);
        assertEquals(Cataleg.idMedia(clau, "e2"), c.veina(id, 1));
        // Si l'id és d'un canal encara sense llegir, se sap quin canal cal llegir.
        assertEquals("ap-1/2", Cataleg.canalDeIdMedia(Cataleg.idMedia(Cataleg.llistaDeCanal("ap-1/2"), "x")));
        assertNull(Cataleg.canalDeIdMedia("pref/a"));
    }

    @Test
    public void unCanalNoEsSonaPeroEsTroba() {
        Cataleg c = new Cataleg();
        c.posaPodcasts(llista(canal("p", "P"), ep("e", "E", "")));
        assertEquals("E", c.troba("pod/e").nom);
        // Seguent/anterior salten els canals: només el que pot sonar.
        assertEquals("pod/e", c.veina("pod/e", 1));
    }

    @Test
    public void laCercaMiraArreuIDonaElQueEsPotSonar() {
        Cataleg c = new Cataleg();
        c.posaPreferides(llista(em("a", "Ràdio Sant Boi")));
        c.posaEmissores(llista(em("a", "Ràdio Sant Boi"), em("b", "Ràdio Tordera")));
        c.posaPodcasts(llista(canal("p", "Ràdio i programes"), ep("e", "La ràdio d'abans", "")));
        List<String> r = c.cercaLlista("radio");
        // Cada emissora un sol cop, i els canals (que no sonen) fora.
        assertEquals(Arrays.asList("pref/a", "totes/b", "pod/e"), r);
        c.posaCerca(llista(em("z", "Ràdio Zeta")));
        assertEquals("Ràdio Zeta", c.troba("cerca/z").nom);
    }

    @Test
    public void elCorDelCotxeGuardaElQueLaWebHaDAplicar() {
        Cataleg c = new Cataleg();
        c.posaPreferides(llista(em("a", "A")));
        assertTrue(c.esPreferida("a"));
        assertEquals(-1, c.commutaPreferida(em("a", "A")));
        assertFalse(c.esPreferida("a"));
        assertEquals(1, c.commutaPreferida(em("b", "B")));
        assertTrue(c.esPreferida("b"));
        // Els episodis i els canals no són preferides d'emissora.
        assertEquals(0, c.commutaPreferida(ep("e", "E", "")));
        Cataleg.Pendents p = c.prenPendents();
        assertEquals(llista(em("b", "B")), p.afegir);
        assertEquals(llista(em("a", "A")), p.treure);
        // Ja s'han pres: no hi tornen a ser.
        assertTrue(c.prenPendents().afegir.isEmpty());
    }

    @Test
    public void elCorDuesVegadesNoDeixaRes() {
        Cataleg c = new Cataleg();
        c.commutaPreferida(em("b", "B"));
        c.commutaPreferida(em("b", "B"));
        Cataleg.Pendents p = c.prenPendents();
        assertTrue(p.afegir.isEmpty());
        assertEquals(llista(em("b", "B")), p.treure);
    }

    @Test
    public void elCorNoPassaDelMaximDePreferides() {
        Cataleg c = new Cataleg();
        List<Emissora> deu = new ArrayList<>();
        for (int i = 0; i < Cataleg.MAX_PREFERIDES; i++) deu.add(em("e" + i, "E" + i));
        c.posaPreferides(deu);
        assertEquals(0, c.commutaPreferida(em("x", "X")));
        assertFalse(c.esPreferida("x"));
    }

    @Test
    public void elsPendentsEsDesen() {
        Cataleg c = new Cataleg();
        c.commutaPreferida(em("b", "B"));
        Cataleg d = new Cataleg(c.codifica());
        assertEquals(llista(em("b", "B")), d.prenPendents().afegir);
    }

    // ---------- Dormir ----------

    @Test
    public void elRellotgeDeDormirFaLaRoda() {
        assertEquals(15, Dormir.seguent(0));
        assertEquals(30, Dormir.seguent(15));
        assertEquals(60, Dormir.seguent(30));
        assertEquals(90, Dormir.seguent(60));
        assertEquals(0, Dormir.seguent(90));
        assertEquals(0, Dormir.seguent(7));
    }

    // ---------- Canals RSS i Radio Browser ----------

    @Test
    public void llegeixUnCanalRss() throws Exception {
        String xml = "<?xml version=\"1.0\" encoding=\"ISO-8859-1\"?>\n"
            + "<rss xmlns:itunes=\"http://www.itunes.com/dtds/podcast-1.0.dtd\"><channel><title>Programa</title>"
            + "<itunes:image href=\"https://art/canal.jpg\"/>"
            + "<item><title>Episodi à 1</title><enclosure url=\"https://so/1.mp3\" type=\"audio/mpeg\"/>"
            + "<itunes:image href=\"https://art/1.jpg\"/></item>"
            + "<item><title>Sense so</title></item>"
            + "<item><title>Episodi 2</title><enclosure url=\"http://so/2.mp3\"/></item>"
            + "</channel></rss>";
        java.io.InputStream in = new java.io.ByteArrayInputStream(xml.getBytes("ISO-8859-1"));
        Emissora c = canal("p", "P");
        List<Emissora> eps = CanalRss.llegeix(in, c, 50);
        assertEquals(2, eps.size());
        Emissora u = eps.get(0);
        assertTrue(u.esEpisodi());
        assertEquals("Episodi à 1", u.nom);
        assertEquals("https://so/1.mp3", u.url);
        // El mateix id que fa la web (playEpisode): 'ep-' i els últims 40 caràcters.
        assertEquals("ep-https://so/1.mp3", u.id);
        assertEquals("https://art/1.jpg", u.logo);
        assertEquals("P", u.subtitol);
        // Sense imatge pròpia, la del canal de la web.
        assertEquals("https://art/p", eps.get(1).logo);
    }

    @Test
    public void unIdDEpisodiLlargComElDeLaWeb() {
        String url = "https://exemple.com/podcasts/un-programa-molt-llarg/episodi-numero-123.mp3?x=1";
        assertEquals("ep-" + url.substring(url.length() - 40), CanalRss.idEpisodi(url));
    }

    @Test
    public void unCanalIllegibleNoTombaRes() {
        assertTrue(CanalRss.llegeix(new java.io.ByteArrayInputStream("no és xml".getBytes()), canal("p", "P"), 50).isEmpty());
    }

    @Test
    public void elMaximDEpisodis() {
        StringBuilder xml = new StringBuilder("<rss><channel>");
        for (int i = 0; i < 80; i++) xml.append("<item><title>E").append(i).append("</title><enclosure url=\"https://so/").append(i).append("\"/></item>");
        xml.append("</channel></rss>");
        assertEquals(50, CanalRss.llegeix(new java.io.ByteArrayInputStream(xml.toString().getBytes()), canal("p", "P"), 50).size());
    }

    @Test
    public void laCercaARadioBrowser() {
        assertEquals("/json/stations/search?name=r%C3%A0dio+sant+boi&limit=25&hidebroken=true&order=clickcount&reverse=true",
            RadioBrowser.rutaCerca("ràdio sant boi"));
    }

    // ---------- La música de Spotyseek ----------

    private static final String A = "00000000000000aa", B = "00000000000000bb", D = "00000000000000dd";

    private static Emissora canco(String id, String nom, String qui) {
        return new Emissora(Emissora.CANCO, id, nom, "", qui, "https://radio/__tracks__/" + id, "", null);
    }

    private static Musica.Llista ll(String id, String nom, String... ids) {
        return new Musica.Llista(id, nom, "", Arrays.asList(ids));
    }

    private static Cataleg ambMusica() {
        Cataleg c = new Cataleg();
        c.posaMusica(new Musica(llista(canco(A, "Primera", "Els Provadors"), canco(B, "Segona", "Núvol"), canco(D, "Tercera", "Núvol"),
            canco("carpeta:Casa/x.mp3", "De carpeta", "Ningú")),
            Arrays.asList(ll(Musica.PREFERIDES, "", B), ll("pl/1", "Festa d'estiu", D, A), ll("buida", "Buida", "no-hi-es"), ll(Musica.MARCADES, "", A, D))));
        return c;
    }

    @Test
    public void lesLlistesDeSpotyseekAlCotxe() {
        Cataleg c = ambMusica();
        List<Musica.Llista> l = c.musica().llistes();
        // Sense les buides ni les marcades del DJ, que no són cap llista
        assertEquals(2, l.size());
        assertEquals("pl/1", l.get(1).id);
        String id = Cataleg.llistaDeMusica("pl/1");
        assertTrue(id.indexOf('/') < 0);
        assertEquals("pl/1", Cataleg.musicaDeLlista(id));
        assertEquals("Tercera", c.llista(id).get(0).nom);
        assertEquals("Primera", c.troba(Cataleg.idMedia(id, A)).nom);
        assertEquals(4, c.llista(Cataleg.llistaDeMusica(Musica.TOTES)).size());
        // Un id amb barres, com els de les carpetes del telèfon
        assertEquals("De carpeta", c.troba(Cataleg.idMedia(Cataleg.llistaDeMusica(Musica.TOTES), "carpeta:Casa/x.mp3")).nom);
    }

    @Test
    public void enAcabarUnaCancoVeLaSeguentDeLaLlista() {
        Cataleg c = ambMusica();
        String l = Cataleg.llistaDeMusica("pl/1");
        assertEquals(l + "/" + A, c.veina(l + "/" + D, 1));
        assertEquals(l + "/" + D, c.veina(l + "/" + A, 1));
        assertEquals(l + "/" + D, c.veina(l + "/" + A, -1));
    }

    @Test
    public void barrejadesSonenTotesUnCopIElMateixCamiDeTornada() {
        Cataleg c = ambMusica();
        String l = Cataleg.llistaDeMusica(Musica.TOTES);
        java.util.Set<String> vistes = new java.util.HashSet<>();
        String id = l + "/" + A;
        for (int i = 0; i < 4; i++) {
            vistes.add(id);
            String altra = c.veina(id, 1, 77);
            assertEquals(id, c.veina(altra, -1, 77));
            id = altra;
        }
        assertEquals(4, vistes.size());
        // Les emissores no es barregen mai
        c.posaPreferides(llista(em("a", "A"), em("b", "B"), em("c", "C")));
        assertEquals(Cataleg.PREFERIDES + "/b", c.veina(Cataleg.PREFERIDES + "/a", 1, 77));
    }

    @Test
    public void unaCancoNoVaARecentsPeroEsRepren() {
        Cataleg c = ambMusica();
        c.haSonat(em("a", "A"));
        assertFalse(c.haSonat(canco(A, "Primera", "")));
        assertEquals("a", c.recents().get(0).id);
        String id = Cataleg.llistaDeMusica("pl/1") + "/" + A;
        assertTrue(c.posaDarrer(id));
        assertFalse(c.posaDarrer(id));
        assertEquals(id, c.perReprendre());
        // Desat i tornat a obrir: la música va a part
        Cataleg d = new Cataleg(c.codifica());
        assertEquals(Cataleg.RECENTS + "/a", d.perReprendre());
        d.posaMusica(c.musica());
        assertEquals(id, d.perReprendre());
        c.posaDarrer("dj/totes");
        assertEquals("dj/totes", c.perReprendre());
    }

    @Test
    public void laMusicaEsDesaIEsRecupera() {
        Musica m = new Musica(llista(canco(A, "Tab\tdins\n#i coixinet", "Q\\"), canco("carpeta:a\tb.mp3", "#Coixinet", "")),
            Arrays.asList(ll("x\ty", "#Nom\nestrany", "carpeta:a\tb.mp3", A)));
        assertEquals(m, Musica.descodifica(m.codifica()));
        assertTrue(Musica.descodifica("").buida());
        assertTrue(Musica.descodifica("#brossa\nmés brossa").buida());
    }

    @Test
    public void elCorDUnaCancoVaALesSevesPreferides() {
        Cataleg c = ambMusica();
        assertTrue(c.esPreferida(B));
        assertEquals(1, c.commutaPreferida(c.musica().canco(A)));
        assertEquals(Arrays.asList("Primera", "Segona"), Arrays.asList(c.musica().cancons(Musica.PREFERIDES).get(0).nom, c.musica().cancons(Musica.PREFERIDES).get(1).nom));
        assertTrue(c.preferides().isEmpty());
        assertEquals(-1, c.commutaPreferida(c.musica().canco(B)));
        // Les de carpeta, no: a l'app tampoc
        assertEquals(0, c.commutaPreferida(c.musica().canco("carpeta:Casa/x.mp3")));
        Cataleg.Pendents p = c.prenPendents();
        assertEquals(A, p.afegir.get(0).id);
        assertEquals(B, p.treure.get(0).id);
        assertEquals(Emissora.CANCO, p.afegir.get(0).tipus);
    }

    @Test
    public void laVeuTambeTrobaCanconsILlistes() {
        Cataleg c = ambMusica();
        assertEquals(Cataleg.llistaDeMusica("pl/1") + "/" + D, c.cerca("festa d'estiu"));
        assertEquals(Cataleg.llistaDeMusica(Musica.TOTES) + "/" + B, c.cerca("nuvol segona"));
        assertEquals(2, c.cercaLlista("núvol").size());
    }

    // ---------- El DJ ----------

    @Test
    public void ambQuePotPunxarElDJ() {
        Musica m = ambMusica().musica();
        List<String> ids = new ArrayList<>();
        for (Musica.Llista l : m.perPunxar()) ids.add(l.id);
        // Les preferides en tenen una de sola: no n'hi ha prou per mesclar
        assertEquals(Arrays.asList(Musica.MARCADES, Musica.TOTES, "pl/1"), ids);
        assertEquals("pl/1", m.quePunxa("pl/1"));
        assertEquals(Musica.MARCADES, m.quePunxa("ja-no-hi-es"));
        Musica una = new Musica(llista(canco(A, "Sola", "")), null);
        assertFalse(una.esPotPunxar());
        assertNull(una.quePunxa(Musica.TOTES));
    }

    @Test
    public void posaElDJDeVivaVeu() {
        Musica m = ambMusica().musica();
        assertEquals(Arrays.asList(Musica.MARCADES, ""), Arrays.asList(m.veuDJ("DJ")));
        assertEquals(Arrays.asList(Musica.MARCADES, "2"), Arrays.asList(m.veuDJ("dj festival")));
        assertEquals(Arrays.asList(Musica.MARCADES, "0"), Arrays.asList(m.veuDJ("DJ precís")));
        assertEquals(Arrays.asList("pl/1", ""), Arrays.asList(m.veuDJ("dj festa d'estiu")));
        assertNull(m.veuDJ("dj radio fm"));
        assertNull(m.veuDJ("djembe"));
        assertNull(new Musica().veuDJ("DJ"));
    }

    @Test
    public void laPortadaDUnaLlistaEsTrobaPelSeuId() {
        Cataleg c = ambMusica();
        Emissora e = Musica.caratula(c.musica().llistes().get(1));
        assertTrue(e.valida());
        assertEquals("Festa d'estiu", c.perId(e.id).nom);
    }

    @Test
    public void laCuaDelCotxeEsEstereo() {
        CuaAudio c = new CuaAudio(4, 2);
        byte[] b = new byte[8 * 4];
        for (int i = 0; i < 8; i++) { b[i * 4] = (byte) (i + 1); b[i * 4 + 2] = (byte) (101 + i); }
        c.posa(b, 0);
        assertEquals(8, c.dins());
        short[] s = new short[4];
        c.treu(s);
        assertEquals(1, s[0]);
        assertEquals(101, s[1]);
    }
}
