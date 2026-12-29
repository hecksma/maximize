# Maximize: Weg zur Android-App

Stand: 29.12.2026, Web-App Version 2.13.0.

## Ziel

Aus der Web-App wird eine richtige Android-App. Sie soll können, was im Browser nicht geht: Wecker stellen, Pausenton bei gesperrtem Handy, Erinnerungen, Widgets und sicherer Datenspeicher.

## Technik

**Empfehlung: die bestehende App mit Capacitor verpacken.** Noch offen, Max entscheidet.

| Weg | Vorteil | Nachteil |
|---|---|---|
| **Capacitor** (empfohlen) | Der Code bleibt, Android-Funktionen kommen Stück für Stück dazu | Widgets und Wecker brauchen kleine Teile in Kotlin |
| Kotlin mit Jetpack Compose | Beste Android-Qualität | Alles neu schreiben |
| Flutter oder React Native | Auch für iPhone geeignet | Fast alles neu schreiben, ohne klaren Gewinn |

Voraussetzungen für [Capacitor 9](https://capacitorjs.com/docs/getting-started/environment-setup): Node 24 und Android Studio 2026.1.4 oder neuer auf dem PC.

## Etappen

### 1. Hülle: die heutige App läuft als Android-App
- [ ] Capacitor einrichten. Die Web-Dateien werden für die App in einen eigenen Ordner kopiert, damit GitHub Pages weiter funktioniert.
- [ ] `.gitignore` anlegen: Build-Ordner, Sicherungen, CSV, Signaturschlüssel.
- [ ] Schriften (Fraunces, Inter) mitliefern statt von Google laden.
- [ ] Service Worker und „Nach Update suchen" in der App abschalten, beides gilt nur für die Web-Version.
- [ ] Zurück-Geste, Statusleiste und untere Leiste an Android anbinden.
- [ ] App-Icon übernehmen (Doppelpfeil).
- [ ] Per USB auf dem Handy installieren.

**Fertig, wenn** alle vier Bereiche auf dem Handy wie bisher funktionieren.

### 2. Daten sicher umziehen
- [ ] Speicher absichern. Android darf den Browser-Speicher einer solchen App [bei Platzmangel leeren](https://capacitorjs.com/docs/guides/storage). Vorschlag: `localStorage` bleibt die Arbeitskopie, jede Änderung landet zusätzlich in einer Datei oder SQLite-Datenbank der App. Fehlt die Arbeitskopie beim Start, wird sie von dort geladen.
- [ ] Export und Import in der App testen. Der heutige Export über einen Download-Link funktioniert in der Hülle vermutlich nicht und braucht dann das Teilen-Menü von Android.
- [ ] Umzug: in der Web-App „Daten sichern", in der neuen App „Daten wiederherstellen". Der Speicher der Web-App ist für die neue App nicht sichtbar. Einstellungen (Ton, Vibration, Wochenansicht) sind nicht in der Sicherung und müssen neu gesetzt oder ergänzt werden.
- [ ] Automatische Sicherung.

**Fertig, wenn** die Zahlen (Gewohnheiten, Trainings, Nächte, Aufgaben, Notizen) in beiden Apps gleich sind. Erst danach die Web-App nicht mehr benutzen, sonst laufen die Daten auseinander.

### 3. Was nur eine echte App kann
- [ ] **Pausen-Timer im Gym:** Ton und Vibration auch bei gesperrtem Handy. Vorher testen, ob eine geplante Benachrichtigung reicht: Im Tiefschlaf des Handys erlaubt Android sie nur [einmal in 9 Minuten](https://capacitorjs.com/docs/apis/local-notifications), Pausen sind kürzer. Außerdem soll der Ton nur über die Kopfhörer kommen. Falls das nicht klappt, braucht es einen Hintergrunddienst.
- [ ] **Wecker stellen** direkt aus „Gute Nacht".
- [ ] **Erinnerungen** für Aufgaben und Notizen.
- [ ] **Spracheingabe** auf ein Android-Plugin umstellen, zum Beispiel [speech-recognition](https://github.com/capacitor-community/speech-recognition). Die Browser-Erkennung aus 2.13.0 steht in der Hülle voraussichtlich nicht zur Verfügung.
- [ ] **Widgets** für den Startbildschirm. Welche zuerst, ist offen.

### 4. Danach: neue Funktionen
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

1. **Technik:** Capacitor wie empfohlen?
2. **Installation:** Empfehlung ist per USB aus Android Studio. Google führt eine [Prüfpflicht für Entwickler](https://developer.android.com/developer-verification/guides/faq) ein, die ab 2027 weltweit kommen soll. Die Installation per USB (ADB) bleibt davon ausgenommen. Der Play Store ist für eine rein private App nicht nötig.
3. **Web-App danach:** abschalten oder als Zweitversion behalten? Empfehlung: nach dem Umzug nicht mehr weiterentwickeln.

## Aufräumen nebenbei

- `README.md`: In der Dateiliste fehlen `shop-data.js`, `shop-view.js` und `planner-voice.js`, in der Datentabelle fehlt `maximize-planner`.
- Automatische Tests ins Repository aufnehmen, zuerst für Serien-Berechnung, Import und Export sowie die Aufgaben-Erkennung.
