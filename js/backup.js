// ======================================================================
// Datensicherung (Export und Import)
// Teil von Maximize. Die Skripte laufen in der Reihenfolge, wie sie in index.html stehen
// und teilen sich dieselben Funktionen und Variablen.
// ======================================================================

// ======================================================================
// 11) Datensicherung
// ======================================================================

function setStatus(text, isError) {
  const el = document.getElementById('status');
  el.textContent = text;
  el.className = 'status' + (isError ? ' error' : '');
}

// Inhalt einer Sicherung
function backupPayload() {
  return {
    app: 'maximize',
    version: 2,
    exportedAt: new Date().toISOString(),
    habits: habits,
    gym: gym,
    sleep: sleep,
    planner: planner,
    settings: { showWeek: settings.showWeek, sound: settings.sound, vibrate: settings.vibrate }
  };
}
const hasAnyData = () => habits.length + gym.workouts.length + gym.routines.length + sleep.nights.length + planner.tasks.length + planner.notes.length > 0;

// Android-App: einmal am Tag von selbst sichern. Ohne Daten nicht, sonst würden leere Sicherungen gute verdrängen.
async function autoBackup() {
  if (!window.MaximizeApp || !hasAnyData() || settings.lastAuto === todayStr()) return;
  const day = todayStr();
  settings.lastAuto = day; // schon vorher merken, damit es nicht doppelt läuft
  if (await window.MaximizeApp.autoBackup(day, JSON.stringify(backupPayload()))) settings.lastBackup = day;
  else settings.lastAuto = null;
  saveSettings();
  updateBackupInfo();
}

// Export: Die Liste wird als Text (JSON) in eine Datei geschrieben und
// über einen unsichtbaren Download-Link an den Browser übergeben.
async function exportData() {
  const payload = backupPayload();
  let where = '';
  if (window.MaximizeApp) {
    // Mit Uhrzeit im Namen, damit nie eine ältere Sicherung überschrieben wird
    const name = 'maximize-sicherung-' + todayStr() + '-' + new Date().toTimeString().slice(0, 8).replace(/:/g, '') + '.json';
    try { await window.MaximizeApp.saveText(name, JSON.stringify(payload)); }
    catch (e) { setStatus('Die Sicherung konnte nicht gespeichert werden.', true); return; }
    where = ' Sie liegt im Ordner Dokumente/Maximize.';
  } else {
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'maximize-sicherung-' + todayStr() + '.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }
  settings.lastBackup = todayStr();
  saveSettings();
  updateBackupInfo();
  setStatus('Sicherung gespeichert (' + habits.length + ' Gewohnheiten, ' + gym.workouts.length + ' Trainings, ' + sleep.nights.length + ' Nächte, ' + planner.tasks.length + ' Aufgaben, ' + planner.notes.length + ' Notizen).' + where, false);
}

// Prüft, ob ein Eintrag aus einer Datei (oder dem Speicher) wie eine echte Gewohnheit aussieht.
// Dateien kommen von außen, deshalb vertrauen wir ihnen nicht blind:
// Die ID landet später im HTML und darf nur Buchstaben und Ziffern enthalten.
function isValidHabit(h) {
  return h
    && typeof h.id === 'string' && /^[a-z0-9]{1,40}$/i.test(h.id)
    && typeof h.name === 'string' && h.name.trim().length > 0 && h.name.length <= 40
    && Array.isArray(h.completions)
    && h.completions.every(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d));
}

// Übernimmt Art, Mengenziel und Tagesmengen aus einer Sicherung und prüft sie dabei
function cleanHabitExtras(src) {
  const out = { kind: kindOf(src) };
  const au = autoOf(src);
  if (au) out.auto = au;
  if (out.kind === 'amount') {
    const a = getAmount(src);
    out.amount = { target: a.target, step: a.step, unit: a.unit, skipZero: !!a.skipZero };
    out.amounts = {};
    const m = src.amounts && typeof src.amounts === 'object' ? src.amounts : {};
    Object.keys(m).forEach(d => { if (/^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(m[d]) && m[d] > 0 && m[d] < 1e7) out.amounts[d] = m[d]; });
  }
  if (out.kind === 'avoid') {
    out.slips = Array.from(new Set((Array.isArray(src.slips) ? src.slips : []).filter(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort();
  }
  return out;
}

// Import: Die Daten aus der Datei werden mit den vorhandenen ZUSAMMENGEFÜHRT.
// Nichts wird überschrieben oder gelöscht: neue Gewohnheiten kommen dazu,
// bei gleicher ID werden die erledigten Tage vereint (der Plan bleibt, wie er hier ist).
async function importData(file) {
  if (file.size > 30 * 1024 * 1024) { setStatus('Die Datei ist zu groß für eine Sicherung von Maximize.', true); return; }
  try {
    const data = JSON.parse(await file.text());
    // 'wegmarken' akzeptieren wir weiter, damit ältere Sicherungen noch lesbar sind
    if (!data || !['maximize', 'wegmarken'].includes(data.app) || (!Array.isArray(data.habits) && !data.gym && !data.sleep && !data.planner)) {
      throw new Error('format');
    }
    const wasEmpty = !hasAnyData();
    const incomingHabits = Array.isArray(data.habits) ? data.habits : [];
    const valid = incomingHabits.filter(isValidHabit);
    let added = 0;
    valid.forEach(incoming => {
      const existing = habits.find(h => h.id === incoming.id);
      if (existing) {
        existing.completions = Array.from(new Set([...(existing.completions || []), ...incoming.completions]));
        if (kindOf(existing) === 'avoid' && kindOf(incoming) === 'avoid') {
          existing.slips = Array.from(new Set([...(existing.slips || []), ...cleanHabitExtras(incoming).slips])).sort();
        }
        if (kindOf(existing) === 'amount' && kindOf(incoming) === 'amount') {
          const extra = cleanHabitExtras(incoming).amounts;
          existing.amounts = existing.amounts || {};
          Object.keys(extra).forEach(d => { if (!(d in existing.amounts)) existing.amounts[d] = extra[d]; });
          Object.keys(existing.amounts).forEach(d => syncAmountDay(existing, d));
        }
      } else {
        habits.push({
          id: incoming.id,
          name: incoming.name.trim(),
          createdAt: typeof incoming.createdAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(incoming.createdAt) ? incoming.createdAt : todayStr(),
          schedule: getSchedule(incoming),
          completions: Array.from(new Set(incoming.completions)),
          ...cleanHabitExtras(incoming)
        });
        added++;
      }
    });
    render();
    saveHabits();
    const skipped = incomingHabits.length - valid.length;
    let gymText = '';
    if (data.gym) {
      const before = JSON.stringify(gym);
      const res = mergeGym(sanitizeGym(data.gym));
      if (saveGym()) {
        gymText = ' Gym: ' + res.workouts + ' Trainings und ' + res.exercises + ' Übungen neu.';
        renderGym();
      } else {
        gym = JSON.parse(before);
        gymText = ' Gym-Daten konnten nicht gespeichert werden (Speicher voll).';
      }
    }
    let sleepText = '';
    if (data.sleep) {
      const before = JSON.stringify(sleep);
      const added = mergeSleep(sanitizeSleep(data.sleep));
      if (saveSleep()) { sleepText = ' Schlaf: ' + added + ' Nächte neu.'; renderSleep(); }
      else { sleep = JSON.parse(before); sleepText = ' Schlafdaten konnten nicht gespeichert werden (Speicher voll).'; }
    }
    let plannerText = '';
    if (data.planner) {
      const before = JSON.stringify(planner);
      const res = mergePlanner(sanitizePlanner(data.planner));
      if (savePlanner()) { plannerText = ' Planner: ' + res.tasks + ' Aufgaben und ' + res.notes + ' Notizen neu' + (res.shop ? ', ' + res.shop + ' eigene Artikel' : '') + '.'; renderPlanner(); }
      else { planner = JSON.parse(before); plannerText = ' Planner-Daten konnten nicht gespeichert werden (Speicher voll).'; }
    }
    // Einstellungen nur beim Umzug auf ein leeres Gerät übernehmen, sonst gelten die hiesigen
    if (wasEmpty && data.settings && typeof data.settings === 'object') {
      ['showWeek', 'sound', 'vibrate'].forEach(k => { if (typeof data.settings[k] === 'boolean') settings[k] = data.settings[k]; });
      saveSettings(); renderSettings(); render();
    }
    setStatus('Wiederhergestellt: ' + added + ' Habits neu, ' + (valid.length - added) + ' zusammengeführt'
      + (skipped ? ', ' + skipped + ' übersprungen' : '') + '.' + gymText + sleepText + plannerText, false);
  } catch (e) {
    setStatus('Diese Datei ist keine gültige Sicherung von Maximize.', true);
  }
}

document.getElementById('exportBtn').addEventListener('click', exportData);
document.getElementById('importBtn').addEventListener('click', () => document.getElementById('importFile').click());
document.getElementById('importFile').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (file) importData(file);
  e.target.value = ''; // damit dieselbe Datei später erneut gewählt werden kann
});
