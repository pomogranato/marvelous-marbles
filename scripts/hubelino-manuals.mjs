#!/usr/bin/env node
/* ============================================================
   Minimaler Zugriff auf die offiziellen Hubelino-Anleitungen.

   Die Anleitungen liegen als Bildfolgen in Blogbeitraegen auf
   hubelino.de/blogs/anleitungen. Die Seite sitzt hinter einem
   Cloudflare-JavaScript-Check, daher geht curl/wget nicht –
   es wird ein echter (Headless-)Browser benoetigt.

   Vorbereitung (einmalig):
     npm i playwright
     npx playwright install chromium

   Verwendung:
     node scripts/hubelino-manuals.mjs list
       -> listet alle Anleitungs-Beitraege (Slug + Titel)
     node scripts/hubelino-manuals.mjs download <slug> [zielordner]
       -> laedt alle Anleitungsbilder eines Beitrags
          (Standard: ./manuals/<slug>/)
     node scripts/hubelino-manuals.mjs download-all [zielordner]
       -> laedt alle Anleitungen (Standard: ./manuals/)

   Beispiel:
     node scripts/hubelino-manuals.mjs download 420480_420497-a1 ./manuals/baukasten-mini

   Ein HTTP-Proxy wird ueber die ueblichen Umgebungsvariablen
   HTTPS_PROXY / https_proxy automatisch benutzt. Faengt der Proxy
   TLS ab (Sandbox/Firmenproxy): zusaetzlich HUBELINO_INSECURE=1.
   ============================================================ */

import { chromium } from "playwright";
import fs from "fs";
import path from "path";

const BASE = "https://hubelino.de/blogs/anleitungen";
const IMG_RE = /\/cdn\/shop\/files\/.*\.(jpe?g|png)(\?|$)/i;

async function launch() {
  const proxyUrl = process.env.HTTPS_PROXY || process.env.https_proxy;
  const proxy = proxyUrl ? { server: proxyUrl } : undefined;
  /* Bei TLS-abfangenden Proxies (Firma/Sandbox) optional:
     HUBELINO_INSECURE=1 – akzeptiert dann interceptierte Zertifikate. */
  const args = process.env.HUBELINO_INSECURE === "1" ? ["--ignore-certificate-errors"] : [];
  return chromium.launch({ proxy, args });
}

async function open(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
  /* Cloudflare-Check abwarten, bis Links/Inhalt dastehen */
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(1000);
    const n = await page.$$eval("a", (as) => as.length).catch(() => 0);
    if (n > 5) return;
  }
}

/* Alle Anleitungs-Beitraege ueber alle Seiten der Uebersicht */
async function listPosts() {
  const b = await launch();
  const p = await b.newPage();
  const posts = [];
  const seen = new Set();
  for (let pageNo = 1; pageNo <= 20; pageNo++) {
    await open(p, pageNo === 1 ? BASE + "/" : `${BASE}?page=${pageNo}`);
    const links = await p.$$eval("a", (as) =>
      as.map((a) => ({ href: a.href, text: a.textContent.trim().replace(/\s+/g, " ") }))
    );
    const slugs = links
      .filter((l) => /\/blogs\/anleitungen\/[^/?#]+/.test(l.href))
      .map((l) => ({ slug: l.href.split("/anleitungen/")[1].split(/[?#]/)[0], title: l.text }))
      .filter((l) => l.slug && !seen.has(l.slug));
    if (!slugs.length) break;
    for (const s of slugs) { seen.add(s.slug); posts.push(s); }
  }
  await b.close();
  return posts;
}

/* Bilder eines Beitrags herunterladen (Fetch im Seitenkontext,
   damit Cookies/Referrer der Seite mitgegeben werden) */
async function downloadPost(slug, outDir) {
  const b = await launch();
  const p = await b.newPage();
  await open(p, `${BASE}/${slug}`);
  const srcs = await p.evaluate((re) =>
    [...new Set([...document.querySelectorAll("img")].map((i) => i.currentSrc || i.src))]
      .filter((s) => new RegExp(re).test(s) && !/logo/i.test(s)),
    IMG_RE.source);
  fs.mkdirSync(outDir, { recursive: true });
  let n = 0;
  for (const src of srcs) {
    const data = await p.evaluate(async (url) => {
      const r = await fetch(url, { credentials: "include" });
      const blob = await r.blob();
      return new Promise((res) => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result);
        fr.readAsDataURL(blob);
      });
    }, src);
    const ext = /\.(png|jpe?g)/i.exec(src) ? "." + /\.(png|jpe?g)/i.exec(src)[1] : ".jpg";
    const file = path.join(outDir, String(n).padStart(2, "0") + ext);
    fs.writeFileSync(file, Buffer.from(data.split(",")[1], "base64"));
    n++;
  }
  await b.close();
  return n;
}

const [cmd, arg, outArg] = process.argv.slice(2);
if (cmd === "list") {
  const posts = await listPosts();
  for (const p of posts) console.log(p.slug + "\t" + p.title);
  console.log(`\n${posts.length} Anleitungen gefunden.`);
} else if (cmd === "download" && arg) {
  const outDir = path.resolve(outArg || path.join("manuals", arg));
  const n = await downloadPost(arg, outDir);
  console.log(`${n} Bilder -> ${outDir}`);
} else if (cmd === "download-all") {
  const posts = await listPosts();
  const root = path.resolve(outArg || "manuals");
  for (const p of posts) {
    const n = await downloadPost(p.slug, path.join(root, p.slug));
    console.log(`${p.slug}: ${n} Bilder`);
  }
  console.log(`\n${posts.length} Anleitungen -> ${root}`);
} else {
  console.log("Verwendung: hubelino-manuals.mjs list | download <slug> [ordner] | download-all [ordner]");
  console.log("Beispiel:    node scripts/hubelino-manuals.mjs download 420480_420497-a1");
}
