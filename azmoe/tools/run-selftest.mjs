#!/usr/bin/env node
/* Run selftest.html against host.js in Node with a fake console.
 * Real XHRs to virtual routes stay in-page via host.js; non-virtual GETs to
 * README.md are answered from disk. Node only, no PS4. */
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");

const location = { origin: "https://example.test", protocol: "https:", host: "example.test",
  pathname: "/1404hen/selftest.html", search: "", href: "https://example.test/1404hen/selftest.html" };

/* Real network XHR stub: answers GET README.md / README from disk. */
function RealXHR() {}
RealXHR.prototype.open = function (m, u, a) { this.method = m; this.url = String(u); this.async = a !== false; };
RealXHR.prototype.setRequestHeader = function () {};
RealXHR.prototype.overrideMimeType = function () {};
RealXHR.prototype.abort = function () {};
RealXHR.prototype.addEventListener = function () {};
RealXHR.prototype.removeEventListener = function () {};
RealXHR.prototype.getResponseHeader = function () { return null; };
RealXHR.prototype.getAllResponseHeaders = function () { return ""; };
RealXHR.prototype.send = function () {
  let rel = this.url.replace(/^https?:\/\/[^/]+/, "").replace(/^\/+/, "");
  if (rel.indexOf("1404hen/") === 0) rel = rel.slice("1404hen/".length);
  const file = rel.split("?")[0];
  let status = 200, text = "";
  try { text = read(file); } catch { status = 404; text = "not found"; }
  this.readyState = 4; this.status = status; this.responseText = text;
  const done = () => { if (this.onreadystatechange) this.onreadystatechange(); };
  if (this.async) setTimeout(done, 0); else done();
};

const output = { textContent: "" };
const timers = new Set();
const context = vm.createContext({
  console, Uint8Array, ArrayBuffer, URL, Promise, Date, JSON,
  XMLHttpRequest: RealXHR,
  fetch: async (path) => { try { return { ok: true, status: 200, text: async () => read(String(path).replace(/^\/+/, "")) }; } catch (e) { return { ok: false, status: 404, text: async () => "" }; } },
  navigator: { userAgent: "PlayStation 4 14.04" },
  location,
  localStorage: { getItem() { return null; }, setItem() {} },
  sessionStorage: { getItem() { return null; }, setItem() {} },
  history: { replaceState() {} },
  document: { getElementById(id) { return id === "r" ? output : null; }, title: "" },
  setTimeout(fn, ms) { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; },
  clearTimeout(t) { clearTimeout(t); timers.delete(t); },
  setInterval() { return 1; }, clearInterval() {}
});
context.window = context;

const host = read("host.js");
const self = read("selftest.html");
const selfScript = [...self.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((s) => s.trim()).pop();
try {
  vm.runInContext(host, context);
  vm.runInContext(selfScript, context);
} catch (e) {
  console.error("selftest harness error:", e.stack || e);
  process.exit(1);
}
const deadline = Date.now() + 30000;
const tick = () => {
  if (context.__SELFTEST && context.__SELFTEST.done) {
    console.log(output.textContent);
    console.log("SELFTEST pass=" + context.__SELFTEST.pass + " fail=" + context.__SELFTEST.fail);
    process.exit(context.__SELFTEST.fail ? 1 : 0);
  }
  if (Date.now() > deadline) { console.error("selftest timeout"); process.exit(1); }
  setTimeout(tick, 20);
};
tick();
