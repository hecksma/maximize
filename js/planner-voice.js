// ======================================================================
// Planner: Aufgaben per Sprache oder als Liste eingeben
// Teil von Maximize. Ist die KI eingerichtet (planner-ki.js), wertet sie den Text aus. Sonst, und wenn sie nicht
// erreichbar ist, gelten die festen Regeln hier, ganz ohne Internet. Danach zeigt eine Vorschau alle erkannten
// Aufgaben zum Prüfen und Ändern.
// ======================================================================

const PV_WD = { montag: 0, dienstag: 1, mittwoch: 2, donnerstag: 3, freitag: 4, samstag: 5, sonnabend: 5, sonntag: 6 };
const PV_WDS = 'montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag';
const PV_NUMS = { ein: 1, eins: 1, eine: 1, einer: 1, zwei: 2, drei: 3, vier: 4, 'fünf': 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, 'zwölf': 12 };
const PV_NUMRE = '\\d{1,2}|' + Object.keys(PV_NUMS).join('|');
const PV_MONTHS = { januar: 1, februar: 2, 'märz': 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9, oktober: 10, november: 11, dezember: 12 };
const PV_MONRE = Object.keys(PV_MONTHS).join('|');
const PV_PARTS = { 'frühmorgens': '08:00', morgens: '08:00', 'früh': '08:00', vormittags: '10:00', mittags: '12:00', nachmittags: '15:00', abends: '19:00', abend: '19:00', vormittag: '10:00', mittag: '12:00', nachmittag: '15:00' };

// Wortgrenzen, die auch mit Umlauten klappen
const pvRe = (src, flags) => new RegExp('(?<![\\p{L}\\d])(?:' + src + ')(?![\\p{L}\\d])', flags || 'iu');
const pvNum = (s) => /^\d/.test(s) ? Number(s) : PV_NUMS[s.toLowerCase()];
const pv2 = (n) => String(n).padStart(2, '0');

const PV_WHEN = pvRe('heute|morgen|übermorgen|' + PV_WDS + '|uhr|\\d{1,2}:\\d{2}|\\d{1,2}\\.\\s*\\d{1,2}\\.|\\d{1,2}\\.\\s*(?:' + PV_MONRE + ')|um\\s+(?:' + PV_NUMRE + ')|halb\\s+(?:' + PV_NUMRE + ')|in\\s+(?:' + PV_NUMRE + ')\\s+(?:tag|tagen|stunde|stunden|minuten|woche|wochen)|nächste\\s+woche|nächste[rn]?\\s+woche|jeden?|jede[sn]?|täglich|wöchentlich|monatlich|abends|morgens|früh|mittags|nachmittags|vormittags|am\\s+wochenende');

// Nächstes Datum mit Wochentag wd (0 = Montag); gleicher Tag zählt nicht, außer inclusive
function pvNextWeekday(now, wd, inclusive) {
  const cur = weekdayIdx(now);
  let diff = (wd - cur + 7) % 7;
  if (diff === 0 && !inclusive) diff = 7;
  return addDays(now, diff);
}

// Ein Satzstück auswerten -> { title, due, time, repeat, prio } (title '' wenn nur Zeitangaben)
function pvParseSeg(seg, now) {
  let s = ' ' + seg + ' ';
  let due = null, time = '', repeat = null, prio = 0, weekly = false, part = '', hourWord = false;
  const take = (re, fn) => { const m = s.match(re); if (!m) return false; s = s.replace(re, ' '); fn(m); return true; };
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);

  take(pvRe('wichtig|dringend'), () => { prio = 1; });

  // Wiederholung
  take(pvRe('jeden?\\s+(?:' + PV_WDS + ')(?:\\s*(?:,|und|\\+)\\s*(?:' + PV_WDS + '))*'), (m) => {
    const days = [...m[0].toLowerCase().matchAll(new RegExp(PV_WDS, 'g'))].map(x => PV_WD[x[0]]);
    repeat = { type: 'days', days: Array.from(new Set(days)).sort() };
  })
  || take(pvRe('jede[nrs]?\\s+tag|täglich'), () => { repeat = { type: 'daily', days: [] }; })
  || take(pvRe('jede[nrs]?\\s+woche|wöchentlich'), () => { weekly = true; })
  || take(pvRe('jede[nrs]?\\s+monat|monatlich'), () => { repeat = { type: 'monthly', days: [] }; });

  // Uhrzeit
  const adj = (h, pm) => (pm && h < 12 ? h + 12 : h);
  const partRe = pvRe(Object.keys(PV_PARTS).join('|'));
  const pm = (() => { const m = seg.match(pvRe('abends?|nachmittags?|nachts')); return !!m; })();
  let h = null, mi = 0, guessPm = false;
  if (take(pvRe('viertel\\s+nach\\s+(' + PV_NUMRE + ')(?:\\s*uhr)?'), (m) => { h = pvNum(m[1]); mi = 15; guessPm = true; }));
  else if (take(pvRe('viertel\\s+vor\\s+(' + PV_NUMRE + ')(?:\\s*uhr)?'), (m) => { h = pvNum(m[1]) - 1; mi = 45; guessPm = true; }));
  else if (take(pvRe('halb\\s+(' + PV_NUMRE + ')(?:\\s*uhr)?'), (m) => { h = pvNum(m[1]) - 1; mi = 30; guessPm = true; }));
  else if (take(pvRe('(?:um|gegen|ab|bis)?\\s*(\\d{1,2}):(\\d{2})\\s*(?:uhr)?'), (m) => { h = Number(m[1]); mi = Number(m[2]); }));
  else if (take(pvRe('(?:um|gegen|ab|bis)?\\s*(\\d{1,2})\\.(\\d{2})\\s*uhr'), (m) => { h = Number(m[1]); mi = Number(m[2]); }));
  else if (take(pvRe('(?:um|gegen|ab|bis)?\\s*(' + PV_NUMRE + ')\\s*uhr(?:\\s*(\\d{2}))?'), (m) => { h = pvNum(m[1]); mi = m[2] ? Number(m[2]) : 0; }));
  else if (take(pvRe('in\\s+(?:einer\\s+halben\\s+stunde|(' + PV_NUMRE + ')\\s*(stunden?|std|minuten?|min))|in\\s+einer\\s+stunde'), (m) => {
    let mins = m[0].includes('halben') ? 30 : m[1] ? pvNum(m[1]) * (/^st/i.test(m[2]) ? 60 : 1) : 60;
    const t = new Date(now.getTime() + mins * 60000);
    due = fmt(t); h = t.getHours(); mi = t.getMinutes();
    hourWord = true;
  }));
  else if (take(pvRe('(?:um|gegen)\\s+(' + PV_NUMRE + ')(?!\\s*(?:\\.|:|\\d))'), (m) => { h = pvNum(m[1]); guessPm = true; }));
  take(partRe, (m) => { part = PV_PARTS[m[0].trim().toLowerCase()]; });
  if (h !== null && h >= 0 && h <= 24) {
    if (h === 24) h = 0;
    if (guessPm && !hourWord && !/morgens|früh|vormittags/i.test(seg)) { if (h >= 1 && h <= 6) h += 12; }
    if (pm && h >= 1 && h < 12) h += 12;
    time = pv2(h) + ':' + pv2(mi);
  } else if (part) time = part;

  // Datum
  if (!due) {
    if (take(pvRe('übermorgen'), () => { due = fmt(addDays(today, 2)); }));
    else if (take(pvRe('morgen'), () => { due = fmt(addDays(today, 1)); }));
    else if (take(pvRe('heute'), () => { due = fmt(today); }));
    else if (take(pvRe('in\\s+(' + PV_NUMRE + ')\\s+(tag|tagen|woche|wochen)'), (m) => { due = fmt(addDays(today, pvNum(m[1]) * (/^w/i.test(m[2]) ? 7 : 1))); }));
    else if (take(pvRe('in\\s+einer\\s+woche'), () => { due = fmt(addDays(today, 7)); }));
    else if (take(pvRe('(?:am\\s+)?nächste[rn]?\\s+woche'), () => { due = fmt(addDays(weekStart(today), 7)); }));
    else if (take(pvRe('(?:am\\s+)?wochenende'), () => { due = fmt(pvNextWeekday(today, 5, true)); }));
    else if (take(pvRe('(?:am\\s+)?(\\d{1,2})\\.\\s*(\\d{1,2})\\.(?:\\s*(\\d{4}|\\d{2}))?'), (m) => { due = pvDate(today, Number(m[1]), Number(m[2]), m[3]); }));
    else if (take(pvRe('(?:am\\s+)?(\\d{1,2})\\.\\s*(' + PV_MONRE + ')(?:\\s+(\\d{4}))?'), (m) => { due = pvDate(today, Number(m[1]), PV_MONTHS[m[2].toLowerCase()], m[3]); }));
    else if (take(pvRe('(?:(?:am|nächste[rn]?|kommende[rn]?|diese[rn]?)\\s+)?(' + PV_WDS + ')'), (m) => { due = fmt(pvNextWeekday(today, PV_WD[m[1].toLowerCase()], !!repeat || weekly)); }));
  }
  if (repeat && repeat.type === 'days' && !due) due = fmt(pvNextWeekday(today, repeat.days[0], true));
  if (weekly) repeat = { type: 'days', days: [weekdayIdx(due ? parseDate(due) : today)] };
  if (time && !due && !repeat) {
    const [hh, mm] = time.split(':').map(Number);
    due = fmt(today);
    if (hh * 60 + mm <= now.getHours() * 60 + now.getMinutes()) due = fmt(addDays(today, 1));
  }
  if (repeat && !due) due = fmt(today);
  if (!due) time = '';

  // Titel aufräumen
  let t = s.replace(/\s+/g, ' ').trim();
  const lead = /^(?:ich\s+(?:muss|will|möchte|soll|sollte|werde)(?:\s+noch)?|erinner(?:e)?\s+mich(?:\s+bitte)?(?:\s+(?:daran|an))?|trag(?:e)?\s+(?:mir\s+)?ein|bitte|noch|außerdem|ausserdem|dann|danach|und|auch|also|ähm|äh|am|um|gegen|ab|bis|daran)(?![\p{L}])\s*[,:.\-–]*\s*/iu;
  const tail = /\s+(?:am|um|gegen|ab|bis|und|dann|an|in|für|jeden?)$/iu;
  for (let i = 0; i < 8; i++) { const n = t.replace(lead, '').replace(tail, '').replace(/^[\s,.;:\-–!]+|[\s,;:\-–!]+$/g, ''); if (n === t) break; t = n; }
  t = t.replace(/\.$/, '');
  if (t) t = t.charAt(0).toUpperCase() + t.slice(1);
  return { title: t.slice(0, 120), due, time, repeat, prio };
}

function pvDate(today, d, m, y) {
  let year = y ? (y.length === 2 ? 2000 + Number(y) : Number(y)) : today.getFullYear();
  let dt = new Date(year, m - 1, d, 12);
  if (dt.getMonth() !== m - 1) return null;
  if (!y && dt < today) dt = new Date(year + 1, m - 1, d, 12);
  return fmt(dt);
}

// Ganzen Text in einzelne Aufgaben zerlegen
function parseTaskText(text, now) {
  now = now || new Date();
  let t = String(text || '').replace(/\r/g, '').trim();
  // "jeden Montag und Mittwoch" nicht zerteilen
  t = t.replace(pvRe('jeden?\\s+(?:' + PV_WDS + ')(?:\\s*(?:,|und)\\s*(?:' + PV_WDS + '))+', 'giu'), (m) => m.replace(/\s*(?:,|und)\s*/gi, ' + '));
  const hasWhen = (x) => PV_WHEN.test(x);
  const out = [];
  t.split(new RegExp('\\n+|;|(?:(?<=\\p{L})|(?<=\\d)(?<!\\d\\.\\d{1,2}))[.!?]+\\s+(?=\\p{Lu})(?!(?:' + PV_MONRE + ')(?![\\p{L}]))', 'iu')).forEach(line => {
    line = line.trim();
    if (!line) return;
    // feste Trennwörter
    const parts = line.split(/\s+(?:und\s+dann|und\s+danach|und\s+außerdem|und\s+ausserdem|außerdem|ausserdem|danach|dann|und\s+noch|und\s+auch|sowie|als\s+nächstes)\s+/i);
    parts.forEach(p => {
      // "und" und Komma nur dann trennen, wenn beide Seiten eine Zeitangabe haben
      const pieces = p.split(/(\s+und\s+|\s*,\s*)/);
      let acc = pieces[0];
      for (let i = 1; i < pieces.length; i += 2) {
        const sep = pieces[i], nxt = pieces[i + 1] || '';
        if (hasWhen(acc) && hasWhen(nxt) && pvParseSeg(acc, now).title && pvParseSeg(nxt, now).title) { out.push(acc); acc = nxt; }
        else acc += sep + nxt;
      }
      out.push(acc);
    });
  });
  return out.map(seg => pvParseSeg(seg, now)).filter(x => x.title);
}

// ---- Fenster ----

const voiceSheet = document.getElementById('voiceSheet');
const vsText = document.getElementById('vsText');
let vsItems = null; // null = Schritt 1 (Text), sonst Liste der erkannten Aufgaben
let vsRec = null;
let vsNote = ''; // Hinweis über der Vorschau, wenn die KI nicht erreichbar war
let vsWait = null; // laufende Anfrage an die KI, zum Abbrechen

function vsStopMic() {
  if (vsRec) { try { vsRec.stop(); } catch (e) { /* schon beendet */ } vsRec = null; }
  document.getElementById('vsMic').setAttribute('aria-pressed', 'false');
  document.getElementById('vsMic').textContent = 'Sprechen';
}
function vsToggleMic() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const msg = document.getElementById('vsMsg');
  if (vsRec) { vsStopMic(); return; }
  if (window.MaximizeApp) { vsListenApp(msg); return; }
  if (!SR) { msg.textContent = 'Spracherkennung wird hier nicht unterstützt. Nutze das Mikrofon deiner Tastatur.'; return; }
  msg.textContent = '';
  const rec = new SR();
  rec.lang = 'de-DE'; rec.continuous = true; rec.interimResults = true;
  let base = vsText.value; if (base && !/\s$/.test(base)) base += ' ';
  rec.onresult = (e) => {
    let fin = '', interim = '';
    for (let i = 0; i < e.results.length; i++) (e.results[i].isFinal ? (fin += e.results[i][0].transcript + ' ') : (interim += e.results[i][0].transcript));
    vsText.value = base + fin + interim;
  };
  rec.onerror = (e) => {
    msg.textContent = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Kein Zugriff auf das Mikrofon. Erlaube es in den Browser-Einstellungen oder nutze das Mikrofon der Tastatur.'
      : e.error === 'no-speech' ? 'Ich habe nichts gehört.' : e.error === 'network' ? 'Für die Spracherkennung wird Internet gebraucht.' : '';
  };
  rec.onend = () => { if (vsRec === rec) vsStopMic(); };
  vsRec = rec;
  try { rec.start(); } catch (e) { vsRec = null; return; }
  document.getElementById('vsMic').setAttribute('aria-pressed', 'true');
  document.getElementById('vsMic').textContent = 'Stopp';
}

// In der Android-App kann die Webseite das Mikrofon nicht nutzen, dort hört der Android-Teil zu (SprachePlugin.java)
function vsListenApp(msg) {
  const app = window.MaximizeApp;
  if (!app.canListen || !app.canListen()) { msg.textContent = 'Der Knopf braucht einmal die neue Installationsdatei. Nutze bis dahin das Mikrofon deiner Tastatur.'; return; }
  msg.textContent = '';
  let base = vsText.value; if (base && !/\s$/.test(base)) base += ' ';
  const rec = app.listen((text, final) => {
    if (vsRec !== rec) return;
    vsText.value = base + text;
    if (final) base += text + ' ';
  }, (reason) => {
    if (vsRec !== rec) return;
    vsStopMic();
    msg.textContent = reason === 'erlaubnis' ? 'Kein Zugriff auf das Mikrofon. Erlaube es in den Android-Einstellungen unter Apps, Maximize, Berechtigungen.'
      : reason === 'netz' ? 'Für die Spracherkennung wird Internet gebraucht.'
      : reason === 'stille' ? (vsText.value.trim() ? '' : 'Ich habe nichts gehört.')
      : reason === 'pause' ? '' : 'Die Spracherkennung des Handys reagiert nicht. Nutze das Mikrofon deiner Tastatur.';
  });
  vsRec = rec;
  document.getElementById('vsMic').setAttribute('aria-pressed', 'true');
  document.getElementById('vsMic').textContent = 'Stopp';
}

function openVoiceSheet() {
  vsItems = null;
  vsText.value = habitInput.value.trim();
  document.getElementById('vsMsg').textContent = '';
  vsDraw();
  voiceSheet.showModal();
}

function vsDraw() {
  const s1 = vsItems === null;
  document.getElementById('vsStep1').hidden = !s1;
  document.getElementById('vsStep2').hidden = s1;
  document.getElementById('vsBack').hidden = s1;
  document.getElementById('vsHead').textContent = s1 ? 'Aufgaben eingeben' : 'Erkannt';
  const go = document.getElementById('vsGo');
  vsText.readOnly = !!vsWait;
  document.getElementById('vsMic').disabled = !!vsWait;
  if (s1) { go.textContent = vsWait ? 'Werte aus …' : 'Auswerten'; go.disabled = !!vsWait; return; }
  const n = vsItems.filter(x => x.on).length;
  go.textContent = n + ' speichern';
  go.disabled = !n;
  const today = todayStr();
  document.getElementById('vsStep2').innerHTML = (vsNote ? '<p class="hint vs-note">' + escapeHtml(vsNote) + '</p>' : '') + '<p class="hint" style="margin:0 0 10px;">Prüfe die Aufgaben, ändere Datum und Uhrzeit oder wähle sie ab.</p>' + vsItems.map((x, i) =>
    '<div class="vs-row' + (x.on ? '' : ' off') + '" data-i="' + i + '">'
    + '<div class="vs-top"><button type="button" class="check-btn small' + (x.on ? ' done' : '') + '" data-vs="on" aria-pressed="' + x.on + '" aria-label="Aufgabe übernehmen">' + CHECK_SVG + '</button>'
    + '<input type="text" class="text-input" data-vs="title" maxlength="120" value="' + escapeHtml(x.title) + '" aria-label="Titel" /></div>'
    + '<div class="vs-when"><input type="date" class="text-input" data-vs="due" value="' + (x.due || '') + '" aria-label="Datum" /><input type="time" class="text-input" data-vs="time" value="' + (x.time || '') + '"' + (x.due ? '' : ' disabled') + ' aria-label="Uhrzeit" /></div>'
    + (x.due ? '' : '<div class="chips wrap">' + dueChoices().map(([l, d]) => '<button type="button" class="chip" data-vs="quick" data-d="' + d + '">' + l + '</button>').join('') + '</div>')
    + '<div class="chips wrap"><button type="button" class="chip" data-vs="prio" aria-pressed="' + !!x.prio + '">! Wichtig</button>'
    + (x.repeat ? '<span class="tm rep" style="margin-left:4px;">' + REPEAT_SVG + ' ' + repeatText(x.repeat) + '</span>' : '') + '</div>'
    + '</div>').join('');
}

document.getElementById('vsStep2').addEventListener('click', (e) => {
  const b = e.target.closest('[data-vs]'); if (!b) return;
  const x = vsItems[Number(b.closest('.vs-row').dataset.i)], a = b.dataset.vs;
  if (a === 'on') x.on = !x.on;
  else if (a === 'prio') x.prio = x.prio ? 0 : 1;
  else if (a === 'quick') x.due = b.dataset.d;
  else return;
  vsDraw();
});
document.getElementById('vsStep2').addEventListener('input', (e) => {
  const a = e.target.dataset.vs; if (!a) return;
  const x = vsItems[Number(e.target.closest('.vs-row').dataset.i)];
  if (a === 'title') x.title = e.target.value;
  else if (a === 'time') x.time = e.target.value;
  else if (a === 'due') { x.due = e.target.value || null; if (!x.due) x.time = ''; vsDraw(); }
});

document.getElementById('vsMic').addEventListener('click', vsToggleMic);
document.getElementById('vsBack').addEventListener('click', () => { vsItems = null; vsDraw(); });
document.getElementById('vsCancel').addEventListener('click', () => voiceSheet.close());
voiceSheet.addEventListener('close', () => { vsStopMic(); if (vsWait) { vsWait.abort(); vsWait = null; } });
document.getElementById('vsGo').addEventListener('click', async () => {
  const msg = document.getElementById('vsMsg');
  if (vsItems === null) {
    vsStopMic();
    const now = new Date(), access = vsText.value.trim() ? kiAccess() : null;
    let list = null;
    vsNote = '';
    msg.textContent = '';
    if (access) {
      const wait = vsWait = new AbortController();
      vsDraw();
      try { list = await kiParseTasks(access, vsText.value, now, wait.signal); }
      catch (e) { vsNote = (KI_REASONS[e.reason] || KI_REASONS.ki) + ' Diese Aufgaben sind nach den festen Regeln erkannt.'; }
      if (vsWait !== wait) return; // Fenster wurde inzwischen geschlossen
      vsWait = null;
      vsDraw();
    }
    if (!list) list = parseTaskText(vsText.value, now);
    if (!list.length) { msg.textContent = 'Ich habe keine Aufgabe erkannt. Schreibe oder sprich etwas wie „Morgen 18 Uhr Treffen mit Freunden“.'; return; }
    msg.textContent = '';
    vsItems = list.map(x => Object.assign({ on: true }, x));
    vsDraw();
    return;
  }
  const today = todayStr();
  let n = 0;
  vsItems.forEach(x => {
    const title = x.title.trim();
    if (!x.on || !title || planner.tasks.length >= 3000) return;
    const due = x.due || (x.repeat ? today : null);
    planner.tasks.push({ id: newId(), title: title.slice(0, 120), note: '', due, time: due ? (x.time || '') : '', prio: x.prio ? 1 : 0, label: '', subs: [], repeat: x.repeat, remind: due && x.time ? 0 : null, done: null, created: today });
    n++;
  });
  if (!n) return;
  habitInput.value = '';
  savePlanner(); renderPlanner(); voiceSheet.close();
  showToast(n === 1 ? '1 Aufgabe angelegt' : n + ' Aufgaben angelegt', 2500);
});

document.getElementById('micBtn').addEventListener('click', openVoiceSheet);
