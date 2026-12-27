// Spor Defteri - service worker (basit çevrimdışı önbellek)
// v2: aynı origin dosyalar için "önce ağ, olmazsa önbellek" (network-first) —
// böylece her deploy sonrası site her zaman en güncel halini gösterir,
// sadece internet yokken önbellekteki son bilinen haline düşer.
var CACHE_NAME = 'spor-defteri-v73';
// 3D hareket dosyaları (tf3d/data, ~300 MB) önceden indirilmez. Açılan hareketlerin dosyaları
// ayrı bir önbellekte tutulur (önce önbellek, dosyalar değişmez); en eski kullanılanlar silinir.
var TF3D_CACHE = 'spor-defteri-tf3d-v2';
var TF3D_MAX_FILES = 160;
// 3D hareketlerin küçük resimleri (tf3d/thumbs, ~1360 küçük webp) de önceden indirilmez; görüldükçe
// kendi önbelleklerinde tutulur (önce önbellek). Resimler yeniden üretilirse bu ad değiştirilir.
var THUMB_CACHE = 'spor-defteri-tf3d-thumbs-v1';
var APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './exercise-guide.js',
  './body-map.js',
  './body-real.js',
  './real-glass.js',
  './real.css',
  './assets/real/body-front.webp',
  './assets/real/body-back.webp',
  './assets/real/protein-bowl-1x.webp',
  './assets/real/moon-1x.webp',
  './assets/real/sneaker-1x.webp',
  './exercise-catalog.js',
  './exercise-catalog-tf3d.js',
  './tf3d-ui.js',
  './food-db.js',
  './recipe-engine.js',
  './kalori.js',
  './cardio-anim.js',
  './saat-inbox.js',
  './saglik-import.js',
  './enerji.js',
  './enerji.css',
  './pano.js',
  './spor-widget.js',
  './mutfak-core.js',
  './takviye-core.js',
  './mutfak-ui.js',
  './mutfak.css',
  './fonts/barlow-condensed-600.woff2',
  './fonts/barlow-condensed-700.woff2',
  './fonts/outfit-latin.woff2',
  './fonts/outfit-latin-ext.woff2'
];

self.addEventListener('install', function(event){
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache){
      return cache.addAll(APP_SHELL);
    }).then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function(event){
  event.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.filter(function(k){ return k !== CACHE_NAME && k !== TF3D_CACHE && k !== THUMB_CACHE; }).map(function(k){ return caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function(event){
  var req = event.request;
  if (req.method !== 'GET') return; // Firestore/Auth/AI çağrılarına dokunma

  var url = new URL(req.url);
  var sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin) return; // başka origin'ler (fontlar, Firebase, Anthropic) doğrudan ağdan

  // Kardiyo döngü videoları: tarayıcıya bırak (Safari video için Range/206 ister; SW üzerinden verilirse oynatmaz)
  if (/\/cardio\/[^/]+\.mp4$/i.test(url.pathname)) return;

  if (url.pathname.indexOf('/tf3d/data/') >= 0){
    event.respondWith(tf3dFile(req));
    return;
  }
  if (url.pathname.indexOf('/tf3d/thumbs/') >= 0){
    event.respondWith(thumbFile(req));
    return;
  }

  // Tarayıcının HTTP önbelleğini atla: GitHub Pages dosyaları 10 dk önbellekte tutuyor,
  // bu yüzden yeni sürüm hemen gelmiyordu. Her istek sunucuya sorulur (304 ise hızlı döner).
  event.respondWith(
    fetch(req.url, { cache:'no-cache', credentials:'same-origin' }).then(function(res){
      if (res && res.ok){
        var copy = res.clone();
        caches.open(CACHE_NAME).then(function(cache){ cache.put(req, copy); });
      }
      return res;
    }).catch(function(){
      return caches.match(req);
    })
  );
});

// 3D dosyası: önbellekte varsa oradan (ve "son kullanılan" olarak sona taşı), yoksa ağdan al ve sakla.
function tf3dFile(req){
  return caches.open(TF3D_CACHE).then(function(cache){
    return cache.match(req).then(function(hit){
      if (hit){
        var copy = hit.clone();
        cache.delete(req).then(function(){ return cache.put(req, copy); });
        return hit;
      }
      return fetch(req).then(function(res){
        if (res && res.ok && res.status === 200){
          var copy = res.clone();
          cache.put(req, copy).then(function(){ return trimTf3d(cache); });
        }
        return res;
      });
    });
  });
}
// Küçük resim: önbellekte varsa oradan, yoksa ağdan al ve sakla.
function thumbFile(req){
  return caches.open(THUMB_CACHE).then(function(cache){
    return cache.match(req).then(function(hit){
      if (hit) return hit;
      return fetch(req).then(function(res){
        if (res && res.ok && res.status === 200) cache.put(req, res.clone());
        return res;
      });
    });
  });
}
function trimTf3d(cache){
  return cache.keys().then(function(keys){
    var extra = keys.length - TF3D_MAX_FILES;
    if (extra <= 0) return;
    return Promise.all(keys.slice(0, extra).map(function(k){ return cache.delete(k); }));
  });
}
