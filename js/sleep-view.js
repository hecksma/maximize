// ======================================================================
// Schlaf: Anzeige und Bedienung
// Teil von Maximize. Die Skripte laufen in der Reihenfolge, wie sie in index.html stehen
// und teilen sich dieselben Funktionen und Variablen.
// ======================================================================

const sleepEl = document.getElementById('sleepContent');

// ---- Hilfen ----

const fmtDur = (min) => {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h + ' h' + (m ? ' ' + pad(m) + ' min' : '');
};
const clockText = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
const dayShort = (dateStr) => parseDate(dateStr.slice(0, 10)).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
const dayLong = (dateStr) => parseDate(dateStr.slice(0, 10)).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
// Minuten seit Mittag des Vortags: so liegen 23:00 und 00:30 nebeneinander statt weit auseinander
const nightMin = (d) => (d.getHours() * 60 + d.getMinutes() - 720 + 1440) % 1440;
const fromNightMin = (v) => { const t = (Math.round(v) + 720) % 1440; return pad(Math.floor(t / 60)) + ':' + pad(t % 60); };
const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
const sd = (arr) => { const m = avg(arr); return Math.sqrt(avg(arr.map(x => (x - m) * (x - m)))); };
// Robuste Werte: Ausreißer (z. B. ein Mittagsschlaf oder eine Nacht, die ganz aus der Reihe fällt) verzerren sie kaum
const median = (arr) => { const a = arr.slice().sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
// Streuung als MAD (mittlere Abweichung vom Median), mit 1,4826 skaliert: entspricht bei normalen Daten der Standardabweichung
const robustSpread = (arr) => { const m = median(arr); return 1.4826 * median(arr.map(x => Math.abs(x - m))); };
// Einschlaf- und Aufstehzeit auf einer gemeinsamen Achse: Aufstehen = Einschlafen + Dauer (so landet 09:00 bis 12:30 nicht an zwei Enden)
const bedMin = (n) => nightMin(parseDT(n.bed));
const wakeMin = (n) => bedMin(n) + nightMinutes(n);

// Die nächste Weckzeit (Uhrzeit "HH:MM") nach dem Zeitpunkt from
function nextWake(timeStr, from) {
  const d = new Date(from);
  d.setHours(+timeStr.slice(0, 2), +timeStr.slice(3, 5), 0, 0);
  if (d.getTime() <= from + 60000) d.setDate(d.getDate() + 1);
  return d;
}

// Zeitpunkt des Vorweckers oder null. Läge er schon in der Vergangenheit, würde ihn die Uhr-App auf morgen stellen.
function preWakeAt(wakeMs, pre) {
  const at = wakeMs - pre * 60000;
  return pre && at > Date.now() + 60000 ? at : null;
}
function setPreAt(night) {
  const at = preWakeAt(night.wake, night.pre);
  if (at) night.preAt = at; else delete night.preAt;
}
// Nacht ohne Wecker: Nach so vielen Stunden fragt Maximize zum ersten Mal, nach „Noch nicht“ eine Stunde später wieder.
// Bewusst früher als das Schlafziel, denn die Frage ist stumm und soll auch nach einer kurzen Nacht schon da sein.
const ASK_FIRST = 5 * 3600e3, ASK_AGAIN = 3600e3;
const wakeQuestion = (night) => night.open ? 'Bist du schon wach?' : 'Um <b>' + night.time + '</b> aufgestanden?';
// Vorgabe im Feld „Wann bist du aufgewacht?“
const wakeGuess = (night) => night.open ? clockText(new Date()) : night.time;
// Eine Nacht geht höchstens über 24 Stunden, danach hilft Aufschieben nicht mehr
const canAskLater = (night) => !!night.open && Date.now() + ASK_AGAIN - night.bed < 24 * 3600e3;
function askLater() {
  sleepActive.wake = Date.now() + ASK_AGAIN;
  sleepActive.time = clockText(new Date(sleepActive.wake));
  saveSleepActive();
  sleepState.asked = false; sleepState.askEdit = false;
  if (window.MaximizeApp) window.MaximizeApp.askIfAwake(sleepActive.wake);
  renderSleep();
  showToast('Maximize fragt ab ' + sleepActive.time + ' wieder.', 4000);
}

const preTime = (night) => night.preAt ? clockText(new Date(night.preAt)) : '';

// Vorschlag für die Weckzeit: die zuletzt genutzte Zeit für den Wochentag, an dem du aufwachst
function defaultWakeTime() {
  const now = Date.now();
  const wd = weekdayIdx(nextWake(sleep.wakeByWeekday[weekdayIdx(new Date(now))] || '07:00', now));
  return sleep.wakeByWeekday[wd] || '07:00';
}

// ---- Speichern einer Nacht ----

// Notizen für die kommende Nacht. Sie bleiben nach dem Anhaken gespeichert (auch über Mitternacht)
// und wandern beim Aufwachen in die Nacht. Ist nichts passiert und die Nacht läuft nicht, verfallen sie nach 20 Stunden.
function getDraft() {
  const d = sleep.draft;
  if (!d || (!sleepActive && Date.now() - d.at > 20 * 3600e3)) sleep.draft = { at: Date.now(), tags: [], sick: [] };
  return sleep.draft;
}

// Warum sich die laufende Nacht mit dieser Aufstehzeit nicht speichern lässt ('' = passt).
// Die Grenzen sind dieselben wie bei der Prüfung in sanitizeSleep.
function nightLengthError(wakeMs) {
  const m = nightMinutes({ bed: fmtDT(new Date(sleepActive.bed)), wake: fmtDT(new Date(wakeMs)) });
  if (m < 0) return 'Die Aufwachzeit muss nach dem Einschlafen liegen.';
  if (m < 20) return 'Das ' + (m === 1 ? 'war nur 1 Minute' : 'waren nur ' + m + ' Minuten') + ' Schlaf. Gespeichert wird ab 20 Minuten.';
  if (m > 1440) return 'Das wären mehr als 24 Stunden Schlaf. Bitte wähle eine andere Zeit.';
  return '';
}
function discardNight() { sleepActive = null; saveSleepActive(); sleepState.askEdit = false; sleepState.asked = false; renderSleep(); }

function finishNight(wakeMs, how) {
  if (!sleepActive) return null;
  const dr = getDraft();
  const n = {
    id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    bed: fmtDT(new Date(sleepActive.bed)), wake: fmtDT(new Date(wakeMs)), rating: null, tags: dr.tags.slice(), sick: dr.sick.slice(), how
  };
  const clean = sanitizeSleep({ nights: [n], tags: sleep.tags, sickTags: sleep.sickTags });
  if (!clean.nights.length) return null;
  const before = JSON.stringify(sleep);
  sleep.nights.push(clean.nights[0]);
  sleep.nights.sort((a, b) => (a.bed < b.bed ? -1 : a.bed > b.bed ? 1 : 0));
  sleep.draft = null;
  if (!saveSleep()) { sleep = JSON.parse(before); return null; }
  sleepActive = null; saveSleepActive();
  sleepState.askEdit = false; sleepState.asked = false;
  return clean.nights[0];
}

// ---- Nacht messen (nur Android-App) ----
// Der Android-Teil hört über Nacht zu und merkt sich je Minute nur, wie viele Sekunden Bewegung zu hören war.
// Daraus wird „ruhig“ oder „unruhig“. Schlafphasen wie REM lassen sich so nicht zuverlässig erkennen.

const canMeasure = () => !!(window.MaximizeApp && window.MaximizeApp.canMeasure && window.MaximizeApp.canMeasure());
// Spätestes Ende, falls du morgens nicht antwortest: eine Stunde nach der Weckzeit, ohne Wecker nach 12 Stunden
const measureUntil = (night) => night.open ? night.bed + 12 * 3600e3 : night.wake + 3600e3;

// Startet die Messung, setzt sie nach einer Unterbrechung fort oder passt ihr Ende an eine neue Weckzeit an.
async function syncMeasure() {
  const night = sleepActive;
  if (!night || (night.sound !== 'on' && night.sound !== 'failed') || !canMeasure() || Date.now() >= measureUntil(night)) return;
  const state = await window.MaximizeApp.measure(night.bed, measureUntil(night));
  if (sleepActive !== night) return;
  const now = state === 'laeuft' ? 'on' : state === 'beendet' ? 'off' : 'failed';
  if (now === night.sound) return;
  night.sound = now;
  saveSleepActive();
  const el = document.getElementById('soundState');
  if (el) el.innerHTML = soundStateHtml();
}

// Holt die Kurve ab, sobald keine Nacht mehr läuft. Auch beim Start der App, falls sie morgens dabei beendet wurde.
// Gehört die Kurve zu keiner gespeicherten Nacht (abgebrochen oder verworfen), wird sie gelöscht.
async function collectSound() {
  if (sleepActive || !canMeasure()) return;
  const r = await window.MaximizeApp.endMeasure();
  if (!r || !r.start) return;
  const at = fmtDT(new Date(r.start)), n = sleep.nights.find(x => x.bed === at);
  if (n && !n.sound && SOUND_RE.test(r.curve)) {
    n.sound = { at, m: r.curve };
    if (!saveSleep()) { delete n.sound; return; } // Speicher voll: beim nächsten Start noch einmal versuchen
    if (currentView === 'sleep' && !document.getElementById('newTagInput')) renderSleep();
  }
  window.MaximizeApp.clearMeasure(r.start);
}

async function setMeasure(on) {
  if (on && !(await window.MaximizeApp.allowMeasure())) {
    showToast('Ohne Zugriff auf das Mikrofon geht das nicht. Du kannst ihn in den Android-Einstellungen unter Apps, Maximize, Berechtigungen erlauben.', 8000);
    return;
  }
  sleep.measure = on;
  saveSleep();
  if (currentView === 'sleep') renderSleep();
}

function measureHtml() {
  if (!canMeasure()) return '';
  const btn = (v, text) => '<button type="button" data-act="s-measure" data-v="' + v + '" aria-pressed="' + (sleep.measure === !!v) + '">' + text + '</button>';
  return '<div class="ne-label">Nacht messen <span>nur wenn du allein schläfst</span></div>'
    + '<div class="seg" role="group" aria-label="Nacht messen">' + btn(0, 'Aus') + btn(1, 'An') + '</div>'
    + (sleep.measure ? '<p class="hint" style="margin:8px 0 0;">Leg das Handy ans Ladekabel und neben das Kopfkissen. Der Ton wird nicht gespeichert.</p>' : '');
}

function soundStateHtml() {
  const s = sleepActive && sleepActive.sound;
  if (!s) return '';
  const text = s === 'on' ? 'Die Nacht wird gemessen. Lass das Handy am Ladekabel.' : s === 'off' ? 'Die Messung ist beendet.' : 'Die Messung konnte nicht starten. Der Wecker ist davon nicht betroffen.';
  return '<p class="hint" style="margin:16px 0 0;">' + text + '</p>'
    + (s === 'on' ? '<button type="button" class="tool-btn" data-act="s-measure-stop" style="margin-top:10px;">Messung beenden</button>' : '');
}

// Ab so vielen Sekunden Bewegung in 10 Minuten gilt der Abschnitt als unruhig. Vorläufiger Wert:
// Einmal umdrehen dauert meist nur ein paar Sekunden. Nach den ersten Wochen mit dem Gefühl am Morgen vergleichen.
const SOUND_BLOCK = 10, RESTLESS_SEC = 15;

// Abschnitte von 10 Minuten zwischen Einschlafen und Aufstehen: { from, sec } oder sec = null, wenn nicht gemessen
function soundBlocks(n) {
  const start = parseDT(n.sound.at).getTime(), bed = parseDT(n.bed).getTime(), wake = parseDT(n.wake).getTime();
  const out = [];
  for (let t = bed; t + 5 * 60000 <= wake; t += SOUND_BLOCK * 60000) {
    let sec = 0, count = 0;
    for (let i = 0; i < SOUND_BLOCK; i++) {
      const at = t + i * 60000, c = at < wake ? n.sound.m[Math.round((at - start) / 60000)] : undefined;
      if (c !== undefined && c !== '-') { sec += parseInt(c, 36); count++; }
    }
    out.push({ from: new Date(t), to: new Date(Math.min(wake, t + SOUND_BLOCK * 60000)), sec: count >= 5 ? sec : null });
  }
  return out;
}

// Balken je 10 Minuten. Die unsichtbaren Punkte darüber machen das Antippen möglich (siehe selectChartPoint).
function soundHtml(n) {
  if (!n.sound) return '';
  const blocks = soundBlocks(n), got = blocks.filter(b => b.sec !== null);
  const head = '<div class="ne-label">Ruhe in der Nacht';
  if (got.length < 3) return head + '</div><p class="hint" style="margin:0;">Es wurde zu wenig gemessen.</p>';
  const calm = got.filter(b => b.sec < RESTLESS_SEC).length;
  const W = chartWidth() - 36, H = 92, T = 6, B = 20, cap = 60, step = W / blocks.length; // 36 = Innenabstand der Karte
  const base = H - B, h = (s) => Math.max(2, Math.min(cap, s) / cap * (base - T));
  const bars = blocks.map((b, i) => {
    if (b.sec === null) return '';
    const bh = h(b.sec), x = i * step, restless = b.sec >= RESTLESS_SEC;
    const tip = clockText(b.from) + ' – ' + clockText(b.to) + ' · ' + (restless ? 'unruhig' : 'ruhig') + ' · ' + b.sec + ' s Bewegung';
    return '<rect x="' + (x + step * 0.12).toFixed(1) + '" y="' + (base - bh).toFixed(1) + '" width="' + (step * 0.76).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="1" ' + (restless ? 'fill="var(--accent)"' : 'fill="var(--muted)" opacity="0.5"') + '/>'
      + '<circle cx="' + (x + step / 2).toFixed(1) + '" cy="' + (base - bh).toFixed(1) + '" r="0" fill="var(--accent)" data-tip="' + escapeHtml(tip) + '"/>';
  }).join('');
  // Volle Stunden als Beschriftung, so viele wie nebeneinander passen
  const bed = parseDT(n.bed).getTime(), span = blocks.length * SOUND_BLOCK * 60000, hours = [];
  const first = new Date(bed); first.setMinutes(0, 0, 0);
  for (let t = first.getTime() + 3600e3; t < bed + span; t += 3600e3) hours.push(t);
  const every = Math.max(1, Math.ceil(hours.length * 40 / W));
  const labels = hours.filter((t, i) => i % every === 0).map(t => {
    const x = (t - bed) / span * W;
    return x < 16 || x > W - 16 ? '' : '<text x="' + x.toFixed(1) + '" y="' + (H - 5) + '" fill="var(--muted)" font-size="11" text-anchor="middle">' + clockText(new Date(t)) + '</text>';
  }).join('');
  return head + ' <span>' + Math.round(100 * calm / got.length) + ' % ruhig</span></div>'
    + '<svg class="chart-svg sound-chart" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Bewegung in der Nacht. Antippen zeigt Werte.">'
    + '<line x1="0" y1="' + base + '" x2="' + W + '" y2="' + base + '" stroke="var(--line)"/>' + bars + labels + '</svg>'
    + '<p class="stats-note" style="margin:4px 2px 0;"><span class="leg" style="margin-left:0;background:var(--muted);opacity:0.5"></span> ruhig <span class="leg" style="background:var(--accent)"></span> unruhig' + (got.length < blocks.length ? ' · Lücken wurden nicht gemessen' : '') + '</p>';
}

// ---- Editor einer Nacht (Gefühl, Notizen, Zeiten) ----

// Notiz-Knöpfe und der eingeklappte Bereich "Krank?" (für eine Nacht oder für die kommende Nacht, nid = 'draft')
function notesChipsHtml(src, nid) {
  const chips = sleep.tags.map((t, i) => '<button type="button" class="chip" data-act="s-tag" data-id="' + nid + '" data-ti="' + i + '" aria-pressed="' + src.tags.includes(t) + '">' + escapeHtml(t) + '</button>').join('');
  const sickChips = sleep.sickTags.map((t, i) => '<button type="button" class="chip" data-act="s-sick" data-id="' + nid + '" data-ti="' + i + '" aria-pressed="' + src.sick.includes(t) + '">' + escapeHtml(t) + '</button>').join('');
  const newRow = (kind) => sleepState.newTagFor === nid && sleepState.newTagKind === kind
    ? '<div class="newtag-row"><input type="text" class="text-input" id="newTagInput" maxlength="24" placeholder="' + (kind === 'sick' ? 'z. B. Migräne …' : 'z. B. Sport, Reise …') + '" aria-label="Neue Notiz" /><button type="button" class="btn primary" data-act="s-addtag" data-id="' + nid + '">Hinzufügen</button></div>' : '';
  return '<div class="chips wrap">' + chips + '<button type="button" class="chip add" data-act="s-newtag" data-kind="tag" data-id="' + nid + '">+ Neu</button></div>'
    + newRow('tag')
    + '<details class="sick-box" data-sick="' + nid + '"' + (src.sick.length || sleepState.sickOpen === nid ? ' open' : '') + '><summary>Krank?' + (src.sick.length ? '<span class="sick-count">' + src.sick.length + '</span>' : '') + '</summary>'
    +   '<div class="chips wrap">' + sickChips + '<button type="button" class="chip add" data-act="s-newtag" data-kind="sick" data-id="' + nid + '">+ Neu</button></div>'
    +   newRow('sick')
    + '</details>';
}

// Eingeklappter Bereich für die kommende Nacht (auf der Seite "Gute Nacht" und während der Nacht)
function draftBoxHtml() {
  const d = getDraft();
  const count = d.tags.length + d.sick.length;
  return '<details class="draft-box" data-draft="1"' + (sleepState.draftOpen || sleepState.newTagFor === 'draft' ? ' open' : '') + '><summary>Was war heute?'
    + (count ? '<span class="sick-count">' + count + '</span>' : '<span class="draft-opt">optional</span>') + '</summary>'
    + notesChipsHtml(d, 'draft') + '</details>';
}

function nightEditorHtml(n) {
  const nid = escapeHtml(n.id);
  return '<div class="night-ed">'
    + '<div class="time-line"><span class="tl-text"><span><b>' + clockText(parseDT(n.bed)) + '</b> bis <b>' + clockText(parseDT(n.wake)) + '</b> Uhr</span><span class="tl-sub">' + fmtDur(nightMinutes(n)) + ' Schlaf</span></span>'
    +   '<button type="button" class="tool-btn" data-act="s-times" data-id="' + nid + '">Zeiten ändern</button></div>'
    + soundHtml(n)
    + '<div class="ne-label">Wie fühlst du dich? <span>1 = müde, 5 = fit</span></div>'
    + '<div class="chips wrap">' + [1, 2, 3, 4, 5].map(v => '<button type="button" class="chip" data-act="s-rate" data-id="' + nid + '" data-v="' + v + '" aria-pressed="' + (n.rating === v) + '">' + v + '</button>').join('') + '</div>'
    + '<div class="ne-label">Notizen zur Nacht <span>optional · lange drücken zum Bearbeiten</span></div>'
    + notesChipsHtml(n, nid)
    + '</div>';
}

function nightItemHtml(n) {
  const mins = nightMinutes(n), goalOk = mins >= sleep.goalMin;
  const bits = [clockText(parseDT(n.bed)) + ' – ' + clockText(parseDT(n.wake))];
  if (n.rating) bits.push('Gefühl ' + n.rating + '/5');
  if (n.tags.length) bits.push(n.tags.join(', '));
  if (n.sick.length) bits.push('krank: ' + n.sick.join(', '));
  return '<details class="stat-habit" data-nid="' + escapeHtml(n.id) + '"' + (sleepState.openId === n.id ? ' open' : '') + '>'
    + '<summary><span class="log-summary-text"><span class="log-title">' + dayShort(n.wake) + ' · ' + fmtDur(mins) + '</span>'
    + '<span class="log-sub">' + escapeHtml(bits.join(' · ')) + '</span></span><span class="chevron" aria-hidden="true"></span></summary>'
    + '<div class="sh-body">' + nightEditorHtml(n) + '</div></details>';
}

// ---- Startseite ----

function renderSleep() {
  updateSleepNav();
  if (sleepState.page === 'notes') { renderNotesPage(); return; }
  if (sleepState.tab === 'stats') { renderSleepStats(); return; }
  const sub = document.getElementById('sleepSubtitle');
  let html = '';
  const now = Date.now();
  const last = sleep.nights[sleep.nights.length - 1];
  if (sleepActive && now >= sleepActive.wake) {
    sub.textContent = 'Guten Morgen';
    html += wakeCardHtml();
  } else if (sleepActive) {
    sub.textContent = 'Gute Nacht';
    html += sleepingHtml();
  } else {
    sub.textContent = last ? 'Letzte Nacht: ' + fmtDur(nightMinutes(last)) : 'Noch keine Nächte.';
    html += goodNightHtml();
  }
  if (last && !(sleepActive && now >= sleepActive.wake) && parseDT(last.wake) > now - 36 * 3600e3) {
    html += '<div class="stats-title">Letzte Nacht</div><div class="night-card"><div class="night-card-head"><span class="log-title">' + dayShort(last.wake) + ' · ' + fmtDur(nightMinutes(last)) + '</span>'
      + '<span class="log-sub">' + clockText(parseDT(last.bed)) + ' – ' + clockText(parseDT(last.wake)) + '</span></div>' + nightEditorHtml(last) + '</div>';
  }
  const rest = sleep.nights.slice().reverse().filter(n => !(last && n.id === last.id && parseDT(last.wake) > now - 36 * 3600e3));
  html += '<div class="stats-title">Nächte</div>';
  html += rest.slice(0, sleepState.shown).map(nightItemHtml).join('') || '<p class="hint">Hier erscheinen deine Nächte.</p>';
  if (rest.length > sleepState.shown) html += '<div class="more-row"><button type="button" class="tool-btn" data-act="s-more">Mehr anzeigen (' + (rest.length - sleepState.shown) + ' weitere)</button></div>';
  html += '<div class="more-row"><button type="button" class="tool-btn" data-act="s-add">+ Nacht nachtragen</button></div>';
  sleepEl.innerHTML = html;
}

function planLineText(timeStr) {
  const w = nextWake(timeStr, Date.now());
  const mins = Math.round((w.getTime() - Date.now()) / 60000);
  const at = preWakeAt(w.getTime(), sleep.preMin);
  return dayLong(fmt(w)) + ' · bis dahin ' + fmtDur(mins)
    + (!sleep.preMin ? '' : at ? ' · Vorwecker um ' + clockText(new Date(at)) : ' · zu kurz für den Vorwecker');
}

// Vorwecker: feste Werte oder eine eigene Minutenzahl
function preWakeHtml() {
  const v = sleep.preMin, own = v > 0 && !PRE_CHOICES.includes(v), edit = sleepState.preEdit;
  const chip = (n, text) => '<button type="button" class="chip" data-act="s-pre" data-v="' + n + '" aria-pressed="' + (!edit && v === n) + '">' + text + '</button>';
  return '<div class="ne-label">Vorwecker <span>Minuten vor der Weckzeit</span></div>'
    + '<div class="chips wrap">' + chip(0, 'Aus') + PRE_CHOICES.map(n => chip(n, n)).join('')
    + '<button type="button" class="chip" data-act="s-pre-own" aria-pressed="' + (edit || own) + '">' + (own && !edit ? v : 'Eigene') + '</button></div>'
    + (edit ? '<div class="newtag-row"><input type="text" inputmode="numeric" class="text-input" id="preInput" maxlength="3" value="' + (own ? v : '') + '" placeholder="1 bis ' + PRE_MAX + '" aria-label="Minuten vor der Weckzeit" />'
      + '<button type="button" class="btn primary" data-act="s-pre-save">Fertig</button></div><p class="status error" id="preMsg" role="alert"></p>' : '');
}
function setPreMin(n) { sleep.preMin = n; sleepState.preEdit = false; saveSleep(); renderSleep(); }
function savePreInput() {
  const t = document.getElementById('preInput').value.trim(), n = Number(t);
  if (/^\d+$/.test(t) && n >= 1 && n <= PRE_MAX) setPreMin(n);
  else document.getElementById('preMsg').textContent = 'Bitte gib 1 bis ' + PRE_MAX + ' Minuten ein.';
}

function goodNightHtml() {
  const time = sleepState.draftWake || defaultWakeTime();
  const base = Date.now() + 15 * 60000; // etwa 15 Minuten zum Einschlafen
  const chips = [4, 5, 6].map(c => {
    const t = new Date(Math.ceil((base + c * 90 * 60000) / 300000) * 300000);
    return '<button type="button" class="chip" data-act="s-cycle" data-time="' + clockText(t) + '">' + clockText(t) + ' <small>' + c + ' Zyklen</small></button>';
  }).join('');
  const off = sleepState.noAlarm;
  const mode = (v, text) => '<button type="button" data-act="s-mode" data-v="' + v + '" aria-pressed="' + (off === !!v) + '">' + text + '</button>';
  return '<div class="stats-title" style="margin-top:20px;">Gute Nacht</div>'
    + '<div class="night-card"><div class="seg wake-mode" role="group" aria-label="Wecker">' + mode(0, 'Mit Wecker') + mode(1, 'Ohne Wecker') + '</div>'
    + (off ? '<p class="hint" style="margin:0 0 12px;">Es klingelt nichts. Ab ' + clockText(new Date(Date.now() + ASK_FIRST)) + ' fragt Maximize, ob du schon wach bist.</p>'
      : '<label class="ne-label" for="sleepWake">Wecken um</label>'
    + '<input type="text" readonly id="sleepWake" class="time-input tp" data-tp="time" data-title="Wecken um" value="' + time + '" aria-label="Weckzeit" />'
    + '<p class="hint" id="sleepPlan" style="margin:8px 0 12px;">' + planLineText(time) + '</p>'
    + '<div class="ne-label">Vorschlag nach Schlafzyklen <span>etwa 90 Minuten pro Zyklus</span></div>'
    + '<div class="chips wrap">' + chips + '</div>'
    + preWakeHtml())
    + measureHtml()
    + draftBoxHtml()
    + '<div class="start-row" style="margin-top:16px;"><button type="button" class="btn primary" data-act="s-start">Gute Nacht</button></div></div>';
}

function sleepingHtml() {
  const a = sleepActive;
  if (a.open) return '<div class="stats-title" style="margin-top:20px;">Gute Nacht</div>'
    + '<div class="night-card sleeping"><div class="big-time">' + clockText(new Date(a.bed)) + '</div>'
    + '<p class="hint" id="sleepLeft" style="margin:0 0 12px;">' + sleepLeftText() + '</p>'
    + '<div id="soundState">' + soundStateHtml() + '</div>'
    + draftBoxHtml()
    + '<div class="end-row"><button type="button" class="btn danger" data-act="s-cancel">Abbrechen</button>'
    + '<button type="button" class="btn" data-act="s-up">Jetzt aufgestanden</button></div></div>';
  return '<div class="stats-title" style="margin-top:20px;">Gute Nacht</div>'
    + '<div class="night-card sleeping"><div class="big-time" id="sleepBig">' + a.time + '</div>'
    + '<p class="hint" id="sleepLeft" style="margin:0 0 12px;">' + sleepLeftText() + '</p>'
    + '<label class="ne-label" for="sleepWake2">Weckzeit ändern</label>'
    + '<input type="text" readonly id="sleepWake2" class="time-input tp" data-tp="time" data-title="Wecken um" value="' + a.time + '" aria-label="Weckzeit" />'
    + '<div id="alarmHint">' + alarmHintHtml() + '</div>'
    + '<div id="soundState">' + soundStateHtml() + '</div>'
    + draftBoxHtml()
    + (a.preAt && Date.now() >= a.preAt ? '<button type="button" class="btn pre-up" data-act="s-up-pre">Um ' + preTime(a) + ' aufgestanden</button>' : '')
    + '<div class="end-row"><button type="button" class="btn danger" data-act="s-cancel">Abbrechen</button>'
    + '<button type="button" class="btn" data-act="s-up">Jetzt aufgestanden</button></div></div>';
}
// Hinweis zum Wecker. In der Android-App stellt die App ihn selbst, im Browser geht das nicht.
function alarmHintHtml() {
  const a = sleepActive, ok = (a.alarms || []).slice(-1)[0] === a.time;
  const pre = preTime(a), preOk = !!pre && (a.preAlarms || []).slice(-1)[0] === pre;
  const sent = (a.preAlarms || []).concat(a.alarms || []);
  const old = sent.filter((t, i) => t !== a.time && t !== pre && sent.indexOf(t) === i);
  let html = '<p class="hint" style="margin:16px 0 0;">' + (ok && preOk
    ? 'Die Wecker für <b>' + pre + '</b> und <b>' + a.time + '</b> sind an die Uhr-App übergeben.'
    : !ok && pre && !preOk ? 'Vergiss nicht, die Wecker in der Uhr-App auf <b>' + pre + '</b> und <b>' + a.time + '</b> zu stellen.'
    : ok ? 'Der Wecker für <b>' + a.time + '</b> ist an die Uhr-App übergeben.'
    : 'Vergiss nicht, den Wecker in der Uhr-App auf <b>' + a.time + '</b> zu stellen.') + '</p>';
  if (ok && pre && !preOk) html += '<p class="hint" style="margin:6px 0 0;">' + (preSending === a
    ? 'Der Vorwecker für <b>' + pre + '</b> folgt gleich.' : 'Stelle den Vorwecker dort bitte selbst auf <b>' + pre + '</b>.') + '</p>';
  // Android lässt Apps fremde Wecker nicht zuverlässig löschen, das bleibt Handarbeit
  if (old.length) html += '<p class="hint" style="margin:6px 0 0;">Schalte dort ' + (old.length > 1 ? 'die' : 'den') + ' alten Wecker für <b>' + old.join(', ') + '</b> aus.</p>';
  if (window.MaximizeApp) html += '<button type="button" class="tool-btn" data-act="s-alarms" style="margin-top:10px;">Wecker in der Uhr-App ansehen</button>';
  return html;
}
// Übergibt die aktuelle Weckzeit an die Uhr-App (nur Android-App). Die eigentliche Weckzeit geht zuerst hin,
// damit sie auch dann steht, wenn beim Vorwecker etwas dazwischenkommt.
let preSending = null; // Nacht, deren Vorwecker gerade noch unterwegs ist
async function sendAlarm() {
  const night = sleepActive;
  if (!window.MaximizeApp || !night) return;
  const time = night.time, wake = night.wake, pre = preTime(night);
  const showHint = () => { const el = document.getElementById('alarmHint'); if (el) el.innerHTML = alarmHintHtml(); };
  const ok = await window.MaximizeApp.setAlarm(time);
  if (sleepActive !== night) return; // Nacht wurde inzwischen beendet
  if (ok) { night.alarms = (night.alarms || []).filter(t => t !== time).concat(time); saveSleepActive(); }
  if (night.wake !== wake) return; // Weckzeit inzwischen geändert, der neue Aufruf macht weiter
  const sendPre = ok && !!pre && (night.preAlarms || []).slice(-1)[0] !== pre;
  preSending = sendPre ? night : null;
  showHint();
  // Erst nach dem Wecker, damit die Frage nach der Erlaubnis ihn nicht aufhält
  await window.MaximizeApp.askAtWake(wake, time, pre);
  if (!sendPre) return;
  await window.MaximizeApp.whenInFront();
  if (sleepActive !== night || night.wake !== wake) return;
  const preOk = night.preAt > Date.now() + 60000 && await window.MaximizeApp.setAlarm(pre, 'Maximize Vorwecker');
  if (sleepActive !== night) return;
  if (preOk) { night.preAlarms = (night.preAlarms || []).filter(t => t !== pre).concat(pre); saveSleepActive(); }
  if (night.wake !== wake) return;
  preSending = null;
  showHint();
}
// Endet die Nacht vor der Weckzeit, klingelt der Wecker trotzdem noch
function alarmStillOn(night) {
  if (!night || !night.alarms || !night.alarms.length || Date.now() >= night.wake) return '';
  const preOn = night.preAt > Date.now() && (night.preAlarms || []).includes(preTime(night));
  return preOn ? 'Die Wecker für ' + preTime(night) + ' und ' + night.time + ' in der Uhr-App sind noch an. Schalte sie dort aus.'
    : 'Der Wecker für ' + night.time + ' in der Uhr-App ist noch an. Schalte ihn dort aus.';
}
function sleepLeftText() {
  const a = sleepActive, now = Date.now();
  if (a.open) return 'Eingeschlafen, ohne Wecker · ab ' + a.time + ' fragt Maximize, ob du wach bist';
  return 'Eingeschlafen um ' + clockText(new Date(a.bed)) + ' · noch ' + fmtDur(Math.max(0, Math.round((a.wake - now) / 60000))) + ' bis zum Wecken';
}

function wakeCardHtml() {
  const a = sleepActive;
  const edit = sleepState.askEdit;
  const early = a.preAt && !edit ? '<button type="button" class="btn pre-up" data-act="s-wake-pre">Schon um ' + preTime(a) + '</button>' : '';
  const later = canAskLater(a) && !edit ? '<button type="button" class="btn pre-up" data-act="s-wake-later">Noch nicht</button>' : '';
  return '<div class="stats-title" style="margin-top:20px;">Guten Morgen</div>'
    + '<div class="night-card"><p style="margin:0 0 12px;font-size:16px;">' + wakeQuestion(a) + '</p>' + early + later
    + (edit ? '<label class="ne-label" for="wakeTimeInline">Wann bist du aufgewacht?</label><input type="text" readonly id="wakeTimeInline" class="time-input tp" data-tp="time" data-title="Aufgewacht um" value="' + wakeGuess(a) + '" aria-label="Aufwachzeit" /><p class="status error" id="wakeMsgInline" role="alert"></p>'
        + '<div class="end-row"><button type="button" class="btn danger" data-act="s-wake-discard">Verwerfen</button><button type="button" class="btn" data-act="s-wake-now">Jetzt</button><button type="button" class="btn primary" data-act="s-wake-save">Speichern</button></div>'
      : '<div class="end-row" style="margin-top:6px;"><button type="button" class="btn" data-act="s-wake-no">' + (a.open ? 'Andere Zeit' : 'Nein, andere Zeit') + '</button><button type="button" class="btn primary" data-act="s-wake-yes">' + (a.open ? 'Ja, jetzt' : 'Ja') + '</button></div>')
    + '</div>';
}

function updateSleepNav() {
  const nb = document.getElementById('notesBtn');
  nb.hidden = currentView !== 'sleep';
  nb.setAttribute('aria-pressed', String(sleepState.page === 'notes'));
  document.getElementById('sleepTabs').hidden = sleepState.page === 'notes';
  const tabs = document.getElementById('sleepTabs');
  tabs.querySelectorAll('button').forEach(t => t.setAttribute('aria-pressed', String(t.dataset.stab === sleepState.tab)));
}

// ---- Fragen am Morgen (Fenster) ----

const wakeSheet = document.getElementById('wakeSheet');

function maybeAskWake() {
  if (!sleepActive || Date.now() < sleepActive.wake || sleepState.asked || wakeSheet.open) return;
  if (document.querySelector('dialog[open]')) return;
  openWakeSheet(false);
}
// edit = gleich die Auswahl einer anderen Zeit zeigen
function openWakeSheet(edit) {
  sleepState.asked = true;
  sleepState.askEdit = false;
  document.getElementById('wakeText').innerHTML = wakeQuestion(sleepActive);
  showWakeEdit(edit);
  document.getElementById('wakeTime').value = wakeGuess(sleepActive);
  document.getElementById('wakeMsg').textContent = '';
  if (!wakeSheet.open) wakeSheet.showModal();
}
function showWakeEdit(edit) {
  document.getElementById('wakeEdit').hidden = !edit;
  document.getElementById('wakeNow').hidden = !edit;
  document.getElementById('wakeDiscard').hidden = !edit;
  document.getElementById('wakeNo').hidden = edit;
  const early = document.getElementById('wakeEarly');
  early.hidden = edit || !sleepActive || !sleepActive.preAt;
  if (!early.hidden) early.textContent = 'Schon um ' + preTime(sleepActive);
  const open = !!sleepActive && !!sleepActive.open;
  document.getElementById('wakeLater').hidden = edit || !sleepActive || !canAskLater(sleepActive);
  document.getElementById('wakeNo').textContent = open ? 'Andere Zeit' : 'Nein, andere Zeit';
  document.getElementById('wakeYes').textContent = edit ? 'Speichern' : open ? 'Ja, jetzt' : 'Ja';
}
// Antwort aus der Benachrichtigung (nur Android-App). Eine alte Benachrichtigung darf keine neue Nacht beenden.
function answerWakeNotice(wake, action) {
  if (!sleepActive || sleepActive.wake !== wake || Date.now() < wake) return;
  if (action === 'later' && canAskLater(sleepActive)) { askLater(); if (wakeSheet.open) wakeSheet.close(); return; }
  if (action === 'yes' || (action === 'early' && sleepActive.preAt)) {
    const msg = saveWake(action === 'early' ? preTime(sleepActive) : null);
    if (msg) { openWakeSheet(true); document.getElementById('wakeMsg').textContent = msg; }
    else if (wakeSheet.open) wakeSheet.close();
  } else openWakeSheet(action === 'other');
}

// Speichert mit der angegebenen Aufstehzeit (null = Weckzeit, ohne Wecker = jetzt). Gibt Fehlertext zurück oder ''.
function saveWake(timeStr, useNow) {
  const a = sleepActive;
  if (!a) return '';
  let wakeMs = a.wake, how = 'ok';
  if (useNow || (a.open && !timeStr)) {
    wakeMs = Date.now(); how = 'edit';
  } else if (a.open) {
    // Ohne Weckzeit gibt es keinen Bezugstag: Gemeint ist das erste Mal, dass es nach dem Einschlafen so spät war
    if (!TIME_RE.test(timeStr)) return 'Bitte gib eine Uhrzeit an.';
    wakeMs = nextWake(timeStr, a.bed).getTime(); how = 'edit';
    if (wakeMs > Date.now()) return 'Diese Zeit liegt nicht zwischen dem Einschlafen und jetzt.';
  } else if (timeStr && timeStr === preTime(a)) {
    wakeMs = a.preAt; how = 'edit'; // eigener Fall, weil der Vorwecker auch vor Mitternacht liegen kann
  } else if (timeStr && timeStr !== a.time) {
    if (!TIME_RE.test(timeStr)) return 'Bitte gib eine Uhrzeit an.';
    const d = new Date(a.wake);
    d.setHours(+timeStr.slice(0, 2), +timeStr.slice(3, 5), 0, 0);
    wakeMs = d.getTime(); how = 'edit';
  }
  const bad = nightLengthError(wakeMs);
  if (bad) return bad;
  const n = finishNight(wakeMs, how);
  if (!n) return 'Das Speichern hat nicht geklappt (Speicher voll?).';
  sleepState.openId = null;
  showToast('<b>Nacht gespeichert</b><br />' + fmtDur(nightMinutes(n)) + ' Schlaf (' + clockText(parseDT(n.bed)) + ' – ' + clockText(parseDT(n.wake)) + ')<br /><span class="toast-sub">Gefühl und Notizen kannst du unter „Schlaf“ ergänzen.</span>', 5000);
  renderSleep();
  return '';
}

document.getElementById('wakeYes').addEventListener('click', () => {
  const editing = !document.getElementById('wakeEdit').hidden;
  const msg = saveWake(editing ? document.getElementById('wakeTime').value : null);
  if (msg) { showWakeEdit(true); document.getElementById('wakeMsg').textContent = msg; } else wakeSheet.close();
});
document.getElementById('wakeDiscard').addEventListener('click', (e) => { if (twoStep(e.currentTarget, 'Wirklich verwerfen?')) { discardNight(); wakeSheet.close(); } });
document.getElementById('wakeNow').addEventListener('click', () => {
  const msg = saveWake(null, true);
  if (msg) document.getElementById('wakeMsg').textContent = msg; else wakeSheet.close();
});
document.getElementById('wakeEarly').addEventListener('click', () => {
  const msg = saveWake(preTime(sleepActive));
  if (msg) { showWakeEdit(true); document.getElementById('wakeMsg').textContent = msg; } else wakeSheet.close();
});
document.getElementById('wakeLater').addEventListener('click', () => { askLater(); wakeSheet.close(); });
document.getElementById('wakeNo').addEventListener('click', () => {
  showWakeEdit(true);
});

// ---- Bedienung auf der Seite ----

sleepEl.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  const night = b.dataset.id === 'draft' ? getDraft() : b.dataset.id ? sleep.nights.find(n => n.id === b.dataset.id) : null;
  if (night && night === sleep.draft) night.at = Date.now();
  if (act === 's-cycle') {
    const inp = document.getElementById('sleepWake');
    inp.value = b.dataset.time; sleepState.draftWake = b.dataset.time;
    document.getElementById('sleepPlan').textContent = planLineText(b.dataset.time);
  }
  else if (act === 's-pre') setPreMin(Number(b.dataset.v));
  else if (act === 's-pre-own') { sleepState.preEdit = true; renderSleep(); document.getElementById('preInput').focus(); }
  else if (act === 's-pre-save') savePreInput();
  else if (act === 's-measure') setMeasure(b.dataset.v === '1');
  else if (act === 's-measure-stop') {
    sleepActive.sound = 'off'; saveSleepActive(); renderSleep();
    window.MaximizeApp.endMeasure(); // die Kurve bis hierhin bleibt liegen und kommt morgens zur Nacht
  }
  else if (act === 's-mode') { sleepState.noAlarm = b.dataset.v === '1'; sleepState.preEdit = false; renderSleep(); }
  else if (act === 's-wake-later') askLater();
  else if (act === 's-start' && sleepState.noAlarm) {
    const now = Date.now(), ask = now + ASK_FIRST;
    sleepActive = { bed: now, wake: ask, time: clockText(new Date(ask)), open: true };
    if (sleep.measure && canMeasure()) sleepActive.sound = 'on';
    saveSleepActive();
    // Gilt nur für diese Nacht, damit am nächsten Abend nicht unbemerkt der Wecker fehlt
    sleepState.noAlarm = false; sleepState.asked = false; sleepState.askEdit = false;
    renderSleep(); window.scrollTo(0, 0);
    syncMeasure();
    if (window.MaximizeApp) window.MaximizeApp.askIfAwake(ask);
  }
  else if (act === 's-start') {
    if (sleepState.preEdit) { savePreInput(); if (sleepState.preEdit) return; } // eine eingetippte Zahl nicht verlieren
    const time = (document.getElementById('sleepWake').value || '').slice(0, 5);
    if (!TIME_RE.test(time)) return;
    const now = Date.now(), wake = nextWake(time, now);
    sleepActive = { bed: now, wake: wake.getTime(), time };
    if (sleep.measure && canMeasure()) sleepActive.sound = 'on';
    if (sleep.preMin) { sleepActive.pre = sleep.preMin; setPreAt(sleepActive); }
    sleep.wakeByWeekday[weekdayIdx(wake)] = time;
    saveSleep(); saveSleepActive();
    sleepState.draftWake = null; sleepState.asked = false; sleepState.askEdit = false;
    renderSleep(); window.scrollTo(0, 0);
    // Zuerst die Messung: Android erlaubt das Mikrofon nur, solange Maximize vorne ist, und gleich legt sich die Uhr-App davor.
    // Der Wecker wartet darauf höchstens 3 Sekunden.
    if (sleepActive.sound) Promise.race([syncMeasure(), new Promise(r => setTimeout(r, 3000))]).catch(() => {}).then(sendAlarm);
    else sendAlarm();
  }
  else if (act === 's-alarms') window.MaximizeApp.showAlarms().then(ok => { if (!ok) showToast('Die Uhr-App ließ sich nicht öffnen.', 4000); });
  else if (act === 's-cancel') { if (twoStep(b, 'Wirklich abbrechen?')) { const on = alarmStillOn(sleepActive); sleepActive = null; saveSleepActive(); renderSleep(); if (on) showToast(on, 8000); } }
  else if (act === 's-up' || act === 's-up-pre') { const up = act === 's-up' ? Date.now() : sleepActive.preAt, bad = nightLengthError(up); if (bad) { showToast(bad, 5000); return; } const on = alarmStillOn(sleepActive), n = finishNight(up, 'edit'); if (n) { showToast('<b>Nacht gespeichert</b><br />' + fmtDur(nightMinutes(n)) + ' Schlaf' + (on ? '<br />' + on : ''), on ? 8000 : 4000); renderSleep(); } }
  else if (act === 's-wake-yes' || act === 's-wake-pre') { const m = saveWake(act === 's-wake-pre' ? preTime(sleepActive) : null); if (m) { sleepState.askEdit = true; renderSleep(); document.getElementById('wakeMsgInline').textContent = m; } }
  else if (act === 's-wake-discard') { if (twoStep(b, 'Wirklich verwerfen?')) discardNight(); }
  else if (act === 's-wake-no') { sleepState.askEdit = true; renderSleep(); }
  else if (act === 's-wake-now') { const m = saveWake(null, true); if (m) document.getElementById('wakeMsgInline').textContent = m; }
  else if (act === 's-wake-save') { const m = saveWake(document.getElementById('wakeTimeInline').value); if (m) document.getElementById('wakeMsgInline').textContent = m; }
  else if (act === 's-rate' && night) { const v = Number(b.dataset.v); night.rating = night.rating === v ? null : v; saveSleep(); renderSleep(); }
  else if (act === 's-tag' && night) {
    const t = sleep.tags[Number(b.dataset.ti)];
    if (t) { night.tags = night.tags.includes(t) ? night.tags.filter(x => x !== t) : night.tags.concat(t); saveSleep(); renderSleep(); }
  }
  else if (act === 's-sick' && night) {
    const t = sleep.sickTags[Number(b.dataset.ti)];
    if (t) { night.sick = night.sick.includes(t) ? night.sick.filter(x => x !== t) : night.sick.concat(t); sleepState.sickOpen = b.dataset.id; saveSleep(); renderSleep(); }
  }
  else if (act === 's-newtag') {
    const kind = b.dataset.kind === 'sick' ? 'sick' : 'tag';
    const same = sleepState.newTagFor === b.dataset.id && sleepState.newTagKind === kind;
    sleepState.newTagFor = same ? null : b.dataset.id; sleepState.newTagKind = kind;
    if (kind === 'sick') sleepState.sickOpen = b.dataset.id;
    renderSleep(); const i = document.getElementById('newTagInput'); if (i) i.focus(); }
  else if (act === 's-addtag' && night) addTag(night);
  else if (act === 's-times' && night) openNightSheet(night.id);
  else if (act === 's-add') openNightSheet(null);
  else if (act === 's-more') { sleepState.shown += 14; renderSleep(); }
  else if (act === 's-month') shiftSleepMonth(Number(b.dataset.dir));
  else if (act === 's-day') { sleepState.calSel = sleepState.calSel === b.dataset.date ? null : b.dataset.date; renderSleep(); }
});

function addTag(night) {
  const input = document.getElementById('newTagInput');
  const t = cleanTag(input ? input.value : '');
  if (!t) return;
  const isSick = sleepState.newTagKind === 'sick';
  const list = isSick ? sleep.sickTags : sleep.tags, own = isSick ? night.sick : night.tags;
  let existing = list.find(x => x.toLowerCase() === t.toLowerCase());
  if (!existing) { list.push(t); existing = t; }
  if (!own.includes(existing)) own.push(existing);
  sleepState.newTagFor = null;
  saveSleep(); renderSleep();
}

sleepEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'preInput') { e.preventDefault(); savePreInput(); }
  if (e.key === 'Enter' && e.target.id === 'newTagInput') {
    e.preventDefault();
    const night = sleep.nights.find(n => n.id === sleepState.newTagFor);
    if (night) addTag(night);
  }
});

// Zeitfelder: Änderungen sofort übernehmen
sleepEl.addEventListener('input', (e) => {
  if (e.target.id === 'sleepWake' && TIME_RE.test(e.target.value)) {
    sleepState.draftWake = e.target.value;
    document.getElementById('sleepPlan').textContent = planLineText(e.target.value);
  }
});
sleepEl.addEventListener('change', (e) => {
  if (e.target.id === 'sleepWake2' && sleepActive && TIME_RE.test(e.target.value)) {
    const wake = nextWake(e.target.value, sleepActive.bed);
    // Die Weckzeit liegt immer nach dem Einschlafen, aber nicht vor jetzt
    const w = wake.getTime() > Date.now() ? wake : nextWake(e.target.value, Date.now());
    sleepActive.wake = w.getTime(); sleepActive.time = e.target.value;
    setPreAt(sleepActive); // der Vorwecker wandert mit
    saveSleepActive();
    document.getElementById('sleepBig').textContent = sleepActive.time;
    document.getElementById('alarmHint').innerHTML = alarmHintHtml();
    syncMeasure();
    if ((sleepActive.alarms || []).slice(-1)[0] !== sleepActive.time) sendAlarm();
    document.getElementById('sleepLeft').textContent = sleepLeftText();
  }
});
// Welche Nacht aufgeklappt ist, merken wir uns für das nächste Neuzeichnen
sleepEl.addEventListener('toggle', (e) => {
  const d = e.target;
  if (d.matches && d.matches('details[data-nid]')) {
    if (d.open) sleepState.openId = d.dataset.nid;
    else if (sleepState.openId === d.dataset.nid) sleepState.openId = null;
  }
  if (d.matches && d.matches('details[data-draft]')) sleepState.draftOpen = d.open;
  if (d.matches && d.matches('details[data-sick]')) {
    if (d.open) sleepState.sickOpen = d.dataset.sick;
    else if (sleepState.sickOpen === d.dataset.sick) sleepState.sickOpen = null;
  }
}, true);

document.getElementById('sleepTabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-stab]');
  if (!b) return;
  sleepState.tab = b.dataset.stab === 'stats' ? 'stats' : 'night';
  renderSleep(); window.scrollTo(0, 0);
});

// ---- Nacht nachtragen / Zeiten ändern ----

const nightSheet = document.getElementById('nightSheet');
let nightCtx = null;

function openNightSheet(id) {
  const n = id ? sleep.nights.find(x => x.id === id) : null;
  nightCtx = { id: n ? n.id : null };
  const y = addDays(new Date(), -1);
  document.getElementById('nightTitle').textContent = n ? 'Zeiten ändern' : 'Nacht nachtragen';
  document.getElementById('nightBed').value = n ? n.bed : fmt(y) + 'T23:00';
  document.getElementById('nightWake').value = n ? n.wake : todayStr() + 'T07:00';
  document.getElementById('nightMsg').textContent = '';
  const del = document.getElementById('nightDelete');
  disarm(del); del.hidden = !n;
  nightSheet.showModal();
}

document.getElementById('nightCancel').addEventListener('click', () => nightSheet.close());
document.getElementById('nightDelete').addEventListener('click', (e) => {
  if (!twoStep(e.currentTarget, 'Wirklich löschen?')) return;
  const before = JSON.stringify(sleep);
  sleep.nights = sleep.nights.filter(n => n.id !== nightCtx.id);
  if (!saveSleep()) { sleep = JSON.parse(before); return; }
  nightSheet.close(); renderSleep();
});
document.getElementById('nightForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const bed = document.getElementById('nightBed').value, wake = document.getElementById('nightWake').value, msg = document.getElementById('nightMsg');
  if (!DT_RE.test(bed) || !DT_RE.test(wake)) { msg.textContent = 'Bitte gib beide Zeiten an.'; return; }
  const mins = Math.round((parseDT(wake) - parseDT(bed)) / 60000);
  if (mins < 20 || mins > 1440) { msg.textContent = 'Die Aufwachzeit muss nach dem Einschlafen liegen (höchstens 24 Stunden).'; return; }
  if (sleep.nights.some(n => n.id !== nightCtx.id && n.bed === bed)) { msg.textContent = 'Für diese Einschlafzeit gibt es schon eine Nacht.'; return; }
  const before = JSON.stringify(sleep);
  if (nightCtx.id) { const n = sleep.nights.find(x => x.id === nightCtx.id); n.bed = bed; n.wake = wake; if (n.how === 'plan' || n.how === 'ok') n.how = 'edit'; }
  else sleep.nights.push({ id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), bed, wake, rating: null, tags: [], sick: [], how: 'manual' });
  sleep.nights.sort((a, b) => (a.bed < b.bed ? -1 : a.bed > b.bed ? 1 : 0));
  if (!saveSleep()) { sleep = JSON.parse(before); msg.textContent = 'Der Speicher ist voll.'; return; }
  nightSheet.close(); renderSleep();
});

// ---- Einstellungen: Schlafziel und Notizen ----

// Notizen und Symptome bearbeiten: eigene Seite im Schlaf-Bereich, die Einstellungen und das Gedrückthalten
// eines Knopfs bei einer Nacht. kind 'tag' = Notizen zur Nacht, 'sick' = Krankheits-Symptome
const TAG_KINDS = {
  tag:  { list: () => sleep.tags,     key: 'tags', max: 60, empty: 'Keine Notizen.',   placeholder: 'Neue Notiz',    word: 'Notiz' },
  sick: { list: () => sleep.sickTags, key: 'sick', max: 40, empty: 'Keine Symptome.', placeholder: 'Neues Symptom', word: 'Symptom' }
};

function tagEditorHtml(kind) {
  const K = TAG_KINDS[kind], list = K.list();
  return (list.length ? list.map((t, i) => {
    const used = sleep.nights.filter(n => n[K.key].includes(t)).length;
    return '<div class="tag-row"><input type="text" class="text-input" maxlength="24" value="' + escapeHtml(t) + '" data-kind="' + kind + '" data-i="' + i + '" aria-label="' + escapeHtml(t) + ' umbenennen" />'
      + (used ? '<span class="tag-used">' + used + '×</span>' : '')
      + '<button type="button" class="icon-btn small tag-del" data-kind="' + kind + '" data-i="' + i + '" aria-label="' + escapeHtml(t) + ' löschen">×</button></div>';
  }).join('') : '<p class="setting-desc">' + K.empty + '</p>')
    + '<div class="tag-row add"><input type="text" class="text-input" maxlength="24" data-kind="' + kind + '" data-new="1" placeholder="' + K.placeholder + '" aria-label="' + K.placeholder + '" />'
    + '<button type="button" class="btn" data-kind="' + kind + '" data-add="1">Hinzufügen</button></div>'
    + '<p class="status error" data-msg="' + kind + '" role="alert"></p>';
}
function renderTagEditor(kind) {
  document.querySelectorAll('.tag-editor[data-kind="' + kind + '"]').forEach(el => { el.innerHTML = tagEditorHtml(kind); });
}
function tagMsg(kind, text) { document.querySelectorAll('[data-msg="' + kind + '"]').forEach(m => { m.textContent = text; }); }
function refreshTagViews(kind) {
  renderTagEditor(kind);
  if (currentView === 'sleep') renderSleep();
}

// Benennt um (in der Auswahl und in allen gespeicherten Nächten). Gibt einen Fehlertext zurück oder ''.
function renameTag(kind, i, value) {
  const K = TAG_KINDS[kind], list = K.list(), old = list[i];
  const t = cleanTag(value);
  if (old === undefined || t === old) return '';
  if (!t) return 'Der Name darf nicht leer sein.';
  if (list.some((x, j) => j !== i && x.toLowerCase() === t.toLowerCase())) return '„' + t + '“ gibt es schon.';
  list[i] = t;
  sleep.nights.forEach(n => { n[K.key] = n[K.key].map(x => x === old ? t : x); });
  if (sleep.draft) sleep.draft[K.key] = sleep.draft[K.key].map(x => x === old ? t : x);
  saveSleep();
  return '';
}
function tagUseCount(kind, i) {
  const K = TAG_KINDS[kind], t = K.list()[i];
  return sleep.nights.filter(n => n[K.key].includes(t)).length;
}
function deleteTag(kind, i) {
  const K = TAG_KINDS[kind], list = K.list(), t = list[i];
  if (t === undefined) return;
  list.splice(i, 1);
  sleep.nights.forEach(n => { n[K.key] = n[K.key].filter(x => x !== t); });
  if (sleep.draft) sleep.draft[K.key] = sleep.draft[K.key].filter(x => x !== t);
  saveSleep();
}

function renderSleepSettings() {
  document.getElementById('sleepGoalValue').textContent = fmtDur(sleep.goalMin);
  renderTagEditor('tag'); renderTagEditor('sick');
}

// Eigene Seite (Knopf oben neben den Einstellungen)
function renderNotesPage() {
  document.getElementById('sleepSubtitle').textContent = 'Notizen und Symptome';
  sleepEl.innerHTML = '<p class="hint" style="margin-top:20px;">Zum Umbenennen auf den Namen tippen. Beim Umbenennen und Löschen ändern sich auch alle gespeicherten Nächte.</p>'
    + '<div class="stats-title">Notizen zur Nacht</div><div class="tag-editor" data-kind="tag">' + tagEditorHtml('tag') + '</div>'
    + '<div class="stats-title">Krankheits-Symptome</div><div class="tag-editor" data-kind="sick">' + tagEditorHtml('sick') + '</div>';
}
document.getElementById('notesBtn').addEventListener('click', () => {
  sleepState.page = sleepState.page === 'notes' ? 'main' : 'notes';
  renderSleep(); window.scrollTo(0, 0);
});

// Bedienung der Listen (gilt für Einstellungen und Seite): "change" bei Umbenennen, Enter, Knöpfe
document.addEventListener('change', (e) => {
  const inp = e.target.closest && e.target.closest('.tag-editor input[data-kind]');
  if (!inp || inp.dataset.new) return;
  const kind = inp.dataset.kind, msg = renameTag(kind, Number(inp.dataset.i), inp.value);
  refreshTagViews(kind);
  if (msg) tagMsg(kind, msg);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const inp = e.target.closest && e.target.closest('.tag-editor input[data-kind]');
  if (!inp) return;
  e.preventDefault();
  if (inp.dataset.new) inp.closest('.tag-editor').querySelector('button[data-add]').click(); else inp.blur();
});
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('.tag-editor button[data-kind]');
  if (!b) return;
  const kind = b.dataset.kind, K = TAG_KINDS[kind], list = K.list();
  if (b.dataset.add) {
    const inp = b.closest('.tag-editor').querySelector('input[data-new]');
    const t = cleanTag(inp.value);
    if (!t) return;
    if (list.some(x => x.toLowerCase() === t.toLowerCase())) { tagMsg(kind, '„' + t + '“ gibt es schon.'); return; }
    if (list.length >= K.max) { tagMsg(kind, 'Mehr als ' + K.max + ' sind nicht möglich.'); return; }
    list.push(t); saveSleep(); refreshTagViews(kind);
  } else if (b.classList.contains('tag-del')) {
    const i = Number(b.dataset.i);
    if (!twoStep(b, 'Wirklich löschen?')) return;
    deleteTag(kind, i); refreshTagViews(kind);
  }
});

// Lange auf einen Knopf bei einer Nacht drücken: Name ändern oder löschen
const tagSheet = document.getElementById('tagSheet');
const tagSheetInput = document.getElementById('tagSheetInput');
const tagSheetDelete = document.getElementById('tagSheetDelete');
let tagCtx = null, lp = null, lpFired = 0;

function openTagSheet(kind, i) {
  const K = TAG_KINDS[kind];
  if (K.list()[i] === undefined) return;
  tagCtx = { kind, i };
  document.getElementById('tagSheetTitle').textContent = K.word + ' bearbeiten';
  tagSheetInput.value = K.list()[i];
  document.getElementById('tagSheetMsg').textContent = '';
  disarm(tagSheetDelete);
  tagSheet.showModal();
}
sleepEl.addEventListener('pointerdown', (e) => {
  lpFired = 0; // neuer Druck: der Klick danach zählt wieder normal
  const c = e.target.closest('button[data-act="s-tag"], button[data-act="s-sick"]');
  if (!c || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const kind = c.dataset.act === 's-sick' ? 'sick' : 'tag', i = Number(c.dataset.ti);
  const x0 = e.clientX, y0 = e.clientY;
  clearTimeout(lp);
  lp = { x0, y0, timer: setTimeout(() => {
    lp = null; lpFired = Date.now();
    if (navigator.vibrate) { try { navigator.vibrate(15); } catch (err) { /* nicht kritisch */ } }
    openTagSheet(kind, i);
  }, 500) };
});
const lpCancel = () => { if (lp) { clearTimeout(lp.timer); lp = null; } };
sleepEl.addEventListener('pointerup', lpCancel);
sleepEl.addEventListener('pointercancel', lpCancel);
sleepEl.addEventListener('pointermove', (e) => { if (lp && Math.hypot(e.clientX - lp.x0, e.clientY - lp.y0) > 8) lpCancel(); });
sleepEl.addEventListener('contextmenu', (e) => { if (e.target.closest('button[data-act="s-tag"], button[data-act="s-sick"]')) e.preventDefault(); });
// Der Klick, der nach dem langen Drücken noch folgt, darf den Knopf nicht umschalten
sleepEl.addEventListener('click', (e) => {
  if (Date.now() - lpFired < 700) { e.stopImmediatePropagation(); e.preventDefault(); }
}, true);

document.getElementById('tagSheetCancel').addEventListener('click', () => tagSheet.close());
document.getElementById('tagSheetForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!tagCtx) return;
  const msg = renameTag(tagCtx.kind, tagCtx.i, tagSheetInput.value);
  if (msg) { document.getElementById('tagSheetMsg').textContent = msg; return; }
  tagSheet.close(); refreshTagViews(tagCtx.kind);
});
tagSheetDelete.addEventListener('click', () => {
  if (!tagCtx) return;
  const used = tagUseCount(tagCtx.kind, tagCtx.i);
  if (!twoStep(tagSheetDelete, used ? 'Aus ' + plural(used, 'Nacht', 'Nächten') + ' löschen?' : 'Wirklich löschen?')) return;
  deleteTag(tagCtx.kind, tagCtx.i);
  tagSheet.close(); refreshTagViews(tagCtx.kind);
});
document.getElementById('sleepGoalMinus').addEventListener('click', () => { sleep.goalMin = Math.max(240, sleep.goalMin - 15); saveSleep(); renderSleepSettings(); });
document.getElementById('sleepGoalPlus').addEventListener('click', () => { sleep.goalMin = Math.min(720, sleep.goalMin + 15); saveSleep(); renderSleepSettings(); });

// ---- Takt: Anzeige auffrischen, Weckzeit erkennen ----

function sleepTick() {
  if (!sleepActive) return;
  if (Date.now() >= sleepActive.wake) {
    if (!sleepState.asked) maybeAskWake();
    if (currentView === 'sleep' && sleepState.tab === 'night' && !wakeSheet.open && !sleepEl.querySelector('#wakeTimeInline')) renderSleep();
  } else {
    const el = document.getElementById('sleepLeft');
    if (el && currentView === 'sleep') el.textContent = sleepLeftText();
  }
}
setInterval(sleepTick, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { sleepState.asked = false; maybeAskWake(); if (currentView === 'sleep') renderSleep(); syncMeasure(); } });

// ======================================================================
// Schlaf: Statistik
// ======================================================================

// Die Nacht gehört zum Tag, an dem du aufgewacht bist
const nightDay = (n) => n.wake.slice(0, 10);
// Der Abend, an dem die Nacht begann (Einschlafen nach Mitternacht zählt zum Vortag)
function eveningOf(n) {
  const d = parseDT(n.bed);
  return fmt(d.getHours() < 12 ? addDays(d, -1) : d);
}

function shiftSleepMonth(dir) {
  const cur = todayStr().slice(0, 7);
  const [y, m] = (sleepState.calMonth || cur).split('-').map(Number);
  const d = new Date(y, m - 1 + dir, 1, 12);
  sleepState.calMonth = d.getFullYear() + '-' + pad(d.getMonth() + 1);
  sleepState.calSel = null;
  renderSleep();
}

function sleepCalendarHtml(byDay, today) {
  const cur = today.slice(0, 7);
  const firstKey = Object.keys(byDay).sort()[0];
  const firstMonth = firstKey ? firstKey.slice(0, 7) : cur;
  let ym = sleepState.calMonth || cur;
  if (ym > cur) ym = cur;
  if (ym < firstMonth) ym = firstMonth;
  sleepState.calMonth = ym;
  const [y, m] = ym.split('-').map(Number);
  const monthStart = new Date(y, m - 1, 1, 12), daysInMonth = new Date(y, m, 0).getDate();
  const label = monthStart.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  let cells = DAY_LABELS.map(l => '<span class="cal-wd">' + l + '</span>').join('');
  for (let i = 0; i < weekdayIdx(monthStart); i++) cells += '<span></span>';
  let count = 0;
  for (let n = 1; n <= daysInMonth; n++) {
    const key = fmt(new Date(y, m - 1, n, 12)), list = byDay[key];
    const cls = ['cal-day'];
    if (list) { count++; cls.push(Math.max.apply(null, list.map(nightMinutes)) >= sleep.goalMin ? 'trained' : 'partial'); }
    if (key === today) cls.push('today');
    if (key === sleepState.calSel) cls.push('sel');
    cells += '<button type="button" class="' + cls.join(' ') + '" data-act="s-day" data-date="' + key + '" aria-label="' + n + '. ' + label + (list ? ': ' + fmtDur(nightMinutes(list[0])) : ': keine Nacht') + '"' + (key > today ? ' disabled' : '') + '>' + n + '</button>';
  }
  let html = '<div class="cal-head">'
    + '<button type="button" class="cal-nav" data-act="s-month" data-dir="-1" aria-label="Vorheriger Monat"' + (ym <= firstMonth ? ' disabled' : '') + '>‹</button>'
    + '<span>' + label + ' · ' + count + (count === 1 ? ' Nacht' : ' Nächte') + '</span>'
    + '<button type="button" class="cal-nav" data-act="s-month" data-dir="1" aria-label="Nächster Monat"' + (ym >= cur ? ' disabled' : '') + '>›</button>'
    + '</div><div class="cal">' + cells + '</div>'
    + '<p class="stats-note" style="margin:8px 2px 0;"><span class="leg leg-ok"></span> Ziel erreicht <span class="leg leg-part"></span> darunter</p>';
  if (sleepState.calSel) {
    const list = byDay[sleepState.calSel] || [];
    html += '<div class="day-list">' + (list.length ? list.map(nightItemHtml).join('') : '<p class="hint">Am ' + longDate(sleepState.calSel) + ' gibt es keine Nacht.</p>') + '</div>';
  }
  return html;
}

// Balken: Schlafdauer der letzten 14 Nächte, mit Linie für das Ziel
function sleepBarsHtml(nights) {
  const max = Math.max(sleep.goalMin * 1.25, ...nights.map(nightMinutes));
  const goalPct = Math.round(100 * sleep.goalMin / max);
  return '<div class="chart sleep-chart" role="img" aria-label="Schlafdauer pro Nacht" style="--goal:' + goalPct + '%">' + nights.map(n => {
    const mins = nightMinutes(n), pct = Math.max(Math.round(100 * mins / max), 3);
    const tip = dayShort(n.wake) + ': ' + fmtDur(mins) + ' (' + clockText(parseDT(n.bed)) + ' – ' + clockText(parseDT(n.wake)) + ')';
    return '<div class="bar-col" data-tip="' + escapeHtml(tip) + '" tabindex="0" role="button" aria-label="' + escapeHtml(tip) + '">'
      + '<span class="bar-val">' + (Math.round(mins / 6) / 10).toString().replace('.', ',') + '</span>'
      + '<span class="bar-track"><span class="bar' + (mins >= sleep.goalMin ? '' : ' under') + '" style="height:' + pct + '%"></span></span>'
      + '<span class="bar-label">' + parseDT(n.wake).getDate() + '.</span></div>';
  }).join('') + '</div>';
}

// Linien: Einschlaf- und Aufstehzeit der letzten Nächte (zeigt die Regelmäßigkeit)
function rhythmSvg(nights) {
  const W = chartWidth(), H = 160, L = 42, R = 12, T = 12, B = 24, n = nights.length;
  const beds = nights.map(bedMin), wakes = nights.map(wakeMin);
  // Ausreißer: weit weg vom Median. Sie bestimmen die Achse nicht mit und werden am Rand als hohle Punkte gezeigt
  const out = (arr) => { const m = median(arr), th = Math.max(3 * robustSpread(arr), 150); return arr.map(v => Math.abs(v - m) > th); };
  const bOut = n >= 5 ? out(beds) : beds.map(() => false), wOut = n >= 5 ? out(wakes) : wakes.map(() => false);
  const inl = beds.filter((v, i) => !bOut[i]).concat(wakes.filter((v, i) => !wOut[i]));
  const all = inl.length ? inl : beds.concat(wakes);
  let lo = Math.floor((Math.min.apply(null, all) - 20) / 60) * 60, hi = Math.ceil((Math.max.apply(null, all) + 20) / 60) * 60;
  if (hi - lo < 120) hi = lo + 120;
  const x = i => n === 1 ? (L + W - R) / 2 : L + i * (W - L - R) / (n - 1);
  const y = v => T + (Math.max(lo, Math.min(hi, v)) - lo) * (H - T - B) / (hi - lo);
  const step = (hi - lo) > 480 ? 180 : 120;
  let grid = '';
  for (let v = lo; v <= hi; v += step) grid += '<line x1="' + L + '" y1="' + y(v).toFixed(1) + '" x2="' + (W - R) + '" y2="' + y(v).toFixed(1) + '" stroke="var(--line)"/><text x="0" y="' + (y(v) + 3.5).toFixed(1) + '" fill="var(--muted)" font-size="11">' + fromNightMin(v) + '</text>';
  const line = (vals, isOut, color) => {
    // Linie nur zwischen aufeinanderfolgenden normalen Nächten
    let runs = [], cur = [];
    vals.forEach((v, i) => { if (isOut[i]) { if (cur.length) runs.push(cur); cur = []; } else cur.push(x(i).toFixed(1) + ',' + y(v).toFixed(1)); });
    if (cur.length) runs.push(cur);
    const lines = runs.filter(r => r.length > 1).map(r => '<polyline points="' + r.join(' ') + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>').join('');
    const dots = vals.map((v, i) => '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(v).toFixed(1) + '" r="3" ' + (isOut[i] ? 'fill="var(--bg)" stroke="' + color + '" stroke-width="1.6"' : 'fill="' + color + '"') + ' data-tip="' + escapeHtml(dayShort(nights[i].wake) + ' · ' + (color === 'var(--accent)' ? 'Einschlafen ' : 'Aufstehen ') + fromNightMin(v) + (isOut[i] ? ' (Ausreißer)' : '')) + '"/>').join('');
    return lines + dots;
  };
  const every = labelEvery(n, W - L - R, 28);
  const labels = nights.map((nt, i) => ((n - 1 - i) % every === 0) ? '<text x="' + x(i).toFixed(1) + '" y="' + (H - 6) + '" fill="var(--muted)" font-size="11" text-anchor="middle">' + parseDT(nt.wake).getDate() + '.</text>' : '').join('');
  const anyOut = bOut.concat(wOut).some(Boolean);
  return '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Einschlaf- und Aufstehzeiten. Antippen zeigt Werte.">' + grid + labels + line(beds, bOut, 'var(--accent)') + line(wakes, wOut, 'var(--done)') + '</svg>'
    + '<p class="stats-note" style="margin:4px 2px 0;"><span class="leg" style="background:var(--accent)"></span> Einschlafen <span class="leg" style="background:var(--done)"></span> Aufstehen' + (anyOut ? ' · hohle Punkte = Ausreißer, am Rand gezeigt' : '') + '</p>';
}

function renderSleepStats() {
  const sub = document.getElementById('sleepSubtitle');
  const nights = sleep.nights;
  if (!nights.length) {
    sub.textContent = 'Noch keine Nächte.';
    sleepEl.innerHTML = emptyHtml('Nach deiner ersten Nacht siehst du hier deine Zahlen.', 'night', 'Nacht nachtragen');
    return;
  }
  sub.textContent = nights.length + (nights.length === 1 ? ' Nacht' : ' Nächte') + ' erfasst';
  const today = todayStr();
  const byDay = {};
  nights.forEach(n => { (byDay[nightDay(n)] = byDay[nightDay(n)] || []).push(n); });
  const last7 = nights.slice(-7), last14 = nights.slice(-14);
  const cutoff30 = fmt(addDays(parseDate(today), -29));
  const last30 = nights.filter(n => nightDay(n) >= cutoff30);
  const avgDur = (list) => list.length ? Math.round(avg(list.map(nightMinutes))) : null;
  const debt = last7.reduce((a, n) => a + Math.max(0, sleep.goalMin - nightMinutes(n)), 0);
  const bedAvg = fromNightMin(median(last14.map(bedMin)));
  const wakeAvg = fromNightMin(median(last14.map(wakeMin)));
  const card = (v, l, s) => '<div class="stat-card"><div class="stat-value">' + v + '</div><div class="stat-label">' + l + '</div>' + (s ? '<div class="stat-sub">' + s + '</div>' : '') + '</div>';

  let html = '<div class="stats-title" style="margin-top:20px;">Kalender</div>' + sleepCalendarHtml(byDay, today)
    + '<div class="stats-title">Zahlen</div><div class="stat-grid">'
    + card(avgDur(last7) ? fmtDur(avgDur(last7)) : '–', 'Ø Schlaf, 7 Nächte', 'Ziel ' + fmtDur(sleep.goalMin))
    + card(avgDur(last30) ? fmtDur(avgDur(last30)) : '–', 'Ø Schlaf, 30 Tage', plural(last30.length, 'Nacht', 'Nächte'))
    + card(bedAvg, 'Typisch Einschlafen', last14.length === 1 ? 'erste Nacht' : 'Median, letzte ' + last14.length + ' Nächte')
    + card(wakeAvg, 'Typisch Aufstehen', last14.length === 1 ? 'erste Nacht' : 'Median, letzte ' + last14.length + ' Nächte')
    + card(debt ? fmtDur(debt) : '0 h', 'Schlafschuld, 7 Nächte', 'Summe unter dem Ziel')
    + card(last30.length ? Math.round(100 * last30.filter(n => nightMinutes(n) >= sleep.goalMin).length / last30.length) + ' %' : '–', 'Ziel erreicht', 'letzte 30 Tage')
    + '</div>'
    + '<div class="stats-title">Schlafdauer</div><p class="stats-note" style="margin:-6px 2px 8px;">Letzte ' + Math.min(14, nights.length) + ' Nächte. Die Linie ist dein Ziel.</p>' + sleepBarsHtml(last14);

  // Regelmäßigkeit
  if (last14.length >= 3) {
    const sdBed = Math.round(robustSpread(last14.map(bedMin))), sdWake = Math.round(robustSpread(last14.map(wakeMin)));
    const verdict = (m) => m <= 30 ? 'sehr regelmäßig' : m <= 60 ? 'ziemlich regelmäßig' : m <= 90 ? 'schwankend' : 'unregelmäßig';
    html += '<div class="stats-title">Regelmäßigkeit</div><div class="stat-grid">'
      + card('± ' + sdBed + ' min', 'Einschlafzeit', verdict(sdBed))
      + card('± ' + sdWake + ' min', 'Aufstehzeit', verdict(sdWake)) + '</div>'
      + '<p class="stats-note" style="margin:8px 2px 0;">Einzelne Ausreißer zählen kaum mit (Median statt Durchschnitt).</p>'
      + '<div style="margin-top:10px;">' + rhythmSvg(last14) + '</div>';
  }

  // Notizen: Wie wirken sie auf die Dauer?
  const noteDefs = sleep.tags.map(t => ({ t, has: n => n.tags.includes(t) }))
    .concat(sleep.sickTags.map(t => ({ t: 'Krank: ' + t, has: n => n.sick.includes(t) })))
    .concat([{ t: 'Krank (irgendein Symptom)', has: n => n.sick.length > 0 }]);
  const tagRows = noteDefs.map(def => {
    const w = nights.filter(def.has), wo = nights.filter(n => !def.has(n));
    if (w.length < 3 || wo.length < 3) return null;
    const rw = w.filter(n => n.rating), rwo = wo.filter(n => n.rating);
    return { t: def.t, n: w.length, a: avg(w.map(nightMinutes)), b: avg(wo.map(nightMinutes)), ra: rw.length >= 2 && rwo.length >= 2 ? avg(rw.map(n => n.rating)) : null, rb: rw.length >= 2 && rwo.length >= 2 ? avg(rwo.map(n => n.rating)) : null };
  }).filter(Boolean).sort((p, q) => Math.abs(q.a - q.b) - Math.abs(p.a - p.b));
  const tagUsed = noteDefs.filter(def => nights.some(def.has)).length;
  html += '<div class="stats-title">Notizen und Schlaf</div>';
  if (tagRows.length) {
    const sgn = (v) => (v > 0 ? '+' : v < 0 ? '−' : '');
    const col = (d, th) => d < -th ? 'var(--danger)' : d > th ? 'var(--done)' : 'var(--muted)';
    html += '<p class="stats-note" style="margin:-6px 2px 8px;">Ø in Nächten mit der Notiz. Darunter der Unterschied zu allen Nächten ohne sie. Gefühl ist deine Bewertung von 1 bis 5.</p>'
      + '<div class="nt-table"><div class="nt-head"><span>Notiz</span><span>Schlaf</span><span>Gefühl</span></div>'
      + tagRows.map(r => {
        const diff = Math.round(r.a - r.b);
        const feel = r.ra == null ? '<span class="nt-val">–</span><span class="nt-sub">zu wenig</span>'
          : '<span class="nt-val">' + nf.format(Math.round(r.ra * 10) / 10) + '</span><span class="nt-sub" style="color:' + col(r.ra - r.rb, 0.3) + '">' + sgn(Math.round((r.ra - r.rb) * 10)) + nf.format(Math.abs(Math.round((r.ra - r.rb) * 10) / 10)) + '</span>';
        return '<div class="nt-row"><span class="nt-name">' + escapeHtml(r.t) + '<span class="nt-sub">' + r.n + ' Nächte</span></span>'
          + '<span class="nt-cell"><span class="nt-val">' + fmtDur(Math.round(r.a)) + '</span><span class="nt-sub" style="color:' + col(diff, 10) + '">' + sgn(diff) + Math.abs(diff) + ' min</span></span>'
          + '<span class="nt-cell">' + feel + '</span></div>';
      }).join('') + '</div>';
  } else {
    html += '<p class="hint">' + (tagUsed ? 'Sobald eine Notiz in mindestens 3 Nächten (und 3 ohne sie) vorkommt, siehst du hier den Vergleich.' : 'Hake bei einer Nacht Notizen wie „Koffein“ an. Nach ein paar Nächten siehst du hier, was sich auf deinen Schlaf auswirkt.') + '</p>';
  }

  // Verbindung zum Gym
  html += gymLinkHtml(nights);
  sleepEl.innerHTML = html;
}

// Schlaf nach Trainingstagen (Gym) und Training nach kurzen Nächten
function gymLinkHtml(nights) {
  if (!gym.workouts.length) return '';
  const byDate = {};
  gym.workouts.forEach(w => { const d = w.date.slice(0, 10), h = +w.date.slice(11, 13); (byDate[d] = byDate[d] || []).push(h); });
  const groups = { late: [], early: [], none: [] };
  nights.forEach(n => {
    const hrs = byDate[eveningOf(n)];
    if (!hrs) groups.none.push(n); else if (Math.max.apply(null, hrs) >= 18) groups.late.push(n); else groups.early.push(n);
  });
  const rows = [['Nach Training ab 18 Uhr', groups.late], ['Nach Training früher am Tag', groups.early], ['Ohne Training an dem Tag', groups.none]].filter(r => r[1].length >= 2);
  if (rows.length < 2) return '';
  const rate = (list) => { const r = list.filter(n => n.rating); return r.length >= 2 ? ' · Gefühl Ø ' + nf.format(Math.round(avg(r.map(n => n.rating)) * 10) / 10) : ''; };
  return '<div class="stats-title">Schlaf und Gym</div><p class="stats-note" style="margin:-6px 2px 8px;">So schläfst du in der Nacht nach dem jeweiligen Tag.</p><div class="pr-list">'
    + rows.map(([label, list]) => '<div class="pr-row"><span class="pr-name">' + label + '<span class="pr-kind">' + list.length + ' Nächte' + rate(list) + '</span></span><span class="pr-val">' + fmtDur(Math.round(avg(list.map(nightMinutes)))) + '</span></div>').join('') + '</div>';
}
