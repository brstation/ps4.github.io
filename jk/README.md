# PS4JB (web)

Kernel exploit for the PlayStation 4 on firmware **12.00, 12.02, 12.50, 12.52,
13.00, 13.02, 13.04, 13.50, 13.52, 14.00 and 14.02**, run from the console's own
browser. It leaves the kernel readable and writable, `uid 0`, `mmap` handing
out RWX and `syscall 11` as a kexec gate — so the usual payloads work as they
do after any other kernel exploit.

PS4JB is not Lapse.

## You need

* PS4 on firmware 12.00, 12.02, 12.50, 12.52, 13.00, 13.02, 13.04, 13.50,
  13.52, 14.00 or 14.02, on your network
* A machine on the same network with `python3`

Nothing is installed on the console. The pages are static files.

## Running it

```sh
./serve.sh                      # port 8000, or GHOSTHASH_PORT=8080 ./serve.sh
```

Open `http://<host>:8000/` in the console's browser, pick **ps4-hen** or
**GoldHEN**, press start. *Autostart* is off by default; enable it deliberately if wanted. The
PS4JB padlock opens when the countdown reaches `starting in 1s`; pressing
**start** manually opens it immediately. The PS4JB padlock opens when the countdown reaches
`starting in 1s`; pressing **start** manually opens it immediately. The
landing page uses the animated padlock itself and does not need `meme.png`.

Each run has to begin on that page. The run page arms the chain only when it
was reached from there, so a browser restoring its last session cannot set it
off again with nobody watching.

## Memory and cache behavior

The offline cache contains only the landing/run HTML pages and the small UI
assets (`style.css`, `lock.css`, `launch.js`). It does not preload `hen.bin`,
`goldhen.bin`, the firmware patchsets, or the exploit JavaScript modules.
Those resources are requested only after **start**, for the selected firmware
and payload. The local server sends `Cache-Control: no-store` for `.bin` files
so payloads and patchsets are not retained in the browser's HTTP cache.

Autostart is disabled on a fresh install to avoid launching the chain before
the user deliberately starts it. The animated lock is driven by the existing
one-second countdown; there is no separate 250 ms polling timer.

## What is shipped

| File | What it is |
|---|---|
| `hen.bin` | ps4-hen `pre-release-main-182`, **already patched** (see below) |
| `goldhen.bin` | GoldHEN, included with the author's permission |
| `patchset-1200.bin` through `patchset-1402.bin` | firmware-specific kernel patch sets used by GoldHEN |
| `ghosthash.js` | this work |
| `jb.js`, `ps4_offsets.js` | the raw13g host, trimmed |
| `core.js`, `mem.js`, `int64.js` | the in-process primitive, by way of that host |
| `index.html`, `jb.html`, `launch.js`, `style.css`, `lock.css` | the PS4JB landing page with the animated lock and the run page |
| `serve.sh` | the local server, with the headers this needs |
| `cache.appcache`, `make-manifest.sh` | a small offline cache for the UI only; exploit files are fetched on demand |

### ps4-hen is patched here

Upstream `hen.bin` has a wrong address for `sceSblPfsSetKeys` on 14.00.
Unpatched, **every app launch freezes the console** and the kernel stays broken
until you reboot. The copy in this folder already carries the fix:

```sh
md5sum hen.bin                  # 6417a84a72f9c7988f0e33b3ae190542  (patched)
                                # 9aff7544eddef2f8202f72fc633d2be3  = upstream, do not use
```

If you bring your own build, change `kpayload/source/offsets/1400.c`,
`sceSblPfsSetKeys_addr` from `0x006272B0` to `0x00627270`. Why, and how it was
established: `TECHNICAL.md`.

## If it stops

Expect to repeat one now and then. Ten hand-run rounds on 14.00 landed nine
times; a failure in the WebKit stage costs nothing, so going again is cheap.
13.52 has fewer runs behind it and no number worth quoting yet.

**All eleven firmwares are confirmed on hardware.** 13.04 ran here on
05.11.2026 — first attempt, `uid 0`, payload started. 13.00, 13.02 and 13.50
were confirmed by testers on 06.11.2026, and 12.00, 12.02, 12.50 and 12.52
on 07.11.2026. 14.02 ran here on 08.11.2026 — `uid 0`, and GoldHEN came up
with its own services answering.

The page tells you which of these happened.

| What it says | What it cost | What to do |
|---|---|---|
| `exploit failed - please retry (reopen browser)` | nothing — no apm unit spent, no kernel byte written | reopen the browser and go again |
| nothing at all, for 45 s | same | the watchdog says the same thing; if even that does not appear, the WebProcess is gone — cold start |
| `the handles are NOT defused` | the chain got far and could not clean up | **do not close the browser** — cold start |

That last one matters. With the handles left armed, the next process exit runs
`fo_close` into `apmclose` and never completes — and closing the browser *is*
that exit, so no browser restart will help afterwards.

There is also a failure that cannot be caught. The reclaimed object supplies
the stack pointer, and the kernel reads it before a single instruction of ours
runs. When some other kernel allocation wins the hole instead, ring 0 carries
on with a stack pointer out of a stranger's object and the console dies right
there — no message, no clean shutdown. Don't run this with anything unsaved on
the console.

## Reviews wanted

Issues and pull requests welcome, and so is a report that it simply worked. Say
which model and firmware you tried.

## Credits

* **well0nez/m0zz** — the original PS4JB project, landing-page design and animated lock
* **raw13g** — [raw13g.github.io](https://github.com/raw13g/raw13g.github.io),
  the host this page grew out of (`jb.js`, `ps4_offsets.js`, the page
  scaffolding), MIT, see `LICENSE-raw13g`
* **aminegold0** — [silverps4hen](https://github.com/aminegold0/silverps4hen),
  the rebuilt version of that host this one actually descends from
* **jordyidk** — [slopkit](https://github.com/jordyidk/slopkit), the PS5
  jailbreak the in-process primitive (`core.js`, `mem.js`, `int64.js`)
  descends from
* **John** — [janisslsm](https://github.com/janisslsm), testing 12.xx and 13.xx
* **Shiroe Galleu** — testing 13.02
* **al-azif** — <https://github.com/al-azif/>
* **SiSTRo** — GoldHEN
* **Big_Wadger**
* **Pharaoh2k**
* **TheFlow, ChendoChap, abc, AlAzif, LightningMods, @egycnq** — the PS4 kernel
  patch and sandbox escape lineage these payloads build on
* everyone who publishes their findings instead of sitting on them

## Legal

Security research on hardware we own. No Sony code is redistributed.

`ghosthash.js` and the firmware-specific patch sets are licensed under the GNU Affero General
Public License v3.0 or later; see `LICENSE`. The bundled code keeps its own
terms: `jb.js`, `ps4_offsets.js` and the page scaffolding are raw13g's under
the MIT license, reproduced in `LICENSE-raw13g`. `core.js`, `mem.js` and
`int64.js` are a reworked fork of slopkit's primitive and carry no license of
their own — where they come from is in `TECHNICAL.md`.
