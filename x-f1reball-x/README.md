# PS4 Host (9.00 - 14.05)

Static WebKit jailbreak host for **PS4 9.00 - 14.05** loading **GoldHEN v2.4b19** (9.00 - 14.04) and **GoldHEN v2.4b19.3** (14.05), with offline AppCache support.

## Live Host

https://x-f1reball-x.github.io/ps4-jb/

1. Power on the console (not Rest Mode).
2. Open the link above in the PS4 browser.
3. Press **Start** and wait for GoldHEN to load.

After the first load, files are cached offline automatically.

**14.05 offline tip:** Caching the main page alone is not enough. Press **Start** once while online so the 14.05 page caches too, then exit and turn off internet. Offline runs finish in 7-9 seconds (online takes 83 seconds).

## PS4 Pro

**PS4 Pro on firmware 14.04 is currently not supported.**

On PS4 Pro 14.04 the jailbreak gets through the WebKit (userland) stage, but then stops in Stage 1 (`host/js/stages/01_fire_bh.js`), which plans the DMEM memory layout for the kernel exploit. The planner needs one candidate (`q`) that has both the free prime blocks and a free gate block it requires. On the tested PS4 Pro the free DMEM blocks and the free gate region fall into different `q` ranges that never overlap, including after the extended Pro fallback and the multi-slab search, so no valid plan exists for this memory map.

When that happens, Stage 1 halts safely at its DMEM checks ("NOTHING fired, no pool opened") instead of running an unverified exploit path, and GoldHEN is not loaded. A full cold boot and disconnecting USB drives did not change the memory map. The optional manual DMEM release (`pro_dmem_manual=1`) is experimental and has not been tested. PS4 Pro support on 14.04 is still under investigation.

On 9.00 - 14.02, PS4 Pro uses a different exploit path: the Wobkot chain with the Afterglow kernel exploit (`host/src/`), which does not use the 14.04 DMEM planner. This path is not affected by the DMEM issue above and has been tested on PS4 Pro.

## Credits

- **ufm42** - Wobkot (9.00 - 14.02)
- **SaudiDos** - 14.04 exploit
- **Mansour (mansoor0x)** - 14.04 kernel work & 14.05 exploit
- **THE GAMING MASTER (gm13j)** - 14.05 host files
- **SiSTR0 / GoldHEN team** - GoldHEN
- **X-F1REBALL-X** - host & UI

## License

AGPL-3.0. See `LICENSE`. For consoles you own.
