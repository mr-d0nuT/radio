package cat.mrdonut.radio;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import org.junit.Test;

/** Avançar dins un episodi o una cançó: la WebView ha de rebre els bytes que ha demanat. */
public class TrosTest {

    private static final byte[] FITXER = new byte[1000];
    static { for (int i = 0; i < FITXER.length; i++) FITXER[i] = (byte) (i * 7 + i / 256); }

    /** El que fa la WebView amb el flux d'una resposta (InputStreamReader::Seek i les lectures). */
    private static byte[] comLaWebView(InputStream in, long inici) throws IOException {
        assertTrue("ERR_REQUEST_RANGE_NOT_SATISFIABLE", inici < in.available());
        for (long falten = inici; falten > 0; ) {
            long n = in.skip(falten);
            assertTrue("no pot saltar", n > 0);
            falten -= n;
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[64];
        for (int n; (n = in.read(b, 0, b.length)) > 0; ) out.write(b, 0, n);
        return out.toByteArray();
    }

    private static void demana(String rang, int inici, int fi) throws IOException {
        long[] r = Baixada.rang(rang, FITXER.length);
        byte[] rebut = comLaWebView(Tros.perLaWebView(new ByteArrayInputStream(FITXER), r), r[0]);
        assertArrayEquals(rang, Arrays.copyOfRange(FITXER, inici, fi + 1), rebut);
    }

    @Test
    public void arribaElPuntDemanat() throws IOException {
        demana("bytes=0-", 0, 999);
        demana("bytes=200-", 200, 999);   // abans de la meitat: sonava un altre punt
        demana("bytes=850-", 850, 999);   // passada la meitat: donava error
        demana("bytes=999-", 999, 999);
        demana("bytes=-10", 990, 999);
    }

    @Test
    public void unTrosDelMigNoEsPassa() throws IOException {
        demana("bytes=300-349", 300, 349);
        demana("bytes=700-701", 700, 701);
    }

    @Test
    public void noLlegeixMesEnllaDelLimit() throws IOException {
        Tros t = new Tros(new ByteArrayInputStream(FITXER), 3);
        assertEquals(3, t.available());
        assertEquals(3, t.read(new byte[10], 0, 10));
        assertEquals(-1, t.read());
    }
}
