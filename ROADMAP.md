# Maximize: Weg zur Android-App

Stand: 29.12.2026, Version 2.14.12.

## Ziel

Aus der Web-App wird eine richtige Android-App. Sie soll können, was im Browser nicht geht: Wecker stellen, Pausenton bei gesperrtem Handy, Erinnerungen, Widgets und sicherer Datenspeicher.

## Technik

**Entschieden (Max, 29.12.2026): Die bestehende App wird mit Capacitor verpackt.** Der Code bleibt, Android-Funktionen kommen Stück für Stück dazu. Fühlt sich die Hülle auf dem Handy schlecht an oder scheitert der Wecker, bleibt ein Neubau in Kotlin die Ausweichlösung.

Voraussetzungen für [Capacitor 9](https://capacitorjs.com/docs/getting-started/environment-setup): Node 24 und Android Studio 2026.1.4 oder neuer auf dem PC. Die Schritte stehen in `README.md` unter „Android-App".

Bis zum Datenumzug (Etappe 3) bleibt die Web-App die Hauptversion. Die Android-App ist so lange nur zum Ausprobieren da.

## Etappen

### 1. Hülle: die heutige App läuft als Android-App
- [x] Capacitor eingerichtet (Ordner `app/`). Die Web-Dateien werden kopiert, GitHub Pages läuft unverändert weiter.
- [x] `.gitignore`: Build-Ordner, Sicherungen, CSV, Signaturschlüssel.
- [x] Systemschrift, es werden keine Schriften geladen (Max, 29.12.2026).
- [x] Service Worker und „Nach Update suchen" sind in der App aus.
- [x] Zurück-Geste, Statusleiste und untere Leiste angebunden.
- [x] App-Icon (Doppelpfeil).
- [x] Auf dem Handy installiert und von Max getestet.

**Fertig, wenn** alle vier Bereiche auf dem Handy wie bisher funktionieren.

### 2. Wecker im Schlaf-Bereich testen
„Gute Nacht" stellt die Weckzeit als einmaligen Wecker in der Uhr-App des Handys.
- [x] Übergabe an die Uhr-App, auch wenn die Weckzeit nachträglich geändert wird.
- [x] Auf dem Handy getestet, der Wecker funktioniert.
- [x] Entschieden (Max, 29.12.2026): Der Wecker bleibt in der Uhr-App. Weil sie nicht meldet, wann er ausgeschaltet wird, fragt Maximize zur Weckzeit „Um 7:00 aufgestanden?" und Max bestätigt mit einem Tipp. Einen alten Wecker schaltet Max in der Uhr-App selbst aus. Ein eigener Wecker in Maximize bleibt eine spätere Möglichkeit.
- [x] Benachrichtigung auf dem Handy geprüft (Max, 29.12.2026).
- [ ] Vorwecker (2.14.7): auf dem Handy prüfen, ob beide Wecker in der Uhr-App stehen.
- [ ] Nacht ohne Wecker (2.14.8): auf dem Handy prüfen, ob die stumme Frage kommt.

**Fertig, wenn** der Wecker mehrere Nächte zuverlässig war. In dieser Zeit zur Sicherheit einen zweiten Wecker von Hand stellen.

### 3. Updates und Datenumzug
- [x] Web-Teil aktualisiert sich selbst, feste Signatur.
- [x] Zweite Datenkopie in einer Datei der App. Android darf den Browser-Speicher [bei Platzmangel leeren](https://capacitorjs.com/docs/guides/storage), diese Datei nicht.
- [x] Tägliche Sicherung in `Dokumente/Maximize`. Die Google-Sicherung von Android bleibt aus, damit nichts ungefragt in die Cloud geht. Max entscheidet, ob das so bleibt.
- [ ] Erstes Selbst-Update auf dem Handy prüfen.
- [x] Umzug (Max, 29.12.2026): in der Web-App „Daten sichern", in der neuen App „Daten wiederherstellen".

**Fertig, wenn** die Zahlen (Gewohnheiten, Trainings, Nächte, Aufgaben, Notizen) in beiden Apps gleich sind. Erst danach die Web-App nicht mehr benutzen, sonst laufen die Daten auseinander.

### 4. Was nur eine echte App kann
- [x] **Erinnerungen** für Aufgaben und Notizen. Auf dem Handy geprüft (Max, 29.12.2026).
- [x] **Pausenton im Gym** bei gesperrtem Handy, über einen Dienst, der nur während der Pause läuft. Auf dem Handy geprüft (Max, 29.12.2026).
- [x] **Spracheingabe** in der Android-App über einen eigenen Zusatz (`SprachePlugin`) und Auswertung mit KI (`server/worker.js`). Auf dem Handy geprüft (Max, 29.12.2026).
- [x] **Hell und Dunkel** mit Automatik. Auf dem Handy noch zu prüfen.
- [x] Fensterhintergrund beim Start passend zu Hell und Dunkel (2.14.12). Auf dem Handy noch zu prüfen.
- [ ] **Widgets** für den Startbildschirm. Welche zuerst, ist offen.

### 5. Schlaf messen (Experiment, Max, 29.12.2026)
- [x] Nächte aufzeichnen (2.14.12): pro Nacht wählbar, weil Max nicht immer allein schläft. Nur die Bewegungskurve, kein Ton, alles auf dem Handy. Angezeigt wird „ruhig“ und „unruhig“, keine REM-Phasen.
- [ ] Auf dem Handy prüfen, ob die Messung eine ganze Nacht durchläuft.
- [ ] Nach ein bis zwei Wochen mit dem Gefühl am Morgen vergleichen und die Schwelle anpassen.
- [ ] Erst wenn das passt: sanft wecken in einem Zeitfenster vor der Weckzeit. Der Wecker in der Uhr-App bleibt als Sicherheit.

### 6. Danach: neue Funktionen
Siehe Ideenliste.

## Ideenliste

**Von Max gewünscht**
- Einkauf: feine einfarbige Linien-Symbole statt Emojis (rund 160 Stück).
- Daten auch am PC ansehen. Dafür braucht es Sync mit Konto.

**Vorschläge von Claude, noch nicht entschieden**
- Heute-Übersicht als Startseite: Habits, fällige Aufgaben, nächstes Training, Schlafziel.
- Wochenrückblick über alle Bereiche.
- Zusammenhänge zeigen, zum Beispiel Training nach schlechtem Schlaf.
- Gym: Körpergewicht mit Trend, Aufwärmsätze, Hinweis auf leichtere Wochen.
- Aufgaben: Projekte mit Fortschritt, Ansicht „Diese Woche", Aufgabe in Gewohnheit umwandeln.
- Notizen: Papierkorb mit 30 Tagen Frist, Archiv.
- Einkauf: Kategorien nach Laden sortieren, fester Wochenstapel.

**Vorerst nicht:** mehrere Einkaufslisten, Liste teilen, Supersätze und Satz-Markierungen im Gym, Aufteilung in zwei Apps.

## Offene Entscheidungen

1. **Installation:** per Datei (APK). Google führt eine [Prüfpflicht für Entwickler](https://developer.android.com/developer-verification/guides/faq) ein, die ab 2027 weltweit kommen soll. Die Installation per USB (ADB) bleibt davon ausgenommen. Der Play Store ist für eine rein private App nicht nötig.
2. **Web-App danach:** abschalten oder als Zweitversion behalten? Empfehlung: nach dem Umzug nicht mehr weiterentwickeln.

## Aufräumen nebenbei

- Automatische Tests ins Repository aufnehmen, zuerst für Serien-Berechnung, Import und Export sowie die Aufgaben-Erkennung.
