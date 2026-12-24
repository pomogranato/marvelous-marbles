import React, { useMemo } from "react";
import { tp, D, DIRS, RGT, COLORS } from "./engine";

/* ============================================================
   Isometrische 3D-Ansicht im Stil der Hubelino-Anleitungen.
   Handgebaute SVG-Projektion: keine Abhaengigkeiten.
   ============================================================ */

const ISO_X = 0.866;   // cos(30°)
const ISO_Y = 0.5;     // sin(30°)
const LH = 1.0;        // Hoehe einer Ebene (1 Baustein) in Raster-Einheiten
const SLAB = 0.42;     // Dicke eines Bahnelements

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const f2 = (n) => Math.round(n * 100) / 100;

/* Gitterpunkt um r*90° drehen (r = 0..3) */
const rp = (r, x, y) =>
  r === 0 ? [x, y] : r === 1 ? [y, -x] : r === 2 ? [-x, -y] : [-y, x];

/* Isometrische Projektion: (x, y, z) -> Screen */
function proj(r, x, y, z) {
  const [a, b] = rp(r, x, y);
  return [(a - b) * ISO_X, (a + b) * ISO_Y - z];
}

/* Farbabdunklung */
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return "#" + [c((n >> 16) & 255), c((n >> 8) & 255), c(n & 255)]
    .map((v) => v.toString(16).padStart(2, "0")).join("");
}

function smoothPath(pts) {
  if (!pts || pts.length < 2) return "";
  let d = "M" + f2(pts[0][0]) + "," + f2(pts[0][1]);
  if (pts.length === 2) { d += " L" + f2(pts[1][0]) + "," + f2(pts[1][1]); return d; }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += " Q" + f2(pts[i][0]) + "," + f2(pts[i][1]) + " " + f2(mx) + "," + f2(my);
  }
  const last = pts[pts.length - 1];
  d += " L" + f2(last[0]) + "," + f2(last[1]);
  return d;
}

/* Z-Hoehe eines Punktes q auf einem Bahnelement (Fusspunkt der Rutsche) */
function trackZ(p, q) {
  const z0 = p.level * LH;
  if (!p.drop) return z0;
  const f = DIRS[p.dir], rt = RGT[p.dir];
  const lx = (q[0] - p.ox) * f[0] + (q[1] - p.oy) * f[1];
  const ly = (q[0] - p.ox) * rt[0] + (q[1] - p.oy) * rt[1];
  void ly;
  const bw = p.def.blk[2];
  const frac = clamp01((lx - p.def.blk[0]) / bw);
  return z0 - frac * LH;
}

/* Box mit 4 Grundriss-Ecken (global, im Uhrzeigersinn), Z-Unterkante/-Oberkante je Ecke */
function pushBox(faces, rot, pts, zb, zt, topColor, opts) {
  const o = opts || {};
  const P = (i, z) => proj(rot, pts[i][0], pts[i][1], Array.isArray(z) ? z[i] : z);
  const depthAt = (i, z) => {
    const [a, b] = rp(rot, pts[i][0], pts[i][1]);
    return a + b + (Array.isArray(z) ? z[i] : z);
  };
  const dc = (z) => pts.reduce((s, _, i) => s + depthAt(i, z), 0) / 4;
  /* Deckflaeche */
  faces.push({
    kind: "poly",
    pts: [P(0, zt), P(1, zt), P(2, zt), P(3, zt)],
    fill: topColor, depth: dc(zt) + (o.dOff || 0) + (o.topDOff || 0),
    stroke: o.stroke,
  });
  /* Seitenflaechen */
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const [a1, b1] = rp(rot, pts[i][0], pts[i][1]);
    const [a2, b2] = rp(rot, pts[j][0], pts[j][1]);
    const alongA = Math.abs(a2 - a1) > Math.abs(b2 - b1);
    const f = alongA ? o.sideFA || 0.74 : o.sideFB || 0.58;
    const zbI = Array.isArray(zb) ? zb[i] : zb, zbJ = Array.isArray(zb) ? zb[j] : zb;
    const ztI = Array.isArray(zt) ? zt[i] : zt, ztJ = Array.isArray(zt) ? zt[j] : zt;
    faces.push({
      kind: "poly",
      pts: [P(i, ztI), P(j, ztJ), P(j, zbJ), P(i, zbI)],
      fill: shade(topColor, f), depth: (depthAt(i, ztI) + depthAt(j, ztJ) + depthAt(i, zbI) + depthAt(j, zbJ)) / 4 + (o.dOff || 0),
      stroke: o.stroke,
    });
  }
}

function pushPoly(faces, rot, ptsZ, fill, dOff, extra) {
  const pts = ptsZ.map((q) => proj(rot, q[0], q[1], q[2]));
  const depth = ptsZ.reduce((s, q) => {
    const [a, b] = rp(rot, q[0], q[1]);
    return s + a + b + q[2];
  }, 0) / ptsZ.length + dOff;
  faces.push(Object.assign({ kind: "poly", pts, fill, depth }, extra || {}));
}

function pushCircle(faces, rot, x, y, z, r, fill, dOff, extra) {
  const c = proj(rot, x, y, z);
  const [a, b] = rp(rot, x, y);
  faces.push(Object.assign({ kind: "circle", c, r, fill, depth: a + b + z + dOff }, extra || {}));
}

/* ---------- Szenen-Aufbau (exportiert fuer Tests) ---------- */
export function buildScene(plan, rotIn, showTowers, mini) {
  if (!plan || !plan.ok) return null;
  const faces = [];
  const R = ((rotIn % 4) + 4) % 4;
  const bb = plan.bbox;

    /* Grundplatte */
    const m = 0.4;
    const plate = [
      [bb[0] - m, bb[1] - m], [bb[0] + bb[2] + m, bb[1] - m],
      [bb[0] + bb[2] + m, bb[1] + bb[3] + m], [bb[0] - m, bb[1] + bb[3] + m],
    ];
    pushBox(faces, R, plate, -0.5, -0.06, "#E7EEE4", { dOff: -1000, stroke: "rgba(0,0,0,0.08)" });

    /* Stuetztuerme */
    if (showTowers) {
      for (const t of plan.towers) {
        const [x, y] = t.cell;
        const in1 = 0.14, in2 = 0.86;
        const box = [[x + in1, y + in1], [x + in2, y + in1], [x + in2, y + in2], [x + in1, y + in2]];
        pushBox(faces, R, box, 0, t.h * LH, "#8D6E63", { stroke: "rgba(0,0,0,0.15)" });
        for (const dx of [0.32, 0.68]) for (const dy of [0.32, 0.68]) {
          pushCircle(faces, R, x + dx, y + dy, t.h * LH + 0.02, 0.085, shade("#8D6E63", 0.78), 0.05);
        }
      }
    }

    /* Bahnelemente */
    const marblePts = [];
    for (const p of plan.pieces) {
      const d = p.def;
      const color = p.k === "start" || p.k === "end" ? COLORS.start : COLORS[p.k];
      const bx = d.blk[0], by = d.blk[1], bw = d.blk[2], bh = d.blk[3];
      const corners = [[bx, by], [bx + bw, by], [bx + bw, by + bh], [bx, by + bh]]
        .map((c) => tp(c, p.dir, [p.ox, p.oy]));
      const zt = corners.map((_, i) => {
        const lx = i === 0 || i === 3 ? bx : bx + bw;
        return p.level * LH - (p.drop ? clamp01((lx - bx) / bw) * LH : 0);
      });
      const zb = zt.map((z) => z - SLAB);
      pushBox(faces, R, corners, zb, zt, color, { stroke: "rgba(0,0,0,0.18)" });

      /* Laufkanal (weiss) auf der Fahrbahn */
      const chanZ = p.chan.map((q) => [q[0], q[1], trackZ(p, q) + 0.04]);
      const chanDepth = chanZ.reduce((s, q) => {
        const [a, b] = rp(R, q[0], q[1]);
        return s + a + b + q[2];
      }, 0) / chanZ.length;
      faces.push({
        kind: "path",
        d: smoothPath(chanZ.map((q) => proj(R, q[0], q[1], q[2]))),
        fill: "none", stroke: "#FFFFFF", sw: 0.26, depth: chanDepth + 0.06, lineCap: "round",
      });
      if (d.cross) {
        const cz = [tp([1, 0], p.dir, [p.ox, p.oy]), tp([1, 2], p.dir, [p.ox, p.oy])]
          .map((q) => proj(R, q[0], q[1], trackZ(p, q) + 0.04));
        faces.push({
          kind: "path", d: smoothPath(cz), fill: "none", stroke: "#FFFFFF", sw: 0.2,
          depth: chanDepth + 0.055, dash: "0.16 0.13", lineCap: "round",
        });
      }
      /* Richtungs-Chevron am Stueckende */
      if (p.k !== "end" && p.chan.length >= 2) {
        const A = p.chan[p.chan.length - 2], B = p.chan[p.chan.length - 1];
        const dx = B[0] - A[0], dy = B[1] - A[1], Ln = Math.hypot(dx, dy) || 1;
        const ux = dx / Ln, uy = dy / Ln;
        const z = trackZ(p, B) + 0.06;
        const tip = [B[0] + ux * 0.26, B[1] + uy * 0.26];
        pushPoly(faces, R, [
          [tip[0], tip[1], z],
          [B[0] - uy * 0.17 - ux * 0.1, B[1] + ux * 0.17 - uy * 0.1, z],
          [B[0] + uy * 0.17 - ux * 0.1, B[1] - ux * 0.17 - uy * 0.1, z],
        ], "rgba(0,0,0,0.42)", 0.07);
      }
      /* Start / Ziel */
      if (p.k === "start" || p.k === "end") {
        const cx = p.ox + 1, cy = p.oy + 1;
        pushCircle(faces, R, cx, cy, (p.k === "start" ? p.level : 0) * LH + 0.05, 0.26, "#FFFFFF", 0.08,
          { stroke: "rgba(0,0,0,0.3)", sw: 0.05 });
        faces.push({
          kind: "text", at: proj(R, p.bx + p.bw / 2, p.by + p.bh / 2,
            (p.k === "start" ? p.level : 0) * LH + 0.95),
          text: p.k === "start" ? "START" : "ZIEL", depth: 1e6,
        });
      }
      /* Tunneldach */
      if (p.tunnel) {
        const cx = bx + bw / 2;
        const t1 = Math.max(bx, cx - 1.05), t2 = Math.min(bx + bw, cx + 1.05);
        const tb = [[t1, by], [t2, by], [t2, by + bh], [t1, by + bh]]
          .map((c) => tp(c, p.dir, [p.ox, p.oy]));
        const ztb = tb.map((q) => trackZ(p, q) + 0.1);
        pushBox(faces, R, tb, ztb, ztb.map((z) => z + 1.0), "#455A64",
          { dOff: 0.12, stroke: "rgba(0,0,0,0.2)" });
      }
      /* Kugelweg */
      for (const q of p.chan) marblePts.push([q[0], q[1], trackZ(p, q) + 0.16]);
    }

    /* Mal-sortieren (Painter) und Bounding Box */
    faces.sort((x, y) => x.depth - y.depth);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const f of faces) {
      const pts = f.kind === "circle" ? [f.c] : f.kind === "path" || f.kind === "text" ? [] : f.pts;
      for (const q of pts) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
      if (f.kind === "circle") { x0 = Math.min(x0, f.c[0] - f.r); x1 = Math.max(x1, f.c[0] + f.r); y0 = Math.min(y0, f.c[1] - f.r); y1 = Math.max(y1, f.c[1] + f.r); }
      if (f.kind === "text") { x0 = Math.min(x0, f.at[0] - 2.4); x1 = Math.max(x1, f.at[0] + 2.4); y0 = Math.min(y0, f.at[1] - 0.7); y1 = Math.max(y1, f.at[1] + 0.3); }
    }
    const pad = mini ? 0.8 : 1.6;
    const vb = (x0 - pad) + " " + (y0 - pad) + " " + (x1 - x0 + pad * 2) + " " + (y1 - y0 + pad * 2);
    return { faces, vb, marbleD: smoothPath(marblePts.map((q) => proj(R, q[0], q[1], q[2]))), dur: Math.max(4, Math.round(plan.travel / 6)) };
}

/* ---------- Komponente ---------- */
export default function Iso3D({ plan, rot = 0, marble = true, showTowers = true, mini = false }) {
  const scene = useMemo(() => buildScene(plan, rot, showTowers, mini), [plan, rot, showTowers, mini]);

  if (!scene) return null;
  return (
    <svg viewBox={scene.vb} className="w-full h-auto" style={mini ? { maxHeight: 150 } : null}>
      {scene.faces.map((f, i) => {
        if (f.kind === "poly") {
          return <polygon key={i} points={f.pts.map((q) => f2(q[0]) + "," + f2(q[1])).join(" ")}
            fill={f.fill} stroke={f.stroke || "none"} strokeWidth={f.stroke ? 0.05 : 0} />;
        }
        if (f.kind === "circle") {
          return <circle key={i} cx={f2(f.c[0])} cy={f2(f.c[1])} r={f.r} fill={f.fill}
            stroke={f.stroke || "none"} strokeWidth={f.sw || 0} />;
        }
        if (f.kind === "path") {
          return <path key={i} d={f.d} fill="none" stroke={f.stroke} strokeWidth={f.sw}
            strokeLinecap={f.lineCap || "butt"} strokeDasharray={f.dash || "none"} />;
        }
        return <text key={i} x={f2(f.at[0])} y={f2(f.at[1])} fontSize={0.55} textAnchor="middle"
          fill="#37474F" fontWeight="bold">{f.text}</text>;
      })}
      {marble && scene.marbleD ? (
        <circle r={0.24} fill="#263238" stroke="#FFFFFF" strokeWidth={0.07}>
          <animateMotion dur={scene.dur + "s"} repeatCount="indefinite" path={scene.marbleD} />
        </circle>
      ) : null}
    </svg>
  );
}
