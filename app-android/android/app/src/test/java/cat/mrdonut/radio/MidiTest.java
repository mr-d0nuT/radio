package cat.mrdonut.radio;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class MidiTest {
    @Test public void delsOctetsAlHexadecimalITornada() {
        byte[] b = {(byte) 0x90, 0, 127, (byte) 0xFF};
        assertEquals("90007fff", MidiOctets.hexa(b));
        assertArrayEquals(b, MidiOctets.bytes("90007fff"));
        assertArrayEquals(b, MidiOctets.bytes("90007FFF"));
    }

    @Test public void unHexadecimalEspatllatNoSEnvia() {
        for (String h : new String[]{null, "", "9", "90g0", "9000zz", new String(new char[600]).replace('\0', '0')}) assertNull(MidiOctets.bytes(h));
    }

    @Test public void laCuaAvisaUnCopIHoTornaTotEnOrdre() {
        MidiOctets.Cua c = new MidiOctets.Cua();
        assertTrue(c.posa(new byte[]{9, 1, 2, 3, 9}, 1, 3));
        assertFalse(c.posa(new byte[]{4}, 0, 1));
        assertArrayEquals(new byte[]{1, 2, 3, 4}, c.buida());
        assertEquals(0, c.buida().length);
        assertTrue(c.posa(new byte[]{5}, 0, 1));
    }

    @Test public void deDosFilsNoSEnPerdCap() throws Exception {
        MidiOctets.Cua c = new MidiOctets.Cua();
        Thread t = new Thread(() -> { for (int i = 0; i < 20000; i++) c.posa(new byte[]{1, 2, 3}, 0, 3); });
        t.start();
        int n = 0;
        while (t.isAlive()) n += c.buida().length;
        t.join();
        assertEquals(60000, n + c.buida().length);
    }
}
