// fw14_patch_kexec_1404.js  --  PS4 14.04 HEN kernel patch set.
//
// Ported OFFLINE from E:\Ps4-expoit\1402hen\fw14_patch_kexec_1402.js on
// 2026-12-04 by masked signature matching between
//   14.02  kernel1402r230516.elf
//   14.04  kernel_1404.elf   sha256 b715b501..9c78   J02702003/r231040
// Both ELFs share the link base 0xffffffff82200000, so every rva here is
// relative to the runtime kbase that MSR_LSTAR - 0x1c0 produces.
//
// Every rva below agrees with FIVE independent checks (PORT-1404.md):
//   1. a forward masked signature matching EXACTLY ONE site in 14.04 .text;
//   2. the stock bytes at the ported site equal 14.02's `pre`, read back
//      from the 14.04 image                                        24/24;
//   3. a wide +-256 byte masked window                             24/24;
//   4. IDA: the containing function has the SAME SIZE and the site sits at
//      the SAME byte offset inside it, in both builds               22/22;
//   5. the deltas cluster -- 0x0 x5, -0x90 x17, -0x40 x2 -- and the kexec
//      gadget, resolved independently, moved by the same -0x90.
//
// ============================================================ SCOPE =======
// This module DOES NOT TOUCH THE DEVICE on load. It only holds the table and
// two pure functions, `verify` and `apply`, which take byte-level kernel
// read/write callbacks supplied by the caller. Applying any of these writes
// changes kernel .text and needs explicit, separate operator approval.
//
// ======================================================== DELIVERY ========
// 14.02 drove the blob through a KROP chain built on window.__krw14 (the
// sdma / rt_msg2 bridge) and window.__sdLeakV4. Sony closed BOTH on 14.04
// (rt_msg2 gained a bzero, sdma gained an identity compare), so
// executeBlob() and its ten gadget rvas are DELETED here rather than ported
// to addresses that cannot be reached.
//
// On 14.04 the writes are applied DIRECTLY through the blockpool
// forged-window arbitrary PHYSICAL write. That path:
//   * needs NO CR0.WP change -- it writes the physical page through OUR
//     mapping, not through the kernel's read-only one, so the
//     `vm_fault: fault on nofault entry` panic that bit the 14.02 compat
//     attempt cannot happen here;
//   * needs NO ring-0 execution, no jitshm_create, no KROP;
//   * still needs the kernel .text PHYSICAL base. See PORT-1404.md,
//     "الفجوة الوحيدة المتبقية".
// BLOB_HEX below is therefore kept only as the reference encoding of the
// same 26 writes (patches/1404patch.bin, 278 bytes,
// sha256 d6ca7c6f6f7a68a4b8e3c2e58127bc1ee25de71fb12f5ff72445c73fc7eedd3c).
// ==========================================================================

(function () {
  "use strict";

  // ---- rva table, every entry verified five ways; see PORT-1404.md -------
  var KEXEC_GADGET = 0x170a56;   // ff26 = jmp qword [rsi]
  var GADGET_DELTA = 0x170896;   // KEXEC_GADGET - 0x1c0, for `add rdx, imm32`
  var NOSYS        = 0x1c0710;   // the kernel's own nosys = stock sy_call
  var SYSENT       = 0x1102b70;  // sv_table; 2/2 .data witnesses, sv_size 680
  var SYSENT_SZ    = 0x30;
  var KEXEC_SLOT   = 11;

  // [rva, stock_before_hex, patched_after_hex]  (null = BSS / runtime-only)
  var SITES = [
    [0x490,"ffffffff","00000000"],[0x4b5,"7213","eb00"],
    [0x4b9,"750f","eb00"],[0x4c2,"7269","eb69"],
    [0xacd,"7617","eb17"],[0x1b7694,"0f84c0000000","90e9c0000000"],
    [0x1b7bd3,"0f850b020000","eb040b020000"],
    [0x1b7be3,"0f84fb010000","eb04fb010000"],
    [0x1b7c03,"0f8481010000","90e981010000"],
    [0x1b7c48,"0f8239010000","90e939010000"],
    [0x1fae4a,"33","37"],[0x1fae4d,"33","37"],
    [0x2bda0d,"7617","eb17"],[0x2bda51,"761b","eb1b"],
    [0x2bdacd,"7617","eb17"],[0x2bdb11,"761b","eb1b"],
    [0x2bdcbd,"7617","eb17"],[0x2be16d,"7617","eb17"],
    [0x2be23d,"7617","eb17"],[0x2fce2c,"0f85ad070000","eb04ad070000"],
    [0x3922a6,"742a","eb2a"],[0x3be700,"554889e5","4831c0c3"],
    [0x628ac4,"7407","eb00"],[0x6293af,"7541","eb00"],
    [0x1102d80,"00000000","02000000"],[0x1102d88,null,null],
    [0x1102dac,"04000000","01000000"]
  ];

  // [rva, bytes_to_write_hex, bytes_the_image_holds_there_hex]
  // DECODED OUT OF the 1404 blob itself, so blob and table cannot disagree.
  // rva 0x1102d88 is the dynamic one: write kbase + KEXEC_GADGET.
  var WRITES = [
    [0x4c2,"eb","72"],[0xacd,"eb","76"],
    [0x2bda0d,"eb","76"],[0x2bda51,"eb","76"],
    [0x2bdacd,"eb","76"],[0x2bdb11,"eb","76"],
    [0x2bdcbd,"eb","76"],[0x2be16d,"eb","76"],
    [0x2be23d,"eb","76"],[0x3922a6,"eb","74"],
    [0x4b5,"eb00","7213"],[0x4b9,"eb00","750f"],
    [0x1b7694,"90e9","0f84"],[0x1b7bd3,"eb04","0f85"],
    [0x1b7be3,"eb04","0f84"],[0x1b7c03,"90e9","0f84"],
    [0x1b7c48,"90e9","0f82"],[0x2fce2c,"eb04","0f85"],
    [0x628ac4,"eb00","7407"],[0x6293af,"eb00","7541"],
    [0x1fae4a,"37","33"],[0x1fae4d,"37","33"],
    [0x490,"00000000","ffffffff"],[0x3be700,"4831c0c3","554889e5"],
    [0x1102d80,"02000000",null],[0x1102dac,"01000000",null],
    [0x1102d88,"@gadget",null]
  ];

  var INVARIANTS = [
    [0x1c0,"0f01f86548892425"],   // XFAST_SYSCALL, identical to 14.02
    [0x1c8,"a8020000"],           // identical to 14.02
    [0x170a56,"ff26"]             // the gadget
  ];

  // what each patch does, for the operator log -- derived from the kernel's
  // own source-line strings and from the sysent slot that references it.
  var MEANING = {
    0x490:"early block @0x390: imm32 of `mov ecx,-1` at 0x48f -> mov ecx,0",
    0x4b5:"early block @0x390: jb -> jmp",
    0x4b9:"early block @0x390: jne -> jmp",
    0x4c2:"early block @0x390: jb -> jmp",
    0xacd:"fn 0xac0: copy bounds guard, jbe -> jmp",
    0x1b7694:"sys_dynlib_load_prx (kern_dynlib.c) +0xd4: jz -> nop;jmp",
    0x1b7bd3:"sys_dynlib_dlsym +0x103: jnz -> jmp+4",
    0x1b7be3:"sys_dynlib_dlsym +0x113: jz -> jmp+4",
    0x1b7c03:"sys_dynlib_dlsym +0x133: jz -> nop;jmp",
    0x1b7c48:"sys_dynlib_dlsym +0x178: jb -> nop;jmp",
    0x1fae4a:"sys_mmap (sysent 477) +0x3da: `mov [rbp-0x61],0x33` -> 0x37, adds VM_PROT_EXECUTE",
    0x1fae4d:"sys_mmap +0x3dd: `mov r10b,0x33` -> 0x37, same",
    0x2bda0d:"fn 0x2bda00: copy bounds guard, jbe -> jmp",
    0x2bda51:"fn 0x2bda40: copy bounds guard, jbe -> jmp",
    0x2bdacd:"fn 0x2bdac0: copy bounds guard, jbe -> jmp",
    0x2bdb11:"fn 0x2bdb00: copy bounds guard, jbe -> jmp",
    0x2bdcbd:"fn 0x2bdcb0: copy bounds guard, jbe -> jmp",
    0x2be16d:"fn 0x2be160: copy bounds guard, jbe -> jmp",
    0x2be23d:"fn 0x2be230: copy bounds guard, jbe -> jmp",
    0x2fce2c:"vm_map.c (sys_mprotect) +0x1dc: jnz -> jmp+4",
    0x3922a6:"sys_setuid (kern_prot.c, sysent 23) +0x126: privilege check jz -> jmp",
    0x3be700:"fn 0x3be700 (0x31 B, 7 callers incl. sys_dynlib_dlsym) -> xor rax,rax; ret",
    0x628ac4:"delayedPanicCb (sysveri.c) +0x14: jz -> jmp",
    0x6293af:"delayedPanicSuspend (sysveri.c) +0x3f: jnz -> jmp",
    0x1102d80:"sysent[11].sy_narg = 2",
    0x1102d88:"sysent[11].sy_call = kbase + 0x170a56 (the gadget)",
    0x1102dac:"sysent[11].sy_thrcnt: SY_THR_ABSENT(4) -> SY_THR_STATIC(1)"
  };

  var BLOB_HEX =
    "b9820000c00f3248c1e22089c04809c2488d8a40feffff0f20c04825fffffeff0f22c0" +
    "c681c2040000ebc681cd0a0000ebc6810dda2b00ebc68151da2b00ebc681cdda2b00eb" +
    "c68111db2b00ebc681bddc2b00ebc6816de12b00ebc6813de22b00ebc681a6223900eb" +
    "66c781b5040000eb0066c781b9040000eb0066c78194761b0090e966c781d37b1b00eb" +
    "0466c781e37b1b00eb0466c781037c1b0090e966c781487c1b0090e966c7812cce2f00" +
    "eb0466c781c48a6200eb0066c781af936200eb00c6814aae1f0037c6814dae1f0037c7" +
    "819004000000000000c78100e73b004831c0c3c781802d100102000000c781ac2d1001" +
    "010000004881c296081700488991882d10010f20c0480d000001000f22c031c0c3";

  // ------------------------------------------------------------- helpers --
  function hexToBytes(h) {
    var a = [];
    for (var i = 0; i < h.length; i += 2) a.push(parseInt(h.substr(i, 2), 16));
    return a;
  }
  function bytesToHex(b) {
    var s = "";
    for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? "0" : "") + (b[i] & 255).toString(16);
    return s;
  }

  // `rd(rva, n)` must return an array of n bytes read from kbase+rva.
  // `wr(rva, bytes)` must write them. Both are supplied by the caller, so
  // this module never assumes how kernel memory is reached.

  function verify(rd) {
    var inv = INVARIANTS.map(function (x) {
      var got = bytesToHex(rd(x[0], x[1].length / 2));
      return { rva: "0x" + x[0].toString(16), got: got, want: x[1], pass: got === x[1] };
    });
    var rows = SITES.map(function (x) {
      if (x[1] === null) {                       // sysent[11].sy_call
        return { rva: "0x" + x[0].toString(16), got: bytesToHex(rd(x[0], 8)),
                 dynamic: true, meaning: MEANING[x[0]] };
      }
      var got = bytesToHex(rd(x[0], x[1].length / 2));
      return { rva: "0x" + x[0].toString(16), got: got, pre: x[1], post: x[2],
               stock: got === x[1], patched: got === x[2], meaning: MEANING[x[0]] };
    });
    var hard = rows.filter(function (r) { return !r.dynamic; });
    return {
      rows: rows, inv: inv,
      invariants: inv.every(function (x) { return x.pass; }),
      stock:   hard.every(function (x) { return x.stock; }),
      patched: hard.every(function (x) { return x.patched; }),
      mixed:   hard.filter(function (x) { return !x.stock && !x.patched; })
                   .map(function (x) { return x.rva; })
    };
  }

  // Applies the 26 writes. REFUSES unless every invariant passes and every
  // checkable site still holds its stock bytes -- a gate constant from
  // another context must never be allowed to drive a kernel write.
  function apply(rd, wr, kbaseLo, kbaseHi, opts) {
    opts = opts || {};
    var v = verify(rd);
    if (!v.invariants) return { ok: false, why: "invariant failed", verify: v };
    if (!v.stock && !opts.force) return { ok: false, why: "not stock", verify: v };

    var done = [], i, w, rva, want, cur;
    for (i = 0; i < WRITES.length; i++) {
      w = WRITES[i]; rva = w[0];
      if (w[1] === "@gadget") {
        // sysent[11].sy_call = kbase + KEXEC_GADGET, little-endian qword
        var lo = (kbaseLo + GADGET_DELTA + 0x1c0) >>> 0;
        var hi = (kbaseHi + ((lo < (kbaseLo >>> 0)) ? 1 : 0)) >>> 0;
        var q = [lo & 255, (lo >>> 8) & 255, (lo >>> 16) & 255, (lo >>> 24) & 255,
                 hi & 255, (hi >>> 8) & 255, (hi >>> 16) & 255, (hi >>> 24) & 255];
        wr(rva, q);
        done.push({ rva: "0x" + rva.toString(16), wrote: bytesToHex(q) });
        continue;
      }
      want = hexToBytes(w[1]);
      if (w[2] !== null) {                     // file-backed: re-check first
        cur = bytesToHex(rd(rva, want.length));
        if (cur !== w[2]) {
          return { ok: false, why: "site 0x" + rva.toString(16) +
                   " holds " + cur + ", expected " + w[2],
                   applied: done, verify: v };
        }
      }
      wr(rva, want);
      done.push({ rva: "0x" + rva.toString(16), wrote: w[1] });
    }

    var after = verify(rd);
    return { ok: after.patched, applied: done, verify: after };
  }

  window.__HEN1404 = {
    fw: "14.04", build: "J02702003/r231040",
    kernel_sha256_prefix: "b715b501",
    KEXEC_GADGET: KEXEC_GADGET, GADGET_DELTA: GADGET_DELTA,
    NOSYS: NOSYS, SYSENT: SYSENT, SYSENT_SZ: SYSENT_SZ, KEXEC_SLOT: KEXEC_SLOT,
    SITES: SITES, WRITES: WRITES, INVARIANTS: INVARIANTS, MEANING: MEANING,
    BLOB_HEX: BLOB_HEX, BLOB_LEN: 278,
    BLOB_SHA256: "d6ca7c6f6f7a68a4b8e3c2e58127bc1ee25de71fb12f5ff72445c73fc7eedd3c",
    hexToBytes: hexToBytes, bytesToHex: bytesToHex,
    verify: verify, apply: apply
  };
})();
