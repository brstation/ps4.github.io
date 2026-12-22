#!/usr/bin/env node
/* tools/serve.mjs - static preview server for the FW 14.04 page. Node only.
 *
 *   node tools/serve.mjs [--port 1992] [--host 0.0.0.0]
 *
 * This serves the directory as plain static files, exactly like GitHub
 * Pages does. It has NO /jb, /jbstat, /cmd, /result or /t routes on
 * purpose: host.js answers those inside the page. Use it to preview the
 * site locally without Python.
 */
import http from "node:http";
import { createReadStream, statSync } from "node:fs";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";

const ROOT = resolve(join(dirname(fileURLToPath(import.meta.url)), ".."));
const args = process.argv.slice(2);
function arg(name, fallback) {
  const i = args.indexOf("--" + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}
const PORT = parseInt(arg("port", "1992"), 10);
const HOST = arg("host", "0.0.0.0");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".appcache": "text/cache-manifest",
  ".bin": "application/octet-stream",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function lanIp() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const ni of list || []) {
      if (ni.family === "IPv4" && !ni.internal) return ni.address;
    }
  }
  return "127.0.0.1";
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://x").pathname);
  } catch {
    res.writeHead(400); res.end("bad request"); return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" }); res.end("method not allowed"); return;
  }
  let rel = pathname.replace(/^\/+/, "");
  if (rel === "" || rel.endsWith("/")) rel += "index.html";
  const file = resolve(join(ROOT, normalize(rel)));
  if (file !== ROOT && !file.startsWith(ROOT + sep)) {
    res.writeHead(403); res.end("forbidden"); return;
  }
  let st;
  try { st = statSync(file); } catch { st = null; }
  if (!st || !st.isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("404 not found: " + pathname);
    console.log("404 " + pathname);
    return;
  }
  const type = MIME[extname(file).toLowerCase()] || "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": type,
    "Content-Length": st.size,
    /* no stale copies while editing locally; the real cache is sw.js /
       cache.appcache and only exists for the deployed site */
    "Cache-Control": "no-store",
  });
  console.log("200 " + pathname + " (" + st.size + " B)");
  if (req.method === "HEAD") { res.end(); return; }
  createReadStream(file).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log("");
  console.log("  FW 14.04 static preview (no Python, no virtual routes - host.js does that in-page)");
  console.log("    this PC : http://127.0.0.1:" + PORT + "/index.html");
  console.log("    PS4/LAN : http://" + lanIp() + ":" + PORT + "/index.html");
  console.log("    self-test: http://127.0.0.1:" + PORT + "/selftest.html");
  console.log("  Ctrl+C to stop");
  console.log("");
});
