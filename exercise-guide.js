// Hareket rehberi: her hareketin görselleri, Türkçe anlatımı ve çalıştırdığı kaslar.
// Görseller: free-exercise-db (github.com/yuhonas/free-exercise-db), Unlicense (kamu malı).
// "similar: true" olanlarda görsel, makinedeki hareketin en yakın karşılığını gösterir.
// regions: vücut haritasındaki bölgeler (Göğüs, Sırt, Omuz, Arka Omuz, Biceps, Triceps,
// Bacak, Baldır, Karın, Trapez). p = birincil, s = ikincil.
window.EXERCISE_GUIDE = {
  'Chest Press Machine': {
    img: 'leverage-chest-press', equipment: 'Makine', level: 'Başlangıç',
    primary: ['Göğüs'], secondary: ['Ön omuz', 'Triceps'],
    regions: { 'Göğüs':'p', 'Omuz':'s', 'Triceps':'s' },
    steps: [
      'Koltuğu, tutamaklar göğsünün orta hizasına gelecek şekilde ayarla.',
      'Sırtını ve kalçanı pedden ayırmadan otur, kürek kemiklerini hafifçe geriye ve aşağı çek.',
      'Nefes vererek tutamakları ileri it; dirsekleri tam kilitlemeden dur.',
      'Nefes alarak ağırlığı kontrollü şekilde geri getir, göğüste hafif bir gerilme hisset.'
    ],
    tips: [
      'Omuzlarını kulaklarına doğru kaldırma; göğüs yerine omuz çalışır.',
      'Dirsekler gövdeyle yaklaşık 45 derece açı yapsın, tam yana açılmasın.'
    ]
  },
  'Incline Chest Press Machine': {
    img: 'leverage-incline-chest-press', equipment: 'Makine', level: 'Başlangıç',
    primary: ['Üst göğüs'], secondary: ['Ön omuz', 'Triceps'],
    regions: { 'Göğüs':'p', 'Omuz':'s', 'Triceps':'s' },
    steps: [
      'Koltuğu, tutamaklar köprücük kemiğinin biraz altına gelecek şekilde ayarla.',
      'Sırtını pede yasla, göğsünü hafifçe yukarı kaldır.',
      'Tutamakları yukarı ve ileri doğru it, üst göğsü sıkarak bitir.',
      'Yavaşça geri gel, ağırlık yığınına çarpmadan yeni tekrara başla.'
    ],
    tips: [
      'Bel boşluğunu aşırı açıp kalçayı pedden kaldırma.',
      'Hareketin alt kısmını kısaltma; tam açıklık üst göğsü daha iyi çalıştırır.'
    ]
  },
  'Pec Deck': {
    img: 'butterfly', equipment: 'Makine', level: 'Başlangıç',
    primary: ['Göğüs'], secondary: ['Ön omuz'],
    regions: { 'Göğüs':'p', 'Omuz':'s' },
    steps: [
      'Koltuğu, kolların omuz hizasında olacak şekilde ayarla.',
      'Dirseklerin hafif bükük kalsın, ön kollarını pedlere ya da tutamaklara yerleştir.',
      'Kollarını önde birleştir, göğsü bir saniye sık.',
      'Kollarını kontrollü açarak göğüste gerilmeyi hisset ve tekrarla.'
    ],
    tips: [
      'Kolları çok geriye açma; omuz eklemini zorlar.',
      'Hareketi ellerle itmek yerine dirseklerle "sarılır gibi" düşün.'
    ]
  },
  'Machine Shoulder Press': {
    img: 'machine-shoulder-military-press', equipment: 'Makine', level: 'Başlangıç',
    primary: ['Omuz'], secondary: ['Triceps', 'Üst göğüs'],
    regions: { 'Omuz':'p', 'Triceps':'s', 'Göğüs':'s' },
    steps: [
      'Koltuğu, tutamaklar omuz hizasında olacak şekilde ayarla.',
      'Sırtını pede tam yasla, karnını hafifçe sık.',
      'Tutamakları başının üstüne doğru it, dirsekleri kilitlemeden dur.',
      'Ağırlığı omuz hizasına kadar yavaşça indir.'
    ],
    tips: [
      'Belini pedden ayırıp geriye yaslanma.',
      'İnişte ağırlığı bırakma; en az iki saniyede indir.'
    ]
  },
  'Lateral Raise Machine': {
    img: 'cable-seated-lateral-raise', similar: true, equipment: 'Makine / kablo', level: 'Başlangıç',
    primary: ['Yan omuz'], secondary: ['Trapez', 'Orta sırt'],
    regions: { 'Omuz':'p', 'Trapez':'s' },
    steps: [
      'Koltuğu, omuz eklemin makinenin dönme noktasıyla aynı hizada olacak şekilde ayarla.',
      'Kollarını pedlerin içine yerleştir, gövdeni dik tut.',
      'Kollarını yanlara doğru omuz hizasına kadar kaldır.',
      'Bir saniye bekle ve kontrollü şekilde indir.'
    ],
    tips: [
      'Omuz hizasının üstüne çıkma; iş trapeze kayar.',
      'Ağırlığı savurmak yerine hafif seçip yavaş çalış.'
    ]
  },
  'Rope Pushdown': {
    img: 'triceps-pushdown-rope-attachment', equipment: 'Kablo', level: 'Başlangıç',
    primary: ['Triceps'], secondary: [],
    regions: { 'Triceps':'p' },
    steps: [
      'Halatı yüksek makaraya tak, iki ucunu avuçların birbirine bakacak şekilde tut.',
      'Dirseklerini gövdenin yanına sabitle, hafifçe öne eğil.',
      'Halatı aşağı it, en altta uçları hafifçe dışa aç.',
      'Dirsekleri yerinden oynatmadan yavaşça yukarı bırak.'
    ],
    tips: [
      'Dirsekler ileri geri hareket ederse ağırlık fazladır.',
      'Omuzlarla ve gövdeyle yüklenme; sadece ön kol hareket etmeli.'
    ]
  },
  'Overhead Rope Extension': {
    img: 'cable-rope-overhead-triceps-extension', equipment: 'Kablo', level: 'Orta',
    primary: ['Triceps (uzun baş)'], secondary: [],
    regions: { 'Triceps':'p' },
    steps: [
      'Halatı alçak ya da orta makaraya tak, makineye arkanı dönerek tut.',
      'Bir ayağını öne al, halatı başının arkasında tut; dirsekler yukarıyı göstersin.',
      'Kollarını başının üstüne doğru uzat, tricepsi sık.',
      'Dirsekleri sabit tutarak halatı yavaşça başının arkasına indir.'
    ],
    tips: [
      'Dirsekler yana açılmasın, kulaklarına yakın kalsın.',
      'Belini aşırı kavislendirme; karnını sıkı tut.'
    ]
  },
  'Lat Pulldown': {
    img: 'wide-grip-lat-pulldown', equipment: 'Kablo', level: 'Başlangıç',
    primary: ['Kanat (latissimus)'], secondary: ['Biceps', 'Orta sırt', 'Arka omuz'],
    regions: { 'Sırt':'p', 'Biceps':'s', 'Arka Omuz':'s' },
    steps: [
      'Diz pedini bacakların sabit kalacak şekilde ayarla.',
      'Barı omuz genişliğinden biraz geniş tut, göğsünü hafifçe kaldır.',
      'Dirseklerini aşağı ve geriye çekerek barı üst göğsüne indir.',
      'Kolların tam uzanana kadar barı kontrollü şekilde yukarı bırak.'
    ],
    tips: [
      'Barı ensenin arkasına çekme.',
      'Gövdeyi geriye savurarak çekmek yerine dirseklerle çekmeyi düşün.'
    ]
  },
  'Seated Cable Row': {
    img: 'seated-cable-rows', equipment: 'Kablo', level: 'Başlangıç',
    primary: ['Orta sırt'], secondary: ['Kanat', 'Biceps', 'Arka omuz'],
    regions: { 'Sırt':'p', 'Biceps':'s', 'Arka Omuz':'s' },
    steps: [
      'Ayaklarını platforma koy, dizlerin hafif bükük olsun.',
      'Tutamağı tut, sırtın dik ve göğsün açık olacak şekilde otur.',
      'Tutamağı karnına doğru çek, kürek kemiklerini birbirine yaklaştır.',
      'Kollarını uzatarak ağırlığı yavaşça geri bırak, sırtın dik kalsın.'
    ],
    tips: [
      'Her tekrarda gövdeyi öne arkaya sallama.',
      'Omuzları kulaklara doğru kaldırma; aşağıda tut.'
    ]
  },
  'Chest Supported Row Machine': {
    img: 'lying-t-bar-row', similar: true, equipment: 'Makine', level: 'Orta',
    primary: ['Orta sırt'], secondary: ['Kanat', 'Biceps', 'Arka omuz'],
    regions: { 'Sırt':'p', 'Biceps':'s', 'Arka Omuz':'s' },
    steps: [
      'Göğsünü pede yasla, tutamaklara kolların tam uzanmış şekilde uzan.',
      'Göğsünü pedden ayırmadan dirseklerini geriye çek.',
      'En üstte kürek kemiklerini sık ve bir saniye bekle.',
      'Ağırlığı kontrollü şekilde indir.'
    ],
    tips: [
      'Göğüs pedden kalkıyorsa ağırlık fazladır.',
      'Bileklerle değil, dirseklerle çekmeyi düşün.'
    ]
  },
  'Reverse Pec Deck': {
    img: 'reverse-machine-flyes', equipment: 'Makine', level: 'Başlangıç',
    primary: ['Arka omuz'], secondary: ['Orta sırt', 'Trapez'],
    regions: { 'Arka Omuz':'p', 'Sırt':'s', 'Trapez':'s' },
    steps: [
      'Makineye yüzün pede dönük oturacak şekilde geç, tutamaklar omuz hizasında olsun.',
      'Kolların hafif bükük şekilde tutamakları kavra.',
      'Kollarını yanlara ve geriye doğru aç.',
      'Kontrollü şekilde başlangıç noktasına dön.'
    ],
    tips: [
      'Kürek kemiklerini fazla sıkıştırırsan iş sırta kayar; hedef arka omuz.',
      'Hafif ağırlıkla yüksek tekrar bu harekette daha iyi çalışır.'
    ]
  },
  'Machine Shrug': {
    img: 'leverage-shrug', equipment: 'Makine', level: 'Başlangıç',
    primary: ['Trapez'], secondary: ['Ön kol'],
    regions: { 'Trapez':'p' },
    steps: [
      'Tutamakları kolların yanlarda uzanmış şekilde tut.',
      'Omuzlarını kulaklarına doğru dik yukarı kaldır.',
      'En üstte bir saniye bekle.',
      'Omuzlarını yavaşça aşağı indir.'
    ],
    tips: [
      'Omuzları döndürme; sadece yukarı ve aşağı.',
      'Kolları bükme, ağırlığı omuzlarla kaldır.'
    ]
  },
  'Machine Preacher Curl': {
    img: 'machine-preacher-curls', equipment: 'Makine', level: 'Başlangıç',
    primary: ['Biceps'], secondary: ['Ön kol'],
    regions: { 'Biceps':'p' },
    steps: [
      'Koltuğu, kolların arkası pede tam oturacak şekilde ayarla.',
      'Tutamakları avuçlar yukarı bakacak şekilde tut.',
      'Ağırlığı omuzlarına doğru kıvır, bicepsi sık.',
      'Kolların neredeyse uzanana kadar yavaşça indir.'
    ],
    tips: [
      'En altta kolu tamamen kilitleme; dirsek eklemini korur.',
      'Kolların arkası pedden kalkmasın.'
    ]
  },
  'Rope Hammer Curl': {
    img: 'cable-hammer-curls-rope-attachment', equipment: 'Kablo', level: 'Başlangıç',
    primary: ['Biceps', 'Brakiyalis'], secondary: ['Ön kol'],
    regions: { 'Biceps':'p' },
    steps: [
      'Halatı alçak makaraya tak, avuçların birbirine bakacak şekilde tut.',
      'Dirseklerini gövdenin yanına sabitle.',
      'Halatı omuzlarına doğru kıvır.',
      'Yavaşça indir, dirsekleri yerinde tut.'
    ],
    tips: [
      'Gövdeni geriye savurma.',
      'Bileklerini düz tut, kırma.'
    ]
  },
  'Cable Curl': {
    img: 'standing-biceps-cable-curl', equipment: 'Kablo', level: 'Başlangıç',
    primary: ['Biceps'], secondary: ['Ön kol'],
    regions: { 'Biceps':'p' },
    steps: [
      'Düz barı alçak makaraya tak, avuçlar yukarı bakacak şekilde tut.',
      'Dik dur, dirseklerin gövdenin yanında olsun.',
      'Barı omuzlarına doğru kıvır, en üstte bicepsi sık.',
      'Kontrollü şekilde indir.'
    ],
    tips: [
      'Dirsekler öne kaçarsa omuz devreye girer.',
      'Kablo sürekli gergin kalsın; en altta ağırlığı bırakma.'
    ]
  },
  'Leg Press': {
    img: 'leg-press', equipment: 'Makine', level: 'Başlangıç',
    primary: ['Ön bacak (quadriceps)'], secondary: ['Kalça', 'Arka bacak', 'Baldır'],
    regions: { 'Bacak':'p', 'Baldır':'s' },
    steps: [
      'Sırtını ve kalçanı pede yasla, ayaklarını platforma omuz genişliğinde koy.',
      'Güvenlik kollarını aç, platformu dizler hafif bükük kalacak şekilde it.',
      'Dizlerini bükerek platformu dizler yaklaşık 90 dereceye gelene kadar indir.',
      'Topuklardan iterek platformu yukarı kaldır.'
    ],
    tips: [
      'En üstte dizleri kilitleme.',
      'Kalçan pedden kalkıyorsa çok derine iniyorsun; açıklığı kısalt.'
    ]
  },
  'Smith Machine Squat': {
    img: 'smith-machine-squat', equipment: 'Smith makinesi', level: 'Orta',
    primary: ['Ön bacak (quadriceps)'], secondary: ['Kalça', 'Arka bacak', 'Bel', 'Baldır'],
    regions: { 'Bacak':'p', 'Baldır':'s', 'Sırt':'s' },
    steps: [
      'Barı üst sırtına yerleştir, ayaklarını omuz genişliğinde ve biraz önde tut.',
      'Barı kilitten çıkar, göğsün dik ve karnın sıkı olsun.',
      'Kalçanı geriye ve aşağı göndererek uyluklar yere paralel olana kadar çök.',
      'Topuklardan iterek kalk.'
    ],
    tips: [
      'Dizler ayak uçlarıyla aynı yöne baksın, içe çökmesin.',
      'Belin yuvarlanmadan inebildiğin kadar in.'
    ]
  },
  'Seated Leg Curl': {
    img: 'seated-leg-curl', equipment: 'Makine', level: 'Başlangıç',
    primary: ['Arka bacak (hamstring)'], secondary: ['Baldır'],
    regions: { 'Bacak':'p', 'Baldır':'s' },
    steps: [
      'Koltuğu, diz eklemin makinenin dönme noktasıyla aynı hizada olacak şekilde ayarla.',
      'Uyluk pedini bacaklarını sabitleyecek şekilde indir, alt pedi bileklerinin arkasına yerleştir.',
      'Topuklarını kalçana doğru çek.',
      'Bacaklarını yavaşça uzatarak başlangıca dön.'
    ],
    tips: [
      'Kalçanı koltuktan kaldırma.',
      'Uzatırken ağırlığı bırakma, iki saniyede geri gel.'
    ]
  },
  'Leg Extension': {
    img: 'leg-extensions', equipment: 'Makine', level: 'Başlangıç',
    primary: ['Ön bacak (quadriceps)'], secondary: [],
    regions: { 'Bacak':'p' },
    steps: [
      'Koltuğu, diz eklemin makinenin dönme noktasıyla aynı hizada olacak şekilde ayarla.',
      'Ayak pedini bileklerinin önüne yerleştir, yan tutamakları tut.',
      'Bacaklarını düzleşene kadar uzat, ön bacağı sık.',
      'Kontrollü şekilde indir.'
    ],
    tips: [
      'Ağırlığı tekme atar gibi savurma.',
      'Dizinde ağrı varsa açıklığı kısalt ya da ağırlığı düşür.'
    ]
  },
  'Lunges (İyi olursa)': {
    img: 'dumbbell-lunges', equipment: 'Dambıl ya da vücut ağırlığı', level: 'Orta',
    primary: ['Ön bacak (quadriceps)'], secondary: ['Kalça', 'Arka bacak', 'Baldır'],
    regions: { 'Bacak':'p', 'Baldır':'s' },
    steps: [
      'Dik dur, istersen her elinde bir dambıl tut.',
      'Bir ayağınla büyük bir adım öne at.',
      'Arka dizin yere yaklaşana kadar çök; ön diz ayak bileğinin üzerinde kalsın.',
      'Ön topuktan iterek başlangıca dön ve bacak değiştir.'
    ],
    tips: [
      'Ön diz ayak ucunun çok önüne geçmesin.',
      'Gövdeni dik tut, öne eğilme.'
    ]
  },
  'Standing Calf Raise': {
    img: 'standing-calf-raises', equipment: 'Makine', level: 'Başlangıç',
    primary: ['Baldır'], secondary: [],
    regions: { 'Baldır':'p' },
    steps: [
      'Omuz pedlerinin altına gir, ayak uçlarını basamağa koy; topuklar boşta kalsın.',
      'Dizlerin düz ama kilitsiz olsun.',
      'Topuklarını olabildiğince yukarı kaldır, en üstte bir saniye bekle.',
      'Topukları basamağın altına inene kadar yavaşça indir.'
    ],
    tips: [
      'Hızlı yaylanma yapma; baldır yavaş tekrarla daha iyi çalışır.',
      'Tam açıklık kullan: en altta gerilmeyi hisset.'
    ]
  },
  'Crunch Machine': {
    img: 'ab-crunch-machine', equipment: 'Makine', level: 'Başlangıç',
    primary: ['Karın'], secondary: [],
    regions: { 'Karın':'p' },
    steps: [
      'Koltuğu ayarla, ayaklarını pedlerin altına sabitle ve tutamakları tut.',
      'Nefes vererek gövdeni öne doğru kıvır, karnını sık.',
      'En altta bir saniye bekle.',
      'Nefes alarak yavaşça başlangıca dön.'
    ],
    tips: [
      'Kollarla çekme; hareketi karın kası yapsın.',
      'Ağırlık yığınına çarpmadan bir sonraki tekrara geç.'
    ]
  }
};
window.EXERCISE_GUIDE['Chest Supported Row'] = window.EXERCISE_GUIDE['Chest Supported Row Machine'];
window.EXERCISE_GUIDE['Abdominal Machine'] = window.EXERCISE_GUIDE['Crunch Machine'];
