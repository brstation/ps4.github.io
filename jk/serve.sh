#!/bin/sh
# Serve this folder to the console.
#
#   ./serve.sh                     # port 8000
#   GHOSTHASH_PORT=8080 ./serve.sh
#
# Two things this has to get right, and a plain `python3 -m http.server`
# gets one of them wrong:
#
#   * revalidation on code. The console's browser holds on to modules, and a
#     corrected file would otherwise never arrive. That matters most for the
#     payloads: a cached .bin would keep running after you swapped it, and an
#     unpatched ps4-hen freezes the console. Images are cached outright, since
#     a stale picture harms nobody.
#   * text/javascript for .js, so the ES modules load as modules, and
#     text/cache-manifest for .appcache, or the offline cache never fills.
#
# Settings the pages remember (the payload choice, autostart) live in the
# browser's localStorage and are unaffected by any of this.
#
# Nothing else. There is no command channel and no auto-run endpoint: the
# pages are plain static files, and the run starts from a link on index.html.

set -eu

cd "$(dirname "$0")"
PORT="${GHOSTHASH_PORT:-8000}"

exec python3 - "$PORT" <<'PY'
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".css": "text/css",
        ".bin": "application/octet-stream",
        # Without this the manifest arrives as a download and the browser
        # ignores it, so the offline cache never fills.
        ".appcache": "text/cache-manifest",
    }

    CACHEABLE = (".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico")

    def end_headers(self):
        p = self.path.split("?")[0].lower()
        if p.endswith(".bin"):
            # Do not retain firmware payloads or patchsets in the HTTP cache.
            self.send_header("Cache-Control", "no-store")
        elif p.endswith(self.CACHEABLE):
            self.send_header("Cache-Control", "public, max-age=604800")
        else:
            # Keep code revalidated; exploit resources are not prefetched.
            self.send_header("Cache-Control", "no-cache, must-revalidate")
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))


port = int(sys.argv[1])
server = ThreadingHTTPServer(("0.0.0.0", port), partial(Handler, directory="."))
print("GhostHash on http://0.0.0.0:%d/  (ctrl-c to stop)" % port, flush=True)
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
PY
