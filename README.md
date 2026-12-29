# Maximize

Persönliche Alltags-App als PWA (Web-App, installierbar auf Android): **Habits** (Tun, Vermeiden, Menge), **Gym** und **Schlaf**.
Alle Daten bleiben auf dem Gerät (Browser-Speicher). Es gibt kein Konto. Einzige Ausnahme, und nur wenn eingerichtet:
Der Text aus „Aufgaben eingeben“ geht über einen eigenen kleinen Server an Claude, siehe „KI-Spracheingabe“.

## Aufbau

```
index.html          Gerüst der Seite: Kopfzeile, Bereiche, Fenster (Dialoge), untere Leiste
css/style.css       Aussehen (Farben und Maße oben unter :root)
js/theme.js         Darstellung Automatisch, Hell, Dunkel (läuft als Erstes, im <head>)
js/core.js          Version, Speicher-Hilfen (readJson), Datums-Hilfen, escapeHtml
js/habits.js        Habits: Arten (Tun/Vermeiden/Menge), Plan, Serie, Anzeige, Abhaken, Bearbeiten-Fenster
js/settings.js      Einstellungen, Schalter, Reihenfolge per Drag and drop
js/stats.js         Habits: Statistik (getrennt nach Art)
js/gym-data.js      Gym: Datenmodell, Prüfung (sanitizeGym), Zusammenführen, CSV-Import
js/gym-records.js   Gym: Rekorde (PRs): Gesamt und aktuell, geschätztes 1RM
js/timepick.js      Uhrzeit-Auswahl (24 Stunden, Uhrenrad)
js/sleep-data.js    Schlaf: Datenmodell, Prüfung, Zusammenführen
js/sleep-view.js    Schlaf: Gute-Nacht-Ablauf, Morgenfrage, Notizen/Symptome, Statistik
js/planner-data.js  Planner: Daten (Aufgaben, Notizen, Labels, Wiederholungen)
js/planner-view.js  Planner: Anzeige, Aufgaben- und Notiz-Fenster, Checklisten, Suche
js/planner-voice.js Planner: Aufgaben per Sprache oder als Liste, Erkennung von Datum und Uhrzeit
js/planner-ki.js    Planner: Verbindung zur KI für die Spracheingabe und ihre Einstellungen
js/reminders.js     Planner: Erinnerungen (nur Android-App)
js/shop-data.js     Einkauf: Katalog, Erkennung, Statistik-Daten
js/shop-view.js     Einkauf: Anzeige
js/secret.js        Planner: Geheimbereich (geheimes Zeichen, PIN, Sperre)
js/gym-view.js      Gym: Startseite, Übungsseiten, Verlauf
js/gym-workout.js   Gym: laufendes Training, Pausen-Timer, Routinen-Editor
js/backup.js        Datensicherung (Export und Import als JSON)
js/nav.js           Bereiche der unteren Leiste, Zurück-Geste, Eingabefelder
js/main.js          Start der App
sw.js               Service Worker (Offline-Betrieb, Updates)
manifest.json       Name, Farben und Icons für die Installation
server/worker.js    Server für die KI-Spracheingabe (Cloudflare Worker), gehört nicht zur App selbst
app/                Android-App (Capacitor), siehe „Android-App"
```

Die Skripte werden in der Reihenfolge aus `index.html` geladen und teilen sich Funktionen
und Variablen. Eine neue Datei muss in `index.html` (Skript-Zeile) **und** in `sw.js` (APP_FILES) stehen.

## Gespeicherte Daten (localStorage)

| Schlüssel | Inhalt |
|---|---|
| `maximize-habits` | Liste der Gewohnheiten |
| `maximize-gym` | Übungen, Routinen, Trainings |
| `maximize-gym-active` | gerade laufendes Training (Autosave) |
| `maximize-sleep` | Nächte, Notizen-Auswahl, Schlafziel, Weckzeiten pro Wochentag |
| `maximize-sleep-active` | laufende Nacht (bis du morgens antwortest) |
| `maximize-planner` | Aufgaben, Notizen, Labels, Einkauf |
| `maximize-settings` | Einstellungen |
| `maximize-ki` | Adresse und Kennwort des KI-Servers, nicht in der Sicherung |
| `maximize-view` | zuletzt geöffneter Bereich |
| `maximize-theme` | Darstellung: `system` (Automatisch), `light` oder `dark` |
| `maximize-schema` | Version des Datenaufbaus (siehe `migrate()` in `main.js`) |
| `maximize-defekt-…` | Kopie beschädigter Daten (die drei neuesten bleiben erhalten) |

Gym-Daten sind etwa 1 KB pro Training. Der Browser erlaubt rund 5 MB, das reicht für mehrere
tausend Trainings. Wird es später eng, lässt sich die Speicherschicht (`loadGym`/`saveGym`)
auf IndexedDB umstellen, ohne den Rest zu ändern.

## Neuen Bereich ergänzen

1. In `index.html`: Abschnitt `<section id="view-NAME" hidden>` und einen Knopf in der unteren Leiste.
2. In `js/nav.js`: Eintrag in `VIEWS`.
3. Neue Datei `js/NAME.js` anlegen, in `index.html` und `sw.js` eintragen.
4. Daten: eigenen Schlüssel `maximize-NAME`, Einlesen über `readJson`, Prüfung wie `sanitizeGym`,
   und in `backup.js` in Export und Import aufnehmen.

## Veröffentlichen

Versionsnummer (X.Y.Z): Die erste Zahl steigt nur bei einem Meilenstein, zum Beispiel einem neuen Bereich
(gemeinsam entschieden). Die mittlere Zahl steigt mit dem Arbeitstag: Am ersten Tag ist es 1.1.x, am nächsten
Arbeitstag 1.2.x usw. (1.4.x = Sonntag, 25.10.2026; 2.0 = Meilenstein Schlaf; 2.1.x = Montag, 26.10.2026; 2.2.0 = neuer Bereich Planner; 2.3.0 = automatische Habits aus Gym und Schlaf; 2.4.0 = Geheimbereich im Planner). Die letzte Zahl zählt die Veröffentlichungen innerhalb des Tages.

1. `APP_VERSION` in `js/core.js`, `CACHE` in `sw.js` und `?v=` an den Dateien in `index.html` erhöhen.
2. In GitHub Desktop: Commit, Push. Nach ca. einer Minute ist die neue Version unter GitHub Pages erreichbar.
3. App auf dem Handy komplett schließen und neu öffnen. Die Versionsnummer steht unten in den Einstellungen.

## Android-App

Der Ordner `app/` verpackt dieselben Web-Dateien mit [Capacitor](https://capacitorjs.com) als Android-App.

```
app/kopiere-web.mjs      kopiert die Web-App nach app/www und ergänzt die Android-Brücke
app/web/native.js        Brücke: Wecker, Bildschirm anlassen, Sicherung speichern, Zurück-Geste
app/web/app.css          Abstand zur Statusleiste
app/update/              wird erzeugt: Liste aller Dateien mit Prüfsumme, daraus aktualisiert sich die App
app/android/             Android-Projekt, eigene Teile im Ordner io/github/hecksma/maximize:
                         SprachePlugin (Spracherkennung), GeraetPlugin (Wecker, Bildschirm, Satzpause), PauseService und Glocke (Pausenton),
                         NachtPlugin, NachtService, Nachtgeraeusche und NachtDatei (Nacht messen), Darstellung (Farbe beim Start),
                         SpeicherPlugin (zweite Datenkopie), UpdatePlugin und WebFassung (Updates)
```

Der gemeinsame Code fragt mit `window.MaximizeApp`, ob er in der Android-App läuft. Im Browser gibt es das nicht.

**Updates:** Die App holt neue Fassungen des Web-Teils selbst von GitHub Pages, sobald sie auf `main` sind. Vor jeder
Veröffentlichung im Ordner `app` einmal `npm run sync` ausführen und `app/update` mit einchecken, sonst merkt die App nichts davon.
Startet eine neue Fassung zweimal nicht richtig, kehrt die App von selbst zur vorigen zurück. Nur wenn sich etwas unter
`app/android` ändert, braucht es eine neue Installationsdatei. Kommt dabei eine Funktion dazu, die der Web-Teil benutzt,
`ANDROID_STAND` in `UpdatePlugin.java` um 1 erhöhen. Das ist nicht nötig, wenn der Web-Teil
vorher prüft, ob es die Funktion gibt (`isPluginAvailable`), so wie bei Spracheingabe und „Nacht messen“.

**Daten:** Neben dem Browser-Speicher schreibt die App jede Änderung in die Datei `daten.json` in ihrem eigenen Bereich.
Einmal am Tag entsteht eine Sicherung in `Dokumente/Maximize`, die letzten 14 bleiben.

**Signatur:** Installationsdateien (`gradlew assembleRelease`) brauchen den festen Schlüssel. `MAXIMIZE_SIGNATUR` zeigt auf seine
`signatur.properties`. Der Schlüssel liegt außerhalb des Repositorys. Geht er verloren, muss die App neu installiert werden.

### Mit Android Studio ausprobieren

Eine so gestartete App hat eine andere Signatur und lässt sich nicht über die richtige installieren.

Einmalig auf dem PC: [Node 24](https://nodejs.org) und [Android Studio](https://developer.android.com/studio) installieren.
Auf dem Handy die Entwickleroptionen freischalten (siebenmal auf die Build-Nummer tippen) und „USB-Debugging" einschalten.

1. Terminal im Ordner `app` öffnen, beim ersten Mal `npm install`.
2. `npm run android` kopiert den aktuellen Stand und öffnet Android Studio.
3. Handy per USB anschließen, oben auswählen und auf den grünen Pfeil (Run) klicken.

Nach jeder Änderung an der Web-App Schritt 2 und 3 wiederholen. Die Versionsnummer kommt aus `APP_VERSION`.
Die Android-App hat einen eigenen Speicher, sie sieht die Daten der Web-App nicht.

## KI-Spracheingabe

`server/worker.js` läuft als Cloudflare Worker. Er nimmt den gesprochenen Text an, fragt Claude (Haiku 5.5) und gibt
Titel, Datum, Uhrzeit, Wiederholung und „wichtig" zurück. Er speichert nichts. Ist er nicht erreichbar, gelten die festen
Regeln aus `js/planner-voice.js`. Schlüssel und Kennwort stehen nur bei Cloudflare, nie hier im Repository.

Einmalig einrichten:

1. In der [Claude Console](https://platform.claude.com) Guthaben aufladen und einen API-Schlüssel anlegen. Am besten dort auch ein Ausgabenlimit setzen.
2. Bei [Cloudflare](https://dash.cloudflare.com) unter „Workers & Pages" einen neuen Worker `maximize-ki` anlegen (Vorlage „Hello World", „Deploy").
3. „Edit code": alles löschen, den Inhalt von `server/worker.js` einfügen, „Deploy".
4. Im Worker unter „Settings", „Variables and Secrets" zwei Einträge vom Typ „Secret" anlegen: `ANTHROPIC_API_KEY` mit dem Schlüssel
   und `KENNWORT` mit einem langen, selbst ausgedachten Kennwort (mindestens 12 Zeichen).
5. In Maximize: Planner, Einstellungen, „Spracheingabe mit KI". Adresse des Workers und Kennwort eintragen, „Prüfen und speichern".

Ändert sich `server/worker.js`, Schritt 3 wiederholen. Ein anderes Modell geht über eine Variable `MODELL`.

## Wichtig

Das Repository ist öffentlich. Keine persönlichen Daten einchecken (zum Beispiel Sicherungsdateien
oder Trainings-CSV).

### 2.5.0
- Notizen öffnen im Vollbild-Editor (Titel, großer Textbereich, Checkliste, Anheften, Label); Zurück speichert automatisch.
- Geheim-PIN hat genau 3 Ziffern (alte PIN über Geheimbereich-Einstellungen → PIN ändern neu setzen).
- Herz-Erkennung toleranter (Startpunkt, Richtung, kleinere Zeichnungen).

### 2.6.0
- Notiz-Editor mit Formatierung: Überschrift, fett, kursiv, unterstrichen, durchgestrichen, Aufzählung (gespeichert als bereinigtes HTML im Feld `html`, `text` bleibt Klartext für die Suche).
- Checklisten-Einträge per Griff verschiebbar.
- Editor-Leiste neu geordnet: Anheften, Checkliste, Löschen oben, Formatierung und Labels unten.

### 2.6.2
- Geheim-Geste wieder streng: kein verschobener Startpunkt mehr, Toleranz höchstens 0,12 (vorher bis 0,22); Kreis, Quadrat, Dreieck, Stern, Zickzack öffnen nicht. Rückwärts gezeichnet und kleiner geht weiter.

### 2.7.0
- Schlaf, Statistik: Bei „Notizen und Schlaf" steht zusätzlich das Ø Gefühl (1 bis 5) mit und ohne die Notiz.
- Aufstehen: Nach „Nein, andere Zeit" gibt es einen Knopf „Jetzt", der die aktuelle Uhrzeit sofort übernimmt (Fenster und Schlaf-Tab).
- Diagramme: Beim Antippen zählt jetzt auch die Höhe, sodass bei der Regelmäßigkeit auch die Aufstehlinie wählbar ist (vorher gewann immer die Einschlaflinie).

### 2.8.0
- Neue Ansicht „Einkauf" im Planner (neben Aufgaben und Notizen): Katalog aus Kacheln nach Kategorien (js/shop-data.js, js/shop-view.js).
- Antippen im Katalog legt auf die Liste, Antippen auf der Liste hakt ab („Zuletzt gekauft"), von dort mit einem Tipp zurück. Häufig gekaufte Artikel rücken in ihrer Kategorie nach vorn.
- Lange drücken: Menge, bei eigenen Artikeln Name, Symbol (Emoji) und Kategorie. Eigene Artikel auch über die Leiste unten und das Plus. Suche mit „neu anlegen".
- Daten in `planner.shop`, in Sicherung, Import (Merge) und Wisch-Navigation enthalten.

### 2.8.1
- Einkaufsliste: „Zu kaufen" ohne Kategorie-Überschriften (Reihenfolge nach Kategorien bleibt). „Von Liste nehmen" heißt jetzt „Entfernen".
- Katalog auf vegetarisch/vegan umgestellt: kein Fleisch und Fisch mehr, dafür Veggie & Eiweiß (Tofu, Tempeh, Seitan, Falafel …), pflanzliche Milch- und Käse-Alternativen, mehr Gemüse, Kräuter, Getreide, Samen. Kategorie „Milch & Eier" heißt „Kühlregal".

### 2.9.0
- Einkauf: Umschalter Liste / Statistik. Jedes Abhaken wird mit Zeitpunkt protokolliert (`planner.shop.log`, höchstens 4000 Einträge; Zurückholen aus „Zuletzt gekauft" entfernt den Eintrag wieder).
- Statistik: Einkäufe (Tage mit Käufen), Artikel, Ø Artikel pro Einkauf, Ø Abstand, Vergleich mit dem Zeitraum davor, Artikel pro Woche (12 Wochen), Top-10-Artikel, Anteile nach Kategorie. Zeitraum 30 Tage, 90 Tage oder alles. Gezählt wird ab dieser Version.

### 2.9.2
- Schlaf, Statistik: Aufstehzeit wird als Einschlafzeit + Dauer berechnet (vorher konnte eine Nacht wie 09:00–12:30 die Achse über 24 Stunden aufziehen). „Typisch Einschlafen/Aufstehen" ist jetzt der Median, die Regelmäßigkeit nutzt die robuste Streuung (MAD) statt der Standardabweichung. Ausreißer im Diagramm sind hohle Punkte am Rand, die Linie wird dort unterbrochen.

### 2.10.0
- Einkauf: Smarte Erkennung beim Anlegen. „Hack" findet „Veggie-Hack", außerdem Mehrzahl (Tomate/Tomaten), Umlaute (kaese/Käse, apfel/Äpfel), angefangene Wörter und kleine Tippfehler. Beim Tippen erscheinen Vorschläge über der Leiste, Enter nimmt den besten eindeutigen Treffer, nur sonst entsteht ein neuer Artikel. Die Katalog-Suche nutzt dieselbe Erkennung.

### 2.10.1
- Überall nichts mehr markierbar (Überschriften, Karten, Beschriftungen, kein Kopieren-Menü beim langen Drücken). Ausgenommen sind Eingabefelder und der Notiz-Editor.

### 2.10.2
- Einkauf: Wer einen Artikel innerhalb einer Minute nach dem Hinzufügen abhakt, hat ihn nicht gekauft: er verschwindet ohne „Zuletzt gekauft" und ohne Statistik (Hinweis als Toast). Listen aus älteren Versionen ohne Zeitstempel zählen wie bisher.
- Statistik: Knopf „Statistik zurücksetzen" (zweistufig) löscht alle gezählten Einkäufe und Häufigkeiten, z. B. nach Tests.

### 2.11.0
- Mengen-Gewohnheiten: neue Einstellung „Leere Tage nicht im Ø zählen" (`amount.skipZero`). Tage ohne Eintrag (0) fließen dann nicht in „Ø pro Tag" und den Monatsdurchschnitt ein. „Ziel erreicht x von y Tagen" und Serien bleiben unverändert. Neue Mengen-Gewohnheiten starten mit „an", bestehende mit „aus". In der Sicherung enthalten.

### 2.12.0
- Untere Leiste im Stil des Periodentrackers: schwebende Glas-Kapsel mit weicher Schattenkante, der aktive Bereich als Blob in der Bereichsfarbe, der beim Wechsel federnd zum neuen Symbol gleitet. Symbole dünner (1,8), Beschriftung kleiner und fett.

### 2.13.0
- Planner: Aufgaben per Sprache oder als Liste eingeben. Neuer Mikrofon-Knopf in der unteren Leiste (nur bei Aufgaben). Der Text wird lokal ausgewertet (js/planner-voice.js, keine KI, nichts geht ins Netz): Datum (heute, morgen, Wochentage, 24.12., in 3 Tagen, nächste Woche, am Wochenende), Uhrzeit (18 Uhr, 18:30, halb sieben, in 2 Stunden, abends), Wiederholung (täglich, jeden Montag und Mittwoch), „wichtig", und mehrere Aufgaben in einem Satz (getrennt bei „und"/Komma nur, wenn beide Teile eine Zeitangabe haben, sowie bei „dann", „danach", Zeilenumbruch, Satzende). Eine Vorschau zeigt alle erkannten Aufgaben zum Ändern, Abwählen und Speichern.
- Aufgaben haben jetzt eine optionale Uhrzeit (`time`), sichtbar auf der Karte, im Aufgaben-Fenster einstellbar, sortiert innerhalb eines Tages. Ältere Sicherungen laden unverändert.

### 2.14.0
- Erste Fassung der Android-App (Ordner `app/`). In der Web-Version ändert sich nichts.
- Nur in der Android-App: „Gute Nacht" übergibt die Weckzeit an die Uhr-App, auch nach einer Änderung. Übergebene Weckzeiten stehen in `alarms` der laufenden Nacht. Sicherungen landen im Ordner `Dokumente/Maximize`.

### 2.14.1
- Morgens heißt die Frage jetzt „Um 7:00 aufgestanden?".
- Nur in der Android-App: Die Frage kommt zur Weckzeit zusätzlich als stumme Benachrichtigung. „Ja" speichert die Nacht, „Andere Zeit" öffnet die Zeitauswahl.

### 2.14.2
- Schlaf: Unter 20 Minuten oder über 24 Stunden erscheint jetzt der wirkliche Grund statt „Speicher voll?". Eine Nacht lässt sich bei der Morgenfrage auch verwerfen.

### 2.14.3
- Android-App: aktualisiert ihren Web-Teil selbst, feste Signatur, zweite Datenkopie in einer Datei und tägliche Sicherung.
- Android-App, Planner: Erinnerungen für Aufgaben (`remind`: Minuten vorher) und Notizen (`remindAt`), mit „Erledigt" direkt in der Benachrichtigung.
- Android-App, Gym: Die Satzpause läuft als Anzeige auf dem Sperrbildschirm weiter, Glocke und Vibration kommen auch bei gesperrtem Handy.
- Sicherungen enthalten jetzt die Einstellungen (Wochenansicht, Ton, Vibration). Sie werden nur auf einem leeren Gerät übernommen.

### 2.14.4
- Sicherungen: Notizen aus dem Geheimbereich und seine Einrichtung stehen gepackt im Feld `planner.extra` statt lesbar in der Datei. Ältere Sicherungen laden unverändert.

### 2.14.5
- Planner: Die Spracheingabe kann frei gesprochene Sätze mit KI auswerten (Einstellungen, „Spracheingabe mit KI“). Ohne Einrichtung oder ohne Netz gelten die festen Regeln wie bisher.
- Android-App: Der Knopf „Sprechen“ funktioniert jetzt auch dort. Dafür ist einmal die neue Installationsdatei nötig.

### 2.14.6
- Helle Darstellung „Papier“ für alle vier Bereiche. In den Einstellungen unter „Darstellung“: Automatisch (folgt dem Handy, voreingestellt), Hell, Dunkel. Die Wahl steht auch in der Sicherung.
- Systemschrift statt Fraunces und Inter. Die App lädt keine Schriften mehr von Google.
- Android-App: Die Symbole in der Statusleiste passen sich an. Eine neue Installationsdatei ist nicht nötig.

### 2.14.7
- Schlaf: Vorwecker unter „Gute Nacht" (aus, 5, 10, 15 oder eigene 1 bis 120 Minuten vor der Weckzeit, `preMin`). Die laufende Nacht merkt sich `pre` und `preAt`. Wer schon dann aufsteht, trägt die Zeit mit einem Tipp ein.
- Android-App: Beide Wecker gehen nacheinander an die Uhr-App, zuerst der zur eigentlichen Weckzeit. Eine neue Installationsdatei ist nicht nötig.

### 2.14.8
- Schlaf: Nacht „Ohne Wecker" unter „Gute Nacht". Nach 5 Stunden fragt Maximize, ob du schon wach bist (`open` in der laufenden Nacht, `wake` ist dann der Zeitpunkt der Frage). „Noch nicht" verschiebt die Frage um eine Stunde. In der Android-App kommt sie auch als stumme Benachrichtigung.

### 2.14.9
- Ruhigeres Aussehen in Hell und Dunkel: Listen liegen auf einer gemeinsamen Fläche mit feinen Linien, fast alle Rahmen sind weg, Schrift und Umschalter sind leichter. An Daten und Bedienung ändert sich nichts.

### 2.14.10
- Ganze App an den gemeinsamen App-Standard angeglichen: größere Schrift und Tippflächen, mehr Abstand zum Rand, einheitliche Ecken und Farbnamen. Die Farben bleiben.
- Fenster kommen von unten und schließen auch mit einem Tipp daneben. Bei ungespeicherten Änderungen fragt die App vorher nach.
- Löschen in Checklisten, Routinen und Trainings braucht jetzt überall zwei Tipps, außer bei leeren Einträgen.
- Leere Seiten haben eine Schaltfläche für den ersten Schritt.
- Einstellungen: Abschnitt „Daten“ mit „Sichern“ und „Laden“, mit Hinweis, dass die Datei nicht verschlüsselt ist. Ältere Sicherungen laden unverändert.
- Der Verlauf rund um das Eingabefeld unten (Habits, Planner) ist weg. Das Feld schwebt jetzt wie die Leiste darunter.

### 2.14.11
- Untere Leiste wie in Finanz und Zyklus: Der Inhalt dahinter scheint sichtbar verschwommen durch, die Beschriftung ist etwas kräftiger.

### 2.14.12
- Schlaf, nur Android-App: „Nacht messen“ unter „Gute Nacht“ (`measure`). Über Nacht wird je Minute gezählt, wie viele Sekunden Bewegung zu hören war (`sound` in der Nacht, etwa 0,5 KB). Der Ton wird nicht gespeichert. Die Nacht zeigt daraus eine Kurve mit „ruhig“ und „unruhig“. Die Schwelle (`RESTLESS_SEC`) ist vorläufig. Schlafphasen wie REM erkennt das nicht.
- Android-App: Beim Öffnen in Hell blitzt der Hintergrund nicht mehr dunkel auf.
- Für beides ist einmal eine neue Installationsdatei nötig. Ältere Fassungen bekommen das Update trotzdem, dort fehlt nur die Auswahl. `ANDROID_STAND` bleibt deshalb bei 1.

### 2.14.13
- Schlaf aufgeräumt: Auf „Gute Nacht“ ist die große Uhrzeit selbst das Eingabefeld, darunter stehen ruhige Zeilen statt einzelner Felder. Vorwecker, Notizen und „Krank?“ sind eingeklappt. Bei einer Nacht stehen Dauer und Zeiten nur noch einmal. Alle Funktionen bleiben.
