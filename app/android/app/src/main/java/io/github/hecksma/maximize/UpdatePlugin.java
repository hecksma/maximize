package io.github.hecksma.maximize;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;

/** Updates für den Web-Teil. Heruntergeladen und geprüft wird in native.js, hier wird abgelegt und umgeschaltet. */
@CapacitorPlugin(name = "Update")
public class UpdatePlugin extends Plugin {

    /**
     * Stand der Android-Funktionen. Bei jeder neuen Funktion, die der Web-Teil braucht, um 1 erhöhen.
     * kopiere-web.mjs liest die Zahl und schreibt sie ins Update. Eine ältere App lädt es dann nicht.
     */
    static final int ANDROID_STAND = 1;

    private WebFassung fassung;

    @Override
    public void load() {
        fassung = new WebFassung(getContext());
    }

    @PluginMethod
    public void state(PluginCall call) {
        call.resolve(
            new JSObject()
                .put("android", ANDROID_STAND)
                .put("app", fassung.appVersion())
                .put("waiting", fassung.wartende())
                .put("bad", fassung.schlechte())
        );
    }

    @PluginMethod
    public void install(PluginCall call) {
        JSObject files = call.getObject("files");
        String version = call.getString("version", "");
        if (files == null) {
            call.reject("Dateien fehlen");
            return;
        }
        // Capacitor führt Plugin-Aufrufe auf einem eigenen Thread aus, die Oberfläche bleibt also frei
        try {
            Map<String, String> dateien = new HashMap<>();
            for (Iterator<String> it = files.keys(); it.hasNext(); ) {
                String name = it.next();
                dateien.put(name, files.getString(name));
            }
            fassung.ablegen(version, dateien);
            call.resolve();
        } catch (Exception e) {
            call.reject("Update konnte nicht gespeichert werden", e);
        }
    }

    @PluginMethod
    public void ready(PluginCall call) {
        fassung.gestartet(call.getString("version", ""));
        call.resolve();
    }

    /** Lädt die App sofort mit der bereitliegenden Fassung neu. */
    @PluginMethod
    public void apply(PluginCall call) {
        File web = fassung.beimStart();
        call.resolve();
        getActivity().runOnUiThread(() -> {
            if (web != null) getBridge().setServerBasePath(web.getPath());
            else getBridge().reload();
        });
    }
}
