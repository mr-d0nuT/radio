package cat.mrdonut.radio;

import java.net.URL;

/** Peces de xarxa sense Android, per poder-les provar a l'ordinador. */
final class Xarxa {

    private Xarxa() {}

    /** 10/8, 172.16/12, 192.168/16, 169.254/16: res de fora de casa (com esLocal del pont). */
    static boolean esLocal(String url) {
        if (url == null) return false;
        String h;
        try {
            URL u = new URL(url);
            if (!"http".equals(u.getProtocol()) && !"https".equals(u.getProtocol())) return false;
            h = u.getHost();
        } catch (Exception e) {
            return false;
        }
        String[] p = h.split("\\.", -1);
        if (p.length != 4) return false;
        int[] n = new int[4];
        for (int i = 0; i < 4; i++) {
            if (!p[i].matches("\\d{1,3}")) return false;
            n[i] = Integer.parseInt(p[i]);
            if (n[i] > 255) return false;
        }
        return n[0] == 10 || (n[0] == 172 && n[1] >= 16 && n[1] <= 31) || (n[0] == 192 && n[1] == 168) || (n[0] == 169 && n[1] == 254);
    }

    /** El valor d'una capçalera d'una resposta SSDP, sense distingir majúscules; "" si no hi és. */
    static String capcalera(String text, String nom) {
        for (String linia : text.split("\r?\n")) {
            int i = linia.indexOf(':');
            if (i > 0 && linia.substring(0, i).trim().equalsIgnoreCase(nom)) return linia.substring(i + 1).trim();
        }
        return "";
    }

    /** Només els dos tipus d'aparell que fan servir altaveus.js. */
    static boolean stPermes(String st) {
        return "urn:schemas-upnp-org:device:ZonePlayer:1".equals(st) || "urn:schemas-upnp-org:device:MediaRenderer:1".equals(st);
    }

    /** Una adreça a què el connector pot parlar: un altaveu vist a la cerca, o un Sonos (:1400). */
    static boolean permesa(String url, java.util.Set<String> conegudes) {
        if (!esLocal(url)) return false;
        String c = clau(url);
        return c != null && (c.endsWith(":1400") || conegudes.contains(c));
    }

    /** "ip:port" d'una URL, com es guarda a la llista d'altaveus coneguts; null si no és vàlida. */
    static String clau(String url) {
        try {
            URL u = new URL(url);
            int port = u.getPort() == -1 ? u.getDefaultPort() : u.getPort();
            return u.getHost() + ":" + port;
        } catch (Exception e) {
            return null;
        }
    }

    /** La petició de cerca que s'envia al grup multicast d'UPnP. */
    static String mSearch(String st) {
        return "M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: " + st + "\r\n\r\n";
    }
}
