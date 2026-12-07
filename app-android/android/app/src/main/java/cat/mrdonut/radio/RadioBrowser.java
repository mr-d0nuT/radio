package cat.mrdonut.radio;

import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;

/** Buscar emissores a Radio Browser des del cotxe, com fa la web. */
final class RadioBrowser {

    /** Els mateixos servidors que la web (RB a index.html). */
    static final String[] SERVIDORS = { "https://de1.api.radio-browser.info", "https://de2.api.radio-browser.info" };

    private RadioBrowser() {}

    static String rutaCerca(String nom) {
        try {
            return "/json/stations/search?name=" + URLEncoder.encode(nom == null ? "" : nom.trim(), "UTF-8")
                + "&limit=25&hidebroken=true&order=clickcount&reverse=true";
        } catch (UnsupportedEncodingException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Les cent més escoltades d'un país; Catalunya, com a l'app, són les que parlen català. */
    static String rutaPais(String codi) {
        if (!Paisos.conegut(codi)) return null;
        String filtre = Paisos.CATALUNYA.equals(codi) ? "language=catalan" : "countrycode=" + codi;
        return "/json/stations/search?" + filtre + "&limit=100&hidebroken=true&order=clickcount&reverse=true";
    }
}
