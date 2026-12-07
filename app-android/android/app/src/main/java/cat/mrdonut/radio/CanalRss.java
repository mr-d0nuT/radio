package cat.mrdonut.radio;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

import javax.xml.parsers.DocumentBuilder;
import javax.xml.parsers.DocumentBuilderFactory;

import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;

/**
 * Els episodis d'un canal de podcast (RSS), perquè el cotxe els pugui mostrar
 * sense la web. L'app no té CORS: llegeix el canal directament.
 */
final class CanalRss {

    private static final String ITUNES = "http://www.itunes.com/dtds/podcast-1.0.dtd";

    private CanalRss() {}

    /** El mateix id que posa la web a un episodi quan sona (playEpisode a index.html). */
    static String idEpisodi(String url) {
        String u = url == null ? "" : url;
        return "ep-" + (u.length() > 40 ? u.substring(u.length() - 40) : u);
    }

    static List<Emissora> llegeix(InputStream in, Emissora canal, int max) {
        List<Emissora> out = new ArrayList<>();
        try {
            DocumentBuilderFactory f = DocumentBuilderFactory.newInstance();
            f.setNamespaceAware(true);
            f.setExpandEntityReferences(false);
            try {
                f.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            } catch (Exception e) {
                // No tots els analitzadors (el d'Android) ho entenen.
            }
            DocumentBuilder b = f.newDocumentBuilder();
            b.setErrorHandler(null);
            Document doc = b.parse(in);
            NodeList items = doc.getElementsByTagName("item");
            for (int i = 0; i < items.getLength() && out.size() < max; i++) {
                Element item = (Element) items.item(i);
                String url = atribut(primer(item, null, "enclosure"), "url");
                if (!Emissora.esHttp(url)) continue;
                String titol = text(primer(item, null, "title"));
                String art = atribut(primer(item, ITUNES, "image"), "href");
                out.add(new Emissora(Emissora.EPISODI, idEpisodi(url), titol.isEmpty() ? canal.nom : titol,
                    Emissora.esHttp(art) ? art : canal.logo, canal.nom, url, "", null));
            }
        } catch (Exception e) {
            return new ArrayList<>();
        }
        return out;
    }

    /** El primer fill directe amb aquest nom (sense prefix o amb l'espai de noms d'iTunes). */
    private static Element primer(Element pare, String ns, String nom) {
        for (Node n = pare.getFirstChild(); n != null; n = n.getNextSibling()) {
            if (!(n instanceof Element)) continue;
            String local = n.getLocalName() != null ? n.getLocalName() : n.getNodeName();
            if (!nom.equals(local)) continue;
            String uri = n.getNamespaceURI();
            if (ns == null ? uri == null || uri.isEmpty() : ns.equals(uri)) return (Element) n;
        }
        return null;
    }

    private static String atribut(Element e, String nom) {
        return e == null ? "" : e.getAttribute(nom).trim();
    }

    private static String text(Element e) {
        return e == null ? "" : e.getTextContent().trim();
    }
}
