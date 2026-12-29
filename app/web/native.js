// ======================================================================
// Brücke zur Android-App
// Diese Datei gibt es nur in der Android-App (siehe app/kopiere-web.mjs). In der Web-Version fehlt sie,
// deshalb fragt der übrige Code immer erst, ob window.MaximizeApp vorhanden ist.
// ======================================================================
(function () {
  const { registerPlugin } = window.Capacitor;
  const App = registerPlugin('App');
  const Filesystem = registerPlugin('Filesystem');
  const Nacht = registerPlugin('Nacht'); // eigener Zusatz, siehe NachtPlugin.java
  const Geraet = registerPlugin('Geraet'); // eigener Zusatz, siehe GeraetPlugin.java
  const Notices = registerPlugin('LocalNotifications');
  const Sprache = registerPlugin('Sprache'); // eigener Zusatz, siehe SprachePlugin.java
  const Update = registerPlugin('Update'); // eigener Zusatz, siehe UpdatePlugin.java
  const WAKE_NOTICE = 1; // feste Nummer: Eine neue Weckzeit ersetzt die alte Benachrichtigung
  const WAKE_ACTIONS = { id: 'aufstehen', actions: [{ id: 'yes', title: 'Ja' }, { id: 'other', title: 'Andere Zeit' }] };
  const wakeActionsWithPre = (pre) => ({ id: 'aufstehen-vorwecker', actions: [WAKE_ACTIONS.actions[0], { id: 'early', title: 'Schon um ' + pre }, WAKE_ACTIONS.actions[1]] });

  const AWAKE_ACTIONS = { id: 'schon-wach', actions: [{ id: 'yes', title: 'Ja, jetzt' }, { id: 'other', title: 'Andere Zeit' }, { id: 'later', title: 'Noch nicht' }] };

  // Damit style.css-Ergänzungen in app.css nur hier greifen
  document.documentElement.classList.add('app');

  // ---- Zweite Kopie der Daten (siehe SpeicherPlugin.java) ----
  // Jede Änderung im Browser-Speicher landet kurz danach auch in einer Datei der App. Beide tragen einen
  // „Stand" (Zeitstempel). Ist die Datei beim Start neuer, wurde der Browser-Speicher geleert oder
  // nicht mehr rechtzeitig geschrieben. Dann kommen die Daten aus der Datei zurück.
  const STAND = 'maximize-stand';
  const store = window.localStorage, setItem = Storage.prototype.setItem, removeItem = Storage.prototype.removeItem;
  const isOurs = (k) => typeof k === 'string' && k.indexOf('maximize-') === 0;
  const standOf = (v) => Number(v) || 0;

  (function restore() {
    let copy = null;
    try { copy = JSON.parse(window.MaximizeSpeicher.lesen() || 'null'); } catch (e) { return; }
    if (!copy || typeof copy !== 'object' || standOf(copy[STAND]) <= standOf(store.getItem(STAND))) return;
    Object.keys(store).filter(isOurs).forEach(k => removeItem.call(store, k));
    Object.keys(copy).filter(k => isOurs(k) && typeof copy[k] === 'string').forEach(k => setItem.call(store, k, copy[k]));
  })();

  let copyTimer = null;
  function writeCopy() {
    clearTimeout(copyTimer); copyTimer = null;
    if (!window.MaximizeSpeicher) return;
    const all = {};
    Object.keys(store).filter(isOurs).forEach(k => { all[k] = store.getItem(k); });
    window.MaximizeSpeicher.schreiben(JSON.stringify(all));
  }
  function changed(k) {
    if (!isOurs(k)) return;
    setItem.call(store, STAND, String(Math.max(Date.now(), standOf(store.getItem(STAND)) + 1)));
    if (!copyTimer) copyTimer = setTimeout(writeCopy, 400);
  }
  Storage.prototype.setItem = function (k, v) { setItem.call(this, k, v); if (this === store) changed(k); };
  Storage.prototype.removeItem = function (k) { removeItem.call(this, k); if (this === store) changed(k); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && copyTimer) writeCopy(); });

  // ---- Updates des Web-Teils ----
  // Neue Fassungen kommen von derselben Adresse wie die Web-App. Jede Datei wird mit ihrer Prüfsumme verglichen,
  // damit nie alte und neue Dateien gemischt starten.
  const UPDATE_BASE = 'https://hecksma.github.io/maximize/';
  let startOk = true;
  window.addEventListener('error', () => { startOk = false; });

  const newer = (a, b) => {
    const x = a.split('.').map(Number), y = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  };
  async function load(path) {
    const res = await fetch(UPDATE_BASE + path, { cache: 'no-store' });
    if (!res.ok) throw new Error('Antwort ' + res.status);
    return res.text();
  }
  async function sha256(text) {
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  // Ergebnis: { result: 'ready' | 'none' | 'app' | 'failed', version }
  async function lookForUpdate() {
    try {
      const info = JSON.parse(await load('app/update/update.json')), state = await Update.state();
      if (!newer(info.version, APP_VERSION) || info.version === state.bad) return { result: 'none' };
      if (info.android > state.android) return { result: 'app', version: info.version };
      if (state.waiting !== info.version) {
        const files = {};
        await Promise.all(info.files.map(async f => {
          const text = await load(f.from);
          if (await sha256(text) !== f.sha256) throw new Error('Prüfsumme passt nicht: ' + f.to);
          files[f.to] = text;
        }));
        await Update.install({ version: info.version, files });
      }
      return { result: 'ready', version: info.version };
    } catch (e) { return { result: 'failed' }; }
  }
  let looking = null, lastLook = 0;

  // ---- Erinnerungen ----
  const REMINDER_MIN = 1000; // Nummern darunter gehören festen Benachrichtigungen
  let reminderKey = null;

  window.MaximizeApp = {
    checkUpdate() {
      if (!looking) { lastLook = Date.now(); looking = lookForUpdate().finally(() => { looking = null; }); }
      return looking;
    },
    applyUpdate() { if (copyTimer) writeCopy(); return Update.apply(); },
    // Übernimmt die Liste aller anstehenden Erinnerungen: { id, at, title, body, kind, ref, due }.
    // keep = Nummern, deren schon angezeigte Benachrichtigung stehen bleiben darf (Aufgabe noch offen).
    async setReminders(list, keep) {
      const key = JSON.stringify([list, keep]);
      if (key === reminderKey) return true;
      reminderKey = key;
      try {
        const ids = new Set(list.map(r => r.id)), kept = new Set(keep);
        const pending = (await Notices.getPending()).notifications.filter(n => n.id >= REMINDER_MIN && !ids.has(n.id) && !kept.has(n.id));
        if (pending.length) await Notices.cancel({ notifications: pending.map(n => ({ id: n.id })) });
        const shown = (await Notices.getDeliveredNotifications()).notifications.filter(n => n.id >= REMINDER_MIN && !kept.has(n.id) && !ids.has(n.id));
        if (shown.length) await Notices.removeDeliveredNotifications({ notifications: shown });
        if (!list.length || !(await this.askNotifications())) return true;
        await Notices.createChannel({ id: 'erinnerungen', name: 'Erinnerungen', importance: 4, visibility: 1, vibration: true });
        await Notices.registerActionTypes({ types: [WAKE_ACTIONS, { id: 'aufgabe', actions: [{ id: 'done', title: 'Erledigt' }] }] });
        await Notices.schedule({ notifications: list.map(r => ({
          id: r.id, title: r.title, body: r.body, schedule: { at: new Date(r.at), allowWhileIdle: true }, channelId: 'erinnerungen',
          actionTypeId: r.kind === 'task' ? 'aufgabe' : undefined, smallIcon: 'ic_stat_maximize', iconColor: '#E8A33D',
          extra: { kind: r.kind, ref: r.ref, due: r.due }
        })) });
        return true;
      } catch (e) { reminderKey = null; return false; }
    },
    // Fragt nach der Erlaubnis für Benachrichtigungen. Ohne again nur, wenn noch nie gefragt wurde.
    async askNotifications(again) {
      try {
        let p = (await Notices.checkPermissions()).display;
        if (p === 'prompt' || (again && p === 'prompt-with-rationale')) p = (await Notices.requestPermissions()).display;
        return p === 'granted';
      } catch (e) { return false; }
    },
    // Satzpause bis „until" (0 = keine). Ton und Vibration am Ende übernimmt der Android-Teil.
    rest(until, sound, vibrate) {
      const key = until + '|' + sound + '|' + vibrate;
      if (key === this._rest) return;
      this._rest = key;
      Geraet.rest({ until, sound, vibrate }).catch(() => {});
    },
    // Tägliche Sicherung in Dokumente/Maximize. Die letzten 14 bleiben, von Hand erstellte rührt die App nicht an.
    async autoBackup(day, text) {
      const name = (n) => 'maximize-sicherung-auto-' + day + n + '.json';
      try { await this.saveText(name(''), text); }
      // Nach einer Neuinstallation gehört die Datei von heute noch der alten App und lässt sich nicht ersetzen
      catch (e) { try { await this.saveText(name('-' + Date.now()), text); } catch (e2) { return false; } }
      try {
        const { files } = await Filesystem.readdir({ path: 'Maximize', directory: 'DOCUMENTS' });
        const old = files.map(f => f.name).filter(n => /^maximize-sicherung-auto-.*\.json$/.test(n)).sort().slice(0, -14);
        for (const n of old) await Filesystem.deleteFile({ path: 'Maximize/' + n, directory: 'DOCUMENTS' }).catch(() => {});
      } catch (e) { /* Aufräumen ist nicht kritisch */ }
      return true;
    },
    // Übergibt einen einmaligen Wecker an die Uhr-App. Android meldet nur, ob die Uhr-App den Auftrag
    // angenommen hat, nicht, ob der Wecker wirklich steht.
    async setAlarm(time, label) {
      const [hour, minute] = time.split(':').map(Number);
      try { await Geraet.setAlarm({ hour, minute, label: label || 'Maximize' }); return true; } catch (e) { return false; }
    },
    // Wartet, bis Maximize wieder vorne ist. Die Uhr-App kann sich kurz oder ganz davorlegen, und aus dem
    // Hintergrund lehnt Android einen zweiten Wecker ab, ohne es zu melden.
    whenInFront() {
      const pause = (ms) => new Promise(r => setTimeout(r, ms));
      const shown = () => document.hidden ? new Promise(r => {
        const on = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', on); r(); } };
        document.addEventListener('visibilitychange', on);
      }) : null;
      return (async () => { do { await shown(); await pause(1500); } while (document.hidden); })();
    },
    async showAlarms() {
      try { await Geraet.showAlarms(); return true; } catch (e) { return false; }
    },
    // Fragt zur Weckzeit per Benachrichtigung „Um 7:00 aufgestanden?". Ohne Ton und Vibration, denn der Wecker klingelt schon.
    // Beim ersten Mal fragt Android nach der Erlaubnis. Ohne sie bleibt die Frage in der App.
    // pre = Uhrzeit des Vorweckers ('' = keiner), dann lässt sich auch diese Zeit direkt antippen.
    askAtWake(wake, time, pre) {
      return this._askWake(wake, 'Um ' + time + ' aufgestanden?', 'Tippe auf „Ja“, um die Nacht zu speichern.', pre ? wakeActionsWithPre(pre) : WAKE_ACTIONS);
    },
    // Nacht ohne Wecker: fragt ab diesem Zeitpunkt, ob du wach bist. Ebenfalls stumm, damit sie dich nicht weckt.
    askIfAwake(at) { return this._askWake(at, 'Schon wach?', '„Ja, jetzt“ speichert die Nacht mit der jetzigen Uhrzeit.', AWAKE_ACTIONS); },
    async _askWake(wake, title, body, type) {
      try {
        await Notices.createChannel({ id: 'aufstehen', name: 'Aufstehen bestätigen', importance: 2, visibility: 1 });
        await Notices.registerActionTypes({ types: [type] });
        await Notices.schedule({ notifications: [{
          id: WAKE_NOTICE, title, body,
          schedule: { at: new Date(wake), allowWhileIdle: true }, channelId: 'aufstehen', actionTypeId: type.id,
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
    // Spracherkennung. Fassungen bis 2.14.4 haben den Android-Teil noch nicht.
    canListen: () => window.Capacitor.isPluginAvailable('Sprache'),
    // onText(text, final): Text des laufenden Abschnitts, final = Abschnitt fertig. onEnd(reason): von selbst beendet.
    listen(onText, onEnd) {
      let handles = [], over = false;
      const finish = () => { over = true; handles.forEach(h => h.remove()); handles = []; };
      const end = (reason) => { if (over) return; finish(); onEnd(reason); };
      (async () => {
        const add = async (name, fn) => { const h = await Sprache.addListener(name, fn); if (over) h.remove(); else handles.push(h); };
        await add('text', (e) => { if (!over) onText(e.text, e.fertig); });
        await add('ende', (e) => end(e.grund));
        if (!over) await Sprache.start();
        if (over) Sprache.stop().catch(() => {}); // während der Frage nach der Erlaubnis gestoppt
      })().catch(e => end(e && e.code === 'erlaubnis' ? 'erlaubnis' : 'fehler'));
      return { stop() { if (over) return; finish(); Sprache.stop().catch(() => {}); } };
    },
    // Nacht per Mikrofon messen. Fassungen bis 2.14.5 haben den Android-Teil noch nicht.
    canMeasure: () => window.Capacitor.isPluginAvailable('Nacht'),
    async allowMeasure() { try { return (await Nacht.allow()).ok === true; } catch (e) { return false; } },
    // Ergebnis: 'laeuft', 'beendet' (in der Benachrichtigung ausgeschaltet) oder 'fehler'
    async measure(start, until) { try { return (await Nacht.start({ start, until })).state; } catch (e) { return 'fehler'; } },
    // Beendet die Messung und gibt { start, curve } zurück
    async endMeasure() { try { return await Nacht.stop(); } catch (e) { return null; } },
    clearMeasure(start) { Nacht.clear({ start }).catch(() => {}); },
    // Symbole in Status- und Navigationsleiste: hell auf dunklem Grund und umgekehrt
    setBars(dark) {
      window.Capacitor.Plugins.SystemBars.setStyle({ style: dark ? 'DARK' : 'LIGHT' }).catch(() => {});
      this.keepTheme();
    },
    // Merkt sich Darstellung und Hintergrund, damit der nächste Start nicht in der falschen Farbe aufblitzt
    keepTheme() {
      const root = document.documentElement.dataset, rgb = AREA_BG[root.theme][root.area];
      Geraet.setTheme({ choice: getTheme(), background: '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('') }).catch(() => {}); // fehlt in älteren Fassungen
    },
    keepAwake(on) { return Geraet.keepAwake({ on: !!on }).catch(() => {}); },
    // Speichert eine Textdatei im Ordner "Dokumente" des Handys. Ein Download-Link geht in der App nicht.
    saveText(name, text) {
      return Filesystem.writeFile({ path: 'Maximize/' + name, data: text, directory: 'DOCUMENTS', encoding: 'utf8', recursive: true });
    }
  };

  document.addEventListener('visibilitychange', () => { if (document.hidden) window.MaximizeApp.keepTheme(); });

  // Antwort auf die Benachrichtigung. Erst anmelden, wenn alle Skripte geladen sind,
  // sonst käme die Antwort beim Kaltstart an, bevor die Nacht geladen ist.
  document.addEventListener('DOMContentLoaded', () => {
    Notices.addListener('localNotificationActionPerformed', ({ actionId, notification }) => {
      const x = notification && notification.extra;
      if (!x) return;
      if (x.wake) answerWakeNotice(x.wake, actionId);
      else if (x.kind) answerReminder(x, actionId);
    });
  });

  // Ist alles ohne Fehler geladen, gilt eine neue Fassung als gut. Sonst kehrt die App zur vorigen zurück.
  window.addEventListener('load', () => {
    if (startOk && typeof appStarted !== 'undefined') Update.ready({ version: APP_VERSION }).catch(() => {});
  });

  // Zurück-Geste: erst Ebenen in der App schließen, dann die App in den Hintergrund legen
  App.addListener('backButton', () => { if (!goBackOneLevel()) App.minimizeApp(); });
})();
