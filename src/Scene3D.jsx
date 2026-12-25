import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { buildTrack, marbleTrack, MARBLE_R, LH } from "./track3d";

/* ============================================================
   Echte 3D-Szene (Three.js): detailgetreue Bahndarstellung.
   Die Kamera wird ausschliesslich ueber die Props gesteuert
   (Perspektiven-Presets + Pfeil-Buttons in der UI) – keine
   Drag-/Touch-/Scroll-Interaktion auf der Canvas.
     az:   Azimut in Radiant (0 = von "vorn")
     el:   Hoehenwinkel in Grad (88 = Draufsicht)
     zoom: Distanz-Faktor (1 = eingepasst)
   ============================================================ */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export default function Scene3D({ plan, az = 0, el = 28, zoom = 1, marble = true, showTowers = true, upto, hl, mini = false }) {
  const host = useRef(null);
  const state = useRef({}).current;

  /* ---------- Init: Renderer, Kamera, Licht, Loop ---------- */
  useEffect(() => {
    const el0 = host.current;
    if (!el0) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el0.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#F2F7FA");
    scene.fog = new THREE.Fog("#F2F7FA", 90, 220);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 500);

    const hemi = new THREE.HemisphereLight("#dfeaf5", "#cbb9a4", 1.05);
    scene.add(hemi);
    const key = new THREE.DirectionalLight("#fff4e0", 1.5);
    key.position.set(18, 26, 12);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 140;
    const s = 34;
    key.shadow.camera.left = -s; key.shadow.camera.right = s;
    key.shadow.camera.top = s; key.shadow.camera.bottom = -s;
    key.shadow.bias = -0.0004;
    scene.add(key);
    const fill = new THREE.DirectionalLight("#cfe3ff", 0.45);
    fill.position.set(-14, 18, -10);
    scene.add(fill);

    const marbleMesh = new THREE.Mesh(
      new THREE.SphereGeometry(MARBLE_R, 24, 18),
      new THREE.MeshStandardMaterial({ color: "#33424E", roughness: 0.25, metalness: 0.15 })
    );
    marbleMesh.castShadow = true;
    marbleMesh.visible = false;
    scene.add(marbleMesh);

    Object.assign(state, {
      renderer, scene, camera, marbleMesh,
      group: null, track: null, dist: 0, speed: 5.5,
      center: null, baseDist: 40,
    });

    const resize = () => {
      const w = el0.clientWidth, h = el0.clientHeight || 400;
      if (!w) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el0);
    resize();

    let raf = 0;
    const clock = new THREE.Clock();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (state.track && marbleMesh.visible) {
        state.dist = (state.dist + state.speed * dt) % Math.max(state.builtDist || state.track.total, 0.001);
        marbleMesh.position.copy(state.track.posAt(state.dist));
      }
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (state.group) disposeGroup(state.group);
      renderer.dispose();
      el0.removeChild(renderer.domElement);
      state.group = null;
      state.center = null;
    };
  }, [state]);

  /* ---------- Aufbau: Bahn einsetzen ---------- */
  useEffect(() => {
    if (!plan || !plan.ok || !state.scene) return;
    if (state.group) {
      state.scene.remove(state.group);
      disposeGroup(state.group);
    }
    const built = buildTrack(plan, { showTowers });
    /* Engine-Frame (z hoch) -> three-Frame (y hoch) */
    built.root.rotation.x = -Math.PI / 2;
    state.scene.add(built.root);
    state.group = built.root;
    state.pieceGroups = built.pieceGroups;

    const pts = built.marblePts.map((q) => new THREE.Vector3(q.x, q.y, q.z).applyAxisAngle(
      new THREE.Vector3(1, 0, 0), -Math.PI / 2));
    state.track = marbleTrack(pts);
    state.marbleIdx = built.marbleIdx;
    state.dist = 0;
    state.builtDist = state.track.total;

    /* Kamera-Zentrum und Grund-Distanz */
    const [x0, y0, w, h] = plan.bbox;
    state.center = new THREE.Vector3(x0 + w / 2, plan.startLevel * LH / 2, y0 + h / 2)
      .applyAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    state.baseDist = Math.max(w, h, plan.startLevel * LH) * 1.55 + 6;
  }, [plan, showTowers, state]);

  /* Distanz-Ende des Kugelpfads fuer den aktuellen Baustand */
  const builtDist = (endIdx) => {
    if (!state.track || !state.marbleIdx) return Infinity;
    if (endIdx == null) return state.track.total;
    let d = 0;
    for (let j = 0; j < state.marbleIdx.length; j++) {
      if (state.marbleIdx[j] <= endIdx) d = state.track.cum[j];
    }
    return d;
  };

  /* ---------- Kamera: Perspektive aus az/el/zoom ---------- */
  useEffect(() => {
    if (!state.center || !state.camera) return;
    const c = state.center;
    const r = state.baseDist * clamp(zoom, 0.35, 3);
    const a = ((az % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    /* Hoechstens 88° – exakt senkrecht waere die Kamera-Achse
       parallel zur up-Achse (lookAt entartet). */
    const e = clamp(el, 3, 88) * Math.PI / 180;
    const dir = new THREE.Vector3(
      Math.sin(a) * Math.cos(e),
      Math.sin(e),
      Math.cos(a) * Math.cos(e));
    state.camera.position.copy(c).addScaledVector(dir, r);
    state.camera.up.set(0, 1, 0);
    state.camera.lookAt(c);
  }, [az, el, zoom, plan, state]);

  /* ---------- Baufortschritt & Hervorhebung ---------- */
  useEffect(() => {
    const total = upto == null ? Infinity : upto;
    if (state.pieceGroups) {
      for (const g of state.pieceGroups) {
        const built = g.userData.index <= total;
        const m = g.userData.mat;
        m.transparent = !built || hl != null;
        m.opacity = !built ? 0.1 : (hl != null && g.userData.index !== hl ? 0.35 : 1);
        m.depthWrite = built;
        if (hl != null && g.userData.index === hl) {
          m.emissive = new THREE.Color("#FF9800");
          m.emissiveIntensity = 0.45;
        } else {
          m.emissive = new THREE.Color("#000000");
          m.emissiveIntensity = 0;
        }
        m.needsUpdate = true;
      }
    }
    if (state.track && plan) {
      state.builtDist = upto == null
        ? state.track.total
        : builtDist(clamp(total, 0, plan.pieces.length - 1));
      state.dist = 0;
    }
  }, [upto, hl, plan, state]);

  /* ---------- Kugel an/aus ---------- */
  useEffect(() => {
    if (state.marbleMesh) {
      state.marbleMesh.visible = !!marble && plan && plan.ok && (upto == null || upto >= 1);
    }
  }, [marble, plan, upto, state]);

  return (
    <div ref={host} className="w-full rounded-2xl overflow-hidden border border-slate-200 bg-[#F2F7FA]"
      style={mini ? { height: 170 } : { height: "min(72vh, 620px)", minHeight: 320 }} />
  );
}

function disposeGroup(g) {
  g.traverse((o) => {
    if (o.geometry && o.geometry.dispose) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => m.dispose && m.dispose());
    }
  });
}
