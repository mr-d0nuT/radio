package cat.mrdonut.radio;

import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;

/** Un fitxer fins a un cert byte: com a molt en surten `queden`. */
final class Tros extends FilterInputStream {
    private long queden;

    /**
     * El tros [r0, r1] d'un fitxer per a una resposta 206 de la WebView.
     *
     * Va SENSE posicionar: quan la petició porta Range, la WebView crida skip(r0)
     * sobre el flux que li donem (InputStreamReader::Seek de Chromium), i abans
     * mira que r0 hi càpiga segons available(). Si li'l donàvem ja a r0, hi
     * tornava a saltar: passada la meitat del fitxer, error; abans, un altre punt.
     */
    static Tros perLaWebView(InputStream in, long[] r) {
        return new Tros(in, r[1] + 1);
    }

    Tros(InputStream in, long llarg) {
        super(in);
        queden = llarg;
    }

    @Override
    public int read() throws IOException {
        if (queden <= 0) return -1;
        int c = super.read();
        if (c >= 0) queden--;
        return c;
    }

    @Override
    public int read(byte[] b, int off, int len) throws IOException {
        if (queden <= 0) return -1;
        int n = super.read(b, off, (int) Math.min(len, queden));
        if (n > 0) queden -= n;
        return n;
    }

    @Override
    public long skip(long n) throws IOException {
        long s = super.skip(Math.min(n, queden));
        queden -= s;
        return s;
    }

    @Override
    public int available() throws IOException {
        return (int) Math.min(super.available(), queden);
    }
}
