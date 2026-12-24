# Media-player jailbreak TEST KIT for PS4 13.02

**Purpose:** answer one question with real hardware tests — *can a PS4 on
firmware 13.02 be reached through the Media Player using the original
media-player exploit method (crafted MKV → Media Player → USB → PC listener)?*

This is **NOT** a WebKit/browser port. Nothing here touches the browser. It is
the **original media-player method**, packaged as a step-by-step ladder of
tests, where every stage tells you something definite even if it "fails".

---

## Honest status: what is proven, and what this kit tests

| Piece | Status |
|---|---|
| 13.02 kernel RVAs (prison0, rootvnode, sysent, gadgets) | **PROVEN** — measured from `kernel_1302.elf`, shipped in this repo's `js/ps4_offsets.js`, the aio chain on this site runs on real 13.02 hardware (pass=51) |
| `bin/patches/1302.bin` kpatch routine | **PROVEN** — this exact 314-byte file was executed in kernel context on a real 13.02 console and returned rc0 |
| Jailbreak struct writes (ucred/fdt offsets) | **PROVEN** — the sandbox-escape sequence in `js/afterglow.js`, hardware-verified on 14.00/14.02; 13.00/13.02/13.04/13.50/13.52 in this repo's offset table share the same prison0/rootvnode layout, so the struct layout is stable across 13.x |
| The media-player OOB bug itself (75 A_VORBIS tracks) | **PROVEN on 14.04 only** — the original research repo crashed/exploited a 14.04 console this way; nobody has verified 13.02 yet → **Stage 0 tests this, needs no offsets** |
| Code execution without any becore.elf offsets | **UNKNOWN** — the kit's "direct" dispatch variant needs no gadget offsets at all; whether the dispatch is a clean call-through on 13.02 → **Stage 1 tests this** |
| Heap spray base (where the blob lands) | **UNKNOWN on 13.02** — 0x100000000 is the 14.04 researched value; PS4 userland heap layout is usually firmware-stable → **Stage 1 sweep tests this** |
| The afterglow UAF bug (apm clone free) in the 13.02 kernel | **UNKNOWN — afterglow is documented for 14.00/14.02 only** → **Stage 2 is explicitly an experiment** |

So the ladder is: **Stage 0** (no setup, no PC needed) → **Stage 1** (proves
code execution on your console, reports to your PC) → **Stage 2** (the kernel
experiment; every step reports to your PC, so wherever it stops, we know
exactly how far a media-player jailbreak gets on 13.02).

**Important framing:** this repo already jailbreaks 13.02 through the browser
(the proven aio chain on the site). This kit is not needed for that. This kit
exists to answer *"can it ALSO be done through the media player?"* — because
you asked, and because that door is genuinely worth testing.

---

## Safety notes — read before playing anything

- **Stage 0 and Stage 1 never touch the kernel or any file.** Worst case: the
  Media Player app crashes or closes (this is expected on a crash-probe hit).
  A crashed app is harmless — reopen it. In a rare bad case the console could
  freeze; if that happens, hold the power button ~7 s and it restarts.
- **Stage 2 executes kernel code that has never run on 13.02.** If the
  experiment goes wrong there, the console may kernel-panic and reboot. No
  stage writes to flash or NVRAM — the kpatch routine patches kernel text **in
  memory only** (same as the proven browser chain), and a reboot clears
  everything. The console is always recoverable by a normal power cycle.
- Don't play these files with any other firmware's kit mixed in. These files
  are built for **13.02**.
- The generated `.mkv` files are also served from this site (GitHub Pages
  publishes the whole repo). They are test files, not malware — but as always,
  only play files you generated yourself.

---

## What's in this folder

| File | What it is |
|---|---|
| `TUTORIAL_1302.md` | **Start here.** Step-by-step walkthrough + outcome tables |
| `offsets_1302.py` | Every 13.02 constant used, with provenance (proven / unknown) |
| `gen_mkv_1302.py` | MKV generator — `stage0`, `diag`, `sweep`, `final` commands |
| `shellcode_1302.py` | The x86-64 shellcode builders (stage-1 diag + stage-2 experiment) |
| `listener_1302.py` | PC-side TCP listener that prints the console's reports |
| `test_stage0_crashprobe.mkv` | Pre-generated stage-0 crash probe (no PC setup needed) |
| `test_stage0_control.mkv` | Pre-generated stage-0 control file (must behave normally) |
| `verify_shellcode.py` / `verify_mkv.py` | Verification tools used to check this kit (run them yourself) |

You need: your 13.02 console, a FAT32 USB stick, a PC with Python 3 on the same
network, and for stage 2 the two payload files already in this repo
(`bin/hen.bin` and `bin/patches/1302.bin`).

---

## NOTICE / credits

This folder implements the **original media-player exploit method**:

- **Media-player exploit method and MKV technique** — *idntusemodz*,
  github.com/idntusemodz/ps4-mediaplayer-jailbreak. That repository has **no
  license file** (all rights reserved), so nothing here is a copy of its code:
  this kit is an independent implementation written from its publicly
  documented technique (75 A_VORBIS tracks, heap-sprayed CodecPrivate blob,
  vtable dispatch, USB-loaded payload, PC TCP listener). Credit for the method
  belongs to them.
- **Kernel stage design** — ported from `js/afterglow.js` in *this* repo,
  itself a port of *afterglow* by **well0nez**
  (github.com/well0nez/afterglow-web, © 2026 well0nez, **GNU AGPL v3.0+**) —
  the apm-clone-free UAF parameters, the file-ops hijack flow, and the
  sandbox-escape write sequence. In accordance with that license, the
  kernel-stage shellcode in `shellcode_1302.py` is offered under
  **AGPL-3.0-or-later**.
- **13.02 kernel offsets and the kpatch contract** — measured and proven in
  this repo (`js/ps4_offsets.js`, `bin/patches/1302.bin`, the aio chain in
  `js/chain_lapse.js`).
- **HEN payload** — `bin/hen.bin` is ps4-hen `pre-release-main-190`
  (Scene-Collective/ps4-hen), the universal HEN this repo ships.

No other credit is claimed or implied.
