package cat.mrdonut.radio;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertTrue;

import java.util.Collections;
import org.junit.Test;

/** La caràtula del cotxe: el logo dins d'un disc de vinil, com el que gira a l'app. */
public class DiscTest {

    @Test
    public void elDiscCapAmbLaResplendorIElLogoEsVeuBe() {
        Disc d = Disc.de(512);
        assertEquals(256f, d.centre, 0.01);
        // La resplendor groga fins a la vora de la imatge, el vinil una mica més endins.
        assertTrue(d.radiResplendor <= 256f);
        assertTrue(d.radi < d.radiResplendor);
        assertTrue(d.radi >= 0.40f * 512);
        // L'etiqueta és el logo: prou gran per reconèixer-lo en una graella petita.
        assertTrue(d.radiEtiqueta >= 0.55f * d.radi && d.radiEtiqueta <= 0.70f * d.radi);
        assertTrue(d.radiForat > 0 && d.radiForat < 0.12f * d.radiEtiqueta);
        assertTrue(d.vora >= 2f);
    }

    @Test
    public void elsSolcsSonEntreLEtiquetaILaVora() {
        Disc d = Disc.de(512);
        assertTrue(d.solcs.length >= 4);
        float abans = d.radiEtiqueta;
        for (float s : d.solcs) {
            assertTrue(s > abans);
            abans = s;
        }
        assertTrue(abans < d.radi - d.vora);
    }

    @Test
    public void escalaAmbLaMida() {
        Disc gran = Disc.de(512), petit = Disc.de(256);
        assertEquals(gran.radi / 2, petit.radi, 0.01);
        assertEquals(gran.radiEtiqueta / 2, petit.radiEtiqueta, 0.01);
    }

    @Test
    public void laInicialSenseLogoComALApp() {
        assertEquals("R", Disc.inicial("Ràdio Sant Boi"));
        assertEquals("À", Disc.inicial("àrea"));
        assertEquals("4", Disc.inicial("  40 Principales"));
        assertEquals("O", Disc.inicial("«Ona» FM"));
        // Fora del pla bàsic (dos chars), sencera.
        assertEquals("𝕏", Disc.inicial("𝕏 ràdio"));
        assertEquals("♪", Disc.inicial(""));
        assertEquals("♪", Disc.inicial(null));
        assertEquals("♪", Disc.inicial("«»…"));
    }

    @Test
    public void laClauCanviaSiCanviaElLogoOElNom() {
        Emissora a = new Emissora("a", "A", "https://l/1.png", "", "https://s", Collections.emptyList());
        Emissora b = new Emissora("a", "A", "https://l/2.png", "", "https://s", Collections.emptyList());
        Emissora c = new Emissora("a", "B", "https://l/1.png", "", "https://s", Collections.emptyList());
        assertNotEquals(Disc.clau(a), Disc.clau(b));
        assertNotEquals(Disc.clau(a), Disc.clau(c));
        assertEquals(Disc.clau(a), Disc.clau(new Emissora("a", "A", "https://l/1.png", "", "https://s", null)));
        // Es fa servir en un camí: només hex.
        assertTrue(Disc.clau(a).matches("[0-9a-f]+"));
    }
}
