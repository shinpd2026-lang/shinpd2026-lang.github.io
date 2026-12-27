/* 시니파툼 v1.3 PWA Service Worker — play.html 전용 (sini-fatum/play.html)
   - 껍데기(play.html·manifest·아이콘)만 캐시: 오프라인에서도 앱 껍데기가 뜬다.
   - API(Cloudflare Worker · Gemini) / 결제(PortOne) / 외부 CDN 요청은 건드리지 않는다(네트워크 우선).
   - play.html 외의 페이지(index.html · app.html — PG 심사용)는 절대 가로채지 않는다. */
'use strict';

var CACHE = 'sini-fatum-play-v1.3.0';
var SCOPE_PATH = (function () {
  try { return new URL('./', self.location.href).pathname.replace(/\/$/, ''); } catch (e) { return '/sini-fatum'; }
})();
var CORE = [
  './play.html',
  './manifest-play.json',
  './icon-play-192.png',
  './icon-play-512.png',
  './icon-play-maskable-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(CORE); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k.indexOf('sini-fatum-play-') === 0 && k !== CACHE;
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isPlayNav(url) {
  return url.pathname === '/sini-fatum/play.html' || url.pathname.slice(-10) === '/play.html';
}
function isCoreAsset(url) {
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.indexOf(SCOPE_PATH + '/') !== 0) return false;
  var name = url.pathname.slice(SCOPE_PATH.length + 1);
  return name === 'play.html' || name === 'manifest-play.json' ||
    name === 'icon-play-192.png' || name === 'icon-play-512.png' || name === 'icon-play-maskable-512.png';
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;                       /* 결제·AI POST → 네트워크 그대로 */
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;       /* Worker API · PortOne CDN 등 외부 → 그대로 통과 */

  /* 1) play.html 내비게이션: 네트워크 우선 → 실패(오프라인) 시 캐시된 껍데기 */
  if (req.mode === 'navigate') {
    if (!isPlayNav(url)) return;                          /* index.html · app.html 등은 가로채지 않음 */
    e.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put('./play.html', copy); });
        }
        return res;
      }).catch(function () {
        return caches.match('./play.html');
      })
    );
    return;
  }

  /* 2) 같은 출처의 껍데기 정적 파일(manifest·아이콘): 캐시 우선, 없으면 네트워크 */
  if (isCoreAsset(url)) {
    e.respondWith(
      caches.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put(req, copy); });
          }
          return res;
        });
      })
    );
  }
});
