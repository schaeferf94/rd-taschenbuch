import { html, toast, download, pickFile, fmtDate } from '../util.js';
import { all, getSetting } from '../db.js';
import { installBeispiel, importPaketFile, removePaket, beispielPaketBlob } from '../paket.js';
import { exportBackup, restoreBackup } from '../backup.js';
import { pinConfig, setPin, removePin, updatePinOptions, checkPin, lockNow } from '../pin.js';

export const APP_VERSION = '0.4.0';

async function backupStatus() {
  const letztes = await getSetting('letztesBackup');
  const n = (await all('logbuch')).length + (await all('dokumente')).filter((d) => !d.paketId).length;
  const tage = letztes ? Math.floor((Date.now() - new Date(letztes)) / 86400000) : null;
  return { letztes, tage, faellig: n > 0 && (tage === null || tage >= 14) };
}

export async function render(el) {
  const st = await backupStatus();
  const pin = await pinConfig();
  const pakete = await all('pakete');
  el.innerHTML = html`
    <div class="head"><h1>Mehr</h1></div>
    <div id="upd"></div>
    ${st.faellig ? html`<div class="warn"><b>Sicherung empfohlen.</b> ${st.letztes ? `Letzte Sicherung vor ${st.tage} Tagen.` : 'Noch keine Sicherung erstellt.'} Daten liegen nur in diesem Browser. <a href="#/mehr/sicherung" style="text-decoration:underline">Jetzt sichern</a></div>` : ''}
    <div class="card list">
      <a class="row" href="#/mehr/sicherung"><span class="main"><span class="title">Sicherung & Übertragung</span><span class="sub">${st.letztes ? 'Letzte Sicherung: ' + fmtDate(st.letztes) : 'Noch keine Sicherung'}</span></span><span class="chev">›</span></a>
      <a class="row" href="#/mehr/pakete"><span class="main"><span class="title">Inhaltspakete</span><span class="sub">${pakete.length ? pakete.map((p) => p.name).join(', ') : 'Kein Paket installiert'}</span></span><span class="chev">›</span></a>
      <a class="row" href="#/mehr/pin"><span class="main"><span class="title">PIN-Sperre</span><span class="sub">${pin ? (pin.scope === 'app' ? 'Ganze App gesperrt' : 'Logbuch gesperrt') : 'Aus'}</span></span><span class="chev">›</span></a>
    </div>
    <div><div class="section-title">Kommt in späteren Phasen</div>
    <div class="card list">
      ${['Nachweis-PDF fürs Logbuch', 'Einsatzwerkzeuge (Perfusor, Rea-Timer, Scores)', 'Kontakte mit Direktanruf', 'Fortbildungsnachweis', 'Kommunikationshilfe'].map((t) => html`<a class="row" href="#/mehr/bald"><span class="main"><span class="title" style="color:var(--muted)">${t}</span></span><span class="chev">›</span></a>`)}
    </div></div>
    <div class="card list"><a class="row" href="#/rechner"><span class="main"><span class="title">Dosisrechner</span><span class="sub">mg und ml aus Gewicht, mit Gegencheck-Tabelle</span></span><span class="chev">›</span></a></div>
    <div class="card list"><a class="row" href="#/mehr/info"><span class="main"><span class="title">Über diese App</span><span class="sub">Version ${APP_VERSION} · Hinweise</span></span><span class="chev">›</span></a></div>
    ${pin ? html`<button type="button" class="btn block" id="lock">Jetzt sperren</button>` : ''}`.s;
  const showUpd = () => {
    if (window.__updateBereit) el.querySelector('#upd').innerHTML = html`<div class="card pad"><b>Update verfügbar</b><button type="button" class="btn primary" id="doUpd">Jetzt aktualisieren</button></div>`.s;
  };
  showUpd();
  window.addEventListener('app-update', showUpd, { once: true });
  el.onclick = (e) => {
    if (e.target.closest('#doUpd')) window.__updateBereit.postMessage('skipWaiting');
    if (e.target.closest('#lock')) { lockNow(); toast('Gesperrt'); location.hash = '#/logbuch'; }
  };
}

export async function renderSub(el, sub) {
  const back = html`<div class="head"><a class="back" href="#/mehr">‹ Mehr</a></div>`;
  if (sub === 'pakete') return renderPakete(el, back);
  if (sub === 'sicherung') return renderSicherung(el, back);
  if (sub === 'pin') return renderPin(el, back);
  if (sub === 'info') return renderInfo(el, back);
  el.innerHTML = html`${back}<h1 style="font-size:28px">Kommt bald</h1>
    <div class="card pad"><p style="margin:0;line-height:1.45">Diese Funktion ist im Konzept geplant und wird in einer späteren Phase gebaut:</p>
    <ol style="margin:0;padding-left:20px;line-height:1.6"><li>Bibliothek + Suche + Taschenkarten ✓</li><li>Inhaltspakete + Medikamentenkarten ✓</li><li>Dosisrechner + Gegencheck-Tabelle ✓</li><li>Logbuch + Auswertung (Grundversion ✓) + Nachweis-PDF</li><li>Einsatzwerkzeuge</li><li>Kontakte, Fortbildung, Kommunikationshilfe</li></ol></div>`.s;
}

async function renderPakete(el, back) {
  const pakete = await all('pakete');
  el.innerHTML = html`${back}<h1 style="font-size:28px">Inhaltspakete</h1>
    <p class="hint">Die App selbst ist inhaltsneutral. Medikamentenkarten, Algorithmen und Maßnahmenlisten kommen als Paketdatei (.rdpaket), z. B. für deinen Rettungsdienstbereich.</p>
    <div class="card list">${pakete.length ? pakete.map((p) => html`<div class="row" style="cursor:default"><span class="main"><span class="title">${p.name} <span class="tag">${p.version || ''}</span>${p.art === 'bereich' ? html` <span class="tag green">mein Bereich</span>` : p.art === 'nachschlagen' ? html` <span class="tag">Nachschlagen</span>` : ''}</span>
      <span class="sub">${p.anzahl ? `${p.anzahl.medikamente} Medikamente · ${p.anzahl.dokumente} Dokumente · ${p.anzahl.massnahmen} Maßnahmen` : ''} · importiert ${fmtDate(p.importiert)}</span></span>
      <button type="button" class="btn danger" data-rm="${p.id}">Entfernen</button></div>`) : html`<div class="empty">Kein Paket installiert.</div>`}</div>
    <div class="btns"><button type="button" class="btn primary" id="imp">Paket importieren</button><button type="button" class="btn" id="bsp">Beispielpaket laden</button></div>
    <p class="hint" id="prog"></p>
    <button type="button" class="btn" id="dl">Beispielpaket als Datei (Vorlage für eigenes Paket)</button>
    <p class="hint">Das Beispielpaket enthält nur Platzhalter, keine echten Dosen. Eigene Uploads in der Bibliothek bleiben beim Paket-Import erhalten.</p>`.s;
  const prog = el.querySelector('#prog');
  el.onclick = async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    try {
      if (t.id === 'bsp') { t.disabled = true; await installBeispiel((m) => { prog.textContent = m; }); toast('Beispielpaket installiert'); renderPakete(el, back); }
      if (t.id === 'imp') {
        const [f] = await pickFile('.rdpaket,.zip,application/zip');
        if (!f) return;
        const m = await importPaketFile(f, (msg) => { prog.textContent = msg; });
        toast(`${m.name} installiert`); renderPakete(el, back);
      }
      if (t.id === 'dl') download(beispielPaketBlob(), 'beispiel.rdpaket');
      if (t.dataset.rm && confirm('Paket mit allen seinen Inhalten entfernen? Logbuch-Einträge bleiben erhalten.')) { await removePaket(t.dataset.rm); toast('Paket entfernt'); renderPakete(el, back); }
    } catch (err) { prog.textContent = ''; toast(err.message); t.disabled = false; }
  };
}

async function renderSicherung(el, back) {
  const st = await backupStatus();
  let persist = null;
  try { persist = navigator.storage?.persisted ? await navigator.storage.persisted() : null; } catch (_) {}
  let usage = '';
  try { const est = await navigator.storage.estimate(); usage = `${(est.usage / 1048576).toFixed(1)} MB belegt`; } catch (_) {}
  el.innerHTML = html`${back}<h1 style="font-size:28px">Sicherung & Übertragung</h1>
    <div class="warn">Alle Daten liegen nur in diesem Browser auf diesem Gerät. Wird die App gelöscht oder der Browser-Speicher geleert, sind sie weg. Sichere regelmäßig, z. B. in iCloud Drive.</div>
    <div class="card pad">
      <div class="kv"><div class="k">Letzte Sicherung</div><div class="v">${st.letztes ? fmtDate(st.letztes) + ` (vor ${st.tage} Tagen)` : 'noch keine'}</div></div>
      <div class="kv"><div class="k">Speicher</div><div class="v">${usage || 'unbekannt'}${persist === true ? ' · dauerhaft' : persist === false ? ' · nicht dauerhaft geschützt' : ''}</div></div>
      <button type="button" class="btn primary block" id="exp">Sicherung erstellen</button>
    </div>
    <div class="card pad">
      <b>Sicherung einspielen</b>
      <p class="hint" style="padding:0">Ersetzt alle Daten auf diesem Gerät durch die Sicherung. So überträgst du auch Daten zwischen iPhone und Mac.</p>
      <button type="button" class="btn danger block" id="imp">Sicherung einspielen …</button>
    </div>
    <p class="hint">Tipp iPhone: Beim Erstellen „In Dateien sichern“ wählen, Ordner iCloud Drive. Am Mac die Datei dann hier mit „Sicherung einspielen“ öffnen.</p>`.s;
  el.onclick = async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    try {
      if (t.id === 'exp') {
        t.disabled = true; t.textContent = 'Wird erstellt …';
        const { blob, filename } = await exportBackup();
        const file = new File([blob], filename, { type: 'application/octet-stream' });
        if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad/.test(navigator.userAgent)) {
          try { await navigator.share({ files: [file], title: filename }); } catch (err) { if (err.name !== 'AbortError') download(blob, filename); }
        } else download(blob, filename);
        toast('Sicherung erstellt');
        renderSicherung(el, back);
      }
      if (t.id === 'imp') {
        const [f] = await pickFile('.rdbackup,.zip,application/zip,application/octet-stream');
        if (!f) return;
        if (!confirm('Alle Daten auf diesem Gerät werden durch die Sicherung ersetzt. Fortfahren?')) return;
        const d = await restoreBackup(f);
        toast(`Sicherung vom ${fmtDate(d.erstellt)} eingespielt`);
        renderSicherung(el, back);
      }
    } catch (err) { toast(err.message); t.disabled = false; }
  };
}

async function renderPin(el, back) {
  const cfg = await pinConfig();
  el.innerHTML = html`${back}<h1 style="font-size:28px">PIN-Sperre</h1>
    <p class="hint">Die PIN schützt vor neugierigen Blicken. Sie verschlüsselt die Daten im Browser nicht. Vergessene PINs lassen sich nur durch Löschen der App-Daten zurücksetzen, deshalb vorher sichern.</p>
    <form id="f" class="card pad">
      ${cfg ? html`<label class="field"><span>Aktuelle PIN</span><input class="input" type="password" inputmode="numeric" pattern="[0-9]*" name="alt" autocomplete="off" required></label>` : ''}
      <label class="field"><span>${cfg ? 'Neue PIN (leer lassen = unverändert)' : 'Neue PIN (4 bis 8 Ziffern)'}</span><input class="input" type="password" inputmode="numeric" pattern="[0-9]{4,8}" name="neu" autocomplete="off" ${cfg ? '' : 'required'}></label>
      <label class="field"><span>Gesperrt wird</span><select class="input" name="scope"><option value="logbuch" ${cfg?.scope !== 'app' ? 'selected' : ''}>Nur das Logbuch</option><option value="app" ${cfg?.scope === 'app' ? 'selected' : ''}>Die ganze App</option></select></label>
      <label class="field"><span>Automatisch sperren nach</span><select class="input" name="timeout">${[1, 5, 15, 60].map((m) => html`<option value="${m}" ${(cfg?.timeoutMin ?? 5) === m ? 'selected' : ''}>${m} Min. im Hintergrund</option>`)}</select></label>
      <button class="btn primary block" type="submit">${cfg ? 'Änderungen sichern' : 'PIN einrichten'}</button>
      ${cfg ? html`<button class="btn danger block" type="button" id="off">PIN-Sperre ausschalten</button>` : ''}
    </form>`.s;
  const f = el.querySelector('#f');
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (cfg && !(await checkPin(f.alt.value))) { toast('Aktuelle PIN falsch'); return; }
    if (f.neu.value && !/^\d{4,8}$/.test(f.neu.value)) { toast('PIN: 4 bis 8 Ziffern'); return; }
    if (f.neu.value) await setPin(f.neu.value, f.scope.value, Number(f.timeout.value));
    else await updatePinOptions({ scope: f.scope.value, timeoutMin: Number(f.timeout.value) });
    toast('PIN-Einstellungen gesichert');
    location.hash = '#/mehr';
  };
  el.onclick = async (e) => {
    if (e.target.closest('#off')) {
      if (!(await checkPin(f.alt.value))) { toast('Zum Ausschalten aktuelle PIN eingeben'); return; }
      await removePin(); toast('PIN-Sperre aus'); location.hash = '#/mehr';
    }
  };
}

function renderInfo(el, back) {
  el.innerHTML = html`${back}<h1 style="font-size:28px">Über diese App</h1>
    <div class="card pad kv">
      <div><div class="k">Version</div><div class="v">${APP_VERSION}</div></div>
      <div><div class="k">Zweck</div><div class="v">Persönliches Nachschlagewerk (eigene SOPs, Algorithmen, Medikamentenkarten) und Tätigkeitsnachweis ohne Patientendaten. Nur zur Eigennutzung.</div></div>
      <div><div class="k">Daten</div><div class="v">Alles bleibt lokal auf diesem Gerät. Kein Server, kein Konto, keine Übertragung. Austausch nur über Sicherungsdateien.</div></div>
      <div><div class="k">Verantwortung</div><div class="v">Angaben stammen aus den importierten Paketen bzw. eigenen Uploads. Maßgeblich sind immer die gültige SOP und die eigene Beurteilung.</div></div>
      <div><div class="k">Offline</div><div class="v">Nach dem ersten Öffnen funktioniert die App ohne Netz. Updates werden beim nächsten Start mit Netz geladen.</div></div>
      <div><div class="k">Bibliotheken</div><div class="v">pdf.js (Apache 2.0, Mozilla), fflate (MIT)</div></div>
    </div>
    <div class="card pad"><b>Installieren auf dem iPhone</b><p class="hint" style="padding:0">In Safari öffnen › Teilen-Symbol › „Zum Home-Bildschirm“. Danach startet die App wie eine normale App, auch offline.</p>
    <b>Installieren auf dem Mac</b><p class="hint" style="padding:0">In Safari: Ablage › „Zum Dock hinzufügen“. In Chrome: Symbol in der Adressleiste › „Installieren“.</p></div>`.s;
}
