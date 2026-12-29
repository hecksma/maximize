package io.github.hecksma.maximize;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.Build;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * Läuft nur während einer Satzpause. Eine geplante Benachrichtigung reicht nicht, weil Android sie im
 * Tiefschlaf höchstens alle 9 Minuten zulässt. Zeigt die Restzeit und spielt am Ende die Glocke.
 */
public class PauseService extends Service {

    private static final String KANAL = "pause";
    private static final int NUMMER = 2;

    // Gewünschter Stand. Alles hier läuft auf dem Haupt-Thread.
    private static long ende = 0;
    private static boolean ton = true, vibration = true;
    private static PauseService laeuft = null;
    // Starts, die Android noch nicht zugestellt hat. Vorher darf der Dienst nicht enden, sonst stürzt die App ab.
    private static int offen = 0;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable fertig = this::pauseVorbei;
    private PowerManager.WakeLock wach;

    /** Startet, verschiebt oder beendet (bis = 0) die Pause. */
    static void setzen(Context context, long bis, boolean mitTon, boolean mitVibration) {
        ton = mitTon;
        vibration = mitVibration;
        ende = bis;
        if (bis > System.currentTimeMillis()) {
            ContextCompat.startForegroundService(context, new Intent(context, PauseService.class));
            offen++;
            Glocke.vorbereiten();
        } else if (laeuft != null) {
            laeuft.beenden();
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        laeuft = this;
        NotificationChannel kanal = new NotificationChannel(KANAL, "Satzpause", NotificationManager.IMPORTANCE_LOW);
        kanal.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(kanal);
        wach = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "maximize:pause");
        wach.setReferenceCounted(false);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        // Android verlangt die Benachrichtigung nach jedem Start, auch wenn die Pause schon wieder vorbei ist
        int art = Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE : 0;
        ServiceCompat.startForeground(this, NUMMER, anzeige(), art);
        offen = Math.max(0, offen - 1);
        handler.removeCallbacks(fertig);
        long rest = ende - System.currentTimeMillis();
        if (rest <= 0) {
            beenden();
        } else {
            // Ohne diese Sperre bliebe der Timer stehen, sobald das gesperrte Handy einschläft
            wach.acquire(rest + 5000);
            handler.postDelayed(fertig, rest);
        }
        return START_NOT_STICKY;
    }

    private Notification anzeige() {
        Intent oeffnen = new Intent(this, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        return new NotificationCompat.Builder(this, KANAL)
            .setSmallIcon(R.drawable.ic_stat_maximize)
            .setContentTitle("Pause")
            .setColor(0xFFE8A33D)
            .setWhen(ende)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setOngoing(true)
            .setSilent(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(PendingIntent.getActivity(this, 0, oeffnen, PendingIntent.FLAG_IMMUTABLE))
            .build();
    }

    private void pauseVorbei() {
        Log.i("Maximize", "Pause vorbei, Abweichung " + (System.currentTimeMillis() - ende) + " ms");
        if (vibration) vibrieren();
        // Erst nach der Glocke beenden, sonst könnte Android die App mitten im Ton anhalten
        if (ton) Glocke.spielen(this, handler);
        wach.acquire(4000);
        handler.postDelayed(this::beendenWennVorbei, 2500);
    }

    // In den 2,5 Sekunden kann schon die nächste Pause begonnen haben
    private void beendenWennVorbei() {
        if (ende <= System.currentTimeMillis()) beenden();
    }

    @SuppressWarnings("deprecation")
    private void vibrieren() {
        Vibrator v = getSystemService(Vibrator.class);
        VibrationEffect effekt = VibrationEffect.createOneShot(700, VibrationEffect.DEFAULT_AMPLITUDE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            v.vibrate(effekt, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM));
        } else {
            v.vibrate(effekt);
        }
    }

    private void beenden() {
        handler.removeCallbacks(fertig);
        if (offen > 0) return; // onStartCommand kommt noch und beendet den Dienst dann selbst
        if (wach.isHeld()) wach.release();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(fertig);
        if (wach.isHeld()) wach.release();
        if (laeuft == this) laeuft = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
