# FW 14.04 - one-button HEN

Press **JB** on the console. That is the whole operating procedure.

    python serve_1404.py

then on the PS4 browser open `http://<this-pc>:1992/index.html`, wait for the
button to say **JB**, and press it.

`--port N` runs it beside `serve_zrm.py` instead of fighting it for 1992.

## What the button actually does

Nothing new. It is the session of **2026-12-05** turned into a button: the
same seven commands, in the same order, with the same gates, and the gate text
is checked against **the console's own answer** rather than assumed from the
absence of an error.

| # | step | sent | gate the answer must contain |
|---|------|------|------------------------------|
| 1 | kernel chain + .text patches | `stages/01_fire_bh.js` | `SAFE-TO-DIE` |
| 2 | safe-exit gate | a one-line read of `window.__SR_SAFE` | `"safe":true` |
| 3 | HEN loader | `stages/02_hen_def.js` | `H4 ready` |
| 4 | payload allowlist | `H4.load()` | `"passed":true` |
| 5 | map RWX + copy | `H4.mapit()` | `"spotBad":0` |
| 6 | byte read-back | `H4.check()` | `"ready":true` |
| 7 | launch | `H4.go('LAUNCH')` | `"started":true` |

**A failed gate stops the run.** Verified by injection, not by reading the
code: forcing step 2 to answer wrong leaves the transcript at

    step 2 (safe-exit gate): the console's answer does not contain '"safe":true'
    -- stopping before the next step

and steps 3-7 are never sent, so the loader is never even defined. The happy
path was verified the same way: all 7 gates present, `JB-DONE`, and a second
press refused with `already done`.

## Why it is wired through the server and not into the bootstrap

`chain_afunix.js` here is the **byte-identical** copy that ran the 14.04 chain
on hardware. It long-polls `GET /cmd`, evals what it gets with the exploit
primitive in scope, and POSTs the answer to `/result` - and `/cmd` already
refuses to hand out a second command while one is in flight. So a run is just
"push a stage, wait for its result, check its gate, push the next", which the
server does in `jb_thread()`.

The 14.02 package did this differently: its `chain_afunix.js` carries a
`window.__RUN` hook that fetches `/auto1400.js`. **That hook does not exist in
the 14.04 bootstrap**, and the standing rule here is *never reimplement the
bootstrap*. Driving it from the server needs no edit to it at all.

The button arms only once `GET /jbstat` reports `page_alive` - i.e. once the
console's own REPL is long-polling `/cmd`. Arming on anything else would queue
work that nothing is listening for.

## Step 1, the part that was hard

The post-HEN panic `failed to free DMEM: 2` is fixed by **two bytes** in
kernel `.text`, carried as the 25th entry of the kexec patch table:

    rva 0x427df0   (VA 0xffffffff82627df0)
      stock : 0f 8e 2d 01 00 00    jle  82627F23
      patch : 90 e9 2d 01 00 00    nop ; jmp 82627F23

The displacement is untouched: a `jcc rel32` is 6 bytes and a `jmp rel32` is
5, so a `90` in front leaves the jump ending at the same address the `jcc` did
and it resolves to the same target. Taking it unconditionally skips **only**
the blockpool destructor's DMEM release walk - `82627F23` onward is still the
complete teardown (`mtx_lock`, `LIST_REMOVE` with both sanity checks,
`dec dword_FFFFFFFF844CD270[idx]`, `mtx_unlock`, `free(pool)`). Cost: DMEM
blocks leak until reboot.

If that patch ever fails to verify, step 1 falls back to pinning `f_count` at
`struct file + 0x28` on each open pool, which needs no page-table walk because
`struct file` is a UMA object. Offsets are measured from `finit` (`822C5680`)
and `blockpool_create` (`82628050`), not assumed.

## Contents

| file | bytes | sha256 (first 16) | origin |
|------|-------|-------------------|--------|
| `index.html` / `h.html` | 16230 | `86c58836dfe045fe` | new; ES5 only; dark card UI (tag, title, big JB button that reads **Jailbreak Running** while the chain runs, progress rail, status/diag box, `build fw1404-<hash>` + **UPDATE / CLEAR CACHE** button); loads `host.js?v=<build>`, `manifest="cache.appcache"`, registers `sw.js` on https |
| `host.js` | 21866 | `2b88a6d0f772f173` | in-page static host: XHR shim + 7-step runner, `/jbstat`, `/cmd`, `/result`, `/t` |
| `chain_afunix.js` | 1239689 | `6382c9490bea8a58` | verbatim from `zrm`, ran on 14.04 |
| `int64.js` | 2787 | `a79a3334a3f2c75b` | verbatim |
| `mem.js` | 28202 | `4a1b688e8061372b` | verbatim |
| `rpc_worker.js` | 6534 | `b3b0e3ee54284764` | verbatim |
| `stages/01_fire_bh.js` | 236374 | `5c4dd0da8bebb05a` | fire BH, as it ran |
| `stages/02_hen_def.js` | 13816 | `204a2edf88861d86` | the H4 loader, GoldHEN v2.4b19 only (14 measured gates) |
| `patches/hen_1404_v2.bin` | 574464 | `15bcd0bb546e2164` | the HEN 2.2.0 blob; kept from upstream, no longer loaded or cached |
| `patches/goldhen_1404.bin` | 324984 | `7d5985ae6ffd22d6` | GoldHEN v2.4b19 `goldhen.bin` by SiSTRo, verbatim; 14.04 dispatch arms at 0x21b2 / 0x24a5; completed the 7-step run on 14.04 hardware on 2026-12-17 |
| `serve_1404.py` | 31921 | `0ed6d86c20645613` | `serve_zrm.py` + `/jb` + `/jbstat` |

The page, the loader and the server were edited after this table was first
written; the rows above were re-measured on 2026-12-16. `chain_afunix.js`,
`core.js`, `mem.js`, `int64.js`, `rpc_worker.js`, `stages/01_fire_bh.js`, the
HEN blob and the GoldHEN blob are byte-identical to the hashes above (they
are also listed in `cache.appcache`). `stages/02_hen_def.js` is the one
behaviour change: `H4.load()` now loads only GoldHEN v2.4b19 (14 measured
gates); `patches/hen_1404_v2.bin` is no longer loaded or cached.

The blob's full sha256 is
`15bcd0bb546e2164e2640bcded2fa8835d4f769b5043288c9636bc7ec37210fe`, and
`H4.load()` refuses to proceed unless its own 16 structural gates pass on it.

## Operating notes, learned the hard way

- **One press per boot.** A second run in the same boot cannot work: the cred
  gate sees a cred it does not recognise and takes the no-write branch, and
  the kexec stage sees the kernel already patched. Cold boot between attempts.
- **Do not Refresh and do not go Back.** Reloading a page that is driving the
  exploit kills it.
- HEN restarts SceShellUI itself, so the screen blinks and this page closes.
  That is step 7 succeeding, not a crash.
- Nothing on the console is deleted: `/data/hen`, `hen.ini`, plugins and
  settings are left as they are.
- The run leaks DMEM blocks and some VA until reboot. Harmless in a HEN
  session.
- GoldHEN v2.4b19 is the only payload now and it completed the 7-step run on
  14.04 hardware on 2026-12-17 (user-verified). The HEN 2.2.0 blob is kept
  from upstream but is no longer loaded or cached.

## What is NOT claimed here

- GoldHEN v2.4b19 ran through this page on 14.04 hardware on 2026-12-17
  (7/7 steps, user-verified). The fake-console selftest (17/17) still covers
  the in-page host paths (happy path, "already done" refusal, forced gate
  failure at step 2).
- The seven commands are the ones that succeeded in the 2026-12-05 session;
  step 2's gate is `"safe":true` (hardware answer `{"safe":true,
  "verdict":"NO-WINDOW"}`).
