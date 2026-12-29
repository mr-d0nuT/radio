package cat.mrdonut.radio;

import android.content.Context;
import android.media.midi.MidiDevice;
import android.media.midi.MidiDeviceInfo;
import android.media.midi.MidiInputPort;
import android.media.midi.MidiManager;
import android.media.midi.MidiOutputPort;
import android.media.midi.MidiReceiver;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * El MIDI de les taules de DJ per USB (dj-midi.js). Aquí només es passen els octets, tal com arriben:
 * què vol dir cadascun ho sap la pàgina. L'esdeveniment "midi" porta { nom, hi } en endollar i
 * desendollar, i { nom, dades } en tocar. No cal cap permís: el sistema ja fa d'intermediari.
 */
@CapacitorPlugin(name = "Midi")
public class MidiPlugin extends Plugin {
    private final Handler ui = new Handler(Looper.getMainLooper());
    /** Per l'identificador del sistema. Només es toca des del fil principal. */
    private final Map<Integer, Taula> taules = new HashMap<>();
    private MidiManager.DeviceCallback oient;

    private static final class Taula {
        final String nom;
        final MidiOctets.Cua cua = new MidiOctets.Cua();
        final List<MidiOutputPort> entren = new ArrayList<>();
        final List<MidiInputPort> surten = new ArrayList<>();
        MidiDevice aparell;
        Taula(String nom) { this.nom = nom; }
    }

    private MidiManager midi() { return (MidiManager) getContext().getSystemService(Context.MIDI_SERVICE); }

    @PluginMethod
    public void obre(PluginCall call) {
        ui.post(() -> {
            MidiManager m = midi();
            if (m == null) { call.reject("sense MIDI"); return; }
            if (oient == null) {
                oient = new MidiManager.DeviceCallback() {
                    @Override public void onDeviceAdded(MidiDeviceInfo i) { endolla(i); }
                    @Override public void onDeviceRemoved(MidiDeviceInfo i) { treu(i.getId()); }
                };
                m.registerDeviceCallback(oient, ui);
            }
            for (Taula t : taules.values()) if (t.aparell != null) avisa(t.nom, true);     // la pàgina s'ha tornat a obrir
            for (MidiDeviceInfo i : m.getDevices()) endolla(i);
            call.resolve();
        });
    }

    /** Els llums, a la taula que es digui així. */
    @PluginMethod
    public void envia(PluginCall call) {
        byte[] b = MidiOctets.bytes(call.getString("dades"));
        String nom = call.getString("nom", "");
        ui.post(() -> {
            if (b != null) for (Taula t : taules.values()) {
                if (!t.nom.equals(nom)) continue;
                for (MidiInputPort p : t.surten) try { p.send(b, 0, b.length); } catch (IOException ignorada) { /* s'acaba de desendollar */ }
            }
            call.resolve();
        });
    }

    private void endolla(MidiDeviceInfo i) {
        if (i.getType() != MidiDeviceInfo.TYPE_USB || i.getOutputPortCount() == 0 || taules.containsKey(i.getId())) return;
        Taula t = new Taula(nom(i.getProperties()));
        taules.put(i.getId(), t);
        midi().openDevice(i, d -> {
            if (d == null) { taules.remove(i.getId(), t); return; }
            if (taules.get(i.getId()) != t) { tanca(d); return; }                           // l'han treta mentre s'obria
            t.aparell = d;
            for (int n = 0; n < i.getOutputPortCount(); n++) {
                MidiOutputPort p = d.openOutputPort(n);
                if (p == null) continue;
                p.connect(new MidiReceiver() {
                    @Override public void onSend(byte[] b, int des, int quants, long quan) { if (t.cua.posa(b, des, quants)) ui.post(() -> passa(t)); }
                });
                t.entren.add(p);
            }
            for (int n = 0; n < i.getInputPortCount(); n++) {
                MidiInputPort p = d.openInputPort(n);
                if (p != null) t.surten.add(p);
            }
            avisa(t.nom, true);
        }, ui);
    }

    private void passa(Taula t) {
        byte[] b = t.cua.buida();
        if (b.length == 0) return;
        JSObject o = new JSObject();
        o.put("nom", t.nom);
        o.put("dades", MidiOctets.hexa(b));
        notifyListeners("midi", o);
    }

    private void treu(int id) {
        Taula t = taules.remove(id);
        if (t == null || t.aparell == null) return;
        allibera(t);
        avisa(t.nom, false);
    }

    private void avisa(String nom, boolean hi) {
        JSObject o = new JSObject();
        o.put("nom", nom);
        o.put("hi", hi);
        notifyListeners("midi", o);
    }

    private static String nom(Bundle p) {
        for (String k : new String[]{MidiDeviceInfo.PROPERTY_PRODUCT, MidiDeviceInfo.PROPERTY_NAME}) {
            String s = p.getString(k);
            if (s != null && !s.trim().isEmpty()) return s.trim();
        }
        return "MIDI";
    }

    private static void allibera(Taula t) {
        for (MidiOutputPort p : t.entren) tanca(p);
        for (MidiInputPort p : t.surten) tanca(p);
        tanca(t.aparell);
    }

    private static void tanca(java.io.Closeable c) { try { c.close(); } catch (IOException ignorada) { /* ja no hi era */ } }

    @Override
    protected void handleOnDestroy() {
        if (oient != null) midi().unregisterDeviceCallback(oient);
        oient = null;
        for (Taula t : taules.values()) if (t.aparell != null) allibera(t);
        taules.clear();
    }
}
