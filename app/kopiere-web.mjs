// Kopiert die Web-App in den Ordner www, aus dem die Android-App gebaut wird.
// Die Web-App selbst bleibt unverändert, GitHub Pages läuft also weiter wie bisher.
import { cpSync, rmSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const hier = dirname(fileURLToPath(import.meta.url));
const web = join(hier, '..'), www = join(hier, 'www'), pakete = join(hier, 'node_modules');

rmSync(www, { recursive: true, force: true });
mkdirSync(join(www, 'fonts'), { recursive: true });
for (const f of ['css', 'js', 'icon-192.png']) cpSync(join(web, f), join(www, f), { recursive: true });
for (const f of ['native.js', 'app.css']) cpSync(join(hier, 'web', f), join(www, f));
cpSync(join(pakete, '@capacitor/core/dist/capacitor.js'), join(www, 'capacitor.js'));
// Schriften mitliefern, damit die App ohne Internet richtig aussieht
cpSync(join(pakete, '@fontsource-variable/fraunces/files/fraunces-latin-opsz-normal.woff2'), join(www, 'fonts/fraunces.woff2'));
cpSync(join(pakete, '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'), join(www, 'fonts/inter.woff2'));

// Ersetzt genau eine Stelle. Findet sich die Stelle nicht mehr, bricht der Bau ab, statt still etwas wegzulassen.
// Windows speichert Zeilenenden anders, deshalb erst vereinheitlichen.
let html = readFileSync(join(web, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
function ersetze(muster, neu) {
  if (!muster.test(html)) throw new Error('Stelle in index.html nicht gefunden: ' + muster);
  html = html.replace(muster, neu);
}
ersetze(/<link rel="manifest"[^>]*>\n/, '');
ersetze(/<link rel="preconnect" href="https:\/\/fonts\.googleapis[\s\S]*?<\/noscript>\n/, '');
ersetze(/(<link rel="stylesheet" href="css\/style\.css[^>]*>)/, '$1\n<link rel="stylesheet" href="app.css" />');
ersetze(/(<script src="js\/core\.js)/, '<script src="capacitor.js"></script>\n<script src="native.js"></script>\n$1');
if (/https:\/\/fonts\./.test(html)) throw new Error('index.html lädt noch Schriften aus dem Internet.');
writeFileSync(join(www, 'index.html'), html);
// ---- Update für schon installierte Apps ----
// app/update/update.json nennt alle Dateien mit Prüfsumme. Nach dem Push auf main holt sich die App damit
// die neue Fassung über GitHub Pages. Nur index.html liegt extra dort, weil sie oben angepasst wurde.
const text = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const update = join(hier, 'update');
mkdirSync(update, { recursive: true });
writeFileSync(join(update, 'index.html'), html);
const version = text(join(web, 'js/core.js')).match(/APP_VERSION = '([\d.]+)'/)[1];
const android = Number(text(join(hier, 'android/app/src/main/java/io/github/hecksma/maximize/UpdatePlugin.java')).match(/ANDROID_STAND = (\d+)/)[1]);
const files = [
  ['index.html', 'app/update/index.html'], ['native.js', 'app/web/native.js'], ['app.css', 'app/web/app.css'], ['css/style.css', 'css/style.css'],
  ...readdirSync(join(web, 'js')).filter(f => f.endsWith('.js')).sort().map(f => ['js/' + f, 'js/' + f])
].map(([to, from]) => ({ to, from, sha256: createHash('sha256').update(text(join(web, from))).digest('hex') }));
writeFileSync(join(update, 'update.json'), JSON.stringify({ version, android, files }, null, 1) + '\n');
console.log('Web-App nach app/www kopiert, Update ' + version + ' vorbereitet.');
