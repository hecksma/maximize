// ======================================================================
// Erinnerungen für Aufgaben und Notizen (nur in der Android-App)
// Teil von Maximize. Die Skripte laufen in der Reihenfolge, wie sie in index.html stehen
// und teilen sich dieselben Funktionen und Variablen.
// ======================================================================

// Aufgabe: task.remind = null (aus) oder Minuten vor der Uhrzeit. Ohne Uhrzeit kommt die Erinnerung morgens.
// Notiz: note.remindAt = '2026-12-30T09:00' oder ''.
const REMIND_CHOICES = [0, 10, 60];
const REMIND_MORNING = '09:00';
const REMIND_RE = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;
const canRemind = () => !!window.MaximizeApp;

// Aus demselben Eintrag und Zeitpunkt entsteht immer dieselbe Nummer. So ersetzt Android eine Erinnerung,
// statt sie doppelt zu zeigen. Nummern unter 1000 sind für feste Benachrichtigungen reserviert.
function reminderId(key) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return 1000 + (Math.abs(h) % 2000000000);
}

function taskRemindMs(t, due) {
  const [h, m] = (t.time || REMIND_MORNING).split(':').map(Number), d = parseDate(due);
  d.setHours(h, m, 0, 0);
  return d.getTime() - (t.time ? t.remind : 0) * 60000;
}

// Alle Erinnerungen ab jetzt (list) und die Nummern der letzten 7 Tage, die noch gelten (keep)
function planReminders(now) {
  const list = [], keep = [], today = fmt(new Date(now)), weekAgo = fmt(addDays(new Date(now), -7));
  const add = (at, r) => {
    r.id = reminderId(r.kind + r.ref + at); r.at = at;
    if (at > now) list.push(r); else if (at > now - 7 * 864e5) keep.push(r.id);
  };
  planner.tasks.forEach(t => {
    if (t.done || !t.due || t.remind === null || t.remind === undefined) return;
    const one = (due) => add(taskRemindMs(t, due), {
      kind: 'task', ref: t.id, due: t.due, title: t.title,
      body: (t.time ? t.time + ' Uhr' : 'Heute fällig') + (t.label ? ' · ' + t.label : '')
    });
    one(t.due);
    // Wiederholte Aufgaben erinnern auch dann weiter, wenn eine Runde nicht abgehakt wurde
    if (t.repeat) {
      let due = t.due;
      for (let i = 0, ahead = 0; i < 1500 && ahead < 5; i++) {
        due = nextDue(t, due);
        if (due >= weekAgo) one(due);
        if (due >= today) ahead++;
      }
    }
  });
  planner.notes.forEach(n => {
    if (n.secret || !n.remindAt) return;
    add(parseDT(n.remindAt).getTime(), {
      kind: 'note', ref: n.id, due: '', title: n.title || (n.items ? 'Checkliste' : 'Notiz'),
      body: (n.items ? n.items.filter(i => !i.done).map(i => i.t).join(', ') : n.text.trim().split('\n')[0]).slice(0, 120)
    });
  });
  // Android begrenzt die Zahl geplanter Wecker. Die nächsten 60 reichen, bei jedem Öffnen rücken weitere nach.
  return { list: list.sort((a, b) => a.at - b.at).slice(0, 60), keep };
}

let reminderTimer = null;
function syncReminders() {
  if (!canRemind()) return;
  clearTimeout(reminderTimer);
  reminderTimer = setTimeout(() => { const p = planReminders(Date.now()); window.MaximizeApp.setReminders(p.list, p.keep); }, 600);
}

// Beim Einschalten einer Erinnerung: Erlaubnis holen und sagen, wenn sie fehlt
async function askReminderPermission() {
  if (canRemind() && !(await window.MaximizeApp.askNotifications(true))) {
    showToast('Benachrichtigungen sind für Maximize ausgeschaltet. Du kannst sie in den Android-Einstellungen erlauben.', 6000);
  }
}

// „Heute, 18:30" für Karten und Editor
function remindText(at) { return dueText(at.slice(0, 10), todayStr()) + ', ' + at.slice(11); }

// Antwort auf eine Erinnerung: antippen öffnet den Eintrag, „Erledigt" hakt die Aufgabe ab
function answerReminder(x, action) {
  const t = x.kind === 'task' ? planner.tasks.find(y => y.id === x.ref) : null;
  if (action === 'done') {
    // Bei Wiederholungen nur die Runde abhaken, zu der die Erinnerung gehört
    if (!t || t.done || t.due !== x.due) return;
    checkTask(t);
    if (t.done) showToast('Erledigt: ' + escapeHtml(t.title));
    return;
  }
  const n = x.kind === 'note' ? planner.notes.find(y => y.id === x.ref && !y.secret) : null;
  if (!t && !n) return;
  if (noteSheet.open) noteSheet.close(); // speichert von selbst
  if (document.querySelector('dialog[open]')) { showToast(escapeHtml((t || n).title || 'Notiz')); return; } // offene Eingaben nicht verwerfen
  if (currentView !== 'planner') setView('planner');
  setPlannerTab(t ? 'tasks' : 'notes');
  if (t) openTaskSheet(t.id); else openNoteSheet(n.id);
}
