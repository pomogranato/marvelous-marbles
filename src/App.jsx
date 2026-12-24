import React, { useState, useEffect, useMemo } from "react";
import { tp, D, COLORS, SIZES, STYLES, PRESETS, PIECE_ROWS, generateAny } from "./engine";
import { MODELS, buildModelPlan } from "./models";
import Scene3D from "./Scene3D";

/* ---------- Darstellungs-Helfer ---------- */
const colName = (x) => { let s = "", n = x + 1; while (n > 0) { n--; s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26); } return s; };
const ref = (c) => "Spalte " + colName(c[0]) + ", Reihe " + (c[1] + 1);
const DIRWORD = ["nach Osten →", "nach Süden ↓", "nach Westen ←", "nach Norden ↑"];
const PERSP = {
  anleitung: { label: "🏗️ Anleitung", az: 0.61, el: 28, hint: "Schräge Ansicht wie in der Bauanleitung" },
  draufsicht: { label: "🗺️ Draufsicht", az: 0, el: 88, hint: "Von oben, wie ein Bauplan" },
  vogel: { label: "🦅 Vogelperspektive", az: 2.2, el: 55, hint: "Steil von oben schräg" },
  seite: { label: "👀 Seitansicht", az: Math.PI / 2, el: 8, hint: "Fast auf Augenhöhe" },
};

function smoothPath(pts) {
  if (!pts || pts.length < 2) return "";
  const f = (n) => (Math.round(n * 100) / 100);
  let d = "M" + f(pts[0][0]) + "," + f(pts[0][1]);
  if (pts.length === 2) { d += " L" + f(pts[1][0]) + "," + f(pts[1][1]); return d; }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += " Q" + f(pts[i][0]) + "," + f(pts[i][1]) + " " + f(mx) + "," + f(my);
  }
  const last = pts[pts.length - 1];
  d += " L" + f(last[0]) + "," + f(last[1]);
  return d;
}
function chevronPts(pts) {
  if (!pts || pts.length < 2) return null;
  const a = pts[pts.length - 2], b = pts[pts.length - 1];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L;
  const tip = [b[0] + ux * 0.26, b[1] + uy * 0.26];
  const p1 = [b[0] - uy * 0.17 - ux * 0.1, b[1] + ux * 0.17 - uy * 0.1];
  const p2 = [b[0] + uy * 0.17 - ux * 0.1, b[1] - ux * 0.17 - uy * 0.1];
  return [tip, p1, p2];
}

/* ---------- Bauplan-Grafik ---------- */
function PlanSvg({ plan, upto, hl, marble, mini, showTowers }) {
  if (!plan || !plan.ok) return null;
  const all = plan.pieces;
  const shown = upto == null ? all : all.slice(0, upto + 1);
  const bb = plan.bbox;
  const pad = mini ? 0.6 : 1.2;
  const vb = (bb[0] - pad) + " " + (bb[1] - pad) + " " + (bb[2] + pad * 2) + " " + (bb[3] + pad * 2);
  const sorted = [...shown].sort((a, b) => a.level - b.level);
  const marblePts = [];
  for (const p of all) for (const c of (upto == null ? p.chan : [])) marblePts.push(c);
  const marbleD = smoothPath(marblePts);
  const dur = Math.max(4, Math.round(plan.travel / 6));
  return (
    <svg viewBox={vb} className="w-full h-auto" style={mini ? { maxHeight: 150 } : null}>
      <rect x={bb[0] - pad} y={bb[1] - pad} width={bb[2] + pad * 2} height={bb[3] + pad * 2} rx={0.5} fill="#EDF2EC" />
      {(() => {
        const dots = [];
        const x0 = Math.floor(bb[0]) - 1, x1 = Math.ceil(bb[0] + bb[2]) + 1, y0 = Math.floor(bb[1]) - 1, y1 = Math.ceil(bb[1] + bb[3]) + 1;
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) dots.push(<circle key={"d" + x + "_" + y} cx={x + 0.5} cy={y + 0.5} r={0.055} fill="#00000018" />);
        return dots;
      })()}
      {sorted.map((p, i) => {
        const isHl = hl != null && all[hl] === p;
        const color = p.k === "start" || p.k === "end" ? COLORS.start : COLORS[p.k];
        const chev = p.k !== "end" ? chevronPts(p.chan) : null;
        const badgeTxt = p.k === "start" ? "▲" : p.drop ? p.level + "→" + (p.level - 1) : "" + p.level;
        return (
          <g key={i}>
            <rect x={p.bx + 0.09} y={p.by + 0.09} width={p.bw - 0.18} height={p.bh - 0.18} rx={0.24}
              fill={isHl ? "#FF9800" : color} stroke="rgba(0,0,0,0.22)" strokeWidth={0.07} opacity={upto != null && !isHl ? 0.55 : 1} />
            <path d={smoothPath(p.chan)} fill="none" stroke="#FFFFFF" strokeWidth={0.3} strokeLinecap="round" opacity={upto != null && !isHl ? 0.8 : 1} />
            {p.def.cross ? (
              <path d={smoothPath([tp([1, 0], p.dir, [p.ox, p.oy]), tp([1, 2], p.dir, [p.ox, p.oy])])} fill="none" stroke="#FFFFFF" strokeWidth={0.22} strokeDasharray="0.18 0.14" opacity={0.85} />
            ) : null}
            {chev ? <polygon points={chev.map((c) => c[0] + "," + c[1]).join(" ")} fill="rgba(0,0,0,0.4)" /> : null}
            {p.tunnel && (upto == null || all[hl] === p) ? (
              <g>
                <rect x={p.bx + p.bw / 2 - 1.05} y={p.by + 0.12} width={2.1} height={p.bh - 0.24} rx={0.35} fill="#455A64" opacity={0.92} />
                <rect x={p.bx + p.bw / 2 - 0.85} y={p.by + 0.3} width={0.5} height={p.bh - 0.6} rx={0.2} fill="#FFFFFF" opacity={0.25} />
              </g>
            ) : null}
            {p.k === "start" ? (
              <g>
                <circle cx={p.ox + 1} cy={p.oy + 1} r={0.3} fill="#FFFFFF" stroke="rgba(0,0,0,0.3)" strokeWidth={0.05} />
                <text x={p.bx + p.bw / 2} y={p.by - 0.25} fontSize={0.62} textAnchor="middle" fill="#37474F" fontWeight="bold">START</text>
              </g>
            ) : null}
            {p.k === "end" ? (
              <g>
                <circle cx={p.ox + 1} cy={p.oy + 1} r={0.32} fill="#FFFFFF" stroke="rgba(0,0,0,0.3)" strokeWidth={0.05} />
                <text x={p.bx + p.bw / 2} y={p.by + p.bh + 0.72} fontSize={0.62} textAnchor="middle" fill="#37474F" fontWeight="bold">ZIEL</text>
              </g>
            ) : null}
            {p.k !== "start" && !mini ? (
              <g>
                <circle cx={p.entry[0]} cy={p.entry[1]} r={p.drop ? 0.56 : 0.42} fill="#FFFFFF" stroke="rgba(0,0,0,0.25)" strokeWidth={0.06} />
                <text x={p.entry[0]} y={p.entry[1] + (p.drop ? 0.18 : 0.17)} fontSize={p.drop ? 0.42 : 0.5} textAnchor="middle" fill="#37474F" fontWeight="bold">{badgeTxt}</text>
              </g>
            ) : null}
          </g>
        );
      })}
      {showTowers && upto == null ? plan.towers.map((t, i) => (
        <g key={"t" + i}>
          <rect x={t.cell[0] + 0.16} y={t.cell[1] + 0.16} width={0.68} height={0.68} rx={0.16} fill="#8D6E63" stroke="rgba(255,255,255,0.7)" strokeWidth={0.06} />
          <text x={t.cell[0] + 0.5} y={t.cell[1] + 0.62} fontSize={0.42} textAnchor="middle" fill="#FFFFFF" fontWeight="bold">{t.h}</text>
          {t.shifted ? <circle cx={t.cell[0] + 0.82} cy={t.cell[1] + 0.2} r={0.17} fill="#F44336" stroke="#fff" strokeWidth={0.05} /> : null}
        </g>
      )) : null}
      {marble && upto == null && marbleD ? (
        <circle r={0.26} fill="#263238" stroke="#FFFFFF" strokeWidth={0.07}>
          <animateMotion dur={dur + "s"} repeatCount="indefinite" path={marbleD} />
        </circle>
      ) : null}
    </svg>
  );
}

/* ---------- Höhenprofil ---------- */
function Profile({ plan }) {
  const prof = plan.profile;
  const maxL = Math.max(2, plan.startLevel);
  const sx = (t) => 8 + (t / Math.max(1, plan.travel)) * 284;
  const sy = (l) => 82 - (l / maxL) * 70;
  const pts = prof.map((p) => sx(p[0]) + "," + sy(p[1])).join(" ");
  const area = "8,84 " + pts + " " + sx(plan.travel) + ",84";
  return (
    <svg viewBox="0 0 300 92" className="w-full h-auto">
      <rect x={0} y={0} width={300} height={92} fill="transparent" />
      <polygon points={area} fill="#66BB6A33" />
      <polyline points={pts} fill="none" stroke="#43A047" strokeWidth={2.2} strokeLinejoin="round" />
      {prof.filter((p, i) => i > 0 && p[1] < prof[i - 1][1]).map((p, i) => (
        <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={2.4} fill="#2E7D32" />
      ))}
      {[0, ...Array(maxL).keys()].filter((v, i, a) => a.indexOf(v) === i).map((l) => (
        <text key={l} x={3} y={sy(l) + 3} fontSize={8} fill="#78909C">{l}</text>
      ))}
      <text x={8} y={10} fontSize={9} fill="#455A64" fontWeight="bold">Höhenprofil: Start auf Ebene {plan.startLevel}</text>
      <text x={292} y={90} fontSize={9} fill="#455A64" textAnchor="end">Ziel: Ebene 0</text>
    </svg>
  );
}

/* ---------- kleine UI-Bausteine ---------- */
const Stars = ({ v, label }) => (
  <span className="whitespace-nowrap">
    <span className="text-amber-500">{"★".repeat(Math.round(v))}</span>
    <span className="text-slate-300">{"★".repeat(5 - Math.round(v))}</span>
    {label ? <span className="ml-1 text-xs text-slate-500">{label}</span> : null}
  </span>
);
const Chip = ({ children, tone }) => (
  <span className={"inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold " + (tone || "bg-slate-100 text-slate-700")}>{children}</span>
);

/* ---------- App ---------- */
function loadState() {
  try {
    const raw = localStorage.getItem("hubelino-gen-v1");
    if (raw) return JSON.parse(raw);
  } catch (e) { }
  return null;
}
function saveState(st) {
  try { localStorage.setItem("hubelino-gen-v1", JSON.stringify(st)); } catch (e) { }
}
const newSeed = () => Math.random().toString(36).slice(2, 8);

export default function App() {
  const saved = useMemo(loadState, []);
  const [size, setSize] = useState(saved?.size || "gross");
  const [style, setStyle] = useState(saved?.style || "gemischt");
  const initialPresetId = !saved ? "maxi213" : PRESETS[saved.presetId] ? saved.presetId : "custom";
  const [presetId, setPresetId] = useState(initialPresetId);
  const [inv, setInv] = useState(saved?.inv || (PRESETS[initialPresetId] || PRESETS.maxi213).inv);
  const [seed, setSeed] = useState(saved?.seed || newSeed());
  const [tab, setTab] = useState("plan");
  const [marbleOn, setMarbleOn] = useState(saved?.marbleOn !== false);
  const [persp, setPersp] = useState(saved?.persp || (saved?.view === "2d" ? "draufsicht" : "anleitung"));
  const [az, setAz] = useState(null);
  const [el, setEl] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [upto3d, setUpto3d] = useState(null);
  const [history, setHistory] = useState(saved?.history || []);
  const [flash, setFlash] = useState("");
  const [modelId, setModelId] = useState(saved?.modelId || null);

  const P = PERSP[persp] || PERSP.anleitung;
  const azNow = az == null ? P.az : az;
  const elNow = el == null ? P.el : el;
  const setPreset = (key) => { setPersp(key); setAz(null); setEl(null); };
  const nudge = (dAz, dEl) => {
    setPersp(null);
    setAz((((azNow + dAz) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
    setEl(Math.max(5, Math.min(88, elNow + dEl)));
  };
  useEffect(() => {
    saveState({ size, style, presetId, inv, seed, marbleOn, persp, zoom, history, modelId });
  }, [size, style, presetId, inv, seed, marbleOn, persp, zoom, history, modelId]);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(""), 3000);
    return () => clearTimeout(t);
  }, [flash]);

  const genPlan = useMemo(() => {
    try { return generateAny(size, style, inv, seed); }
    catch (e) { return { error: "Unerwarteter Fehler: " + e.message }; }
  }, [size, style, inv, seed]);
  const modelPlans = useMemo(() => MODELS.map((m) => {
    try { return { model: m, plan: buildModelPlan(m) }; }
    catch (e) { return { model: m, plan: { error: "Unerwarteter Fehler: " + e.message } }; }
  }), []);
  const activeEntry = modelPlans.find((e) => e.model.id === modelId) || null;
  const activeModel = activeEntry ? activeEntry.model : null;
  const plan = activeEntry ? activeEntry.plan : genPlan;
  const invView = activeModel && PRESETS[activeModel.set] ? PRESETS[activeModel.set].inv : inv;
  useEffect(() => { setUpto3d(null); }, [plan]);

  const applyPreset = (id) => { setPresetId(id); setInv({ ...PRESETS[id].inv }); };
  const verdict = (v) => {
    if (!plan.ok || activeModel) return;
    setHistory([{ name: plan.name, seed, size, style, verdict: v, ts: Date.now() }, ...history].slice(0, 30));
    setFlash(v === "ok" ? "Toll! Die Bahn ist im Verlauf gespeichert, dieselbe könnt ihr jederzeit über den Code nachbauen." : "Notiert! Die Bahn ist im Verlauf gespeichert.");
  };

  const usedOf = (k) => (plan.ok ? (plan.used[k] || 0) : 0);
  const tabs = [
    { id: "plan", label: "🗺️ Bauplan" },
    { id: "models", label: "📖 Fertige Anleitungen" },
    { id: "steps", label: "🧱 Schritt für Schritt" },
    { id: "parts", label: "📋 Stückliste" },
    { id: "inv", label: "🧰 Mein Bestand" },
    { id: "hist", label: "📜 Verlauf" },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 via-amber-50 to-emerald-50 text-slate-800">
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
        {/* Kopf */}
        <header className="flex flex-wrap items-center gap-3">
          <div className="text-4xl">🎢</div>
          <div className="flex-1 min-w-[240px]">
            <h1 className="text-2xl font-extrabold tracking-tight">Marvelous Marbles</h1>
            <p className="text-sm text-slate-500">Zufällige Kugelbahn-Baupläne, die genau in euer Set passen. Nie wieder ohne Anleitung bauen!</p>
          </div>
          <button onClick={() => { setSeed(newSeed()); setFlash(""); setModelId(null); }}
            className="rounded-full bg-amber-400 hover:bg-amber-300 text-slate-900 font-bold px-5 py-2.5 shadow transition">
            🎲 Neue Bahn
          </button>
        </header>

        {/* Steuerung */}
        {!activeModel ? (
        <div className="bg-white rounded-2xl shadow p-4 flex flex-wrap gap-4 items-end">
          <div>
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-1">Größe</div>
            <div className="flex rounded-xl overflow-hidden border border-slate-200">
              {Object.entries(SIZES).map(([k, s]) => (
                <button key={k} onClick={() => setSize(k)}
                  className={"px-3.5 py-2 text-sm font-semibold " + (size === k ? "bg-slate-800 text-white" : "bg-white text-slate-600 hover:bg-slate-50")}>
                  {s.emoji} {s.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-1">Stil</div>
            <select value={style} onChange={(e) => setStyle(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold bg-white">
              {Object.entries(STYLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div>
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-1">Mein Set</div>
            <select value={presetId} onChange={(e) => applyPreset(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold bg-white max-w-[260px]">
              {Object.entries(PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
              {presetId === "custom" ? <option value="custom">Eigener Bestand</option> : null}
            </select>
          </div>
          <div>
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-1">Code der Bahn</div>
            <div className="flex items-center gap-2">
              <input value={seed} onChange={(e) => setSeed(e.target.value || "x")}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono w-28 bg-white" />
              <label className="flex items-center gap-1.5 text-sm text-slate-600 select-none cursor-pointer">
                <input type="checkbox" checked={marbleOn} onChange={(e) => setMarbleOn(e.target.checked)} />
                🟡 Kugel
              </label>
            </div>
          </div>
        </div>
        ) : (
        <div className="bg-white rounded-2xl shadow p-4 flex flex-wrap gap-3 items-center">
          <div className="text-3xl">📖</div>
          <div className="flex-1 min-w-[240px]">
            <div className="font-extrabold">Fertige Anleitung: „{activeModel.name}“</div>
            <div className="text-sm text-slate-500">{activeModel.desc}</div>
            <div className="text-xs text-slate-400 mt-0.5">Passend für: {PRESETS[activeModel.set]?.label}</div>
          </div>
          <label className="flex items-center gap-1.5 text-sm text-slate-600 select-none cursor-pointer">
            <input type="checkbox" checked={marbleOn} onChange={(e) => setMarbleOn(e.target.checked)} />
            🟡 Kugel
          </label>
          <button onClick={() => setTab("models")}
            className="rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-4 py-2 text-sm">
            📖 Übersicht
          </button>
          <button onClick={() => setModelId(null)}
            className="rounded-full bg-slate-800 hover:bg-slate-700 text-white font-bold px-4 py-2 text-sm">
            ✖ Schließen
          </button>
        </div>
        )}

        {flash ? <div className="rounded-xl bg-emerald-100 text-emerald-800 text-sm font-semibold px-4 py-2.5">{flash}</div> : null}

        {/* Tabs */}
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={"rounded-full px-4 py-2 text-sm font-bold transition " + (tab === t.id ? "bg-slate-800 text-white shadow" : "bg-white text-slate-600 hover:bg-slate-100")}>
              {t.label}
            </button>
          ))}
        </div>

        {plan.error ? (
          <div className="bg-white rounded-2xl shadow p-6">
            <div className="text-3xl mb-2">🤔</div>
            <h2 className="font-bold text-lg mb-1">{activeModel ? "Diese fertige Anleitung ist leider fehlerhaft" : "Hier ist der Generator nicht losgefahren"}</h2>
            <p className="text-sm text-slate-600 mb-4">{plan.error}</p>
            <div className="flex gap-2">
              {activeModel ? (
                <button onClick={() => { setModelId(null); setTab("models"); }} className="rounded-full bg-slate-800 text-white font-bold px-4 py-2 text-sm">📖 Zur Übersicht</button>
              ) : (
                <>
                  <button onClick={() => setSeed(newSeed())} className="rounded-full bg-amber-400 hover:bg-amber-300 font-bold px-4 py-2 text-sm">🎲 Neue Bahn</button>
                  <button onClick={() => setTab("inv")} className="rounded-full bg-slate-800 text-white font-bold px-4 py-2 text-sm">Bestand prüfen</button>
                </>
              )}
            </div>
          </div>
        ) : null}

        {/* ---------- Tab: Bauplan ---------- */}
        {tab === "plan" && plan.ok ? (
          <div className="space-y-5">
            <div className="bg-white rounded-2xl shadow p-5">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-3">
                <h2 className="text-xl font-extrabold">„{plan.name}“</h2>
                <Chip tone="bg-emerald-100 text-emerald-700"><Stars v={plan.stats.fun} /> Spannung</Chip>
                <Chip tone="bg-sky-100 text-sky-700">Schwierigkeit: <Stars v={plan.stats.diff} /></Chip>
                {activeModel ? (
                  <Chip tone="bg-sky-100 text-sky-700">Set: {PRESETS[activeModel.set]?.label}</Chip>
                ) : (
                  <Chip>Code: <span className="font-mono">{seed}</span></Chip>
                )}
              </div>
              <div className="flex flex-wrap gap-2 mb-4 text-xs">
                <Chip tone="bg-amber-100 text-amber-800">{plan.pieces.length} Bauteile</Chip>
                <Chip tone="bg-amber-100 text-amber-800">Start: Ebene {plan.startLevel} ({plan.startLevel} Bausteine hoch)</Chip>
                <Chip tone="bg-amber-100 text-amber-800">{plan.stats.turns} Kurven &amp; Kehren</Chip>
                <Chip tone="bg-amber-100 text-amber-800">{plan.stats.slides} Rutschen</Chip>
                {plan.stats.crossings > 0 ? <Chip tone="bg-purple-100 text-purple-700">{plan.stats.crossings}× Über-/Unterführung!</Chip> : null}
                {plan.tun > 0 ? <Chip tone="bg-blue-100 text-blue-700">{plan.tun} Tunnel</Chip> : null}
                <Chip tone="bg-orange-100 text-orange-800">{plan.towers.length} Stütztürme (ca. {plan.bricks} Bausteine)</Chip>
              </div>
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <div className="flex flex-wrap rounded-xl overflow-hidden border border-slate-200">
                  {Object.entries(PERSP).map(([key, p]) => (
                    <button key={key} onClick={() => setPreset(key)} title={p.hint}
                      className={"px-3.5 py-2 text-sm font-semibold border-l border-slate-200 first:border-l-0 " + (persp === key ? "bg-slate-800 text-white" : "bg-white text-slate-600 hover:bg-slate-50")}>
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="flex rounded-xl overflow-hidden border border-slate-200" title="Ansicht drehen">
                  <button onClick={() => nudge(-Math.PI / 12, 0)} title="Nach links drehen"
                    className="px-3 py-2 text-sm font-bold bg-white text-slate-600 hover:bg-slate-50">⟲</button>
                  <button onClick={() => nudge(Math.PI / 12, 0)} title="Nach rechts drehen"
                    className="px-3 py-2 text-sm font-bold bg-white text-slate-600 hover:bg-slate-50 border-l border-slate-200">⟳</button>
                  <button onClick={() => nudge(0, 10)} title="Höher / von oben"
                    className="px-3 py-2 text-sm font-bold bg-white text-slate-600 hover:bg-slate-50 border-l border-slate-200">⬆︎</button>
                  <button onClick={() => nudge(0, -10)} title="Tiefer / auf Augenhöhe"
                    className="px-3 py-2 text-sm font-bold bg-white text-slate-600 hover:bg-slate-50 border-l border-slate-200">⬇︎</button>
                  <button onClick={() => setZoom((z) => Math.max(0.4, z * 0.85))} title="Näher ran"
                    className="px-3 py-2 text-sm font-bold bg-white text-slate-600 hover:bg-slate-50 border-l border-slate-200">➕</button>
                  <button onClick={() => setZoom((z) => Math.min(3, z * 1.18))} title="Weiter weg"
                    className="px-3 py-2 text-sm font-bold bg-white text-slate-600 hover:bg-slate-50 border-l border-slate-200">➖</button>
                </div>
                <span className="text-xs text-slate-400">
                  Echte 3D-Ansicht (Three.js): Perspektive wählen oder mit den Pfeilen drehen – die Draufsicht ist eine Perspektive davon.
                </span>
              </div>
              <div>
                <Scene3D plan={plan} az={azNow} el={elNow} zoom={zoom} marble={marbleOn} showTowers upto={upto3d} />
                <div className="mt-3 flex items-center gap-3">
                    <span className="text-xs font-semibold text-slate-600 shrink-0">🏗️ Baustand:</span>
                    <input
                      type="range" min={0} max={plan.pieces.length}
                      value={upto3d == null ? plan.pieces.length : upto3d}
                      onChange={(e) => setUpto3d(+e.target.value)}
                      className="w-full max-w-md accent-slate-800" />
                    <span className="text-xs text-slate-500 shrink-0">
                      Schritt {upto3d == null ? plan.pieces.length : upto3d} von {plan.pieces.length}
                      {upto3d != null && upto3d < plan.pieces.length ? " – Rest als Schatten" : ""}
                    </span>
                  </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#FFC107] align-middle" /> Bahnen</span>
                <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#EF5350] align-middle" /> Kurven</span>
                <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#42A5F5] align-middle" /> Kehren</span>
                <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#66BB6A] align-middle" /> Rutschen</span>
                <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#26A69A] align-middle" /> Kurvenrutschen</span>
                <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#5C6BC0] align-middle" /> Wenderutschen</span>
                <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#7E57C2] align-middle" /> Kreuzung</span>
                <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#8D6E63] align-middle" /> Stützturm (Zahl = Höhe)</span>
                <span>Die rollende Kugel zeigt die Laufrichtung – Reihenfolge und Positionen stehen in der Schritt-für-Schritt-Anleitung.</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow p-5">
              <h3 className="font-bold mb-2">Höhenprofil</h3>
              <Profile plan={plan} />
              <p className="text-xs text-slate-500 mt-1">Jeder grüne Punkt ist eine Rutsche: Die Kugel fällt dabei um eine Baustein-Höhe.</p>
            </div>

            <div className="bg-white rounded-2xl shadow p-5">
              <h3 className="font-bold mb-3">🔍 Kugel-Check</h3>
              <ul className="space-y-2 text-sm">
                <li className="flex gap-2"><span>✅</span><span>Die Bahn führt stetig abwärts, von Ebene {plan.startLevel} bis Ebene 0. Die Kugel muss nie bergauf.</span></li>
                <li className="flex gap-2"><span>✅</span><span>Alle {plan.stats.trackUsed} Bahnelemente + Start und Ziel {activeModel ? "passen komplett in euer Set (" + (PRESETS[activeModel.set]?.label || "") + ")" : "stammen aus eurem Bestand, nichts fehlt"}.</span></li>
                <li className="flex gap-2"><span>✅</span><span>Keine Kollisionen: Alle Teile passen sauber nebeneinander bzw. mit mindestens einer Baustein-Höhe Abstand übereinander.</span></li>
                {plan.stats.crossings > 0 ? (
                  <li className="flex gap-2"><span>🤩</span><span>Spannend: Die Kugel fährt {plan.stats.crossings === 1 ? "einmal" : plan.stats.crossings + "mal"} unter einer anderen Bahnebene hindurch oder darüber hinweg!</span></li>
                ) : null}
                {plan.maxFlat > 14 ? (
                  <li className="flex gap-2"><span>⚠️</span><span>Längere flache Strecke ({Math.round(plan.maxFlat)} Noppen ohne Gefälle): Die Kugel wird dort sichtbar langsamer. Wenn ihr mehr Schwung wollt, baut an der Stelle eine Extra-Rutsche ein.</span></li>
                ) : (
                  <li className="flex gap-2"><span>✅</span><span>Die flachen Zwischenstrecken sind kurz genug, damit die Kugel gut in Schwung bleibt.</span></li>
                )}
                {invView.bricks > 0 && plan.bricks > invView.bricks ? (
                  <li className="flex gap-2"><span>⚠️</span><span>Für die Stütztürme braucht ihr ca. {plan.bricks} Bausteine, im Set sind {invView.bricks}. Ergänzt einfach mit euren übrigen Duplo-Steinen.</span></li>
                ) : invView.bricks === 0 ? (
                  <li className="flex gap-2"><span>ℹ️</span><span>Für die {plan.towers.length} Stütztürme braucht ihr ca. {plan.bricks} Bausteine: Nutzt dafür eure vorhandenen Klemmbausteine (Duplo).</span></li>
                ) : (
                  <li className="flex gap-2"><span>✅</span><span>Stütztürme: ca. {plan.bricks} von {invView.bricks} Bausteinen werden gebraucht.</span></li>
                )}
              </ul>
              {!activeModel ? (
                <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold mr-1">Habt ihr sie gebaut? Wie war sie?</span>
                  <button onClick={() => verdict("ok")} className="rounded-full bg-emerald-500 hover:bg-emerald-400 text-white text-sm font-bold px-4 py-2">🏆 Läuft super!</button>
                  <button onClick={() => verdict("fix")} className="rounded-full bg-orange-500 hover:bg-orange-400 text-white text-sm font-bold px-4 py-2">🔧 Muss umgebaut werden</button>
                </div>
              ) : null}
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 leading-relaxed">
              <b>Tipp zum Bauen:</b> Legt zuerst die Grundplatte(n) oder baut frei auf dem Tisch. Die braunen Punkte im Plan zeigen, wo Stütztürme stehen (Zahl = Höhe in Bausteinen). Rutscht eine Bahn unter einer anderen hindurch, steht der Turm etwas versetzt daneben. Und: Der Plan ist ein Vorschlag, wenn etwas nicht sofort klappt, darf die Bahn ruhig leicht abweichen, Hauptsache, die Kugel rollt!
            </div>
          </div>
        ) : null}

        {/* ---------- Tab: Fertige Anleitungen ---------- */}
        {tab === "models" ? (
          <div className="space-y-5">
            <div className="bg-white rounded-2xl shadow p-5">
              <h3 className="font-bold mb-1">📖 Fertige Bauanleitungen</h3>
              <p className="text-sm text-slate-600 mb-2">
                Feste Modelle zum Nachbauen – ganz ohne Würfeln. Wählt eine Anleitung aus, seht euch das fertige Bauwerk in 2D und 3D an und baut es Schritt für Schritt nach.
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Die <b>offiziellen Original-Anleitungen von Hubelino</b> (PDFs zu allen Sets) findet ihr auf{" "}
                <a href="https://www.hubelino.de/anleitungen/" target="_blank" rel="noreferrer" className="text-sky-700 underline">hubelino.de/anleitungen</a>.
                Sie sind urheberrechtlich geschützt und werden deshalb hier verlinkt statt kopiert.
                Die Modelle unten sind eigene Entwürfe im Hubelino-Stil mit denselben Teile-Farben wie im Generator.
              </p>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              {modelPlans.map(({ model, plan: mp }) => (
                <div key={model.id} className="bg-white rounded-2xl shadow p-4 flex flex-col">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="font-bold">{model.name}</span>
                    {mp.ok ? <Stars v={mp.stats.diff} label="Schwierigkeit" /> : null}
                    {activeModel && activeModel.id === model.id ? <Chip tone="bg-emerald-100 text-emerald-700">geöffnet</Chip> : null}
                  </div>
                  <p className="text-xs text-slate-500 mb-2">{model.desc}</p>
                  {mp.ok ? (
                    <>
                      <PlanSvg plan={mp} mini />
                      <div className="flex flex-wrap gap-1.5 my-2 text-[11px]">
                        <Chip tone="bg-amber-100 text-amber-800">{mp.pieces.length} Bauteile</Chip>
                        <Chip tone="bg-amber-100 text-amber-800">Start: Ebene {mp.startLevel}</Chip>
                        {mp.stats.crossings > 0 ? <Chip tone="bg-purple-100 text-purple-700">{mp.stats.crossings}× Über-/Unterführung</Chip> : null}
                        {mp.tun > 0 ? <Chip tone="bg-blue-100 text-blue-700">{mp.tun} Tunnel</Chip> : null}
                      </div>
                      <div className="text-xs text-slate-400 mb-2">Passt in: {PRESETS[model.set]?.label}</div>
                      <button onClick={() => { setModelId(model.id); setTab("plan"); }}
                        className="mt-auto rounded-full bg-slate-800 hover:bg-slate-700 text-white text-sm font-bold px-4 py-2">
                        ▶ Anleitung ansehen
                      </button>
                    </>
                  ) : (
                    <p className="text-sm text-red-500">⚠️ {mp.error}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* ---------- Tab: Schritt für Schritt ---------- */}
        {tab === "steps" && plan.ok ? (
          <div className="space-y-5">
            <div className="bg-white rounded-2xl shadow p-5">
              <h3 className="font-bold mb-2">So baut ihr die „{plan.name}“</h3>
              <ol className="list-decimal ml-5 text-sm space-y-1 text-slate-600">
                <li>Sucht euch die Teile aus der Stückliste zusammen (Tab Stückliste).</li>
                <li>Baut zuerst alle Stütztürme. Steckt dann die Bahnelemente der Reihe nach, vom Start zum Ziel.</li>
                <li>Die Positionsangabe zeigt, wo das Teil liegt: Spalte = Buchstabe (von links), Reihe = Zahl (von oben). Der Pfeil zeigt die Laufrichtung der Kugel.</li>
                <li>Zuletzt Tunneldächer aufstecken, Kugel aufs Startstück, los geht's!</li>
              </ol>
            </div>

            <div className="bg-white rounded-2xl shadow p-5">
              <h3 className="font-bold mb-3">Phase 1: Stütztürme ({plan.towers.length} Stück, ca. {plan.bricks} Bausteine)</h3>
              <div className="grid sm:grid-cols-2 gap-2">
                {plan.towers.map((t, i) => (
                  <div key={i} className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-sm">
                    <span className="font-bold text-amber-700">{i + 1}.</span>
                    <span>Turm aus <b>{t.h}</b> Bausteinen bei <b>{ref(t.cell)}</b></span>
                    {t.shifted ? <span className="text-xs text-red-500 font-semibold">⚠ läuft Bahn drunter: versetzen</span> : null}
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-500 mt-2">Tipp: Türme aus 2×2 oder 2×4 Steinen, oben eine flache Auflagefläche. Bei langen Bahnen mittig einen Extra-Stein, wenn etwas wackelt.</p>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {plan.pieces.map((p, i) => {
                const n = i + 1;
                const color = p.k === "start" || p.k === "end" ? COLORS.start : COLORS[p.k];
                const isStart = p.k === "start";
                const isEnd = p.k === "end";
                return (
                  <div key={i} className="bg-white rounded-2xl shadow p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="w-7 h-7 rounded-full bg-slate-800 text-white text-xs font-bold flex items-center justify-center shrink-0">{n}</span>
                      <span className="w-3.5 h-3.5 rounded-sm shrink-0" style={{ background: color }} />
                      <span className="font-bold text-sm">
                        {isStart ? "Startstück auf den höchsten Turm" : isEnd ? "Zielstück: Kugel fängt hier" : "1× " + p.def.name + " (" + p.def.size + ")"}
                      </span>
                    </div>
                    <PlanSvg plan={plan} upto={i} hl={i} mini />
                    <div className="mt-2 text-xs text-slate-600 space-y-0.5">
                      <div>📍 Position: <b>{ref([p.ox, p.oy])}</b></div>
                      {!isEnd ? <div>🧭 Ausrichtung: <b>{DIRWORD[p.dir]}</b></div> : null}
                      <div>📶 Ebene: <b>{p.drop ? p.level + " → " + (p.level - 1) + " (Rutsche: 1 Baustein Gefälle)" : "" + p.level}</b></div>
                      {p.tunnel ? <div className="text-blue-700 font-semibold">🚇 Danach das Tunneldach aufstecken!</div> : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* ---------- Tab: Stückliste ---------- */}
        {tab === "parts" && plan.ok ? (
          <div className="bg-white rounded-2xl shadow p-5">
            <h3 className="font-bold mb-3">Stückliste für die „{plan.name}“</h3>
            {activeModel ? <p className="text-xs text-slate-500 mb-2">Das Modell passt komplett in: <b>{PRESETS[activeModel.set]?.label}</b></p> : null}
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-400 uppercase tracking-wide border-b border-slate-100">
                  <th className="py-2">Teil</th>
                  <th className="py-2">Größe</th>
                  <th className="py-2 text-center">gebraucht</th>
                  <th className="py-2 text-center">{activeModel ? "im Set" : "im Bestand"}</th>
                  <th className="py-2"></th>
                </tr>
              </thead>
              <tbody>
                {PIECE_ROWS.map((row) => {
                  const isBricks = row.inv === "bricks";
                  const isKugeln = row.inv === "kugeln";
                  const used = isBricks ? plan.bricks : isKugeln ? 1 : row.inv === "tunnel" ? plan.tun : usedOf(row.inv);
                  const have = invView[row.inv] || 0;
                  const show = used > 0 || !isBricks && !isKugeln;
                  if (!show) return null;
                  const okHave = isBricks ? (have === 0 || have >= used) : have >= used;
                  return (
                    <tr key={row.inv} className="border-b border-slate-50">
                      <td className="py-2 flex items-center gap-2">
                        <span className="w-3.5 h-3.5 rounded-sm" style={{ background: row.color }} />
                        {row.name}
                      </td>
                      <td className="py-2 text-slate-500">{row.size}</td>
                      <td className="py-2 text-center font-bold">{isBricks ? "ca. " + used : used}</td>
                      <td className="py-2 text-center text-slate-500">{have === 0 ? (isBricks ? "0 (Duplo ergänzen)" : "0") : have}</td>
                      <td className="py-2 text-center">{okHave ? "✅" : "⚠️"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="text-xs text-slate-500 mt-3">
              Legt alle Teile bereit, bevor ihr anfangt: Dann geht das Bauen viel schneller. Die Kugeln sind natürlich nur zum Spielen, nicht zum Verbauen. 😉
            </p>
          </div>
        ) : null}

        {/* ---------- Tab: Mein Bestand ---------- */}
        {tab === "inv" ? (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl shadow p-5">
              <h3 className="font-bold mb-1">Was habt ihr zu Hause?</h3>
              <p className="text-sm text-slate-600 mb-3">
                Wählt ein Set als Vorlage oder zählt eure Teile und stellt die Zahlen unten ein. Der Generator baut nur mit dem, was ihr wirklich habt.
              </p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(PRESETS).map(([k, p]) => (
                  <button key={k} onClick={() => applyPreset(k)}
                    className={"rounded-full px-4 py-2 text-sm font-semibold " + (presetId === k ? "bg-slate-800 text-white" : "bg-slate-100 hover:bg-slate-200 text-slate-700")}>
                    {p.label}
                  </button>
                ))}
                {presetId === "custom" ? <span className="rounded-full px-4 py-2 text-sm font-semibold bg-slate-800 text-white">Eigener Bestand</span> : null}
              </div>
              {PRESETS[presetId] ? (
                <p className="text-xs text-slate-500 mt-2">Offizieller Set-Inhalt ({PRESETS[presetId].label}): {PRESETS[presetId].desc}</p>
              ) : null}
            </div>
            <div className="bg-white rounded-2xl shadow p-5">
              <div className="grid sm:grid-cols-2 gap-2">
                {PIECE_ROWS.map((row) => (
                  <div key={row.inv} className="flex items-center gap-2 rounded-xl border border-slate-100 px-3 py-2">
                    <span className="w-4 h-4 rounded-sm shrink-0" style={{ background: row.color }} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold truncate">{row.name}</div>
                      <div className="text-xs text-slate-400">{row.size}</div>
                    </div>
                    <button
                      onClick={() => { setPresetId("custom"); setInv({ ...inv, [row.inv]: Math.max(0, (inv[row.inv] || 0) - 1) }); }}
                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold">−</button>
                    <input type="number" value={inv[row.inv] || 0} min={0}
                      onChange={(e) => { setPresetId("custom"); setInv({ ...inv, [row.inv]: Math.max(0, parseInt(e.target.value || "0", 10)) }); }}
                      className="w-14 text-center rounded-lg border border-slate-200 text-sm font-bold py-1" />
                    <button
                      onClick={() => { setPresetId("custom"); setInv({ ...inv, [row.inv]: (inv[row.inv] || 0) + 1 }); }}
                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold">+</button>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-500 mt-3">
                Hinweis: Die Set-Vorlagen sind die Kugelbahn-Sets von hubelino.de, Stückzahlen aus den Set-Inhaltsangaben des Herstellers. Die kurze, mittlere und lange Bahn entspricht dabei der 4er-, 8er- und 16er-Bahn. Erweiterungen mit Sonderteilen (Trichter, Katapult, Schwinge, Wippe, Weiche, Kugelpumpe) verbaut der Generator nicht. Wenn euer Set anders aussieht (z.B. das neuere pi-System mit anderen Bahnelementen), stellt die Zahlen einfach um. Bei Bausteinen zählt: Jeder Klemmbaustein zählt, auch Duplo von anderen Marken.
              </p>
            </div>
          </div>
        ) : null}

        {/* ---------- Tab: Verlauf ---------- */}
        {tab === "hist" ? (
          <div className="bg-white rounded-2xl shadow p-5">
            <h3 className="font-bold mb-1">Eure gebauten Bahnen</h3>
            <p className="text-sm text-slate-600 mb-4">Nach dem Bauen könnt ihr im Bauplan-Tab bewerten, dann landet die Bahn hier. Über den Code könnt ihr sie immer exakt wiederherstellen.</p>
            {history.length === 0 ? (
              <p className="text-sm text-slate-400">Noch nichts gebaut. Los geht's mit „Neue Bahn“! 🎲</p>
            ) : (
              <div className="space-y-2">
                {history.map((h, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 px-4 py-3">
                    <span className="text-lg">{h.verdict === "ok" ? "🏆" : "🔧"}</span>
                    <div className="flex-1 min-w-[140px]">
                      <div className="font-bold text-sm">„{h.name}“</div>
                      <div className="text-xs text-slate-400">{SIZES[h.size]?.label || h.size} · Code <span className="font-mono">{h.seed}</span> · {new Date(h.ts).toLocaleDateString("de-DE")}</div>
                    </div>
                    <button
                      onClick={() => { setSize(h.size); setStyle(h.style || "gemischt"); setSeed(h.seed); setModelId(null); setTab("plan"); }}
                      className="rounded-full bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold px-3.5 py-2">
                      Nochmal bauen
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        <footer className="text-center text-xs text-slate-400 pt-2 pb-6">
          Inoffizielles Fan-Tool für Kugelbahn-Fans. Hubelino ist eine Marke der Hubelino GmbH, dieses Tool steht in keiner Verbindung dazu. Alle Pläne sind Vorschläge: Stütztürme immer so bauen, dass nichts kippen kann.
        </footer>
      </div>
    </div>
  );
}
