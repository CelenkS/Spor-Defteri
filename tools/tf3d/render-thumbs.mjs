// TalktoFit 3D hareketlerinin küçük resimlerini (liste ve antrenman kartı için) üretir.
// Her hareket için gerçek 3D oynatıcıyla (tf3d/player.js) iki kare çizilir: başlangıç ve
// hareketin en uzak noktası. Erkek model, doğru form, hareketin kendi kamerası, şeffaf zemin.
// Çıktı: tf3d/thumbs/<id>-0.webp ve <id>-1.webp (320x240).
//
// Gerekenler: Node 18+, Playwright (Chromium). Kullanım (repo kökünden):
//   node tools/tf3d/render-thumbs.mjs            hepsi
//   node tools/tf3d/render-thumbs.mjs id1 id2    sadece verilenler
// Ortam: PLAYWRIGHT_DIR (playwright'ın kurulu olduğu node_modules), THUMB_Q (webp kalitesi, 0-1).
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const OUT = path.join(ROOT, 'tf3d/thumbs')
const W = 320, H = 240
const ZOOM = 1.8, CW = 540, CH = 405 // büyük çizim tuvali (CSS px, x2)
const Q = Number(process.env.THUMB_Q || 0.8)
const MAXB = 10240 // bir karenin hedef üst boyutu (bayt)
const PAGES = Number(process.env.THUMB_PAGES || 3)
const require = createRequire(process.env.PLAYWRIGHT_DIR || '/opt/node22/lib/node_modules/')
const { chromium } = require('playwright')

const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'tf3d/data/catalog.json'), 'utf8'))
const only = process.argv.slice(2)
const ids = catalog.map((c) => c.id).filter((id) => !only.length || only.includes(id))
fs.mkdirSync(OUT, { recursive: true })

const PAGE = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent}
canvas{width:${CW}px;height:${CH}px;display:block}</style><canvas id="c"></canvas><script type="module">
import { ExercisePlayer } from './tf3d/player.js'
const W = ${W}, H = ${H}, ZOOM = ${ZOOM}, MAXB = ${MAXB}
const canvas = document.getElementById('c')
const player = new ExercisePlayer(canvas, { data: 'tf3d/data', accent: '#F08A4B', background: null })
player.pause()
const raf = () => new Promise((r) => requestAnimationFrame(() => r()))
function pose(f){ player.seek(f); return player.loaded.skin.points }
// Bir kareyi büyük tuvale çizip kopyasını al.
function grab(f){
  player.seek(f)
  player.renderer.render(player.scene, player.camera)
  const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height
  c.getContext('2d').drawImage(canvas, 0, 0)
  return c
}
// Yarı saydam olmayan piksellerin kutusu (su yüzeyi ve gölge sayılmaz).
function box(c){
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++){
    if (d[4 * (y * c.width + x) + 3] > 110){ if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  }
  return x1 < 0 ? null : [x0, y0, x1, y1]
}
window.thumb = async (id, q) => {
  await player.load(id, 'male', [])
  player.pause()
  await raf(); await raf()
  // Hareketin kendi kamerası, biraz uzaklaştırılmış: sonra iki karenin ortak kutusuna göre kırpılır.
  const n = player.frames
  // Gövdedeki noktalardan bir örnek alıp, birbirinden en uzak iki kareyi bul.
  const step = Math.max(1, Math.floor(n / 60))
  const frames = []; for (let f = 0; f < n; f += step) frames.push(f)
  const first = pose(0); const pick = []
  const every = Math.max(1, Math.floor(first.length / 3 / 400))
  for (let i = 0; i < first.length / 3; i += every) pick.push(3 * i)
  const poses = frames.map((f) => { const p = pose(f); return pick.map((k) => [p[k], p[k + 1], p[k + 2]]) })
  const dist = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++){ const dx = a[i][0]-b[i][0], dy = a[i][1]-b[i][1], dz = a[i][2]-b[i][2]; s += dx*dx + dy*dy + dz*dz } return s }
  let best = [0, Math.floor(n / 2)], bestD = -1
  for (let i = 0; i < poses.length; i++) for (let j = i + 1; j < poses.length; j++){
    const d = dist(poses[i], poses[j]); if (d > bestD){ bestD = d; best = [frames[i], frames[j]] }
  }
  // Başlangıç karesi: klibin başına en yakın olanı (döngü içinde).
  const near = (f) => Math.min(f, n - f)
  if (near(best[1]) < near(best[0])) best.reverse()
  const cw = canvas.width, ch = canvas.height
  let shots, b, edge, zoom = ZOOM
  for (let tries = 0; tries < 3; tries++){
    player.camera.zoom = 1 / zoom; player.camera.updateProjectionMatrix()
    shots = best.map(grab)
    const bs = shots.map(box).filter(Boolean)
    b = bs.length ? [Math.min(...bs.map((v) => v[0])), Math.min(...bs.map((v) => v[1])), Math.max(...bs.map((v) => v[2])), Math.max(...bs.map((v) => v[3]))] : [0, 0, cw - 1, ch - 1]
    edge = b[0] <= 0 || b[1] <= 0 || b[2] >= cw - 1 || b[3] >= ch - 1
    if (!edge) break
    zoom *= 1.5 // kenara değiyorsa daha da uzaklaş
  }
  // %7 pay bırak, 4:3'e tamamla, ortala; çok küçük hareketlerde fazla büyütme.
  let w = (b[2] - b[0] + 1) * 1.14, h = (b[3] - b[1] + 1) * 1.14
  if (w / h < W / H) w = h * W / H; else h = w * H / W
  if (w < cw / zoom * 0.8){ w = cw / zoom * 0.8; h = w * H / W }
  const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2
  const out = document.createElement('canvas'); out.width = W; out.height = H
  const g = out.getContext('2d'); g.imageSmoothingQuality = 'high'
  const urls = shots.map((s) => {
    g.clearRect(0, 0, W, H)
    const sx = cx - w / 2, sy = cy - h / 2, k = W / w
    g.drawImage(s, 0, 0, cw, ch, -sx * k, -sy * k, cw * k, ch * k)
    // ~10 KB'ı geçerse kaliteyi biraz düşür
    let url = out.toDataURL('image/webp', q)
    for (let qq = q - 0.08; url.length * 0.75 > MAXB && qq >= 0.4; qq -= 0.08) url = out.toDataURL('image/webp', qq)
    return url
  })
  return { frames: best, n, edge, a: urls[0], b: urls[1] }
}
window.ready = true
</script>`

// Basit statik sunucu (rastgele boş port).
const TYPES = { '.js': 'text/javascript', '.json': 'application/json', '.bin': 'application/octet-stream', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.html': 'text/html' }
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  if (url === '/__thumbs.html'){ res.writeHead(200, { 'content-type': 'text/html' }); return res.end(PAGE) }
  const file = path.join(ROOT, path.normalize(url).replace(/^([/\\])+/, ''))
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end() }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(data)
  })
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const BASE = `http://127.0.0.1:${server.address().port}/`

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: CW, height: CH }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
await ctx.route('**/*', (route) => route.request().url().startsWith(BASE) ? route.continue() : route.abort())

let done = 0, bytes = 0
const failed = []
const queue = ids.slice()
const log = []
async function worker(){
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.error('pageerror', e.message))
  await page.goto(BASE + '__thumbs.html')
  await page.waitForFunction(() => window.ready)
  while (queue.length){
    const id = queue.shift()
    try {
      const r = await page.evaluate(([id, q]) => window.thumb(id, q), [id, Q])
      for (const [k, url] of [['0', r.a], ['1', r.b]]){
        const buf = Buffer.from(url.split(',')[1], 'base64')
        fs.writeFileSync(path.join(OUT, `${id}-${k}.webp`), buf); bytes += buf.length
      }
      log.push(`${id}\t${r.frames.join(',')}/${r.n}${r.edge ? '\tKENAR' : ''}`)
      if (r.edge) console.warn('kenara değiyor:', id)
    } catch (e){ failed.push(id); console.error('hata', id, e.message) }
    if (++done % 25 === 0) console.log(`${done}/${ids.length}`)
  }
  await page.close()
}
try {
  await Promise.all(Array.from({ length: Math.min(PAGES, ids.length) }, worker))
} finally {
  await browser.close()
  server.close()
}
console.log(`bitti: ${done - failed.length} hareket, ${(bytes / 1048576).toFixed(2)} MB` + (failed.length ? `, hatalı: ${failed.join(' ')}` : ''))
if (process.env.THUMB_LOG) fs.writeFileSync(process.env.THUMB_LOG, log.sort().join('\n') + '\n')
