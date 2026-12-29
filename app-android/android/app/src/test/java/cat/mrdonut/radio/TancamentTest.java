package cat.mrdonut.radio;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.nio.charset.StandardCharsets;

/** Quan l'app cau sola se n'ha de saber el motiu, i no molestar quan és normal que es tanqui. */
public class TancamentTest {

    @Test
    public void unaAvariaEsUnaAvaria() {
        assertEquals(Tancament.ERROR, Tancament.motiu(4, 100));
        assertEquals(Tancament.ERROR, Tancament.motiu(5, 400));
        assertEquals(Tancament.PENJADA, Tancament.motiu(6, 100));
        assertEquals(Tancament.MEMORIA, Tancament.motiu(3, 100));       // es veia
        assertEquals(Tancament.MEMORIA, Tancament.motiu(3, 125));       // sonava amb la pantalla apagada
        assertEquals(Tancament.MEMORIA, Tancament.motiu(2, 125));
    }

    @Test
    public void tancarLaAppOQueAndroidEnFaciNetejaNoHoSon() {
        assertNull(Tancament.motiu(3, 400));                            // dormia: Android fa lloc
        assertNull(Tancament.motiu(2, 400));
        assertNull(Tancament.motiu(10, 100));                           // l'has treta tu
        assertNull(Tancament.motiu(1, 100));
        assertNull(Tancament.motiu(16, 100));                           // s'ha actualitzat
        assertNull(Tancament.motiu(0, 100));
    }

    @Test
    public void delRastreBinariEnQuedaElText() {
        byte[] b = "\u0001\u0002ab\u0000Abort message: massa fils\u0000\u0007libart.so\u0003".getBytes(StandardCharsets.ISO_8859_1);
        assertEquals("Abort message: massa fils\nlibart.so\n", Tancament.llegible(b, 500));
        assertTrue(Tancament.llegible(new byte[0], 500).isEmpty());
        assertEquals(10, Tancament.llegible(b, 10).length());
    }

    @Test
    public void unBloqueigDiuElFilPrincipal() {
        String t = "Subject: res\n\"altre\" prio=5\n\"main\" prio=5 tid=1\n  at cat.mrdonut.Radio\n";
        assertTrue(Tancament.principal(t, 500).startsWith("\"main\""));
        assertEquals(6, Tancament.principal(t, 6).length());
        assertEquals("sense", Tancament.principal("sense", 500));
    }

    @Test
    public void dUnErrorLlargEnQuedenElPrincipiIElFinal() {
        Throwable e = new IllegalStateException("fora", new RuntimeException("dins de tot"));
        assertTrue(Tancament.pila(e, 9000).contains("dins de tot"));
        StringBuilder llarg = new StringBuilder();
        for (int i = 0; i < 900; i++) llarg.append("0123456789");
        String p = Tancament.pila(new IllegalStateException("inici " + llarg, new RuntimeException("causa")), 2000);
        assertTrue(p.length() < 2100 && p.contains("inici") && p.contains("…"));
        assertFalse(p.isEmpty());
    }
}
