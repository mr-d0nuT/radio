package cat.mrdonut.radio;

import java.io.ByteArrayOutputStream;

/** Els octets del MIDI, de camí entre la taula i la pàgina, que els vol en hexadecimal. */
final class MidiOctets {
    private MidiOctets() { }

    static String hexa(byte[] b) {
        StringBuilder s = new StringBuilder(b.length * 2);
        for (byte x : b) s.append(Character.forDigit((x >> 4) & 0xF, 16)).append(Character.forDigit(x & 0xF, 16));
        return s.toString();
    }

    /** null si no són octets sencers i ben escrits, o si n'hi ha massa per ser els llums d'una taula. */
    static byte[] bytes(String h) {
        if (h == null || h.isEmpty() || h.length() % 2 != 0 || h.length() > 512) return null;
        byte[] b = new byte[h.length() / 2];
        for (int i = 0; i < b.length; i++) {
            int alt = Character.digit(h.charAt(2 * i), 16), baix = Character.digit(h.charAt(2 * i + 1), 16);
            if (alt < 0 || baix < 0) return null;
            b[i] = (byte) (alt << 4 | baix);
        }
        return b;
    }

    /** El que arriba mentre la pàgina no ho recull s'ajunta: un plat girant en són centenars per segon. */
    static final class Cua {
        private final ByteArrayOutputStream pendents = new ByteArrayOutputStream();
        private boolean avisat;

        /** Torna si s'ha d'avisar que n'hi ha: només el primer cop. */
        synchronized boolean posa(byte[] b, int des, int n) {
            pendents.write(b, des, n);
            boolean primer = !avisat;
            avisat = true;
            return primer;
        }

        synchronized byte[] buida() {
            byte[] b = pendents.toByteArray();
            pendents.reset();
            avisat = false;
            return b;
        }
    }
}
