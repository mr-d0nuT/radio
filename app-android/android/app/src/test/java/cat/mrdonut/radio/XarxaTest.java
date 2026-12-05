package cat.mrdonut.radio;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class XarxaTest {

    @Test
    public void elConnectorDeixaPassarLaXarxaLocal() {
        for (String u : new String[] { "http://192.168.1.24:1400/x", "http://10.0.0.5/", "http://172.20.1.1:80/", "http://169.254.3.3/" }) {
            assertTrue(u, Xarxa.esLocal(u));
        }
    }

    @Test
    public void elConnectorNoEsUnProxyObert() {
        for (String u : new String[] {
            "https://example.com/", "http://8.8.8.8/", "http://172.32.0.1/", "http://192.169.1.1/",
            "http://localhost:22/", "http://127.0.0.1/", "file:///etc/passwd", "res", "", "http://192.168.1.300/", "http://+10.0.0.1/"
        }) {
            assertFalse(u, Xarxa.esLocal(u));
        }
        assertFalse(Xarxa.esLocal(null));
    }

    @Test
    public void llegeixCapcaleresSsdp() {
        String r = "HTTP/1.1 200 OK\r\nCACHE-CONTROL: max-age = 1800\r\nLOCATION: http://192.168.1.24:1400/xml/device_description.xml\r\n"
            + "SERVER: Linux UPnP/1.0 Sonos/97.1-12345 (ZPS31)\r\nST: urn:schemas-upnp-org:device:ZonePlayer:1\r\n"
            + "USN: uuid:RINCON_ABC::urn:schemas-upnp-org:device:ZonePlayer:1\r\n\r\n";
        assertEquals("http://192.168.1.24:1400/xml/device_description.xml", Xarxa.capcalera(r, "location"));
        assertEquals("urn:schemas-upnp-org:device:ZonePlayer:1", Xarxa.capcalera(r, "ST"));
        assertEquals("Linux UPnP/1.0 Sonos/97.1-12345 (ZPS31)", Xarxa.capcalera(r, "server"));
        assertEquals("", Xarxa.capcalera(r, "ext"));
        // Alguns aparells fan servir minúscules i només \n.
        assertEquals("http://10.0.0.9:9197/dmr", Xarxa.capcalera("HTTP/1.1 200 OK\nlocation:http://10.0.0.9:9197/dmr\n", "LOCATION"));
    }

    @Test
    public void laCercaSsdpDemanaElQueToca() {
        String m = Xarxa.mSearch("urn:schemas-upnp-org:device:MediaRenderer:1");
        assertTrue(m.startsWith("M-SEARCH * HTTP/1.1\r\n"));
        assertTrue(m.contains("HOST: 239.255.255.250:1900\r\n"));
        assertTrue(m.contains("MAN: \"ssdp:discover\"\r\n"));
        assertTrue(m.contains("ST: urn:schemas-upnp-org:device:MediaRenderer:1\r\n"));
        assertTrue(m.endsWith("\r\n\r\n"));
    }

    @Test
    public void nomesEsBusquenAltaveus() {
        assertTrue(Xarxa.stPermes("urn:schemas-upnp-org:device:ZonePlayer:1"));
        assertTrue(Xarxa.stPermes("urn:schemas-upnp-org:device:MediaRenderer:1"));
        assertFalse(Xarxa.stPermes("ssdp:all"));
        assertFalse(Xarxa.stPermes("urn:schemas-upnp-org:device:InternetGatewayDevice:1"));
        assertFalse(Xarxa.stPermes(null));
    }

    @Test
    public void nomesEsParlaAmbAltaveusVistos() {
        java.util.Set<String> vistos = new java.util.HashSet<>();
        // Un Sonos sempre (port 1400), encara que la cerca no l'hagi vist: membres del grup.
        assertTrue(Xarxa.permesa("http://192.168.1.24:1400/MediaRenderer/AVTransport/Control", vistos));
        // Una tele DLNA, només després de veure-la a la cerca.
        assertFalse(Xarxa.permesa("http://192.168.1.60:9197/dmr", vistos));
        vistos.add(Xarxa.clau("http://192.168.1.60:9197/dmr"));
        assertTrue(Xarxa.permesa("http://192.168.1.60:9197/upnp/control/AVTransport1", vistos));
        // El router, la NAS...: no, per local que sigui.
        assertFalse(Xarxa.permesa("http://192.168.1.1/admin", vistos));
        assertFalse(Xarxa.permesa("http://192.168.1.60:80/", vistos));
        // Fora de casa, mai, ni pel port 1400.
        assertFalse(Xarxa.permesa("http://8.8.8.8:1400/", vistos));
    }

    @Test
    public void clauDUnaUrl() {
        assertEquals("192.168.1.60:9197", Xarxa.clau("http://192.168.1.60:9197/dmr"));
        assertEquals("10.0.0.5:80", Xarxa.clau("http://10.0.0.5/desc.xml"));
        assertEquals(null, Xarxa.clau("res"));
    }
}
