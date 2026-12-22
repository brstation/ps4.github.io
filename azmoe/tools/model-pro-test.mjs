#!/usr/bin/env node
/* Offline checks for the main 1404hen Pro model/DMEM UI. Node only, no PS4. */
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");
const html = read("index.html");
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((s) => s.trim());
const modelScript = scripts.find((s) => s.includes("var LABELS="));
const runnerScript = scripts.find((s) => s.includes("armed=false,pressed=false"));
let count = 0;
function test(label, fn) { fn(); count++; console.log("PASS " + label); }
function node(id) {
  return { id, value: "", disabled: false, textContent: "", className: "", style: {}, scrollHeight: 0, scrollTop: 0,
    focus() {}, addEventListener() {}, onclick: null, onchange: null };
}
function environment({ ua = "Mozilla/5.0 (PlayStation 4 14.04)", query = "", saved = "" } = {}) {
  const ids = ["model-select", "modelnote", "modeltop", "gobtn", "pro-dmem-btn", "gostat", "fill", "diag", "reportbox", "buildmsg", "updbtn", "buildtop"];
  const elements = Object.fromEntries(ids.map((id) => [id, node(id)]));
  const modules = [], requests = [], intervals = [];
  const store = new Map(saved ? [["fw1404_console_model_v1", saved]] : []);
  const location = { origin: "https://example.test", protocol: "https:", host: "example.test", pathname: "/1404hen/index.html", search: query };
  location.href = location.origin + location.pathname + query;
  const storage = { getItem(k) { return store.get(k) || null; }, setItem(k, v) { store.set(k, v); }, removeItem(k) { store.delete(k); } };
  function XHR() {}
  XHR.prototype.open = function (m, u) { this.url = u; };
  XHR.prototype.send = function () {
    requests.push(this.url);
    if (this.url.includes("goldhen_1404.bin")) { this.status = 200; this.response = new ArrayBuffer(324984); if (this.onload) this.onload(); }
    else if (this.url.includes("jbstat")) { this.readyState = 4; this.status = 200; this.responseText = '{"page_alive":true}'; if (this.onreadystatechange) this.onreadystatechange(); }
  };
  for (const k of ["setRequestHeader", "abort", "overrideMimeType", "addEventListener", "removeEventListener"]) XHR.prototype[k] = function () {};
  XHR.prototype.getResponseHeader = function () { return null; };
  XHR.prototype.getAllResponseHeaders = function () { return ""; };
  const context = vm.createContext({ console, Uint8Array, ArrayBuffer, URL, Promise, Date, JSON, XMLHttpRequest: XHR,
    confirm: () => true, navigator: { userAgent: ua }, location, localStorage: storage, sessionStorage: { getItem() { return null; }, setItem() {} },
    history: { replaceState(a, b, v) { const u = new URL(v, location.href); Object.assign(location, { pathname: u.pathname, search: u.search, href: u.href }); } },
    document: { getElementById(id) { return elements[id] || null; }, createElement(t) { return { tagName: t }; }, body: { className: "", appendChild(m) { modules.push(m); } } },
    setInterval(fn) { intervals.push(fn); return intervals.length; }, clearInterval() {}, setTimeout(fn) { return 0; }, clearTimeout() {}
  });
  context.window = context;
  context.__BUILD = /var BUILD = "([^"]+)"/.exec(html)[1];
  return { context, elements, modules, requests, store, intervals };
}
function init(o) { const e = environment(o); vm.runInContext(modelScript, e.context); vm.runInContext(runnerScript, e.context); return e; }

test("all inline scripts parse", () => { for (const s of scripts) new vm.Script(s); });
test("no module or network before model selection", () => {
  const e = init(); e.intervals.forEach((f) => f());
  assert.equal(e.elements.gobtn.disabled, true); assert.equal(e.modules.length, 0); assert.equal(e.requests.length, 0);
});
test("model selector has Pro/Slim/Fat and defaults to none", () => {
  for (const m of ["pro", "slim", "fat"]) assert.ok(html.includes('value="' + m + '"'));
  const e = init(); assert.equal(e.elements["model-select"].value, ""); assert.equal(e.elements.gobtn.disabled, true);
});
test("pro selection shows the experimental DMEM button, others hide it", () => {
  const e = init(); e.elements["model-select"].value = "pro"; e.elements["model-select"].onchange();
  assert.equal(e.elements["pro-dmem-btn"].style.display, "block");
  e.elements["model-select"].value = "slim"; e.elements["model-select"].onchange();
  assert.equal(e.elements["pro-dmem-btn"].style.display, "none");
});
test("Pro start requests the DMEM test; Slim and Fat never do", () => {
  const e = init(); e.elements["model-select"].value = "pro"; e.elements["model-select"].onchange();
  e.elements.gobtn.onclick();
  const p = new URL(e.context.location.href).searchParams;
  assert.equal(p.get("model"), "pro"); assert.equal(p.get("pro_dmem_manual"), "1");
  assert.equal(e.modules.length, 1); assert.equal(e.store.get("fw1404_console_model_v1"), "pro");
  assert.equal(e.context.__PS4_PRO_DMEM_MANUAL, true);
  for (const model of ["slim", "fat"]) {
    const s = init(); s.elements["model-select"].value = model; s.elements["model-select"].onchange();
    s.elements.gobtn.onclick();
    const sp = new URL(s.context.location.href).searchParams;
    assert.equal(sp.get("model"), model); assert.equal(sp.has("pro_dmem_manual"), false);
    assert.equal(s.context.__PS4_PRO_DMEM_MANUAL, false);
  }
});
test("__cleanBar keeps pro_dmem_manual=1 so stage 01 still sees it at JB time", () => {
  const e = init(); e.elements["model-select"].value = "pro"; e.elements["model-select"].onchange();
  e.elements.gobtn.onclick();
  assert.equal(new URL(e.context.location.href).searchParams.get("pro_dmem_manual"), "1");
  e.context.__cleanBar();
  const p = new URL(e.context.location.href).searchParams;
  assert.equal(p.get("model"), "pro"); assert.equal(p.get("pro_dmem_manual"), "1");
  assert.equal(e.context.__PS4_PRO_DMEM_MANUAL, true);
  const s = init(); s.elements["model-select"].value = "slim"; s.elements["model-select"].onchange();
  s.elements.gobtn.onclick(); s.context.__cleanBar();
  const sp = new URL(s.context.location.href).searchParams;
  assert.equal(sp.get("model"), "slim"); assert.equal(sp.has("pro_dmem_manual"), false);
});
test("module URL uses the stamped build exactly once", () => {
  const e = init(); e.elements["model-select"].value = "pro"; e.elements["model-select"].onchange();
  e.elements.gobtn.onclick();
  assert.equal(e.modules[0].src, "./chain_afunix.js?v=" + e.context.__BUILD);
});
test("experimental Pro DMEM test requires confirm and sets pro_dmem_manual=1", () => {
  const e = init(); e.elements["model-select"].value = "pro"; e.elements["model-select"].onchange();
  let asked = false; e.context.confirm = (m) => { asked = /PRO DMEM TEST/.test(m); return true; };
  e.elements["pro-dmem-btn"].onclick();
  assert.equal(asked, true);
  const p = new URL(e.context.location.href).searchParams;
  assert.equal(p.get("pro_dmem_manual"), "1"); assert.equal(p.get("model"), "pro");
  const c = init(); c.elements["model-select"].value = "pro"; c.elements["model-select"].onchange();
  c.context.confirm = () => false; c.elements["pro-dmem-btn"].onclick();
  assert.equal(c.modules.length, 0); assert.equal(new URL(c.context.location.href).searchParams.has("pro_dmem_manual"), false);
});
test("firmware gate blocks non-14.04", () => {
  for (const ua of ["Mozilla/5.0", "PlayStation 4 14.02", "PlayStation 5 14.04"]) {
    const e = init({ ua, query: "?model=pro" }); assert.equal(e.elements.gobtn.disabled, true); e.context.__startModelLoader && e.context.__startModelLoader(false);
    assert.equal(e.modules.length, 0);
  }
});
test("failure view builds TEST REPORT with code", () => {
  assert.ok(html.includes("TEST REPORT v1")); assert.ok(html.includes("PRO_DMEM_HALT")); assert.ok(html.includes("GATE_FAILED"));
});
test("host wraps step 1 with the compact summary (no full RA tree)", () => {
  const h = read("host.js");
  assert.ok(h.includes("STEP1_PRE")); assert.ok(h.includes("STEP1_POST"));
  assert.ok(h.includes('st.path === "stages/01_fire_bh.js"'));
  assert.ok(h.includes("JLE:!!(__k&&__k.JLE===true)"));
  assert.ok(h.includes("sy_call:!!(__ae&&__ae.sy_call===true)"));
});
test("stage 01 carries opt-in manual DMEM + multi-slab planner, default off", () => {
  const src = read("stages/01_fire_bh.js");
  assert.ok(src.includes("PRO_DMEM_MANUAL")); assert.ok(src.includes('_dmemParams.get("pro_dmem_manual") === "1"'));
  assert.ok(src.includes("MAX_SLABS")); assert.ok(src.includes("gateFreeK")); assert.ok(src.includes("PLAN-FALLBACK"));
  assert.ok(src.includes("0xC0208004")); assert.ok(src.includes("0x80108015"));
});
console.log("PRO MAIN TESTS ALL PASS: " + count);
