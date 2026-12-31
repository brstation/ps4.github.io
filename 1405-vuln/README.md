# 1405-VULN - PS4 14.05 WebKit exploit host (USER)

## Credits

- **mansoor0x** — original exploit (userland + kernel), `exlpo`. All credit for the original exploit is his.
  - https://github.com/mansoor0x/exlpo
- **SiSTRo** — GoldHEN 2.4b19.3.
- **xiBryan** — fork and fixes.

## Fixes

- **LOGSOCK**: `connect()` to `127.0.0.1:1` (fails immediately, no TCP timeout stall).
- **sigprocmask** (syscall 340) before DCE ioctls on park workers, main and rigs — avoids the `0x50ECE9` NULL deref panic.
- **FIX0 (P14)**: kernel ROP zeroes `fd_ofiles[1]` and `[2]` right after `procAddr` in STAGE14.
- **MOVFD**: moves the fake file from fd3 to a free fd (`dup(3)` + `close(3)` + `dup(logFd)`) and restores fd3 with a valid socket; STAGE14 uses `qFd` (0x81). `dup2` is blocked by PS4 policy (EPERM).
- **USER build**: no logs, beacons or telemetry; no AppCache.
- **Speed (P0–P12)**: native `indexOf` scan, async goldhen preload, early park worker spawn, batched scans/writes/spray/HIMAP, `wireAll` in `rpc_worker.js`, 35 parkRigs cap, enum to `0x212000000`.
- **Clean UI**: steps, state, timer, stopcard and START.

## Usage

1. Open the site and leave only this tab open; close all other tabs.
2. Clear cookies + browser data, press the PS button and reopen the browser to leave it clean.
3. Press the PS button and restart the PS4.
4. After the reboot, open the browser again — it should go straight to the jailbreak page.
5. Click **START**.

If it fails/closes, just clear cookies + browser data and reopen the browser; try at most 3–4 times. If it still does not work, restart the PS4 (reboot).

## Files

| File | Size | MD5 |
|---|---:|---|
| `index.html` | 160,591 B | `a61f0ef8ff45892d22dc0a1ea08bc537` |
| `rpc_worker.js` | 5,636 B | `988b64e2c6d7a0c17e320a6c8ebb2a31` |
| `goldhen.bin` | 326,808 B | `b07dd4ad3bee3da35b1a54be933ee8fd` |
| `f.ttf` | 32,768 B | `652a4dad351ad8b991ac8a342bbf60a4` |

