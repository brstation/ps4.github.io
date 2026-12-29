# 1404hen - one-button HEN for PS4 firmware 14.04

Serves one page to the PS4 browser. Press **JB** and the page walks the
console through seven gated commands, stopping at the first gate the console's
own answer fails.

## PS4 Pro support (model selector + DMEM release)

1. On a PS4 with firmware 14.04 choose **PS4 Pro**, **PS4 Slim** or
   **PS4 Fat / Original** on the page (manual selection; saved locally).
2. Press **START LOADER**. The page preloads GoldHEN as an ArrayBuffer, then
   loads the bootstrap module once.
3. Wait for **JB**, press it once. Do not reload during the run.

For **PS4 Pro** the loader passes `model=pro&pro_dmem_manual=1`. In stage 01,
before the map enumeration, the manual DMEM test checks the `q=0x41` prime
window (`0x1040..0x10FF`). If fewer than 12 consecutive blocks are free it
shows an on-console **confirm** dialog naming the exact block range; accepting
releases up to 12 occupied 64 KiB blocks that have NO owner record for this
WebProcess (`0xC0208004` -> rc -1 / errno 2). Those blocks may belong to
another process (video decoder, compositor): the video or the browser can
freeze and the console may need a reboot. Every block is re-verified before
release and verified free after release; any mismatch halts before pools or
kernel writes. Cancel = nothing is released. The **RUN PRO DMEM TEST**
button on the page starts the same path directly.

After the release, stage 01 plans against the fresh map: gate-region free
runs are bisected (all runs, not just the largest), the extended `q` window
`0x01..0xFFF` is searched in a fallback pass, and multi-slab geometry
`k=2..5` (V at `A + k*0x14000`, gate block `Jg = Z + 0xA0000*k - 0x41040 + 1`)
is tried with the same assertions and live `jFree()` checks.

Step 1 is wrapped so the console answers with a compact summary instead of
the whole RA tree (stringifying the full result in the WebProcess can OOM).
On STOP the page shows a **TEST REPORT** block (build, model, FW, `pro_dmem`,
`code`, stage, error, answer, log tail) for copy/paste.

Slim / Fat never send `pro_dmem_manual` and keep the original path. Not
hardware-verified on a PS4 Pro yet: report the build id and the TEST REPORT
block after a run.

## GitHub Pages + web cache (no Python)

The site is fully static. The Python server is no longer needed: `host.js`
implements the seven-step runner, the `/cmd` long-poll, `/result`, `/t`,
`/jb` and `/jbstat` **inside the page** (by wrapping `XMLHttpRequest`), so
`chain_afunix.js` and the stages are not edited and still talk to the same
routes - the requests just never leave the browser.

    https://<user>.github.io/1404hen/

1. The repo is served with GitHub Pages **Deploy from a branch: `main` / `/`**
   (`.nojekyll` keeps it raw, no Jekyll). Before every push run
   `node tools/bump-cache.mjs` so `cache.appcache` and `sw.js` carry the
   hashes of the files being pushed; pushing triggers the Pages rebuild.
2. On the PS4 browser open the Pages URL. Wait for the button to say **JB**
   (that means the console's REPL is polling `/cmd`), then press it.
3. Watch `RUN n/7`, then `DONE`. A failed gate shows `STOP` and the reason.

**Web cache** (two layers, both generated from the same sha256 table):

| layer | file | who uses it |
|-------|------|-------------|
| AppCache manifest (`<html manifest="cache.appcache">`) | `cache.appcache` | old PS4 WebKit, which has no service workers; every listed file carries its sha256 so the manifest bytes change whenever a file does |
| Service Worker + Cache Storage | `sw.js` | modern browsers over https; precaches every runtime file, cache-first with `ignoreSearch` for `?v=` imports, network-first for navigations, old `fw1404-*` caches deleted on activate |

After editing any cached file run `node tools/bump-cache.mjs` before pushing
so the console/browser picks up the new copy. GitHub Pages itself caches for
up to ~10 minutes, so allow that after a push.

### Checking which build the console is running

The bottom of the page shows `build fw1404-<hash>`, stamped by
`tools/bump-cache.mjs` into `index.html` / `h.html`. After a deploy the label
changes; if the PS4 still shows the old label (or the old error text), it is
running a cached copy. The same build id is also stamped into the script URLs
(`host.js?v=fw1404-<hash>`, `chain_afunix.js?v=fw1404-<hash>`) and the
manifest lists those exact URLs, so a fresh page can never pair a new
`index.html` with an old `host.js`, and both files are still AppCache-cached.

On PS4 WebKit the page listens to `window.applicationCache` events
(`checking` / `downloading` / `progress` / `updateready` / `noupdate`). When
a new manifest has been downloaded it calls `swapCache()` and reloads itself -
only while no run is in progress. That is the same flow WebKitty uses on its
caching page. `noupdate` shows `cache up to date` next to the build label.

### UPDATE / CLEAR CACHE button (manual override)

The button under the build label does what WebKitty's cache button does, and
also drops the local cache:

1. `applicationCache.update()` - asks for the manifest again.
2. Deletes every `fw1404-*` Cache Storage bucket and unregisters the service
   worker (modern browsers; no-op on PS4).
3. Navigates to `index.html?fresh=<timestamp>`. That URL is not listed in
   `cache.appcache`, so AppCache cannot answer it - the page comes straight
   from the network, and the new page then re-checks the manifest and caches
   the new build.

Independently of the button, 0.8 s after load the page fetches
`cache.appcache?t=<timestamp>` (a URL neither HTTP cache nor AppCache holds)
and compares its `# build` line with `BUILD`. If the server has a newer build
and no run is in progress, the page navigates to `?fresh=` once by itself
(`new build fw1404-... - updating...`); a 15 s `sessionStorage` guard stops it
from looping if the server is still serving the old manifest. If a run is in
progress it only shows `new build ... ready - UPDATE after this run`.

### Payload: GoldHEN v2.4b19 (the only payload)

Steps 3-7 load one flat .bin payload into RWX memory and run it as a thread
(H4): `patches/goldhen_1404.bin` = `goldhen.bin` from GoldHEN v2.4b19 by
SiSTRo, verbatim - 324,984 B, sha256
`7d5985ae6ffd22d66f2a25dd56d0ce3212f87fdd4e67bd7d309401bba2991870`, entry
`0x16ab`, 5 chunks, sum `0x026387a2`.

**Verified on hardware: GoldHEN v2.4b19 completed the 7-step run on a 14.04
console on 2026-12-17.** There is no payload selector any more; the page
always loads this file. `H4.load()` in `stages/02_hen_def.js` checks it
against a 14-gate allowlist measured from the file - size, head `0xE9`, entry,
chunk count, sum, the 1400/1402/1404 firmware-dispatch arms
(`66 81 fe 7c 05 75 09 31 c0` at `0x21b2` and `0x24a5`), and the tags
`[GoldHEN]` @0x4f263, `Installing GoldHEN in Kernel...` @0x4f26d,
`GoldHEN is already loaded!` @0x4f373. Nothing is mapped unless every gate
passes; a wrong file stops at step 4 and the failed gate names appear under
`console answer:`. The upstream HEN 2.2.0 blob (`patches/hen_1404_v2.bin`) is
still in the repo but is no longer loaded or cached.

While the run is in progress the button reads **Jailbreak Running** and the
line under the progress bar shows `step n/7 - <phase>`.

GoldHEN is by SiSTRo (https://github.com/GoldHEN/), redistributed verbatim
with its notice in `patches/GOLDHEN-NOTICE.txt` and
`patches/GOLDHEN-LICENSES.txt`.

### Fork of upstream: saudid0s/1404hen -> azmoe/1404hen

`azmoe/1404hen` is a GitHub **fork** of the original project
`saudid0s/1404hen`. Its `main` is upstream `52752eb Initial public release`
plus our commits (list them with `git log --oneline upstream/main..main`):
static GitHub Pages port with in-page host + web cache, step-2 safe-exit gate
fix, build stamp + UPDATE / CLEAR CACHE button, GoldHEN v2.4b19 payload
(verified on 14.04 hardware), dark card UI with the "Jailbreak Running" state.
All of them are authored as `azmoe`.

    page      https://azmoe.github.io/1404hen/   (Pages: main / /)
    upstream  https://github.com/saudid0s/1404hen.git

Keeping in sync with upstream (our commits stay on top):

    git remote add upstream https://github.com/saudid0s/1404hen.git   # once
    git fetch upstream
    git rebase upstream/main
    node tools/bump-cache.mjs         # new build id + cache.appcache + sw.js
    git push --force-with-lease origin main

Publishing the same tree on any other GitHub account (no code change - every
path in the page is relative). With `gh` logged in as `<account>`:

    gh api --method POST repos/saudid0s/1404hen/forks \
      -f name=1404hen -F default_branch_only=true
    git remote add fork https://github.com/<account>/1404hen.git
    git push fork main
    gh api --method POST repos/<account>/1404hen/pages \
      -f build_type=legacy -f 'source[branch]=main' -f 'source[path]=/'

The page is then at `https://<account>.github.io/1404hen/`.

### Local preview without Python

    node tools/serve.mjs            # then open http://127.0.0.1:1992/index.html
                                    # self-test: http://127.0.0.1:1992/selftest.html

`tools/serve.mjs` is a plain static server - it deliberately has no `/jb`,
`/jbstat`, `/cmd`, `/result` or `/t` routes, because `host.js` answers those
in-page. `selftest.html` drives the in-page host with a fake console (7-step
happy path, "already done" refusal, forced gate failure at step 2) and is
what verified the port.

### Legacy: Python host

    python serve_1404.py

then open `http://<this-pc>:1992/index.html` on the PS4. `serve_1404.py` is
kept for reference; the page no longer needs it because `host.js` answers the
same routes first.

## Requirements

- A PS4 on firmware **14.04**
- Python 3 (standard library only) on the PC
- PC and console on the same network

## How it works

`chain_afunix.js` is the 14.04 bootstrap, not edited for this project: it
builds the exploit primitive, then long-polls the host for commands and evals
them with that primitive in scope. The host pushes one stage, waits for the
console's answer, and checks it against a gate before sending the next.

On GitHub Pages the host is `host.js` (in the page); locally it can also be
`serve_1404.py`. Both run the same seven stages with the same gates.

| # | step | gate the answer must contain |
|---|------|------------------------------|
| 1 | kernel chain + `.text` patches | `SAFE-TO-DIE` |
| 2 | safe-exit gate | `"safe":true` |
| 3 | HEN loader | `H4 ready` |
| 4 | payload allowlist | `"passed":true` |
| 5 | map RWX + copy | `"spotBad":0` |
| 6 | byte read-back | `"ready":true` |
| 7 | launch | `"started":true` |

**A failed gate stops the run.** The reasoning behind each step, the exact
commands and the operating notes are in [README-1404.md](README-1404.md).

## Status, as recorded in README-1404.md

- The seven commands are exactly the ones that succeeded on hardware, in the
  session of 2026-12-05.
- The **button** itself (this page plus the `/jb` runner) has been exercised
  against a fake console - the happy path and a forced gate failure - and on a
  real PS4: GoldHEN v2.4b19 completed the full 7-step run on 14.04 on
  2026-12-17.
- **One press per boot.** A second run in the same boot cannot work. Cold boot
  between attempts.
- **Do not Refresh and do not go Back** while a run is in progress.
- HEN restarts SceShellUI itself, so the screen blinks and the page closes.
  That is step 7 succeeding, not a crash.

## Repository layout

| path | what it is |
|------|------------|
| `index.html`, `h.html` | the one-button page (same file under two names); loads `host.js`, registers `sw.js` on https |
| `host.js` | in-page static host: XHR shim + the 7-step `/jb` runner, `/jbstat`, `/cmd` long-poll, `/result`, `/t` - replaces the Python server on GitHub Pages |
| `sw.js` | service worker web cache (Cache Storage precache, version bumped by `tools/bump-cache.mjs`) |
| `cache.appcache` | AppCache manifest for old PS4 WebKit (sha256 per entry, bumped by `tools/bump-cache.mjs`) |
| `serve_1404.py` | legacy Python host: static server + the same 7-step runner, kept for reference |
| `tools/bump-cache.mjs` | Node script: re-hash cached files, rewrite `cache.appcache` + `sw.js` version |
| `tools/serve.mjs` | Node static preview server (no virtual routes - `host.js` does that) |
| `selftest.html` | fake-console test of the in-page host (happy path + gate failure) |
| `.nojekyll` | tells GitHub Pages to serve the directory as-is |
| `chain_afunix.js`, `core.js`, `mem.js`, `int64.js`, `ps4_offsets.js`, `rpc_worker.js`, `payload.bin` | the bootstrap |
| `stages/01_fire_bh.js` | step 1 - kernel chain + `.text` patches |
| `stages/02_hen_def.js` | step 3 - the `H4` loader |
| `patches/hen_1404_v2.bin` | the HEN 2.2.0 blob that `H4.load()` fetches |
| `fw14_patch_kexec_1404.js`, `patches/1404patch.bin` | the kernel patch set ported from 14.02 |
| `hen.bin`, `kpayload.bin` | build outputs of the 14.04 HEN port |

## Verifying the files

[README-1404.md](README-1404.md#contents) lists the size and sha256 of every
file the console runs. The repository stores files byte-for-byte
(`.gitattributes` turns off line-ending conversion), so a checkout on any OS
hashes the same:

    sha256sum chain_afunix.js stages/01_fire_bh.js stages/02_hen_def.js patches/hen_1404_v2.bin

## Documents

| file | subject |
|------|---------|
| [README-1404.md](README-1404.md) | how the button works, the seven gates, hashes, operating notes |

## Before you run the Python server

`serve_1404.py` binds `0.0.0.0:1992`, serves this directory, and evals on the
console whatever is POSTed to `/send`. Run it only on a network you trust.
With `host.js` in front, the `/jb`, `/jbstat`, `/cmd`, `/result` and `/t`
routes are answered in-page and never reach the Python server.

## Credits

- **Mansour** - [x.com/iiMansourrr](https://x.com/iiMansourrr), `mansourr_`
- **SiSTRo** - [ko-fi.com/sistro/shop](https://ko-fi.com/sistro/shop)
- **GoldHEN** - [github.com/GoldHEN](https://github.com/GoldHEN/)
- **Scene-Collective/ps4-hen** - [github.com/Scene-Collective/ps4-hen](https://github.com/Scene-Collective/ps4-hen/tree/main)

And to everyone who stood by me and helped along the way.

## Disclaimer

This repository is published for educational and research purposes.
Research and homebrew on your own console, at your own risk. Kernel patches
can panic the console. Nothing here is affiliated with or endorsed by Sony.
