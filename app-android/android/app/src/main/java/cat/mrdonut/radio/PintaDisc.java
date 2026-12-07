package cat.mrdonut.radio;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.SweepGradient;
import android.graphics.Typeface;

/**
 * Pinta la caràtula del cotxe (mides a Disc): resplendor groga, vinil negre
 * amb solcs i reflex, i al mig el logo com a etiqueta; sense logo, la inicial
 * sobre el groc de l'app.
 */
final class PintaDisc {

    private static final int GROC = 0xFFFFD600;
    private static final int VORA = 0xFF111111;

    private PintaDisc() {}

    static Bitmap pinta(Bitmap logo, String nom, int costat) {
        Disc d = Disc.de(costat);
        Bitmap out = Bitmap.createBitmap(costat, costat, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(out);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        float x = d.centre, y = d.centre;

        // La resplendor groga de .vinyl-spin.
        p.setShader(new RadialGradient(x, y, d.radiResplendor, new int[] { 0x80FFD600, 0x80FFD600, 0x00FFD600 },
            new float[] { 0f, d.radi / d.radiResplendor, 1f }, Shader.TileMode.CLAMP));
        c.drawCircle(x, y, d.radiResplendor, p);

        // El vinil, amb el degradat de .disc.
        p.setShader(new RadialGradient(x, y, d.radi, 0xFF1C1C22, 0xFF0B0B0F, Shader.TileMode.CLAMP));
        c.drawCircle(x, y, d.radi, p);
        p.setShader(null);

        // Els solcs.
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(Math.max(1f, d.vora * 0.4f));
        p.setColor(0x1AFFFFFF);
        for (float r : d.solcs) c.drawCircle(x, y, r, p);

        // El reflex de la llum, en creu: el que fa que sembli un disc.
        p.setStyle(Paint.Style.FILL);
        p.setShader(new SweepGradient(x, y,
            new int[] { 0x00FFFFFF, 0x24FFFFFF, 0x00FFFFFF, 0x00FFFFFF, 0x24FFFFFF, 0x00FFFFFF, 0x00FFFFFF },
            new float[] { 0f, 0.125f, 0.25f, 0.5f, 0.625f, 0.75f, 1f }));
        c.drawCircle(x, y, d.radi - d.vora, p);
        p.setShader(null);

        // La vora fosca.
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(d.vora);
        p.setColor(VORA);
        c.drawCircle(x, y, d.radi - d.vora / 2, p);

        // L'etiqueta: el logo, retallat en rodó i omplint-la (object-fit: cover).
        p.setStyle(Paint.Style.FILL);
        if (logo != null) {
            c.save();
            Path rodona = new Path();
            rodona.addCircle(x, y, d.radiEtiqueta, Path.Direction.CW);
            c.clipPath(rodona);
            // Els logos amb transparència, sobre blanc, com es veuen a les webs.
            p.setColor(0xFFFFFFFF);
            c.drawCircle(x, y, d.radiEtiqueta, p);
            int w = logo.getWidth(), h = logo.getHeight(), m = Math.min(w, h);
            Rect font = new Rect((w - m) / 2, (h - m) / 2, (w - m) / 2 + m, (h - m) / 2 + m);
            RectF desti = new RectF(x - d.radiEtiqueta, y - d.radiEtiqueta, x + d.radiEtiqueta, y + d.radiEtiqueta);
            c.drawBitmap(logo, font, desti, p);
            c.restore();
        } else {
            p.setColor(GROC);
            c.drawCircle(x, y, d.radiEtiqueta, p);
            p.setColor(0xFF1C1C22);
            p.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
            p.setTextAlign(Paint.Align.CENTER);
            p.setTextSize(d.radiEtiqueta * 1.05f);
            Paint.FontMetrics fm = p.getFontMetrics();
            // Una mica per sobre del forat, centrada a ull.
            c.drawText(Disc.inicial(nom), x, y - (fm.ascent + fm.descent) / 2, p);
            p.setTypeface(null);
        }
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(d.vora);
        p.setColor(VORA);
        c.drawCircle(x, y, d.radiEtiqueta, p);

        // El forat del mig.
        p.setStyle(Paint.Style.FILL);
        p.setColor(0xFF0B0B0F);
        c.drawCircle(x, y, d.radiForat, p);
        return out;
    }
}
