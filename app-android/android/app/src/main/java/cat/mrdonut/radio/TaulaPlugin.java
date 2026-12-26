package cat.mrdonut.radio;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.hardware.usb.UsbConstants;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbDeviceConnection;
import android.hardware.usb.UsbEndpoint;
import android.hardware.usb.UsbInterface;
import android.hardware.usb.UsbManager;
import android.hardware.usb.UsbRequest;
import android.media.AudioAttributes;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioMixerAttributes;
import android.media.AudioTrack;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.Process;
import android.view.WindowManager;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;
import androidx.core.content.IntentCompat;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebMessagePortCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * El cable de la Traktor Kontrol S2 MK3, per USB. Aquí no se sap què fa cada botó:
 * els informes HID van a la pàgina (mesa.js) tal com arriben, i d'allà en tornen els
 * llums i el so de quatre canals (sala i cascos), tot per un port de missatges binari.
 *
 * El so estèreo no necessita res d'això: la mesa és una targeta de so estàndard i
 * Android hi envia tot el que sona. Els quatre canals són per als cascos.
 */
@CapacitorPlugin(name = "Taula")
public class TaulaPlugin extends Plugin {
    private static final int FABRICANT = 0x17CC, S2_MK3 = 0x1710;
    private static final String PERMIS = "cat.mrdonut.radio.PERMIS_TAULA";
    private static final int INFORME_LLUMS = 0x80;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private HandlerThread filMissatges;
    private WebMessagePortCompat port;
    private BroadcastReceiver oient;
    private AudioDeviceCallback oientAudio;
    private volatile Cable cable;
    private volatile Sortida sortida;
    private boolean demanat = false;

    // ------------------------------------------------------------ la pàgina
    @PluginMethod
    public void comenca(PluginCall call) {
        ui.post(() -> {
            try {
                if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER)
                        || !WebViewFeature.isFeatureSupported(WebViewFeature.CREATE_WEB_MESSAGE_CHANNEL)
                        || !WebViewFeature.isFeatureSupported(WebViewFeature.POST_WEB_MESSAGE)) {
                    call.reject("webview antiga");
                    return;
                }
                obrePort();
                escolta();
                call.resolve();
                demanat = false;
                busca();
                for (UsbDevice d : usb().getDeviceList().values()) presenta(d, true);
            } catch (RuntimeException e) {
                call.reject(String.valueOf(e.getMessage()));
            }
        });
    }

    private void obrePort() {
        if (filMissatges == null) {
            filMissatges = new HandlerThread("taula-missatges", Process.THREAD_PRIORITY_AUDIO);
            filMissatges.start();
        }
        if (port != null) { try { port.close(); } catch (RuntimeException ignorada) { /* la pàgina d'abans ja no hi és */ } }
        WebMessagePortCompat[] p = WebViewCompat.createWebMessageChannel(bridge.getWebView());
        port = p[0];
        port.setWebMessageCallback(new Handler(filMissatges.getLooper()), new WebMessagePortCompat.WebMessageCallbackCompat() {
            @Override
            public void onMessage(@NonNull WebMessagePortCompat de, @Nullable WebMessageCompat m) {
                if (m == null || m.getType() != WebMessageCompat.TYPE_ARRAY_BUFFER) return;
                byte[] b = m.getArrayBuffer();
                if (b.length < 5) return;
                if ((b[0] & 0xFF) == 0x41) { Sortida s = sortida; if (s != null) s.cua.posa(b, 4); }
                else if ((b[0] & 0xFF) == INFORME_LLUMS) { Cable c = cable; if (c != null) c.encen(b); }
            }
        });
        WebViewCompat.postWebMessage(bridge.getWebView(), new WebMessageCompat("taula", new WebMessagePortCompat[]{p[1]}), Uri.parse("*"));
    }

    private void avisa(String estat, String detall) {
        JSObject o = new JSObject();
        o.put("estat", estat);
        o.put("detall", detall == null ? "" : detall);
        Cable c = cable;
        if (c != null) { o.put("nom", c.nom); o.put("canals", canals(targeta())); }
        notifyListeners("taula", o, true);
    }

    /** Una taula d'una altra casa: de moment només se'n diu el nom, perquè la pantalla s'hi assembli. */
    private void presenta(@Nullable UsbDevice d, boolean hi) {
        if (d == null || !InformeHid.esAltraTaula(d.getVendorId(), d.getProductId(), d.getProductName())) return;
        JSObject o = new JSObject();
        o.put("nom", d.getProductName() == null ? "" : d.getProductName().trim());
        o.put("fabricant", d.getVendorId());
        o.put("producte", d.getProductId());
        o.put("hi", hi);
        notifyListeners("aparell", o, true);
    }

    /** Mentre es punxa, la pantalla no s'apaga. */
    @PluginMethod
    public void desperta(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        ui.post(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    // ----------------------------------------------------------- endollar
    private void escolta() {
        if (oient != null) return;
        oient = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent i) {
                UsbDevice d = IntentCompat.getParcelableExtra(i, UsbManager.EXTRA_DEVICE, UsbDevice.class);
                String que = String.valueOf(i.getAction());
                if (que.equals(UsbManager.ACTION_USB_DEVICE_DETACHED)) {
                    presenta(d, false);
                    Cable k = cable;
                    if (k != null && (d == null || k.aparell.getDeviceName().equals(d.getDeviceName()))) desconnecta("");
                } else if (que.equals(PERMIS)) {
                    if (i.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false)) busca();
                    else avisa("senseperm", "");
                } else { demanat = false; busca(); presenta(d, true); }
            }
        };
        IntentFilter f = new IntentFilter(PERMIS);
        f.addAction(UsbManager.ACTION_USB_DEVICE_ATTACHED);
        f.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED);
        ContextCompat.registerReceiver(getContext(), oient, f, ContextCompat.RECEIVER_NOT_EXPORTED);
        // La targeta de so surt una mica després que l'aparell
        oientAudio = new AudioDeviceCallback() {
            @Override public void onAudioDevicesAdded(AudioDeviceInfo[] a) { if (cable != null) avisa("connectada", ""); }
        };
        so().registerAudioDeviceCallback(oientAudio, ui);
    }

    @Override
    protected void handleOnResume() { if (oient != null && cable == null) busca(); }

    private UsbManager usb() { return (UsbManager) getContext().getSystemService(Context.USB_SERVICE); }

    private void busca() {
        if (cable != null) { avisa("connectada", ""); return; }
        for (UsbDevice d : usb().getDeviceList().values()) {
            if (d.getVendorId() != FABRICANT || d.getProductId() != S2_MK3) continue;
            if (!usb().hasPermission(d)) {
                if (demanat) return;
                demanat = true;
                avisa("permis", "");
                int bandera = Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
                usb().requestPermission(d, PendingIntent.getBroadcast(getContext(), 0, new Intent(PERMIS).setPackage(getContext().getPackageName()), bandera));
                return;
            }
            Cable c = new Cable(d);
            String falla = c.obre();
            if (falla != null) { c.tanca(); avisa("error", falla); return; }
            cable = c;
            c.start();
            avisa("connectada", "");
            return;
        }
        avisa("cap", "");
    }

    private void desconnecta(String detall) {
        Cable c = cable;
        cable = null;
        if (c != null) c.tanca();
        tancaSo();
        avisa("desconnectada", detall);
    }

    /** La connexió HID: un fil que llegeix sense parar i un altre que encén els llums. */
    private final class Cable extends Thread {
        final UsbDevice aparell;
        final String nom;
        private UsbDeviceConnection con;
        private UsbInterface iface;
        private UsbEndpoint entra, surt;
        private volatile boolean viu = true;
        private int llargLlums = 62;
        private final ArrayBlockingQueue<byte[]> llums = new ArrayBlockingQueue<>(1);
        private final ByteArrayOutputStream pendents = new ByteArrayOutputStream();
        private boolean avisat = false;

        Cable(UsbDevice d) {
            super("taula-usb");
            aparell = d;
            nom = d.getProductName() == null ? "Traktor Kontrol S2 MK3" : d.getProductName();
        }

        String obre() {
            for (int i = 0; i < aparell.getInterfaceCount() && iface == null; i++) {
                UsbInterface x = aparell.getInterface(i);
                if (x.getInterfaceClass() != UsbConstants.USB_CLASS_HID) continue;
                UsbEndpoint e = null, s = null;
                for (int k = 0; k < x.getEndpointCount(); k++) {
                    UsbEndpoint p = x.getEndpoint(k);
                    if (p.getType() != UsbConstants.USB_ENDPOINT_XFER_INT) continue;
                    if (p.getDirection() == UsbConstants.USB_DIR_IN) e = p; else s = p;
                }
                if (e != null) { iface = x; entra = e; surt = s; }
            }
            if (iface == null) return "sense HID";
            con = usb().openDevice(aparell);
            if (con == null) return "no s'obre";
            if (!con.claimInterface(iface, true)) return "ocupada";
            byte[] d = new byte[4096];
            int n = con.controlTransfer(0x81, 0x06, 0x2200, iface.getId(), d, d.length, 500);
            if (n > 0) llargLlums = InformeHid.llargSortida(d, n, INFORME_LLUMS, 62);
            return null;
        }

        @Override
        public void run() {
            Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);
            // On és ara cada mando, si la mesa ho vol dir; si no, ho dirà quan es mogui
            for (int id : new int[]{1, 2}) {
                byte[] b = new byte[64];
                b[0] = (byte) id;
                int n = con.controlTransfer(0xA1, 0x01, 0x0100 | id, iface.getId(), b, b.length, 200);
                if (n > 2 && (b[0] & 0xFF) == id) envia(b, n);
            }
            Thread escriu = new Thread(this::escriu, "taula-llums");
            escriu.start();
            UsbRequest r = new UsbRequest();
            if (!r.initialize(con, entra)) { ui.post(() -> { if (cable == this) desconnecta("sense lectura"); }); return; }
            ByteBuffer buf = ByteBuffer.allocate(Math.max(64, entra.getMaxPacketSize()));
            boolean encuat = false;
            int errors = 0;
            while (viu) {
                if (!encuat) {
                    buf.clear();
                    encuat = r.queue(buf);
                    if (!encuat) { if (++errors > 5) break; dorm(50); continue; }
                }
                try {
                    if (con.requestWait(500) != r) { encuat = false; if (++errors > 5) break; dorm(20); continue; }
                } catch (TimeoutException e) {
                    continue;                                    // ningú no toca res
                }
                encuat = false;
                errors = 0;
                int n = buf.position();
                if (n > 0) envia(buf.array(), n);
            }
            r.close();
            if (viu) ui.post(() -> { if (cable == this) desconnecta("lectura tallada"); });
        }

        /** Els informes que arriben mentre la pantalla treballa surten junts, cadascun amb la seva llargada. */
        private void envia(byte[] b, int n) {
            synchronized (pendents) {
                pendents.write(n);
                pendents.write(b, 0, n);
                if (avisat) return;
                avisat = true;
            }
            ui.post(() -> {
                byte[] tot;
                synchronized (pendents) { tot = pendents.toByteArray(); pendents.reset(); avisat = false; }
                try { if (port != null) port.postMessage(new WebMessageCompat(tot)); } catch (RuntimeException ignorada) { /* s'està recarregant la pàgina */ }
            });
        }

        void encen(byte[] b) { llums.poll(); llums.offer(b); }

        private void escriu() {
            while (viu) {
                try {
                    byte[] b = llums.poll(300, TimeUnit.MILLISECONDS);
                    if (b != null) envialLlums(b);
                } catch (InterruptedException e) { return; }
            }
        }

        private void envialLlums(byte[] b) {
            byte[] o = java.util.Arrays.copyOf(b, Math.max(2, llargLlums));
            if (surt != null) con.bulkTransfer(surt, o, o.length, 200);
            else con.controlTransfer(0x21, 0x09, 0x0200 | INFORME_LLUMS, iface.getId(), o, o.length, 200);
        }

        private void dorm(int ms) { try { sleep(ms); } catch (InterruptedException e) { viu = false; } }

        void tanca() {
            viu = false;
            UsbDeviceConnection c = con;
            if (c == null) return;
            new Thread(() -> {
                try { if (isAlive()) join(1200); } catch (InterruptedException ignorada) { /* es tanca igualment */ }
                try { c.releaseInterface(iface); } catch (RuntimeException ignorada) { /* ja no hi és */ }
                c.close();
            }, "taula-tanca").start();
        }
    }

    // -------------------------------------------------- so de quatre canals
    private AudioManager so() { return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE); }

    private AudioDeviceInfo targeta() {
        AudioDeviceInfo alguna = null;
        for (AudioDeviceInfo d : so().getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            if (d.getType() != AudioDeviceInfo.TYPE_USB_DEVICE && d.getType() != AudioDeviceInfo.TYPE_USB_HEADSET) continue;
            String n = String.valueOf(d.getProductName()).toLowerCase(java.util.Locale.ROOT);
            if (n.contains("s2") || n.contains("traktor")) return d;
            alguna = d;
        }
        return alguna;
    }

    private static int canals(AudioDeviceInfo d) {
        if (d == null) return 0;
        int max = 2;
        for (int n : d.getChannelCounts()) max = Math.max(max, n);
        for (int m : d.getChannelIndexMasks()) max = Math.max(max, Integer.bitCount(m));
        for (int m : d.getChannelMasks()) max = Math.max(max, Integer.bitCount(m));
        return max;
    }

    @PluginMethod
    public void so(PluginCall call) {
        int hz = call.getInt("hz", 48000);
        new Thread(() -> {
            JSObject o = new JSObject();
            StringBuilder diu = new StringBuilder();
            boolean ok = false;
            try { ok = obreSo(hz, diu); } catch (RuntimeException e) { diu.append(e); }
            o.put("ok", ok);
            o.put("detall", diu.toString());
            call.resolve(o);
        }, "taula-so").start();
    }

    @PluginMethod
    public void soFora(PluginCall call) { tancaSo(); call.resolve(); }

    private static final AudioAttributes ATRIBUTS = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();

    private synchronized boolean obreSo(int hz, StringBuilder diu) {
        tancaSo();
        AudioDeviceInfo d = targeta();
        if (d == null) { diu.append("sense targeta de so"); return false; }
        diu.append(d.getProductName()).append(' ').append(canals(d)).append("ch hz=").append(java.util.Arrays.toString(d.getSampleRates()))
                .append(" enc=").append(java.util.Arrays.toString(d.getEncodings()));
        if (canals(d) < 4) return false;
        // Android 14: es pot demanar al mesclador del sistema que obri la mesa amb quatre canals
        boolean mesclador = Build.VERSION.SDK_INT >= 34 && prefereix(d, hz, diu);
        Set<Integer> formats = new LinkedHashSet<>();
        if (mesclador) formats.add(AudioFormat.ENCODING_PCM_16BIT);
        for (int e : d.getEncodings()) formats.add(e);
        formats.add(AudioFormat.ENCODING_PCM_16BIT);
        if (Build.VERSION.SDK_INT >= 31) { formats.add(AudioFormat.ENCODING_PCM_24BIT_PACKED); formats.add(AudioFormat.ENCODING_PCM_32BIT); }
        for (int e : formats) {
            int bytes = Sortida.bytes(e);
            if (bytes == 0) continue;
            AudioTrack t = null;
            try {
                AudioFormat f = new AudioFormat.Builder().setEncoding(e).setSampleRate(hz).setChannelIndexMask(0xF).build();
                t = new AudioTrack.Builder().setAudioAttributes(ATRIBUTS).setAudioFormat(f).setTransferMode(AudioTrack.MODE_STREAM)
                        .setBufferSizeInBytes(hz * 40 / 1000 * CuaAudio.CANALS * bytes).build();
                if (t.getState() == AudioTrack.STATE_INITIALIZED && t.setPreferredDevice(d)) {
                    Sortida s = new Sortida(t, e, hz);
                    t.play();
                    s.start();
                    for (int i = 0; i < 20 && t.getRoutedDevice() == null; i++) Thread.sleep(25);
                    AudioDeviceInfo on = t.getRoutedDevice();
                    if (on != null && on.getId() == d.getId() && !s.trencada) {
                        sortida = s;
                        diu.append(" | obert enc=").append(e).append(mesclador ? " mesclador" : " directe");
                        return true;
                    }
                    s.viu = false;
                    s.join(500);
                }
                diu.append(" | enc=").append(e).append(" no hi va");
            } catch (UnsupportedOperationException | IllegalArgumentException | IllegalStateException x) {
                diu.append(" | enc=").append(e).append(' ').append(x.getMessage());
            } catch (InterruptedException x) { return false; }
            if (t != null) t.release();
        }
        return false;
    }

    @androidx.annotation.RequiresApi(34)
    private boolean prefereix(AudioDeviceInfo d, int hz, StringBuilder diu) {
        List<String> n = new ArrayList<>();
        for (AudioMixerAttributes m : so().getSupportedMixerAttributes(d)) {
            AudioFormat f = m.getFormat();
            n.add(f.getChannelCount() + "x" + f.getSampleRate() + "/" + f.getEncoding());
            if (f.getChannelCount() != 4 || f.getSampleRate() != hz || m.getMixerBehavior() != AudioMixerAttributes.MIXER_BEHAVIOR_DEFAULT) continue;
            if (so().setPreferredMixerAttributes(ATRIBUTS, d, m)) return true;
        }
        diu.append(" mix=").append(n);
        return false;
    }

    private void tancaSo() {
        Sortida s = sortida;
        sortida = null;
        if (s == null) return;
        s.viu = false;
        if (Build.VERSION.SDK_INT >= 34) {
            AudioDeviceInfo d = targeta();
            if (d != null) try { so().clearPreferredMixerAttributes(ATRIBUTS, d); } catch (RuntimeException ignorada) { /* no n'hi havia */ }
        }
    }

    /** Buida la cua cap a la mesa, bloc a bloc, al ritme que marca ella. */
    private static final class Sortida extends Thread {
        final CuaAudio cua;
        volatile boolean viu = true, trencada = false;
        private final AudioTrack pista;
        private final int format;
        private final short[] bloc;

        Sortida(AudioTrack t, int format, int hz) {
            super("taula-sortida");
            pista = t;
            this.format = format;
            cua = new CuaAudio(hz * 30 / 1000);
            bloc = new short[hz / 200 * CuaAudio.CANALS];        // 5 ms
        }

        static int bytes(int enc) {
            if (enc == AudioFormat.ENCODING_PCM_16BIT) return 2;
            if (enc == AudioFormat.ENCODING_PCM_FLOAT) return 4;
            if (Build.VERSION.SDK_INT >= 31 && enc == AudioFormat.ENCODING_PCM_24BIT_PACKED) return 3;
            if (Build.VERSION.SDK_INT >= 31 && enc == AudioFormat.ENCODING_PCM_32BIT) return 4;
            return 0;
        }

        @Override
        public void run() {
            Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);
            ByteBuffer b = ByteBuffer.allocateDirect(bloc.length * bytes(format)).order(ByteOrder.LITTLE_ENDIAN);
            while (viu) {
                cua.treu(bloc);
                b.clear();
                for (short v : bloc) {
                    if (format == AudioFormat.ENCODING_PCM_16BIT) b.putShort(v);
                    else if (format == AudioFormat.ENCODING_PCM_FLOAT) b.putFloat(v / 32768f);
                    else if (bytes(format) == 3) { b.put((byte) 0); b.putShort(v); }
                    else b.putInt(v << 16);
                }
                b.flip();
                if (pista.write(b, b.remaining(), AudioTrack.WRITE_BLOCKING) < 0) { trencada = true; break; }
            }
            try { pista.pause(); pista.flush(); } catch (IllegalStateException ignorada) { /* ja era parada */ }
            pista.release();
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (oient != null) { getContext().unregisterReceiver(oient); so().unregisterAudioDeviceCallback(oientAudio); oient = null; }
        Cable c = cable;
        cable = null;
        if (c != null) c.tanca();
        tancaSo();
        if (filMissatges != null) filMissatges.quitSafely();
    }
}
