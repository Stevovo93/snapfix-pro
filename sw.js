// sw.js - the "service worker": a helper that keeps a copy of the app on the phone
// so it still opens with no signal.

const CACHE = "snapfix-pro-v2"; // change the number to force phones to get fresh files

// the files to keep a copy of
const FILES = [
    "./",
    "./index.html",
    "./maintenance.html",
    "./report.html",
    "./styles.css",
    "./shared.js",
    "./app.js",
    "./maintenance.js",
    "./report.js",
    "./manifest.json",
    "./icon-192.png",
    "./icon-512.png"
];

// 1. when the app is first opened: save a copy of every file
self.addEventListener("install", function(event) {
    event.waitUntil(
        caches.open(CACHE).then(function(cache) {
            return cache.addAll(FILES);
        })
    );
    self.skipWaiting(); // start using this new version straight away
});

// 2. throw away copies from older versions
self.addEventListener("activate", function(event) {
    event.waitUntil(
        caches.keys().then(function(names) {
            return Promise.all(names.filter(function(name) {
                return name !== CACHE;
            }).map(function(name) {
                return caches.delete(name);
            }));
        })
    );
});

// 3. every time the app asks for a file:
//    - give the saved copy straight away (fast, works with no signal)
//    - and, if there is signal, quietly fetch the newest version for next time
self.addEventListener("fetch", function(event) {
    if (event.request.method !== "GET") {
        return;
    }
    if (!event.request.url.startsWith(self.location.origin)) {
        return; // other websites (like the label reader download) aren't saved here
    }
    event.respondWith(
        caches.open(CACHE).then(function(cache) {
            return cache.match(event.request, { ignoreSearch: true }).then(function(saved) {
                const fresh = fetch(event.request).then(function(response) {
                    if (response.ok) {
                        cache.put(event.request, response.clone());
                    }
                    return response;
                }).catch(function() {
                    return saved;
                });
                return saved || fresh;
            });
        })
    );
});
