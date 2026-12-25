/**
 * sw.js — Service Worker Network-First (Asix Lingkungan Warga / ASX-LRT)
 * - Strategi Network-First untuk aset domain sendiri agar update Vercel langsung tampil.
 * - DILARANG men-cache request ke script.google.com & script.googleusercontent.com.
 */

const CACHE_NAME = 'asx-lrt-cache-v1';
const CORE_ASSETS = [
  '/',
  '/index.html',
  '/styles.css',
  '/app-core.js',
  '/app-public.js',
  '/app-iuran.js',
  '/app-admin.js',
  '/manifest.json'
];
const OPTIONAL_ASSETS = [
  '/logo-asix.png',
  '/icon-192.png',
  '/icon-512.png'
];

self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      // Cache aset inti; aset ikon opsional di-cache toleran agar install tidak gagal
      return cache.addAll(CORE_ASSETS).catch(function() {
        return Promise.all(
          CORE_ASSETS.map(function(url) {
            return cache.add(url).catch(function() {});
          })
        );
      }).then(function() {
        return Promise.all(
          OPTIONAL_ASSETS.map(function(url) {
            return cache.add(url).catch(function() {});
          })
        );
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys
          .filter(function(key) { return key !== CACHE_NAME; })
          .map(function(key) { return caches.delete(key); })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', function(event) {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // WAJIB: Bypass total Google Apps Script API agar data Sheets selalu real-time
  const host = url.hostname.toLowerCase();
  if (
    host === 'script.google.com' ||
    host.endsWith('.script.google.com') ||
    host === 'script.googleusercontent.com' ||
    host.endsWith('.googleusercontent.com')
  ) {
    return;
  }

  // Hanya tangani request origin sendiri dengan Network-First
  if (url.origin !== self.location.origin) {
    return;
  }

  // Jangan simpan querystring ?api=... ke dalam cache HTML agar URL koneksi tidak nyangkut
  const cacheKey = url.pathname === '/' ? '/index.html' : url.pathname;

  event.respondWith(
    fetch(req)
      .then(function(networkRes) {
        if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then(function(cache) {
            cache.put(cacheKey, clone).catch(function() {});
          });
        }
        return networkRes;
      })
      .catch(function() {
        return caches.match(cacheKey).then(function(cachedRes) {
          if (cachedRes) return cachedRes;
          if (req.mode === 'navigate') {
            return caches.match('/index.html');
          }
          return new Response('Offline', { status: 503, statusText: 'Offline' });
        });
      })
  );
});
