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
    keepAwake(on) { return Geraet.keepAwake({ on: !!on }).catch(() => {}); },
    // Speichert eine Textdatei im Ordner "Dokumente" des Handys. Ein Download-Link geht in der App nicht.
    saveText(name, text) {
      return Filesystem.writeFile({ path: 'Maximize/' + name, data: text, directory: 'DOCUMENTS', encoding: 'utf8', recursive: true });
    }
  };

  // Zurück-Geste: erst Ebenen in der App schließen, dann die App in den Hintergrund legen
  App.addListener('backButton', () => { if (!goBackOneLevel()) App.minimizeApp(); });
})();
