const CACHE_NAME = 'krikbuzz-live-v2';
const STATIC_ASSETS = [
  '/',
  '/matches',
  '/live',
  '/chat',
  '/play',
  '/predictions',
  '/leaderboard',
  '/ask',
  '/auth/login',
  '/auth/signup',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Never cache auth/mutations/WebSocket upgrades
  if (url.pathname.includes('/api/auth') || url.pathname.startsWith('/ws')) return;

  // Network-first for API scorecards, marking fallback cache explicitly as stale
  if (url.pathname.startsWith('/api/matches')) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) {
            const headers = new Headers(cached.headers);
            headers.set('x-krikbuzz-stale', 'true');
            return new Response(await cached.blob(), {
              status: cached.status,
              statusText: 'Offline Stale Snapshot',
              headers,
            });
          }
          return new Response(JSON.stringify({ error: 'Offline and no cached scorecard' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          });
        }),
    );
    return;
  }

  // Network-first with static fallback for pages
  event.respondWith(
    fetch(request).catch(async () => (await caches.match(request)) || (await caches.match('/'))),
  );
});
