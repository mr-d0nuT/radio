package cat.mrdonut.radio;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** L'app es baixa i instal·la la seva versió nova: només la de GitHub, i només si és una APK. */
public class ActualitzacioTest {

    @Test
    public void nomesBaixaLesApkDelProjecte() {
        assertTrue(Actualitzacio.urlPermesa("https://github.com/mr-d0nuT/radio/releases/latest/download/radio.apk"));
        assertTrue(Actualitzacio.urlPermesa("https://github.com/mr-d0nuT/radio/releases/download/app-v1.3/radio.apk"));
        assertFalse(Actualitzacio.urlPermesa("http://github.com/mr-d0nuT/radio/releases/latest/download/radio.apk"));
        assertFalse(Actualitzacio.urlPermesa("https://github.com/algu/radio/releases/latest/download/radio.apk"));
        assertFalse(Actualitzacio.urlPermesa("https://github.com.dolent.com/mr-d0nuT/radio/releases/x.apk"));
        assertFalse(Actualitzacio.urlPermesa("https://github.com/mr-d0nuT/radio/releases/../../x/radio.apk"));
        assertFalse(Actualitzacio.urlPermesa(null));
        assertFalse(Actualitzacio.urlPermesa(""));
    }

    @Test
    public void unaApkComencaComUnZip() {
        assertTrue(Actualitzacio.esApk(new byte[] { 'P', 'K', 3, 4, 0 }));
        // Una pàgina d'error de GitHub no és una APK.
        assertFalse(Actualitzacio.esApk("<!DOCTYPE html>".getBytes()));
        assertFalse(Actualitzacio.esApk(new byte[] { 'P', 'K' }));
        assertFalse(Actualitzacio.esApk(null));
    }
}
