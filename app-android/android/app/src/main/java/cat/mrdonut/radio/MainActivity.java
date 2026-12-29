package cat.mrdonut.radio;

import android.os.Bundle;
import android.view.KeyEvent;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        Tancament.vigila(this);
        registerPlugin(AltaveusPlugin.class);
        registerPlugin(BaixadesPlugin.class);
        registerPlugin(TracksPlugin.class);
        registerPlugin(TaulaPlugin.class);
        registerPlugin(MidiPlugin.class);
        registerPlugin(CarpetaPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Els episodis baixats es serveixen des d'aquí, amb Range (ClientRadio).
        ClientRadio.installa(getBridge());
    }

    /** Amb un altaveu triat i l'app davant, les tecles de volum són de l'altaveu. */
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        if ((k == KeyEvent.KEYCODE_VOLUME_UP || k == KeyEvent.KEYCODE_VOLUME_DOWN) && AltaveusPlugin.teclesActives()) {
            if (e.getAction() == KeyEvent.ACTION_DOWN) AltaveusPlugin.emetTeclaVolum(k == KeyEvent.KEYCODE_VOLUME_UP ? 1 : -1);
            return true;
        }
        return super.dispatchKeyEvent(e);
    }
}
