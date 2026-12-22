/* sw.js - web cache (Cache Storage) for the FW 14.04 static page.
 *
 * Registered from index.html only on https (GitHub Pages). It precaches
 * every file the console runs, so after the first visit the page and the
 * whole chain load from the console/browser cache instead of the network.
 *
 * The cache version below is rewritten by tools/bump-cache.mjs from the
 * sha256 of every cached file: change any file, run the script (CI does it
 * on every deploy), and old caches are replaced on the next visit.
 *
 * Virtual routes (/jb, /jbstat, /cmd, /result, /t) are answered in-page by
 * host.js and never reach the network, so they are not handled here.
 */
"use strict";

var VERSION = "fw1404-efd7eaf111bd"; // @bump-version
var CACHE = VERSION;

var ASSETS = [
  "./",
  "./index.html",
  "./h.html",
  "./host.js",
  "./chain_afunix.js",
  "./core.js",
  "./mem.js",
  "./int64.js",
  "./ps4_offsets.js",
  "./rpc_worker.js",
  "./payload.bin",
  "./patches/1404patch.bin",
  "./patches/goldhen_1404.bin",
  "./stages/01_fire_bh.js",
  "./stages/02_hen_def.js",
  "./fw14_patch_kexec_1404.js"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(ASSETS.map(function (url) {
        /* cache: "reload" bypasses the HTTP cache so a version bump really
           re-downloads the files it names */
        return fetch(new Request(url, { cache: "reload" })).then(function (res) {
          if (!res || !res.ok) {
            throw new Error("precache failed: " + url + " (" + (res ? res.status : "no response") + ")");
          }
          return cache.put(url, res);
        });
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.indexOf("fw1404-") === 0 && key !== CACHE) return caches.delete(key);
        return null;
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  /* Navigations: network first (so a fresh deploy shows up at once), fall
     back to the cached page when offline or slow. */
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) {
            cache.put("./index.html", copy);
          });
        }
        return res;
      }).catch(function () {
        return caches.match("./index.html").then(function (hit) {
          return hit || caches.match("./");
        });
      })
    );
    return;
  }

  /* Everything else: cache first, ignoring cache-busting query strings
     (core.js?v=10, ps4_offsets.js?v=..., rpc_worker.js?v=..., etc.). */
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok && res.type === "basic") {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) {
            cache.put(req, copy);
          });
        }
        return res;
      });
    })
  );
});
