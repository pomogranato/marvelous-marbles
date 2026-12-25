/* ============================================================
   Fertige Bauanleitungen (feste, handentworfene Modelle)

   Jedes Modell ist eine feste Folge von Bahnelementen. Der Builder
   verplant die Folge wie der Zufallsgenerator (Cursor wird von Teil
   zu Teil weitergereicht) und erzeugt denselben Plan-Datentyp wie
   generateAny(), so dass Bauplan, 3D-Ansicht, Schritt-für-Schritt,
   Stückliste und Höhenprofil unverändert weiterverwendet werden.

   Modell-Format:
     id        eindeutige Kennung
     name      Anzeigename
     desc      Kurzbeschreibung
     set       Preset-Schlüssel aus PRESETS (Set, in das das Modell passt)
     start     [x, y, richtung, startEbene] – richtung: 0=Ost, 1=Süd, 2=West, 3=Nord
     sequence  Teil-Schlüssel aus D, beginnend mit "start", endend mit "end"
     tunnels   optional: Indizes in sequence, die ein Tunneldach bekommen

   Hinweis: Die offiziellen Hubelino-Originalanleitungen sind
   urheberrechtlich geschützt und werden hier verlinkt, nicht kopiert
   (siehe Tab "Fertige Anleitungen" in App.jsx). Die Modelle hier sind
   eigene Entwürfe im Hubelino-Stil.
   ============================================================ */

import { D, PRESETS, tryPlace, finalize, mulberry32, hashStr, tp, ndir } from "./engine";

const GRID = 200; // interne Rastergröße beim Verplanen
const OFF = 100;  // Offset, damit auch negative Design-Koordinaten passen

export const MODELS = [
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

/* Verplant ein Modell und liefert denselben Plan-Datentyp wie generateAny().
   Bei Entwurfsfehlern (Kollision, falsches Set, endet nicht auf Ebene 0)
   wird { error } zurückgegeben. */
export function buildModelPlan(model) {
  const preset = PRESETS[model.set];
  const inv = preset ? preset.inv : {};
  const occ = new Map(), used = {};
  const pieces = [];
  let ox = model.start[0] + OFF, oy = model.start[1] + OFF, dir = model.start[2], level = model.start[3];
  const startLevel = level;
  let flat = 0, maxFlat = 0;

  for (let i = 0; i < model.sequence.length; i++) {
    const k = model.sequence[i];
    const def = D[k];
    if (!def) return { error: "Modell " + model.id + ": Unbekanntes Teil „" + k + "“." };
    const p = tryPlace(def, ox, oy, dir, level, occ, GRID, GRID);
    if (!p) return { error: "Modell „" + model.name + "“: Teil " + (i + 1) + " (" + def.name + ") passt nicht – Kollision oder Rand." };
    for (const key of p.cells) { let s = occ.get(key); if (!s) occ.set(key, s = new Set()); for (const l of p.levels) s.add(l); }
    used[def.inv || "terminal"] = (used[def.inv || "terminal"] || 0) + 1;
    pieces.push({
      k, ox, oy, dir, level, drop: def.drop, len: def.len, crossing: p.crossing, def,
      cells: p.cells.map((key) => key.split(",").map(Number)),
    });
    maxFlat = Math.max(maxFlat, flat);
    flat = def.drop ? 0 : flat + def.len;
    level -= def.drop;
    if (def.exit) {
      const ne = tp([def.exit[0], def.exit[1]], dir, [ox, oy]);
      ox = ne[0]; oy = ne[1]; dir = ndir(dir, def.exit[2]);
    }
  }

  if (pieces[0].k !== "start" || pieces[pieces.length - 1].k !== "end") {
    return { error: "Modell „" + model.name + "“: Die Folge muss mit start beginnen und mit end aufhören." };
  }
  if (level !== 0) {
    return { error: "Modell „" + model.name + "“: Endet auf Ebene " + level + " statt 0 – Rutschen und Start-Ebene passen nicht zusammen." };
  }
  for (const k of Object.keys(used)) {
    if (used[k] > (inv[k] || 0)) {
      return { error: "Modell „" + model.name + "“: Braucht " + used[k] + "× " + k + ", im Set " + model.set + " sind nur " + (inv[k] || 0) + "." };
    }
  }

  const rng = mulberry32(hashStr(model.id));
  const plan = finalize({ pieces, used, occ, maxFlat, startLevel }, inv, rng, model.tunnels);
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

  plan.isModel = true;
  plan.modelId = model.id;
  plan.modelDesc = model.desc;
  plan.set = model.set;
  return plan;
}
