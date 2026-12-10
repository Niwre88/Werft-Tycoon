# Fehnwerft – Werft-Tycoon

Ein Browserspiel auf Deutsch: Du leitest eine Werft an der Ems in Papenburg und arbeitest dich
vom Tiertransporter über Fähre und Gastanker bis zum Kreuzfahrtschiff hoch.
Termin, Budget und Qualität ziehen dabei ständig in verschiedene Richtungen.

**▶ Direkt spielen:** https://niwre88.github.io/Werft-Tycoon/

## Worum es geht
- Schiffe entstehen im Blockbau: Platten schneiden, Sektionen, Blöcke, Montage in der überdachten Dockhalle.
- Ausdocken, Ausrüstung am Pier, Überführung über die Ems, Probefahrt, Ablieferung.
- Personal je Gewerk (Stamm oder Leiharbeit), Lieferanten, Baukredit, schwankender Stahlpreis.
- Ereignisse mit Entscheidungen, Erschöpfung bei zu viel Druck, eine Krise, die man überstehen muss.
- Drei Schwierigkeitsstufen, Schrägansicht und Seitenansicht (Taste V), Tag und Nacht, Wetter.

## Spielen ohne Internet
Projekt herunterladen und `index.html` doppelt anklicken. Es braucht keinen Server und keine Installation.
Der Spielstand wird automatisch im Browser gespeichert (Edge, Chrome).

## Technik
HTML, CSS und JavaScript ohne Framework. Grafik und Töne werden im Browser erzeugt, es gibt keine Bild- oder Tondateien.

| Datei | Aufgabe |
|---|---|
| `js/data.js` | alle Spielwerte, Ereignisse, Texte |
| `js/logic.js` | Spiellogik (läuft auch in Node) |
| `js/render.js`, `js/render-iso.js` | Seitenansicht und Schrägansicht |
| `js/ui.js`, `js/main.js`, `js/sound.js` | Bedienung, Zeittakt, Töne |
| `tools/` | Test- und Simulationsprogramme, z. B. `node tools/konsistenz.js` |

## Hinweis
Orte, Fluss und Abläufe sind an öffentlich beschriebene Werftabläufe angelehnt (Quellen in `RECHERCHE.md`).
Die Werft, alle Schiffe, Reedereien und Personen sind erfunden.
