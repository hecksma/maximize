package io.github.hecksma.maximize;

import android.util.AtomicFile;
import android.util.Log;
import android.webkit.JavascriptInterface;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Zweite Kopie aller Daten in einer Datei der App. Android darf den Browser-Speicher bei Platzmangel leeren,
 * diese Datei nicht. Gelesen wird ohne Warten (JavascriptInterface), weil die Daten beim Start da sein
 * müssen, bevor das erste Skript sie braucht.
 */
@CapacitorPlugin(name = "Speicher")
public class SpeicherPlugin extends Plugin {

    // Ein einzelner Thread hält die Reihenfolge der Schreibvorgänge ein
    private static final ExecutorService SCHREIBER = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        getBridge().getWebView().addJavascriptInterface(new Kopie(new File(getContext().getFilesDir(), "daten.json")), "MaximizeSpeicher");
    }

    static class Kopie {

        private final AtomicFile datei;

        Kopie(File f) {
            datei = new AtomicFile(f);
        }

        @JavascriptInterface
        public String lesen() {
            try {
                return new String(datei.readFully(), StandardCharsets.UTF_8);
            } catch (IOException e) {
                return "";
            }
        }

        @JavascriptInterface
        public void schreiben(String json) {
            SCHREIBER.execute(() -> {
                // AtomicFile ersetzt die alte Datei erst, wenn die neue vollständig ist
                FileOutputStream out = null;
                try {
                    out = datei.startWrite();
                    out.write(json.getBytes(StandardCharsets.UTF_8));
                    datei.finishWrite(out);
                } catch (IOException e) {
                    if (out != null) datei.failWrite(out);
                    Log.e("Maximize", "Datenkopie konnte nicht geschrieben werden", e);
                }
            });
        }
    }
}
