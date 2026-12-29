# Maximize: Regeln für Claude

Persönliche Alltags-App von Max mit vier Bereichen: **Planner** (Aufgaben, Notizen, Einkauf), **Habits**, **Gym** und **Schlaf**.
Heute ist sie eine Web-App (PWA) auf GitHub Pages. Daraus entsteht gerade eine richtige Android-App (Ordner `app/`, Capacitor), siehe `ROADMAP.md`.
Aufbau, Datenspeicher und Änderungsverlauf stehen in `README.md`.

**Grundlage ist der App-Standard** (Skill `app-standard`), der für alle Apps von Max gilt: Design, Abstände, Bedienung, Texte, Technik. Vor sichtbaren Änderungen laden. Hier steht nur, was für Maximize zusätzlich gilt oder bewusst anders ist. Die App ist seit 2.14.10 vollständig angeglichen.

## Niemals

- **Keine persönlichen Daten ins Repository.** Es ist öffentlich. Gemeint sind vor allem Sicherungen (`maximize-sicherung-*.json`), Trainings-CSV und Screenshots mit echten Daten.
- **Keine Schlüssel oder Passwörter ins Repository**, auch keine API-Schlüssel und keinen Signaturschlüssel der Android-App (`*.jks`, `*.keystore`).
- **Keine Screenshots oder Testdateien committen.** Sie gehören in einen Ordner außerhalb des Repositorys.
- **Nichts Unfertiges auf `main` pushen.** Jeder Push auf `main` geht nach etwa einer Minute live auf Max' Handy. Deshalb erst testen, dann ohne Rückfrage direkt auf `main` pushen, ohne Pull Request (Max, 29.12.2026), und ihm sagen, was neu ist. Schlägt ein Test fehl, nicht veröffentlichen. Keine eigenen Branches.
- **Keine bestehenden Daten gefährden.** Alte Sicherungen müssen immer ladbar bleiben.

## Zusammenarbeit mit Max

- Auf Deutsch antworten, in einfacher Sprache. Fachbegriffe kurz erklären.
- Bei größeren neuen Funktionen erst einen Vorschlag machen und gemeinsam entscheiden, dann bauen. Klare kleine Wünsche direkt umsetzen.
- Bei sichtbaren Änderungen Screenshots im Handyformat mitschicken. Bei Farben und Formen mehrere Varianten zur Auswahl zeigen.
- Ehrlich sagen, was nur im Browser getestet wurde und was Max auf dem Handy prüfen muss.
- Mehrere Wünsche zu einer Veröffentlichung bündeln.

## Code

- **Android-App:** Sie nutzt dieselben Web-Dateien. Android-Funktionen nur über `window.MaximizeApp` aufrufen (`app/web/native.js`) und immer prüfen, ob es vorhanden ist, damit die Web-Version weiterläuft. `app/www` und `app/update` werden erzeugt und nie von Hand geändert. Neue Installationsdateien sind lästig für Max, deshalb Änderungen unter `app/android` sammeln.
- Reines HTML, CSS und JavaScript, ohne Framework, Bibliotheken und Build-Schritt. Die Skripte laden in der Reihenfolge aus `index.html` und teilen sich Funktionen und Variablen. Vor neuen globalen Namen prüfen, ob es sie schon gibt.
- Kommentare auf Deutsch. Sie erklären, warum etwas so gelöst ist.
- Neue Datei: in `index.html` **und** in `APP_FILES` in `sw.js` eintragen.
- Alles, was von außen kommt (Import, Eingaben), wird geprüft. Text kommt nur über `escapeHtml` ins HTML, formatierte Notizen nur über `cleanHtml`.
- Neue Datenfelder an vier Stellen beachten: Prüfung (`sanitize…`), Zusammenführen (`merge…`), Export und Import in `backup.js`, und bei geändertem Aufbau `SCHEMA_VERSION` mit `migrate()`.
- Datumswerte sind Text (`2026-10-24`) in Ortszeit, die Woche beginnt am Montag. Vorhandene Helfer in `core.js` benutzen.
- Farben nur über die CSS-Variablen in `css/style.css`, mit den Namen aus dem App-Standard. Dazu kommen `--done` (Erledigtes), `--hair`, `--fill`, `--lift`, `--thumb`, `--on-soft` und `--danger-text`. Jeder Bereich hat sein eigenes Schema über `data-area`.

## Bewusst anders als der App-Standard (von Max so entschieden)

- Keine Erinnerung an die Datensicherung nach 30 Tagen (Max, 29.12.2026). Die tägliche Sicherung der Android-App bleibt.
- Eine Hauptfarbe je Bereich statt einer für die ganze App.
- Schriftstärke 400 und 500 statt 600, Listen auf einer gemeinsamen Fläche, neutraler Umschalter (siehe „Ruhige Formen“).

## Bedienung und Aussehen (von Max so entschieden)

- Ruhig, kompakt, wenig Text.
- **Hell und Dunkel** (Max, 29.12.2026): Die App kann beides, wählbar in den Einstellungen unter „Darstellung“: Automatisch (folgt dem Handy, voreingestellt), Hell, Dunkel. Technik in `js/theme.js`, Farben in `css/style.css`. Ändert sich ein `--bg`, auch `AREA_BG` in `theme.js` anpassen.
- Dunkle Farben: Habits Olivgrün, Gym Anthrazit mit Stahlgrau, Schlaf warmes Glutbraun mit Kerzenorange, Planner Ocker-Orange. Sie bleiben, wie sie sind.
- Helle Farben, Entwurf „Papier“ (Max, 29.12.2026): Hintergrund mit einem Hauch der Bereichsfarbe, weiße Karten, dunklere Hauptfarben.
- Ruhige Formen in Hell und Dunkel (Max, 29.12.2026, Entwurf „Liste“):
  - Gleichartige Einträge liegen zusammen auf einer Fläche, getrennt durch feine Linien (`--hair`), nicht als einzelne Karten.
  - Flächen und Abstand statt Rahmen: Eingaben und Nebenknöpfe mit `--fill`, Karten mit `--lift`.
  - Kräftige Bereichsfarbe nur für die wichtigste Schaltfläche und Erledigtes. Ausgewähltes bekommt `--soft` mit `--on-soft`. Der Umschalter der Teilbereiche geht über die volle Breite und ist neutral (`--thumb`).
  - Schriftstärke 400 für Einträge, 500 für Titel und Überschriften. Fett nur für kleine Markierungen.
- Schrift: überall die Systemschrift über `--font` (Max, 29.12.2026), nichts von fremden Servern laden.
- Uhrzeiten immer 24 Stunden, Gewichte immer kg.
- Löschen, Verwerfen und Entfernen immer über `twoStep`. Leicht umkehrbare Aktionen bekommen keine Bestätigung. Keine Browserfenster (`alert`, `confirm`).
- Fenster kommen von unten und schließen per Zurück-Geste, Esc oder Tipp daneben. Hat sich etwas geändert, fragt `askSheet` nach (`hasUnsaved` in `js/nav.js`). Fenster mit Eingaben dafür in `ASK_SHEETS` eintragen, Notizen speichern stattdessen von selbst. „Abbrechen“ fragt nicht.
- Leere Seiten über `emptyHtml`: ein Satz und eine Schaltfläche für den ersten Schritt.
- Die Zurück-Geste schließt nur die oberste Ebene. Ein Tipp auf das Bereichssymbol führt zur Startseite des Bereichs.
- Sortieren per Ziehen nur am Griff (sechs Punkte), nicht über den Namen.
- Text ist nur in Eingabefeldern und im Notiz-Editor markierbar.
- Pausenton im Gym: nur am Ende der Pause, und die Musik soll nicht dauerhaft gestört werden. Mit Kopfhörern soll er nur dort zu hören sein.
- Geheimbereich: öffnet nur über das eigene gezeichnete Zeichen oder die 3-stellige PIN (Versionszeile in den Einstellungen gedrückt halten). Die Erkennung bleibt streng. Er ist Sichtschutz, keine Verschlüsselung. Nirgends in der Oberfläche darauf hinweisen, solange er gesperrt ist.

## Veröffentlichen (Web-App)

1. Version an drei Stellen erhöhen: `APP_VERSION` in `js/core.js`, alle `?v=` in `index.html` und die Zahl in `CACHE` in `sw.js` (eigener Zähler, zum Beispiel `maximize-v49`). Fehlt eine davon, mischt das Handy alte und neue Dateien.
2. Änderung unten in `README.md` eintragen.
3. Ist die Sache fertig und getestet, direkt auf `main` pushen, ohne Rückfrage und ohne Pull Request. Danach prüfen, ob die Dateien richtig online sind.
4. Gilt auch für die Android-App: vor dem Push in `app` einmal `npm run sync` ausführen und `app/update` mit einchecken. Sonst bekommt sie das Update nicht.
5. Max schließt die App ganz, öffnet sie neu und prüft die Version unten in den Einstellungen.

Versionsnummer: Die erste Zahl steigt nur bei einem gemeinsam beschlossenen Meilenstein, die zweite pro Arbeitstag, die dritte pro Veröffentlichung am selben Tag.

## Testen

Im Repository liegen keine automatischen Tests. Nach Änderungen die App über einen lokalen Webserver (nicht per Doppelklick, sonst fehlt der Service Worker) im Handyformat durchspielen, mit erfundenen Daten. Mindestens prüfen: Start ohne Fehler in der Konsole, der geänderte Ablauf, Neuladen, Sicherung exportieren und wieder importieren. Sichtbare Änderungen bei 320, 360 und 390 px in Hell und Dunkel ansehen, vor allem die Abstände der Texte zum Rand ihres Feldes.
