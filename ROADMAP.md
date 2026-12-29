# Maximize: Weg zur Android-App

Stand: 29.12.2026, Version 2.14.2.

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
- [x] Schriften (Fraunces, Inter) liegen in der App.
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

**Fertig, wenn** der Wecker mehrere Nächte zuverlässig war. In dieser Zeit zur Sicherheit einen zweiten Wecker von Hand stellen.

### 3. Daten sicher umziehen
- [ ] Speicher absichern. Android darf den Browser-Speicher einer solchen App [bei Platzmangel leeren](https://capacitorjs.com/docs/guides/storage). Vorschlag: `localStorage` bleibt die Arbeitskopie, jede Änderung landet zusätzlich in einer Datei oder SQLite-Datenbank der App. Fehlt die Arbeitskopie beim Start, wird sie von dort geladen.
- [ ] Export und Import auf dem Handy testen. Die App speichert Sicherungen im Ordner `Dokumente/Maximize`, weil ein Download-Link in der Hülle nicht funktioniert.
- [ ] Umzug: in der Web-App „Daten sichern", in der neuen App „Daten wiederherstellen". Der Speicher der Web-App ist für die neue App nicht sichtbar. Einstellungen (Ton, Vibration, Wochenansicht) sind nicht in der Sicherung und müssen neu gesetzt oder ergänzt werden.
- [ ] Automatische Sicherung. Die Google-Sicherung von Android ist ausgeschaltet, damit nichts ungefragt in die Cloud geht. Max entscheidet, ob das so bleibt.

**Fertig, wenn** die Zahlen (Gewohnheiten, Trainings, Nächte, Aufgaben, Notizen) in beiden Apps gleich sind. Erst danach die Web-App nicht mehr benutzen, sonst laufen die Daten auseinander.

### 4. Was nur eine echte App kann
- [ ] **Pausen-Timer im Gym:** Ton und Vibration auch bei gesperrtem Handy. Vorher testen, ob eine geplante Benachrichtigung reicht: Im Tiefschlaf des Handys erlaubt Android sie nur [einmal in 9 Minuten](https://capacitorjs.com/docs/apis/local-notifications), Pausen sind kürzer. Außerdem soll der Ton nur über die Kopfhörer kommen. Falls das nicht klappt, braucht es einen Hintergrunddienst.
- [ ] **Erinnerungen** für Aufgaben und Notizen.
- [ ] **Spracheingabe** auf ein Android-Plugin umstellen, zum Beispiel [speech-recognition](https://github.com/capacitor-community/speech-recognition). Die Browser-Erkennung aus 2.13.0 steht in der Hülle voraussichtlich nicht zur Verfügung.
- [ ] **Widgets** für den Startbildschirm. Welche zuerst, ist offen.

### 5. Danach: neue Funktionen
Siehe Ideenliste.

## Ideenliste

**Von Max gewünscht**
- Spracheingabe, die frei gesprochene Sätze versteht. Dafür ist eine KI nötig. Vorschlag: ein eigener kleiner Server (Cloudflare Worker) gibt den Text an ein Claude-Modell weiter, die Vorschau bleibt, und offline gelten die heutigen Regeln. Der Schlüssel liegt nur auf dem Server. Der Geheimbereich bleibt außen vor. Kosten entstehen pro Nutzung. Max hat noch nicht entschieden.
- Einkauf: feine einfarbige Linien-Symbole statt Emojis (rund 160 Stück).
- Daten auch am PC ansehen. Dafür braucht es Sync mit Konto.
- Schlaf per Mikrofon verfolgen, später als Experiment.

**Vorschläge von Claude, noch nicht entschieden**
- Heute-Übersicht als Startseite: Habits, fällige Aufgaben, nächstes Training, Schlafziel.
- Wochenrückblick über alle Bereiche.
- Zusammenhänge zeigen, zum Beispiel Training nach schlechtem Schlaf.
- Gym: Körpergewicht mit Trend, Aufwärmsätze, Hinweis auf leichtere Wochen.
- Aufgaben: Projekte mit Fortschritt, Ansicht „Diese Woche", Aufgabe in Gewohnheit umwandeln.
- Notizen: Papierkorb mit 30 Tagen Frist, Archiv.
- Einkauf: Kategorien nach Laden sortieren, fester Wochenstapel.
- Heller Modus.

**Vorerst nicht:** mehrere Einkaufslisten, Liste teilen, Supersätze und Satz-Markierungen im Gym, Aufteilung in zwei Apps.

## Offene Entscheidungen

1. **Installation:** Empfehlung ist per USB aus Android Studio. Google führt eine [Prüfpflicht für Entwickler](https://developer.android.com/developer-verification/guides/faq) ein, die ab 2027 weltweit kommen soll. Die Installation per USB (ADB) bleibt davon ausgenommen. Der Play Store ist für eine rein private App nicht nötig.
2. **Web-App danach:** abschalten oder als Zweitversion behalten? Empfehlung: nach dem Umzug nicht mehr weiterentwickeln.

## Aufräumen nebenbei

- Automatische Tests ins Repository aufnehmen, zuerst für Serien-Berechnung, Import und Export sowie die Aufgaben-Erkennung.
