package cat.mrdonut.radio;

/** El rellotge per adormir-se del cotxe: cada toc passa al temps següent, i després s'apaga. */
final class Dormir {

    private static final int[] RODA = { 15, 30, 60, 90 };

    private Dormir() {}

    static int seguent(int minuts) {
        if (minuts <= 0) return RODA[0];
        for (int i = 0; i < RODA.length - 1; i++) if (RODA[i] == minuts) return RODA[i + 1];
        return 0;
    }
}
