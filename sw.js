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
/* 같은 말만 나오면 지겨우니 날마다 다른 한마디 */
const pick = a => a[Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5) % a.length];
const AM = ['붓을 드시오, 하루가 시작됐소', '어제보다 한 칸만 더 나아가시오', '작은 것 하나부터 해치우시오', '오늘도 도장 찍으러 가십시다', '천 리 길도 한 걸음부터라 하였소', '이불 밖으로 나온 것만도 장하오', '오늘 한 획이 내일의 그대를 만드오', '완벽하지 않아도 좋으니 시작하시오'];
const PM = ['달이 뜬 김에 마저 끝내십시다', '주무시기 전에 도장 하나 더', '하나만 더 하면 꿀잠이오', '등불 꺼지기 전에 서두르시오', '오늘을 빈칸으로 두지 마시오'];
const bar = (n, all) => all <= 12 ? '●'.repeat(n) + '○'.repeat(all - n) + `  ${n}/${all}` : `${n}/${all}`;
const base = (kind, tag) => ({ icon: 'icon3-192.png', badge: 'badge.png', image: `n-${kind}.jpg`, tag, renotify: true, lang: 'ko', vibrate: [90, 60, 90, 60, 220], actions: [{ action: 'go', title: '기록하러 가기' }], data: {} });

/* 아침: 기록할 시간. 새해·새 달·새 주 첫날이면 그 소식을 제목으로. 주는 앱의 월간 화면과 똑같이 월요일부터, 1일이 든 주를 1주로 센다 */
function morning(d) {
  const y = d.getFullYear(), m = d.getMonth() + 1, n = d.getDate(), wd = d.getDay();
  const week = `${m}월 ${Math.ceil((n + (new Date(y, m - 1, 1).getDay() + 6) % 7) / 7)}주`, day = `${m}월 ${n}일 ${'일월화수목금토'[wd]}요일`;
  if (m === 1 && n === 1) return ['year', `🎊 ${y}년 새해가 밝았소`, `${day}\n새해 첫 도장을 찍으러 가십시다`];
  if (n === 1) return ['month', `🌕 ${y}년 ${m}월이오`, `${day}, 새 달 첫날\n기록할 시간이오. 새 마음으로 시작하시오`];
  if (wd === 1) return ['week', `🧭 ${week}가 밝았소`, `${day}, 새 주의 첫날\n기록할 시간이오. ${pick(AM)}`];
  return ['morning', '☀️ 기록할 시간이오', `${day}\n${pick(AM)}`];
}
const dawn = () => { const [kind, t, body] = morning(new Date()); return self.registration.showNotification(t, { ...base(kind, 'morning'), body }) };
async function ring(test) {
  let s = null; try { s = await left() } catch (e) {}
  const o = base('night', 'evening');
  if (s && s.all && !s.rest.length) {
    // 다 한 날은 방해하지 않는다: 소리 없이 띄우고 바로 치움
    const q = { ...base('done', 'evening'), body: `${bar(s.all, s.all)}\n장하도다, 푹 쉬시오` };
    if (!test) { q.renotify = false; q.silent = true; delete q.vibrate }
    await self.registration.showNotification('🏮 오늘 다 해냈소', q);
    if (!test) for (const n of await self.registration.getNotifications({ tag: 'evening' })) n.close();
    return;
  }
  if (!s || !s.all) return self.registration.showNotification('🌙 오늘 기록은 남기셨소?', { ...o, body: pick(PM) });
  const r = s.rest;
  return self.registration.showNotification(`🌙 아직 ${r.length}개 남았소`, { ...o, body: `${bar(s.all - r.length, s.all)}\n${r.slice(0, 3).join(', ')}${r.length > 3 ? ` 외 ${r.length - 3}개` : ''}\n${pick(PM)}` });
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
