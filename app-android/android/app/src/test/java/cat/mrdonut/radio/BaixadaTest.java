package cat.mrdonut.radio;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.nio.charset.StandardCharsets;
import org.junit.Test;

public class BaixadaTest {

    @Test
    public void unRangDeBytesEsTallaAlFitxer() {
        assertArrayEquals(new long[] { 100, 999 }, Baixada.rang("bytes=100-", 1000));
        assertArrayEquals(new long[] { 100, 199 }, Baixada.rang("bytes=100-199", 1000));
        assertArrayEquals(new long[] { 900, 999 }, Baixada.rang("bytes=900-2000", 1000));
        assertArrayEquals(new long[] { 0, 999 }, Baixada.rang("bytes=0-", 1000));
        assertArrayEquals(new long[] { 990, 999 }, Baixada.rang("bytes=-10", 1000));
    }

    @Test
    public void elQueNoEsPotServirEsNull() {
        assertNull(Baixada.rang("bytes=1000-", 1000));
        assertNull(Baixada.rang("bytes=200-100", 1000));
        assertNull(Baixada.rang("bytes=abc", 1000));
        assertNull(Baixada.rang("bytes=0-1,5-6", 1000));
        assertNull(Baixada.rang("items=0-1", 1000));
        assertNull(Baixada.rang(null, 1000));
    }

    @Test
    public void unIdEsUnNomDeFitxerISiNoEsRebutja() {
        assertTrue(Baixada.idValid("0123456789abcdef"));
        for (String id : new String[] { "../../x", "0123456789ABCDEF", "0123456789abcde", "0123456789abcdef0", "", "0123456789abcde/" }) {
            assertFalse(id, Baixada.idValid(id));
        }
        assertFalse(Baixada.idValid(null));
    }

    @Test
    public void elTipusDelQueHiHaDesat() {
        assertEquals("audio/mpeg", Baixada.tipus("ID3\u0004\0\0\0\0\0\0".getBytes(StandardCharsets.ISO_8859_1)));
        assertEquals("audio/mpeg", Baixada.tipus(new byte[] { (byte) 0xFF, (byte) 0xFB, (byte) 0x90, 0x64 }));
        assertEquals("audio/aac", Baixada.tipus(new byte[] { (byte) 0xFF, (byte) 0xF1, 0x50, (byte) 0x80 }));
        assertEquals("audio/mp4", Baixada.tipus("\0\0\0 ftypM4A ".getBytes(StandardCharsets.ISO_8859_1)));
        assertEquals("image/jpeg", Baixada.tipus(new byte[] { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0 }));
        assertEquals("image/png", Baixada.tipus(new byte[] { (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A }));
        assertEquals("application/octet-stream", Baixada.tipus(new byte[] { 1, 2, 3 }));
        assertEquals("application/octet-stream", Baixada.tipus(new byte[0]));
    }

    @Test
    public void lesRedireccionsEsResolen() {
        assertEquals("https://a/d.mp3", Baixada.resol("https://a/b/c.mp3", "/d.mp3"));
        assertEquals("https://a/b/e.mp3", Baixada.resol("https://a/b/c.mp3", "e.mp3"));
        assertEquals("http://altre.cat/x.mp3?t=1", Baixada.resol("https://a/b/c.mp3", "http://altre.cat/x.mp3?t=1"));
        assertNull(Baixada.resol("https://a/b/c.mp3", "file:///etc/passwd"));
    }

    @Test
    public void nomesLesCancons() {
        for (String n : new String[] { "a.mp3", "Gel.FLAC", "01. Tema (x).m4a", "b.opus" }) assertTrue(n, Baixada.esCanco(n));
        for (String n : new String[] { "portada.jpg", "mp3", ".mp3", "a.mp3.part", "", null }) assertFalse(String.valueOf(n), Baixada.esCanco(n));
    }
}
