#!/usr/bin/env node
/* Tarif hesaplama test tezgâhı.
   Kullanım:
     node tools/tarif/bench.js                 -> recipe-engine.js (yeni motor)
     node tools/tarif/bench.js --legacy FILE [--db FILE]  -> eski index.html içindeki tarif kodu (karşılaştırma için)
       örn: git show <eski>:index.html > /tmp/i.html; git show <eski>:food-db.js > /tmp/f.js
     --json OUT    sonuçları JSON olarak yaz
     --lines       satır satır ayrıntı
     --only ID     tek tarif
     --check       en kötü hata %15'i geçerse çıkış kodu 1 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { kcalOf } = require('./reference');
const RECIPES = require('./recipes');

const ROOT = path.resolve(__dirname, '..', '..');
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? (args[i + 1] || true) : null; };

function loadDb(ctx){ vm.runInContext(fs.readFileSync(opt('--db') || path.join(ROOT, 'food-db.js'), 'utf8'), ctx); }

function newEngine(){
  const ctx = vm.createContext({ window: {}, console });
  loadDb(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'recipe-engine.js'), 'utf8'), ctx);
  const E = ctx.window.RecipeEngine;
  return { parse: (t) => E.parse(t), totals: (rows) => E.totals(rows), servings: (rows) => rows.meta && rows.meta.servings, food: (id) => E.foodById(id) };
}
function legacyEngine(file){
  const src = fs.readFileSync(file, 'utf8');
  const a = src.indexOf('function foodDb()'), b = src.indexOf('/* --- son yenenler');
  if (a < 0 || b < 0) throw new Error('eski tarif kodu bulunamadı');
  const ctx = vm.createContext({ window: {}, console });
  loadDb(ctx);
  vm.runInContext(src.slice(a, b) + '\nwindow.__L = { parseRecipe, recipeTotals, foodById };', ctx);
  const L = ctx.window.__L;
  return { parse: (t) => L.parseRecipe(t), totals: (rows) => L.recipeTotals(rows), servings: (rows) => rows.meta && rows.meta.servings, food: (id) => L.foodById(id) };
}

const norm = (s) => String(s || '').toLocaleLowerCase('tr-TR').replace(/ı/g,'i').replace(/ğ/g,'g').replace(/ü/g,'u').replace(/ş/g,'s').replace(/ö/g,'o').replace(/ç/g,'c')
  .replace(/[^a-z0-9½ ]+/g, ' ').replace(/\s+/g, ' ').trim();
const hasWords = (line, frag) => (' ' + norm(line) + ' ').indexOf(' ' + norm(frag) + ' ') >= 0;

function rowKcal(E, r){
  if (r.skip) return 0;
  if (r.ai) return r.ai.cal;
  const f = E.food(r.foodId); if (!f || !r.grams) return 0;
  return f.kcal * r.grams / 100;
}

function run(E){
  const res = [];
  for (const rc of RECIPES){
    if (opt('--only') && rc.id !== opt('--only')) continue;
    const rows = E.parse(rc.text);
    const tot = E.totals(rows);
    let exp = 0; const lines = []; let from = 0; const used = new Set();
    for (const [frag, g, key] of rc.items){
      const ek = kcalOf(key, g); exp += ek;
      let hit = -1;
      for (let i = from; i < rows.length; i++) if (!used.has(i) && hasWords(rows[i].line, frag)){ hit = i; break; }
      if (hit < 0) for (let i = 0; i < rows.length; i++) if (!used.has(i) && hasWords(rows[i].line, frag)){ hit = i; break; }
      if (hit >= 0){ used.add(hit); from = hit + 1; }
      const r = hit >= 0 ? rows[hit] : null;
      const f = r && E.food(r.foodId);
      lines.push({ frag, expG: g, expKcal: ek, gotG: r ? (r.grams || 0) : null, gotKcal: r ? rowKcal(E, r) : 0, food: f ? f.name : (r && r.skip ? '(sayılmadı)' : r ? '(eşleşmedi)' : '(SATIR YOK)') });
    }
    rows.forEach((r, i) => { if (!used.has(i)){ const k = rowKcal(E, r); const f = E.food(r.foodId); lines.push({ frag: '+ ' + r.line, expG: 0, expKcal: 0, gotG: r.grams || 0, gotKcal: k, food: f ? f.name : r.skip ? '(sayılmadı)' : '(eşleşmedi)', extra: true }); } });
    const err = exp ? (tot.cal - exp) / exp : 0;
    const serv = E.servings(rows) || null;
    res.push({ id: rc.id, exp: Math.round(exp), got: Math.round(tot.cal), err, servExp: rc.servings, servGot: serv, lines });
  }
  return res;
}

function pct(x){ return (x >= 0 ? '+' : '') + (x * 100).toFixed(1) + '%'; }
function report(res){
  console.log('tarif'.padEnd(30) + 'beklenen'.padStart(9) + 'hesap'.padStart(9) + 'hata'.padStart(9) + '  porsiyon(b/h)');
  for (const r of res){
    const sv = (r.servExp == null ? '-' : r.servExp) + '/' + (r.servGot == null ? '-' : r.servGot);
    const svBad = r.servExp != null && r.servExp !== r.servGot ? ' !' : '';
    console.log(r.id.padEnd(30) + String(r.exp).padStart(9) + String(r.got).padStart(9) + pct(r.err).padStart(9) + '  ' + sv + svBad + (Math.abs(r.err) > 0.15 ? '  <<< >15%' : Math.abs(r.err) > 0.10 ? '  < >10%' : ''));
    if (args.includes('--lines') || opt('--only')){
      for (const l of r.lines){
        const d = l.gotKcal - l.expKcal;
        if (!args.includes('--all') && Math.abs(d) < 15 && !(l.extra && l.gotKcal > 1)) continue;
        console.log('    ' + l.frag.slice(0, 44).padEnd(46) + ('b ' + Math.round(l.expG) + 'g/' + Math.round(l.expKcal)).padStart(14) + ('  h ' + (l.gotG == null ? '-' : Math.round(l.gotG)) + 'g/' + Math.round(l.gotKcal)).padStart(16) + '  ' + l.food);
      }
    }
  }
  const errs = res.map(r => Math.abs(r.err)).sort((a, b) => a - b);
  const med = errs.length ? (errs.length % 2 ? errs[(errs.length - 1) / 2] : (errs[errs.length / 2 - 1] + errs[errs.length / 2]) / 2) : 0;
  const within10 = errs.filter(e => e <= 0.10).length, within15 = errs.filter(e => e <= 0.15).length;
  const servOk = res.filter(r => r.servExp != null && r.servExp === r.servGot).length, servN = res.filter(r => r.servExp != null).length;
  console.log('\nTarif: ' + res.length + '  medyan |hata|: ' + (med * 100).toFixed(1) + '%  en kötü: ' + (errs[errs.length - 1] * 100).toFixed(1) + '%  ≤10%: ' + within10 + '  ≤15%: ' + within15 + '  porsiyon doğru: ' + servOk + '/' + servN);
  return { median: med, worst: errs[errs.length - 1], within10, within15, n: res.length, servOk, servN };
}

const E = opt('--legacy') ? legacyEngine(opt('--legacy')) : newEngine();
const res = run(E);
const sum = report(res);
if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify({ summary: sum, recipes: res.map(r => ({ id: r.id, exp: r.exp, got: r.got, err: +(r.err * 100).toFixed(1), servExp: r.servExp, servGot: r.servGot })) }, null, 1));
if (args.includes('--check') && !(sum.worst <= 0.15)) process.exit(1);
