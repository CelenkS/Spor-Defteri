/* Spor Defteri - Mutfağım arayüzü: Evde, Alınacaklar, Tarifler, Takviyeler.
   Hesapların hepsi mutfak-core.js (MutfakCore) ve takviye-core.js'te (TakviyeCore).
   index.html bu dosyayı MutfakUI.init(host) ile bağlar; host uygulamanın durumunu ve yardımcılarını verir:
   { state(), save(), render(), icon(name), esc(s), undo(text, fn), notice(text), todayKey(), dayOf(key), newId(), openFood(key, mode), copy(text) } */
(function(){
  'use strict';
  var W = window, H = null, M = null, T = null;
  /* ekran durumu (kaydedilmez) */
  var S = { open:false, view:'evde', recipe:null, serv:null, cook:null, edit:null, sEdit:null, sPick:false, sInfo:null, sDay:0, staples:null, microMode:'taken', weekOpen:false, weekRows:null, preview:'' };

  function st(){ return H.state(); }
  function kit(){ return M.ensure(st()); }
  function esc(s){ return H.esc(s); }
  function ic(n){ return H.icon(n); }
  function nf(n, d){ return Number(n).toLocaleString('tr-TR', { maximumFractionDigits: d == null ? 1 : d }); }
  function today(){ return H.todayKey(); }
  function sDayKey(){ return T.addDays(today(), S.sDay); }
  function recipes(){ return st().recipes || []; }
  function recipeById(id){ return recipes().filter(function(r){ return r.id === id; })[0] || null; }
  function sex(){ var p = st().settings && st().settings.profile; return p && p.sex === 'f' ? 'f' : 'm'; }
  function commit(){ H.save(); H.render(); }
  /* üst üste binen bildirim kalmasın */
  function notice(t){ Array.prototype.forEach.call(document.querySelectorAll('.food-notice'), function(e){ e.remove(); }); H.notice(t); }
  function plural(n, w){ return nf(n, 0) + ' ' + w; }

  /* ================= giriş noktaları ================= */
  function open(view, opts){
    S.open = true; S.view = view || S.view || 'evde';
    S.recipe = null; S.cook = null; S.edit = null; S.sEdit = null; S.sPick = false; S.sInfo = null; S.staples = null;
    if (opts && opts.recipe){ S.view = 'tarif'; S.recipe = opts.recipe; S.serv = null; }
    M.ensure(st()); T.ensure(st());
  }
  function counts(){
    var k = st().kitchen || { pantry:[], list:[] };
    var tl = st().supps ? T.dayList(st(), today()) : [];
    return { pantry:k.pantry.length, low:k.pantry.filter(M.isLow).length, list:k.list.filter(function(x){ return !x.done; }).length,
      supTotal:tl.length, supDone:tl.filter(function(x){ return x.taken; }).length, supItems:T.items(st()).length };
  }
  /* Beslenme sekmesindeki giriş kartı */
  function nutritionEntry(){
    var c = counts();
    return '<div class="mk-entry">' +
      '<button type="button" class="mk-entry-tile" data-action="mk-open" data-view="evde">' +
        '<span class="mk-entry-em" aria-hidden="true">🧺</span><span class="mk-entry-txt"><b>Mutfağım</b><small>' +
        (c.pantry ? plural(c.pantry, 'ürün evde') + (c.list ? ', ' + plural(c.list, 'alınacak') : '') : 'Evdekiler ve alışveriş listesi') + '</small></span>' +
        (c.low ? '<span class="mk-dot" aria-label="' + c.low + ' ürün az kaldı">' + c.low + '</span>' : '') + '</button>' +
      '<button type="button" class="mk-entry-tile" data-action="mk-open" data-view="takviye">' +
        '<span class="mk-entry-em" aria-hidden="true">💊</span><span class="mk-entry-txt"><b>Takviyeler</b><small>' +
        (c.supTotal ? 'Bugün ' + c.supDone + ' / ' + c.supTotal + ' alındı' : c.supItems ? 'Bugün program yok' : 'Vitamin ve takviye takibi') + '</small></span></button>' +
    '</div>';
  }
  /* Bugün sekmesindeki küçük kart: sadece takviye eklenmişse görünür */
  function homeCard(){
    if (!st().supps || !T.items(st()).length) return '';
    var l = T.dayList(st(), today());
    if (!l.length) return '';
    var done = l.filter(function(x){ return x.taken; }).length;
    return '<section class="mk-home" aria-label="Bugünkü takviyeler">' +
      '<div class="mk-home-head"><span><span aria-hidden="true">💊</span> Takviyeler</span><button type="button" class="mk-link" data-action="mk-open" data-view="takviye">' + done + ' / ' + l.length + ' ' + ic('chevronR') + '</button></div>' +
      '<div class="mk-home-chips">' + l.map(function(x){
        return '<button type="button" class="mk-hchip' + (x.taken ? ' is-on' : '') + '" data-action="mk-s-toggle" data-id="' + esc(x.item.id) + '" data-slot="' + x.slot + '" data-day="0" aria-pressed="' + x.taken + '">' +
          '<i>' + (x.taken ? ic('check') : '') + '</i>' + esc(x.item.name) + (l.filter(function(y){ return y.item.id === x.item.id; }).length > 1 ? ' <small>' + esc(T.slotInfo(x.slot).short || T.slotInfo(x.slot).label) + '</small>' : '') + '</button>';
      }).join('') + '</div></section>';
  }

  /* ================= modal ================= */
  var TABS = [ { key:'evde', label:'Evde' }, { key:'liste', label:'Alınacaklar' }, { key:'tarif', label:'Tarifler' }, { key:'takviye', label:'Takviyeler' } ];
  function render(){
    if (!S.open) return '';
    var c = counts(), body;
    if (S.view === 'liste') body = viewList();
    else if (S.view === 'tarif') body = S.recipe ? (S.cook ? viewCook() : viewRecipe()) : viewRecipes();
    else if (S.view === 'takviye') body = S.sInfo ? viewInfo() : S.sEdit ? viewSuppEdit() : S.sPick ? viewPick() : viewSupps();
    else body = S.staples ? viewStaples() : viewPantry();
    var sub = S.view === 'liste' ? (c.list ? plural(c.list, 'ürün alınacak') : 'Alışveriş listen') : S.view === 'takviye' ? 'Vitamin ve takviyeler' : S.view === 'tarif' ? 'Tariflerin ve haftalık plan' : (c.pantry ? plural(c.pantry, 'ürün evde') : 'Evdekiler');
    return '<div class="modal-overlay" data-action="close-mk"><div class="modal modal-tall mk-modal mk-v-' + S.view + '" data-action="modal-noop" role="dialog" aria-modal="true" aria-labelledby="mk-title">' +
      '<div class="modal-head"><div><div class="modal-title" id="mk-title">Mutfağım</div><div class="modal-sub">' + esc(sub) + '</div></div>' +
        '<button class="icon-btn" data-action="close-mk" aria-label="Kapat">' + ic('close') + '</button></div>' +
      '<div class="period-toggle mk-tabs" role="tablist">' + TABS.map(function(t){
        var badge = t.key === 'liste' && c.list ? '<span class="mk-tab-n">' + c.list + '</span>' : t.key === 'evde' && c.low ? '<span class="mk-tab-n is-warn">' + c.low + '</span>' : '';
        return '<button type="button" role="tab" aria-selected="' + (S.view === t.key) + '" class="period-btn' + (S.view === t.key ? ' is-active' : '') + '" data-action="mk-view" data-view="' + t.key + '">' + t.label + badge + '</button>';
      }).join('') + '</div>' +
      '<div class="mk-body">' + body + '</div>' +
    '</div></div>';
  }

  /* ================= Evde ================= */
  function qtyBadge(it){
    if (it.qty == null) return '<span class="mk-qty is-plain">Var</span>';
    if (it.qty <= 0) return '<span class="mk-qty is-out">Bitti</span>';
    return '<span class="mk-qty">' + esc(M.fmtQty(it.qty, it.unit)) + '</span>';
  }
  function expBadge(it){
    var e = M.expState(it, today());
    if (!e) return '';
    return e.k === 'gecti' ? '<span class="mk-tag is-bad">Tarihi geçti</span>' : '<span class="mk-tag is-warn">' + (e.d === 0 ? 'Bugün bozulabilir' : e.d === 1 ? 'Yarın bozulabilir' : 'Yakında bozulacak') + '</span>';
  }
  function stepOf(it){ return it.unit === 'g' || it.unit === 'ml' ? (it.qty >= 500 ? 100 : 50) : (it.unit === 'paket' || it.unit === 'kutu' || it.unit === 'kavanoz' || it.unit === 'sise') && it.qty < 1 ? 0.5 : 1; }
  function pantryRow(it){
    var low = M.isLow(it) && it.qty > 0;
    var editing = S.edit === it.id;
    var row = '<div class="mk-prow' + (it.qty === 0 ? ' is-out' : '') + (editing ? ' is-editing' : '') + '">' +
      '<button type="button" class="mk-prow-main" data-action="mk-p-edit" data-id="' + esc(it.id) + '" aria-expanded="' + editing + '">' +
        '<span class="mk-prow-name">' + esc(it.name) + '</span>' +
        '<span class="mk-prow-tags">' + (low ? '<span class="mk-tag is-warn">Az kaldı</span>' : '') + expBadge(it) + '</span></button>' +
      (it.qty != null ? '<div class="mk-step"><button type="button" data-action="mk-p-step" data-id="' + esc(it.id) + '" data-dir="-1" aria-label="' + esc(it.name) + ' azalt">−</button>' + qtyBadge(it) +
        '<button type="button" data-action="mk-p-step" data-id="' + esc(it.id) + '" data-dir="1" aria-label="' + esc(it.name) + ' arttır">+</button></div>' : qtyBadge(it)) +
    '</div>';
    if (editing) row += pantryEdit(it);
    return row;
  }
  function pantryEdit(it){
    var units = ['g', 'ml', 'adet', 'paket', 'kutu', 'kavanoz', 'sise', 'demet', 'bas'];
    if (it.unit && units.indexOf(it.unit) < 0) units.push(it.unit);
    return '<div class="mk-pedit" data-id="' + esc(it.id) + '">' +
      '<div class="mk-grid2"><label class="mk-f"><span>Miktar</span><input id="mk-pe-qty" type="text" inputmode="decimal" value="' + (it.qty == null ? '' : String(it.qty).replace('.', ',')) + '" placeholder="Boş: sadece var"></label>' +
      '<label class="mk-f"><span>Birim</span><select id="mk-pe-unit">' + units.map(function(u){ return '<option value="' + u + '"' + (u === (it.unit || 'adet') ? ' selected' : '') + '>' + esc(M.unitLabel(u)) + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="mk-grid2"><label class="mk-f"><span>Nerede</span><select id="mk-pe-area">' + M.AREAS.map(function(a){ return '<option value="' + a.key + '"' + (a.key === it.area ? ' selected' : '') + '>' + esc(a.label) + '</option>'; }).join('') + '</select></label>' +
      '<label class="mk-f"><span>Son kullanma (isteğe bağlı)</span><input id="mk-pe-exp" type="date" value="' + esc(it.exp || '') + '"></label></div>' +
      '<label class="mk-f"><span>“Az kaldı” uyarısı şu miktarın altında</span><input id="mk-pe-low" type="text" inputmode="decimal" value="' + (it.lowAt == null ? '' : String(it.lowAt).replace('.', ',')) + '" placeholder="' + (it.full ? 'Boş: ' + esc(M.fmtQty(Math.round(it.full * 0.25 * 10) / 10, it.unit)) : 'Boş bırakabilirsin') + '"></label>' +
      '<div class="mk-pedit-btns"><button type="button" class="btn btn-ghost btn-sm mk-del" data-action="mk-p-del" data-id="' + esc(it.id) + '">' + ic('trash') + ' Sil</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="mk-p-tolist" data-id="' + esc(it.id) + '">' + ic('plus') + ' Listeye ekle</button>' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="mk-p-save" data-id="' + esc(it.id) + '">Kaydet</button></div>' +
    '</div>';
  }
  function addBox(id, ph, btnAction, btnLabel){
    return '<div class="mk-add"><input id="' + id + '" type="text" autocomplete="off" enterkeyhint="done" placeholder="' + esc(ph) + '" aria-label="' + esc(ph) + '">' +
      '<button type="button" class="btn btn-primary" data-action="' + btnAction + '">' + ic('plus') + '<span>' + btnLabel + '</span></button></div>' +
      '<div class="mk-preview" id="' + id + '-pv" aria-live="polite"></div>';
  }
  function viewPantry(){
    var k = kit(), pantry = k.pantry;
    var html = addBox('mk-p-in', '6 yumurta, 1 kg tavuk, yarım paket makarna', 'mk-p-add', 'Ekle');
    if (!pantry.length){
      return html + '<div class="mk-empty"><div class="mk-empty-em" aria-hidden="true">🧺</div><h3>Evde neler var?</h3>' +
        '<p>Buzdolabındakileri ve dolaptakileri yaz. Tarif yaparken neyin eksik olduğunu, markete gidince neyi alacağını burası söyler.</p>' +
        '<button type="button" class="btn btn-primary" data-action="mk-staples">' + ic('sparkle') + ' Hızlı başla: temel mutfak listesi</button>' +
        '<p class="mk-hint">Miktarı istediğin gibi yaz: “1,5 kg”, “2 paket”, “yarım kavanoz”. Tuz, baharat gibi şeyleri miktarsız yazabilirsin.</p></div>';
    }
    var low = pantry.filter(M.isLow), exp = pantry.filter(function(p){ return M.expState(p, today()); });
    if (low.length || exp.length){
      html += '<div class="mk-alert">' +
        '<div class="mk-alert-txt">' + [low.length ? '<b>' + low.length + '</b> ürün az kaldı ya da bitti' : '', exp.length ? '<b>' + exp.length + '</b> ürünün tarihi yaklaştı' : ''].filter(Boolean).join(' · ') + '</div>' +
        (low.length ? '<button type="button" class="btn btn-ghost btn-sm" data-action="mk-p-lowtolist">' + ic('plus') + ' Az kalanları listeye ekle</button>' : '') + '</div>';
    }
    M.AREAS.forEach(function(a){
      var items = pantry.filter(function(p){ return (p.area || 'diger') === a.key; });
      if (!items.length) return;
      items.sort(function(x, y){ return x.name.localeCompare(y.name, 'tr'); });
      html += '<section class="mk-card"><h3 class="mk-card-h"><span aria-hidden="true">' + a.em + '</span>' + esc(a.label) + '<small>' + items.length + '</small></h3>' + items.map(pantryRow).join('') + '</section>';
    });
    html += '<p class="mk-foot">Satıra dokunup miktarı, yerini ve son kullanma tarihini düzenleyebilirsin.</p>';
    return html;
  }
  function viewStaples(){
    var html = '<div class="mk-subhead"><button type="button" class="icon-btn" data-action="mk-staples-cancel" aria-label="Geri">' + ic('chevronL') + '</button><div><b>Temel mutfak listesi</b><small>Evde olmayanların işaretini kaldır, miktarları sonra düzeltebilirsin</small></div></div>';
    html += '<div class="mk-card mk-checklist">' + M.STAPLES.map(function(line, i){
      var p = M.parseItem(line); if (!p) return '';
      var on = S.staples[i];
      return '<button type="button" class="mk-crow' + (on ? ' is-on' : '') + '" data-action="mk-staple-t" data-i="' + i + '" aria-pressed="' + !!on + '"><i>' + (on ? ic('check') : '') + '</i><span>' + esc(p.name) + '</span><small>' + esc(p.qty == null ? 'miktarsız' : M.fmtQty(p.qty, p.unit)) + '</small></button>';
    }).join('') + '</div>';
    var n = S.staples.filter(Boolean).length;
    html += '<div class="mk-sticky"><button type="button" class="btn btn-primary btn-block" data-action="mk-staples-add"' + (n ? '' : ' disabled') + '>' + n + ' ürünü evdekilere ekle</button></div>';
    return html;
  }

  /* ================= Alınacaklar ================= */
  function viewList(){
    var k = kit(), list = k.list;
    var done = list.filter(function(x){ return x.done; }).length, total = list.length;
    var html = addBox('mk-l-in', 'Ne alınacak? 2 kg patates, deterjan', 'mk-l-add', 'Ekle');
    if (!total){
      var low = k.pantry.filter(M.isLow).length;
      return html + '<div class="mk-empty"><div class="mk-empty-em" aria-hidden="true">🛒</div><h3>Liste boş</h3>' +
        '<p>Yapacağın tarifleri seç, evde olmayanları buraya ben ekleyeyim. Ya da yukarıya elle yaz.</p>' +
        '<div class="mk-empty-btns"><button type="button" class="btn btn-primary" data-action="mk-view" data-view="tarif">Tariflerden ekle</button>' +
        (low ? '<button type="button" class="btn btn-ghost" data-action="mk-p-lowtolist">Az kalan ' + low + ' ürünü ekle</button>' : '') + '</div></div>';
    }
    html += '<div class="mk-shop-top"><div class="mk-prog"><div class="mk-prog-txt"><b>' + done + '</b> / ' + total + ' alındı</div>' +
      '<div class="mk-prog-bar"><span style="width:' + (total ? Math.round(done / total * 100) : 0) + '%"></span></div></div>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="mk-l-share">' + ic('send') + ' Paylaş</button></div>';
    M.groupList(list).forEach(function(g){
      html += '<section class="mk-card mk-aisle' + (g.open ? '' : ' is-done') + '"><h3 class="mk-card-h"><span aria-hidden="true">' + g.aisle.em + '</span>' + esc(g.aisle.label) + '<small>' + (g.open ? g.open + ' kaldı' : 'tamam') + '</small></h3>' +
        g.items.map(function(it){
          var q = it.qty != null ? M.itemQtyText(it) : '';
          return '<div class="mk-srow' + (it.done ? ' is-done' : '') + '">' +
            '<button type="button" class="mk-srow-main" data-action="mk-l-toggle" data-id="' + esc(it.id) + '" aria-pressed="' + it.done + '">' +
              '<i class="mk-check">' + ic('check') + '</i><span class="mk-srow-txt"><span class="mk-srow-name">' + esc(it.name) + (q ? ' <em>' + esc(q) + '</em>' : '') + '</span>' +
              (it.src && it.src.length ? '<small>' + esc(it.src.join(' + ')) + '</small>' : '') + '</span></button>' +
            '<button type="button" class="mk-x" data-action="mk-l-del" data-id="' + esc(it.id) + '" aria-label="' + esc(it.name) + ' listeden çıkar">' + ic('close') + '</button></div>';
        }).join('') + '</section>';
    });
    html += '<div class="mk-sticky"><button type="button" class="btn btn-primary btn-block mk-finish" data-action="mk-l-finish"' + (done ? '' : ' disabled') + '>' + ic('check') + ' Alışveriş bitti' + (done ? ': ' + done + ' ürünü evdekilere ekle' : '') + '</button>' +
      (done ? '' : '<p class="mk-hint mk-center">Aldıklarına dokunup işaretle; bitince evdekilere eklerim.</p>') + '</div>';
    return html;
  }

  /* ================= Tarifler ================= */
  function weekOf(id){ return kit().week.filter(function(w){ return w.recipeId === id; })[0] || null; }
  function viewRecipes(){
    var rs = recipes();
    if (!rs.length){
      return '<div class="mk-empty"><div class="mk-empty-em" aria-hidden="true">📖</div><h3>Henüz kayıtlı tarifin yok</h3>' +
        '<p>Yemek ekle ekranında “Tarif” sekmesine malzemeleri yazıp kaydet. Sonra buradan malzemeler evde var mı, bakabilirsin.</p>' +
        '<button type="button" class="btn btn-primary" data-action="mk-new-recipe">' + ic('plus') + ' Tarif yaz</button></div>';
    }
    var wk = kit().week.filter(function(w){ return recipeById(w.recipeId); });
    var html = '<section class="mk-card mk-week"><h3 class="mk-card-h"><span aria-hidden="true">🗓️</span>Bu hafta yapacaklarım<small>' + (wk.length ? wk.length + ' tarif' : '') + '</small></h3>';
    if (!wk.length) html += '<p class="mk-hint">Aşağıdan tarif seç: hepsinin malzemelerini birleştirip evdekileri düşer, eksikleri tek listede toplarım.</p>';
    else {
      html += wk.map(function(w){
        var r = recipeById(w.recipeId), sv = w.servings || r.servings;
        return '<div class="mk-wrow"><span class="mk-wrow-name">' + esc(r.name) + '</span>' +
          '<div class="mk-step mk-step-sm"><button type="button" data-action="mk-w-serv" data-id="' + esc(r.id) + '" data-dir="-1" aria-label="Porsiyon azalt">−</button><span class="mk-qty">' + nf(sv) + ' porsiyon</span><button type="button" data-action="mk-w-serv" data-id="' + esc(r.id) + '" data-dir="1" aria-label="Porsiyon arttır">+</button></div>' +
          '<button type="button" class="mk-x" data-action="mk-w-toggle" data-id="' + esc(r.id) + '" aria-label="' + esc(r.name) + ' haftadan çıkar">' + ic('close') + '</button></div>';
      }).join('');
      var rows = M.weekNeeds(recipes(), wk, kit().pantry);
      var miss = rows.filter(function(r){ return r.status !== 'var'; });
      html += '<div class="mk-week-sum">' + sumChips(rows) + '</div>';
      if (miss.length){
        html += '<details class="mk-week-det"' + (S.weekOpen ? ' open' : '') + '><summary data-action="mk-w-det">Eksikleri gör</summary>' + miss.map(function(r){
          return '<div class="mk-irow is-' + r.status + '"><i aria-hidden="true">' + (r.status === 'az' ? '⚠' : '✗') + '</i><span>' + esc(r.name) + '<small>' + esc(r.src.join(' + ')) + '</small></span><b>' + esc(r.missingG != null ? M.needText(r, r.missingG) : '') + '</b></div>';
        }).join('') + '</details>';
        var listed = kit().list.filter(function(x){ return !x.done; }).map(function(x){ return x.key; });
        var notIn = miss.filter(function(r){ return listed.indexOf(r.key) < 0; }).length;
        html += notIn ? '<button type="button" class="btn btn-primary btn-block" data-action="mk-w-tolist">' + ic('plus') + ' ' + notIn + ' eksiği alışveriş listesine ekle</button>'
          : '<p class="mk-ok">' + ic('check') + ' Eksiklerin hepsi alışveriş listende.</p><button type="button" class="btn btn-ghost btn-block" data-action="mk-w-tolist">Porsiyonlara göre listeyi güncelle</button>';
      } else html += '<p class="mk-ok">' + ic('check') + ' Haftanın bütün malzemeleri evde var.</p>';
    }
    html += '</section>';
    html += '<section class="mk-card"><h3 class="mk-card-h"><span aria-hidden="true">📖</span>Tariflerin<small>' + rs.length + '</small></h3>' + rs.map(function(r){
      var inWk = !!weekOf(r.id), can = !!r.text;
      var chk = can ? M.checkRecipe(kit().pantry, r, null) : null;
      var miss = chk ? chk.filter(function(c){ return c.status !== 'var'; }).length : 0;
      return '<div class="mk-rrow"><button type="button" class="mk-rrow-main" data-action="mk-r-open" data-id="' + esc(r.id) + '">' +
          '<span class="mk-rrow-name">' + esc(r.name) + '</span><small>' + nf(r.servings) + ' porsiyon · ' + (can ? (miss ? '<span class="mk-warn-t">' + miss + ' malzeme eksik</span>' : '<span class="mk-ok-t">Malzemeler evde</span>') : 'Malzeme listesi kayıtlı değil') + '</small></button>' +
        '<button type="button" class="mk-wk-btn' + (inWk ? ' is-on' : '') + '" data-action="mk-w-toggle" data-id="' + esc(r.id) + '" aria-pressed="' + inWk + '"' + (can ? '' : ' disabled') + '>' + (inWk ? ic('check') + ' Bu hafta' : ic('plus') + ' Haftaya') + '</button></div>';
    }).join('') + '</section>';
    return html;
  }
  function sumChips(rows){
    var c = { var:0, az:0, yok:0 };
    rows.forEach(function(r){ c[r.status]++; });
    return '<span class="mk-chip is-var">✓ ' + c.var + ' var</span>' + (c.az ? '<span class="mk-chip is-az">⚠ ' + c.az + ' az</span>' : '') + (c.yok ? '<span class="mk-chip is-yok">✗ ' + c.yok + ' yok</span>' : '');
  }
  function viewRecipe(){
    var r = recipeById(S.recipe);
    if (!r){ S.recipe = null; return viewRecipes(); }
    var sv = S.serv || (weekOf(r.id) && weekOf(r.id).servings) || r.servings;
    var html = '<div class="mk-subhead"><button type="button" class="icon-btn" data-action="mk-r-back" aria-label="Tariflere dön">' + ic('chevronL') + '</button><div><b>' + esc(r.name) + '</b><small>Malzemeler evde var mı?</small></div></div>';
    if (!r.text){
      return html + '<div class="mk-empty"><p>Bu tarif eski bir sürümde kaydedildiği için malzeme listesi yok. Yemek ekle › Tarif’ten tarifi yeniden yazıp aynı adla kaydedersen burada kontrol edebilirim.</p></div>';
    }
    html += '<div class="mk-serv"><span>Kaç porsiyon yapacaksın?</span><div class="mk-step"><button type="button" data-action="mk-r-serv" data-dir="-1" aria-label="Porsiyon azalt">−</button><span class="mk-qty">' + nf(sv) + '</span><button type="button" data-action="mk-r-serv" data-dir="1" aria-label="Porsiyon arttır">+</button></div></div>';
    var chk = M.checkRecipe(kit().pantry, r, sv) || [];
    html += '<div class="mk-week-sum">' + sumChips(chk) + '</div>';
    html += '<section class="mk-card">' + chk.map(function(c){
      var need = c.g != null ? M.needText(c, c.g) : '';
      var have = c.status === 'az' && c.have != null ? 'evde ' + M.needText(c, c.have) + ', ' + M.needText(c, c.missingG) + ' eksik' : c.status === 'var' ? (c.unsure ? 'evde var (miktarı karşılaştıramadım)' : 'evde var') : 'evde yok';
      return '<div class="mk-irow is-' + c.status + '"><i aria-hidden="true">' + (c.status === 'var' ? '✓' : c.status === 'az' ? '⚠' : '✗') + '</i><span>' + esc(c.name) + '<small>' + esc(have) + '</small></span><b>' + esc(need) + '</b></div>';
    }).join('') + '</section>';
    var miss = chk.filter(function(c){ return c.status !== 'var'; }).length;
    var inWk = !!weekOf(r.id);
    html += '<div class="mk-btns">' +
      (miss ? '<button type="button" class="btn btn-primary btn-block" data-action="mk-r-tolist">' + ic('plus') + ' Eksikleri listeye ekle (' + miss + ')</button>' : '<p class="mk-ok">' + ic('check') + ' Hepsi evde, afiyet olsun.</p>') +
      '<button type="button" class="btn btn-ghost btn-block" data-action="mk-r-cook">🍳 Yaptım, kullandıklarımı evdekilerden düş</button>' +
      '<button type="button" class="btn btn-ghost btn-block" data-action="mk-w-toggle" data-id="' + esc(r.id) + '">' + (inWk ? ic('check') + ' Bu haftanın listesinde' : ic('plus') + ' Bu hafta yapacaklarıma ekle') + '</button></div>';
    return html;
  }
  function viewCook(){
    var r = recipeById(S.recipe), plan = S.cook.plan;
    var html = '<div class="mk-subhead"><button type="button" class="icon-btn" data-action="mk-cook-cancel" aria-label="Vazgeç">' + ic('chevronL') + '</button><div><b>' + esc(r ? r.name : 'Tarif') + ', ' + nf(S.cook.serv) + ' porsiyon</b><small>Evdekilerden şunları düşeceğim; istemediğinin işaretini kaldır</small></div></div>';
    if (!plan.length) return html + '<div class="mk-empty"><p>Evdekilerde bu tariften düşülecek bir şey bulamadım. Malzemeleri önce “Evde” sekmesine ekleyebilirsin.</p><button type="button" class="btn btn-ghost" data-action="mk-cook-cancel">Geri dön</button></div>';
    html += '<section class="mk-card mk-checklist">' + plan.map(function(ch, i){
      var on = S.cook.acc[i];
      return '<button type="button" class="mk-crow' + (on ? ' is-on' : '') + '" data-action="mk-cook-t" data-i="' + i + '" aria-pressed="' + !!on + '"><i>' + (on ? ic('check') : '') + '</i><span>' + esc(ch.name) + '</span>' +
        '<small>' + esc(M.fmtQty(ch.before, ch.unit)) + ' → <b>' + esc(ch.after > 0 ? M.fmtQty(ch.after, ch.unit) : 'bitti') + '</b></small></button>';
    }).join('') + '</section>';
    var n = S.cook.acc.filter(Boolean).length;
    html += '<div class="mk-sticky"><button type="button" class="btn btn-primary btn-block" data-action="mk-cook-ok"' + (n ? '' : ' disabled') + '>' + ic('check') + ' Onayla, ' + n + ' üründen düş</button>' +
      '<p class="mk-hint mk-center">Öğünlerine eklemek istersen Yemek ekle › Tariflerin’den porsiyonunu seç.</p></div>';
    return html;
  }

  /* ================= Takviyeler ================= */
  function supMacroLine(it){
    if (!T.hasCal(it)) return '';
    return nf(it.kcal, 0) + ' kcal' + (it.p ? ', P ' + nf(it.p) + ' g' : '') + (it.c ? ', K ' + nf(it.c) + ' g' : '') + (it.f ? ', Y ' + nf(it.f) + ' g' : '');
  }
  function schedText(it){
    var DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
    var d = it.days && it.days.length && it.days.length < 7 ? [1, 2, 3, 4, 5, 6, 0].filter(function(x){ return it.days.indexOf(x) >= 0; }).map(function(x){ return DAYS[x]; }).join(', ') : 'Her gün';
    return d + ' · ' + it.slots.map(function(s){ return T.slotInfo(s).label.toLocaleLowerCase('tr-TR'); }).join(', ');
  }
  function viewSupps(){
    var items = T.items(st());
    if (!items.length){
      return '<div class="mk-empty"><div class="mk-empty-em" aria-hidden="true">💊</div><h3>Takviyelerini takip et</h3>' +
        '<p>Kullandığın vitamin ve takviyeleri ekle; her gün işaretle. Whey, gainer, kolajen, balık yağı gibi kalorisi olanlar günün kalori ve makrolarına kendiliğinden eklenir.</p>' +
        '<button type="button" class="btn btn-primary" data-action="mk-s-pick">' + ic('plus') + ' Takviye ekle</button></div>' + libraryList() + disclaimer();
    }
    var key = sDayKey(), list = T.dayList(st(), key);
    var dl = S.sDay === 0 ? 'Bugün' : S.sDay === -1 ? 'Dün' : (function(){ var d = key.split('-'); return Number(d[2]) + '.' + d[1]; })();
    var html = '<section class="mk-card mk-today"><div class="mk-today-h"><button type="button" class="icon-btn mk-dnav" data-action="mk-s-day" data-dir="-1" aria-label="Önceki gün"' + (S.sDay <= -6 ? ' disabled' : '') + '>' + ic('chevronL') + '</button>' +
      '<h3>' + dl + '<small>' + list.filter(function(x){ return x.taken; }).length + ' / ' + list.length + '</small></h3>' +
      '<button type="button" class="icon-btn mk-dnav" data-action="mk-s-day" data-dir="1" aria-label="Sonraki gün"' + (S.sDay >= 0 ? ' disabled' : '') + '>' + ic('chevronR') + '</button></div>';
    if (!list.length) html += '<p class="mk-hint mk-center">Bu gün için programda takviye yok.</p>';
    html += list.map(function(x){
      var it = x.item, sk = T.streak(st(), it, today()), mac = supMacroLine(it);
      var dupNote = x.taken && st().days[key] && st().days[key].supps && st().days[key].supps[x.ref] === 2 ? 'Öğünlerinde zaten vardı, kalorisi ikinci kez eklenmedi' : '';
      return '<button type="button" class="mk-sup' + (x.taken ? ' is-on' : '') + '" data-action="mk-s-toggle" data-id="' + esc(it.id) + '" data-slot="' + x.slot + '" data-day="' + S.sDay + '" aria-pressed="' + x.taken + '">' +
        '<i class="mk-check">' + ic('check') + '</i><span class="mk-sup-txt"><span class="mk-sup-name">' + esc(it.name) + ' <em>' + esc(T.doseText(it)) + '</em></span>' +
        '<small>' + esc(T.slotInfo(x.slot).label) + (mac ? ' · ' + esc(mac) : '') + (dupNote ? ' · ' + esc(dupNote) : '') + '</small></span>' +
        (sk > 1 ? '<span class="mk-streak" title="Art arda gün">🔥 ' + sk + '</span>' : '') + '</button>';
    }).join('');
    var cal = calFromSupps(key);
    if (cal.cal > 0) html += '<div class="mk-supcal">Takviyelerden ' + (S.sDay === 0 ? 'bugün' : 'bu gün') + ' <b>' + nf(cal.cal, 0) + ' kcal</b>, ' + nf(cal.p) + ' g protein, ' + nf(cal.k) + ' g karbonhidrat, ' + nf(cal.f) + ' g yağ. Beslenme toplamına dahil.</div>';
    html += '</section>';
    html += warningsCard(key) + microCard(key);
    html += '<section class="mk-card"><h3 class="mk-card-h"><span aria-hidden="true">🧾</span>Takviyelerim<small>' + items.length + '</small></h3>' + items.map(suppCard).join('') +
      '<button type="button" class="btn btn-ghost btn-block mk-addsup" data-action="mk-s-pick">' + ic('plus') + ' Takviye ekle</button></section>';
    html += libraryList() + disclaimer();
    return html;
  }
  function calFromSupps(key){
    var d = st().days[key], t = { cal:0, p:0, k:0, f:0 };
    (d && d.nutrition || []).forEach(function(n){ if (n.suppRef){ t.cal += +n.calories || 0; t.p += +n.protein || 0; t.k += +n.carb || 0; t.f += +n.fat || 0; } });
    return t;
  }
  function suppCard(it){
    var td = today(), sk = T.streak(st(), it, td), ad = T.adherence(st(), it, td, 30), bx = T.boxStatus(st(), it, td), hist = T.history(st(), it, td, 28);
    var L = T.libInfo(it.libId);
    return '<div class="mk-scard' + (it.paused ? ' is-paused' : '') + '">' +
      '<button type="button" class="mk-scard-main" data-action="mk-s-edit" data-id="' + esc(it.id) + '">' +
        '<span class="mk-scard-top"><b>' + esc(it.name) + '</b><span>' + esc(T.doseText(it)) + '</span></span>' +
        '<small>' + (it.paused ? 'Duraklatıldı' : esc(schedText(it))) + (T.hasCal(it) ? ' · ' + esc(supMacroLine(it)) : '') + '</small>' +
        '<span class="mk-hist" aria-label="Son 4 hafta">' + hist.map(function(h){ return '<i class="is-' + (h.key === td && h.status !== 'taken' && h.status !== 'off' ? 'pending' : h.status) + (h.key === td ? ' is-today' : '') + '"></i>'; }).join('') + '</span>' +
        '<span class="mk-scard-stats"><span>🔥 <b>' + sk + '</b> gün seri</span><span>Son 30 gün <b>' + (ad.pct == null ? '—' : '%' + ad.pct) + '</b></span>' +
          (bx ? '<span class="' + (bx.low ? 'mk-warn-t' : '') + '">Kutuda <b>' + nf(bx.left, 0) + '</b> · ' + (bx.daysLeft != null ? bx.daysLeft + ' gün kaldı' : '') + '</span>' : '') + '</span></button>' +
      (bx && bx.low ? '<div class="mk-scard-low"><span>Kutu bitmek üzere.</span><button type="button" class="btn btn-ghost btn-sm" data-action="mk-s-tolist" data-id="' + esc(it.id) + '">' + ic('plus') + ' Alınacaklara ekle</button></div>' : '') +
      (L ? '<button type="button" class="mk-link mk-scard-info" data-action="mk-s-info" data-id="' + L.id + '">Bilgi: ' + esc(T.EV_LABEL[L.ev]) + ' ' + ic('chevronR') + '</button>' : '') +
    '</div>';
  }
  function warningsCard(key){
    var w = T.warnings(st(), key);
    if (!w.length) return '';
    return '<section class="mk-card mk-warn" role="alert"><h3 class="mk-card-h"><span aria-hidden="true">⚠️</span>Üst sınırın üzerinde</h3>' + w.map(function(x){
      return '<p><b>' + esc(x.label) + ':</b> programına göre günde ' + nf(x.total) + ' ' + esc(x.unit) + ' (üst sınır ' + nf(x.ul) + ' ' + esc(x.unit) + '). Kaynak: ' + esc(x.from.join(', ')) + '. ' + esc(x.note || '') + '</p>';
    }).join('') + '<p class="mk-hint">Dozu düşürmeyi ya da doktoruna danışmayı düşün. Kan değerlerine göre doktorun daha yüksek doz vermiş olabilir.</p></section>';
  }
  function microCard(key){
    var mode = S.microMode, t = T.microTotals(st(), key, mode), keys = T.MICROS.filter(function(m){ return t[m.key] > 0; });
    var anyPlan = Object.keys(T.microTotals(st(), key, 'plan')).length;
    if (!anyPlan) return '';
    /* henüz bir şey işaretlenmediyse boş göstermek yerine programdakini soluk göster */
    var ghost = false;
    if (!keys.length && mode === 'taken'){ ghost = true; t = T.microTotals(st(), key, 'plan'); keys = T.MICROS.filter(function(m){ return t[m.key] > 0; }); }
    var sx = sex();
    var html = '<section class="mk-card mk-micro"><h3 class="mk-card-h"><span aria-hidden="true">🧪</span>Vitamin ve mineraller</h3>' +
      '<div class="mk-seg" role="group" aria-label="Gösterim"><button type="button" class="' + (S.microMode === 'taken' ? 'is-on' : '') + '" data-action="mk-s-micro" data-m="taken" aria-pressed="' + (S.microMode === 'taken') + '">Alınan</button><button type="button" class="' + (S.microMode === 'plan' ? 'is-on' : '') + '" data-action="mk-s-micro" data-m="plan" aria-pressed="' + (S.microMode === 'plan') + '">Programdaki</button></div>';
    if (ghost) html += '<p class="mk-hint">Henüz işaretlenen yok; programına göre alacakların:</p>';
    html += '<div class="' + (ghost ? 'mk-ghost' : '') + '">' + keys.map(function(m){
      var v = t[m.key], rda = T.rdaFor(m, sx), ul = m.ul;
      var max = Math.max(ul || 0, rda || 0, v) * 1.05, over = ul && v > ul;
      var pct = rda ? Math.round(v / rda * 100) : null;
      return '<div class="mk-mrow' + (over ? ' is-over' : '') + '"><div class="mk-mrow-top"><span>' + esc(m.label) + '</span><b>' + nf(v) + ' ' + esc(m.unit) + (pct != null && !m.ref ? '<small>' + (pct >= 200 ? 'önerinin ' + nf(pct / 100, 1) + ' katı' : 'önerinin %' + nf(pct, 0) + ' kadarı') + '</small>' : m.ref && rda ? '<small>hedef ' + nf(rda) + '-500</small>' : '') + '</b></div>' +
        '<div class="mk-mbar"><span style="width:' + Math.min(100, v / max * 100).toFixed(1) + '%"></span>' +
          (rda ? '<i class="mk-mk-rda" style="left:' + (rda / max * 100).toFixed(1) + '%" title="Öneri"></i>' : '') +
          (ul ? '<i class="mk-mk-ul" style="left:' + Math.min(100, ul / max * 100).toFixed(1) + '%" title="Üst sınır"></i>' : '') + '</div>' +
        '<div class="mk-mrow-foot">' + (rda ? 'Öneri ' + nf(rda) + ' ' + esc(m.unit) : '') + (ul ? (rda ? ' · ' : '') + 'üst sınır ' + nf(ul) + ' ' + esc(m.unit) : '') + '</div></div>';
    }).join('') + '</div>';
    html += '<p class="mk-hint">Sadece takviyelerden gelenler; besinlerden gelenler bu toplamda yok. Öneri değerleri ' + (sx === 'f' ? 'kadın' : 'erkek') + ', 19-50 yaş içindir' + (st().settings.profile && st().settings.profile.sex ? '' : ' (profilinde cinsiyet seçince ona göre gösterilir)') + '.</p></section>';
    return html;
  }
  function libraryList(){
    return '<details class="mk-card mk-lib"><summary><span aria-hidden="true">📚</span> Bilgi kitaplığı<small>' + T.LIB.length + ' takviye ve vitamin</small></summary>' +
      T.LIB.map(function(L){ return '<button type="button" class="mk-librow" data-action="mk-s-info" data-id="' + L.id + '"><span>' + esc(L.name) + '</span><span class="mk-ev is-' + L.ev + '">' + esc(T.EV_LABEL[L.ev]) + '</span></button>'; }).join('') + '</details>';
  }
  function disclaimer(){ return '<p class="mk-disc">' + esc(T.DISCLAIMER) + '</p>'; }
  function viewInfo(){
    var L = T.libInfo(S.sInfo);
    if (!L){ S.sInfo = null; return viewSupps(); }
    var mine = T.items(st()).some(function(x){ return x.libId === L.id; });
    var html = '<div class="mk-subhead"><button type="button" class="icon-btn" data-action="mk-s-info-close" aria-label="Geri">' + ic('chevronL') + '</button><div><b>' + esc(L.name) + '</b><small><span class="mk-ev is-' + L.ev + '">' + esc(T.EV_LABEL[L.ev]) + '</span>' + (L.evNote ? ' ' + esc(L.evNote) : '') + '</small></div></div>';
    html += '<section class="mk-card mk-info">' +
      '<h4>Ne işe yarar?</h4><p>' + esc(L.what) + '</p>' +
      '<h4>Tipik doz</h4><p>' + esc(L.dosage) + '</p>' +
      (L.kcal ? '<h4>Kalorisi</h4><p>' + esc(L.serving || T.doseText(L)) + ': yaklaşık ' + nf(L.kcal, 0) + ' kcal, ' + nf(L.p) + ' g protein, ' + nf(L.c) + ' g karbonhidrat, ' + nf(L.f) + ' g yağ. İşaretleyince günün beslenmesine eklenir.</p>' : '') +
      '<h4>Dikkat</h4><p>' + esc(L.caution) + '</p>' +
      '<h4>Etkileşimler</h4><p>' + esc(L.interact) + '</p>' +
      '<h4>Kimler doktora sormalı?</h4><p>' + esc(L.doctor) + '</p></section>';
    html += disclaimer();
    html += '<div class="mk-btns">' + (mine ? '<p class="mk-ok">' + ic('check') + ' Takviyelerinde var.</p>' : '<button type="button" class="btn btn-primary btn-block" data-action="mk-s-new" data-lib="' + L.id + '">' + ic('plus') + ' Takviyelerime ekle</button>') + '</div>';
    return html;
  }
  function viewPick(){
    var mine = T.items(st()).map(function(x){ return x.libId; });
    var html = '<div class="mk-subhead"><button type="button" class="icon-btn" data-action="mk-s-pick-close" aria-label="Geri">' + ic('chevronL') + '</button><div><b>Takviye ekle</b><small>Listeden seç ya da kendin yaz</small></div></div>';
    html += '<div class="mk-add"><input id="mk-s-custom" type="text" autocomplete="off" placeholder="Kendi takviyen: ör. Proteinli gummy" aria-label="Kendi takviyen"><button type="button" class="btn btn-primary" data-action="mk-s-new-custom">' + ic('plus') + '<span>Ekle</span></button></div>';
    html += '<div class="mk-pick">' + T.LIB.map(function(L){
      var have = mine.indexOf(L.id) >= 0;
      return '<button type="button" class="mk-pickrow" data-action="mk-s-new" data-lib="' + L.id + '"' + (have ? ' disabled' : '') + '><span><b>' + esc(L.name) + '</b><small>' + esc(T.doseText(L)) + (L.kcal ? ' · ' + nf(L.kcal, 0) + ' kcal' : '') + '</small></span>' +
        (have ? '<span class="mk-ok-t">Ekli</span>' : '<span class="mk-ev is-' + L.ev + '">' + esc(T.EV_LABEL[L.ev]) + '</span>') + '</button>';
    }).join('') + '</div>' + disclaimer();
    return html;
  }
  function viewSuppEdit(){
    var it = S.sEdit.item, L = T.libInfo(it.libId), isNew = S.sEdit.isNew;
    var DAYS = [[1, 'Pzt'], [2, 'Sal'], [3, 'Çar'], [4, 'Per'], [5, 'Cum'], [6, 'Cmt'], [0, 'Paz']];
    var microKeys = Object.keys(it.micros || {});
    var shown = T.MICROS.filter(function(m){ return microKeys.indexOf(m.key) >= 0 || S.sEdit.allMicros; });
    var html = '<div class="mk-subhead"><button type="button" class="icon-btn" data-action="mk-s-edit-cancel" aria-label="Vazgeç">' + ic('chevronL') + '</button><div><b>' + (isNew ? 'Yeni takviye' : esc(it.name)) + '</b><small>' + (L ? esc(L.name) + ' · ' + esc(T.EV_LABEL[L.ev]) : 'Kendi takviyen') + '</small></div></div>';
    html += '<div class="mk-form">' +
      '<label class="mk-f"><span>Adı</span><input id="mk-se-name" type="text" value="' + esc(it.name) + '" maxlength="60"></label>' +
      '<div class="mk-grid2"><label class="mk-f"><span>Bir alımda doz</span><input id="mk-se-dose" type="text" inputmode="decimal" value="' + String(it.dose).replace('.', ',') + '"></label>' +
      '<label class="mk-f"><span>Birim</span><select id="mk-se-unit">' + T.UNITS.concat(T.UNITS.indexOf(it.unit) < 0 ? [it.unit] : []).map(function(u){ return '<option' + (u === it.unit ? ' selected' : '') + '>' + esc(u) + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="mk-f"><span>Ne zaman?</span><div class="mk-chips" role="group" aria-label="Ne zaman">' + T.SLOTS.map(function(s){ var on = it.slots.indexOf(s.key) >= 0; return '<button type="button" class="mk-tchip' + (on ? ' is-on' : '') + '" data-action="mk-se-slot" data-slot="' + s.key + '" aria-pressed="' + on + '">' + esc(s.label) + '</button>'; }).join('') + '</div></div>' +
      '<div class="mk-f"><span>Hangi günler? <small>Hiçbiri seçili değilse her gün</small></span><div class="mk-chips mk-days" role="group" aria-label="Günler">' + DAYS.map(function(d){ var on = it.days.indexOf(d[0]) >= 0; return '<button type="button" class="mk-tchip' + (on ? ' is-on' : '') + '" data-action="mk-se-day" data-d="' + d[0] + '" aria-pressed="' + on + '">' + d[1] + '</button>'; }).join('') + '</div></div>' +
      '<fieldset class="mk-fs"><legend>Kalori ve makrolar, bir alımda</legend><p class="mk-hint">İşaretlediğinde günün beslenmesine eklenir. Kalorisi yoksa 0 bırak.' + (L && L.kcal ? ' Varsayılan: ' + esc(L.serving || '') + '.' : '') + '</p>' +
        '<div class="mk-grid4">' + [['kcal', 'kcal'], ['p', 'Protein g'], ['c', 'Karb. g'], ['f', 'Yağ g']].map(function(x){ return '<label class="mk-f"><span>' + x[1] + '</span><input id="mk-se-' + x[0] + '" type="text" inputmode="decimal" value="' + String(it[x[0]] || 0).replace('.', ',') + '"></label>'; }).join('') + '</div></fieldset>' +
      '<fieldset class="mk-fs"><legend>Vitamin ve mineral içeriği, bir alımda</legend>' + (L && L.microsTypical ? '<p class="mk-hint">Tipik bir ürünün değerleri yazılı; kendi etiketine göre düzelt.</p>' : '') +
        (shown.length ? '<div class="mk-grid2">' + shown.map(function(m){ return '<label class="mk-f"><span>' + esc(m.label) + ' (' + esc(m.unit) + ')</span><input data-micro="' + m.key + '" type="text" inputmode="decimal" value="' + (it.micros[m.key] ? String(it.micros[m.key]).replace('.', ',') : '') + '" placeholder="0"></label>'; }).join('') + '</div>' : '') +
        (S.sEdit.allMicros ? '' : '<button type="button" class="mk-link" data-action="mk-se-micros">' + (shown.length ? 'Başka içerik ekle' : 'İçerik ekle (D vitamini, demir, çinko…)') + '</button>') + '</fieldset>' +
      '<fieldset class="mk-fs"><legend>Kutu takibi</legend><div class="mk-grid2"><label class="mk-f"><span>Kutuda kaç alım var?</span><input id="mk-se-box" type="text" inputmode="numeric" value="' + (it.box ? it.box.size : '') + '" placeholder="Boş: takip etme"></label>' +
        (!isNew && it.box ? '<div class="mk-f"><span>&nbsp;</span><button type="button" class="btn btn-ghost btn-sm" data-action="mk-se-newbox">Yeni kutu açtım</button></div>' : '') + '</div>' +
        (it.box && it.box.since ? '<p class="mk-hint">' + esc(it.box.since.split('-').reverse().join('.')) + ' tarihinden beri sayılıyor.</p>' : '') + '</fieldset>' +
      (L ? '<button type="button" class="mk-link" data-action="mk-s-info" data-id="' + L.id + '">Bilgi kitaplığında oku ' + ic('chevronR') + '</button>' : '') +
    '</div>';
    html += '<div class="mk-sticky mk-sticky-row">' +
      (isNew ? '' : '<button type="button" class="btn btn-ghost" data-action="mk-se-del">' + ic('trash') + ' Sil</button><button type="button" class="btn btn-ghost" data-action="mk-se-pause">' + (it.paused ? 'Devam et' : 'Duraklat') + '</button>') +
      '<button type="button" class="btn btn-primary mk-grow" data-action="mk-se-save">' + (isNew ? 'Ekle' : 'Kaydet') + '</button></div>';
    return html;
  }
  function readForm(){
    var it = S.sEdit.item;
    function v(id){ var el = document.getElementById(id); return el ? el.value : null; }
    function n(id, d){ var x = parseFloat(String(v(id) == null ? '' : v(id)).replace(',', '.')); return isFinite(x) && x >= 0 ? x : d; }
    var nm = (v('mk-se-name') || '').trim(); if (nm) it.name = nm.slice(0, 60);
    it.dose = n('mk-se-dose', it.dose) || it.dose; var u = v('mk-se-unit'); if (u) it.unit = u;
    ['kcal', 'p', 'c', 'f'].forEach(function(k){ it[k] = Math.min(5000, n('mk-se-' + k, 0)); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-micro]'), function(el){
      var x = parseFloat(String(el.value).replace(',', '.')); var k = el.getAttribute('data-micro');
      if (isFinite(x) && x > 0) it.micros[k] = x; else delete it.micros[k];
    });
    var bx = n('mk-se-box', 0);
    if (bx > 0) it.box = { size:Math.round(bx), since: it.box && it.box.since || today() }; else it.box = null;
  }

  /* ================= olaylar ================= */
  function findP(id){ return kit().pantry.filter(function(p){ return p.id === id; })[0]; }
  function addPantryText(text){
    var parts = String(text || '').split(/\n|;|,\s+/).map(function(s){ return s.trim(); }).filter(Boolean);
    var added = [];
    parts.forEach(function(p){ var it = M.parseItem(p); if (it) added.push(M.addToPantry(kit().pantry, it)); });
    return added;
  }
  function addListText(text){
    var parts = String(text || '').split(/\n|;|,\s+/).map(function(s){ return s.trim(); }).filter(Boolean), n = 0;
    parts.forEach(function(p){ var it = M.manualItem(p); if (it){ M.addToList(kit().list, it); n++; } });
    return n;
  }
  function lowToList(){
    var n = 0;
    kit().pantry.filter(M.isLow).forEach(function(p){
      var want = p.full && p.qty != null ? Math.max(0, p.full - p.qty) : null;
      if (want != null && (p.unit === 'g' || p.unit === 'ml')) want = M.roundBuy(want);
      else if (want != null) want = Math.ceil(want);
      M.addToList(kit().list, { id:M.newId(), name:p.name, foodId:p.foodId, key:M.keyOf(p.foodId, p.name), qty: want || null, unit: want ? p.unit : null, gpu:p.gpu, g:null,
        aisle:M.aisleOf(p.name, p.foodId), done:false, src:['Az kaldı'], manual:false, wk:false, at:Date.now() });
      n++;
    });
    return n;
  }
  function snapshot(){ return JSON.stringify({ k:st().kitchen, s:st().supps }); }
  function restore(snap){ var o = JSON.parse(snap); st().kitchen = o.k; st().supps = o.s; commit(); }
  function input(id){ var el = document.getElementById(id); return el ? el.value : ''; }
  function focusLater(id){ setTimeout(function(){ var el = document.getElementById(id); if (el && window.innerWidth > 700) el.focus(); }, 0); }

  function toggleSupp(id, slot, dayOff){
    var it = T.itemById(st(), id); if (!it) return;
    var key = T.addDays(today(), dayOff || 0);
    if (T.isTaken(st(), key, it, slot)){ T.untake(st(), key, it, slot); commit(); return; }
    var r = T.take(st(), key, it, slot, H.dayOf, H.newId);
    commit();
    if (r.dup) notice(it.name + ' öğünlerinde zaten kayıtlı; kalorisi ikinci kez eklenmedi.');
    else if (r.entry) notice(it.name + ': ' + nf(r.entry.calories, 0) + ' kcal günün beslenmesine eklendi.');
  }

  function handle(action, btn){
    if (action === 'close-mk'){ if (!S.open) return false; S.open = false; H.render(); return true; }
    if (!action || action.indexOf('mk-') !== 0) return false;
    var id = btn.getAttribute('data-id');
    var k;
    switch (action){
      case 'mk-open': open(btn.getAttribute('data-view')); H.render(); return true;
      case 'mk-open-recipe': open('tarif', { recipe:id }); H.render(); return true;
      case 'mk-view': S.view = btn.getAttribute('data-view'); S.recipe = null; S.cook = null; S.edit = null; S.sEdit = null; S.sPick = false; S.sInfo = null; S.staples = null; H.render(); return true;
      /* evde */
      case 'mk-p-add': {
        var t = input('mk-p-in'); if (!t.trim()){ focusLater('mk-p-in'); return true; }
        var added = addPantryText(t); commit();
        if (added.length) notice(added.length === 1 ? added[0].name + ' evdekilere eklendi' : added.length + ' ürün evdekilere eklendi');
        focusLater('mk-p-in'); return true;
      }
      case 'mk-p-edit': S.edit = S.edit === id ? null : id; H.render(); return true;
      case 'mk-p-step': {
        var p = findP(id); if (!p || p.qty == null) return true;
        var dir = Number(btn.getAttribute('data-dir')), step = stepOf(p);
        p.qty = Math.max(0, Math.round((p.qty + dir * step) * 100) / 100);
        if (dir > 0 && p.qty > (p.full || 0)) p.full = p.qty;
        commit(); return true;
      }
      case 'mk-p-save': {
        var pe = findP(id); if (!pe) return true;
        var qs = input('mk-pe-qty').trim(), q = parseFloat(qs.replace(',', '.'));
        var un = input('mk-pe-unit') || pe.unit;
        if (un !== pe.unit){ pe.gpu = un === 'g' ? 1 : un === 'ml' ? (pe.unit === 'ml' ? pe.gpu : 1) : (pe.unit === un ? pe.gpu : null); }
        pe.unit = un;
        pe.qty = qs === '' ? null : (isFinite(q) && q >= 0 ? q : pe.qty);
        if (pe.qty != null && (pe.full == null || pe.qty > pe.full)) pe.full = pe.qty;
        pe.area = input('mk-pe-area') || pe.area;
        var ex = input('mk-pe-exp'); pe.exp = /^\d{4}-\d{2}-\d{2}$/.test(ex) ? ex : null;
        var ls = input('mk-pe-low').trim(), lv = parseFloat(ls.replace(',', '.')); pe.lowAt = ls !== '' && isFinite(lv) && lv >= 0 ? lv : null;
        S.edit = null; commit(); return true;
      }
      case 'mk-p-del': {
        var snap = snapshot(), pd = findP(id); if (!pd) return true;
        kit().pantry = kit().pantry.filter(function(x){ return x.id !== id; }); S.edit = null; commit();
        H.undo(pd.name + ' silindi', function(){ restore(snap); }); return true;
      }
      case 'mk-p-tolist': {
        var pl = findP(id); if (!pl) return true;
        M.addToList(kit().list, { id:M.newId(), name:pl.name, foodId:pl.foodId, key:M.keyOf(pl.foodId, pl.name), qty:null, unit:null, gpu:pl.gpu, g:null, aisle:M.aisleOf(pl.name, pl.foodId), done:false, src:[], manual:true, wk:false, at:Date.now() });
        S.edit = null; commit(); notice(pl.name + ' alınacaklara eklendi'); return true;
      }
      case 'mk-p-lowtolist': { var nl = lowToList(); commit(); notice(nl + ' ürün alınacaklara eklendi'); return true; }
      case 'mk-staples': S.staples = M.STAPLES.map(function(){ return true; }); H.render(); return true;
      case 'mk-staples-cancel': S.staples = null; H.render(); return true;
      case 'mk-staple-t': { var si = Number(btn.getAttribute('data-i')); S.staples[si] = !S.staples[si]; H.render(); return true; }
      case 'mk-staples-add': {
        var lines = M.STAPLES.filter(function(_, i){ return S.staples[i]; });
        lines.forEach(function(l){ var it = M.parseItem(l); if (it) M.addToPantry(kit().pantry, it); });
        S.staples = null; commit(); notice(lines.length + ' ürün evdekilere eklendi'); return true;
      }
      /* liste */
      case 'mk-l-add': { var lt = input('mk-l-in'); if (!lt.trim()){ focusLater('mk-l-in'); return true; } addListText(lt); commit(); focusLater('mk-l-in'); return true; }
      case 'mk-l-toggle': { var li = kit().list.filter(function(x){ return x.id === id; })[0]; if (li){ li.done = !li.done; commit(); } return true; }
      case 'mk-l-del': {
        var snap2 = snapshot(), ld = kit().list.filter(function(x){ return x.id === id; })[0]; if (!ld) return true;
        kit().list = kit().list.filter(function(x){ return x.id !== id; }); commit();
        H.undo(ld.name + ' listeden çıkarıldı', function(){ restore(snap2); }); return true;
      }
      case 'mk-l-finish': {
        var snap3 = snapshot(), nb = M.finishShopping(kit()); commit();
        H.undo(nb + ' ürün evdekilere eklendi', function(){ restore(snap3); }); return true;
      }
      case 'mk-l-share': {
        var txt = M.shareText(kit().list);
        if (navigator.share){ navigator.share({ text:txt }).catch(function(){}); }
        else H.copy(txt).then(function(){ notice('Liste kopyalandı; WhatsApp’a yapıştırabilirsin'); }, function(){ notice('Kopyalanamadı'); });
        return true;
      }
      /* tarifler */
      case 'mk-new-recipe': S.open = false; H.openFood(today(), 'recipe'); H.render(); return true;
      case 'mk-r-open': S.recipe = id; S.serv = null; S.cook = null; H.render(); return true;
      case 'mk-r-back': S.recipe = null; S.cook = null; H.render(); return true;
      case 'mk-r-serv': {
        var rr = recipeById(S.recipe); if (!rr) return true;
        var cur = S.serv || (weekOf(rr.id) && weekOf(rr.id).servings) || rr.servings;
        S.serv = Math.max(0.5, Math.min(40, cur + Number(btn.getAttribute('data-dir')) * (cur < 2 ? 0.5 : 1))); H.render(); return true;
      }
      case 'mk-r-tolist': {
        var r2 = recipeById(S.recipe); if (!r2) return true;
        var chk = M.checkRecipe(kit().pantry, r2, S.serv || r2.servings) || [];
        var miss = M.missingFromCheck(chk, r2.name);
        miss.forEach(function(it){ M.addToList(kit().list, it); });
        commit(); notice(miss.length + ' eksik alınacaklara eklendi'); return true;
      }
      case 'mk-r-cook': {
        var r3 = recipeById(S.recipe); if (!r3) return true;
        var sv = S.serv || (weekOf(r3.id) && weekOf(r3.id).servings) || r3.servings;
        var plan = M.cookPlan(kit().pantry, r3, sv) || [];
        S.cook = { plan:plan, acc:plan.map(function(){ return true; }), serv:sv }; H.render(); return true;
      }
      case 'mk-cook-t': { var ci = Number(btn.getAttribute('data-i')); S.cook.acc[ci] = !S.cook.acc[ci]; H.render(); return true; }
      case 'mk-cook-cancel': S.cook = null; H.render(); return true;
      case 'mk-cook-ok': {
        var snap4 = snapshot(), accIdx = [];
        S.cook.acc.forEach(function(a, i){ if (a) accIdx.push(i); });
        var nc = M.applyCook(kit().pantry, S.cook.plan, accIdx);
        var rn = recipeById(S.recipe); S.cook = null; commit();
        H.undo((rn ? rn.name + ': ' : '') + nc + ' üründen düşüldü', function(){ restore(snap4); }); return true;
      }
      case 'mk-w-toggle': {
        k = kit(); var w = weekOf(id);
        if (w) k.week = k.week.filter(function(x){ return x.recipeId !== id; });
        else { var rw = recipeById(id); if (rw && rw.text) k.week.push({ recipeId:id, servings: S.recipe === id && S.serv ? S.serv : rw.servings }); }
        commit(); return true;
      }
      case 'mk-w-serv': { var ww = weekOf(id), rs = recipeById(id); if (!ww || !rs) return true; var c0 = ww.servings || rs.servings; ww.servings = Math.max(0.5, Math.min(40, c0 + Number(btn.getAttribute('data-dir')) * (c0 < 2 ? 0.5 : 1))); commit(); return true; }
      case 'mk-w-det': S.weekOpen = !S.weekOpen; return false;
      case 'mk-w-tolist': {
        var wk = kit().week.filter(function(x){ return recipeById(x.recipeId); });
        var rows = M.weekNeeds(recipes(), wk, kit().pantry);
        var na = M.rebuildWeekList(kit().list, rows);
        commit(); notice(na + ' malzeme alınacaklara eklendi'); return true;
      }
      /* takviyeler */
      case 'mk-s-toggle': toggleSupp(id, btn.getAttribute('data-slot'), Number(btn.getAttribute('data-day')) || 0); return true;
      case 'mk-s-day': S.sDay = Math.max(-6, Math.min(0, S.sDay + Number(btn.getAttribute('data-dir')))); H.render(); return true;
      case 'mk-s-micro': S.microMode = btn.getAttribute('data-m'); H.render(); return true;
      case 'mk-s-pick': S.sPick = true; S.sInfo = null; H.render(); return true;
      case 'mk-s-pick-close': S.sPick = false; H.render(); return true;
      case 'mk-s-info': S.sInfo = id; H.render(); return true;
      case 'mk-s-info-close': S.sInfo = null; H.render(); return true;
      case 'mk-s-new': { var ni = T.fromLib(btn.getAttribute('data-lib'), today()); if (!ni) return true; S.sInfo = null; S.sEdit = { item:ni, isNew:true }; H.render(); return true; }
      case 'mk-s-new-custom': { var cn = input('mk-s-custom').trim(); if (!cn){ focusLater('mk-s-custom'); return true; } S.sEdit = { item:T.custom(cn, today()), isNew:true }; H.render(); return true; }
      case 'mk-s-edit': { var ei = T.itemById(st(), id); if (!ei) return true; S.sEdit = { item:JSON.parse(JSON.stringify(ei)), isNew:false }; H.render(); return true; }
      case 'mk-s-edit-cancel': S.sEdit = null; H.render(); return true;
      case 'mk-se-slot': {
        readForm(); var sl = btn.getAttribute('data-slot'), ss = S.sEdit.item.slots, ix = ss.indexOf(sl);
        if (ix >= 0){ if (ss.length > 1) ss.splice(ix, 1); } else ss.push(sl);
        H.render(); return true;
      }
      case 'mk-se-day': { readForm(); var dd = Number(btn.getAttribute('data-d')), ds = S.sEdit.item.days, dx = ds.indexOf(dd); if (dx >= 0) ds.splice(dx, 1); else ds.push(dd); if (ds.length === 7) S.sEdit.item.days = []; H.render(); return true; }
      case 'mk-se-micros': readForm(); S.sEdit.allMicros = true; H.render(); return true;
      case 'mk-se-newbox': readForm(); if (S.sEdit.item.box){ S.sEdit.item.box.since = today(); } notice('Kutu bugünden itibaren sayılacak; kaydetmeyi unutma'); H.render(); return true;
      case 'mk-se-pause': readForm(); S.sEdit.item.paused = !S.sEdit.item.paused; return handle('mk-se-save', btn);
      case 'mk-se-save': {
        readForm(); var sup = T.ensure(st()), it2 = S.sEdit.item;
        if (S.sEdit.isNew) sup.items.push(it2); else sup.items = sup.items.map(function(x){ return x.id === it2.id ? it2 : x; });
        S.sEdit = null; S.sPick = false; commit(); return true;
      }
      case 'mk-se-del': {
        var snap5 = snapshot(), dn = S.sEdit.item.name, did = S.sEdit.item.id;
        T.ensure(st()).items = T.items(st()).filter(function(x){ return x.id !== did; });
        S.sEdit = null; commit();
        H.undo(dn + ' silindi (geçmiş kayıtların ve kalorileri kalır)', function(){ restore(snap5); }); return true;
      }
      case 'mk-s-tolist': {
        var ti = T.itemById(st(), id); if (!ti) return true;
        M.addToList(kit().list, { id:M.newId(), name:ti.name + ' (yeni kutu)', foodId:null, key:'n:takviye ' + M.fold(ti.name), qty:null, unit:null, gpu:null, g:null, aisle:'takviye', done:false, src:['Takviye kutusu bitiyor'], manual:true, wk:false, at:Date.now() });
        commit(); notice(ti.name + ' alınacaklara eklendi'); return true;
      }
    }
    return false;
  }

  /* giriş kutularında Enter ve canlı önizleme */
  function afterRender(root){
    if (!S.open) return;
    [['mk-p-in', 'mk-p-add', true], ['mk-l-in', 'mk-l-add', true], ['mk-s-custom', 'mk-s-new-custom', false]].forEach(function(x){
      var el = document.getElementById(x[0]);
      if (!el || el._mk) return; el._mk = 1;
      el.addEventListener('keydown', function(e){ if (e.key === 'Enter'){ e.preventDefault(); var b = root.querySelector('[data-action="' + x[1] + '"]'); if (b) b.click(); } });
      if (x[2]) el.addEventListener('input', function(){
        var pv = document.getElementById(x[0] + '-pv'); if (!pv) return;
        var parts = el.value.split(/\n|;|,\s+/).map(function(s){ return s.trim(); }).filter(Boolean).slice(0, 6);
        pv.innerHTML = parts.map(function(p){
          var it = M.parseItem(p); if (!it) return '';
          var where = x[0] === 'mk-p-in' ? M.areaInfo(M.areaOf(it.name, it.foodId)) : M.aisleInfo(M.aisleOf(it.name, it.foodId));
          return '<span class="mk-pv"><b>' + esc(it.name) + '</b>' + (it.qty != null ? ' ' + esc(M.fmtQty(it.qty, it.unit)) : '') + '<small>' + where.em + ' ' + esc(where.label) + '</small></span>';
        }).join('');
      });
    });
  }

  function init(host){
    H = host; M = W.MutfakCore; T = W.TakviyeCore;
  }
  function isOpen(){ return S.open; }
  W.MutfakUI = { init:init, render:render, handle:handle, afterRender:afterRender, nutritionEntry:nutritionEntry, homeCard:homeCard, open:open, isOpen:isOpen };
})();
