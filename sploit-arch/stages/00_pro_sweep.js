(function(){
  var r = { stage: "pro-sweep" };
  function CK(t, d) {
    try { var x = new XMLHttpRequest();
      x.open("POST", "t", true);
      x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
      x.send("PS4-PRO-SWEEP&tag=" + encodeURIComponent(t)
           + "&detail=" + encodeURIComponent(String(d)));
    } catch(e){}
  }
  var e = libkernelBase.add32(off.k__error);
  function E(){ var qq = callAddr(e); return p.read4(new int64(qq.lo, qq.hi))|0; }
  function h32(v){ return "0x" + (v >>> 0).toString(16); }
  function hx(hi,lo){ return "0x"+(hi>>>0).toString(16)+("00000000"+(lo>>>0).toString(16)).slice(-8); }

  function veneerAt(rva){
    var a = libkernelBase.add32(rva>>>0), v = p.read8(a);
    if ((v.low & 0x00ffffff) !== 0xc0c748 || (v.hi >>> 24) !== 0x49) return null;
    var num = ((v.low >>> 24) | ((v.hi & 0x00ffffff) << 8)) >>> 0;
    var plain = p.read1(a.add32(12)) === 0x72 && p.read1(a.add32(13)) === 0x01
             && p.read1(a.add32(14)) === 0xc3;
    return { num: num, plain: plain, addr: a };
  }
  var WANT = { 5:null, 6:null, 54:null };
  for (var rva = 0x10000; rva < 0x80000; rva += 8) {
    var vv = veneerAt(rva);
    if (vv && vv.plain && WANT.hasOwnProperty(vv.num) && WANT[vv.num] === null) WANT[vv.num] = vv;
  }
  var need = [5, 6, 54], miss = [];
  for (var i = 0; i < need.length; i++) if (!WANT[need[i]]) miss.push(need[i]);
  if (miss.length) { r.FATAL = "missing veneers: " + miss.join(","); return JSON.stringify(r); }

  var PATH = alloc(0x20); PATH.u8.fill(0);
  var ps = "/dev/dmem0";
  for (var k = 0; k < ps.length; k++) PATH.u8[k] = ps.charCodeAt(k);
  var dfd = callAddr(WANT[5].addr, PATH.addr, 0, 0).i32 | 0;
  if (dfd < 0) { r.FATAL = "open /dev/dmem0 errno " + E(); return JSON.stringify(r); }
  CK("OPEN", "dmem0 fd=" + dfd);

  var Q = alloc(0x40);
  function dq(sLo, sHi, eLo, eHi, al) {
    Q.u8.fill(0);
    Q.dv.setUint32(0x00, sLo >>> 0, true); Q.dv.setUint32(0x04, sHi >>> 0, true);
    Q.dv.setUint32(0x08, eLo >>> 0, true); Q.dv.setUint32(0x0c, eHi >>> 0, true);
    Q.dv.setUint32(0x10, al >>> 0, true);  Q.dv.setUint32(0x14, 0, true);
    var rc = callAddr(WANT[54].addr, dfd, 0xC0208016, Q.addr).i32 | 0;
    if (rc !== 0) return { rc: rc, errno: E() };
    var aLo = Q.dv.getUint32(0x00, true) >>> 0, aHi = Q.dv.getUint32(0x04, true) >>> 0;
    var zLo = Q.dv.getUint32(0x18, true) >>> 0, zHi = Q.dv.getUint32(0x1c, true) >>> 0;
    return {
      rc: 0, paLo: aLo, paHi: aHi,
      blk: (((aHi - 0x20) >>> 0) * 65536) + ((aLo >>> 16) >>> 0),
      nblk: (((zHi >>> 0) * 65536) + ((zLo >>> 0) >>> 16)) >>> 0
    };
  }
  function paOf(b) { return { lo: ((b & 0xFFFF) << 16) >>> 0, hi: (0x20 + (b >>> 16)) >>> 0 }; }
  function jFree(J) {
    var a = paOf(J);
    var z = dq(a.lo, a.hi, (a.lo + 0x10000) >>> 0, a.hi, 0x10000);
    return (z.rc === 0) && (z.blk === J);
  }

  // deep bisection: find ALL free runs in [lo, hi), no matter how small
  function bisectZone(lo, hi, maxIoctls) {
    var runs = [], WL = [[lo, hi]], guard = 0;
    while (WL.length > 0 && guard < maxIoctls && runs.length < 256) {
      guard++;
      var seg = WL.pop();
      if (seg[1] - seg[0] < 1) continue;
      var sA = paOf(seg[0]), eA = paOf(seg[1]);
      var q0 = dq(sA.lo, sA.hi, eA.lo, eA.hi, 0x10000);
      if (q0.rc !== 0 || q0.nblk === 0) continue;
      if (q0.blk < seg[0] || (q0.blk + q0.nblk) > seg[1]) continue;
      runs.push({ lo: q0.blk, n: q0.nblk });
      WL.push([seg[0], q0.blk]);
      WL.push([q0.blk + q0.nblk, seg[1]]);
    }
    runs.sort(function(a, b) { return a.lo - b.lo; });
    return { runs: runs, ioctls: guard };
  }

  // =========================================================================
  // ZONE A: prime window for q=0x40..0x6B (blocks 0x1000-0x1ADF)
  // If ANY block here is free, mode A with k=1 unlocks immediately because
  // the gate Jg for q=0x40-0x4B lands in the 0x60000+704 free run.
  // =========================================================================
  CK("ZONE-A", "scanning prime window 0x1000..0x1ADF (blocks needed for q=0x40..0x6B)");
  var zA = bisectZone(0x1000, 0x1AE0, 600);
  r.zone_a = {
    name: "prime-window-q40-q6B", range: "0x1000..0x1ADF",
    runs: zA.runs.map(function(x) { return h32(x.lo) + "+" + x.n; }),
    ioctls: zA.ioctls, total_free: 0
  };
  var zaFree = 0;
  for (var zi = 0; zi < zA.runs.length; zi++) zaFree += zA.runs[zi].n;
  r.zone_a.total_free = zaFree;
  CK("ZONE-A-RESULT", zaFree > 0
    ? "FOUND " + zaFree + " free blocks: " + r.zone_a.runs.join(" ")
    : "EMPTY -- no free blocks in prime window");

  // =========================================================================
  // ZONE B: gate overshoot for q=0x4C..0x94 with k=1 (blocks 0x602C0-0x61500)
  // If blocks here are free, higher q values become usable with k=1.
  // =========================================================================
  CK("ZONE-B", "scanning gate overshoot 0x602C0..0x61500");
  var zB = bisectZone(0x602C0, 0x61500, 600);
  r.zone_b = {
    name: "gate-overshoot-k1-q4C-q94", range: "0x602C0..0x614FF",
    runs: zB.runs.map(function(x) { return h32(x.lo) + "+" + x.n; }),
    ioctls: zB.ioctls, total_free: 0
  };
  var zbFree = 0;
  for (var zbi = 0; zbi < zB.runs.length; zbi++) zbFree += zB.runs[zbi].n;
  r.zone_b.total_free = zbFree;
  CK("ZONE-B-RESULT", zbFree > 0
    ? "FOUND " + zbFree + " free blocks: " + r.zone_b.runs.join(" ")
    : "EMPTY -- no free blocks in gate overshoot");

  // =========================================================================
  // ZONE C: the full gap 0x2521..0x4FFFF (between the main run and the
  // high sparse runs). Any free blocks here expand mode A/B search space.
  // =========================================================================
  CK("ZONE-C", "scanning full gap 0x2521..0x50000");
  var zC = bisectZone(0x2521, 0x50000, 2000);
  r.zone_c = {
    name: "gap-zone", range: "0x2521..0x4FFFF",
    runs: zC.runs.map(function(x) { return h32(x.lo) + "+" + x.n; }),
    ioctls: zC.ioctls, total_free: 0
  };
  var zcFree = 0;
  for (var zci = 0; zci < zC.runs.length; zci++) zcFree += zC.runs[zci].n;
  r.zone_c.total_free = zcFree;
  CK("ZONE-C-RESULT", zcFree > 0
    ? "FOUND " + zcFree + " free blocks: " + r.zone_c.runs.join(" ")
    : "EMPTY -- dead zone confirmed");

  // =========================================================================
  // ZONE D: mode-B gate bands kB=1..4 at single-block resolution
  // The bisection said "noanswer" but that could be an alignment issue.
  // Check the exact band start/end blocks.
  // =========================================================================
  CK("ZONE-D", "probing mode-B gate band edges");
  var zD = [];
  for (var kB = 1; kB <= 4; kB++) {
    var bLo = (kB * 0xA0000) >>> 0;
    var bHi = (bLo + 0x40000) >>> 0;
    var edgeProbe = bisectZone(bLo, bHi, 200);
    var dFree = 0;
    for (var di = 0; di < edgeProbe.runs.length; di++) dFree += edgeProbe.runs[di].n;
    zD.push({
      kB: kB, range: h32(bLo) + ".." + h32(bHi - 1),
      runs: edgeProbe.runs.map(function(x) { return h32(x.lo) + "+" + x.n; }),
      ioctls: edgeProbe.ioctls, total_free: dFree
    });
  }
  r.zone_d = zD;
  var dAny = zD.some(function(x) { return x.total_free > 0; });
  CK("ZONE-D-RESULT", dAny
    ? "FOUND free blocks in mode-B bands"
    : "ALL mode-B bands empty -- pool edge confirmed < 0xA0000");

  // =========================================================================
  // ZONE E: upper pool edge survey -- where does the pool actually end?
  // Bisect [0x60000, 0xA0000) to find the true ceiling.
  // =========================================================================
  CK("ZONE-E", "mapping upper pool edge 0x60000..0xA0000");
  var zE = bisectZone(0x60000, 0xA0000, 600);
  r.zone_e = {
    name: "upper-pool-edge", range: "0x60000..0x9FFFF",
    runs: zE.runs.map(function(x) { return h32(x.lo) + "+" + x.n; }),
    ioctls: zE.ioctls, total_free: 0
  };
  var zeFree = 0, zeMax = 0;
  for (var zei = 0; zei < zE.runs.length; zei++) {
    zeFree += zE.runs[zei].n;
    var zeEnd = zE.runs[zei].lo + zE.runs[zei].n;
    if (zeEnd > zeMax) zeMax = zeEnd;
  }
  r.zone_e.total_free = zeFree;
  r.zone_e.highest_free_block = zeFree > 0 ? h32(zeMax - 1) : "none";
  CK("ZONE-E-RESULT", zeFree > 0
    ? "free=" + zeFree + " highest=" + h32(zeMax - 1) + " runs=" + r.zone_e.runs.join(" ")
    : "EMPTY above 0x60000+704");

  // =========================================================================
  // SINGLE-BLOCK PROBES on the exact Jg values that would unlock mode A
  // for prime lanes q=0x4C..0x70 with k=1
  // =========================================================================
  CK("PROBE", "single-block probing critical Jg values for q=0x4C..0x70 k=1");
  var probes = [];
  for (var pq = 0x4C; pq <= 0x70; pq++) {
    var pidxA = (0x2800 - 0x1041 + pq) >>> 0;
    var pJg = (pidxA * 64 + 1) >>> 0;
    var free = jFree(pJg);
    if (free) probes.push({ q: h32(pq), Jg: h32(pJg), free: true });
  }
  r.jg_probes = {
    range: "q=0x4C..0x70 k=1",
    formula: "Jg = (0x17BF + q)*64 + 1",
    hits: probes.length,
    free_blocks: probes
  };
  CK("PROBE-RESULT", probes.length > 0
    ? "FOUND " + probes.length + " free gate blocks: " + probes.map(function(x) { return x.q + "@" + x.Jg; }).join(" ")
    : "ALL gate blocks allocated for q=0x4C..0x70");

  // =========================================================================
  // SINGLE-BLOCK PROBES on prime blocks for q=0x40..0x4B
  // (the q values whose gate IS free in 0x60000+704)
  // =========================================================================
  CK("PRIME-PROBE", "probing individual prime blocks for q=0x40..0x4B");
  var primeHits = [];
  for (var ppq = 0x40; ppq <= 0x4B; ppq++) {
    var qbase = ppq * 64;
    for (var bo = 0; bo <= 52; bo++) {
      var blk = qbase + bo;
      if (jFree(blk)) primeHits.push({ q: h32(ppq), bo: bo, blk: h32(blk) });
    }
  }
  r.prime_probes = {
    range: "q=0x40..0x4B, bo=0..52 (636 blocks)",
    hits: primeHits.length,
    free_blocks: primeHits
  };
  CK("PRIME-PROBE-RESULT", primeHits.length > 0
    ? "FOUND " + primeHits.length + " free prime blocks: " + primeHits.map(function(x) { return x.blk; }).join(" ")
    : "ALL prime blocks allocated for q=0x40..0x4B -- mode A with k=1 stays locked");

  // =========================================================================
  // VERDICT
  // =========================================================================
  var unlockA = primeHits.length > 0;
  var unlockB = probes.length > 0;
  var unlockGap = zcFree > 0;
  r.unlock = {
    mode_a_via_prime: unlockA,
    mode_a_via_gate_overshoot: unlockB,
    gap_zone_has_blocks: unlockGap,
    mode_b_bands_have_blocks: dAny,
    upper_pool_extends_past_602bf: zeFree > (704)
  };
  if (unlockA) {
    r.verdict = "MODE A UNLOCKED via free prime block(s) at " +
      primeHits.map(function(x) { return x.blk; }).join(",");
  } else if (unlockB) {
    r.verdict = "MODE A UNLOCKABLE via free gate block(s) at " +
      probes.map(function(x) { return x.Jg; }).join(",") +
      " -- need matching prime lanes";
  } else if (unlockGap) {
    r.verdict = "GAP ZONE has " + zcFree + " free blocks -- analyze for new (k,q) pairs";
  } else {
    r.verdict = "ALL ZONES EMPTY -- blockpool gate is structurally dead on this DMEM layout";
  }
  CK("VERDICT", r.verdict);

  callAddr(WANT[6].addr, dfd);
  CK("CLOSED", "dmem0");
  return JSON.stringify(r, null, 2);
})()
