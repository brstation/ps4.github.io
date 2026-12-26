# PS4 14.05 WebKit host (fork)

**Discord (help / chat / updates): https://discord.gg/vQj4yzU266**

Fork of [mansoor0x/exlpo](https://github.com/mansoor0x/exlpo).
All exploit code and the original page are by **mansoor0x** (X: [@ZeroMan_1](https://x.com/ZeroMan_1)).
The GoldHEN payload (`goldhen.bin`) is by **SiSTRo** (GoldHEN 2.4b19.2).
All credit for the 14.05 chain goes to them.

## Only change in this fork: LOGSOCK blocking connect (speed fix)

In `index.html`, right after `X1408S-PARKS`, the page opens a socket and calls a
blocking `connect()` to the hardcoded address `192.168.0.111:1992`:

```js
// before (upstream)
RW.write8(SADDR+2n,0x07); RW.write8(SADDR+3n,0xc8);              // port 1992
RW.write8(SADDR+4n,192); RW.write8(SADDR+5n,168); RW.write8(SADDR+6n,0); RW.write8(SADDR+7n,111); // 192.168.0.111
```

On any network where that address does not answer, the `connect()` waits for the
TCP timeout (minutes). That stalls the chain right after `X1408S-PARKS`, so the
GoldHEN activation takes minutes instead of seconds.

Fix (now): point it to a closed loopback port, so `connect()` fails immediately
with `ECONNREFUSED` and the chain keeps going with no wait:

```js
RW.write8(SADDR+2n,0x00); RW.write8(SADDR+3n,0x01);              // port 1
RW.write8(SADDR+4n,127); RW.write8(SADDR+5n,0); RW.write8(SADDR+6n,0); RW.write8(SADDR+7n,1); // 127.0.0.1
```

The return value of that `connect()` is not used; the chain later uses fd 3.
Result: GoldHEN loads much faster (`PARKS -> LOGSOCK -> SETUP -> PREFILL` with no delay).

Tested on PS4 14.05.

## f.ttf

Upstream repository does not include `f.ttf` (it 404s on the original GitHub Pages).
A copy from the distributed site is added here so the page works when self-hosted.
If you are the author and want it removed, open an issue.
