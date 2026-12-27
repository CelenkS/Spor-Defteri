// TalktoFit 3D hareketlerini uygulamanın kataloğuyla birleştirir ve exercise-catalog-tf3d.js üretir.
// Çalıştırma (repo kökünden): node tools/tf3d/build-catalog.mjs
// Girdi: tf3d/data/catalog.json, tf3d/data/clips (ekipman tahmini için), exercise-catalog.js,
//        tools/tf3d/names-tr.txt, mistakes-tr.mjs, patterns-tr.mjs
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { MISTAKES } from './mistakes-tr.mjs'
import { PATTERNS, GENERIC } from './patterns-tr.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8')

const tf = JSON.parse(read('tf3d/data/catalog.json'))
const sandbox = { window: {} }
vm.runInNewContext(read('exercise-catalog.js'), sandbox)
vm.runInNewContext(read('exercise-guide.js'), sandbox)
const catalog = sandbox.window.EXERCISE_CATALOG
const guide = sandbox.window.EXERCISE_GUIDE
const byId = Object.fromEntries(catalog.map((c) => [c.id, c]))

// ---------- Türkçe adlar ve eşleşmeler ----------
const names = {}
for (const line of fs.readFileSync(path.join(here, 'names-tr.txt'), 'utf8').split('\n')) {
  const m = line.match(/^(\d+) (.+)$/)
  if (m) names[+m[1]] = m[2].trim()
}
if (Object.keys(names).length !== tf.length) throw new Error('names-tr.txt satır sayısı tutmuyor')

// Aynı TalktoFit hareketini gösteren başka mevcut katalog kayıtları (yakın varyasyonlar).
const EXTRA = {
  '0032': 'dumbbell-laying-reverse-fly', '0079': 'dumbbell-pullover', '0080': 'dumbbell-incline-bench-press',
  '0172': 'parallel-bar-dips', '0184': 'dumbbell-skullcrusher', '0196': 'dumbbell-tricep-kickback',
  '0197': 'dumbbell-tricep-kickback', '0214': 'dumbbell-incline-curl', '0223': 'dumbbell-curl',
  '0237': 'dumbbell-preacher-curl',
}
// exercise-guide.js'teki elle yazılmış hareket adları -> TalktoFit
const GUIDE_NAMES = {
  'Chest Press Machine': 'machine-chest-press', 'Incline Chest Press Machine': 'incline-machine-chest-press',
  'Pec Deck': 'machine-pec-fly', 'Machine Shoulder Press': 'selectorized-overhead-press-machine',
  'Lateral Raise Machine': 'machine-lateral-raise', 'Rope Pushdown': 'cable-rope-pushdown',
  'Overhead Rope Extension': 'cable-rope-overhead-tricep-extension', 'Lat Pulldown': 'lat-pulldown',
  'Seated Cable Row': 'machine-seated-cable-row', 'Chest Supported Row Machine': 'machine-neutral-row',
  'Reverse Pec Deck': 'reverse-pec-deck', 'Machine Shrug': 'smith-machine-standing-shrugs',
  'Machine Preacher Curl': 'machine-preacher-curl', 'Rope Hammer Curl': 'cable-rope-hammer-curl',
  'Cable Curl': 'cable-bar-curl', 'Leg Press': 'machine-leg-press', 'Smith Machine Squat': 'smith-machine-squat',
  'Seated Leg Curl': 'seated-leg-curl', 'Leg Extension': 'machine-leg-extension',
  'Lunges (İyi olursa)': 'dumbbell-alternating-forward-lunge', 'Standing Calf Raise': 'standing-calf-raise-machine',
  'Crunch Machine': 'machine-crunch', 'Chest Supported Row': 'chest-supported-dumbbell-row',
  'Abdominal Machine': 'machine-crunch',
}

// ---------- kaslar ----------
// TalktoFit kas adı -> [oynatıcıdaki kısa Türkçe ad, uygulamanın kas adı, grup, alt grup]
const MUSCLE = {
  Chest: ['Göğüs', 'Göğüs', 'Göğüs', 'Göğüs'],
  Lats: ['Kanat (lat)', 'Kanat (latissimus)', 'Sırt', 'Kanat'],
  'Upper Back': ['Üst sırt', 'Orta sırt', 'Sırt', 'Orta sırt'],
  'Lower Back': ['Bel', 'Bel', 'Sırt', 'Bel'],
  Traps: ['Trapez', 'Trapez', 'Sırt', 'Trapez'],
  Neck: ['Boyun', 'Boyun', 'Sırt', 'Trapez'],
  'Front Delts': ['Ön omuz', 'Ön omuz', 'Omuz', 'Ön omuz'],
  'Side Delts': ['Yan omuz', 'Yan omuz', 'Omuz', 'Yan omuz'],
  'Rear Delts': ['Arka omuz', 'Arka omuz', 'Omuz', 'Arka omuz'],
  Biceps: ['Biceps', 'Biceps', 'Kol', 'Biceps'],
  Triceps: ['Triceps', 'Triceps', 'Kol', 'Triceps'],
  Forearms: ['Ön kol', 'Ön kol', 'Kol', 'Ön kol'],
  Quads: ['Ön bacak', 'Ön bacak (quadriceps)', 'Bacak', 'Ön bacak'],
  Hamstrings: ['Arka bacak', 'Arka bacak (hamstring)', 'Bacak', 'Arka bacak'],
  Glutes: ['Kalça', 'Kalça', 'Bacak', 'Kalça'],
  Adductors: ['İç bacak', 'İç bacak (adduktor)', 'Bacak', 'Ön bacak'],
  Abductors: ['Dış kalça', 'Kalça', 'Bacak', 'Kalça'],
  'Hip Flexors': ['Kalça fleksörü', 'Kalça fleksörü', 'Bacak', 'Ön bacak'],
  Calves: ['Baldır', 'Baldır', 'Bacak', 'Baldır'],
  Tibialis: ['Kaval kası', 'Kaval kası (tibialis)', 'Bacak', 'Baldır'],
  Core: ['Karın', 'Karın', 'Karın', 'Karın'],
  Obliques: ['Yan karın', 'Yan karın', 'Karın', 'Karın'],
}
const REGION = {
  back: 'sırt', torso: 'gövde', elbows: 'dirsekler', knees: 'dizler', hips: 'kalça', shoulders: 'omuzlar',
  neck: 'boyun', feet: 'ayaklar', wrists: 'bilekler', chest: 'göğüs', arms: 'kollar',
}

// ---------- ekipman ----------
function header(id) {
  const b = fs.readFileSync(path.join(root, 'tf3d/data/clips', id + '-male.bin'))
  return JSON.parse(b.subarray(8, b.readUInt32LE(4)).toString())
}
function equipment(e, h) {
  const n = e.name.toLowerCase()
  if (e.set.startsWith('r')) {
    if (/battle rope/.test(n)) return 'Savaş ipi'
    if (/sled/.test(n)) return 'Kızak'
    if (/treadmill|bike|cycl|spin|ride|elliptical|arc trainer|stair|versaclimber|row|ski erg/.test(n)) return 'Kardiyo makinesi'
    return 'Vücut ağırlığı'
  }
  const rules = [
    [/suspension/, 'TRX'], [/smith/, 'Smith makinesi'], [/trap bar/, 'Trap bar'], [/kettlebell/, 'Kettlebell'],
    [/ez bar/, 'EZ bar'], [/landmine|t bar|t-bar/, 'T-bar'], [/stability ball/, 'Pilates topu'],
    [/medicine ball|wall ball/, 'Sağlık topu'], [/dumbbell/, 'Dambıl'], [/barbell/, 'Halter'], [/\bband/, 'Direnç bandı'],
    [/cable|pushdown|push downs|face pull|pallof|wood chopper/, 'Kablo'],
    [/machine|lever|hammer strength|selectorized|leg press|pec deck|hack squat|pendulum|leg extension|seated leg curl|lying leg curl|calf press/, 'Makine'],
    [/plate/, 'Ağırlık plakası'], [/backpack/, 'Sırt çantası'],
    [/pull-?up|pull ups|chin up|dead hang|muscle up|hanging|toes-to-bar|towel hang/, 'Barfiks barı'],
    [/dips|parallel bar|dip bar|captain/, 'Paralel bar'],
  ]
  for (const [re, v] of rules) if (re.test(n)) return v
  const prop = h.prop || ''
  if (/^(bar|cambered)/.test(prop)) return 'Halter'
  if (/dumbbell/.test(prop)) return 'Dambıl'
  if (/kettlebell|bell/.test(prop)) return 'Kettlebell'
  if (prop === 'trapbar') return 'Trap bar'
  if (prop === 'ez') return 'EZ bar'
  if (prop === 'medball') return 'Sağlık topu'
  if (/plate/.test(prop)) return 'Ağırlık plakası'
  const pieces = [...(h.pieces || []).map((p) => p[0]), ...(h.rigid || [])]
  if (pieces.some((p) => /cable/.test(p))) return 'Kablo'
  if (pieces.some((p) => /smith/.test(p))) return 'Smith makinesi'
  if (pieces.some((p) => /^gym-/.test(p) && !/bench|olympic/.test(p))) return 'Makine'
  return 'Vücut ağırlığı'
}
const ACC = {
  Dambıl: 'dambılları', Halter: 'barı', 'EZ bar': 'barı', 'Trap bar': 'barı', 'T-bar': 'barı', 'Smith makinesi': 'barı',
  Kettlebell: "kettlebell'i", Kablo: 'tutamağı', 'Direnç bandı': 'bandı', 'Ağırlık plakası': 'plakayı', Makine: 'tutamakları',
  TRX: 'askıları', 'Sağlık topu': 'topu', 'Pilates topu': 'topu', 'Sırt çantası': 'çantayı',
}

function steps(e, eq) {
  const cardio = e.set.startsWith('r')
  const start = PATTERNS.findIndex(([re]) => re.source.startsWith('suspension'))
  const list = cardio ? PATTERNS : PATTERNS.slice(start)
  const hit = list.find(([re]) => re.test(e.name))
  let w = ACC[eq] || 'ağırlığı'
  if (eq === 'Dambıl' && /single|one arm|unilateral|goblet|kickstand|cross body|tate/i.test(e.name)) w = 'dambılı'
  const body = eq === 'Vücut ağırlığı'
  return (hit ? hit[1] : GENERIC)
    .map((s) => (body ? s.replace(/[;,] [^;,.]*\{W\}[^;.]*/, '') : s))
    .filter((s) => !(body && /^ağırlık kullanıyorsan/i.test(s)))
    .map((s) => s.replace('{W}', w).replace(/^./, (c) => c.toLocaleUpperCase('tr')))
}

function level(e, eq, strong) {
  const n = e.name
  if (/muscle up|pistol|dragon flag|nordic|toes-to-bar|l-sit|archer|plyometric|snatch|clean|jerk|turkish get|depth jump|single leg bound|deficit deadlift|zercher|man maker|devil press|atomic|butterfly/i.test(n)) return 'İleri'
  if (e.set.startsWith('q') || /stretch|test|walk|hiking|cooldown|warmup|circles/i.test(n)) return 'Başlangıç'
  if (e.set.startsWith('n')) return /jumping jack|jump rope|squat thrust|pogo/i.test(n) ? 'Başlangıç' : 'Orta'
  if (/^(Halter|Trap bar|Kettlebell|TRX|EZ bar|T-bar)$/.test(eq) && strong >= 2) return 'Orta'
  if (/^(Halter|Barfiks barı|Paralel bar)$/.test(eq)) return 'Orta'
  if (e.set.startsWith('r') && /interval|sprint|repeats|tempo|bounds|long run/i.test(n)) return 'Orta'
  return 'Başlangıç'
}

// ---------- birleştir ----------
const used = new Set(catalog.map((c) => c.id))
const titles = new Map(catalog.map((c) => [c.title.toLowerCase(), c.id]))
const link = {} // mevcut id -> tf id
const added = []
const info = {} // tf id -> oynatıcı bilgisi
const unknownMistakes = new Set()

tf.forEach((e, i) => {
  const muscles = e.muscles.map((m) => {
    const t = MUSCLE[m.name]
    if (!t) throw new Error('Bilinmeyen kas: ' + m.name)
    return [t[0], Math.round(m.share * 100) / 100]
  })
  const mistakes = e.mistakes.map((x) => {
    const t = MISTAKES[x.label]
    if (!t) unknownMistakes.add(x.label)
    return [x.id, x.region, t ? t[0] : x.label]
  })
  info[e.id] = { m: muscles, x: mistakes }

  const tr = names[i]
  if (tr.startsWith('=')) {
    const id = tr.slice(1)
    if (!byId[id]) throw new Error('Eşleşen id yok: ' + id)
    if (link[id]) throw new Error('İki kez eşleşti: ' + id)
    link[id] = e.id
    return
  }
  const id = 'tf-' + e.id
  if (used.has(id)) throw new Error('id çakışması: ' + id)
  used.add(id)
  const clash = titles.get(e.name.toLowerCase())
  if (clash) throw new Error(`Başlık zaten var (${clash}): ${e.name}`)
  titles.set(e.name.toLowerCase(), id)

  const h = header(e.id)
  const eq = equipment(e, h)
  const top = MUSCLE[e.muscles[0].name]
  const cardio = e.set.startsWith('r')
  const group = cardio ? 'Kardiyo' : top[2]
  const sub = cardio ? 'Kardiyo' : top[3]
  const primary = [], secondary = []
  e.muscles.forEach((m, k) => {
    const name = MUSCLE[m.name][1]
    if (primary.includes(name) || secondary.includes(name)) return
    if (k === 0 || m.share >= 0.75) primary.push(name)
    else if (m.share >= 0.3) secondary.push(name)
  })
  const strong = e.muscles.filter((m) => m.share >= 0.55).length
  const tips = e.mistakes.map((x) => MISTAKES[x.label]?.[1]).filter(Boolean)
  added.push({
    id, title: e.name, tr, group, sub, equipment: eq, level: level(e, eq, strong),
    type: cardio || strong >= 2 ? 'Bileşik' : 'İzole', primary, secondary,
    steps: steps(e, eq), tips, tf3d: e.id,
  })
})
for (const [id, t] of Object.entries(EXTRA)) {
  if (link[id]) throw new Error('EXTRA zaten eşli: ' + id)
  if (!info[t]) throw new Error('EXTRA hedefi yok: ' + t)
  link[id] = t
}
for (const [n, t] of Object.entries(GUIDE_NAMES)) {
  if (!guide[n]) throw new Error('Rehberde yok: ' + n)
  if (!info[t]) throw new Error('Rehber hedefi yok: ' + t)
}
if (unknownMistakes.size) throw new Error('Çevrilmemiş hatalar: ' + [...unknownMistakes].join(', '))

const out = `/* TalktoFit 3D hareketleri, uygulamanın kataloğuna eklenir (exercise-catalog.js'ten sonra yüklenir).
 * 3D hareketler, kas ve hata bilgileri: TalktoFit 3D Exercises (github.com/cihataykas/talktofit-3d-exercises),
 * MIT, © 2026 Mustafa Cihat Aykaş. Türkçe adlar, adımlar ve ipuçları bu projede yazıldı.
 * Bu dosya üretilir: node tools/tf3d/build-catalog.mjs (elle düzenleme).
 */
(function(){
  var C = window.EXERCISE_CATALOG || (window.EXERCISE_CATALOG = []);
  /* mevcut katalog id -> 3D hareket */
  var LINK = ${JSON.stringify(link)};
  C.forEach(function(c){ if (LINK[c.id]) c.tf3d = LINK[c.id]; });
  /* katalogda olmayan hareketler */
  var ADD = [
${added.map((a) => '    ' + JSON.stringify(a)).join(',\n')}
  ];
  ADD.forEach(function(a){ C.push(a); });
  /* elle yazılmış rehberdeki adlar -> 3D hareket */
  window.TF3D_NAMES = ${JSON.stringify(GUIDE_NAMES)};
  /* 3D hareket -> m: [kas, pay] (klipteki sırayla), x: [hata id, bölge, etiket] */
  window.TF3D_INFO = {
${Object.entries(info).map(([k, v]) => '    ' + JSON.stringify(k) + ':' + JSON.stringify(v)).join(',\n')}
  };
  window.TF3D_REGIONS = ${JSON.stringify(REGION)};
})();
`
fs.writeFileSync(path.join(root, 'exercise-catalog-tf3d.js'), out)
const linked = new Set(Object.values(link))
console.log(`eşleşen mevcut kayıt: ${Object.keys(link).length} (farklı 3D hareket: ${linked.size}), yeni: ${added.length}, toplam 3D: ${tf.length}`)
const count = (k) => Object.entries(added.reduce((a, x) => ((a[x[k]] = (a[x[k]] || 0) + 1), a), {}))
console.log('grup', JSON.stringify(count('group')))
console.log('ekipman', JSON.stringify(count('equipment')))
console.log('seviye', JSON.stringify(count('level')))
