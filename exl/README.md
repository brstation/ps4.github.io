# MANSOOR0X PS4 Launcher · Firmware 14.05

## Payload selector
The launcher UI offers GoldHEN and nexHEN. Select one before pressing Start. The existing exploit flow is retained and its payload fetch reads the selected local binary:
- GoldHEN: `goldhen.bin` (original project file)
- nexHEN: `nexhen.bin` (provided `nexHEN-PS4.bin`, renamed for the launcher)

## Offline cache
1. Host every file in this folder on the same HTTPS/static site.
2. Ensure `.appcache` is served as `text/cache-manifest`.
3. Open `cache.html` on the PS4 browser while online and wait for the success/already-up-to-date message.
4. Open `index.html`, choose the payload and press Start.
5. Test offline after the cache has completed.

## Important compatibility note
The selector chooses which binary the existing launcher fetches; it does not prove that both payloads are compatible with this exploit or firmware. Confirm nexHEN's required firmware, payload format, and exploit integration before using it on a console. The original exploit implementation and GoldHEN file are retained; the added nexHEN binary is not a verified drop-in replacement.

Application Cache is legacy browser technology and only works where the PS4 browser supports it. Offline caching does not guarantee exploit success.
