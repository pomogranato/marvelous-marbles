import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { buildTrack, marbleTrack, MARBLE_R, LH } from "./track3d";

/* ============================================================
   Echte 3D-Szene (Three.js): detailgetreue Bahndarstellung mit
   Orbit-Steuerung, Schatten und rollender Kugel.
   `upto`: Baustand – nur Stuecke mit Index <= upto sind sichtbar.
   ============================================================ */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export default function Scene3D({ plan, rot = 0, marble = true, showTowers = true, upto }) {
  const host = useRef(null);
  const state = useRef({}).current;

  /* ---------- Init: Renderer, Kamera, Licht, Loop ---------- */
  useEffect(() => {
    const el = host.current;
    if (!el) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none";

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#F2F7FA");
    scene.fog = new THREE.Fog("#F2F7FA", 90, 220);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 500);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 6;
    controls.maxDistance = 120;

    /* Licht: warmes Key-Licht mit Schatten + Himmel/Ambient + Fuelle */
    const hemi = new THREE.HemisphereLight("#dfeaf5", "#cbb9a4", 1.05);
    scene.add(hemi);
    const key = new THREE.DirectionalLight("#fff4e0", 1.5);
    key.position.set(18, 12, 26);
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
    fill.position.set(-14, -10, 18);
    scene.add(fill);

    /* Kugel */
    const marbleMesh = new THREE.Mesh(
      new THREE.SphereGeometry(MARBLE_R, 24, 18),
      new THREE.MeshStandardMaterial({ color: "#33424E", roughness: 0.25, metalness: 0.15 })
    );
    marbleMesh.castShadow = true;
    marbleMesh.visible = false;
    scene.add(marbleMesh);

    Object.assign(state, {
      renderer, scene, camera, controls, marbleMesh,
      group: null, track: null, dist: 0, speed: 5.5,
    });

    /* Resize */
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight || 400;
      if (!w) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    /* Animation */
    let raf = 0;
    const clock = new THREE.Clock();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(clock.getDelta(), 0.05);
      controls.update();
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
      controls.dispose();
      if (state.group) disposeGroup(state.group);
      renderer.dispose();
      el.removeChild(renderer.domElement);
      state.group = null;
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

    /* Kugelpfad */
    const pts = built.marblePts.map((q) => new THREE.Vector3(q.x, q.y, q.z).applyAxisAngle(
      new THREE.Vector3(1, 0, 0), -Math.PI / 2));
    state.track = marbleTrack(pts);
    state.marbleIdx = built.marbleIdx;
    state.dist = 0;

    /* Kamera auf Bahn zentrieren */
    const [x0, y0, w, h] = plan.bbox;
    const center = new THREE.Vector3(x0 + w / 2, 0, y0 + h / 2)
      .applyAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    const dist = Math.max(w, h, plan.startLevel * LH) * 1.55 + 6;
    state.controls.target.copy(center);
    state.camera.position.set(
      center.x + dist * 0.62, center.y + dist * 0.68, center.z + dist * 0.45);
    state.controls.update();
    state.cameraFitted = true;
    state.uptoTotal = plan.pieces.length;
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

  /* ---------- Drehung (rot 0..3 -> Azimut) ---------- */
  useEffect(() => {
    if (!state.controls || !state.cameraFitted) return;
    const c = state.controls.target;
    const off = state.camera.position.clone().sub(c);
    const r = Math.hypot(off.x, off.z);
    const el0 = off.y;
    const az = Math.atan2(off.x, off.z) + (rot * Math.PI) / 2;
    state.camera.position.set(c.x + Math.sin(az) * r, c.y + el0, c.z + Math.cos(az) * r);
    state.controls.update();
  }, [rot, state]);

  /* ---------- Baufortschritt ---------- */
  useEffect(() => {
    const total = upto == null ? Infinity : upto;
    if (state.pieceGroups) {
      for (const g of state.pieceGroups) {
        const built = g.userData.index <= total;
        const m = g.userData.mat;
        m.transparent = !built;
        m.opacity = built ? 1 : 0.1;
        m.depthWrite = built;
        m.needsUpdate = true;
      }
    }
    /* Kugel laeuft nur bis zum Ende des Baustands */
    if (state.track && plan) {
      state.builtDist = upto == null
        ? state.track.total
        : builtDist(clamp(total, 0, plan.pieces.length - 1));
      state.dist = 0;
    }
  }, [upto, plan, state]);

  /* ---------- Kugel an/aus ---------- */
  useEffect(() => {
    if (state.marbleMesh) {
      state.marbleMesh.visible = !!marble && plan && plan.ok && (upto == null || upto >= 1);
    }
  }, [marble, plan, upto, state]);

  return (
    <div ref={host} className="w-full rounded-2xl overflow-hidden border border-slate-200 bg-[#F2F7FA]"
      style={{ height: "min(72vh, 620px)", minHeight: 320 }} />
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
