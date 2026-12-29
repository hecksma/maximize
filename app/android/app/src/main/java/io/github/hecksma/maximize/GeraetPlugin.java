package io.github.hecksma.maximize;

import android.content.Intent;
import android.provider.AlarmClock;
import android.view.WindowManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Kleine Android-Funktionen, die eine Web-App nicht hat: Wecker stellen und Bildschirm anlassen. */
@CapacitorPlugin(name = "Geraet")
public class GeraetPlugin extends Plugin {

    /** Stellt einen einmaligen Wecker in der Uhr-App des Handys. */
    @PluginMethod
    public void setAlarm(PluginCall call) {
        Integer hour = call.getInt("hour");
        Integer minute = call.getInt("minute");
        if (hour == null || minute == null || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
            call.reject("Ungültige Uhrzeit");
            return;
        }
        Intent intent = new Intent(AlarmClock.ACTION_SET_ALARM)
            .putExtra(AlarmClock.EXTRA_HOUR, hour.intValue())
            .putExtra(AlarmClock.EXTRA_MINUTES, minute.intValue())
            .putExtra(AlarmClock.EXTRA_MESSAGE, call.getString("label", "Maximize"))
            // Ohne Zwischenfrage der Uhr-App. Nicht jede Uhr-App hält sich daran.
            .putExtra(AlarmClock.EXTRA_SKIP_UI, true);
        start(call, intent);
    }

    /** Öffnet die Weckerliste der Uhr-App. */
    @PluginMethod
    public void showAlarms(PluginCall call) {
        start(call, new Intent(AlarmClock.ACTION_SHOW_ALARMS));
    }

    /** Lässt den Bildschirm im Training an. */
    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    // Fehlt eine passende Uhr-App oder verweigert sie den Auftrag, erfährt die App davon und zeigt den Hinweis zum Selbststellen
    private void start(PluginCall call, Intent intent) {
        getActivity().runOnUiThread(() -> {
            try {
                getActivity().startActivity(intent);
                call.resolve();
            } catch (RuntimeException e) {
                call.reject("Die Uhr-App hat nicht reagiert", e);
            }
        });
    }
}
