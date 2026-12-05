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
}
