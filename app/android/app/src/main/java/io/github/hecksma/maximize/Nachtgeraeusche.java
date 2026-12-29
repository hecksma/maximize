package io.github.hecksma.maximize;

import java.util.Arrays;

/**
 * Macht aus dem Ton einer Minute eine einzige Zahl: wie viele Sekunden lang Bewegung zu hören war.
 * Der Ton selbst wird nirgends gespeichert. Bewusst ohne Android-Teile, damit es sich am PC testen lässt.
 *
 * Bettzeug raschelt vor allem in hohen Tönen, Schnarchen und Verkehr brummen tief. Deshalb zählen nur Geräusche,
 * die in den hohen Tönen deutlich über der üblichen Ruhe im Zimmer liegen. Diese Ruhe lernt die Klasse laufend mit,
 * so stört weder ein Ventilator noch ein leises oder lautes Mikrofon.
 */
final class Nachtgeraeusche {

    static final int RATE = 16000;
    /** Ein Stück = 0,1 Sekunden */
    static final int STUECK = RATE / 10;
    private static final int PRO_MINUTE = 600, GEDAECHTNIS = 10;
    /** Trennt bei etwa 800 Hz in tiefe und hohe Töne */
    private static final float FILTER = 0.25f;
    private static final double LEISESTES = 1e-5; // verhindert den Logarithmus von 0

    private final float[] hoch = new float[PRO_MINUTE], tief = new float[PRO_MINUTE];
    private int anzahl = 0;
    private float filter = 0;
    // Ruhe der letzten Minuten: Pegel hoch, übliche Schwankung hoch (Atmen), Pegel tief
    private final float[][] ruhe = new float[3][GEDAECHTNIS];
    private int minuten = 0;

    /** Nimmt 0,1 Sekunden Ton auf (Werte von -1 bis 1). */
    void stueck(float[] ton, int laenge) {
        if (anzahl >= PRO_MINUTE || laenge <= 0) return;
        double h = 0, t = 0;
        for (int i = 0; i < laenge; i++) {
            filter += FILTER * (ton[i] - filter);
            float rest = ton[i] - filter;
            t += filter * filter;
            h += rest * rest;
        }
        hoch[anzahl] = pegel(h / laenge);
        tief[anzahl] = pegel(t / laenge);
        anzahl++;
    }

    /** Schließt die Minute ab. Ergebnis: Sekunden mit Bewegung (0 bis 60) oder -1, wenn zu wenig zu hören war. */
    int minuteFertig() {
        int n = anzahl;
        anzahl = 0;
        if (n < PRO_MINUTE / 2) return -1;
        float[] h = Arrays.copyOf(hoch, n), t = Arrays.copyOf(tief, n);
        Arrays.sort(h);
        Arrays.sort(t);
        int platz = minuten++ % GEDAECHTNIS;
        ruhe[0][platz] = h[n / 4];
        ruhe[1][platz] = h[n * 3 / 4] - h[n / 4];
        ruhe[2][platz] = t[n / 4];
        float ruheHoch = mitte(ruhe[0]), ruheTief = mitte(ruhe[2]);
        // Mindestens 8 dB über der Ruhe. Ist gleichmäßiges Atmen zu hören, liegt die Schwelle höher.
        float schwelle = Math.min(20, Math.max(8, 3 * mitte(ruhe[1])));

        boolean[] laut = new boolean[n];
        for (int i = 0; i < n; i++) {
            float mehrHoch = hoch[i] - ruheHoch, mehrTief = tief[i] - ruheTief;
            laut[i] = mehrHoch > schwelle && mehrTief < mehrHoch + 10; // überwiegend Tiefes ist eher Schnarchen
        }
        // Kurze Lücken schließen, dann alles unter 0,3 Sekunden weglassen (Knacken, Uhrticken)
        int letzte = -10;
        for (int i = 0; i < n; i++) {
            if (!laut[i]) continue;
            if (i - letzte <= 3) Arrays.fill(laut, letzte, i, true);
            letzte = i;
        }
        int summe = 0, lauf = 0;
        for (int i = 0; i <= n; i++) {
            if (i < n && laut[i]) {
                lauf++;
            } else {
                if (lauf >= 3) summe += lauf;
                lauf = 0;
            }
        }
        return Math.min(60, Math.round(summe / 10f));
    }

    private float mitte(float[] werte) {
        float[] a = Arrays.copyOf(werte, Math.min(minuten, GEDAECHTNIS));
        Arrays.sort(a);
        return a[a.length / 2];
    }

    private static float pegel(double mittelQuadrat) {
        return (float) (20 * Math.log10(Math.max(Math.sqrt(mittelQuadrat), LEISESTES)));
    }
}
