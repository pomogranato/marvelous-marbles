/* ============================================================
   Bahn-Notation: Parser und Prüfer

   Eine Bahn lässt sich als Text beschreiben (Notation unten). Der
   Parser liest diesen Text, der Prüfer rechnet die Teilefolge Zelle
   für Zelle nach – genau wie buildModelPlan() sie später verplant.
   Damit fällt jeder Entwurfsfehler (Kollision, falsche Ebene,
   fehlendes Teil, Kanal-Lücke, zu wenig Bestand) als Meldung auf,
   bevor eine Anleitung angezeigt wird.

   Notation (zeilenweise, # = Kommentar):
     id: giga-schnecke            eindeutige Kennung (Pflicht)
     name: Giga-Schnecke          Anzeigename (Pflicht)
     beschreibung: Text           Kurzbeschreibung (optional, Alias: desc)
     set: mega585                 Set-Vorlage aus pieces.json (Pflicht)
     start: 0 0 ost 7             Spalte Reihe Richtung Start-Ebene
                                  Richtung: o/ost, s/süd, w/west, n/nord oder 0–3
     teile: start s8*2 c4r r4 ... Teilefolge, ein Teil pro Token,
                                  s8*3 = s8 dreimal; mehrzeilig möglich
     tunnel: 3 12 20              optionale Indizes in die Teilefolge
                                  (nur Teile mit Tunneldach, s4/s8/r4/r8)

   Fortsetzungszeilen ohne Schlüssel (z. B. „s2 c2r r2“) gehören
   immer zum zuletzt geöffneten Abschnitt teile/tunnel.
   ============================================================ */

import { D, PRESETS, PIECE_ROWS, tryPlace, tp, ndir } from "./engine.js";

/* Rasterrahmen beim Nachrechnen: groß genug für ausladende Entwürfe,
   OFF hält auch negative Design-Koordinaten im gültigen Bereich. */
export const GRID = 200;
export const OFF = 100;

const TERMINALS = ["start", "end"];
const PIECE_KEYS = Object.keys(D);
const DIR_WORDS = {
  o: 0, ost: 0, e: 0, east: 0, "0": 0,
  s: 1, "süd": 1, sued: 1, south: 1, "1": 1,
  w: 2, west: 2, "2": 2,
  n: 3, nord: 3, north: 3, "3": 3,
};

const pieceName = (k) => (D[k] ? D[k].name : k);
const invName = (inv) => {
  const row = PIECE_ROWS.find((r) => r.inv === inv);
  return row ? row.name : inv;
};
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const samePt = (a, b) => !!a && !!b && Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
const tokens = (s) => String(s).split(/[\s,]+/).filter(Boolean);

/* ---------- Parser ---------- */

export function parseTrack(text) {
  const errors = [], warnings = [];
  const model = { id: "", name: "", desc: "", set: "", start: null, sequence: [], tunnels: [] };
  let section = null;

  const addPieces = (value, line) => {
    for (const tok of tokens(value)) {
      const m = tok.match(/^([A-Za-z0-9]+)(?:\*(\d+))?$/);
      if (!m) { errors.push(`Zeile ${line}: „${tok}“ ist kein gültiges Teilstück (Beispiel: s8 oder c4r*2).`); continue; }
      const count = m[2] ? Number(m[2]) : 1;
      if (count < 1 || count > 99) { errors.push(`Zeile ${line}: „${tok}“ – die Anzahl nach * muss zwischen 1 und 99 liegen.`); continue; }
      for (let i = 0; i < count; i++) model.sequence.push(m[1]);
    }
  };
  const addTunnels = (value, line) => {
    for (const tok of tokens(value)) {
      const n = Number(tok);
      if (!Number.isInteger(n) || n < 1) { errors.push(`Zeile ${line}: „${tok}“ ist kein Tunnel-Index (gezählt ab Teil 1).`); continue; }
      model.tunnels.push(n - 1);
    }
  };
  const addStart = (value, line) => {
    const t = tokens(value);
    if (t.length !== 4) { errors.push(`Zeile ${line}: „start:“ braucht vier Werte (Spalte Reihe Richtung Start-Ebene), z. B. „start: 0 0 ost 7“.`); return; }
    const x = Number(t[0]), y = Number(t[1]), level = Number(t[3]);
    const dir = DIR_WORDS[t[2].toLowerCase()];
    if (!Number.isInteger(x) || !Number.isInteger(y)) { errors.push(`Zeile ${line}: Spalte und Reihe müssen ganze Zahlen sein.`); return; }
    if (dir == null) { errors.push(`Zeile ${line}: Richtung „${t[2]}“ ist unbekannt (o/ost, s/süd, w/west, n/nord oder 0–3).`); return; }
    if (!Number.isInteger(level) || level < 0) { errors.push(`Zeile ${line}: Die Start-Ebene muss eine ganze Zahl ab 0 sein.`); return; }
    model.start = [x, y, dir, level];
  };

  String(text || "").split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    const clean = raw.replace(/#.*$/, "").trim();
    if (!clean) return;
    const m = clean.match(/^([^\s:]+)\s*:\s*(.*)$/);
    if (m) {
      const key = m[1].toLowerCase();
      const value = m[2].trim();
      section = null;
      if (key === "id") model.id = value;
      else if (key === "name") model.name = value;
      else if (key === "desc" || key === "beschreibung") model.desc = value;
      else if (key === "set") model.set = value;
      else if (key === "start") { addStart(value, line); section = "start"; }
      else if (key === "teile" || key === "strecke" || key === "sequenz") { section = "teile"; addPieces(value, line); }
      else if (key === "tunnel" || key === "tunnels") { section = "tunnel"; addTunnels(value, line); }
      else errors.push(`Zeile ${line}: unbekannter Schlüssel „${m[1]}“ (erlaubt: id, name, beschreibung, set, start, teile, tunnel).`);
      return;
    }
    if (section === "teile") addPieces(clean, line);
    else if (section === "tunnel") addTunnels(clean, line);
    else if (section === "start") addStart(clean, line);
    else errors.push(`Zeile ${line}: „${clean}“ steht ohne Schlüssel da – erwartet wird z. B. „teile: …“.`);
  });

  if (!model.id) errors.push("Es fehlt die Kennung („id: …“).");
  if (!model.name) errors.push("Es fehlt der Anzeigename („name: …“).");
  if (!model.set) errors.push(`Es fehlt das Set („set: …“, bekannt: ${Object.keys(PRESETS).join(", ")}).`);
  if (!model.start) errors.push("Es fehlt die Startposition („start: Spalte Reihe Richtung Ebene“).");
  if (!model.sequence.length) errors.push("Es fehlt die Teilefolge („teile: start … end“).");
  if (!model.desc) warnings.push("Ohne Beschreibung („beschreibung: …“) bleibt die Modellkarte leer.");

  const trace = traceModel(model);
  return {
    ok: !errors.length && trace.ok,
    model,
    trace,
    errors: [...errors, ...trace.errors],
    warnings: [...warnings, ...trace.warnings],
  };
}

/* ---------- Prüfer: Teilefolge nachrechnen ---------- */

export function traceModel(model) {
  const errors = [], warnings = [];
  const empty = { ok: false, errors, warnings, pieces: [], used: {}, maxFlat: 0, maxFlatRun: 0, crossings: 0, travel: 0, drops: 0 };
  const seq = Array.isArray(model && model.sequence) ? model.sequence : [];
  const preset = model && PRESETS[model.set];

  if (!preset) errors.push(`Das Set „${model && model.set}“ ist unbekannt.`);
  const inv = preset ? preset.inv : {};

  const start = model && model.start;
  const startOk = Array.isArray(start) && start.length === 4 && start.every(isNum) && Number.isInteger(start[3]) && start[3] >= 0;
  if (!startOk) errors.push("Die Startposition fehlt oder ist unvollständig (Spalte, Reihe, Richtung, Start-Ebene).");

  if (!seq.length) {
    errors.push("Die Teilefolge ist leer.");
    return empty;
  }
  const unknown = [...new Set(seq.filter((k) => !D[k]))];
  for (const k of unknown) errors.push(`Unbekanntes Teil „${k}“ (bekannt: ${PIECE_KEYS.join(", ")}).`);
  if (unknown.length) return empty;

  if (seq[0] !== "start") errors.push(`Die Folge muss mit dem Startstück beginnen, Teil 1 ist aber „${seq[0]}“.`);
  if (seq[seq.length - 1] !== "end") errors.push(`Die Folge muss mit dem Zielstück enden, das letzte Teil ist aber „${seq[seq.length - 1]}“.`);
  seq.forEach((k, i) => {
    if (TERMINALS.includes(k) && !((k === "start" && i === 0) || (k === "end" && i === seq.length - 1))) {
      errors.push(`Teil ${i + 1}: „${k}“ darf nur als erstes (start) bzw. letztes (end) Teil stehen.`);
    }
  });
  if (errors.length || !startOk) return empty;

  const occ = new Map(), used = {}, pieces = [];
  let ox = start[0] + OFF, oy = start[1] + OFF, dir = start[2], level = start[3];
  const startLevel = level;
  let flat = 0, maxFlat = 0, drops = 0, crossings = 0, travel = 0;
  let lastExit = null;

  for (let i = 0; i < seq.length; i++) {
    const k = seq[i], def = D[k];
    const cell = tryPlace(def, ox, oy, dir, level, occ, GRID, GRID);
    if (!cell) {
      const reason = level - def.drop < 0
        ? `sie rutscht unter Ebene 0 (Ebene ${level}, Rutsche senkt um 1)`
        : "sie kollidiert mit einem anderen Teil oder verlässt das Raster";
      errors.push(`Teil ${i + 1} (${def.name}, „${k}“): passt nicht – ${reason}. Vorherige Teile: ${seq.slice(0, i).join(" ")}`);
      return { ...empty, pieces, used };
    }
    if (i > 0 && !samePt(tp([0, 0.5], dir, [ox, oy]), lastExit)) {
      errors.push(`Teil ${i + 1} (${def.name}): Der Laufkanal schließt nicht an Teil ${i} an – dort endet der Kanal nicht am Einstieg dieses Teils.`);
    }
    if (i < seq.length - 1 && !def.exit) {
      errors.push(`Teil ${i + 1} (${def.name}): hat keinen Ausgang, die Folge kann nicht weitergehen.`);
    }

    for (const key of cell.cells) {
      let s = occ.get(key);
      if (!s) occ.set(key, s = new Set());
      for (const l of cell.levels) s.add(l);
    }
    used[def.inv || "terminal"] = (used[def.inv || "terminal"] || 0) + 1;
    pieces.push({
      k, ox, oy, dir, level, drop: def.drop, len: def.len, crossing: cell.crossing, def,
      cells: cell.cells.map((key) => key.split(",").map(Number)),
    });
    crossings += cell.crossing;
    maxFlat = Math.max(maxFlat, flat);
    flat = def.drop ? 0 : flat + def.len;
    if (def.drop) drops++;
    travel += def.len;
    level -= def.drop;

    if (def.exit) {
      const ne = tp([def.exit[0], def.exit[1]], dir, [ox, oy]);
      const nd = ndir(dir, def.exit[2]);
      lastExit = tp([0, 0.5], nd, ne);
      ox = ne[0]; oy = ne[1]; dir = nd;
    } else {
      lastExit = null;
    }
  }

  if (level !== 0) {
    errors.push(level > 0
      ? `Die Bahn endet auf Ebene ${level} statt auf 0: Bei Start-Ebene ${startLevel} fehlen ${level} Rutsche(n).`
      : `Die Bahn rutscht unter Ebene 0 (Ende auf Ebene ${level}).`);
  }
  if (startLevel === 0) warnings.push("Start-Ebene 0: Ohne Gefälle rollt die Kugel nicht von selbst.");
  if (startLevel > 20) warnings.push(`Höchster Turm: ${startLevel} Bausteine (rund ${Math.round(startLevel * 1.9)} cm) – baut ihn an eine Wand und mit breiten Stützen.`);

  for (const key of Object.keys(used)) {
    const need = used[key], have = inv[key] || 0;
    if (need > have) errors.push(`Bestand: ${need}× ${invName(key)} nötig, im Set „${model.set}“ sind nur ${have}.`);
  }
  const maxFlatRun = Math.max(maxFlat, flat);
  if (maxFlatRun > 40) warnings.push(`${Math.round(maxFlatRun)} Noppen ohne Gefälle am Stück (rund ${Math.round(maxFlatRun * 1.6)} cm): Die Kugel wird dort sehr langsam, besser eine zusätzliche Rutsche einbauen.`);
  else if (maxFlatRun > 24) warnings.push(`${Math.round(maxFlatRun)} Noppen ohne Gefälle am Stück: Die Kugel wird dort sichtbar langsamer.`);

  const tunnels = Array.isArray(model.tunnels) ? model.tunnels : [];
  const seen = new Set();
  for (const idx of tunnels) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= pieces.length) { errors.push(`Tunnel-Index ${idx + 1}: Es gibt nur ${pieces.length} Teile.`); continue; }
    if (seen.has(idx)) { warnings.push(`Tunnel-Index ${idx + 1} ist doppelt angegeben.`); continue; }
    seen.add(idx);
    const p = pieces[idx];
    if (!p.def.tun) errors.push(`Tunnel-Index ${idx + 1} (${p.def.name}): Auf dieses Teil passt kein Tunneldach – nur mittlere/lange Bahnen und Rutschen.`);
  }
  if (seen.size > (inv.tunnel || 0)) errors.push(`Bestand: ${seen.size} Tunneldächer eingeplant, im Set „${model.set}“ sind nur ${inv.tunnel || 0}.`);
  if (seen.size > 0 && seen.size < 2 && pieces.length > 20) warnings.push("Nur ein Tunneldach auf dieser langen Bahn – es gäbe mehr Spannung.");

  return {
    ok: !errors.length, errors, warnings, pieces, used,
    startLevel, maxFlat, maxFlatRun, crossings, travel, drops,
    occupancy: occ,
  };
}

/* ---------- Prüfer: fertiger Plan ---------- */

export function validatePlan(plan, inv) {
  const errors = [], warnings = [];
  const done = (extra) => ({ ok: !errors.length, errors, warnings, ...extra });
  if (!plan || !plan.ok) {
    errors.push((plan && plan.error) || "Der Plan ist unvollständig.");
    return done({});
  }
  const pieces = plan.pieces || [];
  if (!pieces.length) { errors.push("Der Plan enthält keine Teile."); return done({}); }
  if (pieces[0].k !== "start") errors.push(`Der Plan beginnt mit „${pieces[0].k}“ statt mit dem Startstück.`);
  if (pieces[pieces.length - 1].k !== "end") errors.push(`Der Plan endet mit „${pieces[pieces.length - 1].k}“ statt mit dem Zielstück.`);

  let level = plan.startLevel;
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i], def = D[p.k];
    if (!def) { errors.push(`Teil ${i + 1}: unbekanntes Teil „${p.k}“.`); continue; }
    if (p.level !== level) errors.push(`Teil ${i + 1} (${def.name}): liegt auf Ebene ${p.level}, erwartet war ${level}.`);
    if (p.drop !== def.drop) errors.push(`Teil ${i + 1} (${def.name}): Gefälle ${p.drop} passt nicht zum Katalog (${def.drop}).`);
    if (!isNum(p.ox) || !isNum(p.oy)) errors.push(`Teil ${i + 1} (${def.name}): Position fehlt.`);
    level -= p.drop;
    const next = pieces[i + 1];
    if (next) {
      if (!p.exitPt) errors.push(`Teil ${i + 1} (${def.name}): Ausgang fehlt, obwohl Teil ${i + 2} folgt.`);
      else if (!samePt(p.exitPt, next.entry)) errors.push(`Teil ${i + 1} → ${i + 2}: Der Laufkanal hat eine Lücke (Ausgang trifft den Einstieg nicht).`);
      if (Math.abs(p.level - next.level) > 1) errors.push(`Teil ${i + 1} → ${i + 2}: Ebenensprung von ${p.level} auf ${next.level}.`);
    }
  }
  if (level !== 0) errors.push(`Der Plan endet auf Ebene ${level} statt auf 0.`);

  const prof = plan.profile || [];
  if (!prof.length || prof[prof.length - 1][1] !== 0) errors.push("Das Höhenprofil endet nicht auf Ebene 0.");
  for (let i = 1; i < prof.length; i++) {
    if (prof[i][1] > prof[i - 1][1]) { errors.push("Das Höhenprofil steigt an – die Kugel müsste bergauf."); break; }
  }

  const bbox = plan.bbox || [0, 0, 0, 0];
  if (!(bbox[2] > 0 && bbox[3] > 0)) errors.push("Die Bounding-Box der Bahn ist leer.");
  for (const p of pieces) {
    if (p.bx < bbox[0] - 1e-6 || p.by < bbox[1] - 1e-6 || p.bx + p.bw > bbox[0] + bbox[2] + 1e-6 || p.by + p.bh > bbox[1] + bbox[3] + 1e-6) {
      errors.push(`Teil „${p.k}“ liegt außerhalb der Bounding-Box.`);
      break;
    }
  }

  const stats = plan.stats || {};
  if (stats.trackUsed !== pieces.length - 2) errors.push(`Statistik: ${stats.trackUsed} Bahnelemente gezählt, ${pieces.length - 2} im Plan.`);
  if (stats.crossings !== pieces.filter((p) => p.crossing).length) errors.push("Statistik: Die Zahl der Über-/Unterführungen passt nicht zum Plan.");
  if (!(plan.travel > 0)) errors.push("Die Kugel hätte keine Strecke zu rollen.");
  if (!Array.isArray(plan.towers)) errors.push("Die Stütztürme fehlen im Plan.");
  else for (const t of plan.towers) {
    if (!(t.h > 0)) errors.push("Ein Stützturm hat die Höhe 0.");
    if (!Array.isArray(t.cell)) errors.push("Ein Stützturm hat keine Position.");
  }

  const budget = inv || (plan.set && PRESETS[plan.set] ? PRESETS[plan.set].inv : null);
  if (budget) {
    for (const k of Object.keys(plan.used || {})) {
      if ((plan.used[k] || 0) > (budget[k] || 0)) errors.push(`Bestand: ${plan.used[k]}× ${invName(k)} im Plan, nur ${budget[k] || 0} im Set.`);
    }
    if ((plan.tun || 0) > (budget.tunnel || 0)) errors.push(`Bestand: ${plan.tun} Tunneldächer, nur ${budget.tunnel || 0} im Set.`);
  }
  if (plan.maxFlat > 40) warnings.push(`Lange Flachstrecke (${Math.round(plan.maxFlat)} Noppen) – die Kugel wird dort sehr langsam.`);
  else if (plan.maxFlat > 24) warnings.push(`Flachstrecke von ${Math.round(plan.maxFlat)} Noppen – die Kugel wird dort langsamer.`);
  return done({});
}

/* ---------- Prüfer: Teilekatalog (Datenfehler in pieces.json) ---------- */

export function validateCatalog() {
  const errors = [], warnings = [];
  for (const [k, def] of Object.entries(D)) {
    const blk = def.blk;
    if (!Array.isArray(blk) || blk.length !== 4 || !blk.every((v) => Number.isInteger(v))) { errors.push(`„${k}“: blk muss aus vier ganzen Zahlen bestehen.`); continue; }
    const [bx, by, bw, bh] = blk;
    if (!(bw > 0 && bh > 0)) errors.push(`„${k}“: blk hat keine Fläche.`);
    if (def.drop !== 0 && def.drop !== 1) errors.push(`„${k}“: Gefälle muss 0 oder 1 sein (ist ${def.drop}).`);
    if (!Number.isFinite(def.len) || def.len < 0) errors.push(`„${k}“: Länge muss eine Zahl ab 0 sein.`);
    if (k === "end" ? def.exit !== null : !Array.isArray(def.exit)) errors.push(`„${k}“: Ausgang fehlt (nur „end“ hat keinen).`);
    if (def.exit && def.exit.length !== 3) errors.push(`„${k}“: Ausgang braucht drei Werte [x, y, Drehung].`);
    const inside = (pt) => pt[0] >= bx - 1e-6 && pt[0] <= bx + bw + 1e-6 && pt[1] >= by - 1e-6 && pt[1] <= by + bh + 1e-6;
    for (const seg of def.path || []) {
      const pts = seg.line || (seg.arc ? [
        [seg.arc.c[0] + Math.cos(seg.arc.a0 * Math.PI / 180) * seg.arc.r, seg.arc.c[1] + Math.sin(seg.arc.a0 * Math.PI / 180) * seg.arc.r],
        [seg.arc.c[0] + Math.cos(seg.arc.a1 * Math.PI / 180) * seg.arc.r, seg.arc.c[1] + Math.sin(seg.arc.a1 * Math.PI / 180) * seg.arc.r],
      ] : []);
      for (const pt of pts) if (!inside(pt)) errors.push(`„${k}“: Der Laufkanal verlässt den Baustein (${pt.map((v) => Math.round(v * 100) / 100).join(" / ")}).`);
    }
    if (!(def.path || []).length) warnings.push(`„${k}“: Kein Laufkanal hinterlegt.`);
    if (def.inv && !PIECE_ROWS.some((r) => r.inv === def.inv)) errors.push(`„${k}“: Bestands-Schlüssel „${def.inv}“ fehlt in partRows.`);
    if (!def.name) errors.push(`„${k}“: Name fehlt.`);
  }
  for (const [setKey, preset] of Object.entries(PRESETS)) {
    for (const invKey of Object.keys(preset.inv)) {
      if (!PIECE_ROWS.some((r) => r.inv === invKey)) errors.push(`Set „${setKey}“: Bestands-Schlüssel „${invKey}“ fehlt in partRows.`);
    }
    if ((preset.inv.terminal || 0) < 2) errors.push(`Set „${setKey}“: Es braucht mindestens 2 Start-/Zielstücke.`);
  }
  return { ok: !errors.length, errors, warnings };
}
