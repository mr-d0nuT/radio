package cat.mrdonut.radio;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.FileNotFoundException;
import java.util.ArrayDeque;

/**
 * Les carpetes de cançons del telèfon que es posen a la Biblioteca (carpeta.js).
 *
 * El selector del sistema en dona el permís, i Android el guarda: l'endemà la carpeta s'obre sola.
 * Només es veu el que hi ha dins les carpetes triades; les cançons les serveix ClientRadio a
 * …/__carpeta__/?t=<carpeta>&d=<document>, sense copiar-les enlloc.
 */
@CapacitorPlugin(name = "Carpeta")
public class CarpetaPlugin extends Plugin {

    private static final int MAXIM = 5000;
    private static final int PERMISOS = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;

    @PluginMethod
    public void tria(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(PERMISOS | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        try {
            startActivityForResult(call, i, "triada");
        } catch (ActivityNotFoundException e) {
            call.reject("Aquest telèfon no deixa triar carpetes");
        }
    }

    @ActivityCallback
    private void triada(PluginCall call, ActivityResult r) {
        if (call == null) return;
        Uri u = r.getResultCode() == Activity.RESULT_OK && r.getData() != null ? r.getData().getData() : null;
        if (u == null) { call.resolve(new JSObject()); return; }       // s'ha deixat córrer
        ContentResolver cr = getContext().getContentResolver();
        try {
            int donats = r.getData().getFlags() & PERMISOS;
            cr.takePersistableUriPermission(u, donats == 0 ? Intent.FLAG_GRANT_READ_URI_PERMISSION : donats);
        } catch (SecurityException e) {
            call.reject("Android no ha donat el permís de la carpeta");
            return;
        }
        JSObject o = new JSObject();
        o.put("uri", u.toString());
        o.put("nom", nom(cr, DocumentsContract.buildDocumentUriUsingTree(u, DocumentsContract.getTreeDocumentId(u))));
        call.resolve(o);
    }

    /** Les cançons de la carpeta i de les de dins: { cami, doc }. */
    @PluginMethod
    public void llista(PluginCall call) {
        Uri arbre = seva(getContext(), call.getString("uri"));
        if (arbre == null) { call.reject("Sense permís per a la carpeta"); return; }
        execute(() -> {
            try {
                JSObject o = new JSObject();
                o.put("cancons", recorre(getContext().getContentResolver(), arbre));
                call.resolve(o);
            } catch (Exception e) {                                    // la targeta no hi és, la carpeta ja no existeix…
                call.reject("No s'ha pogut llegir la carpeta");
            }
        });
    }

    private static JSArray recorre(ContentResolver cr, Uri arbre) {
        JSArray r = new JSArray();
        ArrayDeque<String[]> perMirar = new ArrayDeque<>();            // { document, camí }
        perMirar.add(new String[] { DocumentsContract.getTreeDocumentId(arbre), "" });
        String[] que = { DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_MIME_TYPE };
        boolean arrel = true;
        while (!perMirar.isEmpty() && r.length() < MAXIM) {
            String[] d = perMirar.poll();
            try (Cursor c = cr.query(DocumentsContract.buildChildDocumentsUriUsingTree(arbre, d[0]), que, null, null, null)) {
                if (c == null) {
                    if (arrel) throw new IllegalStateException("no respon");
                    continue;
                }
                while (c.moveToNext() && r.length() < MAXIM) {
                    String nom = c.getString(1);
                    if (nom == null || nom.startsWith(".") || nom.indexOf('/') >= 0) continue;
                    if (DocumentsContract.Document.MIME_TYPE_DIR.equals(c.getString(2))) perMirar.add(new String[] { c.getString(0), d[1] + nom + "/" });
                    else if (Baixada.esCanco(nom)) {
                        JSObject x = new JSObject();
                        x.put("cami", d[1] + nom);
                        x.put("doc", c.getString(0));
                        r.put(x);
                    }
                }
            } catch (RuntimeException e) {
                if (arrel) throw e;                                    // d'una de dins que no es deixa llegir, se'n passa
            }
            arrel = false;
        }
        return r;
    }

    /** Esborra els fitxers del telèfon. Torna els que s'han esborrat de debò. */
    @PluginMethod
    public void esborra(PluginCall call) {
        Uri arbre = seva(getContext(), call.getString("uri"));
        JSArray docs = call.getArray("docs");
        if (arbre == null || docs == null) { call.reject("Sense permís per a la carpeta"); return; }
        execute(() -> {
            JSArray fets = new JSArray();
            for (int i = 0; i < docs.length(); i++) {
                String doc = docs.optString(i, "");
                try {
                    if (!doc.isEmpty() && DocumentsContract.deleteDocument(getContext().getContentResolver(), DocumentsContract.buildDocumentUriUsingTree(arbre, doc))) fets.put(doc);
                } catch (FileNotFoundException | RuntimeException e) {
                    // aquest es queda
                }
            }
            JSObject o = new JSObject();
            o.put("fets", fets);
            call.resolve(o);
        });
    }

    /** S'ha tret de la Biblioteca: l'app ja no hi ha d'entrar. */
    @PluginMethod
    public void oblida(PluginCall call) {
        Uri u = seva(getContext(), call.getString("uri"));
        if (u != null) {
            ContentResolver cr = getContext().getContentResolver();
            for (int f : new int[] { Intent.FLAG_GRANT_READ_URI_PERMISSION, Intent.FLAG_GRANT_WRITE_URI_PERMISSION }) {
                try { cr.releasePersistableUriPermission(u, f); } catch (SecurityException e) { /* aquest no el teníem */ }
            }
        }
        call.resolve();
    }

    /** La carpeta, si és una de les que s'han triat. */
    static Uri seva(Context c, String uri) {
        if (uri == null) return null;
        for (UriPermission p : c.getContentResolver().getPersistedUriPermissions()) {
            if (p.isReadPermission() && p.getUri().toString().equals(uri)) return p.getUri();
        }
        return null;
    }

    /** Un document d'una carpeta triada, obert per llegir. El sistema mateix comprova que hi és a dins. */
    static ParcelFileDescriptor obre(Context c, Uri document) throws FileNotFoundException {
        return c.getContentResolver().openFileDescriptor(document, "r");
    }

    private static String nom(ContentResolver cr, Uri document) {
        try (Cursor c = cr.query(document, new String[] { DocumentsContract.Document.COLUMN_DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        } catch (RuntimeException e) {
            // sense nom: la pàgina n'hi posa un
        }
        return "";
    }
}
