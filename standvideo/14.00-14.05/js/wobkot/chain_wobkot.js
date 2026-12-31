/* chain_wobkot.js -- wobkot (unified afterglow) for PS4 9.00-9.60 and 14.00-14.02.

   Native port of KAR0218's wobkot into the GamerReady OP1 host.
   Upstream: https://github.com/KAR0218/KAR0218.github.io/tree/main/wobkot

   wobkot replaces TWO of this host's chains with one, faster, self-contained
   exploit:

     9.00-9.60  was  psfree+lapse  (js/chain_psfree.js + js/psfree/bundle.js,
                                WebKitty's psfree WebKit stage + lapse kernel
                                stage, two separate exploits chained)
     14.00-14.02 was afterglow      (js/afterglow.js, the well0nez apm UAF
                                kernel stage, borrowing this host's primitive)

   wobkot does the same apm use-after-free kernel stage, but as ONE unified
   build that also carries its own WebKit userland (addrof/fakeobj ARW +
   ROP), its own syscall discovery, its own jailbreak and its own payload
   launch -- so it does not borrow this host's primitive at all. That is what
   makes it faster: no hand-off, no second heap groom, one realtime-priority
   kernel stage, and the files it needs are fetched in parallel.

   WHY IT IS A SEPARATE ORCHESTRATOR, NOT A DIRECT IMPORT
   wobkot's src/*.js are CLASSIC scripts that declare their shared state
   (fn, mem, arw, rop, impl, version, logger, BInt, Stack, Frame,
   NativeFunction, Struct, KernelView) as top-level globals, and load each
   other with load_script()/importScripts(). This page (js/jb.js) is an ES
   module, so its scope is separate. The bridge here:

     1. This module installs the three globals wobkot's scripts expect --
        logger (hooked to this host's #out/#state log view), load_script and
        load_file -- on globalThis, so the classic scripts find them.
     2. It injects misc.js (which defines version, BInt and the typed-array
        extensions every other wobkot file uses).
     3. It injects a tiny CLASSIC runner that calls version.init(), loads
        impl.js/userland.js, runs userland_main(), loads kernel.js, runs
        kernel_main(). A classic runner is used on purpose: it sees wobkot's
        globals natively, with no cross-scope reach across the module
        boundary. kernel.js is loaded AFTER userland_main() because its
        top-level fn.pthread_create = new NativeFunction(webkit_base.add(...))
        needs webkit_base, which rop.init() (inside userland_main) sets.
     4. The runner reports back through globalThis.__wobkotResolve; this
        module turns that into this host's verdict and timing.

   THE PAYLOAD
   wobkot ships src/ps4/payload.bin, which is GoldHEN v2.4b19.2 -- byte for
   byte the same file as this repo's bin/goldhen.bin (verified identical).
   wobkot's load_bin() reads it through load_file(); the load_file shim below
   remaps that one call to this repo's payload, honouring ?payload exactly
   like the rest of the host: goldhen -> bin/goldhen.bin (the proven path),
   hen -> bin/hen.bin (ps4-hen r190, loaded through the same pthread path).

   LICENSE: wobkot's source stays under its own terms (KAR0218's wobkot).
   This orchestrator is the host glue and carries the host's terms; the
   ported src/*.js files are wobkot's, unmodified. */

(function () {
  "use strict";

  var params = new URLSearchParams(location.search || location.hash.slice(1));
  var SHOW_LOG = params.get("log") === "1";
  var outEl = document.getElementById("out");
  var stateEl = document.getElementById("state");
  var lines = [];
  var finished = false;
  var T0 = Date.now();

  if (SHOW_LOG && document.body) document.body.className = "log";

  function esc(t) {
    return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  }

  function drawLines() {
    if (!(SHOW_LOG && outEl)) return;
    outEl.innerHTML = lines.map(function (l) {
      l = esc(l);
      var c = /FAIL|ERROR|THREW|Unsupported|not implemented|Failed|MISS|LOST|TIMEOUT/i.test(l)
        ? "bad"
        : /WARN|SKIP|REFUSED/i.test(l)
          ? "warn"
          : /\bOK\b|PASS|ACHIEVED|RUNNING|Jailbroken|Created bin thread/i.test(l)
            ? "ok"
            : "";
      return c ? '<span class="' + c + '">' + l + "</span>" : l;
    }).join("\n");
    outEl.scrollTop = outEl.scrollHeight;
  }

  function state(t, cls) {
    if (SHOW_LOG && stateEl) {
      stateEl.textContent = t;
      stateEl.className = cls || "";
    }
  }

  function op1Log(prefix, msg) {
    var line = prefix + " " + String(msg == null ? "" : msg).replace(/\s+/g, " ").trim();
    lines.push(line);
    try { window.__grWobkotLines = lines; } catch (e) {}
    drawLines();
  }

  function reportTotal(what) {
    var ms = Date.now() - T0;
    op1Log("TOTAL", what + " in " + ms + " ms");
  }

  function finish(ok) {
    if (finished) return;
    finished = true;
    if (!document.body) return;
    if (SHOW_LOG) return;
    document.body.className = ok ? "done" : "fail";
  }

  /* ---- the payload this host will hand to wobkot's load_bin -------------
     goldhen is wobkot's own, proven path. hen goes through the same
     pthread payload loader; if a given build of ps4-hen is not meant to
     run as a thread payload, goldhen is the default and the tested one. */
  var wantPayload = (params.get("payload") || "").toLowerCase();
  var payloadUrl =
    wantPayload === "hen" ? "bin/hen.bin" : "bin/goldhen.bin";

  /* ---- the three globals wobkot's classic scripts reach for --------------
     logger: every wobkot file logs through it. Hook it to this host's log
             view, and watch for the payload-thread line so the run can be
             timed to "payload running" the way the other stages report.
     load_script: wobkot loads impl.js/afterglow.js with 'src/...' paths.
             Rewrite the 'src/' prefix to this repo's js/wobkot/src/.
     load_file:   wobkot's load_bin reads 'src/ps4/payload.bin'. Remap that
             one call to the payload chosen above. */
  globalThis.logger = {
    verbose: params.get("verbose") === "1",
    info: function (m) { op1Log("[+]", m); },
    error: function (m) { op1Log("[-]", m); },
    debug: function (m) {
      if (this.verbose) op1Log("[*]", m);
    },
    log: function (p, m) { op1Log(p, m); },
  };

  globalThis.__wobkotPayloadUrl = payloadUrl;
  globalThis.__wobkotOnPayload = function () { reportTotal("payload running"); };

  globalThis.load_script = function (src) {
    src = String(src).replace(/^src\//, "js/wobkot/src/");
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = function () {
        reject(new Error("Failed to load script: " + src));
      };
      document.head.appendChild(s);
    });
  };

  globalThis.load_file = async function (src) {
    if (src === "src/ps4/payload.bin") src = globalThis.__wobkotPayloadUrl;
    var res = await fetch(src);
    if (!res.ok) throw new Error("HTTP " + res.status + ": " + src);
    return new Uint8Array(await res.arrayBuffer());
  };

  /* ---- the promise the classic runner resolves --------------------------- */
  var resolveWobkot;
  var wobkotDone = new Promise(function (res) { resolveWobkot = res; });
  globalThis.__wobkotResolve = function (result) {
    resolveWobkot(result);
  };

  /* The payload-thread line wobkot's kernel.js emits when load_bin() has
     created the GoldHEN/HEN thread. That is the "payload running" moment:
     the exploit has fully succeeded.

     IMPORTANT: show the success screen here, not after the runner resolves.
     load_bin() finishes with fn.pthread_join(...) on the payload thread, and
     that thread runs a persistent loop that never exits, so pthread_join
     blocks forever. kernel_main() therefore never returns, the runner never
     resolves, and a finish() that waited for the resolve would never run --
     the success screen would never paint (it was invisible once wobkot hit
     ~2s, because the payload was up and tearing things down before the
     verdict could fire). "Created bin thread" fires just before the join,
     so setting body.done here paints the screen while the page is still
     alive. finish() is guarded, so the resolve-based call later is a safe
     no-op fallback for any payload that does return from the join. */
  var origInfo = globalThis.logger.info;
  globalThis.logger.info = function (m) {
    origInfo.call(this, m);
    if (/Created bin thread/i.test(String(m))) {
      try { globalThis.__wobkotOnPayload(); } catch (e) {}
      try { finish(true); } catch (e) {}
    }
  };

  op1Log(
    "WOBKOT-HANDOFF",
    "fw=" + (params.get("fw") || "?") +
      " payload=" + payloadUrl +
      " (js/wobkot/src, KAR0218 wobkot afterglow: userland ARW+ROP, apm UAF kernel, jailbreak)",
  );
  state("loading wobkot (9.00-9.60, 14.00-14.02)...", "warn");

  /* ---- inject misc.js, then the classic runner ---------------------------
     misc.js defines version, BInt and the DataView/Number extensions the
     rest of wobkot needs. The runner is classic so it sees wobkot's
     globals natively. */
  function injectInline(code) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.textContent = code;
      s.onerror = function () { reject(new Error("Failed to run wobkot runner")); };
      // Inline scripts do not fire onerror for runtime throws; the runner
      // reports those through __wobkotResolve. onerror covers parse errors.
      document.head.appendChild(s);
      // Inline scripts run synchronously on append; the runner has started.
      resolve();
    });
  }

  var runner = [
    "(async function () {",
    "  try {",
    "    version.init();",
    "    if (version.console !== 4) {",
    "      throw new Error('PS4 only host. Detected PlayStation ' + version.console);",
    "    }",
    "    await load_script('src/ps4/impl.js');",
    "    await load_script('src/userland.js');",
    "    await userland_main();",
    "    await load_script('src/kernel.js');",
    "    await kernel_main();",
    "    if (globalThis.__wobkotResolve) globalThis.__wobkotResolve({ ok: true });",
    "  } catch (e) {",
    "    var msg = (e && e.message) ? e.message : String(e);",
    "    if (globalThis.__wobkotResolve) globalThis.__wobkotResolve({ ok: false, err: msg });",
    "  }",
    "})();",
  ].join("\n");

  (async function () {
    try {
      await globalThis.load_script("js/wobkot/src/misc.js");
      await injectInline(runner);
      var result = await wobkotDone;
      if (result && result.ok) {
        op1Log("WOBKOT-VERDICT", "kernel=open jailbroken=1 payload_running=1 (wobkot)");
        finish(true);
      } else {
        var err = result && result.err ? result.err : "unknown error";
        op1Log("WOBKOT-THREW", err);
        state("the wobkot stage threw", "bad");
        finish(false);
      }
    } catch (e) {
      op1Log("WOBKOT-EXC", (e && e.message) || String(e));
      state("the wobkot stage threw", "bad");
      finish(false);
    }
  })();
})();
