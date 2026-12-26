package cat.mrdonut.radio;

import java.util.HashMap;
import java.util.Map;

/** El justet del descriptor HID: quants bytes fa cada informe de sortida (els llums de la mesa). */
final class InformeHid {
    private InformeHid() {}

    /** Bytes de l'informe de sortida `id`, comptant-hi el número del davant; `sino` si no s'hi diu. */
    static int llargSortida(byte[] d, int n, int id, int sino) {
        int bits = 0, quants = 0, ara = 0;
        Map<Integer, Integer> suma = new HashMap<>();
        for (int i = 0; i < n; ) {
            int cap = d[i] & 0xFF;
            if (cap == 0xFE) {                                   // element llarg: no se'n fa servir cap
                if (i + 1 >= n) break;
                i += 3 + (d[i + 1] & 0xFF);
                continue;
            }
            int mida = (cap & 3) == 3 ? 4 : cap & 3, v = 0;
            if (i + mida >= n) break;
            for (int k = 0; k < mida; k++) v |= (d[i + 1 + k] & 0xFF) << (8 * k);
            switch (cap & 0xFC) {
                case 0x74: bits = v; break;                      // mida de cada camp
                case 0x94: quants = v; break;                    // quants camps
                case 0x84: ara = v; break;                       // número d'informe
                case 0x90: suma.merge(ara, bits * quants, Integer::sum); break;   // Output
                default: break;
            }
            i += 1 + mida;
        }
        Integer b = suma.get(id);
        return b == null || b <= 0 ? sino : 1 + (b + 7) / 8;
    }

    /** Una taula de DJ que no és la S2 MK3 (aquesta té el seu propi cable). 0x06F8 és Guillemot, la casa de Hercules. */
    static boolean esAltraTaula(int fabricant, int producte, String nom) {
        if (fabricant == 0x17CC && producte == 0x1710) return false;
        if (fabricant == 0x06F8) return true;
        String n = nom == null ? "" : nom.toLowerCase(java.util.Locale.ROOT);
        return n.contains("hercules") || n.contains("djcontrol") || n.contains("dj control");
    }
}
