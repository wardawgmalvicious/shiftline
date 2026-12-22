'use strict';
// The web app's service worker, copied to dist/sw.js by build.js, which
// fills VERSION, a hash of the sources the web build is made from, and
// FONT_CSS, the Google Fonts stylesheet the page links to. It caches the
// page, the manifest and the icons, and the fonts, so the installed app
// starts with the network off. The page is one self-contained file, so a
// new version takes over at once and a page already open keeps running.
// Navigation is cache first, so the launch that fetches a new version
// still shows the cached page, and the next launch shows the new one.
var VERSION = '__VERSION__';
var FONT_CSS = '__FONT_CSS__';
var CACHE = 'shiftline-' + VERSION;
var SHELL = ['./', 'privacy.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];
var FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

// The fonts are best effort: a font host that is down must not keep the
// page itself out of the cache. The fetch handler caches them on a later
// visit instead.
function cacheFonts(cache) {
  return fetch(FONT_CSS).then(function (res) {
    if (!res.ok) throw new Error('font stylesheet: HTTP ' + res.status);
    return res.clone().text().then(function (css) {
      var files = css.match(/https:\/\/fonts\.gstatic\.com\/[^)'"\s]+/g) || [];
      return Promise.all([cache.put(FONT_CSS, res)].concat(files.map(function (f) { return cache.add(f); })));
    });
  }).catch(function () {});
}

// Past the HTTP cache: GitHub Pages lets a copy stay fresh for 10 minutes,
// and a deploy inside them would cache the old page under the new name.
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (cache) {
    var fresh = SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); });
    return cache.addAll(fresh).then(function () { return cacheFonts(cache); });
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('shiftline-') === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// Cache first: a navigation in scope gets the privacy policy at its own
// address and the game at any other, from the cache, so both open offline,
// and each font comes from the cache, caching any it lacks.
// The stylesheet's response varies by request headers a cached copy cannot
// match, so the font hosts match by URL alone. The page asks for the
// stylesheet without CORS, whose opaque answer reads as not ok, so a font
// request goes out with CORS, which both hosts answer.
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (req.mode === 'navigate' && url.origin === location.origin) {
    var page = /\/privacy\.html$/.test(url.pathname) ? 'privacy.html' : './';
    e.respondWith(caches.match(page).then(function (hit) { return hit || fetch(req); }));
    return;
  }
  var font = FONT_HOSTS.indexOf(url.hostname) !== -1;
  if (url.origin !== location.origin && !font) return;
  e.respondWith(caches.match(req, { ignoreVary: font }).then(function (hit) {
    if (hit) return hit;
    return fetch(font ? new Request(req.url, { mode: 'cors', credentials: 'omit' }) : req).then(function (res) {
      if (!font || !res.ok) return res;
      var copy = res.clone();
      return caches.open(CACHE).then(function (cache) { return cache.put(req, copy); }).then(function () { return res; });
    });
  }));
});
