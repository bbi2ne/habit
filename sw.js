// 습관 트래커: 홈 화면에 앱처럼 설치할 수 있게 해 줘요
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
