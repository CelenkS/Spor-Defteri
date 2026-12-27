# Spor Defteri

Antrenman, beslenme ve kardiyo takip uygulaması. GitHub Pages üzerinde statik
olarak yayınlanır, veriler Firebase Firestore'da gerçek zamanlı olarak saklanır
(telefonlar arası senkron + çevrimdışı çalışma desteği). Giriş ekranı yoktur;
uygulama açılışta görünmez (anonim) bir Firebase oturumu açar.

Antrenman/Beslenme/Kardiyo/Ana Sayfa'nın yanında bir de **Plan** sekmesi var:
günlük, saat etiketli bir yapılacaklar listesi (tiklenebilir) ve o güne özel
serbest bir not alanı — tarih ileri/geri okuyla gezilebiliyor. Antrenman
sekmesinde set eklenince otomatik 2 dakikalık bir dinlenme sayacı beliriyor,
"Antrenman Başlat" ile o günkü antrenman süresi de ayrıca sayılabiliyor,
egzersiz kartları akordeon şeklinde (sadece üzerinde çalışılan açık kalıyor).
Ana Sayfa'da hızlı su, adım ve uyku girişi için ayrı kartlar var. İçindeki yapay zeka asistanı Plan sekmesindeki
ajanda/not içeriğini de görüyor ve sorulduğunda onlar hakkında cevap
verebiliyor, gerekirse yeni madde/not da ekleyebiliyor.

Ana Sayfa'da artık **Bugünün Görevleri** kartı var: antrenman, kardiyo, adım,
su, uyku ve o güne ait ajanda maddeleri tek bir tiklenebilir listede birleşiyor
(üstte kaç tanesinin tamamlandığı görünüyor). Altında **Bu Hafta Özet** kartı
antrenman günü/hedefi, rutin uyum %'si, bu hafta kırılan rekor sayısı, ortalama
su ve uyku miktarını gösteriyor. Yeni bir **Uyku** kartı (Ayarlar'dan hedef
saat belirlenebiliyor) su/adım kartlarının yanına eklendi. Antrenman
sekmesinde her egzersiz artık geçmiş performansa göre bir **ilerleme önerisi**
(aynı kilo + 1 tekrar fazla), bu oturum ile geçen oturumun **hacim
karşılaştırması** ve o ana kadarki en ağır seti geçtiğinde bir **"Yeni
Rekor!" rozetini** gösteriyor. Antrenman sekmesindeki **Hareket Kütüphanesi**
butonu ön/arka vücut haritası üzerinden bölgeye (göğüs, sırt, bacak vb.)
tıklayarak o bölgenin hareketlerini, geçmiş performanslarını ve "Bugüne Ekle"
kısayolunu gösteren bir pencere açıyor.

**Sakin rutin tasarımı (Aralık 2026):** Uygulama artık yalnızca spor için
değil, günlük rutinler için de kullanılıyor. Görünüm sıcak gri zemin, yumuşak
açık paneller ve siyah hap şeklinde aktif durumlar kullanan sakin bir tasarıma
geçti (yazı tipi Outfit; tema varsayılan olarak sistem ayarını izliyor,
Ayarlar'dan Aydınlık/Karanlık seçilebiliyor). Anime görselleri, seviye/rütbe
kartı ve RPG süslemeleri kaldırıldı; `assets/` klasörü silindi.

**Bugün** sekmesi (eski Ana Sayfa):
- Üstte günün adı, tamamlanma yüzdesi ve kategori başına tamamlanan sayısı;
  yanında her kategorinin doluluk oranını gösteren üst üste "taş" yığını.
- Altında haftanın günleri ilerleme halkalarıyla; bir güne dokununca o günün
  özeti açılıyor, oklarla önceki/sonraki haftaya geçiliyor.
- Her kategori ayrı bir sütun: **Spor** (antrenman, kardiyo, adım, uyku),
  **Beslenme** (kalori, protein, su), kullanıcının **rutin grupları** ve o
  günün **Ajanda** maddeleri. Masaüstünde sütunlar üç yan yana diziliyor.

**Rutinler:** "Rutinleri düzenle" ile spor dışı alışkanlıklar eklenir: ad,
grup (Sabah, Akşam, Kişisel bakım, Ev ve iş veya yeni bir grup), isteğe bağlı
saat ve haftanın hangi günleri. Her gün tiklenenler `days[tarih].routineDone`
içinde, tanımlar `routines` / `routineGroups` alanlarında Firestore'a kaydediliyor.
Silinen rutin veya grup 6 saniye boyunca "Geri al" ile geri getirilebiliyor.

**Dinlenme sayacı artık "bitmiyor":** Bir set kaydettiğinde açılan 2 dakikalık
dinlenme sayacı artık süre dolunca kaybolmuyor — turuncudan kırmızıya dönüp
hafifçe nabız gibi atan bir "fazla mesai" durumuna geçiyor, "Dinlenme süresi
doldu!" yazıyor ve geçen ek süreyi `+dk:sn` olarak saymaya devam ediyor; yeni
bir set eklediğinde veya durdur butonuna bastığında kapanıyor.

## Kurulum (tek seferlik)

1. `firebase-config.js` dosyasını Firebase Console > Proje Ayarları > Web
   uygulaması bölümünden alınan `firebaseConfig` nesnesi ile doldur:

   ```js
   window.firebaseConfig = {
     apiKey: "...",
     authDomain: "...",
     projectId: "...",
     storageBucket: "...",
     messagingSenderId: "...",
     appId: "..."
   };
   ```

2. Firestore'u etkinleştir (production mode) ve Authentication > Sign-in method
   altından **Anonymous**'u aç. Cihazlar arası senkron özelliğinin çalışması için
   aynı yerden **Email/Password**'ü de aç (aşağıdaki "Cihazlar arası senkron"
   bölümüne bak).

3. Firestore > Rules sekmesine bu projedeki `firestore.rules` dosyasının
   içeriğini yapıştır ve yayınla.

4. Repo ayarlarından (Settings > Pages) "Deploy from a branch", `main` /
   `root` seçilerek GitHub Pages açılır. Her `main`'e push otomatik olarak
   siteyi günceller.

5. (Opsiyonel) Yapay zeka asistanı için [console.anthropic.com](https://console.anthropic.com)'dan
   bir API anahtarı al ve `ai-config.js` dosyasına **commit etme** — bunun
   yerine bir GitHub Actions repository secret olarak ekle:

   - Repo > Settings > Secrets and variables > Actions > New repository secret
   - Name: `ANTHROPIC_API_KEY`, Value: anahtarın

   Repo > Settings > Pages > Build and deployment > Source'u **"GitHub
   Actions"** olarak değiştir (artık "Deploy from a branch" değil).
   `.github/workflows/deploy.yml` her `main`'e push'ta bu anahtarı
   `ai-config.js`'in içine yazıp öyle deploy ediyor — yani gerçek anahtar
   hiçbir zaman repoya commit edilmiyor.

   **Neden böyle:** Anahtarı doğrudan `ai-config.js`'e commit edip herkese
   açık repoya push edersek, GitHub'ın secret scanning'i bunu tespit edip
   Anthropic'e bildiriyor ve anahtar otomatik iptal ediliyor (bu bir kere
   başımıza geldi, 401 hatası olarak görünür). Actions secret'i bu döngüyü
   önlüyor. Yine de son kullanıcıya servis edilen sayfanın kaynağında anahtar
   görünür durumda olduğundan, bu linki başkasıyla paylaşma ve Anthropic
   Console'dan bu anahtara bir aylık harcama limiti koy.

## Yapay zeka asistanı

Sağ alttaki sohbet ikonuna dokunarak açılır. İki şey yapabilir:
- Verilerin hakkında soru cevaplar (örn. "bu hafta kaç antrenman yaptım").
- Senin adına veri ekler/değiştirir (örn. "bugünü push günü yap ve chest
  press 4x10 60kg ekle") — bunun için mevcut günlere egzersiz seti, öğün,
  kardiyo, kilo, adım ve vücut ölçüsü (örn. "biceps 38 cm") kaydı eklemek, ve
  bir günün antrenman türünü ayarlamak gibi araçları kullanır. (Fotoğraf
  eklemeyi asistan üzerinden yapamazsın — bunun için Vücut Ölçüleri
  kartındaki "Fotoğraf Kaydet" formunu kullan.)

## Vücut ölçüleri ve fotoğraf

Ana sayfadaki "Vücut Ölçüleri" kartından (veya sağ alttaki yapay zeka asistanından,
örn. "bugün biceps 38 cm") biceps, bel, göğüs, kalça, uyluk, baldır, omuz, boyun,
önkol gibi bölgelere tarihli ölçüm eklenebilir; her bölge için ilk kayıtla son
kayıt otomatik karşılaştırılır (örn. "Biceps ↑ 3"). Aynı yerden tarihli vücut
fotoğrafı da eklenebilir; en eski ve en yeni fotoğraf otomatik yan yana
("İlk" / "Son") gösterilir.

**Önemli — fotoğraf boyutu:** Fotoğraflar cihazda otomatik küçültülüp
sıkıştırılıyor (yaklaşık birkaç on KB) ve doğrudan Firestore belgesinin içine
kaydediliyor (ayrı bir dosya deposu kurulmadı). Firestore'da tek bir belge en
fazla ~1 MB olabiliyor; çok sayıda fotoğraf biriktirirse bir noktadan sonra
kayıtlar başarısız olur ve uygulama sessizce "Bu cihazda" (yalnızca yerel)
moduna düşer. Böyle bir şey fark edersen (üstte sürekli "Bu cihazda" yazması)
Vücut Ölçüleri > Fotoğraf Geçmişi'nden birkaç eski fotoğrafı silmen yeterli.

## Cihazlar arası senkron (telefon + bilgisayar aynı veriyi görsün)

Uygulama açılışta görünmez (anonim) bir Firebase oturumu açar ve bu oturum
**cihaza/tarayıcıya özeldir** — yani telefonda ve bilgisayarda açılan iki anonim
oturum, varsayılan olarak birbirinden habersiz iki ayrı (ve boş) Firestore
belgesi kullanır. Aynı verilere birden fazla cihazdan ulaşmak için anonim
oturumu kalıcı bir e-posta/şifre hesabına bağlamak gerekir:

1. Firebase Console > Authentication > Sign-in method'dan **Email/Password**'ü
   aç (bir kere, kurulum adımı 2'de de belirtildi).
2. Verilerin olduğu cihazda (genelde telefon) Ayarlar > **Cihazlar Arası
   Senkron** bölümünü aç, bir e-posta ve şifre gir, "Hesabı Oluştur ve Bağla"ya
   bas. Bu işlem mevcut verileri taşımaz/silmez — sadece aynı veriye artık bir
   e-posta/şifre ile de erişilebilir hale gelir.
3. Diğer cihazda (örneğin bilgisayar) aynı Ayarlar bölümünden, aynı e-posta ve
   şifre ile "Giriş Yap"a bas. O cihaz artık aynı hesaba/verilere bağlanır.

Her cihazda bu işlemi bir kere yapman yeterli; sonrasında oturum o cihazda
kalıcı olarak açık kalır ve normal gerçek zamanlı senkron devam eder.

## Apple Sağlık'tan otomatik adım/kardiyo çekme (iPhone Kısayollar)

Apple, Sağlık verilerini hiçbir zaman bir web sitesine açmıyor (HealthKit sadece
gerçek bir iPhone uygulamasından erişilebilir); Huawei Health'in gerçek bir API'si
var ama Huawei Developer hesabı açıp onay almayı gerektiriyor — kişisel, tek
kullanıcılı bir site için pratik değil. Bunun yerine uygulama, adresine özel bir
sorgu parametresiyle açılınca sessizce **bugünün** adım sayısını/kardiyosunu
kaydeden bir "içe aktarma" kapısı içeriyor:

```
https://celenks.github.io/Spor-Defteri/?adim=8412
https://celenks.github.io/Spor-Defteri/?kardiyoTip=kosu&kardiyoDk=32&kardiyoKm=5.1&kardiyoKcal=310&kardiyoId=2026-09-27-sabah
```

- `adim`: bugünün toplam adım sayısı (sayı).
- `kardiyoTip`: `yurus`, `kosu`, `bisiklet`, `yuzme`, `ip` veya `diger`.
- `kardiyoDk`: kardiyo süresi (dakika).
- `kardiyoKm`, `kardiyoKcal`: opsiyonel, mesafe (km) ve kalori — verilmezse
  uygulama kaloriyi kendi formülüyle hesaplar (aşağıdaki "Kalori hesabı").
- `kardiyoNabiz`: opsiyonel, antrenmanın ortalama nabzı (bpm). Kalori verilmemişse
  nabıza dayalı Keytel formülü kullanılır.
- `kardiyoId`: aynı antrenmanı iki kez eklememek için benzersiz bir metin (ör.
  antrenmanın başlangıç saati) — aynı `kardiyoId` ile tekrar açarsan kardiyo
  kaydı tekrar eklenmez, sadece adım güncellenir.

Sayfa açılır açılmaz bu değerleri kaydedip adres çubuğundaki parametreleri
temizliyor ve seni doğrudan bugünün Kardiyo ekranına götürüyor.

**Önemli — "hesap" ve "anahtar" parametreleri (PWA kullananlar için şart):**
iOS, uygulamayı Ana Ekran'a ekleyip (PWA) oradan kullanırken ile Kısayol'un
açtığı normal Safari sekmesi için **ayrı bir depolama/anonim oturum**
kullanabiliyor. Bu durumda yukarıdaki basit `?adim=...` linki, verini Safari'nin
kendi (boş) oturumuna yazar ve Ana Ekran'daki uygulamada hiçbir zaman görünmez —
"adım otomatik çekilmiyor" şikayetinin asıl sebebi genelde bu. Bunu kesin olarak
çözmek için linke hesabını tanımlayan iki parametre daha eklenmeli:

```
https://celenks.github.io/Spor-Defteri/?adim=8412&hesap=UID&anahtar=OTURUM_ANAHTARI
```

`UID` ve `OTURUM_ANAHTARI` değerlerini **Ayarlar > Kısayol (Otomasyon)
Bağlantısı** bölümünden kopyalayabilirsin — en alttaki "Örnek tam adres" alanı
zaten `adim=8000` ile hazır bir şablon veriyor, sadece `8000` kısmını Kısayol'daki
adım değişkeniyle değiştirmen yeterli. Bu iki parametre verildiğinde uygulama o
anki tarayıcı oturumunu hiç kullanmıyor; doğrudan Firestore'a, hesabına özel
olarak yazıyor — hangi bağlamda açılırsa açılsın (Safari, PWA, başka bir cihaz)
veri her zaman doğru yere gider. Sayfa da normal arayüz yerine sadece kısa bir
"Kaydedildi ✓" onayı gösterip kapanmaya hazır hale gelir. `hesap`/`anahtar`
olmadan sadece `adim` ile açarsan eski (tarayıcı oturumuna bağlı) yöntem
çalışmaya devam eder — ama PWA kullanıyorsan önerilmez.

**iPhone'da tek dokunuşluk Kısayol kurmak için:**

1. Kısayollar uygulamasını aç → sağ üstten "+" ile yeni bir Kısayol oluştur, adını
   "Spor Defteri Sağlık" gibi bir şey koy.
2. Arama kutusuna "Sağlık" (Health) yaz, adım sayısını (Adımlar/Steps) bugün için
   getiren bir eylem ekle (ör. "Sağlık Örneklerini Bul" / "Find Health Samples" →
   Tür: Adımlar, Başlangıç: Bugün — birden fazla örnek gelirse aralarına bir
   "İstatistik Hesapla" / "Calculate Statistics" → Toplam adımı ekle).
3. "Metin" (Text) eylemiyle şu adresi oluştur (adım sayısı değişkenini uygun yere
   ekleyerek — Ayarlar'daki örnek adresi kopyalayıp üzerine yazman en kolayı):
   `https://celenks.github.io/Spor-Defteri/?adim=` + [adım sayısı] + `&hesap=UID&anahtar=OTURUM_ANAHTARI`
4. "URL'leri Aç" (Open URLs) eylemiyle bu metni aç.
5. (İstersen kardiyo için) "Sağlık Örneklerini Bul" yerine "Antrenmanları Bul" /
   "Find Workouts" → Başlangıç: Bugün ekleyip Süre/Mesafe/Toplam Enerji alanlarını
   al, tür alanına göre birkaç "Eğer" (If) bloğuyla `kardiyoTip`i belirle (Koşu→kosu,
   Yürüyüş→yurus, Bisiklet→bisiklet, Yüzme→yuzme, diğerleri→diger), sonra 3. adımdaki
   metne `&kardiyoTip=...&kardiyoDk=...&kardiyoKm=...&kardiyoKcal=...&kardiyoId=...`
   ekle (kardiyoId için antrenmanın başlangıç tarihini/saatini kullanabilirsin).
6. Kısayolu Ana Ekran'a ekle (Kısayolun paylaş/ayarlar menüsünden "Ana Ekrana Ekle")
   veya Otomasyonlar'dan "her gün saat X'te" otomatik çalışacak şekilde ayarla —
   "Çalıştırmadan Önce Sor" (Ask Before Running) kapalı olmalı, yoksa otomasyon
   bildirim olarak bekler ve sen dokunmazsan hiç çalışmaz.

Tam menü/eylem adları iOS sürümüne göre küçük farklılıklar gösterebilir; takılırsan
ekran görüntüsü at, birlikte ilerleriz. Huawei Health için bu yöntemin bir eşdeğeri
yok — o taraf şimdilik elle giriş ile devam ediyor.

## Yerel geliştirme

`index.html` tek başına açılabilir; `firebase-config.js` boşsa uygulama
sadece bu cihazdaki tarayıcı deposunu (localStorage) kullanarak çalışmaya
devam eder (üstte "Bu cihazda" yazar).

## Hareket sayfaları

Antrenmanda ya da kütüphanede bir hareketin adına dokununca o hareketin sayfası açılır. Sayfada başlangıç ve bitiş pozisyonu arasında GIF gibi dönen hareket çizimi, çalıştırdığı kaslar (ön ve arka vücut haritası), adım adım anlatım, dikkat edilecekler ve o hareketteki geçmişin yer alır. Hareket çizimleri [Everkinetic](https://github.com/everkinetic/data) projesinden alındı (everkinetic.com, Greg Priday; [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)). `exercises/` klasöründeki SVG dosyaları aynı lisansla paylaşılır; `-0` başlangıç, `-1` bitiş pozisyonudur. Anlatımlar `exercise-guide.js` dosyasındadır. Kas haritası çizimleri [react-native-body-highlighter](https://github.com/HichamELBSI/react-native-body-highlighter) projesinden alındı (MIT lisansı, © 2022 ELABBASSI Hicham) ve `body-map.js` dosyasındadır.

## Egzersizler ve hareket değiştirme

Antrenman sekmesindeki **Egzersizler** düğmesi 267 hareketlik kataloğu açar. Hareketler Göğüs, Sırt, Omuz, Kol, Bacak ve Karın olarak ayrılmıştır; alt kas grubuna ve ekipmana göre süzülebilir ya da aranabilir. Her hareketin çizimi, Türkçe anlatımı, çalıştırdığı kaslar ve ipuçları vardır.

Programdaki bir hareketin yanındaki **Değiştir** düğmesi, makine doluysa ya da bozuksa aynı kası çalıştıran alternatifleri listeler. Ekipmana göre süzüp birini seçince o gün programdaki hareketin yerine o yapılır; plan değişmez.

Katalog `exercise-catalog.js` dosyasındadır. Çizimler ve özgün İngilizce metinler Everkinetic'ten (CC BY-SA 4.0) alındı; Türkçe çeviri ve sınıflandırma bu projede yapıldı ve aynı lisansla paylaşılır.

## 3D hareketler

Hareket sayfasında hareket canlı bir 3D model üzerinde oynar: kadın ya da erkek model, parmakla döndürme ve yakınlaştırma, hız (0,25×, 0,5×, 1×), tek bir kası renklendirme ve doğru form ile sık yapılan hataları (kırmızı/yeşil bölgeyle) karşılaştırma. Çizimi olan hareketlerde "3D / Çizim" düğmesiyle eski çizime geçilebilir. 680 hareketin hepsi kullanılabilir: 133'ü mevcut katalogdaki hareketlerle eşleştirildi (143 katalog kaydına ve elle yazılmış rehberdeki adlara 3D görünüm eklendi), 547'si yeni kayıt olarak eklendi (Türkçe ad, grup, ekipman, seviye, kaslar, adımlar ve ipuçlarıyla). Yeni hareketlerin id'si `tf-` ile başlar; eski id ve adlar değişmedi.

- `tf3d/data/`: hareket dosyaları (klipler, vücutlar, deriler, aletler, katalog), yaklaşık 300 MB. Önceden indirilmez; açılan hareketin dosyaları service worker'da ayrı bir önbellekte tutulur (en fazla 160 dosya, en eski kullanılan silinir).
- `tf3d/player.js`: TalktoFit web oynatıcısı + three.js, tek ES modülü. Sadece 3D'li bir hareket sayfası açılınca yüklenir. Yeniden üretmek için (repo kökünden, Node 18+ ve internet gerekir): `sh tools/tf3d/build-player.sh`. Oynatıcının kaynağı `tools/tf3d/player/` içindedir.
- `exercise-catalog-tf3d.js`: katalog eklemeleri, üretilen dosya. Türkçe adlar `tools/tf3d/names-tr.txt` (eşleşenler `=id`), hata çevirileri `tools/tf3d/mistakes-tr.mjs`, adım kalıpları `tools/tf3d/patterns-tr.mjs` içindedir. Yeniden üretmek için: `node tools/tf3d/build-catalog.mjs`.
- `tf3d-ui.js`: hareket sayfasındaki 3D görünüm ve kontroller.

3D hareketler, oynatıcı ve vücut modelleri [TalktoFit 3D Exercises](https://github.com/cihataykas/talktofit-3d-exercises) projesinden alındı (v2.0.0, MIT lisansı, © 2026 Mustafa Cihat Aykaş; lisans metni `tf3d/LICENSE`). Spor aletleri ve sehpalar (`tf3d/data/equipment/gym-*`) [gym3d](https://github.com/devteamdrew/gym3d) projesinden gelir (MIT lisansı, © 2026 devteamdrew; lisans metni `tf3d/data/equipment/gym3d-LICENSE.txt`). three.js MIT lisanslıdır. TalktoFit adı ve logosu lisansa dahil değildir. Kas renkleri yaklaşık değerlerdir, tıbbi tavsiye değildir.

## Beslenme ve besin veritabanı

`food-db.js` içinde 689 besin var: çiğ ve pişmiş haller ayrı (et, tavuk, balık, süt ürünleri, tahıl, baklagil, sebze, meyve, yağ ve kuruyemiş, tatlı, içecek), ev yemekleri ve dışarıda yenen yemekler (pizza, döner, lahmacun, kebaplar, fast food). Değerler 100 g (içecekte 100 ml) başınadır ve USDA FoodData Central ile TürKomp'taki tipik değerlere dayanır. Ev ve restoran yemekleri ortalama tariflerden hesaplanmıştır, gerçek porsiyona göre değişebilir. Karbonhidrat etiketlerdeki gibi lifsiz değerdir.

Yemek eklerken:
- **Ara:** besini bul, gram ya da porsiyon seç, makrolar anında hesaplanır.
- **Tarif:** malzemeleri yapıştır ("500 gr tavuk göğsü", "2 yemek kaşığı zeytinyağı", "1,5 su bardağı pirinç"). Her satır eşleşir ve listeden değiştirilebilir. Kaç porsiyon çıktığını ve kaçını yediğini gir; tarif kaydedilebilir.
- **Dışarıda:** "3 dilim karışık pizza ve 1 kutu kola" gibi yaz. Önce veritabanındaki ortalamalarla hesaplanır, bulunamazsa ve asistan kuruluysa yapay zeka tahmini yapılır (tahmini diye işaretlenir).

## Kalori hesabı (kardiyo ve adım)

Hesap `kalori.js` dosyasında; testleri `node --test tools/kalori/*.test.mjs`.

- **MET değerleri:** 2024 Adult Compendium of Physical Activities (Herrmann ve ark.
  2024; kodlar 2011 güncellemesiyle aynı). Yürüyüş, koşu, bisiklet ve yüzmede mesafe
  ile süre girilirse hız hesaplanır ve MET hız tablosundan, iki komşu değer arasında
  doğrusal ara değerle seçilir. Mesafe yoksa ya da tür hıza bağlı değilse seçilen efor
  (Hafif / Orta / Zorlu) kullanılır. Eliptik hafif/zorlu, HIIT orta ve "Diğer"
  seviyeleri Kompendiyumda ayrı kod olmadığı için komşu değerlerden türetildi. Tablo
  değerleri resmi sitedeki (pacompendium.com) güncel tabloyla karşılaştırılmalıdır.
- **Kişiye göre düzeltme:** METdüz = MET × 3,5 / DMR. DMR (ml/kg/dk) orijinal
  Harris-Benedict denkleminden (yaş, boy, kilo, cinsiyet; 1 L O2 = 5 kcal) hesaplanır.
  Bu bilgilerden biri eksikse standart MET kullanılır, kilo yoksa 75 kg varsayılır.
- **Toplam (brüt)** = METdüz × kg × saat. **Aktif (net)** = (METdüz − 1) × kg × saat.
  Uygulamada gösterilen ve "Yakılan"a eklenen değer **aktif** kaloridir. Günlük
  hedefler dinlenme metabolizmasını zaten içerir, Apple Sağlık'ın "aktif enerji"si de
  nettir. Brüt değer "Nasıl hesaplandı?" açıklamasında gösterilir.
- **Nabız:** Ortalama nabız (60–230) girilirse Keytel ve ark. (2005) formülüyle brüt
  kalori bulunur, dinlenme payı düşülür.
- **Adım:** Adım uzunluğu boyun %41,5'i (kadınlarda %41,3'ü). Aktif kalori =
  0,5 kcal × kg × km (ACSM yürüme denkleminin net maliyeti).
- **Çift sayım kuralı:** Yürüyüş, koşu, merdiven, futbol ve basketbol kayıtlarının
  tahmini adımları o günün adımından düşülür. Mesafeli yürüyüşte bu, mesafe / adım
  uzunluğu; diğerlerinde dakika başına adım × süre ile bulunur. Kalan adımlar için
  kalori hesaplanır, böylece aynı yürüyüş hem kayıtta hem adımda sayılmaz.
- **Geçmiş kayıtlar:** Kaydedilmiş kardiyo kalorileri yeniden yazılmaz. Yeni kayıtlar
  `kcalBasis: 'net'` ile saklanır. Saatten gelen kalori `kcalBasis: 'watch'` ile
  olduğu gibi tutulur. Adım kalorisi saklanmaz, her zaman güncel formülle gösterilir.

## Kardiyo animasyonları

`cardio/` klasöründeki çizimler (`<tür>.webp`, küçük resim `<tür>-k.webp`) ve 4 sn'lik
döngü videolar (`<tür>.mp4`, sessiz H.264) bu uygulama için **Higgsfield** ile üretilmiş
özgün içeriklerdir. Önce her tür için bir çizim, sonra o çizimden video üretildi;
başlangıç ve bitiş karesi aynı çizim olduğu için kesintisiz döner. Gerçek kişi, marka ya
da logo içermez. Toplam boyut yaklaşık 1,3 MB. Videolar yalnızca kart ekrandayken
yüklenir. "Hareketi azalt" açıksa yalnızca sabit çizim gösterilir.

