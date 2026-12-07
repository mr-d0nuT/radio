package cat.mrdonut.radio;

/**
 * Qui fa sonar el que es demana des del cotxe (o la notificació): la web, si
 * és viva, o el reproductor de l'app (ReproNatiu), que sona sense la web.
 * Mai tots dos alhora: el que ja sona mana.
 */
final class QuiSona {

    enum Qui { WEB, NATIU }

    private QuiSona() {}

    /** Play, pausa, següent i anterior. */
    static Qui perBoto(boolean natiuTeEmissora, boolean webViva, boolean webTeEmissora) {
        if (natiuTeEmissora) return Qui.NATIU;
        // Una web sense res carregat no sabria què fer amb un play.
        return webViva && webTeEmissora ? Qui.WEB : Qui.NATIU;
    }

    /** Triar una emissora o un episodi de la llista. */
    static Qui perTria(boolean natiuTeEmissora, boolean webViva) {
        if (natiuTeEmissora) return Qui.NATIU;
        return webViva ? Qui.WEB : Qui.NATIU;
    }
}
