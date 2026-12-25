/* ============================================================
   Hubelino Bahn-Generator
   Zufällige Kugelbahn-Baupläne für euren eigenen Hubelino-Bestand.
   ============================================================ */

/* ---------- Geometrie & Engine ---------- */
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const RGT = [[0, 1], [-1, 0], [0, -1], [1, 0]];
const tp = (p, d, o) => [o[0] + p[0] * DIRS[d][0] + p[1] * RGT[d][0], o[1] + p[0] * DIRS[d][1] + p[1] * RGT[d][1]];
const arcPt = (a, ang) => { const r = Math.PI / 180; return [a.c[0] + Math.cos(ang * r) * a.r, a.c[1] + Math.sin(ang * r) * a.r]; };
const ndir = (d, t) => (d + t + 4) % 4;
const manh = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const pickR = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const shuffle = (a, rng) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } };

/* Teile-Katalog, Farben, Groessen, Sets und Stuecklisten liegen als
   Datenmodell in pieces.json (inkl. exakter Kanal-Geometrie: Linien
   und Kreisboegen je Teil). */
import DATA from "./pieces.json" with { type: "json" };
const D = DATA.pieces;
const COLORS = DATA.colors;
const SIZES = DATA.sizes;
const STYLES = DATA.styles;
const PRESETS = DATA.presets;
const PIECE_ROWS = DATA.partRows;
const TRACK = ["s2", "s4", "s8", "c2r", "c2l", "c4r", "c4l", "w6", "x2", "r2", "r4", "r8", "cr4r", "cr4l", "wr6"];
const kindOf = (d) => (d.drop ? "slide" : d.exit && d.exit[2] ? "turn" : "straight");

const NAME_A = ["Turbo", "Blitz", "Raketen", "Achter", "Schlangen", "Kometen", "Donner", "Piraten", "Drachen", "Wirbel", "Galaxie", "Flink"];
const NAME_B = ["loop", "schuss", "schlange", "sturzflug", "kurve", "sprint", "tornado", "sprung", "wirbel", "flitzer", "rutsche", "achterbahn"];

function tryPlace(def, ox, oy, dir, level, occ, W, H) {
  const f = DIRS[dir], r = RGT[dir];
  const bx = def.blk[0], by = def.blk[1], bw = def.blk[2], bh = def.blk[3];
  if (level - def.drop < 0) return null;
  const cells = [];
  for (let lx = 0; lx < bw; lx++) for (let ly = 0; ly < bh; ly++) {
    const c = [ox + (bx + lx) * f[0] + (by + ly) * r[0], oy + (bx + lx) * f[1] + (by + ly) * r[1]];
    const x2 = c[0] + f[0] + r[0], y2 = c[1] + f[1] + r[1];
    if (Math.min(c[0], x2) < 0 || Math.max(c[0], x2) > W || Math.min(c[1], y2) < 0 || Math.max(c[1], y2) > H) return null;
    cells.push(Math.min(c[0], x2) + "," + Math.min(c[1], y2));
  }
  const levels = def.drop ? [level, level - 1] : [level];
  let crossing = 0;
  for (const key of cells) {
    const ex = occ.get(key);
    if (!ex) continue;
    let cellCross = false, blocked = false;
    for (const e of ex) {
      for (const l of levels) {
        const dd = Math.abs(e - l);
        if (dd < 2) { blocked = true; break; }
        if (dd >= 2) cellCross = true;
      }
      if (blocked) break;
    }
    if (blocked) return null;
    if (cellCross) crossing = 1;
  }
  return { cells, levels, crossing };
}

const wallAhead = (dir, ox, oy, W, H) => (dir === 0 ? W - ox : dir === 1 ? H - oy : dir === 2 ? ox : oy);

function attempt(rng, P, style, inv, startLevel, target) {
  const W = P.grid, H = P.grid;
  const occ = new Map(), used = {};
  const pieces = [];
  let ox = 0, oy = 0, dir = 0, level = startLevel, flat = 0, maxFlat = 0, lastKey = "start", lastKind = "start", dropsDone = 0;
  const segBase = Math.max(5, Math.min(22, Math.round((target * 3.2) / startLevel)));
  const budgets = [];
  for (let i = 0; i < startLevel; i++) budgets.push(segBase - 2 + Math.floor(rng() * 5));
  const runout = 2 + Math.floor(rng() * 5);
  const minPieces = Math.max(8, Math.floor(target * 0.35));
  const commit = (k, p) => {
    const def = D[k];
    for (const key of p.cells) { let s = occ.get(key); if (!s) occ.set(key, s = new Set()); for (const l of p.levels) s.add(l); }
    used[def.inv || "terminal"] = (used[def.inv || "terminal"] || 0) + 1;
    pieces.push({ k, ox, oy, dir, level, drop: def.drop, len: def.len, crossing: p.crossing, def });
    lastKey = k; lastKind = kindOf(def);
    maxFlat = Math.max(maxFlat, flat);
    flat = def.drop ? 0 : flat + def.len;
    if (def.drop) dropsDone++;
    level -= def.drop;
    if (def.exit) { const ne = tp([def.exit[0], def.exit[1]], dir, [ox, oy]); ox = ne[0]; oy = ne[1]; dir = ndir(dir, def.exit[2]); }
    return true;
  };
  let placed = false;
  for (let t = 0; t < 30 && !placed; t++) {
    ox = 3 + Math.floor(rng() * (W - 6)); oy = 3 + Math.floor(rng() * (H - 6)); dir = Math.floor(rng() * 4);
    const p = tryPlace(D.start, ox, oy, dir, level, occ, W, H);
    if (!p) continue;
    const ne = tp([2, 0], dir, [ox, oy]);
    if (!tryPlace(D.s2, ne[0], ne[1], dir, level, occ, W, H)) continue;
    commit("start", p); placed = true;
  }
  if (!placed) return null;
  let guard = 0;
  while (true) {
    guard++; if (guard > 240) return null;
    const count = pieces.length;
    if (level === 0 && flat >= runout) {
      if (count < minPieces) return null;
      const ep = (used.terminal || 0) < (inv.terminal || 0) ? tryPlace(D.end, ox, oy, dir, 0, occ, W, H) : null;
      if (ep) { commit("end", ep); return { pieces, used, occ, maxFlat, startLevel }; }
      if (count >= target) return null;
    }
    if (level === 0 && flat >= runout + 8) return null;
    if (count >= target + 10) return null;
    const cands = [];
    const fb = level > 0 ? Math.max(2, budgets[Math.min(dropsDone, startLevel - 1)]) : 2;
    const wallF = Math.max(0.05, Math.min(1, wallAhead(dir, ox, oy, W, H) / 10));
    for (const k of TRACK) {
      const def = D[k];
      if (level === 0 && def.drop) continue;
      if ((used[def.inv] || 0) >= (inv[def.inv] || 0)) continue;
      const p = tryPlace(def, ox, oy, dir, level, occ, W, H);
      if (p) {
        let w = def.w;
        const kind = kindOf(def);
        if (lastKey === k) w *= 0.3;
        else if (D[lastKey] && D[lastKey].inv === def.inv) w *= 0.6;
        if (lastKind === "straight" && kind === "straight") w *= 0.4;
        if (lastKind === "turn" && kind === "turn") w *= 0.5;
        if (style === "kurvenreich" && kind === "turn") w *= 1.7;
        if (style === "rasant" && kind === "slide") w *= 1.5;
        if (level > 0) {
          const urg = flat / fb;
          if (kind === "slide") w *= 0.06 + urg * urg * 7;
          else { w *= Math.max(0.03, 1 - urg * 0.9); if (urg > 1.4) w *= 0.05; if (flat > 20) w *= 0.01; }
        } else { w *= 0.85; }
        cands.push({ k, w: Math.max(w * wallF, 0.001) });
      }
    }
    if (!cands.length) {
      if (level === 0) {
        const ep = (used.terminal || 0) < (inv.terminal || 0) ? tryPlace(D.end, ox, oy, dir, 0, occ, W, H) : null;
        if (ep) { commit("end", ep); return { pieces, used, occ, maxFlat, startLevel }; }
      }
      return null;
    }
    let sum = 0; for (const c of cands) sum += c.w;
    let x = rng() * sum, pickK = cands[0].k;
    for (const c of cands) { x -= c.w; if (x <= 0) { pickK = c.k; break; } }
    const pp = tryPlace(D[pickK], ox, oy, dir, level, occ, W, H);
    if (!pp) return null;
    commit(pickK, pp);
  }
}

function finalize(r, inv, rng, fixedTunnels) {
  const pieces = r.pieces, used = r.used, occ = r.occ, maxFlat = r.maxFlat, startLevel = r.startLevel;
  let tun = 0;
  if (fixedTunnels) {
    for (const i of fixedTunnels) if (pieces[i] && pieces[i].def.tun) { pieces[i].tunnel = true; tun++; }
  } else {
    const tunCand = pieces.map((p, i) => i).filter((i) => pieces[i].def.tun);
    shuffle(tunCand, rng);
    const tunCap = Math.min(inv.tunnel || 0, 1 + Math.floor(pieces.length / 10));
    for (const i of tunCand) { if (tun >= tunCap) break; pieces[i].tunnel = true; tun++; }
  }
  const towers = []; let last = null;
  for (const p of pieces) {
    if (p.k === "end") continue;
    if (p.level > 0) {
      if (!last || manh([p.ox, p.oy], last) >= 3) { towers.push({ cell: [p.ox, p.oy], h: p.level }); last = [p.ox, p.oy]; }
      if (p.len >= 8) {
        const c2 = tp([p.def.blk[0] + p.def.blk[2] - 1, p.def.blk[1]], p.dir, [p.ox, p.oy]);
        towers.push({ cell: c2, h: p.level });
      }
    }
  }
  for (const t of towers) {
    const s = occ.get(t.cell[0] + "," + t.cell[1]);
    t.shifted = s ? [...s].some((e) => e <= t.h - 2) : false;
  }
  const bricks = Math.round(towers.reduce((a, t) => a + t.h, 0) * 1.15);
  let travel = 0;
  for (const p of pieces) {
    const d = p.def;
    p.entry = tp([0, 0.5], p.dir, [p.ox, p.oy]);
    /* Exakte Kanal-Geometrie aus dem Datenmodell: Linien und Kreisboegen
       vom lokalen in globale Koordinaten drehen (Winkel um dir*90°). */
    p.path = (d.path || []).map((s) => s.line
      ? { line: [tp(s.line[0], p.dir, [p.ox, p.oy]), tp(s.line[1], p.dir, [p.ox, p.oy])] }
      : { arc: { c: tp(s.arc.c, p.dir, [p.ox, p.oy]), r: s.arc.r, a0: s.arc.a0 + p.dir * 90, a1: s.arc.a1 + p.dir * 90 } });
    if (p.k === "start") { p.exitPt = tp([2, 0.5], p.dir, [p.ox, p.oy]); }
    else if (p.k === "end") { p.exitPt = null; }
    else {
      const ne = tp([d.exit[0], d.exit[1]], p.dir, [p.ox, p.oy]);
      const nd2 = ndir(p.dir, d.exit[2]);
      p.exitPt = tp([0, 0.5], nd2, ne);
    }
    /* Grobe Polyline (Segment-Endpunkte) fuer einfachere Nutzer */
    p.chan = [];
    for (const s of p.path) p.chan.push(s.line ? s.line[0] : arcPt(s.arc, s.arc.a0));
    const ls = p.path[p.path.length - 1];
    if (ls) p.chan.push(ls.line ? ls.line[1] : arcPt(ls.arc, ls.arc.a1));
    if (!p.chan.length) p.chan = [p.entry];
    p.t0 = travel; travel += p.len;
    const bx = d.blk[0], by = d.blk[1], bw = d.blk[2], bh = d.blk[3];
    const cs = [[bx, by], [bx + bw, by], [bx, by + bh], [bx + bw, by + bh]].map((c) => tp(c, p.dir, [p.ox, p.oy]));
    const xs = cs.map((c) => c[0]), ys = cs.map((c) => c[1]);
    p.bx = Math.min(...xs); p.by = Math.min(...ys); p.bw = Math.max(...xs) - p.bx; p.bh = Math.max(...ys) - p.by;
  }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of pieces) { x0 = Math.min(x0, p.bx); y0 = Math.min(y0, p.by); x1 = Math.max(x1, p.bx + p.bw); y1 = Math.max(y1, p.by + p.bh); }
  const profile = [[0, startLevel]]; let lv = startLevel;
  for (const p of pieces) { if (p.k === "end") break; profile.push([p.t0 + p.len, lv]); lv -= p.drop; profile.push([p.t0 + p.len, lv]); }
  const trackUsed = pieces.filter((p) => p.k !== "start" && p.k !== "end").length;
  const turns = pieces.filter((p) => kindOf(p.def) === "turn").length;
  const slides = pieces.filter((p) => p.drop).length;
  const crossings = pieces.reduce((a, p) => a + p.crossing, 0);
  const fun = Math.max(1, Math.min(5, Math.round((2 + crossings * 0.6 + tun * 0.3 + turns * 0.05 + slides * 0.12 + (startLevel - 2) * 0.25) * 2) / 2));
  const diff = Math.max(1, Math.min(5, Math.round(1 + trackUsed / 14 + crossings * 0.4)));
  const name = pickR(rng, NAME_A) + "-" + pickR(rng, NAME_B);
  return { ok: true, pieces, towers, bricks, tun, profile, travel, bbox: [x0, y0, x1 - x0, y1 - y0], startLevel, maxFlat, used, stats: { trackUsed, turns, slides, crossings, fun, diff }, name };
}

function generate(sizeKey, styleKey, inv, seedStr) {
  const rng = mulberry32(hashStr(seedStr));
  const P = SIZES[sizeKey];
  const dropsAvail = ["r2", "r4", "r8", "cr4", "wr6"].reduce((a, k) => a + (inv[k] || 0), 0);
  const trackTotal = TRACK.reduce((a, k) => a + (inv[D[k].inv] || 0), 0);
  const startLevel = Math.min(P.level, dropsAvail);
  const target = Math.min(P.target, Math.max(8, trackTotal - 2));
  if ((inv.terminal || 0) < 2 || startLevel < 1 || trackTotal < 6) {
    return { error: "Mit diesem Bestand kann ich keine Bahn planen: Es fehlen Start-/Zielstücke oder Rutschen. Passe unten im Tab 'Mein Bestand' an." };
  }
  for (let att = 0; att < 250; att++) {
    const r = attempt(rng, P, styleKey, inv, startLevel, target + Math.floor(rng() * 7) - 3);
    if (r) return finalize(r, inv, rng);
  }
  return { error: "kein Erfolg" };
}
function generateAny(sizeKey, styleKey, inv, seedStr) {
  for (const s of [seedStr, seedStr + "-b", seedStr + "-c", seedStr + "-d", seedStr + "-e"]) {
    const r = generate(sizeKey, styleKey, inv, s);
    if (r.ok) return r;
  }
  return { error: "Das hat leider nicht geklappt. Probiere 'Neue Bahn' oder eine kleinere Größe." };
}

/* Oeffentliche Schnittstelle der Engine */
export {
  DIRS, RGT, tp, ndir, manh, kindOf, wallAhead,
  mulberry32, hashStr, pickR, shuffle,
  D, TRACK, COLORS, SIZES, STYLES, PRESETS, PIECE_ROWS, NAME_A, NAME_B,
  tryPlace, attempt, finalize, generate, generateAny,
};
