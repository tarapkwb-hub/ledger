/* Service Worker: ทำให้แอปเปิดได้แม้ไม่มีอินเทอร์เน็ต
   เมื่ออัปเดตไฟล์แอป ให้เปลี่ยนเลข VERSION ทุกครั้ง */
const VERSION = 'ledger-v5.0.0';
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];
const CDN = ['https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js'];
const RUNTIME = VERSION + '-rt';

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(SHELL);
    const rt = await caches.open(RUNTIME);
    for (const u of CDN){ try { await rt.add(new Request(u, {mode:'cors'})); } catch(err){} }
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION && k !== RUNTIME) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // ไม่แคชการเรียกข้อมูลจาก Google Apps Script
  if (/script\.google(usercontent)?\.com$/.test(url.hostname)) return;

  // หน้าแอป: ลองเน็ตก่อน (ได้เวอร์ชันใหม่) ถ้าช้า/ไม่มีเน็ตใช้ตัวที่เก็บไว้
  if (req.mode === 'navigate'){
    e.respondWith((async () => {
      const cache = await caches.open(VERSION);
      try {
        const net = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3500))]);
        if (net && net.ok) cache.put('./index.html', net.clone());
        return net;
      } catch(err){
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })());
    return;
  }

  // ไฟล์ในแอป: ใช้ของในเครื่องก่อน
  if (url.origin === location.origin){
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => {
      if (res.ok){ const cp = res.clone(); caches.open(VERSION).then(c => c.put(req, cp)); }
      return res;
    })));
    return;
  }

  // ฟอนต์/ไลบรารีกราฟจากภายนอก: ใช้ของในเครื่อง แล้วอัปเดตเบื้องหลัง
  if (/(cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(url.hostname)){
    e.respondWith((async () => {
      const cache = await caches.open(RUNTIME);
      const hit = await cache.match(req);
      const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; }).catch(() => null);
      return hit || (await net) || Response.error();
    })());
  }
});
