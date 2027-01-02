// 습관 트래커: 앱 설치와 아침·밤 알림
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) };

/* 이 기기에 로그인된 내 계정으로 오늘 기록만 읽는다. 다른 기기에서 체크한 것도 알 수 있다 */
const session = () => new Promise((ok, no) => {
  const q = indexedDB.open('firebaseLocalStorageDb');
  q.onerror = no;
  q.onupgradeneeded = () => { q.transaction.abort(); no() };
  q.onsuccess = () => {
    try {
      const r = q.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll();
      r.onsuccess = () => { q.result.close(); const u = (r.result || []).map(x => x && x.value).find(v => v && v.uid && v.stsTokenManager); u ? ok(u) : no() };
      r.onerror = no;
    } catch (e) { q.result.close(); no(e) }
  };
});
const plain = v => !v ? null : 'arrayValue' in v ? (v.arrayValue.values || []).map(plain) : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, plain(x)])) : 'integerValue' in v ? +v.integerValue : Object.values(v)[0];
async function left() {
  const u = await session(), stop = AbortSignal.timeout(12000);
  const t = await (await fetch('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(u.apiKey), { method: 'POST', signal: stop, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(u.stsTokenManager.refreshToken) })).json();
  if (!t.id_token) throw 0;
  const k = today(), get = async p => {
    const r = await fetch('https://firestore.googleapis.com/v1/projects/workout-f698b/databases/(default)/documents/ht/' + u.uid + p, { signal: stop, headers: { Authorization: 'Bearer ' + t.id_token } });
    if (r.status === 404) return {}; if (!r.ok) throw 0;
    return plain({ mapValue: await r.json() });
  };
  const [h, d, w] = await Promise.all([get('/d/habits'), get('/d/d-' + k), get('/w/' + k)]);
  if (!Array.isArray(h.list)) throw 0;
  const mark = new Set([...(d.done || []), ...(d.x || [])]), moved = (w.items || []).some(i => i && i.s && i.s.length);
  const on = h.list.filter(x => !x.q && (!x.start || x.start <= k));
  return { all: on.length, rest: on.filter(x => !mark.has(x.id) && !(x.wl && moved)).map(x => x.hide ? x.al || '비밀 습관' : x.name) };
}
/* 아침: 기록할 시간. 새해·새 달·새 주 첫날이면 그 소식을 제목으로. 주는 앱의 월간 화면과 똑같이 월요일부터, 1일이 든 주를 1주로 센다 */
function morning(d) {
  const y = d.getFullYear(), m = d.getMonth() + 1, n = d.getDate(), wd = d.getDay();
  const week = `${m}월 ${Math.ceil((n + (new Date(y, m - 1, 1).getDay() + 6) % 7) / 7)}주`;
  const go = '기록할 시간이에요', day = `${m}월 ${n}일 ${'일월화수목금토'[wd]}요일`;
  if (m === 1 && n === 1) return [`${y}년 새해가 밝았어요`, `${day}. 새해 첫 기록을 남겨 보세요`];
  if (n === 1) return [`${y}년 ${m}월이에요`, `새 달 첫날, ${'일월화수목금토'[wd]}요일. ${go}`];
  if (wd === 1) return [`${week}예요`, `새 주가 시작됐어요. ${go}`];
  return [go, day];
}
const dawn = () => { const [t, body] = morning(new Date()); return self.registration.showNotification(t, { icon: 'icon3-192.png', badge: 'badge.png', tag: 'morning', renotify: true, lang: 'ko', body, data: {} }) };
async function ring(test) {
  let s = null; try { s = await left() } catch (e) {}
  const o = { icon: 'icon3-192.png', badge: 'badge.png', tag: 'evening', renotify: true, lang: 'ko', data: {} };
  if (s && s.all && !s.rest.length) {
    // 다 한 날은 방해하지 않는다: 소리 없이 띄우고 바로 치움
    await self.registration.showNotification('오늘 다 해냈어요', { ...o, renotify: false, silent: !test, body: '장하도다' });
    if (!test) for (const n of await self.registration.getNotifications({ tag: 'evening' })) n.close();
    return;
  }
  if (!s || !s.all) return self.registration.showNotification('오늘 기록 남겼나요?', { ...o, body: '자기 전에 습관을 체크해 주세요' });
  const r = s.rest;
  return self.registration.showNotification(`오늘 ${r.length}개 남았어요`, { ...o, body: r.slice(0, 3).join(', ') + (r.length > 3 ? ` 외 ${r.length - 3}개` : '') });
}
self.addEventListener('push', e => { const h = new Date().getHours(); e.waitUntil(h >= 5 && h < 15 ? dawn() : ring(false)) });
self.addEventListener('message', e => { if (e.data === 'test') e.waitUntil(dawn().then(() => ring(true))) });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const c = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(x => x.url.startsWith(self.registration.scope));
    return c ? c.focus() : self.clients.openWindow('./');
  })());
});
