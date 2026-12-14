// Cài app lên điện thoại và hiện thông báo hết hạn
importScripts('cauhinh.js');

self.addEventListener('fetch', () => {});

// App gửi mã gia đình qua đây để lúc có thông báo còn đọc được danh sách tủ lạnh
self.addEventListener('message', e => {
  if (e.data && e.data.ma !== undefined) e.waitUntil(caches.open('bep').then(c => c.put('ma', new Response(e.data.ma))));
});

self.addEventListener('push', e => e.waitUntil((async () => {
  let chu = 'Mở app để xem tủ lạnh.';
  try {
    const c = await caches.open('bep');
    const r = await c.match('ma');
    const ma = r ? await r.text() : '';
    const j = await (await fetch(API, { method: 'POST', credentials: 'omit', body: JSON.stringify({ ma: ma, ops: [] }) })).json();
    const d = new Date();
    const gioi = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 2);
    const han = gioi.getFullYear() + '-' + String(gioi.getMonth() + 1).padStart(2, '0') + '-' + String(gioi.getDate()).padStart(2, '0');
    const ds = Object.keys(j.db).filter(k => k.startsWith('tl:') && j.db[k].han <= han)
      .map(k => j.db[k]).sort((a, b) => a.han.localeCompare(b.han))
      .map(x => x.ten + ' (' + Number(x.han.slice(8)) + '/' + Number(x.han.slice(5, 7)) + ')');
    chu = ds.length ? ds.join(', ') : 'Hiện không có món nào sắp hết hạn.';
  } catch (loi) {}
  await self.registration.showNotification('🧊 Tủ lạnh nhà mình', { body: chu, icon: 'anh-192.png', badge: 'anh-192.png', tag: 'het-han' });
})()));

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow('./#tulanh'));
});
