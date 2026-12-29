package io.github.hecksma.maximize;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.os.Handler;
import android.util.Log;

/** Die Boxring-Glocke am Ende der Pause, gleicher Klang wie beep() in gym-workout.js. */
final class Glocke {

    private static final int RATE = 44100;
    private static final double VORLAUF = 0.15; // Stille am Anfang, weil Bluetooth-Kopfhörer kurz zum Aufwachen brauchen
    private static final double LAENGE = VORLAUF + 1.4;
    // Verhältnis zum Grundton, Lautstärke, Dauer in Sekunden
    private static final double[][] TEILTOENE = { { 1, 1, 0.9 }, { 2.76, 0.65, 0.6 }, { 5.4, 0.4, 0.35 }, { 8.93, 0.22, 0.2 } };

    private static short[] fertigeWelle;

    private Glocke() {}

    /** Berechnet den Klang vorab, damit er am Ende der Pause ohne Verzögerung kommt. */
    static void vorbereiten() {
        new Thread(Glocke::welle).start();
    }

    static void spielen(Context context, Handler handler) {
        // USAGE_MEDIA: Mit Kopfhörern kommt der Ton nur dort an. Wecker- und Hinweistöne kämen zusätzlich aus dem Lautsprecher.
        AudioAttributes art = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        AudioManager audio = context.getSystemService(AudioManager.class);
        // Musik wird nur für den kurzen Ton leiser und danach von selbst wieder normal
        AudioFocusRequest fokus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(art).build();
        try {
            short[] welle = welle();
            AudioTrack spur = new AudioTrack.Builder()
                .setAudioAttributes(art)
                .setAudioFormat(
                    new AudioFormat.Builder()
                        .setSampleRate(RATE)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build()
                )
                .setTransferMode(AudioTrack.MODE_STATIC)
                .setBufferSizeInBytes(welle.length * 2)
                .build();
            spur.write(welle, 0, welle.length);
            audio.requestAudioFocus(fokus);
            spur.play();
            handler.postDelayed(
                () -> {
                    spur.release();
                    audio.abandonAudioFocusRequest(fokus);
                },
                (long) (LAENGE * 1000) + 300
            );
        } catch (RuntimeException e) {
            audio.abandonAudioFocusRequest(fokus);
            Log.e("Maximize", "Glocke konnte nicht gespielt werden", e);
        }
    }

    private static synchronized short[] welle() {
        if (fertigeWelle != null) return fertigeWelle;
        double[] summe = new double[(int) (LAENGE * RATE)];
        for (double schlag : new double[] { 0, 0.2, 0.4 }) {
            for (double[] t : TEILTOENE) {
                int start = (int) ((VORLAUF + schlag) * RATE), n = (int) (t[2] * RATE);
                double spitze = 0.32 * t[1], anstieg = 0.004;
                for (int i = 0; i < n && start + i < summe.length; i++) {
                    double s = (double) i / RATE;
                    // Wie exponentialRampToValueAtTime: in 4 ms hoch, dann gleichmäßig ausklingen
                    double h = s < anstieg
                        ? 0.0001 * Math.pow(spitze / 0.0001, s / anstieg)
                        : spitze * Math.pow(0.0001 / spitze, (s - anstieg) / (t[2] - anstieg));
                    summe[start + i] += h * Math.sin(2 * Math.PI * 1050 * t[0] * s);
                }
            }
        }
        short[] aus = new short[summe.length];
        for (int i = 0; i < aus.length; i++) aus[i] = (short) (Math.max(-1, Math.min(1, summe[i])) * 32767);
        fertigeWelle = aus;
        return aus;
    }
}
