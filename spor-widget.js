// Spor Defteri — iPhone ana ekran ve kilit ekranı widget'ı (Scriptable)
// Kurulum: Spor Defteri > Hedefler > "Ana ekran widget'ı" bölümündeki adımlar.
// Bu dosyada gizli bilgi yok. Hesap bağlantı kodun sadece telefonunun Anahtar Zinciri'nde (Keychain) saklanır.
//
// Widget parametresi (widget'a uzun bas > Widget'ı Düzenle > Parameter):
//   kilit ekranı yuvarlak : antrenman (varsayılan) | kalori | adim | su | protein
//   kilit ekranı dikdörtgen: rekor (varsayılan) | gun
//   ana ekran küçük        : antrenman (varsayılan) | rekor | gun

const API_KEY = "__API_KEY__";
const PROJECT = "__PROJECT__";
const APP_URL = "__APP_URL__";
const KC = "spor-defteri-baglanti";
const CACHE = "spor-defteri-widget.json";

const C = {
  bg: new Color("#191817"), card: new Color("#232220"), text: new Color("#F1EFEB"), dim: new Color("#9C978F"),
  track: new Color("#F1EFEB", 0.14), green: new Color("#86C094"), gold: new Color("#D9B060"),
  blue: new Color("#94B1D8"), red: new Color("#E58C79"), white: Color.white(), whiteDim: new Color("#FFFFFF", 0.28)
};

/* ---------- veri ---------- */
function pad(n) { return (n < 10 ? "0" : "") + n; }
function dayKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function weekStart(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; }
function num(v) { const n = Number(v); return isFinite(n) ? n : 0; }
function trNum(n) { return Math.round(n).toLocaleString("tr-TR"); }
function trDec(n) { return (Math.round(n * 10) / 10).toLocaleString("tr-TR"); }

function decode(v) {
  if (!v) return null;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("stringValue" in v) return v.stringValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if (v.arrayValue) return (v.arrayValue.values || []).map(decode);
  if (v.mapValue) { const o = {}, f = v.mapValue.fields || {}; for (const k in f) o[k] = decode(f[k]); return o; }
  return null;
}

function readLink() {
  if (!Keychain.contains(KC)) return null;
  try { const o = JSON.parse(Keychain.get(KC)); return o && o.u && o.t ? o : null; } catch (e) { return null; }
}
function parseLink(code) {
  code = String(code || "").trim();
  if (!code) return null;
  try {
    const o = JSON.parse(Data.fromBase64String(code).toRawString());
    if (o && o.u && o.t) return { u: o.u, t: o.t };
  } catch (e) {}
  return null;
}

async function fetchData(link) {
  const tr = new Request("https://securetoken.googleapis.com/v1/token?key=" + encodeURIComponent(API_KEY));
  tr.method = "POST";
  tr.headers = { "content-type": "application/x-www-form-urlencoded" };
  tr.body = "grant_type=refresh_token&refresh_token=" + encodeURIComponent(link.t);
  const tok = await tr.loadJSON();
  if (!tok || !tok.id_token) throw new Error("Bağlantı kodu geçersiz. Uygulamadan yenisini kopyala.");
  if (tok.user_id !== link.u) throw new Error("Hesap doğrulanamadı.");
  const today = dayKey(new Date());
  const url = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(PROJECT) +
    "/databases/(default)/documents/sporDefteri/" + encodeURIComponent(link.u) +
    "?mask.fieldPaths=widget&mask.fieldPaths=" + encodeURIComponent("days.`" + today + "`");
  const dr = new Request(url);
  dr.headers = { Authorization: "Bearer " + tok.id_token };
  const doc = await dr.loadJSON();
  if (doc && doc.error) throw new Error("Veri okunamadı (" + (doc.error.status || doc.error.code) + ").");
  const f = (doc && doc.fields) || {};
  const days = decode(f.days) || {};
  return build(decode(f.widget) || {}, days[today] || {}, today);
}

/* Uygulamanın kaydettiği özet + bugünün güncel kaydı (Kısayol'dan gelen adım ve kardiyo dahil) */
function build(w, d, today) {
  const g = w.goals || {};
  const kcal = (d.nutrition || []).reduce((t, n) => t + num(n.calories), 0);
  const prot = (d.nutrition || []).reduce((t, n) => t + num(n.protein), 0);
  const burn = (d.cardio || []).reduce((t, c) => t + num(c.calories), 0);
  const cmin = (d.cardio || []).reduce((t, c) => t + num(c.durationMin), 0);
  let sets = 0;
  (d.exercises || []).forEach(e => { sets += (e.sets || []).length; });
  const wsKey = dayKey(weekStart(new Date()));
  const done = (w.week === wsKey ? (w.doneKeys || []) : []).filter(k => k !== today);
  if ((d.exercises || []).length) done.push(today);
  return {
    today, at: w.at || null,
    wk: { done: done.length, goal: num(g.workouts) || 4 },
    kcal: { v: kcal, goal: num(g.kcal) || 2400 },
    protein: { v: prot, goal: num(g.protein) || 150 },
    steps: { v: num(d.steps), goal: num(g.steps) || 8000 },
    water: { v: num(d.water), goal: num(g.water) || 2500 },
    burn, cmin, sets,
    planned: w.plannedToday || null,
    pr: w.pr || null,
    streak: num(w.streak)
  };
}

function saveCache(o) { try { const fm = FileManager.local(); fm.writeString(fm.joinPath(fm.documentsDirectory(), CACHE), JSON.stringify(o)); } catch (e) {} }
function loadCache() {
  try { const fm = FileManager.local(), p = fm.joinPath(fm.documentsDirectory(), CACHE); return fm.fileExists(p) ? JSON.parse(fm.readString(p)) : null; } catch (e) { return null; }
}

/* ---------- çizim ---------- */
function ring(size, width, pct, color, track) {
  const dc = new DrawContext();
  dc.size = new Size(size, size); dc.opaque = false; dc.respectScreenScale = true;
  const c = size / 2, r = c - width / 2 - 1;
  const arc = (from, to, col) => {
    const p = new Path(), steps = Math.max(2, Math.ceil((to - from) * 90));
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI / 2 + (from + (to - from) * i / steps) * Math.PI * 2;
      const pt = new Point(c + r * Math.cos(a), c + r * Math.sin(a));
      if (i === 0) p.move(pt); else p.addLine(pt);
    }
    dc.addPath(p); dc.setStrokeColor(col); dc.setLineWidth(width); dc.strokePath();
  };
  arc(0, 1, track);
  const v = Math.max(0, Math.min(1, pct));
  if (v > 0.005) {
    arc(0, v, color);
    // uçları yuvarla
    [0, v].forEach(t => {
      const a = -Math.PI / 2 + t * Math.PI * 2;
      dc.setFillColor(color);
      dc.fillEllipse(new Rect(c + r * Math.cos(a) - width / 2, c + r * Math.sin(a) - width / 2, width, width));
    });
  }
  return dc.getImage();
}
function bar(w, h, pct, color, track) {
  const dc = new DrawContext();
  dc.size = new Size(w, h); dc.opaque = false; dc.respectScreenScale = true;
  const rr = h / 2;
  const p0 = new Path(); p0.addRoundedRect(new Rect(0, 0, w, h), rr, rr);
  dc.addPath(p0); dc.setFillColor(track); dc.fillPath();
  const v = Math.max(0, Math.min(1, pct));
  if (v > 0) {
    const p = new Path(); p.addRoundedRect(new Rect(0, 0, Math.max(h, w * v), h), rr, rr);
    dc.addPath(p); dc.setFillColor(color); dc.fillPath();
  }
  return dc.getImage();
}
function sym(name, size, color) {
  const s = SFSymbol.named(name);
  if (!s) return null;
  s.applyFont(Font.semiboldSystemFont(size));
  return { img: s.image, size, color };
}
function addSym(stack, name, size, color) {
  const s = sym(name, size, color);
  if (!s) return;
  const im = stack.addImage(s.img);
  im.imageSize = new Size(size, size);
  if (color) im.tintColor = color;
}
function txt(stack, s, font, color, opts) {
  const t = stack.addText(s);
  t.font = font; t.textColor = color || C.text;
  t.lineLimit = 1; t.minimumScaleFactor = (opts && opts.min) || 0.6;
  return t;
}
const F = {
  big: n => Font.lightRoundedSystemFont ? Font.lightRoundedSystemFont(n) : Font.lightSystemFont(n),
  mid: n => Font.semiboldRoundedSystemFont(n),
  bold: n => Font.boldRoundedSystemFont(n),
  reg: n => Font.mediumRoundedSystemFont(n)
};
function shortName(n) {
  return String(n || "").replace(/\s*\(.*?\)\s*/g, " ").replace(/\bmachine\b/ig, "").replace(/\s+/g, " ").trim();
}
function prLine(pr) {
  if (!pr) return "";
  return pr.bw ? (trNum(pr.reps) + " tekrar") : (trDec(pr.w) + " kg × " + trNum(pr.reps));
}
function ago(key) {
  if (!key) return "";
  const a = new Date(key + "T12:00:00"), n = new Date();
  const d = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12) - a) / 86400000);
  return d <= 0 ? "bugün" : d === 1 ? "dün" : d < 7 ? d + " gün önce" : d < 30 ? Math.floor(d / 7) + " hafta önce" : Math.floor(d / 30) + " ay önce";
}

const METRICS = {
  antrenman: D => ({ v: D.wk.done, g: D.wk.goal, label: D.wk.done + "/" + D.wk.goal, sym: "dumbbell.fill", color: C.red, name: "Antrenman" }),
  kalori: D => ({ v: D.kcal.v, g: D.kcal.goal, label: trNum(D.kcal.v), sym: "flame.fill", color: C.gold, name: "Kalori" }),
  adim: D => ({ v: D.steps.v, g: D.steps.goal, label: D.steps.v >= 10000 ? trDec(D.steps.v / 1000) + "B" : trNum(D.steps.v), sym: "figure.walk", color: C.green, name: "Adım" }),
  su: D => ({ v: D.water.v, g: D.water.goal, label: trDec(D.water.v / 1000), sym: "drop.fill", color: C.blue, name: "Su (L)" }),
  protein: D => ({ v: D.protein.v, g: D.protein.goal, label: trNum(D.protein.v), sym: "bolt.fill", color: C.green, name: "Protein (g)" })
};

/* ---------- kilit ekranı ---------- */
function lockCircular(w, D, param) {
  const m = (METRICS[param] || METRICS.antrenman)(D);
  w.addAccessoryWidgetBackground = true;
  const img = ring(60, 5.5, m.g ? m.v / m.g : 0, C.white, C.whiteDim);
  w.backgroundImage = img;
  w.addSpacer();
  const top = w.addStack(); top.addSpacer(); addSym(top, m.sym, 11, C.white); top.addSpacer();
  w.addSpacer(1);
  const mid = w.addStack(); mid.addSpacer(); txt(mid, m.label, F.bold(m.label.length > 4 ? 12 : 15), C.white, { min: 0.5 }); mid.addSpacer();
  w.addSpacer();
}
function lockRect(w, D, param) {
  if (param !== "gun" && D.pr) {
    const h = w.addStack(); h.centerAlignContent(); h.spacing = 4;
    addSym(h, "trophy.fill", 11, C.white);
    txt(h, D.pr.isNew ? "Yeni rekor" : "Rekor", F.bold(12), C.white);
    txt(w, prLine(D.pr) + "  " + shortName(D.pr.name), F.mid(15), C.white, { min: 0.55 });
    const sub = D.pr.bw ? ago(D.pr.key) : "1RM ≈ " + trDec(D.pr.e1rm) + " kg · " + ago(D.pr.key);
    txt(w, sub, F.reg(11), C.white, { min: 0.6 }).textOpacity = 0.7;
    return;
  }
  const rows = [METRICS.kalori(D), METRICS.adim(D), METRICS.antrenman(D)];
  rows.forEach((m, i) => {
    if (i) w.addSpacer(2);
    const r = w.addStack(); r.centerAlignContent(); r.spacing = 5;
    addSym(r, m.sym, 10, C.white);
    const label = m === rows[2] ? m.label + " antrenman" : m.label + " / " + trNum(m.g);
    txt(r, label, F.mid(12), C.white, { min: 0.6 });
    r.addSpacer();
    r.addImage(bar(46, 4, m.g ? m.v / m.g : 0, C.white, C.whiteDim)).imageSize = new Size(46, 4);
  });
}
function lockInline(w, D) {
  txt(w, "🔥 " + trNum(D.kcal.v) + " kcal  👟 " + trNum(D.steps.v) + "  🏋 " + D.wk.done + "/" + D.wk.goal, F.reg(12), C.white);
}

/* ---------- ana ekran ---------- */
function header(w, title) {
  const h = w.addStack(); h.centerAlignContent(); h.spacing = 5;
  addSym(h, "figure.strengthtraining.traditional", 12, C.dim);
  txt(h, title, F.mid(11), C.dim);
  h.addSpacer();
}
function ringBlock(parent, m, size) {
  const s = parent.addStack(); s.layoutVertically(); s.centerAlignContent();
  const z = s.addStack(); z.size = new Size(size, size);
  z.backgroundImage = ring(size, size * 0.11, m.g ? m.v / m.g : 0, m.color, C.track);
  z.layoutVertically(); z.centerAlignContent();
  z.addSpacer();
  const r1 = z.addStack(); r1.addSpacer(); addSym(r1, m.sym, size * 0.17, m.color); r1.addSpacer();
  z.addSpacer(2);
  const r2 = z.addStack(); r2.addSpacer(); txt(r2, m.label, F.mid(size * 0.2), C.text, { min: 0.5 }); r2.addSpacer();
  z.addSpacer();
  s.addSpacer(4);
  const r3 = s.addStack(); r3.size = new Size(size, 0); r3.addSpacer(); txt(r3, m.name, F.reg(10), C.dim); r3.addSpacer();
}
function prCard(parent, D, compact) {
  const pr = D.pr;
  const c = parent.addStack(); c.layoutVertically();
  const h = c.addStack(); h.centerAlignContent(); h.spacing = 4;
  addSym(h, "trophy.fill", 11, C.gold);
  txt(h, pr && pr.isNew ? "Yeni rekor" : "En son rekor", F.mid(11), C.gold);
  c.addSpacer(compact ? 4 : 6);
  if (!pr) { txt(c, "Henüz rekor yok", F.mid(14), C.text); txt(c, "Antrenman kaydettikçe burada görünür.", F.reg(10), C.dim, { min: 0.7 }).lineLimit = 2; return; }
  const v = c.addStack(); v.bottomAlignContent(); v.spacing = 3;
  if (pr.bw) { txt(v, trNum(pr.reps), F.big(compact ? 30 : 34), C.text); txt(v, "tekrar", F.reg(12), C.dim); }
  else { txt(v, trDec(pr.w), F.big(compact ? 30 : 34), C.text); txt(v, "kg × " + trNum(pr.reps), F.reg(12), C.dim); }
  const n = txt(c, shortName(pr.name), F.mid(12), C.text, { min: 0.65 }); n.lineLimit = 2;
  c.addSpacer(2);
  txt(c, pr.bw ? ago(pr.key) : "1RM ≈ " + trDec(pr.e1rm) + " kg · " + ago(pr.key), F.reg(10), C.dim, { min: 0.7 });
}
function small(w, D, param) {
  w.backgroundColor = C.bg; w.setPadding(14, 14, 12, 14);
  if (param === "rekor") { prCard(w, D, true); w.addSpacer(); return; }
  if (param === "gun") {
    header(w, "Bugün");
    w.addSpacer(8);
    [METRICS.kalori(D), METRICS.adim(D), METRICS.su(D)].forEach((m, i) => {
      if (i) w.addSpacer(7);
      const r = w.addStack(); r.centerAlignContent(); r.spacing = 5;
      addSym(r, m.sym, 11, m.color);
      txt(r, m.label, F.mid(13), C.text);
      r.addSpacer();
      txt(r, Math.round(m.g ? m.v / m.g * 100 : 0) + "%", F.reg(10), C.dim);
      w.addSpacer(3);
      w.addImage(bar(120, 5, m.g ? m.v / m.g : 0, m.color, C.track)).imageSize = new Size(120, 5);
    });
    w.addSpacer();
    return;
  }
  header(w, "Bu hafta");
  w.addSpacer();
  const m = METRICS.antrenman(D);
  const row = w.addStack(); row.addSpacer();
  const z = row.addStack(); z.size = new Size(84, 84);
  z.backgroundImage = ring(84, 9, m.g ? m.v / m.g : 0, C.red, C.track);
  z.layoutVertically(); z.addSpacer();
  const a = z.addStack(); a.addSpacer(); txt(a, String(D.wk.done), F.big(32), C.text); txt(a, "/" + D.wk.goal, F.reg(14), C.dim); a.addSpacer();
  z.addSpacer();
  row.addSpacer();
  w.addSpacer();
  const f = w.addStack(); f.centerAlignContent(); f.spacing = 4;
  addSym(f, "flame.fill", 10, C.gold); txt(f, trNum(D.kcal.v) + " kcal", F.reg(11), C.dim);
  f.addSpacer();
  addSym(f, "figure.walk", 10, C.green); txt(f, D.steps.v >= 10000 ? trDec(D.steps.v / 1000) + "B" : trNum(D.steps.v), F.reg(11), C.dim);
}
function medium(w, D) {
  w.backgroundColor = C.bg; w.setPadding(14, 16, 12, 16);
  const row = w.addStack(); row.centerAlignContent();
  const left = row.addStack(); left.size = new Size(118, 0); left.layoutVertically();
  prCard(left, D, true);
  left.addSpacer();
  row.addSpacer(10);
  const rings = row.addStack(); rings.layoutVertically();
  const r1 = rings.addStack(); r1.spacing = 10;
  ringBlock(r1, METRICS.antrenman(D), 52);
  ringBlock(r1, METRICS.kalori(D), 52);
  ringBlock(r1, METRICS.adim(D), 52);
  rings.addSpacer(8);
  const foot = rings.addStack(); foot.centerAlignContent(); foot.spacing = 4;
  addSym(foot, "drop.fill", 10, C.blue); txt(foot, trDec(D.water.v / 1000) + " / " + trDec(D.water.goal / 1000) + " L", F.reg(10), C.dim);
  foot.addSpacer(6);
  if (D.burn) { addSym(foot, "heart.fill", 10, C.red); txt(foot, trNum(D.burn) + " kcal yakım", F.reg(10), C.dim); }
}
function errorWidget(w, msg, fam) {
  if (/^accessory/.test(fam)) { txt(w, "Spor Defteri", F.mid(11), C.white); txt(w, "Bağlantı yok", F.reg(10), C.white).textOpacity = 0.7; return; }
  w.backgroundColor = C.bg; w.setPadding(14, 14, 14, 14);
  header(w, "Spor Defteri");
  w.addSpacer();
  const t = txt(w, msg, F.reg(12), C.text, { min: 0.7 }); t.lineLimit = 4;
  w.addSpacer();
}

/* ---------- akış ---------- */
async function setupInApp() {
  const a = new Alert();
  a.title = "Spor Defteri bağlantısı";
  a.message = "Uygulamada Hedefler > Ana ekran widget'ı bölümünden 'Bağlantı kodunu kopyala'ya bas, sonra buraya yapıştır. Kod sadece bu telefonun Anahtar Zinciri'nde saklanır; kimseyle paylaşma.";
  let pre = "";
  try { const p = Pasteboard.paste(); if (parseLink(p)) pre = p; } catch (e) {}
  a.addTextField("Bağlantı kodu", pre);
  a.addAction("Kaydet");
  a.addCancelAction("Vazgeç");
  if ((await a.presentAlert()) !== 0) return false;
  const link = parseLink(a.textFieldValue(0));
  if (!link) { const e = new Alert(); e.title = "Kod okunamadı"; e.message = "Kodu uygulamadan yeniden kopyalayıp dene."; e.addAction("Tamam"); await e.presentAlert(); return false; }
  Keychain.set(KC, JSON.stringify(link));
  return true;
}

async function main() {
  const fam = config.widgetFamily || "medium";
  const param = String(args.widgetParameter || "").trim().toLowerCase()
    .replace(/ı/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c");
  if (!config.runsInWidget) {
    let link = readLink();
    if (link) {
      const m = new Alert();
      m.title = "Spor Defteri widget'ı";
      m.message = "Bağlantı hazır. Ana ekrana ya da kilit ekranına Scriptable widget'ı ekleyip bu betiği seç.";
      m.addAction("Önizleme");
      m.addAction("Bağlantıyı değiştir");
      m.addCancelAction("Kapat");
      const r = await m.presentAlert();
      if (r === 1) { if (!(await setupInApp())) return; }
      else if (r !== 0) return;
    } else if (!(await setupInApp())) return;
  }
  const w = new ListWidget();
  w.url = APP_URL;
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  const link = readLink();
  let D = null, err = null;
  if (!link) err = "Önce Scriptable'da bu betiği bir kez çalıştırıp bağlantı kodunu yapıştır.";
  else {
    try { D = await fetchData(link); saveCache(D); }
    catch (e) {
      const c = loadCache();
      if (c && c.today === dayKey(new Date())) D = c; else err = String(e.message || e);
    }
  }
  if (!D) errorWidget(w, err, fam);
  else if (fam === "accessoryCircular") lockCircular(w, D, param);
  else if (fam === "accessoryRectangular") lockRect(w, D, param);
  else if (fam === "accessoryInline") lockInline(w, D);
  else if (fam === "small") small(w, D, param);
  else medium(w, D);

  if (config.runsInWidget) Script.setWidget(w);
  else await w.presentMedium();
  Script.complete();
}

await main();
