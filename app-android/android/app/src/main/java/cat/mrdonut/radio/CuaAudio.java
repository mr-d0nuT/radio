package cat.mrdonut.radio;

/**
 * Entre la pàgina, que fabrica el so, i la mesa, que el gasta. Cadascuna té el seu
 * rellotge i mai no van exactament igual: quan la cua creix o minva, es treu o es
 * repeteix una sola mostra per bloc, que no se sent, i el retard no s'acumula mai.
 */
final class CuaAudio {
    static final int CANALS = 4;
    private final short[] b;
    private final int cap, maxim;
    private int objectiu;
    private int llegit = 0, hi = 0;
    private boolean omplint = true;
    int talls = 0;

    /** `objectiu`: les mostres que s'hi volen tenir, normalment. */
    CuaAudio(int objectiu) {
        this.objectiu = objectiu;
        maxim = objectiu * 3;
        cap = objectiu * 16;
        b = new short[cap * CANALS];
    }

    synchronized int dins() { return hi; }

    /** `d`: 16 bits, little-endian, els quatre canals entrellaçats, a partir de `des`. */
    synchronized void posa(byte[] d, int des) {
        int n = (d.length - des) / (2 * CANALS);
        for (int i = 0; i < n; i++) {
            if (hi == cap) { llegit = (llegit + 1) % cap; hi--; }
            int on = (llegit + hi) % cap * CANALS;
            for (int c = 0; c < CANALS; c++) {
                int k = des + (i * CANALS + c) * 2;
                b[on + c] = (short) ((d[k] & 0xFF) | d[k + 1] << 8);
            }
            hi++;
        }
        // La pàgina ha estat encallada i ho envia tot de cop: es torna al retard de sempre
        if (hi > objectiu * 4) { int sobren = hi - objectiu; llegit = (llegit + sobren) % cap; hi -= sobren; }
    }

    /** Omple `out` sencer: amb so si n'hi ha prou, i si no amb silenci. */
    synchronized void treu(short[] out) {
        int n = out.length / CANALS;
        if (omplint && hi >= objectiu) omplint = false;
        if (omplint || hi < n + 1) {
            if (!omplint) { omplint = true; talls++; objectiu = Math.min(maxim, objectiu * 3 / 2); }   // aquest mòbil necessita més marge
            java.util.Arrays.fill(out, (short) 0);
            return;
        }
        int ajust = hi > objectiu * 3 / 2 ? 1 : hi < objectiu / 2 ? -1 : 0;
        int llegides = n + ajust;
        for (int i = 0; i < n; i++) {
            // La mostra de més, o de menys, cau al mig del bloc
            int de = i < n / 2 ? i : i + ajust;
            System.arraycopy(b, (llegit + de) % cap * CANALS, out, i * CANALS, CANALS);
        }
        llegit = (llegit + llegides) % cap;
        hi -= llegides;
    }
}
