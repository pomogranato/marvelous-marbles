/* ============================================================
   Fertige Bauanleitungen

   Zwei Quellen, ein Plan-Datentyp:

   - HANDENTWORFENE Bahnen als feste Teilefolge (MODELS unten),
   - GROSSE Bahnen aus der Bahn-Notation (src/trackTexts.js), die
     beim Start geparst werden.

   Der Builder verplant die Folge wie der Zufallsgenerator (Cursor
   wird von Teil zu Teil weitergereicht) und erzeugt denselben
   Plan-Datentyp wie generateAny(), so dass Bauplan, 3D-Ansicht,
   Schritt-für-Schritt, Stückliste und Höhenprofil unverändert
   weiterverwendet werden.

   Modell-Format:
     id        eindeutige Kennung
     name      Anzeigename
     desc      Kurzbeschreibung
     set       Preset-Schlüssel aus PRESETS (Set, in das das Modell passt)
     start     [x, y, richtung, startEbene] – richtung: 0=Ost, 1=Süd, 2=West, 3=Nord
     sequence  Teil-Schlüssel aus D, beginnend mit "start", endend mit "end"
     tunnels   optional: Indizes in sequence, die ein Tunneldach bekommen

   Jede Folge wird vor dem Bauen von traceModel() nachgerechnet
   (Kollisionen, Ebenen, Kanal-Anschluss, Bestand) und der fertige
   Plan von validatePlan() geprüft. Fehler landen als Meldung auf
   der Modellkarte statt in einem kaputten Bauplan.

   Hinweis: Die offiziellen Hubelino-Originalanleitungen sind
   urheberrechtlich geschützt und werden hier verlinkt, nicht kopiert
   (siehe Tab "Fertige Anleitungen" in App.jsx). Die Modelle hier sind
   eigene Entwürfe im Hubelino-Stil.
   ============================================================ */

import { PRESETS, finalize, mulberry32, hashStr } from "./engine.js";
import { parseTrack, traceModel, validatePlan } from "./trackParser.js";
import { TRACK_TEXTS } from "./trackTexts.js";

const HANDMADE = [
  {
    id: "erste-runde",
    name: "Erste Runde",
    desc: "Kleine Treppen-Bahn für den Anfang: zwei Rutschen, vier Kurven, ganz ohne Kreuzungen.",
    set: "mini45",
    start: [0, 0, 0, 2],
    sequence: ["start", "s2", "c2r", "r2", "c2l", "s2", "c2r", "r2", "c2l", "end"],
    tunnels: [],
  },
  {
    id: "schlangenweg",
    name: "Schlangenweg",
    desc: "Schlängelt sich über drei Ebenen, mit großer Kehre und weiten Kurven.",
    set: "basis123",
    start: [0, 0, 0, 3],
    sequence: ["start", "s4", "c4r", "r4", "c4l", "s2", "w6", "r4", "c4l", "s2", "r2", "c2r", "s2", "end"],
    tunnels: [3, 7],
  },
  {
    id: "wilde-achterbahn",
    name: "Wilde Achterbahn",
    desc: "Vier Ebenen, Wenderutsche und mehrere Über-/Unterführungen – hier kreuzt sich die Bahn selbst!",
    set: "maxi213",
    start: [0, 0, 0, 4],
    sequence: ["start", "s8", "cr4r", "s4", "wr6", "r4", "c4r", "s2", "cr4l", "s2", "end"],
    tunnels: [1],
  },
  {
    id: "tunnel-strecke",
    name: "Tunnel-Strecke",
    desc: "Lange Geraden, drei Tunnel und ein Kreuzungs-Teil: Zum Schluss fährt die Kugel unter der Start-Geraden hindurch!",
    set: "maxi213",
    start: [0, 0, 0, 3],
    sequence: ["start", "s8", "x2", "r4", "c4r", "s4", "r2", "c2r", "s4", "r4", "c2r", "s2", "s8", "c2l", "s2", "end"],
    tunnels: [1, 5, 9],
  },
  {
    id: "mega-wirbel",
    name: "Mega-Wirbel",
    desc: "Fünf Ebenen spiralförmig ineinander: Die Bahn windet sich um sich selbst nach unten.",
    set: "mega585",
    start: [0, 0, 0, 5],
    sequence: ["start", "s8", "c4r", "r4", "c4r", "r4", "c4r", "r4", "c4r", "r2", "c2r", "r2", "c2l", "s2", "end"],
    tunnels: [1],
  },
];

/* Große Bahnen aus der Bahn-Notation. Scheitert das Lesen, bleibt das
   Modell in der Liste (die Karte zeigt dann die Fehlermeldung), damit
   ein Tippfehler in einer Bahn nicht die ganze Bibliothek kostet. */
function parseTextTracks() {
  return TRACK_TEXTS.map((text, i) => {
    const parsed = parseTrack(text);
    const model = { ...parsed.model, parsed };
    if (!parsed.ok) {
      model.id = model.id || "bahn-" + (i + 1);
      model.name = model.name || "Bahn " + (i + 1);
      model.desc = model.desc || "Diese Bahn konnte nicht gelesen werden.";
      model.set = PRESETS[model.set] ? model.set : "mega585";
    }
    return model;
  });
}

export const MODELS = [...HANDMADE, ...parseTextTracks()];

/* Verplant ein Modell und liefert denselben Plan-Datentyp wie generateAny().
   Bei Entwurfsfehlern (Notation, Kollision, falsches Set, endet nicht auf
   Ebene 0) wird { error } zurückgegeben. */
export function buildModelPlan(model) {
  if (model.parsed && !model.parsed.ok) {
    return { error: "Bahn-Notation: " + model.parsed.errors.join(" ") };
  }
  const preset = PRESETS[model.set];
  if (!preset) return { error: "Modell „" + model.name + "“: Das Set „" + model.set + "“ ist unbekannt." };
  const inv = preset.inv;

  const trace = traceModel(model);
  if (!trace.ok) {
    return { error: "Modell „" + model.name + "“: " + trace.errors.join(" ") };
  }

  const rng = mulberry32(hashStr(model.id));
  const plan = finalize(
    { pieces: trace.pieces, used: trace.used, occ: trace.occupancy, maxFlat: trace.maxFlat, startLevel: trace.startLevel },
    inv, rng, model.tunnels,
  );
  plan.name = model.name;

  /* Koordinaten so verschieben, dass die Bounding-Box bei (0,0) beginnt –
     daraus werden die Positionsangaben (Spalte/Reihe) in der Anleitung. */
  const x0 = plan.bbox[0], y0 = plan.bbox[1];
  const shift = (pt) => [pt[0] - x0, pt[1] - y0];
  for (const p of plan.pieces) {
    p.ox -= x0; p.oy -= y0;
    p.entry = shift(p.entry);
    if (p.exitPt) p.exitPt = shift(p.exitPt);
    p.chan = p.chan.map(shift);
    p.path = p.path.map((s) => s.line
      ? { line: [shift(s.line[0]), shift(s.line[1])] }
      : { arc: { c: shift(s.arc.c), r: s.arc.r, a0: s.arc.a0, a1: s.arc.a1 } });
    p.cells = p.cells.map(shift);
    p.bx -= x0; p.by -= y0;
  }
  for (const t of plan.towers) t.cell = shift(t.cell);
  plan.bbox = [0, 0, plan.bbox[2], plan.bbox[3]];

  const checks = validatePlan(plan, inv);
  if (!checks.ok) {
    return { error: "Modell „" + model.name + "“ ist nicht baubar: " + checks.errors.join(" ") };
  }

  plan.checks = { ok: checks.ok, errors: checks.errors, warnings: checks.warnings };
  plan.isModel = true;
  plan.modelId = model.id;
  plan.modelDesc = model.desc;
  plan.set = model.set;
  return plan;
}
