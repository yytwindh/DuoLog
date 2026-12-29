// DuoLog 서비스 워커 — 아이폰 홈 화면 웹앱 웹 푸시 수신용
// 푸시 수신 → 알림 표시 + 앱 아이콘 뱃지 개수, 알림 탭 → 해당 항목으로 이동

const BADGE_CACHE = 'duolog-badge';
const BADGE_KEY = 'https://duolog.local/badge-count';

async function bumpBadge() {
  try {
    let count = 0;
    const cache = await caches.open(BADGE_CACHE);
    const hit = await cache.match(BADGE_KEY);
    if (hit) count = parseInt(await hit.text(), 10) || 0;
    count += 1;
    await cache.put(BADGE_KEY, new Response(String(count)));
    if (self.navigator && self.navigator.setAppBadge) {
      await self.navigator.setAppBadge(count);
    }
  } catch (e) { /* 뱃지 미지원 기기에서는 조용히 넘어간다 */ }
}

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }
  const title = data.title || 'DuoLog';
  const options = {
    body: data.body || '새 댓글이 달렸어요',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: 'duolog-comment-' + (data.id || 'x') + '-' + (data.ts || Date.now()),
    data: { kind: data.kind || null, id: data.id || null, type: data.type || 'comment', body: data.body || '', author: data.author || '', ts: data.ts || 0 },
  };
  event.waitUntil(Promise.all([
    self.registration.showNotification(title, options),
    bumpBadge(),
  ]));
});

self.addEventListener('notificationclick', (event) => {
  // 알림은 눌러도 알림창에 남긴다 (2026-12-29 동호 요청)
  const d = event.notification.data || {};
  const targetUrl = './index.html?pushKind=' + encodeURIComponent(d.kind || '')
    + '&pushId=' + encodeURIComponent(d.id || '')
    + '&pushType=' + encodeURIComponent(d.type || 'comment')
    + '&pushBody=' + encodeURIComponent(d.body || '')
    + '&pushAuthor=' + encodeURIComponent(d.author || '')
    + '&pushTs=' + encodeURIComponent(d.ts || 0);
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      if ('focus' in client) {
        client.postMessage({ type: 'duolog-push-nav', kind: d.kind, id: d.id, notifType: d.type, preview: { author: d.author, text: d.body, ts: d.ts } });
        return client.focus();
      }
    }
    if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
  })());
});
