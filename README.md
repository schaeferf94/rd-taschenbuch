# RD-Taschenbuch (Web-App / PWA)

Persönliches Nachschlagewerk für den Rettungsdienst (eigene SOPs, Algorithmen, Medikamentenkarten)
und Tätigkeits-Logbuch ohne Patientendaten. Läuft im Browser auf iPhone und Mac, offline-fähig,
alle Daten bleiben lokal auf dem Gerät (IndexedDB). Kein Server, kein Konto.

## Stand 0.1.0 (Grundgerüst)
- Suche über Dokumente, Medikamente, Maßnahmen (Umlaute/Groß-Klein egal, Wortanfänge, Synonyme, PDF-Volltext)
- Bibliothek: eigene PDFs hochladen, Stichworte, PDF-Anzeige (pdf.js), Favoriten, zuletzt geöffnet
- Inhaltspakete (.rdpaket) importieren/entfernen, Beispielpaket mit Platzhaltern
- Medikamentenkarten (Indikation, KI, hervorgehobene KI, Dosierung Erw./Kind mit Quelle, UAW, Hinweise)
- Logbuch-Grundversion (Dienstdatum, Dienst, Einsatznr. optional, Einsatzart grob, Maßnahmen, Medikamente+Dosis) + Auswertung
- Sicherung/Übertragung als .rdbackup (ZIP), Erinnerung nach 14 Tagen
- PIN-Sperre (nur Logbuch oder ganze App, Auto-Sperre)

Geplant: Dosisrechner + SOP-Dosistabelle, Nachweis-PDF, Einsatzwerkzeuge, Kontakte, Fortbildung, Kommunikationshilfe.

## Technik
Reines HTML/CSS/JavaScript (ES-Module), kein Build-Schritt. Statisch hostbar (z. B. GitHub Pages).
- `index.html`, `css/app.css`, `js/app.js` (Router), `js/views/*` (Bildschirme)
- `js/db.js` IndexedDB, `js/search.js` Suche, `js/paket.js` Pakete, `js/backup.js` Sicherung, `js/pin.js` PIN
- `sw.js` Service Worker: **bei jeder Änderung `VERSION` erhöhen** (und neue Dateien in `FILES` eintragen)
- `vendor/`: pdf.js 6.5 (Apache 2.0), fflate 0.8 (MIT)

Lokal testen: `python3 -m http.server 8000` im Ordner, dann http://localhost:8000

## Paketformat .rdpaket (ZIP)
manifest.art: "bereich" (eigener RD-Bereich, wird überall zuerst gezeigt), "nachschlagen" (nur Originalseiten + Volltext) oder leer (Ausbildung/sonstiges).
Medikament.rechner[]: Dosisrechner-Einträge, Schema siehe Kopf von js/rechner.js (regeln mg/kg oder fest, max, zubereitungen mg/ml, perfusor, einheit "ml", tabelle zum Gegencheck, abweichung).

```
manifest.json     { "format":"rdpaket", "formatVersion":1, "id", "name", "version", "gueltigAb", "herausgeber", "hinweis" }
medikamente.json  [ { id, name, wirkstoff, handelsnamen[], synonyme[], gruppe, vorhaltung, kiHervorgehoben,
                      indikationen, kontraindikationen, uaw, hinweise,
                      dosierungen: [ { gruppe:"erw"|"kind", indikation, dosis, weg, freigabe, quelle } ] } ]
dokumente.json    [ { id, titel, typ:"algorithmus"|"schema"|"sop"|"sonstiges", stichworte[], datei:"pdf/x.pdf" } ]
massnahmen.json   [ { id, name, kategorie } ]
pdf/...           PDFs
```
Vorlage: in der App unter Mehr › Inhaltspakete › „Beispielpaket als Datei“.
