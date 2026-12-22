#!/usr/bin/env node
/* Drive stages/01_fire_bh.js's PLANNER with a fake DMEM device in Node.
 * Stops right after the plan is decided (returns r with HALTED or reaches
 * pool creation). Node only, no PS4. */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = readFileSync(join(ROOT, "stages", "01_fire_bh.js"), "utf8");
const BASE = 0x100000;

function makeEnv(runs) {
  const R = runs.map(([b, n]) => ({ b, n }));
  const allocs = [];
  let nextAlloc = 0;
  function alloc(sz) { const off = BASE + (allocs.length + 1) * 0x4000; const u8 = new Uint8Array(sz); const o = { off, u8, dv: new DataView(u8.buffer), addr: off }; allocs.push(o); return o; }
  function bufAt(addr) { const b = allocs.find((x) => addr >= x.off && addr < x.off + x.u8.length); if (!b) throw new Error("bad ptr"); return { b, o: addr - b.off }; }
  const st = { opens: 0, closes: 0 };
  function callAddr(fn, a, b, c) {
    switch (fn._fn) {
      case 5: st.opens++; return { i32: 7, lo: 7, hi: 0 };
      case 6: st.closes++; return { i32: 0 };
      case 24: return { i32: 0 };
      case 54: {
        if (b === 0xC0208016) {
          const { b: B, o } = bufAt(c); const dv = B.dv;
          const sLo = dv.getUint32(o, true), sHi = dv.getUint32(o + 4, true);
          const eLo = dv.getUint32(o + 8, true), eHi = dv.getUint32(o + 12, true);
          const s = (sHi - 0x20) * 65536 + (sLo >>> 16);
          const en = (eHi - 0x20) * 65536 + (eLo >>> 16);
          let best = null;
          for (const r of R) { const lo = Math.max(r.b, s), hi = Math.min(r.b + r.n, en); if (hi - lo <= 0) continue; if (!best || hi - lo > best.n) best = { b: lo, n: hi - lo }; }
          if (!best) return { i32: -1 };
          dv.setUint32(o, ((best.b & 0xFFFF) << 16) >>> 0, true);
          dv.setUint32(o + 4, (0x20 + (best.b >>> 16)) >>> 0, true);
          const bytes = best.n * 0x10000;
          dv.setUint32(o + 0x18, (bytes & 0xFFFFFFFF) >>> 0, true);
          dv.setUint32(o + 0x1c, Math.floor(bytes / 0x100000000) >>> 0, true);
          return { i32: 0 };
        }
        if (b === 0xC0208004 || b === 0x80108015) return { i32: -1 };
        // 0xC020A801 import etc.: fail so we never get past planning
        return { i32: -1 };
      }
      case 477: return { i32: -1, lo: -1 };
      case 653: return { i32: -1 };
      case 654: return { i32: -1 };
      case 655: return { i32: -1 };
      case 0x2001: return { i32: 0 };
      default: return { i32: -1 };
    }
  }
  const VEN = {}; [5,6,20,24,54,73,477,653,654,655].forEach((n,i)=>{VEN[0x10000+i*8]=n;});
  function node(rva) { return { _rva: rva, _fn: VEN[rva] || 0, add32(n) { return node(rva + n); } }; }
  const libkernelBase = { add32(rva) { return node(rva >>> 0); } };
  const p = {
    read8(a) { const fn = VEN[a._rva]; if (fn === undefined) return { low: 0, hi: 0 }; const low = (0x00c0c748 | ((fn & 0xFF) << 24)) >>> 0; const hi = (((fn >>> 8) & 0x00ffffff) | (0x49 << 24)) >>> 0; return { low, hi }; },
    read1(a) { for (const rva of Object.keys(VEN).map(Number)) { if (a._rva === rva + 12) return 0x72; if (a._rva === rva + 13) return 0x01; if (a._rva === rva + 14) return 0xc3; } return 0; },
    read4() { return 0; }, read2() { return 0; }, write4() {}, write1() {}, write2() {}
  };
  function int64(lo, hi) { this.lo = lo; this.hi = hi; }
  const windowObj = { confirm: () => true, navigator: { userAgent: "PlayStation 4 14.04" }, location: { search: "?model=pro&pro_dmem_manual=1", hash: "" } };
  const ctx = { window: windowObj, navigator: windowObj.navigator, location: windowObj.location, URLSearchParams,
    libkernelBase, off: { k__error: 0x2001 }, callAddr, alloc, int64, p, console, Promise, Object, Math, JSON, Date, Error, String, Number, Array, parseFloat, parseInt, isNaN };
  ctx.__lastCk = [];
  ctx.XMLHttpRequest = function () {}; ctx.XMLHttpRequest.prototype = { open() {}, setRequestHeader() {}, send() {} };
  return { ctx, st };
}

function run(label, runs, ua, search) {
  const { ctx } = makeEnv(runs);
  ctx.navigator = { userAgent: ua }; ctx.location = { search, hash: "" };
  const fn = new Function("libkernelBase", "off", "callAddr", "alloc", "int64", "p", "window", "navigator", "location", "XMLHttpRequest",
    "return (\n" + src + "\n);");
  let r;
  try { r = fn(ctx.libkernelBase, ctx.off, ctx.callAddr, ctx.alloc, ctx.int64, ctx.p, ctx, ctx.navigator, ctx.location, ctx.XMLHttpRequest); }
  catch (e) { console.log("ERR", label, e.message); return; }
  if (!r || Object.keys(r).length === 0) { console.log("EMPTY r", label, "| last CK?", (ctx.__lastCk || []).slice(-3)); return; }
  if (r.FATAL) console.log("   FATAL:", r.FATAL);
  console.log((r && r.E_all_assertions ? "PLAN-OK" : (r && r.HALTED ? "HALT" : "?")), label, "| ",
    r ? (r.E_plan ? JSON.stringify({ q: r.E_plan.q, Z: r.E_plan.Z, idxA: r.E_plan.idxA, slabs: r.E_plan.slabs, ORD0: r.E_plan.ORD0, mode: r.E_search.mode, halted: r.HALTED || null }) : "no E_plan") : "no r",
    "failed:", r && r.E_plan ? Object.keys(r.E_plan).filter(k => k[0] === "f" && String(r.E_plan[k]) === "false").join(",") : "");
}
/* Pro low map from the live preflight answer + gate region run only */
run("Pro low map (gate 0x60000+704 only)", [[0x43, 29], [0x1ae0, 2656], [0x60000, 704]], "PlayStation 4 14.04", "?model=pro&pro_dmem_manual=1");
run("Pro low map + gate 0x60a81+53", [[0x43, 29], [0x1ae0, 2656], [0x60000, 704], [0x60a81, 53]], "PlayStation 4 14.04", "?model=pro&pro_dmem_manual=1");
run("Pro no-PLAN map (fragmented)", [[0x43, 29], [0x1ae0, 60]], "PlayStation 4 14.04", "?model=pro&pro_dmem_manual=1");
run("Base console fresh boot", [[0xea0, 1632], [0x60002, 702]], "PlayStation 4 14.04", "?model=fat");
