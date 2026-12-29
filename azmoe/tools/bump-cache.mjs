#!/usr/bin/env node
/* tools/bump-cache.mjs - regenerate the web-cache metadata. Node only.
 *
 *   1. Computes a build id from the contents of every cached file.
 *   2. Stamps that id into index.html / h.html (`var BUILD = "..."`) so the
 *      page itself shows which copy the console is running.
 *   3. Re-hashes every cached file (sha256, after stamping) and rewrites
 *      cache.appcache - the AppCache manifest old PS4 WebKit reads; its
 *      bytes change whenever any listed file changes, which is what makes
 *      the console re-download the new copy.
 *   4. Rewrites the cache version line in sw.js from the same build id, so
 *      the service worker replaces its Cache Storage on the next visit.
 *
 * The build id hashes the pages with the BUILD line normalised, so running
 * the script twice is a no-op (no circular hash).
 *
 * Usage:  node tools/bump-cache.mjs
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/* Files the page / bootstrap / stages fetch at run time. Keep in sync with
   the ASSETS list in sw.js. Paths are relative to the site root so the
   manifest works under https://<user>.github.io/<repo>/ as well as a root
   domain. */
const APP_FILES = [
  "index.html",
  "h.html",
  "host.js",
  "chain_afunix.js",
  "core.js",
  "mem.js",
  "int64.js",
  "ps4_offsets.js",
  "rpc_worker.js",
  "payload.bin",
  "patches/1404patch.bin",
  "patches/goldhen_1404.bin",
  "stages/01_fire_bh.js",
  "stages/02_hen_def.js",
  "fw14_patch_kexec_1404.js",
];
const PAGES = ["index.html", "h.html"];
const BUILD_RE = /^([ \t]*)var BUILD\s*=\s*"[^"]*";[ \t]*\/\/ @bump-build$/m;
const SW_VERSION_RE = /^var VERSION = "[^"]*"; \/\/ @bump-version$/m;

/* Everything in the page that must change with the build: the visible
   BUILD stamp and the cache-busted script URLs (?v=). A new script URL
   bypasses both the AppCache entry and the HTTP cache, so a fresh page can
   never run an old host.js / chain_afunix.js. The manifest URL itself stays
   fixed (cache.appcache) - the console re-checks it on every visit and the
   changed sha256 lines are what triggers the re-download. */
const PAGE_RULES = [
  [/(<script[^>]*\bsrc="\.\/host\.js)\?v=[^"]*(")/, "?v="],
];
/* Files the page requests with ?v=<build>; the manifest lists them under
   that exact URL so AppCache still caches them (AppCache matches URLs
   including the query string). */
const VERSIONED = ["host.js", "chain_afunix.js"];
function rewritePage(txt, build) {
  let out = txt;
  for (const [re, q] of PAGE_RULES) {
    out = out.replace(re, function (m, a, b) {
      return a + q + build + b;
    });
  }
  return out.replace(BUILD_RE, '$1var BUILD = "' + build + '"; // @bump-build');
}
function checkPage(page, norm) {
  const need = [
    'manifest="cache.appcache"',
    'src="./host.js?v=__BUILD__"',
    'm.src="./chain_afunix.js?v="+window.__BUILD',
    'var BUILD = "__BUILD__"; // @bump-build',
  ];
  for (const s of need) {
    if (!norm.includes(s)) {
      console.error(page + ": expected marker not found after normalise: " + s);
      process.exit(1);
    }
  }
}

function sha256(data) {
  return createHash("sha256").update(data).digest("hex");
}
function read(rel) {
  return readFileSync(join(ROOT, rel));
}

/* ---- sanity: markers must exist -------------------------------------- */
for (const page of PAGES) {
  const txt = read(page).toString("utf8");
  if (!BUILD_RE.test(txt)) {
    console.error(page + ": BUILD line with // @bump-build marker not found");
    process.exit(1);
  }
}
const swPath = join(ROOT, "sw.js");
const swOld = readFileSync(swPath, "utf8");
if (!SW_VERSION_RE.test(swOld)) {
  console.error("sw.js: version line with // @bump-version marker not found");
  process.exit(1);
}

/* ---- build id from normalised contents ------------------------------- */
let digestAll = "";
for (const rel of APP_FILES) {
  if (!existsSync(join(ROOT, rel))) {
    console.error("MISSING file listed in APP_FILES: " + rel);
    process.exit(1);
  }
  let buf = read(rel);
  if (PAGES.includes(rel)) {
    const norm = rewritePage(buf.toString("utf8"), "__BUILD__");
    checkPage(rel, norm);
    buf = Buffer.from(norm, "utf8");
  }
  digestAll += rel + ":" + sha256(buf) + "\n";
}
const buildId = "fw1404-" + sha256(digestAll).slice(0, 12);

/* ---- stamp the pages -------------------------------------------------- */
for (const page of PAGES) {
  const p = join(ROOT, page);
  const txt = readFileSync(p, "utf8");
  const next = rewritePage(txt, buildId);
  if (next !== txt) writeFileSync(p, next, "utf8");
}

/* ---- read previous manifest to report what changed ------------------- */
const appcachePath = join(ROOT, "cache.appcache");
const oldHashes = new Map();
if (existsSync(appcachePath)) {
  for (const line of readFileSync(appcachePath, "utf8").split("\n")) {
    const m = /^(\S+)\s+#([0-9a-f]{64})\s*$/.exec(line);
    if (m) oldHashes.set(m[1].split("?")[0], m[2]);
  }
}

/* ---- hash the final files and rewrite cache.appcache ------------------ */
const rows = APP_FILES.map((rel) => [rel, sha256(read(rel))]);
const manifestRows = rows.map(([rel, h]) => [VERSIONED.includes(rel) ? rel + "?v=" + buildId : rel, h]);
const lines = [
  "CACHE MANIFEST",
  "# build " + buildId,
  "# Generated by tools/bump-cache.mjs - do not edit by hand.",
  "# Each entry carries its sha256 so the manifest changes whenever a file does.",
  ...manifestRows.map(([url, h]) => url + " #" + h),
  "NETWORK:",
  "*",
  "",
];
const nextAppcache = lines.join("\n");
const prevAppcache = existsSync(appcachePath) ? readFileSync(appcachePath, "utf8") : "";
if (nextAppcache !== prevAppcache) writeFileSync(appcachePath, nextAppcache, "utf8");

/* ---- rewrite sw.js version line -------------------------------------- */
const nextSw = swOld.replace(SW_VERSION_RE, 'var VERSION = "' + buildId + '"; // @bump-version');
if (nextSw !== swOld) writeFileSync(swPath, nextSw, "utf8");

/* ---- report ----------------------------------------------------------- */
let changed = 0, same = 0;
for (const [rel, h] of rows) {
  const was = oldHashes.get(rel);
  if (was === undefined) {
    console.log("  NEW      " + rel);
  } else if (was !== h) {
    console.log("  CHANGED  " + rel);
    changed++;
  } else {
    same++;
  }
}
for (const rel of oldHashes.keys()) {
  if (!APP_FILES.includes(rel)) console.log("  DROPPED  " + rel);
}
console.log("  " + rows.length + " files, " + changed + " changed, " + same + " unchanged");
console.log("  build " + buildId + " -> cache.appcache, sw.js, index.html, h.html");
console.log("  On a PS4 holding an old AppCache copy: reload the page once the");
console.log("  manifest has propagated (GitHub Pages caches for up to ~10 min).");
