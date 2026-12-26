package cat.mrdonut.radio;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class TaulaTest {
    private static byte[] b(int... v) { byte[] o = new byte[v.length]; for (int i = 0; i < v.length; i++) o[i] = (byte) v[i]; return o; }

    @Test public void unaHerculesEsUnaTaula() {
        assertTrue(InformeHid.esAltraTaula(0x06F8, 0xB120, null));
        assertTrue(InformeHid.esAltraTaula(0x1234, 1, "DJControl Inpulse 300"));
        assertFalse(InformeHid.esAltraTaula(0x17CC, 0x1710, "Traktor Kontrol S2 MK3"));   // aquesta ja té el seu cable
        assertFalse(InformeHid.esAltraTaula(0x046D, 0xC52B, "USB Receiver"));
        assertFalse(InformeHid.esAltraTaula(0x046D, 1, null));
    }

    @Test public void llargadaDelsLlums() {
        byte[] d = b(0x06, 0x01, 0xFF, 0x09, 0x01, 0xA1, 0x01,
                0x85, 0x01, 0x75, 0x08, 0x95, 0x13, 0x81, 0x02,       // entrada 1
                0x85, 0x80, 0x75, 0x08, 0x95, 0x3D, 0x91, 0x02,       // sortida 0x80: 61 bytes
                0x85, 0x81, 0x75, 0x01, 0x96, 0x0C, 0x00, 0x91, 0x02, 0xC0);
        assertEquals(62, InformeHid.llargSortida(d, d.length, 0x80, 7));
        assertEquals(3, InformeHid.llargSortida(d, d.length, 0x81, 7));
        assertEquals(7, InformeHid.llargSortida(d, d.length, 0x55, 7));
        for (int n = 0; n < d.length; n++) InformeHid.llargSortida(d, n, 0x80, 62);      // tallat, no peta
    }

    /** Mostres numerades: el canal c de la mostra i val i*4+c. */
    private static byte[] bloc(int des, int n) {
        byte[] o = new byte[4 + n * 8];
        for (int i = 0; i < n; i++) for (int c = 0; c < 4; c++) { int v = (des + i) * 4 + c; o[4 + (i * 4 + c) * 2] = (byte) v; o[5 + (i * 4 + c) * 2] = (byte) (v >> 8); }
        return o;
    }

    @Test public void elsQuatreCanalsSurtenAlSeuLloc() {
        CuaAudio q = new CuaAudio(200);
        short[] out = new short[100 * 4];
        q.posa(bloc(0, 100), 4);
        q.treu(out);
        assertEquals("fins que no n'hi ha prou, silenci", 0, out[7]);
        q.posa(bloc(100, 100), 4);
        q.treu(out);
        assertArrayEquals(new short[]{4, 5, 6, 7}, java.util.Arrays.copyOfRange(out, 4, 8));
        assertEquals(399, out[399]);
    }

    @Test public void ambRellotgesDiferentsElRetardNoCreixNiEsTalla() {
        for (int de : new int[]{478, 482}) {                       // ±0,4 %: molt pitjor que la realitat
            CuaAudio q = new CuaAudio(2160);
            short[] out = new short[240 * 4];
            for (int i = 0; i < 8; i++) q.posa(bloc(0, 480), 4);
            for (int i = 0; i < 30000; i++) { q.posa(bloc(0, de), 4); q.treu(out); q.treu(out); assertTrue(q.dins() < 2160 * 2.2); }
            assertEquals(0, q.talls);
        }
    }

    @Test public void siLaPaginaSEncallaTornaAlRetardDeSempre() {
        CuaAudio q = new CuaAudio(1000);
        for (int i = 0; i < 60; i++) q.posa(bloc(0, 480), 4);
        assertTrue(q.dins() <= 4000);
        short[] out = new short[240 * 4];
        for (int i = 0; i < 40; i++) q.treu(out);
        assertEquals(1, q.talls);
    }
}
