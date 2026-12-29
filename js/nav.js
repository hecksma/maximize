// ======================================================================
// Navigation: Bereiche, Zurück-Geste, Eingabefelder
// Teil von Maximize. Die Skripte laufen in der Reihenfolge, wie sie in index.html stehen
// und teilen sich dieselben Funktionen und Variablen.
// ======================================================================

// ======================================================================
// 12) Bereiche (untere Leiste)
// ======================================================================

// Jeder Bereich hat einen Titel und einen Abschnitt in der Seite (#view-<name>).
// Einen neuen Bereich später ergänzt du hier, im HTML und in der Leiste unten.
const VIEWS = {
  habits: { title: 'Deine Gewohnheiten' },
  gym: { title: 'Gym' },
  sleep: { title: 'Schlaf' },
  planner: { title: 'Planner' }
};

// Die Farbe der Statusleiste des Handys (meta theme-color) lässt sich nicht per CSS überblenden.
// Deshalb rechnen wir die Zwischenfarben selbst aus, passend zur Dauer in style.css (0,4 s).
let themeNow = AREA_BG[document.documentElement.dataset.theme][document.documentElement.dataset.area], themeAnim = 0, themeFirst = true;
function fadeThemeColor(to) {
  const tc = document.getElementById('themeColor');
  if (!tc) return;
  const from = themeNow.slice(), t0 = performance.now(), D = themeFirst ? 1 : 400;
  themeFirst = false; // beim Start ohne Überblendung
  cancelAnimationFrame(themeAnim);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / D);
    themeNow = from.map((v, i) => Math.round(v + (to[i] - v) * k));
    tc.content = 'rgb(' + themeNow.join(',') + ')';
    if (k < 1) themeAnim = requestAnimationFrame(step);
  };
  themeAnim = requestAnimationFrame(step);
}

// Hintergrundfarbe des aktuellen Bereichs in der aktuellen Darstellung (Hell oder Dunkel)
function updateThemeColor() { fadeThemeColor(AREA_BG[document.documentElement.dataset.theme][currentView]); }

function setView(name) {
  if (!VIEWS[name]) name = 'habits';
  document.getElementById('viewTitle').textContent = VIEWS[name].title;
  Object.keys(VIEWS).forEach(v => { document.getElementById('view-' + v).hidden = v !== name; });
  const tabs = [...document.querySelectorAll('.tab')];
  tabs.forEach(t => {
    if (t.dataset.view === name) t.setAttribute('aria-current', 'page');
    else t.removeAttribute('aria-current');
  });
  document.getElementById('tabCapsule').style.setProperty('--tab-index', Math.max(0, tabs.findIndex(t => t.dataset.view === name)));
  // Untertitel und Eingabeleiste gehören nur zu den Habits
  subtitleEl.hidden = name !== 'habits';
  document.getElementById('gymSubtitle').hidden = name !== 'gym';
  document.getElementById('sleepSubtitle').hidden = name !== 'sleep';
  document.getElementById('plannerSubtitle').hidden = name !== 'planner';
  document.getElementById('labelsBtn').hidden = name !== 'planner';
  currentView = name;
  // Jeder Bereich hat sein eigenes Farbschema (siehe :root[data-area] in style.css)
  document.documentElement.dataset.area = name;
  updateThemeColor();
  if (name !== 'planner' && typeof lockSecret === 'function') lockSecret();
  if (name !== 'gym' && typeof gymState !== 'undefined') gymState.page = 'home';
  if (name !== 'sleep' && typeof sleepState !== 'undefined') sleepState.page = 'main';
  if (typeof updateSleepNav === 'function') updateSleepNav();
  updateChrome();
  if (name === 'gym') renderGym();
  if (name === 'sleep') renderSleep();
  if (name === 'planner') renderPlanner(); else if (typeof resetHabitChrome === 'function') resetHabitChrome();
  window.scrollTo(0, 0);
  try { localStorage.setItem(VIEW_KEY, name); } catch (e) { /* nicht kritisch */ }
}

document.querySelector('.tabbar').addEventListener('click', (e) => {
  const tab = e.target.closest('.tab');
  if (!tab) return;
  // Ein Tipp auf das Symbol bringt immer zum ersten Bildschirm des Bereichs,
  // auch wenn man schon im Bereich ist (z. B. in einer Übung oder in der Statistik).
  if (tab.dataset.view === 'gym') { gymState.page = 'home'; gymState.tab = 'train'; }
  if (tab.dataset.view === 'sleep') { sleepState.tab = 'night'; sleepState.page = 'main'; }
  if (tab.dataset.view === 'habits') setHabitsTab('today');
  if (tab.dataset.view === 'planner') plannerState.tab = 'tasks';
  setView(tab.dataset.view);
});

// ======================================================================
// 12a) Zurück-Geste des Handys
// ======================================================================
// Ohne Vorkehrung verlässt die Zurück-Geste sofort die App, weil die App technisch nur
// eine einzige Seite ist. Deshalb legen wir einen zusätzlichen "Puffer"-Eintrag in den
// Browserverlauf. Drückst du zurück, verbraucht das nur diesen Eintrag. Wir schließen dann
// die oberste Ebene (Fenster, Unterseite, Gym-Bereich, Statistik).
// Erst auf dem Hauptbildschirm der Habits ohne offene Ebene verlässt "Zurück" die App.

const openDialogs = [];
const topDialog = () => openDialogs[openDialogs.length - 1];
const forgetDialog = (d) => { const i = openDialogs.indexOf(d); if (i >= 0) openDialogs.splice(i, 1); };
const nativeShowModal = HTMLDialogElement.prototype.showModal;
HTMLDialogElement.prototype.showModal = function () {
  nativeShowModal.call(this);
  forgetDialog(this);
  openDialogs.push(this);
  // Der Fokus geht auf die Überschrift statt in ein Feld, damit die Tastatur nicht von selbst aufspringt
  const title = this.querySelector('h2[tabindex]');
  if (title) title.focus({ preventScroll: true });
  this.scrollTop = 0;
  this._start = sheetState(this);
};
const nativeClose = HTMLDialogElement.prototype.close;
HTMLDialogElement.prototype.close = function (value) {
  forgetDialog(this);
  nativeClose.call(this, value);
};
// Das "close"-Ereignis steigt nicht auf, daher capture (true). Gebraucht, wenn der Browser selbst schließt.
// Es kommt verzögert: Ist das Fenster dann schon wieder offen, gilt es nicht mehr.
document.addEventListener('close', (e) => { if (!e.target.open) forgetDialog(e.target); }, true);

// --- Eingetipptes geht nicht unbemerkt verloren ---
// Beim Öffnen merken wir uns alle Eingaben eines Fensters. Haben sie sich geändert und du gehst mit der
// Zurück-Geste oder einem Tipp daneben hinaus, fragt die App nach. "Abbrechen" verwirft ohne Frage.
const ASK_SHEETS = ['sheet', 'exSheet', 'routineSheet', 'nightSheet', 'tagSheet', 'taskSheet', 'voiceSheet', 'shopSheet', 'amountSheet'];
// Diese Fenster speichern sofort, dort zählen nur Felder, die noch auf einen Knopf warten
const OWN_CHECK = {
  labelSheet: () => !!document.getElementById('lbNew').value.trim(),
  settings: (d) => Array.from(d.querySelectorAll('input[data-new]')).some(f => f.value.trim()) || kiInputChanged(),
  secretSheet: () => !!sec && (sec.samples.length > 0 || !!document.getElementById('secPin1').value)
};
function sheetState(d) {
  const parts = Array.from(d.querySelectorAll('input, textarea, [aria-pressed], .stepper .value, .ritem'), el =>
    el.matches('input, textarea') ? el.value : el.matches('[aria-pressed]') ? el.getAttribute('aria-pressed') : el.textContent);
  return JSON.stringify(parts);
}
function hasUnsaved(d) {
  if (OWN_CHECK[d.id]) return OWN_CHECK[d.id](d);
  return ASK_SHEETS.includes(d.id) && sheetState(d) !== d._start;
}
// Zurück-Geste, Tipp daneben und Esc
function leaveDialog(d) {
  if (d.contains(document.activeElement)) document.activeElement.blur(); // löst "change" aus, z. B. beim Umbenennen
  if (hasUnsaved(d)) { askSheet._for = d; askSheet.showModal(); return; }
  d.close();
}
const askSheet = document.getElementById('askSheet');
document.getElementById('askStay').addEventListener('click', () => askSheet.close());
document.getElementById('askDrop').addEventListener('click', () => { askSheet.close(); askSheet._for.close(); });

document.addEventListener('cancel', (e) => {
  if (!openDialogs.includes(e.target)) return; // auch die Dateiauswahl meldet "cancel"
  e.preventDefault();
  leaveDialog(e.target);
}, true);

// Tipp daneben: Finger muss außerhalb aufsetzen und außerhalb loslassen
const isBeside = (d, e) => {
  const b = d.getBoundingClientRect();
  return e.target === d && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom);
};
let downBeside = null;
document.addEventListener('pointerdown', (e) => { const d = topDialog(); downBeside = d && isBeside(d, e) ? d : null; }, true);
document.addEventListener('click', (e) => {
  const d = downBeside;
  downBeside = null;
  if (d && d === topDialog() && isBeside(d, e)) leaveDialog(d);
});

// Fenster stehen über der Tastatur (--kb und --vvh, siehe "dialog" in style.css)
if (window.visualViewport) {
  const vv = window.visualViewport;
  const fit = () => {
    if (vv.scale > 1.01) return; // hineingezoomt, nicht die Tastatur
    const kb = Math.round(window.innerHeight - vv.height - vv.offsetTop), root = document.documentElement.style;
    root.setProperty('--kb', (kb > 60 ? kb : 0) + 'px');
    root.setProperty('--vvh', Math.round(vv.height) + 'px');
    const f = document.activeElement, d = topDialog();
    if (kb > 60 && d && f !== d && d.contains(f) && f.matches('input, textarea')) f.scrollIntoView({ block: 'nearest' });
  };
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
  fit();
}

// Erste Schritte auf leeren Seiten (siehe emptyHtml in core.js)
const FIRST_STEPS = {
  habit: () => { setHabitsTab('today'); openSheet(null); },
  task: () => openTaskSheet(null),
  note: () => openNoteSheet(null),
  article: () => habitInput.focus(),
  'shop-list': () => { shopState.sub = 'list'; renderPlanner(); },
  routine: () => openRoutineSheet(null),
  exercise: () => openExSheet(null),
  train: () => { gymState.tab = 'train'; renderGym(); },
  night: () => openNightSheet(null)
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]');
  if (b) FIRST_STEPS[b.dataset.go]();
});

// Wie viele Puffer-Einträge liegen aktuell über dem Start-Eintrag?
let depth = 0;
const MAX_DEPTH = 4;

// Browser überspringen Verlaufseinträge, die ohne Berührung entstanden sind. Deshalb legen wir
// die Puffer nur direkt bei einem Tipp an: bei jedem Tipp einer, bis es vier sind.
window.addEventListener('click', () => {
  if (window.MaximizeApp || depth >= MAX_DEPTH) return; // die Android-App meldet die Geste selbst
  try { history.pushState({ buffer: depth + 1 }, ''); depth++; } catch (e) { /* nicht kritisch */ }
}, true);

// Schließt die oberste Ebene. Gibt false zurück, wenn keine mehr offen ist.
function goBackOneLevel() {
  // 1) offenes Fenster schließen (das zuletzt geöffnete zuerst)
  while (openDialogs.length && !topDialog().open) openDialogs.pop();
  if (openDialogs.length) {
    leaveDialog(topDialog());
  }
  // 2) Unterseiten im Gym-Bereich
  else if (currentView === 'gym' && gymState.page === 'exercise') {
    leaveExercise();
  }
  else if (currentView === 'gym' && (gymState.page === 'exercises' || gymState.page === 'workout')) {
    gymState.page = 'home'; renderGym(); window.scrollTo(0, 0);
  }
  else if (currentView === 'gym' && gymState.tab === 'stats') {
    gymState.tab = 'train'; renderGym(); window.scrollTo(0, 0);
  }
  else if (currentView === 'planner' && plannerState.tab === 'secret') {
    lockSecret(); window.scrollTo(0, 0);
  }
  else if (currentView === 'planner' && plannerState.tab === 'shop' && shopState.sub === 'stats') {
    shopState.sub = 'list'; renderPlanner(); window.scrollTo(0, 0);
  }
  else if (currentView === 'planner' && (plannerState.tab === 'notes' || plannerState.tab === 'shop')) {
    setPlannerTab('tasks'); window.scrollTo(0, 0);
  }
  // 3) vom Gym-Hauptbildschirm zu den Habits
  else if (currentView === 'sleep' && sleepState.page === 'notes') {
    sleepState.page = 'main'; renderSleep(); window.scrollTo(0, 0);
  }
  else if (currentView === 'sleep' && sleepState.tab === 'stats') {
    sleepState.tab = 'night'; renderSleep(); window.scrollTo(0, 0);
  }
  else if (currentView !== 'habits') {
    setView('habits');
  }
  // 4) Statistik der Habits zurück zu "Heute"
  else if (currentView === 'habits' && habitsTab === 'stats') {
    setHabitsTab('today');
  }
  else return false;
  return true;
}

window.addEventListener('popstate', () => {
  if (depth === 0) return;
  depth--;
  // 5) Habits-Hauptbildschirm: die App darf verlassen werden. Übrige Puffer überspringen.
  if (!goBackOneLevel()) {
    const n = depth + 1;
    depth = 0;
    history.go(-n);
  }
});

// ======================================================================
// 12b) Eingabefelder
// ======================================================================
// Manche Handys blenden über der Tastatur Symbole für Passwörter, Karten und Adressen ein.
// Diese Eigenschaften sagen dem Browser, dass hier nichts davon ausgefüllt werden soll.
// Der Beobachter wendet sie auch auf Felder an, die erst später eingeblendet werden.
function hardenInputs(root) {
  (root.matches && root.matches('input, textarea') ? [root] : []).concat(Array.from(root.querySelectorAll ? root.querySelectorAll('input, textarea') : []))
    .forEach(inp => {
      if (inp.type === 'file' || inp.type === 'checkbox' || inp.type === 'radio') return;
      inp.setAttribute('autocomplete', 'off');
      inp.setAttribute('autocorrect', 'off');
      inp.setAttribute('spellcheck', 'false');
      inp.setAttribute('data-lpignore', 'true');
      inp.setAttribute('data-1p-ignore', 'true');
      inp.setAttribute('data-bwignore', 'true');
      inp.setAttribute('data-form-type', 'other');
    });
}
hardenInputs(document.body);
new MutationObserver((list) => {
  list.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) hardenInputs(n); }));
}).observe(document.body, { childList: true, subtree: true });


// ======================================================================
// 12c) Wischen zwischen den Ansichten eines Bereichs
// ======================================================================
// Nach links wischen: nächste Ansicht (Heute -> Statistik, Training -> Statistik).
// Nach rechts wischen: zurück. Nur dort, wo es solche Ansichten gibt, nie in Fenstern,
// Eingabefeldern oder auf Diagrammen (dort wischt man, um Werte zu sehen).
let swipe = null;
document.addEventListener('touchstart', (e) => {
  swipe = null;
  if (e.touches.length !== 1 || openDialogs.length) return;
  if (e.target.closest && e.target.closest('input, textarea, select, .chart-svg, .chart')) return;
  const t = e.touches[0];
  // Am Bildschirmrand beginnt die Zurück-Geste des Handys, die lassen wir in Ruhe
  if (t.clientX < 28 || t.clientX > window.innerWidth - 28) return;
  swipe = { x: t.clientX, y: t.clientY, time: Date.now() };
}, { passive: true });

document.addEventListener('touchend', (e) => {
  if (!swipe) return;
  const t = e.changedTouches[0], dx = t.clientX - swipe.x, dy = t.clientY - swipe.y;
  const fast = Date.now() - swipe.time < 700;
  swipe = null;
  if (!fast || Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
  const next = dx < 0; // nach links gewischt = nächste Ansicht
  if (currentView === 'habits') {
    const want = next ? 'stats' : 'today';
    if (want !== habitsTab) { setHabitsTab(want); window.scrollTo(0, 0); }
  } else if (currentView === 'sleep' && sleepState.page !== 'notes') {
    const want = next ? 'stats' : 'night';
    if (want !== sleepState.tab) { sleepState.tab = want; renderSleep(); window.scrollTo(0, 0); }
  } else if (currentView === 'planner' && plannerState.tab !== 'secret') {
    const order = ['tasks', 'notes', 'shop'], at = order.indexOf(plannerState.tab);
    const want = order[Math.max(0, Math.min(order.length - 1, at + (next ? 1 : -1)))];
    if (want !== plannerState.tab) { setPlannerTab(want); window.scrollTo(0, 0); }
  } else if (currentView === 'gym' && gymState.page === 'home') {
    const want = next ? 'stats' : 'train';
    if (want !== gymState.tab) { gymState.tab = want; renderGym(); window.scrollTo(0, 0); }
  }
}, { passive: true });
