#!/usr/bin/env node
/* ============================================================
   Prüft die fertigen Bahnen (src/models.js) und die Bahn-Notation
   (src/trackTexts.js, Parser in src/trackParser.js).

   Gebaut wird mit genau derselben Engine wie im Browser, deshalb
   prüft dieses Skript, was die App anzeigt:

     1. Teilekatalog (pieces.json) – Datenfehler in den Teilen
     2. Bahn-Notation – jeder Text parst, Kennungen sind eindeutig
     3. Fertige Bahnen – buildModelPlan() liefert einen fehlerfreien,
        nachgerechneten Plan (Kollisionen, Ebenen, Kanal, Bestand)
     4. Parser-Tests – kaputte Bahnen werden wirklich abgelehnt
     5. Zufallsgenerator – Stichproben ergeben gültige Pläne

   Aufruf: npm test   (bzw. node scripts/check-tracks.mjs [-v])
   ============================================================ */

import { MODELS, buildModelPlan } from "../src/models.js";
import { generateAny, PRESETS, SIZES, STYLES } from "../src/engine.js";
import { parseTrack, validateCatalog, validatePlan } from "../src/trackParser.js";
import { TRACK_TEXTS } from "../src/trackTexts.js";

const verbose = process.argv.includes("-v") || process.argv.includes("--verbose");
let failures = 0;
let checks = 0;

function pass(msg) {
  checks++;
  if (verbose) console.log("  ✓ " + msg);
}
function fail(msg) {
  checks++;
  failures++;
  console.log("  ✗ " + msg);
}
function section(title) {
  console.log("\n" + title);
}
const round = (v) => Math.round(v * 10) / 10;

/* ---------- 1. Teilekatalog ---------- */
section("1. Teilekatalog (src/pieces.json)");
{
  const cat = validateCatalog();
  for (const w of cat.warnings) console.log("  ⚠ " + w);
  if (cat.ok) pass(`${Object.keys(PRESETS).length} Sets, Teilegeometrie stimmt`);
  else for (const e of cat.errors) fail(e);
}

/* ---------- 2. Bahn-Notation ---------- */
section("2. Bahn-Notation (src/trackTexts.js)");
TRACK_TEXTS.forEach((text, i) => {
  const res = parseTrack(text);
  const label = res.model.id || "Text " + (i + 1);
  if (!res.ok) for (const e of res.errors) fail(`${label}: ${e}`);
  else pass(`${label}: ${res.model.sequence.length} Teile gelesen`);
  for (const w of res.warnings) console.log(`  ⚠ ${label}: ${w}`);
});
{
  const ids = MODELS.map((m) => m.id);
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dupes.length) fail("Doppelte Modell-Kennungen: " + [...new Set(dupes)].join(", "));
  else pass(`${ids.length} Modelle mit eindeutigen Kennungen`);
}

/* ---------- 3. Fertige Bahnen ---------- */
/* Anforderung: die Bahnen in der Notation sind die Riesen und haben
   mindestens 200 Teile. */
const MIN_TRACK_PIECES = 200;
section("3. Fertige Bahnen bauen und prüfen");
for (const model of MODELS) {
  const label = `${model.name} [${model.set}]`;
  if (!PRESETS[model.set]) { fail(`${label}: unbekanntes Set`); continue; }
  if (!model.name || !model.desc) { fail(`${label}: Name oder Beschreibung fehlt`); continue; }
  const plan = buildModelPlan(model);
  if (plan.error) { fail(`${label}: ${plan.error}`); continue; }
  const chk = plan.checks || { ok: false, errors: ["nicht geprüft"], warnings: [] };
  if (!chk.ok) { for (const e of chk.errors) fail(`${label}: ${e}`); continue; }
  if (model.parsed && plan.pieces.length < MIN_TRACK_PIECES) {
    fail(`${label}: nur ${plan.pieces.length} Teile – die Riesen-Bahnen brauchen mindestens ${MIN_TRACK_PIECES}.`);
    continue;
  }
  for (const w of chk.warnings) console.log(`  ⚠ ${label}: ${w}`);

  const again = buildModelPlan(model);
  if (JSON.stringify(again) !== JSON.stringify(plan)) { fail(`${label}: zweimal bauen ergibt unterschiedliche Pläne`); continue; }

  const inv = PRESETS[model.set].inv;
  for (const k of Object.keys(plan.used)) {
    if (plan.used[k] > (inv[k] || 0)) fail(`${label}: ${plan.used[k]}× ${k} verbaut, nur ${inv[k] || 0} im Set`);
  }
  const bbox = plan.bbox;
  pass(`${label}: ${plan.pieces.length} Teile, Ebene ${plan.startLevel}→0, ${round(plan.travel)} Noppen, `
    + `${plan.stats.crossings}× Kreuzung, ${plan.tun} Tunnel, ${bbox[2]}×${bbox[3]} Noppen Grundfläche, `
    + `${plan.bricks} Bausteine`);
}

/* ---------- 4. Parser-Tests (müssen abgelehnt werden) ---------- */
section("4. Parser-Tests: kaputte Bahnen werden abgelehnt");
const bad = [
  ["fehlende Kennung", "name: Ohne Id\nset: mini45\nstart: 0 0 ost 1\nteile: start r2 end"],
  ["unbekanntes Teil", "id: a\nname: A\nset: mini45\nstart: 0 0 ost 1\nteile: start wunderbahn r2 end"],
  ["unbekannter Schlüssel", "id: a\nname: A\nset: mini45\nlevel: 3\nstart: 0 0 ost 1\nteile: start r2 end"],
  ["Ziel in der Mitte", "id: a\nname: A\nset: mini45\nstart: 0 0 ost 1\nteile: start end r2 end"],
  ["Tunnel auf einer Kurve", "id: a\nname: A\nset: mini45\nstart: 0 0 ost 1\nteile: start c2r r2 end\ntunnel: 2"],
  ["zu wenig Rutschen für die Start-Ebene", "id: a\nname: A\nset: mini45\nstart: 0 0 ost 3\nteile: start s2 r2 end"],
  ["Kollision mit dem Startstück", "id: a\nname: A\nset: mini45\nstart: 0 0 ost 0\nteile: start w6 w6 end"],
  ["Bahn läuft aus dem Raster", "id: a\nname: A\nset: mini45\nstart: -500 0 west 0\nteile: start s2 end"],
  ["Bestand reicht nicht", "id: a\nname: A\nset: mini45\nstart: 0 0 ost 1\nteile: start s2*9 r2 end"],
];
for (const [what, text] of bad) {
  const res = parseTrack(text);
  if (res.ok) fail(`${what}: wurde nicht abgelehnt`);
  else pass(`${what}: ${res.errors[0].split(" – ")[0].slice(0, 90)}`);
}
{
  const res = parseTrack("id: leer\nname: Leer\nset: mini45\nstart: 0 0 ost 0\nteile: start s4 c2r s2 end");
  if (!res.ok) fail("gültige Testbahn wurde fälschlich abgelehnt: " + res.errors[0]);
  else pass("gültige Testbahn wird angenommen");
}
{
  const wide = parseTrack("id: wieder\nname: Wieder\nset: mega585\nstart: 0 0 ost 9\nteile: start s8*9 end");
  if (wide.ok) fail("Bahn ohne Kurven/Rutschen wurde angenommen");
  else pass("Bahn ohne Kurven/Rutschen wird abgelehnt");
}

/* ---------- 5. Zufallsgenerator (Stichprobe) ---------- */
section("5. Zufallsgenerator: Stichproben sind gültige Pläne");
{
  const inv = PRESETS.maxi213.inv;
  const seeds = ["stichprobe-1", "stichprobe-2", "stichprobe-3", "stichprobe-4", "stichprobe-5"];
  let generated = 0, rejected = 0;
  for (const size of Object.keys(SIZES)) for (const style of Object.keys(STYLES)) for (const seed of seeds) {
    const plan = generateAny(size, style, inv, seed);
    if (!plan.ok) { rejected++; continue; }
    generated++;
    const chk = validatePlan(plan, inv);
    for (const e of chk.errors) fail(`Generator ${size}/${style}/${seed}: ${e}`);
    const again = generateAny(size, style, inv, seed);
    if (JSON.stringify(again) !== JSON.stringify(plan)) fail(`Generator ${size}/${style}/${seed}: nicht deterministisch`);
  }
  if (rejected) fail(`${rejected} von ${rejected + generated} Generator-Läufen lieferten keinen Plan`);
  pass(`${generated} generierte Pläne geprüft (${Object.keys(SIZES).length} Größen × ${Object.keys(STYLES).length} Stile × ${seeds.length} Seeds)`);
}

/* ---------- Ergebnis ---------- */
const tracks = MODELS.length;
if (failures) {
  console.log(`\n❌ ${failures} von ${checks} Prüfungen fehlgeschlagen.`);
  process.exit(1);
}
console.log(`\n✅ Alle ${checks} Prüfungen bestanden – ${tracks} fertige Bahnen sind baubar.`);
