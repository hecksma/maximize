package io.github.hecksma.maximize;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.List;

/**
 * Die Kurve einer Nacht als kleine Textdatei: zuerst der Beginn in Millisekunden, danach je Minute eine Zeile
 * „Minute Sekunden". Sie wächst jede Minute, damit nach einem Absturz oder leeren Akku nur der Rest der Nacht fehlt.
 */
final class NachtDatei {

    static final int MAX_MINUTEN = 1440;
    private static final String ENDE = "ende";

    private final File datei;

    NachtDatei(File ordner) {
        datei = new File(ordner, "nacht.txt");
    }

    private List<String> zeilen() {
        try {
            return Arrays.asList(new String(Files.readAllBytes(datei.toPath()), StandardCharsets.UTF_8).split("\n"));
        } catch (IOException e) {
            return Arrays.asList("");
        }
    }

    /** Beginn der gespeicherten Nacht oder 0. */
    long beginn() {
        try {
            return Long.parseLong(zeilen().get(0));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /** Wurde diese Messung schon bewusst beendet? */
    boolean beendet() {
        return zeilen().contains(ENDE);
    }

    void neu(long beginn) throws IOException {
        schreiben(beginn + "\n", false);
    }

    void minute(int minute, int sekunden) throws IOException {
        schreiben(minute + " " + sekunden + "\n", true);
    }

    void ende() {
        try {
            if (datei.exists()) schreiben(ENDE + "\n", true);
        } catch (IOException e) {
            // Dann gilt die Messung nur als unterbrochen
        }
    }

    void loeschen(long beginn) {
        if (beginn() == beginn) datei.delete();
    }

    /** Ein Zeichen je Minute: 0-9 und a-z für 0 bis 35 Sekunden (mehr zählt als 35), „-" = nicht gemessen. */
    String kurve() {
        char[] k = new char[MAX_MINUTEN];
        Arrays.fill(k, '-');
        int laenge = 0;
        List<String> z = zeilen();
        for (int i = 1; i < z.size(); i++) {
            String[] teile = z.get(i).split(" ");
            if (teile.length != 2) continue;
            try {
                int minute = Integer.parseInt(teile[0]), sekunden = Integer.parseInt(teile[1]);
                if (minute < 0 || minute >= MAX_MINUTEN || sekunden < 0) continue;
                k[minute] = Character.forDigit(Math.min(35, sekunden), 36);
                laenge = Math.max(laenge, minute + 1);
            } catch (NumberFormatException e) {
                // Beschädigte Zeile überspringen
            }
        }
        return new String(k, 0, laenge);
    }

    private void schreiben(String text, boolean anhaengen) throws IOException {
        try (FileOutputStream out = new FileOutputStream(datei, anhaengen)) {
            out.write(text.getBytes(StandardCharsets.UTF_8));
        }
    }
}
