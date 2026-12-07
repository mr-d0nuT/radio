package cat.mrdonut.radio;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import org.junit.Test;

/** Al cotxe, les emissores de cada país: una bandera per país, com a l'app. */
public class PaisosTest {

    private static Emissora em(String id, String nom) {
        return new Emissora(id, nom, "", "", "https://st/" + id, Collections.singletonList("https://st/" + id));
    }

    private static List<Emissora> llista(Emissora... e) {
        return new ArrayList<>(Arrays.asList(e));
    }

    private static List<String> ids(List<Emissora> l) {
        List<String> out = new ArrayList<>();
        for (Emissora e : l) out.add(e.id);
        return out;
    }

    // ---------- Paisos ----------

    @Test
    public void elsPaisosSonElsQuinzeDeLApp() {
        assertEquals(Arrays.asList("Catalunya", "ES", "DE", "AR", "BR", "CL", "CN", "CO", "US", "FR", "IT", "JP", "MA", "PT", "GB"),
            Arrays.asList(Paisos.CODIS));
    }

    @Test
    public void catalunyaIEspanyaAlDavantILaRestaPerOrdreAlfabetic() {
        assertEquals(Arrays.asList("Catalunya", "ES", "DE", "AR", "BR", "CL", "CN", "CO", "US", "FR", "IT", "JP", "MA", "PT", "GB"),
            Paisos.ordre(new Locale("es")));
        assertEquals(Arrays.asList("Catalunya", "ES", "DE", "AR", "BR", "CO", "US", "FR", "IT", "JP", "MA", "PT", "GB", "CL", "CN"),
            Paisos.ordre(new Locale("ca")));
    }

    @Test
    public void elNomDeCadaPaisEnLIdiomaDelMobil() {
        assertEquals("Catalunya", Paisos.nom("Catalunya", new Locale("es")));
        assertEquals("España", Paisos.nom("ES", new Locale("es")));
        assertEquals("Japó", Paisos.nom("JP", new Locale("ca")));
        assertEquals("Germany", Paisos.nom("DE", Locale.ENGLISH));
    }

    @Test
    public void laBanderaDeCadaPaisEsElSeuEmoji() {
        assertEquals("🇪🇸", Paisos.emoji("ES"));
        assertEquals("🇬🇧", Paisos.emoji("GB"));
        // La senyera no és cap emoji: es pinta.
        assertNull(Paisos.emoji("Catalunya"));
        assertNull(Paisos.emoji("XX"));
    }

    @Test
    public void nomesElsPaisosDeLApp() {
        assertTrue(Paisos.conegut("ES"));
        assertTrue(Paisos.conegut("Catalunya"));
        assertFalse(Paisos.conegut("XX"));
        assertFalse(Paisos.conegut("es"));
        assertFalse(Paisos.conegut(""));
        assertFalse(Paisos.conegut(null));
    }

    @Test
    public void deCadaPaisLesCentMesEscoltadesDeRadioBrowser() {
        assertEquals("/json/stations/search?countrycode=FR&limit=100&hidebroken=true&order=clickcount&reverse=true",
            RadioBrowser.rutaPais("FR"));
        // Com fa l'app: Catalunya són les emissores en català.
        assertEquals("/json/stations/search?language=catalan&limit=100&hidebroken=true&order=clickcount&reverse=true",
            RadioBrowser.rutaPais("Catalunya"));
        assertNull(RadioBrowser.rutaPais("XX"));
        assertNull(RadioBrowser.rutaPais(null));
    }

    // ---------- Les carpetes de país del catàleg ----------

    @Test
    public void lesCarpetesDePaisTenenElSeuId() {
        assertEquals("pais:ES", Cataleg.llistaDePais("ES"));
        assertEquals("ES", Cataleg.paisDeLlista("pais:ES"));
        assertEquals("Catalunya", Cataleg.paisDeLlista(Cataleg.llistaDePais("Catalunya")));
        assertNull(Cataleg.paisDeLlista("pais:XX"));
        assertNull(Cataleg.paisDeLlista("pais:ES/abc"));
        assertNull(Cataleg.paisDeLlista(Cataleg.EMISSORES));
        assertNull(Cataleg.paisDeLlista(null));
    }

    @Test
    public void elPaisTriatALAppEnsenyaLaLlistaDeLaWeb() {
        Cataleg c = new Cataleg();
        assertTrue(c.posaEmissores(llista(em("a", "A"), em("b", "B")), "Catalunya"));
        assertEquals("Catalunya", c.regioWeb());
        assertEquals(Arrays.asList("a", "b"), ids(c.llista(Cataleg.llistaDePais("Catalunya"))));
        // Un altre país encara no el tenim: s'ha de baixar.
        assertNull(c.llista(Cataleg.llistaDePais("FR")));
    }

    @Test
    public void siLAppCanviaDePaisLaCarpetaVaAmbElPais() {
        Cataleg c = new Cataleg();
        c.posaEmissores(llista(em("a", "A")), "Catalunya");
        assertTrue(c.posaEmissores(llista(em("a", "A")), "ES"));
        assertEquals("ES", c.regioWeb());
        assertEquals(Arrays.asList("a"), ids(c.llista(Cataleg.llistaDePais("ES"))));
        assertNull(c.llista(Cataleg.llistaDePais("Catalunya")));
        assertFalse(c.posaEmissores(llista(em("a", "A")), "ES"));
    }

    @Test
    public void unAltrePaisEsBaixaUnCopIEsPotNavegarISonar() {
        Cataleg c = new Cataleg();
        c.posaPais("FR", llista(em("f1", "F1"), em("f2", "F2"), em("f3", "F3")));
        String l = Cataleg.llistaDePais("FR");
        assertEquals(Arrays.asList("f1", "f2", "f3"), ids(c.llista(l)));
        assertEquals("f2", c.troba(Cataleg.idMedia(l, "f2")).id);
        // El següent i l'anterior es queden dins del país.
        assertEquals(Cataleg.idMedia(l, "f2"), c.veina(Cataleg.idMedia(l, "f1"), 1));
        assertEquals(Cataleg.idMedia(l, "f3"), c.veina(Cataleg.idMedia(l, "f1"), -1));
        // I el seu logo es pot pintar.
        assertNotNull(c.perId("f3"));
    }

    @Test
    public void unPaisQueNoEsDeLAppNoEsGuarda() {
        Cataleg c = new Cataleg();
        c.posaPais("XX", llista(em("x", "X")));
        assertNull(c.llista("pais:XX"));
        c.posaEmissores(llista(em("a", "A")), "XX");
        assertNull(c.regioWeb());
    }

    @Test
    public void elPaisDeLAppEsDesaAmbLaLlista() {
        Cataleg c = new Cataleg();
        c.posaEmissores(llista(em("a", "A")), "ES");
        c.posaPais("FR", llista(em("f1", "F1")));
        Cataleg d = new Cataleg(c.codifica());
        assertEquals("ES", d.regioWeb());
        assertEquals(Arrays.asList("a"), ids(d.llista(Cataleg.llistaDePais("ES"))));
        // Els baixats d'altres països no es desen: es tornen a baixar.
        assertNull(d.llista(Cataleg.llistaDePais("FR")));
    }

    @Test
    public void unCatalegDesatSensePaisEsLlegeixIgual() {
        Cataleg c = new Cataleg();
        c.posaEmissores(llista(em("a", "A")));
        Cataleg d = new Cataleg(c.codifica().replaceAll("#regio\n[^#]*", ""));
        assertNull(d.regioWeb());
        assertEquals(Arrays.asList("a"), ids(d.llista(Cataleg.EMISSORES)));
    }
}
