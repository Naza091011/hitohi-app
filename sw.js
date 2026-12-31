/*
 * 圏外でも開けるように、ページの部品を端末に置いておく。予定や記録は、ここでは扱わない。
 * 版と、置いておくファイルの名前は、組み立てるときに scripts/web.py が書き込む。
 */
const APP = 'hitohi-c0e9e55f80b3';
/** 町名と駅名。地方ごとに、使った分だけを置く */
const GEO = 'hitohi-geo-cd2bbb4b46a7';
/** はじめのものは、画面のプログラム */
const FILES = ["app.a2353857c814.js", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];
const PAGE = './';
const HOME = new URL(self.registration.scope).pathname;
/** 同じ github.io に置いたほかのアプリの分も一覧に出てくるので、名前で見分ける */
const isOld = (key) => key.startsWith('hitohi-') && key !== APP && key !== GEO;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // 配信元は10分間の使い回しを許しているので、いまのものを取り直す
      const page = await fetch(PAGE, { cache: 'reload' });
      const text = await page.clone().text();
      // 更新の途中では、前の画面が返ってくることがある。混ざったまま覚えないように、次に開いたときに回す
      if (!page.ok || !text.includes(FILES[0])) throw new Error('まだ更新の途中です');
      const cache = await caches.open(APP);
      await cache.addAll(FILES.map((name) => new Request(name, { cache: 'reload' })));
      await cache.put(PAGE, page);
    })()
  );
});

// 使っている途中で入れかえないように、「開き直す」が押されるか、画面が全部閉じるまで待つ
self.addEventListener('message', (event) => {
  if (event.data === 'now') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter(isOld).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

const kept = (name, request) => caches.open(name).then((cache) => cache.match(request, { ignoreVary: true }));

async function geo(request) {
  const hit = await kept(GEO, request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) await (await caches.open(GEO)).put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(HOME)) return;
  const name = url.pathname.slice(HOME.length);
  if (request.mode === 'navigate') {
    if (name === '' || name === 'index.html') event.respondWith(kept(APP, PAGE).then((hit) => hit ?? fetch(request)));
  } else if (name.startsWith('geo/')) event.respondWith(geo(request));
  else if (FILES.includes(name)) event.respondWith(kept(APP, name).then((hit) => hit ?? fetch(request)));
});

// 休憩の終わりの知らせ。何も出さずに受け取ると、次から届かなくなるので、いつも出す
self.addEventListener('push', (event) => {
  event.waitUntil(self.registration.showNotification('休憩が終わりました', { body: '押すと、勉強を始める画面が開きます', tag: 'hitohi-rest', icon: 'icon-192.png' }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((pages) => {
      const open = pages.find((page) => new URL(page.url).pathname.startsWith(HOME));
      return open ? open.focus() : self.clients.openWindow(HOME);
    })
  );
});
