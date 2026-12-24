# 🎢 Marvelous Marbles

**Zufällige, spannende Bauanleitungen für Hubelino-kompatible Kugelbahnen, die genau zu eurem Bausteine-Bestand passen.**

Ein Familienprojekt: Der Generator erfindet Kugelbahn-Baupläne im Stil der offiziellen Anleitungen, die Familie baut sie nach, prüft sie mit echten Kugeln und sagt, ob die Bahn gut war. Aus dem Feedback lernen wir für die nächste Bahn.

> **Hinweis:** Inoffizielles Fan-Projekt. Hubelino ist eine Marke der Hubelino GmbH; dieses Projekt steht in keiner Verbindung dazu. Es funktioniert mit jedem steckbausteinkompatiblen Kugelbahn-System (Hubelino, Duplo-Kombinationen etc.).

---

## Anforderungen & Vision

Diese Anforderungen sind die ursprüngliche Familien-Wunschliste (Dezember 2026). Sie sind der Maßstab für alles, was hier eingebaut wird. Die detaillierte Ausarbeitung mit Status steht in **[docs/SPEC.md](docs/SPEC.md)**.

1. **Bauplan wie im Original:** Die Website zeigt die Bausteine als fertigen Bauplan, so wie die Hubelino-Anleitungen auf deren Webseite.
2. **Immer neue Ideen:** Die App muss per Zufall immer neue Baupläne, Ideen und ganze Bauwerke generieren, uns gehen nie die Anleitungen aus.
3. **Verrückt & spannend:** Die Bahnen sollen überraschend, spannend und interessant sein (Kurven, Kehren, Tunnel, Über- und Unterführungen).
4. **Größe einstellbar:** klein, mittel, groß.
5. **Set einstellbar:** Auswahl des Hubelino-Sets, das man besitzt (Start: Baukasten maxi). Der Generator verbaut nur vorhandene Teile.
6. **Nachbauen & verifizieren:** Wir bauen die Pläne nach und sagen der App, ob sie eine gute Idee waren oder was verbessert werden muss.

## Features (Stand v0.1)

- 🎲 **Zufallsgenerator** mit Namen, Spannungs- und Schwierigkeitswert pro Bahn
- 🗺️ **Bauplan-Ansicht**: Echte 3D-Ansicht mit Three.js – Bahnelemente mit profilgetreuem Laufkanal, Noppen, Baustein-Stütztürmen, Tunneldächern, Gefälle und rollender Kugel, mit vier Perspektiven (Anleitung, Draufsicht, Vogelperspektive, Seitansicht), Drehung und Zoom per Buttons (kein Drag/Scroll) und Baufortschritt-Regler – plus klassische Draufsicht mit farbigen Bahnelementen, Laufrichtungs-Pfeilen, Ebenen-Nummern, Stütztürmen und Tunneln
- 🧱 **Schritt-für-Schritt-Anleitung**: Phase Stütztürme, dann jedes Teil einzeln mit Position (Spalte/Reihe), Ausrichtung, Ebene und Mini-Karte mit Hervorhebung
- 📋 **Stückliste**: gebraucht vs. vorhanden, inklusive geschätzter Stütz-Bausteine
- 🔍 **Kugel-Check**: automatische Prüfungen (stets abwärts, keine Kollisionen, keine zu langen Flachstrecken)
- 🏆 **Verifikation & Verlauf**: Bewertung gebauter Bahnen, jede Bahn über ihren Code jederzeit exakt reproduzierbar
- 📖 **Fertige Bauanleitungen**: Feste Modell-Bibliothek (5 eigene Entwürfe von mini bis mega) mit Mini-Vorschau, 2D-/3D-Ansicht, Schritt-für-Schritt und Stückliste – plus Link zu den offiziellen Hubelino-Original-PDFs (urheberrechtlich geschützt, daher verlinkt statt kopiert)
- 🧰 **Bestandsverwaltung**: Set-Vorlagen der originalen Hubelino-Kugelbahn-Sets (Baukasten mini/basis/maxi/mega, Bahnelemente-Set 55 und 128) und freie Zähler je Teiltyp
- 🐭🦊🐲 **Größen** klein/mittel/groß und **Stile** (gemischt, kurvenreich, rasant)

## Schnellstart

```bash
npm install
npm run dev      # Entwicklungsserver
npm run build    # Produktions-Build nach dist/
npm run preview # Build lokal ansehen
```

## Projektstruktur

```
marvelous-marbles/
├── docs/
│   └── SPEC.md        # Anforderungen, Domänenmodell, Algorithmus, Roadmap
├── src/
│   ├── engine.js      # Kern: Geometrie, Kollisionsprüfung, Zufallsgenerator (pure Logik, kein React)
│   ├── models.js      # Fertige Bauanleitungen: Modell-Daten + Builder (nutzt die Engine)
│   ├── track3d.js     # 3D-Geometrie der Bahnelemente (Three.js, aus Engine-Daten)
│   ├── Scene3D.jsx    # 3D-Ansicht: Kamera, Licht, Orbit-Steuerung, rollende Kugel
│   ├── App.jsx        # UI: Bauplan, fertige Anleitungen, Schritt-für-Schritt, Stückliste, Bestand, Verlauf
│   ├── main.jsx       # Einstieg
│   └── index.css      # Tailwind-Einbindung
├── index.html
├── package.json
├── vite.config.js
├── tailwind.config.js
└── postcss.config.js
```

## Wie der Generator funktioniert (Kurzfassung)

Die Engine plant auf einem Duplo-Stud-Raster (Draufsicht) mit Ebenen: Jedes Bahnelement hat einen footprint, Ein- und Ausstieg sowie ein Gefälle (Rutschen senken die Bahn um eine Baustein-Höhe). Ein gewichteter Random Walk läuft vom Startstück auf Ebene N bis zum Zielstück auf Ebene 0:

- **Gefälle-Planung** verteilt die Rutschen gleichmäßig über die Strecke (Budget je Ebene), damit die Kugel in Schwung bleibt
- **Kollisionsprüfung** verhindert Überlappungen auf gleicher Ebene und sorgt für mindestens eine Baustein-Höhe Abstand bei Kreuzungen (Über-/Unterführungen sind ausdrücklich erlaubt und erwünscht)
- **Bestands-Grenzen**: Es werden nur Teile verbaut, die im eigenen Set vorhanden sind
- **Retry**: Klemmt der Weg (eingemauert, kein Zielplatz), startet der Versuch neu (deterministisch über Seed)
- **Finalisierung**: Stütztürme, Tunnel, Höhenprofil, Stückliste, Spannungswert und Bahnname

Details und Regeln: **[docs/SPEC.md](docs/SPEC.md)**

## Roadmap

Ideen für später (Reihenfolge offen):

- [ ] Hubelino **pi-System**-Elemente als weitere Teiltypen
- [ ] Bahn-Editor: eigene Bahnen zeichnen und vom Kugel-Check prüfen lassen
- [ ] 3D-Vorschau der Bahn (drei.js)
- [ ] PDF-Export der Schritt-für-Schritt-Anleitung zum Ausdrucken
- [ ] Bessere Kugel-Physik (Geschwindigkeitsmodell je Bahnelement)
- [ ] Fotos gebauter Bahnen ans Verlauf-Ergebnis anhängen
- [ ] Mehrspieler-Modus: zwei Bahnen mit gemeinsamem Ziel

## Sicherheitshinweis

Alle Pläne sind Vorschläge. Stütztürme immer so bauen, dass nichts kippen kann, und bei kleinen Kindern auf stabile Bauweise achten.

---

*Frohes Kugelbahn-Bauen!* ⚽
