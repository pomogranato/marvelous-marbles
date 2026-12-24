import * as THREE from "three";
import { COLORS, tp, DIRS, RGT } from "./engine";

/* ============================================================
   Detailgetreue 3D-Geometrie der Bahnelemente (Three.js).
   Koordinaten: Engine-Frame (x/y horizontal, z nach oben).
   Die fertige Gruppe wird in Scene3D nur um -90° um X gedreht,
   damit three.js Y nach oben hat.
   ============================================================ */

/* Maße in Noppen-Einheiten (1 Noppe = 1.0) */
export const LH = 1.0;          // Hoehe einer Ebene (= 1 Baustein)
const FLOOR_T = 0.16;           // Fahrbahndicke
const WALL_T = 0.34;            // Wanddicke des Laufkanals
const WALL_H = 0.30;            // Wandhoehe ueber Fahrbahn
const CH_W = 0.45;              // halbe Innenbreite des Kanals
const EDGE_D = CH_W + WALL_T / 2; // Noppen-Mittellinie auf der Wand
const STUD_R = 0.24;
const STUD_H = 0.17;
export const MARBLE_R = 0.42;
const TOWER_W = 0.9;
const BRICK_H = 0.96;

const UP = new THREE.Vector3(0, 0, 1);

/* ---------- Hilfsfunktionen ---------- */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* 2D-CatmullRom ueber Kanalpunkte, dann z nach Bogenlaenge.
   Rueckgabe: { pts: [{p:Vector3, t:Vector3}], total } mit Tangenten. */
function samplePath(p) {
  const chan = p.chan.map((c) => new THREE.Vector2(c[0], c[1]));
  const curve = new THREE.SplineCurve(chan);
  const approxLen = p.def.len || 2;
  const n = clamp(Math.round(approxLen * 6), 8, 96);
  const raw = curve.getPoints(n);
  /* kumulative Bogenlaenge */
  let total = 0;
  const dist = [0];
  for (let i = 1; i < raw.length; i++) {
    total += raw[i].distanceTo(raw[i - 1]);
    dist.push(total);
  }
  const z0 = p.level * LH;
  const pts = raw.map((q, i) => {
    const frac = total > 0 ? dist[i] / total : 0;
    const z = z0 - (p.drop ? frac * LH : 0);
    return { p: new THREE.Vector3(q.x, q.y, z), t: null };
  });
  /* Tangenten (zentrale Differenzen) */
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    pts[i].t = b.p.clone().sub(a.p).normalize();
  }
  return { pts, total };
}

/* U-Profil des Laufkanals: geschlossener Umriss in (lateral, vertikal).
   Fahrbahnoberkante liegt bei v = 0, Noppen auf Wandoberkante v = WALL_H. */
function channelOutline() {
  const wo = CH_W + WALL_T;
  return [
    [-wo, -FLOOR_T],
    [wo, -FLOOR_T],
    [wo, WALL_H],
    [CH_W, WALL_H],
    [CH_W, 0],
    [-CH_W, 0],
    [-CH_W, WALL_H],
    [-wo, WALL_H],
  ];
}

/* Extrudiert einen Umriss [[l,v],...] entlang einer Abtastfolge.
   Liefert positions/indices fuer eine BufferGeometry. */
function extrudeAlong(samples, outline) {
  const positions = [];
  const indices = [];
  const ring = samples.length;
  const m = outline.length;
  for (let i = 0; i < ring; i++) {
    const s = samples[i];
    const L = new THREE.Vector3().crossVectors(UP, s.t).normalize();
    for (let j = 0; j < m; j++) {
      const v = s.p.clone()
        .addScaledVector(L, outline[j][0])
        .addScaledVector(UP, outline[j][1]);
      positions.push(v.x, v.y, v.z);
    }
  }
  for (let i = 0; i < ring - 1; i++) {
    for (let j = 0; j < m; j++) {
      const a = i * m + j;
      const b = i * m + (j + 1) % m;
      const c = (i + 1) * m + (j + 1) % m;
      const d = (i + 1) * m + j;
      indices.push(a, b, c, a, c, d);
    }
  }
  /* Endkappen (Polygon-Deckel) */
  const flat = outline.map((o) => new THREE.Vector2(o[0], o[1]));
  const tris = THREE.ShapeUtils.triangulateShape(flat, []);
  for (const t of tris) {
    indices.push(t[0], t[2], t[1]);                       // Startkappe
    indices.push((ring - 1) * m + t[0], (ring - 1) * m + t[1], (ring - 1) * m + t[2]); // Endkappe
  }
  return { positions, indices };
}

function geometryFrom(samples, outline) {
  const { positions, indices } = extrudeAlong(samples, outline);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/* Position + Tangente an Bogenlaenge d entlang der Abtastfolge */
function atDist(samples, total, d) {
  const frac = clamp(d / (total || 1), 0, 1);
  const idx = frac * (samples.length - 1);
  const i = Math.min(samples.length - 2, Math.floor(idx));
  const f = idx - i;
  const a = samples[i], b = samples[i + 1];
  return {
    p: a.p.clone().lerp(b.p, f),
    t: a.t.clone().lerp(b.t, f).normalize(),
  };
}

/* Noppe als Einheitsgeometrie (Achse = z) */
function studGeometry() {
  const g = new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H, 14);
  g.translate(0, 0, STUD_H / 2);
  g.rotateX(Math.PI / 2); /* Achse auf z drehen */
  return g;
}
const STUD_GEO = studGeometry();

function addStud(group, x, y, z, mat) {
  const s = new THREE.Mesh(STUD_GEO, mat);
  s.position.set(x, y, z);
  s.castShadow = true;
  group.add(s);
}

/* Noppen entlang beider Wand-Oberkanten im 1-Noppen-Raster */
function addEdgeStuds(group, samples, total, mat) {
  for (let d = 0.5; d < total - 0.05; d += 1) {
    const q = atDist(samples, total, d);
    const L = new THREE.Vector3().crossVectors(UP, q.t).normalize();
    for (const side of [-1, 1]) {
      const pos = q.p.clone().addScaledVector(L, side * EDGE_D);
      addStud(group, pos.x, pos.y, pos.z + WALL_H, mat);
    }
  }
}

/* Tunneldach: Bogenprofil ueber einem Streckenabschnitt */
function tunnelMesh(p, samples, total, mat) {
  const half = Math.min(1.05, total / 3);
  const d0 = total / 2 - half, d1 = total / 2 + half;
  const n = 14;
  const sub = [];
  for (let i = 0; i <= n; i++) {
    const q = atDist(samples, total, d0 + (d1 - d0) * (i / n));
    sub.push({ p: q.p.clone().addScaledVector(UP, 0.1), t: q.t });
  }
  /* Bogen: aeußere Halbkreisbahn, innen zurueck */
  const Ro = CH_W + WALL_T + 0.22, Ri = Ro - 0.18;
  const outline = [];
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI + (i / steps) * Math.PI; /* 180° -> 360° (linke -> rechte Seite) */
    outline.push([Math.cos(a) * Ro, 0.35 + Math.sin(a) * Ro]);
  }
  for (let i = steps; i >= 0; i--) {
    const a = Math.PI + (i / steps) * Math.PI;
    outline.push([Math.cos(a) * Ri, 0.35 + Math.sin(a) * Ri]);
  }
  const geo = geometryFrom(sub, outline);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/* Terminal (Start/Ziel): Platte + Noppen, Start mit Trichter, Ziel mit Becher */
function buildTerminal(p, mat) {
  const g = new THREE.Group();
  const z0 = (p.k === "start" ? p.level : 0) * LH;
  const cx = p.bx + p.bw / 2, cy = p.by + p.bh / 2;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(p.bw, p.bh, 0.35), mat);
  slab.position.set(cx, cy, z0 - 0.175);
  slab.castShadow = true;
  slab.receiveShadow = true;
  g.add(slab);
  for (let dx = -0.5; dx < p.bw - 0.4; dx += 1) {
    for (let dy = -0.5; dy < p.bh - 0.4; dy += 1) {
      const sx = p.bx + 0.5 + dx, sy = p.by + 0.5 + dy;
      if (Math.hypot(sx - cx, sy - cy) < 0.75) continue;
      addStud(g, sx, sy, z0, mat);
    }
  }
  if (p.k === "start") {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.13, 10, 24), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(cx, cy, z0 + 0.42);
    ring.castShadow = true;
    g.add(ring);
    const dip = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.44, 0.16, 20), mat);
    dip.position.set(cx, cy, z0 + 0.26);
    g.add(dip);
  } else {
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.62, 0.55, 24, 1, true), mat);
    wall.position.set(cx, cy, z0 + 0.28 + 0.275);
    wall.castShadow = true;
    g.add(wall);
    const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 24), mat);
    bottom.position.set(cx, cy, z0 + 0.33);
    bottom.receiveShadow = true;
    g.add(bottom);
  }
  return g;
}

/* Stuetzturm: Baustein-Stapel mit Noppen auf dem obersten Stein */
function buildTower(t, mat) {
  const g = new THREE.Group();
  const cx = t.cell[0] + 0.5, cy = t.cell[1] + 0.5;
  for (let k = 0; k < t.h; k++) {
    const brick = new THREE.Mesh(
      new THREE.BoxGeometry(TOWER_W, TOWER_W, BRICK_H), mat);
    brick.position.set(cx, cy, k + BRICK_H / 2);
    brick.castShadow = true;
    brick.receiveShadow = true;
    g.add(brick);
  }
  const zt = t.h - (LH - BRICK_H);
  for (const dx of [-0.22, 0.22]) for (const dy of [-0.22, 0.22]) {
    addStud(g, cx + dx, cy + dy, zt, mat);
  }
  return g;
}

/* Grundplatte mit Noppengitter (frei von bebauten Zellen) */
function buildPlate(plan) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: "#DCE8DC", roughness: 0.85 });
  const m = 0.6;
  const [x0, y0, w, h] = plan.bbox;
  const pw = w + 2 * m, ph = h + 2 * m;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 0.35), mat);
  plate.position.set(x0 + w / 2, y0 + h / 2, -0.175);
  plate.receiveShadow = true;
  g.add(plate);
  /* bebaute Zellen auf Ebene 0 */
  const occ = new Set();
  for (const p of plan.pieces) {
    const bottom = p.level - (p.drop ? 1 : 0);
    if (bottom > 0) continue;
    const f = DIRS[p.dir], r = RGT[p.dir];
    const bx = p.def.blk[0], by = p.def.blk[1], bw = p.def.blk[2], bh = p.def.blk[3];
    for (let lx = 0; lx < bw; lx++) for (let ly = 0; ly < bh; ly++) {
      const c = tp([bx + lx, by + ly], p.dir, [p.ox, p.oy]);
      occ.add(c[0] + "," + c[1]);
    }
  }
  const cells = [];
  for (let x = Math.floor(x0 - m); x < x0 + w + m; x++) {
    for (let y = Math.floor(y0 - m); y < y0 + h + m; y++) {
      if (!occ.has(x + "," + y)) cells.push([x + 0.5, y + 0.5]);
    }
  }
  const inst = new THREE.InstancedMesh(STUD_GEO, mat, cells.length);
  const mtx = new THREE.Matrix4();
  cells.forEach((c, i) => {
    mtx.makeTranslation(c[0], c[1], 0);
    inst.setMatrixAt(i, mtx);
  });
  inst.castShadow = true;
  inst.receiveShadow = true;
  g.add(inst);
  return g;
}

/* ============================================================
   Szenenaufbau: liefert Group + Kugelpfad (kumulative Distanz)
   ============================================================ */
export function buildTrack(plan, opts) {
  const o = opts || {};
  const root = new THREE.Group();
  const pieceGroups = [];
  const marblePts = [];   /* {x, y, z} */
  const marbleIdx = [];   /* Stueck-Index je Pfadpunkt */

  root.add(buildPlate(plan));

  if (o.showTowers !== false) {
    const towerMat = new THREE.MeshStandardMaterial({ color: "#8D6E63", roughness: 0.7 });
    for (const t of plan.towers) root.add(buildTower(t, towerMat));
  }

  plan.pieces.forEach((p, index) => {
    const color = p.k === "start" || p.k === "end" ? COLORS.start : COLORS[p.k];
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.02 });
    const g = new THREE.Group();
    g.userData = { index, mat };

    if (p.k === "start" || p.k === "end") {
      g.add(buildTerminal(p, mat));
    } else {
      const { pts, total } = samplePath(p);
      const mesh = new THREE.Mesh(geometryFrom(pts, channelOutline()), mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
      addEdgeStuds(g, pts, total, mat);
      if (p.def.cross) {
        /* Kreuzung: Querkanaele andeuten (Rillen quer zur Fahrbahn) */
        for (const qc of [[1, 0], [1, 2]]) {
          const a = tp(qc, p.dir, [p.ox, p.oy]);
          const z = p.level * LH;
          const groove = new THREE.Mesh(
            new THREE.BoxGeometry(1.55, 0.3, 0.05), mat);
          groove.position.set(a[0], a[1], z + 0.02);
          groove.rotation.z = Math.atan2(RGT[p.dir][1], RGT[p.dir][0]);
          g.add(groove);
        }
      }
      if (p.tunnel) {
        const tunMat = new THREE.MeshStandardMaterial({ color: "#607D8B", roughness: 0.55 });
        g.add(tunnelMesh(p, pts, total, tunMat));
      }
      /* Kugelpfad entlang des Kanals */
      const step = Math.max(1, Math.floor(pts.length / 24));
      for (let i = 0; i < pts.length; i += step) {
        const q = pts[i].p.clone().addScaledVector(UP, MARBLE_R);
        const last = marblePts[marblePts.length - 1];
        if (!last || last.x !== q.x || last.y !== q.y || last.z !== q.z) {
          marblePts.push(q);
          marbleIdx.push(index);
        }
      }
    }
    /* Terminals: Kugel startet im Startstueck-Center, endet im Becher */
    if (p.k === "start") {
      const q = new THREE.Vector3(p.bx + p.bw / 2, p.by + p.bh / 2, p.level * LH + 0.5);
      marblePts.push(q, q.clone().add(new THREE.Vector3(0.9, 0, 0)));
      marbleIdx.push(index, index);
    }
    if (p.k === "end") {
      const q = new THREE.Vector3(p.bx + p.bw / 2, p.by + p.bh / 2, 0 + 0.55);
      marblePts.push(q);
      marbleIdx.push(index);
    }
    root.add(g);
    pieceGroups.push(g);
  });

  return { root, pieceGroups, marblePts, marbleIdx };
}

/* Kumulative Distanzen fuer eine Punktliste (fuer konstante Rollgeschwindigkeit) */
export function marbleTrack(points) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + points[i].distanceTo(points[i - 1]));
  }
  const total = cum[cum.length - 1] || 1;
  return {
    total, cum,
    posAt(d) {
      const dd = clamp(d, 0, this.total);
      let i = 1;
      while (i < cum.length - 1 && cum[i] < dd) i++;
      const seg = cum[i] - cum[i - 1] || 1;
      const f = (dd - cum[i - 1]) / seg;
      return new THREE.Vector3().lerpVectors(points[i - 1], points[i], f);
    },
  };
}
