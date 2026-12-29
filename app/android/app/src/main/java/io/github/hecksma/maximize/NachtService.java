package io.github.hecksma.maximize;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.AudioRecordingConfiguration;
import android.media.MediaRecorder;
import android.os.BatteryManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import java.io.IOException;

/**
 * Misst über Nacht, wie viel Bewegung zu hören ist. Der Ton bleibt nur für 0,1 Sekunden im Arbeitsspeicher und wird
 * sofort in Zahlen umgerechnet (siehe Nachtgeraeusche). Gespeichert wird allein die Kurve (siehe NachtDatei).
 * Android erlaubt das Mikrofon nur, wenn die Messung bei geöffneter App beginnt, und zeigt sie als Benachrichtigung an.
 */
public class NachtService extends Service {

    private static final String KANAL = "nacht", BEENDEN = "beenden";
    private static final int NUMMER = 3;
    /** Darunter hört die Messung ohne Ladekabel auf, damit der Akku noch für den Wecker reicht. */
    private static final int AKKU_MINDESTENS = 20;

    // Gewünschter Stand, nur im Haupt-Thread ändern. bis = 0: nicht messen.
    private static volatile long beginn = 0, bis = 0;
    private static volatile NachtService laeuft = null;

    private volatile Thread messung;
    private PowerManager.WakeLock wach;

    /** Beginnt die Messung oder verschiebt bei laufender Messung nur ihr spätestes Ende. */
    static void messen(Context context, long neuerBeginn, long neuesEnde) {
        beginn = neuerBeginn;
        bis = neuesEnde;
        if (!misst()) ContextCompat.startForegroundService(context, new Intent(context, NachtService.class));
    }

    /** Hört auf. Ein Start, den Android noch nicht zugestellt hat, beendet sich danach selbst. */
    static void aufhoeren() {
        bis = 0;
        NachtService s = laeuft;
        if (s != null && s.messung != null) s.beenden();
    }

    static boolean misst() {
        NachtService s = laeuft;
        return s != null && s.messung != null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        laeuft = this;
        NotificationChannel kanal = new NotificationChannel(KANAL, "Nacht messen", NotificationManager.IMPORTANCE_LOW);
        kanal.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(kanal);
        wach = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "maximize:nacht");
        wach.setReferenceCounted(false);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && BEENDEN.equals(intent.getAction())) {
            new NachtDatei(getFilesDir()).ende();
            bis = 0;
            beenden();
            return START_NOT_STICKY;
        }
        try {
            int art = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : 0;
            ServiceCompat.startForeground(this, NUMMER, anzeige(), art);
        } catch (RuntimeException e) {
            // Erlaubnis fehlt oder die App ist nicht mehr vorne. Android verlangt trotzdem erst die Benachrichtigung,
            // sonst stürzt die App beim Beenden ab. Die andere Art braucht keine Erlaubnis.
            Log.w("Maximize", "Messung nicht erlaubt", e);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                ServiceCompat.startForeground(this, NUMMER, anzeige(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            }
            beenden();
            return START_NOT_STICKY;
        }
        long rest = bis - System.currentTimeMillis();
        if (rest <= 0) {
            beenden();
        } else if (messung == null) {
            wach.acquire(NachtDatei.MAX_MINUTEN * 60000L);
            messung = new Thread(this::zuhoeren, "nacht");
            messung.start();
        }
        return START_NOT_STICKY;
    }

    private Notification anzeige() {
        Intent oeffnen = new Intent(this, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        Intent stopp = new Intent(this, NachtService.class).setAction(BEENDEN);
        return new NotificationCompat.Builder(this, KANAL)
            .setSmallIcon(R.drawable.ic_stat_maximize)
            .setContentTitle("Nacht wird gemessen")
            .setContentText("Nur Bewegung, keine Tonaufnahme")
            .setColor(0xFFE8A33D)
            .setShowWhen(false)
            .setOngoing(true)
            .setSilent(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(PendingIntent.getActivity(this, 0, oeffnen, PendingIntent.FLAG_IMMUTABLE))
            .addAction(0, "Messung beenden", PendingIntent.getService(this, 1, stopp, PendingIntent.FLAG_IMMUTABLE))
            .build();
    }

    // Läuft in einem eigenen Thread bis zum Ende der Nacht
    private void zuhoeren() {
        Thread ich = Thread.currentThread();
        AudioRecord mikrofon = null;
        try {
            mikrofon = mikrofon();
            mikrofon.startRecording();
            NachtDatei datei = new NachtDatei(getFilesDir());
            Nachtgeraeusche ohr = new Nachtgeraeusche();
            float[] ton = new float[Nachtgeraeusche.STUECK];
            long start = beginn;
            int minute = minute(start);
            while (messung == ich && System.currentTimeMillis() < bis) {
                int n = mikrofon.read(ton, 0, ton.length, AudioRecord.READ_BLOCKING);
                if (n < 0) throw new IOException("Mikrofon meldet " + n);
                // Nutzt eine andere App das Mikrofon, liefert Android nur Stille. Die darf nicht als ruhiger Schlaf zählen.
                if (!stumm(mikrofon, ton, n)) ohr.stueck(ton, n);
                int jetzt = minute(start);
                if (jetzt == minute) continue;
                int sekunden = ohr.minuteFertig();
                if (messung != ich) break;
                if (sekunden >= 0 && minute >= 0) datei.minute(minute, sekunden);
                minute = jetzt;
                if (akkuSchwach()) break;
            }
        } catch (IOException | RuntimeException e) {
            Log.e("Maximize", "Messung abgebrochen", e);
        } finally {
            if (mikrofon != null) mikrofon.release();
            ContextCompat.getMainExecutor(this).execute(() -> {
                if (messung == ich) beenden(); // sonst läuft vielleicht schon die nächste Messung
            });
        }
    }

    private static int minute(long start) {
        return (int) ((System.currentTimeMillis() - start) / 60000);
    }

    @SuppressLint("MissingPermission") // geprüft in NachtPlugin, ohne Erlaubnis scheitert schon startForeground
    private static AudioRecord mikrofon() throws IOException {
        AudioFormat format = new AudioFormat.Builder()
            .setSampleRate(Nachtgeraeusche.RATE)
            .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
            .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
            .build();
        int puffer = AudioRecord.getMinBufferSize(Nachtgeraeusche.RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_FLOAT);
        AudioRecord r = new AudioRecord.Builder()
            // Diese Quelle verändert die Lautstärke nicht von selbst, sonst wäre eine leise Nacht so laut wie eine unruhige
            .setAudioSource(MediaRecorder.AudioSource.VOICE_RECOGNITION)
            .setAudioFormat(format)
            .setBufferSizeInBytes(Math.max(puffer, Nachtgeraeusche.RATE * 4 * 2)) // 2 Sekunden
            .build();
        if (r.getState() != AudioRecord.STATE_INITIALIZED) {
            r.release();
            throw new IOException("Mikrofon nicht verfügbar");
        }
        return r;
    }

    private static boolean stumm(AudioRecord mikrofon, float[] ton, int n) {
        for (int i = 0; i < n; i++) if (ton[i] != 0) return false;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return true;
        AudioRecordingConfiguration c = mikrofon.getActiveRecordingConfiguration();
        return c == null || c.isClientSilenced();
    }

    private boolean akkuSchwach() {
        Intent akku = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        if (akku == null) return false;
        int stand = akku.getIntExtra(BatteryManager.EXTRA_LEVEL, 100) * 100 / Math.max(1, akku.getIntExtra(BatteryManager.EXTRA_SCALE, 100));
        return akku.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) == 0 && stand < AKKU_MINDESTENS;
    }

    private void beenden() {
        messung = null;
        if (wach.isHeld()) wach.release();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        messung = null;
        if (wach.isHeld()) wach.release();
        if (laeuft == this) laeuft = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
