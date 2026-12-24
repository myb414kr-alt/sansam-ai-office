/* Roundtable — Service Worker (오프라인 앱 셸 캐시)
 * 같은 출처(static shell)만 캐시하고, OpenRouter API 같은 외부 요청은 건드리지 않습니다.
 */
/* v1.6.7: 영상(meeting-idle.mp4 / meeting-idle.webm)은 APP_SHELL 프리캐시에서 빼요.
 * 통째 캐시 응답(200)으로는 브라우저의 Range(HTTP 206 Partial Content) 영상 요청을
 * 만족시킬 수 없어 Windows/iOS/Android 브라우저가 재생을 멈추기 때문이에요.
 * 영상·Range 요청은 fetch 핸들러에서 가로채지 않고 브라우저가 네트워크로 직접 받게 둬요. */
var CACHE_NAME = 'roundtable-shell-v1.6.7';
var APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/config.js',
  './js/app.js',
  './assets/scenes/meeting.jpg',
  './assets/scenes/meeting-thinking.jpg',
  './assets/scenes/meeting-talking.jpg',
  './assets/avatars/gpt.jpg',
  './assets/avatars/claude.jpg',
  './assets/avatars/gemini.jpg',
  './assets/avatars/leader.jpg',
  './assets/avatars/user.jpg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-512-maskable.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/favicon-64.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) {
        return cache.addAll(APP_SHELL);
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) {
          return caches.delete(k);
        }));
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') { return; }

  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) { return; }

  /* v1.6.7: Range 요청과 .mp4/.webm(영상)은 캐시보다 먼저 여기서 빠져나가요.
   * respondWith를 호출하지 않으면 브라우저가 네트워크로 직접 요청해 HTTP 206 Range를 처리해요. */
  if (req.headers.get('range') || /\.(mp4|webm)(\?|$)/i.test(url.pathname)) {
    return; /* 브라우저는 네트워크 Range(206) 직접 처리 */
  }

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(function (res) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
          return res;
        })
        .catch(function () {
          return caches.match(req).then(function (hit) {
            return hit || caches.match('./index.html');
          });
        })
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) { return cached; }
      return fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      });
    })
  );
});
