package io.github.hecksma.maximize;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;

/**
 * Verwaltet heruntergeladene Fassungen des Web-Teils, damit Updates ohne neue Installation gehen.
 * Eine neue Fassung gilt erst als gut, wenn die App damit einmal richtig gestartet ist. Startet sie
 * zweimal nicht, nimmt die App die letzte gute oder die mitgelieferte Fassung.
 */
class WebFassung {

    private static final int VERSUCHE = 2;
    // Diese Dateien gehören zum Android-Teil und kommen immer aus der installierten App
    private static final String[] AUS_DER_APP = { "capacitor.js", "icon-192.png", "fonts/fraunces.woff2", "fonts/inter.woff2" };

    private final Context context;
    private final SharedPreferences prefs;
    private final File ordner;

    WebFassung(Context context) {
        this.context = context;
        prefs = context.getSharedPreferences("web-fassung", Context.MODE_PRIVATE);
        ordner = new File(context.getFilesDir(), "web");
    }

    String appVersion() {
        try {
            return context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "0.0.0";
        }
    }

    /** Welche Fassung soll starten? null = die mitgelieferte. */
    synchronized File beimStart() {
        String version = prefs.getString("version", null);
        if (version == null) return null;
        if (!brauchbar(version)) {
            aufMitgelieferte();
            return null;
        }
        if (!prefs.getBoolean("gut", false)) {
            int versuche = prefs.getInt("versuche", 0);
            if (versuche >= VERSUCHE) {
                String vorher = prefs.getString("vorher", null);
                prefs.edit().putString("schlecht", version).commit();
                loeschen(new File(ordner, version));
                if (vorher == null || !brauchbar(vorher)) {
                    aufMitgelieferte();
                    return null;
                }
                prefs.edit().putString("version", vorher).putBoolean("gut", true).remove("vorher").commit();
                return new File(ordner, vorher);
            }
            // commit statt apply: Der Zähler muss auch stehen, wenn die App gleich abstürzt
            prefs.edit().putInt("versuche", versuche + 1).commit();
        }
        return new File(ordner, version);
    }

    // Eine neu installierte App bringt oft schon einen neueren Web-Teil mit
    private boolean brauchbar(String version) {
        return new File(ordner, version + "/index.html").isFile() && vergleiche(version, appVersion()) > 0;
    }

    private void aufMitgelieferte() {
        prefs.edit().remove("version").remove("vorher").remove("gut").remove("versuche").commit();
        loeschen(ordner);
    }

    /** Die App ist mit der aktuellen Fassung richtig gestartet. */
    synchronized void gestartet(String version) {
        if (!version.equals(prefs.getString("version", null)) || prefs.getBoolean("gut", false)) return;
        prefs.edit().putBoolean("gut", true).remove("versuche").remove("vorher").commit();
        File[] alle = ordner.listFiles();
        if (alle != null) for (File f : alle) if (!f.getName().equals(version)) loeschen(f);
    }

    String schlechte() {
        return prefs.getString("schlecht", "");
    }

    String wartende() {
        return prefs.getString("version", "");
    }

    /** Legt eine geprüfte Fassung bereit. Sie startet beim nächsten Öffnen oder über „Aktualisieren". */
    synchronized void ablegen(String version, Map<String, String> dateien) throws IOException {
        if (!version.matches("\\d{1,4}\\.\\d{1,4}\\.\\d{1,4}")) throw new IOException("Version ungültig");
        File neu = new File(ordner, version + ".neu");
        loeschen(neu);
        for (Map.Entry<String, String> d : dateien.entrySet()) {
            if (!d.getKey().matches("([A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+(\\.[A-Za-z0-9_-]+)+")) throw new IOException("Dateiname ungültig");
            schreiben(new File(neu, d.getKey()), d.getValue().getBytes(StandardCharsets.UTF_8));
        }
        for (String name : AUS_DER_APP) {
            try (InputStream in = context.getAssets().open("public/" + name)) {
                ByteArrayOutputStream inhalt = new ByteArrayOutputStream();
                byte[] stueck = new byte[16384];
                for (int n; (n = in.read(stueck)) > 0; ) inhalt.write(stueck, 0, n);
                schreiben(new File(neu, name), inhalt.toByteArray());
            }
        }
        if (!new File(neu, "index.html").isFile()) throw new IOException("index.html fehlt");
        File ziel = new File(ordner, version);
        loeschen(ziel);
        if (!neu.renameTo(ziel)) throw new IOException("Umbenennen fehlgeschlagen");
        String bisher = prefs.getString("version", null);
        SharedPreferences.Editor e = prefs.edit().putString("version", version).putBoolean("gut", false).putInt("versuche", 0);
        if (bisher != null && !bisher.equals(version) && prefs.getBoolean("gut", false)) e.putString("vorher", bisher);
        e.commit();
    }

    private static void schreiben(File ziel, byte[] inhalt) throws IOException {
        File dir = ziel.getParentFile();
        if (dir != null && !dir.isDirectory() && !dir.mkdirs()) throw new IOException("Ordner fehlt");
        try (FileOutputStream out = new FileOutputStream(ziel)) {
            ((OutputStream) out).write(inhalt);
            out.getFD().sync();
        }
    }

    private static void loeschen(File f) {
        File[] kinder = f.listFiles();
        if (kinder != null) for (File k : kinder) loeschen(k);
        f.delete();
    }

    static int vergleiche(String a, String b) {
        String[] x = a.split("\\."), y = b.split("\\.");
        for (int i = 0; i < 3; i++) {
            int d = teil(x, i) - teil(y, i);
            if (d != 0) return d;
        }
        return 0;
    }

    private static int teil(String[] t, int i) {
        try {
            return Integer.parseInt(t[i]);
        } catch (RuntimeException e) {
            return 0;
        }
    }
}
