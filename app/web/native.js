// ======================================================================
// Brücke zur Android-App
// Diese Datei gibt es nur in der Android-App (siehe app/kopiere-web.mjs). In der Web-Version fehlt sie,
// deshalb fragt der übrige Code immer erst, ob window.MaximizeApp vorhanden ist.
// ======================================================================
(function () {
  const { registerPlugin } = window.Capacitor;
  const App = registerPlugin('App');
  const Filesystem = registerPlugin('Filesystem');
  const Geraet = registerPlugin('Geraet'); // eigener Zusatz, siehe GeraetPlugin.java
  const Notices = registerPlugin('LocalNotifications');
  const WAKE_NOTICE = 1; // feste Nummer: Eine neue Weckzeit ersetzt die alte Benachrichtigung

  // Damit style.css-Ergänzungen in app.css nur hier greifen
  document.documentElement.classList.add('app');

  window.MaximizeApp = {
    // Übergibt einen einmaligen Wecker an die Uhr-App. Android meldet nur, ob die Uhr-App den Auftrag
    // angenommen hat, nicht, ob der Wecker wirklich steht.
    async setAlarm(time) {
      const [hour, minute] = time.split(':').map(Number);
      try { await Geraet.setAlarm({ hour, minute, label: 'Maximize' }); return true; } catch (e) { return false; }
    },
    async showAlarms() {
      try { await Geraet.showAlarms(); return true; } catch (e) { return false; }
    },
    // Fragt zur Weckzeit per Benachrichtigung „Um 7:00 aufgestanden?". Ohne Ton und Vibration, denn der Wecker klingelt schon.
    // Beim ersten Mal fragt Android nach der Erlaubnis. Ohne sie bleibt die Frage in der App.
    async askAtWake(wake, time) {
      try {
        await Notices.createChannel({ id: 'aufstehen', name: 'Aufstehen bestätigen', importance: 2, visibility: 1 });
        await Notices.registerActionTypes({ types: [{ id: 'aufstehen', actions: [{ id: 'yes', title: 'Ja' }, { id: 'other', title: 'Andere Zeit' }] }] });
        await Notices.schedule({ notifications: [{
          id: WAKE_NOTICE, title: 'Um ' + time + ' aufgestanden?', body: 'Tippe auf „Ja“, um die Nacht zu speichern.',
          schedule: { at: new Date(wake), allowWhileIdle: true }, channelId: 'aufstehen', actionTypeId: 'aufstehen',
          smallIcon: 'ic_stat_maximize', iconColor: '#E8A33D', extra: { wake }
        }] });
        // Wurde die Nacht beendet, während Android noch nach der Erlaubnis fragte?
        if (!sleepActive || sleepActive.wake !== wake) this.clearAskAtWake();
        return true;
      } catch (e) { return false; }
    },
    clearAskAtWake() {
      const notifications = [{ id: WAKE_NOTICE, title: '', body: '' }];
      Notices.cancel({ notifications }).catch(() => {});
      Notices.removeDeliveredNotifications({ notifications }).catch(() => {});
    },
    keepAwake(on) { return Geraet.keepAwake({ on: !!on }).catch(() => {}); },
    // Speichert eine Textdatei im Ordner "Dokumente" des Handys. Ein Download-Link geht in der App nicht.
    saveText(name, text) {
      return Filesystem.writeFile({ path: 'Maximize/' + name, data: text, directory: 'DOCUMENTS', encoding: 'utf8', recursive: true });
    }
  };

  // Antwort auf die Benachrichtigung. Erst anmelden, wenn alle Skripte geladen sind,
  // sonst käme die Antwort beim Kaltstart an, bevor die Nacht geladen ist.
  document.addEventListener('DOMContentLoaded', () => {
    Notices.addListener('localNotificationActionPerformed', ({ actionId, notification }) => {
      const wake = notification && notification.extra && notification.extra.wake;
      if (wake) answerWakeNotice(wake, actionId);
    });
  });

  // Zurück-Geste: erst Ebenen in der App schließen, dann die App in den Hintergrund legen
  App.addListener('backButton', () => { if (!goBackOneLevel()) App.minimizeApp(); });
})();
