package io.github.hecksma.maximize;

import android.app.UiModeManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import androidx.core.content.ContextCompat;

/** Hell oder Dunkel für den Moment, bevor die Seite geladen ist. Die Wahl selbst trifft js/theme.js. */
final class Darstellung {

    private static final String DATEI = "darstellung";

    private Darstellung() {}

    static void merken(Context context, String wahl, String hintergrund) {
        SharedPreferences p = context.getSharedPreferences(DATEI, Context.MODE_PRIVATE);
        if (wahl.equals(p.getString("wahl", "")) && hintergrund.equals(p.getString("hintergrund", ""))) return;
        p.edit().putString("wahl", wahl).putString("hintergrund", hintergrund).apply();
        // Ab Android 12 gilt die Wahl damit auch für das Startbild, das Android vor der App zeigt
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            int modus = "dark".equals(wahl) ? UiModeManager.MODE_NIGHT_YES : "light".equals(wahl) ? UiModeManager.MODE_NIGHT_NO : UiModeManager.MODE_NIGHT_AUTO;
            context.getSystemService(UiModeManager.class).setApplicationNightMode(modus);
        }
    }

    static int hintergrund(Context context) {
        SharedPreferences p = context.getSharedPreferences(DATEI, Context.MODE_PRIVATE);
        // Bei „Automatisch" kann das Handy seit dem letzten Mal gewechselt haben, dann passt die gemerkte Farbe nicht
        if (!"system".equals(p.getString("wahl", "system"))) {
            try {
                return Color.parseColor(p.getString("hintergrund", ""));
            } catch (IllegalArgumentException e) {
                // dann die Standardfarbe
            }
        }
        return ContextCompat.getColor(context, R.color.app_background);
    }
}
