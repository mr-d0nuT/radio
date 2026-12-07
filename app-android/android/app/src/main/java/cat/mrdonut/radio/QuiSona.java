package cat.mrdonut.radio;

/**
 * Qui fa sonar el que es demana des del cotxe (o la notificació): la web, si
 * és viva, o el reproductor de l'app (ReproNatiu), que sona sense la web.
 * Mai tots dos alhora: el que ja sona mana.
 *
 * Al cotxe, sempre l'app. Per cable, Android Auto no porta al cotxe el so del
 * WebView, que no demana l'àudio al sistema com un reproductor: sonava pel
 * mòbil (7-12-2026). Per Bluetooth sí, perquè hi va tot el so del mòbil.
 */
final class QuiSona {

    enum Qui { WEB, NATIU }

    /** L'app d'Android Auto al mòbil: és ella qui passa les ordres del cotxe. */
    static final String ANDROID_AUTO = "com.google.android.projection.gearhead";

    private QuiSona() {}

    /** Play, pausa, següent i anterior. */
    static Qui perBoto(boolean natiuTeEmissora, boolean webViva, boolean webTeEmissora, boolean alCotxe) {
        if (natiuTeEmissora || alCotxe) return Qui.NATIU;
        // Una web sense res carregat no sabria què fer amb un play.
        return webViva && webTeEmissora ? Qui.WEB : Qui.NATIU;
    }

    /** Triar una emissora o un episodi de la llista. */
    static Qui perTria(boolean natiuTeEmissora, boolean webViva, boolean alCotxe) {
        if (natiuTeEmissora || alCotxe) return Qui.NATIU;
        return webViva ? Qui.WEB : Qui.NATIU;
    }

    /**
     * Si l'ordre ve del cotxe: la passa Android Auto o, amb el mòbil en mode
     * cotxe, qualsevol (el volant, l'assistent de veu).
     */
    static boolean esCotxe(String paquet, boolean modeCotxe) {
        return modeCotxe || ANDROID_AUTO.equals(paquet);
    }
}
