/* Service Worker: ทำให้แอปเปิดได้แม้ไม่มีอินเทอร์เน็ต · อัปเดตไฟล์แอปแล้วให้เปลี่ยน VERSION ทุกครั้ง */
const VERSION = 'ledger-v7.4.1';
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];
const CDN = ['https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js'];
const RUNTIME = VERSION + '-rt';
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    for (const u of SHELL){ try { const r = await fetch(new Request(u, {cache:'reload'})); if (r.ok) await c.put(u, r); } catch(err){} }
    const rt = await caches.open(RUNTIME);
    for (const u of CDN){ try { await rt.add(new Request(u, {mode:'cors'})); } catch(err){} }
    self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    // เก็บหน้าแอปจากเวอร์ชันก่อนไว้ใช้สำรอง ถ้าเวอร์ชันนี้ยังโหลดไม่ได้
    const cur = await caches.open(VERSION);
    if (!(await cur.match('./index.html'))){
      for (const k of await caches.keys()){ if (k === VERSION || k.endsWith('-rt')) continue; const old = await (await caches.open(k)).match('./index.html'); if (old){ await cur.put('./index.html', old); break; } }
    }
    for (const k of await caches.keys()) if (k !== VERSION && k !== RUNTIME) await caches.delete(k);
    await self.clients.claim();
  })());
});
async function cachedPage(){
  const cache = await caches.open(VERSION);
  return (await cache.match('./index.html')) || (await cache.match('./')) || null;
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (/script\.google(usercontent)?\.com$/.test(url.hostname)) return;
  if (req.mode === 'navigate'){
    e.respondWith((async () => {
      const cache = await caches.open(VERSION);
      try {
        const net = await Promise.race([fetch(req, {cache:'no-store'}), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))]);
        if (net && net.ok){ cache.put('./index.html', net.clone()); return net; }
        // GitHub ตอบ 404/5xx ชั่วคราว (เช่น ระหว่างอัปเดตไฟล์) → ใช้หน้าแอปที่เก็บไว้แทน
        return (await cachedPage()) || net;
      } catch(err){ return (await cachedPage()) || Response.error(); }
    })());
    return;
  }
  if (url.origin === location.origin){
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { if (res.ok){ const cp = res.clone(); caches.open(VERSION).then(c => c.put(req, cp)); } return res; })));
    return;
  }
  if (/(cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(url.hostname)){
    e.respondWith((async () => {
      const cache = await caches.open(RUNTIME);
      const hit = await cache.match(req);
      const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; }).catch(() => null);
      return hit || (await net) || Response.error();
    })());
  }
});
