# Spec: Marvelous Marbles

**Zweck:** Zufällige Kugelbahn-Baupläne für steckbausteinkompatible Kugelbahnsysteme (insbesondere Hubelino), abgestimmt auf den tatsächlichen Teile-Bestand einer Familie, als bebilderte Schritt-für-Schritt-Anleitung zum Nachbauen und Verifizieren.

**Status: v0.5**. Diese Spec ist lebendig: Neue Anforderungen und Erkenntnisse aus dem Nachbauen fließen hier ein.

---

## 1. Funktionale Anforderungen

Die ersten sechs Anforderungen sind die ursprüngliche Familien-Wunschliste vom 24.12.2026 (Weihnachtsprojekt).

| ID | Anforderung | Status |
|----|-------------|--------|
| FR-1 | **Bauplan-Darstellung**: Die App zeigt einen fertigen Bauplan mit dargestellten Bausteinen, im Stil der offiziellen Hubelino-Anleitungen auf deren Webseite (Draufsicht, Teile farbig, Laufrichtung, Ebenen). | ✅ v0.1 |
| FR-2 | **Zufallsgenerator**: Per Zufall (Seed) werden immer neue Bahnen, Ideen und Bauwerke erzeugt; die Anleitungen gehen nie aus. Jede Bahn ist über einen kurzen Code exakt reproduzierbar. | ✅ v0.1 |
| FR-3 | **Größe einstellbar**: klein (Start Ebene 3, ca. 10–15 Teile), mittel (Ebene 5, ca. 15–25 Teile), groß (Ebene 7, ca. 20–35 Teile). | ✅ v0.1 |
| FR-4 | **Set einstellbar**: Auswahl des besessenen Sets bzw. freie Bestandsangabe je Teiltyp; der Generator verbaut ausschließlich vorhandene Teile. Start-Set: Baukasten maxi (213 Teile). | ✅ v0.1 |
| FR-5 | **Verrückte, spannende Bahnen**: Kurven, Kehren, Kurvenrutschen, Wenderutschen, Kreuzungen, Tunnel und Über-/Unterführungen; Spannungs- und Schwierigkeitsbewertung. | ✅ v0.1 |
| FR-6 | **Nachbauen & verifizieren**: Schritt-für-Schritt-Anleitung zum Nachbauen, automatischer Kugel-Check, danach Bewertung durch die Familie („läuft super" / „muss umgebaut werden") mit Verlauf. | ✅ v0.1 |
| FR-7 | **Stückliste**: gebrauchte vs. vorhandene Teile inkl. geschätzter Stütz-Bausteine, vor dem Bauen auslegen. | ✅ v0.1 |
| FR-8 | **Höhenprofil**: grafische Darstellung des Gefällesverlaufs, jede Rutsche = eine Baustein-Höhe Fall. | ✅ v0.1 |
| FR-9 | **pi-System-Unterstützung**: Elementtypen des neueren Hubelino-pi-Systems. | 🔜 Roadmap |
| FR-10 | **Bahn-Editor**: eigene Bahnen zeichnen und prüfen lassen. | 🔜 Roadmap |
| FR-11 | **PDF-Export** der Anleitung zum Ausdrucken. | 🔜 Roadmap |
| FR-12 | **3D-Vorschau** der Bahn: Echte Three.js-Szene mit massiven Vollziegel-Bahnelementen wie die Original-Teile (halbrunde, eingelassene Laufrinne, glatte Oberseiten ohne Noppen; Kehre/Wenderutsche mit Noppen-Podest in der Mitte), Noppen auf Grundplatte und Stützturm-Bausteinen, Tunneldach als aufgesetzter Ziegel mit 6 Noppen und halbrunder Ausnehmung, Trichter/Becher an Start/Ziel, Schattenwurf, voreingestellten Perspektiven (Anleitung, Draufsicht, Vogelperspektive, Seitansicht – die Draufsicht ist nur eine Perspektive derselben Szene), Drehung/Zoom per Buttons (kein Drag/Touch/Scroll) und Baufortschritt-Regler (Baustände). | ✅ v0.2 |
| FR-13 | **Fertige Bauanleitungen**: Feste, handentworfene Modelle ohne Zufall als eigener Tab „Fertige Anleitungen“ – mit 3D-Mini-Vorschau, derselben 3D-Ansicht, Schritt-für-Schritt-Anleitung, Stückliste und Höhenprofil wie generierte Bahnen. Offizielle Hubelino-Originalanleitungen werden wegen Urheberrechts verlinkt (hubelino.de/anleitungen), nicht kopiert. | ✅ v0.3 |
| FR-14 | **Riesige, fest hinterlegte Bahnen**: Drei große Bahnen mit **mindestens 200 Teilen** (206–212 Teile, 28–32 Etagen, 680–731 Noppen Strecke, 173–180 Über-/Unterführungen, 12–32 Tunneldächer). Die Teilefolgen stehen in einer eigenen **Bahn-Notation** (`src/trackTexts.js`) und werden von einem **Parser samt Prüfer** (`src/trackParser.js`) gelesen: Rastergrenzen, Kollisionen, Ebenenverlauf, Kanal-Anschluss, Tunneldach-Regeln und Set-Bestand werden vor dem Anzeigen geprüft. Die Mindestgröße von 200 Teilen ist in `npm test` festgeschrieben. Baubar mit der Sammlung XXL (3.4). | ✅ v0.5 |

## 2. Nichtfunktionale Anforderungen

- **Determinismus:** Gleicher (Größe, Stil, Bestand, Seed) ergibt immer denselben Plan. Grundlage: mulberry32-PRNG, seeded per String-Hash.
- **Robustheit:** Klemmende Generierungsläufe werden automatisch wiederholt (bis 250 Versuche pro Seed, danach bis zu 5 abgeleitete Seeds); scheitert alles, erscheint eine verständliche Meldung mit Handlungsvorschlag.
- **Prüfbarkeit:** Bahn-Parser und Prüfer (`src/trackParser.js`) sind pur und ohne UI-Abhängigkeit, damit sie im Browser und in Node laufen; `npm test` prüft damit Katalog, Notation, alle fertigen Bahnen und Stichproben des Generators.
- **Reine Engine:** `src/engine.js` enthält keine UI-Abhängigkeiten (pure Funktionen), damit sie testbar bleibt und später auch außerhalb von React (z. B. CLI, Server) laufen kann.
- **3D-Darstellung:** `src/track3d.js` baut die Geometrie rein aus Engine-Daten (pure Abhängigkeit: three.js); die 3D-Ansicht (`src/Scene3D.jsx`) ist von der Engine entkoppelt.
- **Lokal & offline:** Die App läuft vollständig im Browser ohne Backend; Bestand, Einstellungen und Verlauf werden lokal gespeichert (localStorage).
- **Kindgerechte Sprache:** UI-Texte für Kinder ab ca. 4–5 Jahren verständlich, mit Emojis und kurzen Sätzen.
- **Ehrlichkeit:** Der App sind ihre Grenzen bewusst (Stütztürme und Physik sind Schätzungen); die Familie ist die eigentliche Instanz der Verifikation.

## 3. Domänenmodell

### 3.1 Raster und Koordinaten

- Planung auf 2D-Stud-Raster (Draufsicht), Zellgröße 1 Noppe, Koordinaten als Ecken (Corner) eines Einheitsquadrats.
- Himmelsrichtungen: Ost (0), Süd (1), West (2), Nord (3). Ein Bahnelement wird definiert durch: Eintrittspunkt, Footprint (Rechteck im lokalen Frame), Ausstieg (Cursor + Drehung) und optional Gefälle.
- Kanonischer Zell-Schlüssel: Südwest-Ecke des Quadrats (wichtig, da die Ecke je nach Ausrichtung unterschiedlich liegt).

### 3.2 Ebenen (Höhen)

- Ebene = Anzahl Bausteine Stützhöhe. Das Startstück steht auf Ebene N (N = 3/5/7 je nach Größe), das Zielstück auf Ebene 0.
- Nur Rutschen (inkl. Kurven-/Wenderutschen) senken die Bahn, um genau eine Ebene. Aufwärts ist unmöglich.
- Ein Bahnelement belegt bei Gefälle beide Ebenen (L und L−1).

### 3.3 Teilekatalog (v0.1, klassisches Kugelbahn-System)

| Typ | Größe | Wirkung |
|-----|-------|---------|
| Kurze / Mittlere / Lange Bahn | 2×2 / 4×2 / 8×2 | flach, gerade |
| Kurve (rechts/links) | 2×2 | 90°-Bogen |
| Große Kurve (rechts/links) | 4×4 | weiter 90°-Bogen |
| Kehre | 6×6 | 180°, Richtungswechsel |
| Kreuzung | 2×2 | gerade, mit Querkanal |
| Kurze / Mittlere / Lange Rutsche | 2×2 / 4×2 / 8×2 | gerade, −1 Ebene |
| Kurvenrutsche (rechts/links) | 4×4 | 90°, −1 Ebene |
| Wenderutsche | 6×6 | 180°, −1 Ebene |
| Startstück / Zielstück | 2×2 | Terminal |
| Tunneldach | 3×2 | Deko auf Bahnen/Rutschen ab 4er-Länge |
| Bausteine | – | Stütztürme |

### 3.4 Set-Vorlagen

Die Vorlagen sind die klassischen Kugelbahn-Sets von [hubelino.de](https://hubelino.de/collections/kugelbahn) (Steckbaustein-System, nicht das pi-System). Die Stückzahlen je Teiltyp stammen aus den Lieferumfangs-Angaben zum jeweiligen Set; die Summe der Bahnelemente entspricht genau der Herstellerangabe.

Größen-Zuordnung: Die Bahnelemente heißen bei Hubelino nach ihrer Länge. Kurze Bahn/Rutsche 2×2 = **4er**, mittlere 4×2 = **8er**, lange 8×2 = **16er**; die Kurve 2×2 ist die *4er Kurve*, die 4×4-Kurve die *4x4er Kurve*. Links- und Rechtsrutsche (Kurvenrutsche) sowie Wenderutsche links/rechts fasst die App je zu einem Typ zusammen, Tunnel und Terminals zählen als eigene Teile.

| Element | App | mini 45 | basis 123 | maxi 213 | mega 585 | Bahnelemente 55 | Bahnelemente 128 |
|---------|-----|--------:|----------:|---------:|---------:|----------------:|-----------------:|
| 4er Bahn | `s2` | 2 | 8 | 12 | 19 | 8 | 12 |
| 8er Bahn | `s4` | 2 | 2 | 8 | 14 | 2 | 8 |
| 16er Bahn | `s8` | 0 | 3 | 4 | 12 | 4 | 8 |
| 4er Kurve | `c2` | 6 | 6 | 12 | 26 | 6 | 16 |
| 4x4er Kurve | `c4` | 2 | 7 | 8 | 13 | 8 | 12 |
| Kehre 180° | `w6` | 0 | 5 | 5 | 6 | 5 | 8 |
| Kreuzung | `x2` | 0 | 1 | 1 | 1 | 1 | 2 |
| 4er Rutsche | `r2` | 3 | 3 | 4 | 17 | 2 | 10 |
| 8er Rutsche | `r4` | 2 | 8 | 8 | 14 | 8 | 12 |
| 4x4er Kurvenrutsche | `cr4` | 0 | 0 | 8 | 18 | 0 | 16 |
| Wenderutsche 180° | `wr6` | 0 | 0 | 8 | 2 | 0 | 8 |
| 6er Tunnel | `tunnel` | 2 | 4 | 8 | 16 | 4 | 8 |
| Terminal | `terminal` | 2 | 3 | 4 | 4 | 3 | 4 |
| **Bahnelemente** | | **21** | **50** | **90** | **162** | **51** | **124** |
| Bausteine | `bricks` | 21 | 67 | 118 | 377 | 0 | 0 |
| Kugeln | `kugeln` | 2 | 4 | 4 | 26 | 4 | 4 |
| Teile im Set | | 45 | 123 | 213 | 585 | 55 | 128 |

- **Start-Vorlage:** Baukasten maxi (213 Teile).
- **Sammlung XXL** (`xxl-sammlung`): keine offizielle Schachtel, sondern die Sammlung, für die die Riesigen Bahnen gerechnet sind – 4× Baukasten mega + 2× Bahnelemente-Set 128 = 792 Bahnelemente, rund 3200 Bausteine, 24 Start-/Zielstücke, 80 Tunneldächer, 112 Kugeln. Die Zahl der Bausteine ist eine Schätzung für die hohen Stütztürme (bis 61 cm); sie lässt sich mit gewöhnlichen Duplo-Steinen auffüllen. Im Bestands-Tab steht sie als „Empfohlene Sammlung“, nicht als offizieller Set-Inhalt. Weil die Riesen bis 56 × 6 Noppen Grundfläche brauchen, gehören mehrere große Grundplatten (24 × 24) dazu – die sind in keinem Set enthalten und deshalb auch nicht im Bestand gezählt.
 Die frühere Schätzung „großes Set 352 Teile" ist nicht mehr enthalten; ein gespeicherter Bestand bleibt als „Eigener Bestand" erhalten.
- **Grundplatten** (mini 1, basis 2, maxi 1, mega 2) und die **18 Sonderbauteile** des mega-Sets (Trichter, Katapult, Schwinge, Wippe, Weiche, Kugelpumpe, Reflektor, Rohr, Kugelführung) sind nicht modelliert und tauchen in der Teileliste nicht auf.
- **Nicht enthalten** sind die Erweiterungs-Sets (Trichter, Schwinge, Katapult, Wippe, Weiche, Kugelpumpe, Rutsche, Hammerschlag, Kugelfalle) und die ältere KiGa-Reihe: Sie bestehen überwiegend aus Sonderteilen, die die Engine nicht verplant.
- Die Familie kann jede Zahl im Tab „Mein Bestand" korrigieren (inkl. Duplo-Zugabe); damit wird die Vorlage automatisch zu „Eigener Bestand".

### 3.5 Fertige Modelle (src/models.js)

Feste, handentworfene Bahnen ohne Zufall (FR-13, FR-14). Ein Modell ist eine Folge von Teil-Schlüsseln aus dem Teilekatalog (3.3); der Builder `buildModelPlan()` reicht den Cursor wie der Generator von Teil zu Teil weiter und erzeugt denselben Plan-Datentyp (inkl. Kanal-Polylinien, Stütztürmen, Höhenprofil, Statistik). Fertige Modelle nutzen dadurch dieselben Ansichten (3D, Schritte, Stückliste) wie generierte Bahnen.

- **Zwei Quellen:** kleine und mittlere Bahnen als handentworfene Folge (Array in `models.js`), die großen Bahnen als Text in der **Bahn-Notation** (`src/trackTexts.js`, FR-14).
- **Format (Array):** `id`, `name`, `desc`, `set` (Preset aus 3.4), `start` = [x, y, Richtung, Start-Ebene], `sequence` (beginnt mit `start`, endet mit `end`), optional `tunnels` (Indizes in `sequence` für feste Tunneldächer; ohne Angabe vergibt `finalize` wie beim Generator zufällig).
- **Bahn-Notation (Text):** zeilenweise `id:`, `name:`, `beschreibung:`, `set:`, `start: Spalte Reihe Richtung Ebene`, `teile: …` und `tunnel: 3 9 14`; `#` ist Kommentar, `s8*3` heißt „Teil dreimal“, Zeilen ohne Schlüssel setzen `teile`/`tunnel` fort. Richtung als `o/ost`, `s/süd`, `w/west`, `n/nord` oder `0–3`. Details im Kopf von `src/trackParser.js`.
- **Prüfer:** `parseTrack()` meldet Notationsfehler mit Zeilennummer. `traceModel()` rechnet die Folge anschließend Teil für Teil auf dem Raster nach – wie `buildModelPlan()` sie verplant: Rastergrenzen, Kollisionen (gleiche oder benachbarte Ebene verboten), Ebenen-Monotonie bis Ebene 0, Kanal-Anschluss (Ausgang n = Einstieg n+1), Tunneldach nur auf Teilen mit `tun` (mittlere/lange Bahn/Rutsche), Bestand je Teiltyp inklusive Tunneldächern. `validatePlan()` prüft danach den fertigen Plan (Höhenprofil endet auf Ebene 0, Bounding-Box, Statistik, Stütztürme, Bestand) und hinterlegt Warnungen (z. B. lange Flachstrecke) als `plan.checks` für die Anzeige.
- **Aufbau der Riesen (Etagen-Karussell):** Jede Etage ist eine Reihe mit einer Rutsche; am Reihenende dreht die **Wenderutsche** (`wr6`) um 180° und fällt eine Ebene. Zusammen sind das zwei Ebenen pro Etage, deshalb liegen Reihen derselben Spur vier Ebenen auseinander – Rutschen (die zwei Ebenen belegen) stören sich nicht, und der Prüfer akzeptiert die Staffelung. Reihen aus kurzen Teilen (4er) halten dabei die Flachstrecken zwischen zwei Rutschen kurz, obwohl die Bahn über 200 Teile hat.
- **Warum 200 Teile so hoch bauen:** Höhe = Zahl der Rutschen. Bei etwa 680–730 Noppen Strecke und einer Rutsche alle ~20 Noppen ergibt das 28–32 Etagen (53–61 cm). Weniger Etagen hieße längere Flachstrecken, mehr Etagen einen noch höheren Turm.
- **Schwelle „lange Flachstrecke“:** von 14 auf **24 Noppen** (rund 38 cm) angehoben. Auf dem glatten Kanal rollt die Kugel nach einer Rutsche deutlich weiter als 38 cm; erst ab 40 Noppen warnt der Prüfer nachdrücklich. Die fünf kleinen Modelle (16 Noppen) sind damit ohne Hinweis.
- **Fehlerverhalten:** Ist eine Bahn fehlerhaft, zeigt ihre Modellkarte die Meldung des Prüfers; die übrige Bibliothek bleibt nutzbar. Ein Fehler in der Notation kostet nie den ganzen Tab.
- **Tests:** `npm test` (`scripts/check-tracks.mjs`) prüft Teilekatalog, alle Notations-Texte, alle Modelle (bauen, nachrechnen, Determinismus, Bestand), Parser-Negativfälle (Kollision, falsche Ebene, Tunnel auf Kurve, Rand, Bestand) und Stichproben des Zufallsgenerators.
- **Koordinaten:** werden so normalisiert, dass die Bounding-Box bei (0,0) beginnt – daraus entstehen die Positionsangaben (Spalte/Reihe) in der Schritt-für-Schritt-Anleitung.
- **Urheberschutz:** Die offiziellen Hubelino-Originalanleitungen (PDFs) sind urheberrechtlich geschützt und werden im Tab verlinkt (hubelino.de/anleitungen), nicht kopiert. Die enthaltenen Modelle sind eigene Entwürfe im Hubelino-Stil; lizenzierte Original-Daten könnten im gleichen Format ergänzt werden.

## 4. Algorithmus (Kurzfassung)

1. **Clampen:** Start-Ebene ≤ verfügbare Rutschen; Ziel-Länge ≤ Bestand.
2. **Versuch (bis 250× pro Seed):** Zufälliger Startpunkt + Richtung (mit Platz-Prüfung nach vorn), dann gewichteter Random Walk:
   - Kandidaten = alle Teiltypen mit Bestand, die kollisionsfrei und im Raster passen (Wand-Abstand fließt als Faktor ins Gewicht ein)
   - **Gefälle-Budget** je Ebene steuert, wann Rutschen bevorzugt werden; Abwechslungs- und Gießen-vermeiden-Gewichte formen den Verlauf; Stile (kurvenreich, rasant) verschieben die Gewichte
   - Auf Ebene 0: kurzer Auslauf, dann Zielstück (passt es nicht: weiterlaufen oder Versuch abbrechen); Mindest- und Maximallänge werden durchgesetzt
3. **Kollisionen:** gleiche Zelle auf gleicher oder benachbarter Ebene ist verboten; Abstand ≥ 2 Ebenen = erlaubte Über-/Unterführung (zählt als Spannungspunkt).
4. **Finalisierung:** Tunnel auf lange Bahnen/Rutschen, Stütztürme (Abstand ≥ 3 Noppen, lange Teile beidseitig, Warnung wenn Bahn darunter durchläuft → versetzen), Baustein-Bedarf (×1,15 Puffer), Kanal-Polylinien für Plan/Animation, Höhenprofil, Statistik, Spannungs-/Schwierigkeitswert, Bahnname.
5. **Validierung (bei der Entwicklung, heute `npm test`):** Besitz-Grenzen, Kollisionsfreiheit, Ebenen-Monotonie (endet auf 0), Kanal-Kontinuität (Ausstieg n = Eintritt n+1), Rastergrenzen; über hunderte Seeds je Größe/Set-Kombination geprüft.

## 5. Verifikations-Loop (Mensch & App)

1. App erzeugt Plan + Checks.
2. Familie baut nach, lässt Kugeln rollen.
3. Familie bewertet in der App (🏆/🔧) → Verlauf mit Seed.
4. Erkenntnisse (z. B. „Rutsche X ist zu steil", „Auslauf zu lang") → als neue Heuristik in die Engine oder als Issue im Repository.

## 6. Offene Punkte / bekannte Grenzen

- Stütztürme und Baustein-Bedarf sind Schätzungen (freies Bauen wie im Original).
- Kugel-Check ist eine Heuristik, keine Physiksimulation (siehe Roadmap).
- pi-System-Elemente fehlen (FR-9).
- Set-Vorlagen folgen den Set-Inhaltsangaben von hubelino.de, bleiben aber Näherungen: Die App zählt Kurvenrutsche und Wenderutsche ohne Links/Rechts und kennt keine Grundplatten und Sonderbauteile (siehe 3.4). Bei Abweichung Zahlen im Bestands-Tab korrigieren.
