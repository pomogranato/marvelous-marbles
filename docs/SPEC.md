# Spec: Marvelous Marbles

**Zweck:** Zufällige Kugelbahn-Baupläne für steckbausteinkompatible Kugelbahnsysteme (insbesondere Hubelino), abgestimmt auf den tatsächlichen Teile-Bestand einer Familie, als bebilderte Schritt-für-Schritt-Anleitung zum Nachbauen und Verifizieren.

**Status: v0.1** (erstes Release). Diese Spec ist lebendig: Neue Anforderungen und Erkenntnisse aus dem Nachbauen fließen hier ein.

---

## 1. Funktionale Anforderungen

Die ersten sechs Anforderungen sind die ursprüngliche Familien-Wunschliste vom 24.12.2026 (Weihnachtsprojekt).

| ID | Anforderung | Status |
|----|-------------|--------|
| FR-1 | **Bauplan-Darstellung**: Die App zeigt einen fertigen Bauplan mit dargestellten Bausteinen, im Stil der offiziellen Hubelino-Anleitungen auf deren Webseite (Draufsicht, Teile farbig, Laufrichtung, Ebenen). | ✅ v0.1 |
| FR-2 | **Zufallsgenerator**: Per Zufall (Seed) werden immer neue Bahnen, Ideen und Bauwerke erzeugt; die Anleitungen gehen nie aus. Jede Bahn ist über einen kurzen Code exakt reproduzierbar. | ✅ v0.1 |
| FR-3 | **Größe einstellbar**: klein (Start Ebene 3, ca. 10–15 Teile), mittel (Ebene 5, ca. 15–25 Teile), groß (Ebene 7, ca. 20–35 Teile). | ✅ v0.1 |
| FR-4 | **Set einstellbar**: Auswahl des besessenen Sets bzw. freie Bestandsangabe je Teiltyp; der Generator verbaut ausschließlich vorhandene Teile. Start-Set: großes Set (Baukasten, 352 Teile). | ✅ v0.1 |
| FR-5 | **Verrückte, spannende Bahnen**: Kurven, Kehren, Kurvenrutschen, Wenderutschen, Kreuzungen, Tunnel und Über-/Unterführungen; Spannungs- und Schwierigkeitsbewertung. | ✅ v0.1 |
| FR-6 | **Nachbauen & verifizieren**: Schritt-für-Schritt-Anleitung zum Nachbauen, automatischer Kugel-Check, danach Bewertung durch die Familie („läuft super" / „muss umgebaut werden") mit Verlauf. | ✅ v0.1 |
| FR-7 | **Stückliste**: gebrauchte vs. vorhandene Teile inkl. geschätzter Stütz-Bausteine, vor dem Bauen auslegen. | ✅ v0.1 |
| FR-8 | **Höhenprofil**: grafische Darstellung des Gefällesverlaufs, jede Rutsche = eine Baustein-Höhe Fall. | ✅ v0.1 |
| FR-9 | **pi-System-Unterstützung**: Elementtypen des neueren Hubelino-pi-Systems. | 🔜 Roadmap |
| FR-10 | **Bahn-Editor**: eigene Bahnen zeichnen und prüfen lassen. | 🔜 Roadmap |
| FR-11 | **PDF-Export** der Anleitung zum Ausdrucken. | 🔜 Roadmap |
| FR-12 | **3D-Vorschau** der Bahn. | 🔜 Roadmap |

## 2. Nichtfunktionale Anforderungen

- **Determinismus:** Gleicher (Größe, Stil, Bestand, Seed) ergibt immer denselben Plan. Grundlage: mulberry32-PRNG, seeded per String-Hash.
- **Robustheit:** Klemmende Generierungsläufe werden automatisch wiederholt (bis 250 Versuche pro Seed, danach bis zu 5 abgeleitete Seeds); scheitert alles, erscheint eine verständliche Meldung mit Handlungsvorschlag.
- **Reine Engine:** `src/engine.js` enthält keine UI-Abhängigkeiten (pure Funktionen), damit sie testbar bleibt und später auch außerhalb von React (z. B. CLI, Server) laufen kann.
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

- **Großes Set (Baukasten, 352 Teile):** je 16× kurze/mittlere/lange Bahnen und Rutschen, 16× Kurven 2×2, 16× Große Kurven 4×4, 12× Kehren, 8× Kurvenrutschen, 2× Wenderutschen, 2× Kreuzungen, 8× Tunneldächer, 8× Start-/Zielstücke, 168 Bausteine, 15 Kugeln.
- **Erweiterungs-Set (156 Bahnelemente):** siehe `PRESETS` in `src/engine.js`.
- **Kleines Set (Schätzung):** anpassbar.
- Stückzahlen stammen aus öffentlichen Set-Inhaltsangaben; Familie kann jede Zahl im Tab „Mein Bestand" korrigieren (inkl. Duplo-Zugabe).

## 4. Algorithmus (Kurzfassung)

1. **Clampen:** Start-Ebene ≤ verfügbare Rutschen; Ziel-Länge ≤ Bestand.
2. **Versuch (bis 250× pro Seed):** Zufälliger Startpunkt + Richtung (mit Platz-Prüfung nach vorn), dann gewichteter Random Walk:
   - Kandidaten = alle Teiltypen mit Bestand, die kollisionsfrei und im Raster passen (Wand-Abstand fließt als Faktor ins Gewicht ein)
   - **Gefälle-Budget** je Ebene steuert, wann Rutschen bevorzugt werden; Abwechslungs- und Gießen-vermeiden-Gewichte formen den Verlauf; Stile (kurvenreich, rasant) verschieben die Gewichte
   - Auf Ebene 0: kurzer Auslauf, dann Zielstück (passt es nicht: weiterlaufen oder Versuch abbrechen); Mindest- und Maximallänge werden durchgesetzt
3. **Kollisionen:** gleiche Zelle auf gleicher oder benachbarter Ebene ist verboten; Abstand ≥ 2 Ebenen = erlaubte Über-/Unterführung (zählt als Spannungspunkt).
4. **Finalisierung:** Tunnel auf lange Bahnen/Rutschen, Stütztürme (Abstand ≥ 3 Noppen, lange Teile beidseitig, Warnung wenn Bahn darunter durchläuft → versetzen), Baustein-Bedarf (×1,15 Puffer), Kanal-Polylinien für Plan/Animation, Höhenprofil, Statistik, Spannungs-/Schwierigkeitswert, Bahnname.
5. **Validierung (bei der Entwicklung):** Besitz-Grenzen, Kollisionsfreiheit, Ebenen-Monotonie (endet auf 0), Kanal-Kontinuität (Ausstieg n = Eintritt n+1), Rastergrenzen; über hunderte Seeds je Größe/Set-Kombination geprüft.

## 5. Verifikations-Loop (Mensch & App)

1. App erzeugt Plan + Checks.
2. Familie baut nach, lässt Kugeln rollen.
3. Familie bewertet in der App (🏆/🔧) → Verlauf mit Seed.
4. Erkenntnisse (z. B. „Rutsche X ist zu steil", „Auslauf zu lang") → als neue Heuristik in die Engine oder als Issue im Repository.

## 6. Offene Punkte / bekannte Grenzen

- Stütztürme und Baustein-Bedarf sind Schätzungen (freies Bauen wie im Original).
- Kugel-Check ist eine Heuristik, keine Physiksimulation (siehe Roadmap).
- pi-System-Elemente fehlen (FR-9).
- Set-Vorlagen beruhen auf Händlerangaben; bei Abweichung Zahlen im Bestands-Tab korrigieren.
