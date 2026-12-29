package io.github.hecksma.maximize;

import android.Manifest;
import android.os.SystemClock;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.IOException;

/** Verbindet „Nacht messen" im Schlafbereich mit dem NachtService. */
@CapacitorPlugin(name = "Nacht", permissions = @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "mikrofon"))
public class NachtPlugin extends Plugin {

    /** Fragt nach dem Mikrofon. Das passiert schon beim Einschalten, damit „Gute Nacht" nie auf eine Antwort wartet. */
    @PluginMethod
    public void allow(PluginCall call) {
        if (erlaubt()) erlaubnisMelden(call);
        else requestPermissionForAlias("mikrofon", call, "erlaubnisMelden");
    }

    @PermissionCallback
    private void erlaubnisMelden(PluginCall call) {
        call.resolve(new JSObject().put("ok", erlaubt()));
    }

    private boolean erlaubt() {
        return getPermissionState("mikrofon") == PermissionState.GRANTED;
    }

    /**
     * Beginnt die Messung. Mit demselben Beginn setzt sie eine unterbrochene fort oder ändert nur das Ende.
     * Ergebnis: „laeuft", „beendet" (in der Benachrichtigung ausgeschaltet) oder „fehler".
     */
    @PluginMethod
    public void start(PluginCall call) {
        long beginn = call.getLong("start", 0L), bis = call.getLong("until", 0L);
        long spaetestens = beginn + NachtDatei.MAX_MINUTEN * 60000L;
        NachtDatei datei = datei();
        String stand = "fehler";
        try {
            if (datei.beginn() == beginn && datei.beendet()) {
                stand = "beendet";
            } else if (erlaubt() && beginn > 0 && bis > System.currentTimeMillis()) {
                if (datei.beginn() != beginn) {
                    imHauptThread(NachtService::aufhoeren);
                    datei.neu(beginn);
                }
                imHauptThread(() -> NachtService.messen(getContext(), beginn, Math.min(bis, spaetestens)));
                // Android stellt den Start erst kurz darauf zu
                long ende = SystemClock.elapsedRealtime() + 2000;
                while (!NachtService.misst() && SystemClock.elapsedRealtime() < ende) SystemClock.sleep(50);
                if (NachtService.misst()) stand = "laeuft";
            }
        } catch (IOException | RuntimeException e) {
            // bleibt „fehler"
        }
        call.resolve(new JSObject().put("state", stand));
    }

    /** Beendet die Messung. Die Kurve bleibt liegen, bis der Web-Teil sie gespeichert hat. */
    @PluginMethod
    public void stop(PluginCall call) {
        try {
            imHauptThread(NachtService::aufhoeren);
        } catch (RuntimeException e) {
            // Dann endet sie spätestens zur vorgesehenen Zeit
        }
        NachtDatei datei = datei();
        datei.ende();
        call.resolve(new JSObject().put("start", datei.beginn()).put("curve", datei.kurve()));
    }

    @PluginMethod
    public void clear(PluginCall call) {
        datei().loeschen(call.getLong("start", 0L));
        call.resolve();
    }

    private NachtDatei datei() {
        return new NachtDatei(getContext().getFilesDir());
    }

    // Plugin-Aufrufe laufen in einem eigenen Thread, der Dienst wird nur im Haupt-Thread geändert
    private void imHauptThread(Runnable r) {
        java.util.concurrent.FutureTask<Void> f = new java.util.concurrent.FutureTask<>(r, null);
        getActivity().runOnUiThread(f);
        try {
            f.get(2, java.util.concurrent.TimeUnit.SECONDS);
        } catch (InterruptedException | java.util.concurrent.ExecutionException | java.util.concurrent.TimeoutException e) {
            throw new IllegalStateException(e);
        }
    }
}
