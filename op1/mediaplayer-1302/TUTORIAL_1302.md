# TUTORIAL — testing the media-player method on PS4 13.02

Follow the stages **in order**. Each stage is a complete test on its own and
tells you something definite. Stop at any stage whose outcome table says stop.

You need:
- your PS4 on firmware **13.02**
- a USB stick formatted **FAT32**
- a PC with **Python 3**, on the **same network** as the console
- about 15 minutes

---

## STAGE 0 — does the 13.02 Media Player have the bug at all?

**No PC, no IP address, no setup — the two test files are already generated
in this folder.**

1. Copy `test_stage0_control.mkv` and `test_stage0_crashprobe.mkv` to the
   **root** of the USB stick.
2. Plug the USB into the console, open **Media Player**.
3. Play **`test_stage0_control.mkv`** first.
4. Then play **`test_stage0_crashprobe.mkv`**.

| Result | Meaning | What to do |
|---|---|---|
| Control plays/does nothing, **crashprobe crashes or closes Media Player** | **The out-of-bounds bug exists in the 13.02 Media Player** | Go to STAGE 1 |
| Control plays/does nothing, crashprobe also behaves normally | No bug through this route on 13.02 — the media-player door is closed on your firmware | **Stop.** That is the definitive answer to your question |
| Control file ALSO crashes | Something is wrong with the stick/format, not the exploit | Reformat FAT32, recopy, retry |

(If you want to regenerate the stage-0 files yourself: `python3 gen_mkv_1302.py stage0`.)

---

## STAGE 1 — can the Media Player be made to execute code?

This is the real "is my console reachable through the media player" test.
The MKV's shellcode simply connects to your PC and reports — no kernel, no
files, nothing persistent.

1. Find your PC's LAN IP (Windows: `ipconfig`, Linux: `ip addr`, macOS:
   `ifconfig`) — something like `192.168.1.50`.
2. Generate the test file (in this folder):
   ```
   python3 gen_mkv_1302.py diag --ip 192.168.1.50
   ```
   (use YOUR PC's IP, and accept the Windows firewall prompt for port 9091
   if it appears — the console connects TO your PC, so inbound TCP 9091 must
   be allowed.)
3. Start the listener on your PC and leave it running:
   ```
   python3 listener_1302.py --port 9091
   ```
4. Copy `test_stage1_diag.mkv` to the root of the USB stick, plug in, play it
   in Media Player.

| Listener output | Meaning | What to do |
|---|---|---|
| `*** STAGE 1 HIT ***` with `MP132` report | **The 13.02 Media Player executed our code.** Your console IS reachable through the media player | Go to STAGE 2 |
| Nothing connects (file "plays" or crashes) | The hijack didn't land — likely the heap spray base guess (0x100000000) is wrong on 13.02 | Run the sweep (below) |
| Nothing, and stage 0 crashed | The bug exists but the gadget-free dispatch doesn't fire on 13.02 | Tell us — we need the original gadget chain with real 13.02 becore.elf offsets |

### The sweep (only if the plain diag got no callback)

```
python3 gen_mkv_1302.py sweep --ip 192.168.1.50 --count 32
python3 listener_1302.py --port 9091
```
This writes 32 MKVs into `sweep_diag/`, each trying a different heap spray
base. Copy them to the USB **one at a time**, play each, watch the listener.
When it prints a HIT line, the file name contains the winning base — use that
value in all later commands as `--base 0x...`.

---

## STAGE 2 — how far does a media-player jailbreak get? (EXPERIMENT)

**This stage executes kernel code that has never run on 13.02.** Worst case:
the console kernel-panics and reboots — recoverable by a normal power cycle,
nothing is written to flash/NVRAM. Run it only if Stage 1 gave you a HIT.

1. Copy these to the root of the USB stick:
   - `bin/hen.bin` from this repo → USB root, named `hen.bin`
   - `bin/patches/1302.bin` from this repo → USB root, named `kpatch.bin`
2. Generate the experiment file:
   ```
   python3 gen_mkv_1302.py final --ip 192.168.1.50
   ```
   (add `--base 0x...` if the sweep found a different winning base)
3. Start the listener (`python3 listener_1302.py`), copy
   `test_stage2_final.mkv` to the USB root, play it.

The listener prints one line per step. Whatever the LAST line is, that is
the answer:

| Last line | Meaning |
|---|---|
| `S1: workbuf ok` | Code execution works; setup for kernel stage ran |
| `S2b: kpatch.bin loaded from usb` | The 13.02 kpatch blob was read from the stick |
| `S4e: trigger fired, survived` | The kernel trigger ran without crashing |
| `S5: no ring0 magic - uaf did not fire` | **The afterglow UAF bug is NOT in the 13.02 kernel** — media player gives you code execution but not a kernel entry through this bug |
| `S5: RING0 MAGIC SEEN - kernel code exec!` | **KERNEL CODE EXECUTION through the media player on 13.02** — the big one |
| `S6: uid 0 - jailbreak landed` | **Full jailbreak through the media player** |
| `S8: hen returned - check the console screen` + HEN appears on screen | **A complete media-player jailbreak on your 13.02 console** |
| Console crashes/reboots at any line | That line is where it breaks — send us the line |

If nothing at all appears, the file didn't trigger — go back and re-check
Stage 1.

---

## What to send back

The listener output is the whole experiment. Copy the lines (or a photo of
the screen) and bring them back here — whatever line 13.02 stops on, we will
know exactly what your console can and cannot do through the media player,
and we can iterate on the next step from real data instead of guesses.

## Troubleshooting

- **Listener shows nothing ever, PC firewall** — allow inbound TCP 9091, or
  temporarily disable the PC firewall to test.
- **"connection refused"** — the listener must be running BEFORE you play the
  file.
- **Console can't see the PC** — both must be on the same LAN/subnet; guest
  Wi-Fi networks often isolate clients from each other.
- **Media Player doesn't show the file** — the stick must be FAT32 with the
  files in the ROOT (not in a folder), and the file must end in `.mkv`.
- **Want to verify the kit itself** — run `python3 verify_shellcode.py` and
  `python3 verify_mkv.py test_stage0_*.mkv` in this folder.
