// ======================================================================
// Darstellung: Automatisch, Hell oder Dunkel
// Läuft als einziges Skript schon im <head>, vor dem Stylesheet. So steht die Farbwahl fest, bevor das erste Bild erscheint,
// und nichts blitzt in der falschen Farbe auf.
// Am <html> steht immer das Ergebnis (data-theme="light" oder "dark"), die Farben dazu stehen in style.css.
// ======================================================================

const THEME_KEY = 'maximize-theme';
const VIEW_KEY = 'maximize-view'; // zuletzt geöffneter Bereich
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
// Hintergrund je Bereich als RGB, gleich wie --bg in style.css. Die Statusleiste des Handys kann CSS-Variablen nicht lesen.
const AREA_BG = {
  dark: { habits: [35, 38, 23], gym: [39, 40, 42], sleep: [26, 13, 10], planner: [48, 39, 28] },
  light: { habits: [244, 244, 234], gym: [241, 242, 244], sleep: [251, 241, 233], planner: [249, 243, 230] }
};

// Farbe des zuletzt geöffneten Bereichs, damit beim Start nicht kurz die der Habits aufblitzt
let startArea = 'habits';
try { startArea = localStorage.getItem(VIEW_KEY); } catch (e) { /* dann Habits */ }
document.documentElement.dataset.area = Object.hasOwn(AREA_BG.dark, startArea) ? startArea : 'habits';

const isTheme = (t) => t === 'system' || t === 'light' || t === 'dark';

// Die Wahl aus den Einstellungen. Ohne gespeicherte Wahl gilt Automatisch.
function getTheme() {
  try { const t = localStorage.getItem(THEME_KEY); if (isTheme(t)) return t; } catch (e) { /* dann Automatisch */ }
  return 'system';
}

function applyTheme(choice) {
  const t = isTheme(choice) ? choice : getTheme();
  const now = t === 'system' ? (systemDark.matches ? 'dark' : 'light') : t;
  document.documentElement.dataset.theme = now;
  document.querySelector('meta[name="color-scheme"]').content = now;
  // Beim allerersten Aufruf im <head> gibt es nav.js noch nicht, dann die Farbe direkt setzen
  if (typeof updateThemeColor === 'function') updateThemeColor();
  else document.getElementById('themeColor').content = 'rgb(' + AREA_BG[now][document.documentElement.dataset.area].join(',') + ')';
  if (window.MaximizeApp && window.MaximizeApp.setBars) window.MaximizeApp.setBars(now === 'dark');
}

function setTheme(t) {
  try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* gilt dann bis zum Neustart */ }
  applyTheme(t);
}

systemDark.addEventListener('change', () => { if (getTheme() === 'system') applyTheme(); });
applyTheme();
