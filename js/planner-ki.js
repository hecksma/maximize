// ======================================================================
// Planner: Verbindung zur KI für die Spracheingabe
// Teil von Maximize. Schickt den Text aus dem Fenster „Aufgaben eingeben" an Max' eigenen Server (server/worker.js),
// der ihn an Claude weitergibt. Sonst verlässt nichts das Gerät. Ohne Einrichtung gelten die festen Regeln
// aus planner-voice.js.
// ======================================================================

// { url, key }: Adresse und Kennwort. Bewusst nicht in der Sicherung, denn die Datei liegt lesbar in Dokumente.
const KI_KEY = 'maximize-ki';
const KI_TIMEOUT_MS = 20000;
const KI_REASONS = {
  kennwort: 'Das Kennwort stimmt nicht.',
  einrichtung: 'Auf dem Server fehlt noch der Schlüssel oder das Kennwort (mindestens 12 Zeichen).',
  schluessel: 'Der Schlüssel von Anthropic wird nicht angenommen.',
  guthaben: 'Das Guthaben bei Anthropic ist aufgebraucht.',
  modell: 'Das eingestellte Claude-Modell gibt es nicht.',
  voll: 'Die KI ist gerade überlastet.',
  zeit: 'Die KI hat zu lange gebraucht.',
  netz: 'Der Server ist nicht erreichbar.',
  ki: 'Die KI hat nicht richtig geantwortet.'
};

function kiAccess() {
  const x = readJson(KI_KEY);
  return x && typeof x.url === 'string' && typeof x.key === 'string' && kiUrl(x.url) && x.key ? x : null;
}
// Macht aus der Eingabe eine saubere https-Adresse, '' = ungültig
function kiUrl(str) {
  let s = String(str || '').trim();
  if (s && !/^[a-z]+:\/\//i.test(s)) s = 'https://' + s;
  try { const u = new URL(s); return u.protocol === 'https:' && u.hostname.includes('.') ? u.origin + '/' : ''; } catch (e) { return ''; }
}

// Fehler tragen in reason einen Schlüssel aus KI_REASONS
async function kiRequest(access, body, signal) {
  const fail = (reason) => Object.assign(new Error(reason), { reason });
  const ctrl = new AbortController();
  let late = false;
  const timer = setTimeout(() => { late = true; ctrl.abort(); }, KI_TIMEOUT_MS);
  if (signal) signal.addEventListener('abort', () => ctrl.abort());
  try {
    const res = await fetch(access.url, {
      method: body ? 'POST' : 'GET', cache: 'no-store', signal: ctrl.signal,
      headers: Object.assign({ authorization: 'Bearer ' + encodeURIComponent(access.key) }, body ? { 'content-type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw fail(data && KI_REASONS[data.grund] ? data.grund : 'ki');
    if (!data) throw fail('ki');
    return data;
  } catch (e) {
    throw e.reason ? e : fail(late ? 'zeit' : 'netz');
  } finally { clearTimeout(timer); }
}

// Prüft eine Aufgabe der KI und bringt sie in dieselbe Form wie pvParseSeg. null = unbrauchbar
function kiTask(x, now) {
  if (!x || typeof x.titel !== 'string' || !x.titel.trim()) return null;
  const today = fmt(now), w = x.wiederholung || {};
  let due = typeof x.datum === 'string' && P_DATE.test(x.datum) && fmt(parseDate(x.datum)) === x.datum ? x.datum : null;
  let time = typeof x.uhrzeit === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x.uhrzeit) ? x.uhrzeit : '';
  const repeat = w.art === 'taeglich' ? { type: 'daily', days: [] } : w.art === 'monatlich' ? { type: 'monthly', days: [] }
    : w.art === 'wochentage' ? sanitizeRepeat({ type: 'days', days: (Array.isArray(w.tage) ? w.tage : []).map(t => PV_WD[String(t).toLowerCase()]) }) : null;
  // Zeit oder Wiederholung ohne Datum: nächster passender Tag, wie bei den festen Regeln
  if (!due && time && !repeat) due = fmt(time > pad(now.getHours()) + ':' + pad(now.getMinutes()) ? now : addDays(now, 1));
  if (!due && repeat) due = today;
  if (repeat && repeat.type === 'days') while (!repeat.days.includes(weekdayIdx(parseDate(due)))) due = fmt(addDays(parseDate(due), 1));
  return { title: x.titel.trim().slice(0, 120), due, time, repeat, prio: x.wichtig === true ? 1 : 0 };
}

async function kiParseTasks(access, text, now, signal) {
  const data = await kiRequest(access, { text: text.trim().slice(0, 3000), jetzt: fmt(now) + 'T' + pad(now.getHours()) + ':' + pad(now.getMinutes()) }, signal);
  if (!Array.isArray(data.aufgaben)) throw Object.assign(new Error('ki'), { reason: 'ki' });
  return data.aufgaben.slice(0, 30).map(x => kiTask(x, now)).filter(Boolean);
}

// ---- Einstellungen ----

const kiUrlInput = document.getElementById('kiUrl');
const kiKeyInput = document.getElementById('kiKey');
function kiStatus(text, isError) {
  const el = document.getElementById('kiStatus');
  el.textContent = text;
  el.className = 'status' + (isError ? ' error' : '');
}
function renderKiSettings() {
  const a = kiAccess();
  document.getElementById('kiInfo').textContent = a ? 'An. Versteht frei gesprochene Sätze.' : 'Aus. Es gelten feste Regeln ohne Internet.';
  document.getElementById('kiOff').hidden = !a;
  kiUrlInput.value = a ? a.url : '';
  kiKeyInput.value = a ? a.key : '';
}
// Adresse oder Kennwort eingetippt, aber noch nicht gespeichert? (siehe OWN_CHECK in nav.js)
function kiInputChanged() {
  const a = kiAccess() || { url: '', key: '' };
  return kiUrlInput.value !== a.url || kiKeyInput.value !== a.key;
}
document.getElementById('settingsBtn').addEventListener('click', () => { kiStatus(''); renderKiSettings(); });
document.getElementById('kiSave').addEventListener('click', async (e) => {
  const btn = e.currentTarget, access = { url: kiUrl(kiUrlInput.value), key: kiKeyInput.value.trim() };
  if (!access.url) { kiStatus('Die Adresse sieht nicht richtig aus. Sie endet meist auf workers.dev.', true); return; }
  if (!access.key) { kiStatus('Trage noch das Kennwort ein.', true); return; }
  btn.disabled = true;
  kiStatus('Prüfe die Verbindung …');
  try {
    const r = await kiRequest(access);
    if (r.ok !== true) throw Object.assign(new Error('ki'), { reason: 'ki' });
    localStorage.setItem(KI_KEY, JSON.stringify(access));
    renderKiSettings();
    kiStatus('Verbindung steht. Die KI ist ab jetzt an.');
  } catch (err) {
    kiStatus((KI_REASONS[err.reason] || 'Das Speichern hat nicht geklappt.') + ' Es wurde nichts geändert.', true);
  } finally { btn.disabled = false; }
});
document.getElementById('kiOff').addEventListener('click', (e) => {
  if (!twoStep(e.currentTarget, 'Wirklich entfernen?')) return;
  localStorage.removeItem(KI_KEY);
  renderKiSettings();
  kiStatus('Entfernt. Es gelten wieder die festen Regeln.');
});
