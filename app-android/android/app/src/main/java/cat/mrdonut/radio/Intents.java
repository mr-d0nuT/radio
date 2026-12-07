package cat.mrdonut.radio;

import java.util.ArrayList;
import java.util.List;

/**
 * Per on provar de fer sonar una emissora: cada font per ordre, donant la
 * volta `voltes` vegades. Quan una ha sonat de debò, si després cau, es torna
 * a començar per ella amb totes les oportunitats.
 */
final class Intents {

    private final List<String> fonts = new ArrayList<>();
    private final int maxim;
    private int pos = 0, fets = 0;

    Intents(List<String> fonts, int voltes) {
        if (fonts != null) for (String f : fonts) if (f != null && !f.isEmpty()) this.fonts.add(f);
        this.maxim = this.fonts.size() * Math.max(1, voltes);
    }

    /** La següent font a provar, o null si ja s'han provat totes prou vegades. */
    String seguent() {
        if (fonts.isEmpty() || fets >= maxim) return null;
        fets++;
        return fonts.get(pos++ % fonts.size());
    }

    /** L'última que ha donat ha sonat bé. */
    void haSonat() {
        if (pos > 0) pos--;
        fets = 0;
    }
}
