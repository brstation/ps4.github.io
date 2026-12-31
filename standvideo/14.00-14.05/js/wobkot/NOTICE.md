# Wobkot — third-party exploit chain (js/wobkot/)

`js/wobkot/src/*.js` is **wobkot**, KAR0218's unified PlayStation 4 exploit,
vendored **unchanged** from
**https://github.com/KAR0218/KAR0218.github.io/tree/main/wobkot**
(`wobkot/src/`). It replaces two of this host's chains with one faster,
self-contained build:

- **9.00–9.60** — was psfree+lapse (`js/chain_psfree.js` +
  `js/psfree/bundle.js`, WebKitty's two-stage psfree WebKit + lapse kernel
  pair). Now wobkot's single afterglow build.
- **14.00–14.02** — was afterglow (`js/afterglow.js`, well0nez's apm UAF
  kernel stage borrowing this host's WebKit primitive). Now wobkot's
  self-contained build, which carries its own userland ARW+ROP, its own
  apm-UAF kernel stage, its own jailbreak and its own payload launch.

## Why it is faster

wobkot does not borrow the host's WebKit primitive. It establishes its own
addrof/fakeobj ARW and ROP, discovers its own syscall table, and drives the
apm use-after-free kernel stage at realtime priority in one pass — no
hand-off, no second heap groom, no patch-set fetch on the critical path.

## Files

Vendored verbatim from upstream (no logic changes):

- `src/misc.js` — `version` parser, `BInt`, typed-array/DataView extensions.
- `src/userland.js` — `fn`, `mem`, `arw` (addrof/fakeobj ARW), `rop`,
  `Stack`/`Frame`/`NativeFunction`/`Struct`, `userland_main()`.
- `src/kernel.js` — `KernelView` (kread/kwrite), `pin_to_core`,
  `set_rtprio`, pipe helpers, `find_all_proc`, `jailbreak`, `kernel_main()`.
- `src/ps4/impl.js` — per-firmware offset table (`impl` proxy), syscall
  discovery, `make_pipe`, `exploit()` (loads afterglow for ≤14.02),
  `post_jailbreak` (kexec shellcode), `load_bin` (payload launch).
- `src/ps4/afterglow.js` — the apm clone UAF → kernel ARW stage.

NOT vendored (not reachable from the 9.00–14.02 path): `src/thread.js` and
`src/worker.js` — those back wobkot's separate `lapse` exploit (10.01–12.02),
which this host does not use. The afterglow path does ARW on the main thread.

## Host glue

`js/wobkot/chain_wobkot.js` is this host's orchestrator, **not** part of
upstream wobkot. It installs the three globals wobkot's classic scripts
reach for (`logger`, `load_script`, `load_file`), hooks `logger` to this
host's `#out`/`#state` log view, injects `misc.js` then a classic runner
that calls `version.init()` → `userland_main()` → `kernel_main()`, and
reports the verdict. `load_file` remaps wobkot's `src/ps4/payload.bin`
read to this repo's payload, honouring `?payload` (goldhen →
`bin/goldhen.bin`, hen → `bin/hen.bin`).

`js/jb.js` hands off to `chain_wobkot.js` for 9.00–9.60 and 14.00–14.02
**before** it establishes its own WebKit primitive, because `core.js`
permits exactly one primitive per page and two heap grooms must never run
against one process. 7.00–8.52 stay on the legacy psfree chain — wobkot
has no offset table below 9.00.

## Payload

wobkot's upstream `src/ps4/payload.bin` is **GoldHEN v2.4b19.2**, byte for
byte identical to this repo's `bin/goldhen.bin` (verified with `cmp`). It is
not vendored separately; `load_file` loads `bin/goldhen.bin` (or
`bin/hen.bin` for `?payload=hen`, ps4-hen r190) through wobkot's own
`load_bin` pthread path.

## License

Upstream wobkot (KAR0218, "Designed by Karo Sharifi") does **not** declare
an explicit license in its repository; the vendored `src/*.js` files are
carried unchanged as-is. The host glue in `chain_wobkot.js` and the
`js/jb.js` hand-off are this repository's own code. GoldHEN is by SiSTRo
and the GoldHEN team; ps4-hen is by its authors; both are redistributed
here as every public PS4 host does, see `bin/` and `js/NOTICE-1405.md`.
