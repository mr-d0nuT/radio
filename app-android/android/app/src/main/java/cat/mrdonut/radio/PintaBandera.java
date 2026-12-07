package cat.mrdonut.radio;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;

/**
 * La bandera d'un país per a la graella del cotxe: l'emoji de la bandera, que
 * el mòbil ja sap pintar; la senyera (que no en té), a mà, com a l'app. Si el
 * mòbil no té l'emoji, el codi del país sobre el groc de l'app.
 */
final class PintaBandera {

    private static final int GROC = 0xFFFCD116;
    private static final int VERMELL = 0xFFCE1126;
    private static final int GROC_APP = 0xFFFFD600;

    private PintaBandera() {}

    static Bitmap pinta(String codi, int costat) {
        Bitmap out = Bitmap.createBitmap(costat, costat, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(out);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        String emoji = Paisos.emoji(codi);
        if (emoji != null && p.hasGlyph(emoji)) {
            emoji(c, p, emoji, costat);
            return out;
        }
        // Un rectangle de bandera (3:2), centrat.
        float w = costat * 0.9f, h = w * 2f / 3f;
        RectF r = new RectF((costat - w) / 2f, (costat - h) / 2f, (costat + w) / 2f, (costat + h) / 2f);
        float corba = costat * 0.04f;
        if (Paisos.CATALUNYA.equals(codi)) {
            senyera(c, p, r, corba);
        } else {
            p.setColor(GROC_APP);
            c.drawRoundRect(r, corba, corba, p);
            p.setColor(0xFF111111);
            p.setTypeface(Typeface.DEFAULT_BOLD);
            p.setTextAlign(Paint.Align.CENTER);
            p.setTextSize(h * 0.5f);
            c.drawText(codi == null ? "" : codi, r.centerX(), r.centerY() - (p.ascent() + p.descent()) / 2f, p);
        }
        return out;
    }

    /** L'emoji tan gran com hi càpiga, centrat. */
    private static void emoji(Canvas c, Paint p, String emoji, int costat) {
        p.setTextSize(costat);
        Rect b = new Rect();
        p.getTextBounds(emoji, 0, emoji.length(), b);
        if (b.width() > 0 && b.height() > 0) {
            p.setTextSize(costat * Math.min(costat * 0.94f / b.width(), costat * 0.94f / b.height()));
            p.getTextBounds(emoji, 0, emoji.length(), b);
        }
        c.drawText(emoji, (costat - b.width()) / 2f - b.left, (costat - b.height()) / 2f - b.top, p);
    }

    /** Nou franges, groc i vermell, com la de la fila de banderes de l'app. */
    private static void senyera(Canvas c, Paint p, RectF r, float corba) {
        int desat = c.save();
        android.graphics.Path vora = new android.graphics.Path();
        vora.addRoundRect(r, corba, corba, android.graphics.Path.Direction.CW);
        c.clipPath(vora);
        p.setColor(GROC);
        c.drawRect(r, p);
        p.setColor(VERMELL);
        float franja = r.height() / 9f;
        for (int i = 1; i < 9; i += 2) c.drawRect(r.left, r.top + i * franja, r.right, r.top + (i + 1) * franja, p);
        c.restoreToCount(desat);
    }
}
