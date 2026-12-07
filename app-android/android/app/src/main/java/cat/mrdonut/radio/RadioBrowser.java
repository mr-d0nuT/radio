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
}
