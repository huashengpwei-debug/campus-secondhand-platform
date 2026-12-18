/* 校园二手交易平台 · 界面状态与交互（原生 JS，无框架） */
(function () {
  'use strict';
  var D = window.SHIYI_DATA, M = window.SHIYI_MODEL;
  var KEY = 'secondhand_state_v1';
  var VIEW_NAMES = { overview: '总览', market: '集市', publish: '发布', map: '沙盘', orders: '订单', export: '导出', notes: '口径' };
  var GLYPH = { book: '书', tech: '数', appl: '电', sport: '动', cloth: '衣', hobby: '乐' };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function nowStr() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function todayStr() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function mmdd() { var d = new Date(); return pad2(d.getMonth() + 1) + pad2(d.getDate()); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  var state = null;
  var ui = { view: 'overview', cat: 'all', q: '', sort: 'new', bld: null, ordTab: 'all', exp: 'listings', routeOrder: null, picked: null };
  var toastTimer = null;

  // ---------- 状态 ----------
  function freshState() {
    return { listings: clone(D.LISTINGS), orders: clone(D.ORDERS), favs: [], seqL: 25, seqO: 4, savedAt: nowStr() };
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return freshState();
      var s = JSON.parse(raw);
      if (!s || !Array.isArray(s.listings) || !Array.isArray(s.orders)) return freshState();
      if (!s.seqL) s.seqL = s.listings.length + 1;
      if (!s.seqO) s.seqO = s.orders.length + 1;
      if (!Array.isArray(s.favs)) s.favs = [];
      return s;
    } catch (e) { return freshState(); }
  }
  function save() {
    state.savedAt = nowStr();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 隐私模式忽略 */ }
  }
  function stats() { return M.summary(state.listings, state.orders); }
  function isReserved(lid) { return state.orders.some(function (o) { return o.lid === lid && o.status === 'pending'; }); }
  function listingOf(lid) { for (var i = 0; i < state.listings.length; i++) if (state.listings[i].id === lid) return state.listings[i]; return null; }
  function orderOf(oid) { for (var i = 0; i < state.orders.length; i++) if (state.orders[i].id === oid) return state.orders[i]; return null; }

  function toast(msg, kind) {
    var el = $('#toast'); if (!el) return;
    el.textContent = msg; el.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.className = 'toast'; }, 2600);
  }

  // ---------- 视图切换 ----------
  function showView(name) {
    if (!VIEW_NAMES[name]) name = 'overview';
    ui.view = name;
    $$('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + name); });
    $$('.rail-nav button').forEach(function (b) { b.classList.toggle('on', b.dataset.view === name); });
    $('#tbView').textContent = VIEW_NAMES[name];
    try { history.replaceState(null, '', '#' + name); } catch (e) { }
    if (name === 'market') renderMarket();
    if (name === 'map') enterMap();
    if (name === 'orders') renderOrders();
    if (name === 'export') renderExport();
    if (name === 'overview') renderOverview();
    window.scrollTo(0, 0);
  }

  // ---------- 01 总览 ----------
  function renderOverview() {
    var st = stats();
    $('#heroOn').textContent = st.on;
    $('#heroCarbon').textContent = st.carbon.toFixed(1);
    $('#heroTurn').textContent = st.turnover + '%';
    $('#kOn').textContent = st.on;
    $('#kSold').textContent = st.sold;
    $('#kCarbon').textContent = st.carbon.toFixed(1);
    $('#kAvg').textContent = st.avgMin;
    var barsW = {
      kOn: Math.round(st.on / Math.max(1, st.total) * 100),
      kSold: Math.round(st.sold / Math.max(1, st.total) * 100),
      kCarbon: Math.min(100, Math.round(st.carbon / 40 * 100)),
      kAvg: Math.min(100, Math.round(st.avgMin / 15 * 100))
    };
    $$('.kpi .bar u').forEach(function (u) { u.style.width = (barsW[u.dataset.bar] || 0) + '%'; });
    // 条形按相对比例
    var maxCat = 1; D.CATS.forEach(function (k) { var c = st.byCat[k.id]; if (c && c.n > maxCat) maxCat = c.n; });
    var bars = D.CATS.map(function (k) {
      var c = st.byCat[k.id] || { n: 0, on: 0, sold: 0, value: 0 };
      var all = state.listings.filter(function (x) { return x.cat === k.id; });
      return '<button class="cat-row" data-cat="' + k.id + '"><span class="cr-name">' + k.name + '</span><span class="cr-track"><u style="width:' + Math.round(c.n / maxCat * 100) + '%"></u></span><b>' + c.n + '</b><em>在售 ' + c.on + '</em></button>';
    }).join('');
    $('#catBars').innerHTML = bars;
    $$('#catBars .cat-row').forEach(function (b) {
      b.addEventListener('click', function () { ui.cat = b.dataset.cat; ui.bld = null; showView('market'); });
    });
    // 最新上架
    var latest = state.listings.slice().sort(function (a, b) { return (b.posted + b.id).localeCompare(a.posted + a.id); }).slice(0, 4);
    $('#latestList').innerHTML = latest.map(function (x) {
      var k = M.catOf(x.cat);
      return '<button class="latest" data-open="' + x.id + '"><i class="lglyph ' + x.cat + '">' + GLYPH[x.cat] + '</i><span class="lt"><b>' + esc(x.title) + '</b><em>' + esc(M.bldOf(x.bld).name) + ' · ' + esc(x.seller) + '</em></span><span class="lp">¥' + x.price + '</span></button>';
    }).join('');
    $$('#latestList .latest').forEach(function (b) { b.addEventListener('click', function () { openDetail(b.dataset.open); }); });
    // 楼栋分布
    var maxB = 1; Object.keys(st.byBld).forEach(function (k) { if (st.byBld[k] > maxB) maxB = st.byBld[k]; });
    var order = ['D1', 'D2', 'D3', 'D4', 'D5', 'L1', 'T1', 'T2', 'C1', 'G1'];
    $('#bldBars').innerHTML = order.filter(function (id) { return st.byBld[id]; }).map(function (id) {
      var b = M.bldOf(id);
      return '<button class="bld-row" data-bld="' + id + '"><span class="cr-name">' + b.name + '</span><span class="cr-track amber"><u style="width:' + Math.round(st.byBld[id] / maxB * 100) + '%"></u></span><b>' + st.byBld[id] + '</b></button>';
    }).join('');
    $$('#bldBars .bld-row').forEach(function (b) {
      b.addEventListener('click', function () { ui.bld = b.dataset.bld; ui.cat = 'all'; ui.q = ''; $('#q').value = ''; showView('market'); });
    });
    renderTicker();
  }

  function renderTicker() {
    var items = state.listings.slice(0, 10).map(function (x) {
      var g = x.status === 'sold' ? '已成交' : (isReserved(x.id) ? '已预订' : '在架');
      return '<span><i>●</i> ' + esc(x.seller) + ' · ' + esc(x.title) + ' · ¥' + x.price + ' · ' + g + '</span>';
    });
    var html = items.join('') + items.join('');
    var tk = $('#ticker'); if (tk) tk.innerHTML = html;
  }

  // ---------- 02 集市 ----------
  function renderChips() {
    var html = '<button class="chip' + (ui.cat === 'all' ? ' on' : '') + '" data-cat="all">全部</button>' +
      D.CATS.map(function (k) { return '<button class="chip' + (ui.cat === k.id ? ' on' : '') + '" data-cat="' + k.id + '">' + k.name + '</button>'; }).join('');
    $('#catChips').innerHTML = html;
    $$('#catChips .chip').forEach(function (c) { c.addEventListener('click', function () { ui.cat = c.dataset.cat; renderMarket(); }); });
  }
  function renderBldFilter() {
    var used = {}; state.listings.forEach(function (x) { used[x.bld] = 1; });
    var ids = ['D1', 'D2', 'D3', 'D4', 'D5', 'L1', 'T1', 'T2', 'C1', 'G1', 'P1', 'P2'].filter(function (id) { return used[id]; });
    $('#bldFilter').innerHTML = '<span class="bf-lbl">楼栋</span><button class="bf' + (!ui.bld ? ' on' : '') + '" data-bld="">全部</button>' +
      ids.map(function (id) { return '<button class="bf' + (ui.bld === id ? ' on' : '') + '" data-bld="' + id + '">' + M.bldOf(id).name + '</button>'; }).join('');
    $$('#bldFilter .bf').forEach(function (b) { b.addEventListener('click', function () { ui.bld = b.dataset.bld || null; renderMarket(); }); });
  }
  function filtered() {
    var q = ui.q.trim().toLowerCase();
    var arr = state.listings.filter(function (x) {
      if (ui.cat !== 'all' && x.cat !== ui.cat) return false;
      if (ui.bld && x.bld !== ui.bld) return false;
      if (q) {
        var hay = (x.title + ' ' + x.seller + ' ' + x.desc + ' ' + (M.bldOf(x.bld) ? M.bldOf(x.bld).name : '') + ' ' + (M.catOf(x.cat) ? M.catOf(x.cat).name : '')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var s = ui.sort;
    arr.sort(function (a, b) {
      if (s === 'priceAsc') return a.price - b.price;
      if (s === 'priceDesc') return b.price - a.price;
      if (s === 'carbon') return M.carbonOf(b.cat, b.cond) - M.carbonOf(a.cat, a.cond);
      if (s === 'hot') return (b.views || 0) - (a.views || 0);
      return (b.posted + b.id).localeCompare(a.posted + a.id);
    });
    return arr;
  }
  function renderMarket() {
    renderChips(); renderBldFilter();
    var arr = filtered();
    $('#mktCount').textContent = arr.length;
    $('#marketEmpty').hidden = arr.length > 0;
    $('#marketGrid').innerHTML = arr.map(function (x) {
      var k = M.catOf(x.cat), c = M.condOf(x.cond), b = M.bldOf(x.bld);
      var reserved = isReserved(x.id);
      var sold = x.status === 'sold';
      var fav = state.favs.indexOf(x.id) >= 0;
      var cls = 'card' + (sold ? ' is-sold' : '') + (reserved ? ' is-reserved' : '');
      var badge = sold ? '<span class="stamp sold">已成交</span>' : (reserved ? '<span class="stamp res">已预订</span>' : '');
      return '<article class="' + cls + '" data-id="' + x.id + '">' +
        '<div class="card-top"><span class="cat-tag">' + k.name + '</span><span class="cond-tag">' + c.name + '</span>' + badge + '</div>' +
        '<div class="card-glyph ' + x.cat + '"><span>' + GLYPH[x.cat] + '</span><i>' + k.unit + '</i></div>' +
        '<h3 class="card-title">' + esc(x.title) + '</h3>' +
        '<div class="card-meta"><span>' + esc(b.name) + '</span><i>·</i><span>' + esc(x.seller) + '</span></div>' +
        '<div class="card-foot"><div class="price"><i>¥</i><b>' + x.price + '</b><s>原价 ' + x.orig + '</s></div>' +
        '<button class="fav' + (fav ? ' on' : '') + '" data-fav="' + x.id + '" aria-label="收藏">' + (fav ? '♥' : '♡') + '</button></div>' +
        '<div class="card-sub"><span>减碳 ' + M.carbonOf(x.cat, x.cond).toFixed(1) + ' kg</span><span>' + x.posted.slice(5) + ' 上架</span></div>' +
        '<button class="card-btn" data-open="' + x.id + '"' + (sold || reserved ? ' disabled' : '') + '>' + (sold ? '已成交' : reserved ? '已被预订' : '查看 · 约交接 →') + '</button>' +
        '</article>';
    }).join('');
    $$('#marketGrid [data-fav]').forEach(function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var id = b.dataset.fav, i = state.favs.indexOf(id);
        if (i >= 0) { state.favs.splice(i, 1); toast('已取消收藏'); } else { state.favs.push(id); toast('已收藏，下次好找'); }
        save(); renderMarket();
      });
    });
    $$('#marketGrid [data-open]').forEach(function (b) { b.addEventListener('click', function () { openDetail(b.dataset.open); }); });
  }

  // ---------- 详情与预约 ----------
  function openDetail(lid) {
    var x = listingOf(lid); if (!x) return;
    var k = M.catOf(x.cat), c = M.condOf(x.cond), b = M.bldOf(x.bld);
    var g = M.priceGuide(x.orig, x.cond, x.cat);
    var pos = x.price < g.lo ? '偏低' : (x.price > g.hi ? '偏高' : '合理');
    var posCls = pos === '合理' ? 'ok' : (pos === '偏低' ? 'low' : 'high');
    var reserved = isReserved(x.id), sold = x.status === 'sold';
    var opts = D.PICKUPS.map(function (p) { return '<option value="' + p.id + '">' + p.name + '（' + p.note + '）</option>'; }).join('');
    var body = '<div class="md-head"><span class="cat-tag">' + k.name + '</span><span class="cond-tag">' + c.name + '</span>' + (sold ? '<span class="stamp sold">已成交</span>' : reserved ? '<span class="stamp res">已预订</span>' : '') + '</div>' +
      '<h2 id="mTitle">' + esc(x.title) + '</h2>' +
      '<p class="md-desc">' + esc(x.desc || '卖家没有写描述。') + '</p>' +
      '<div class="md-grid">' +
      '<div><span>现价</span><b class="md-price">¥' + x.price + '</b><em>原价 ¥' + x.orig + ' · ' + Math.round(x.price / Math.max(1, x.orig) * 100) + '%</em></div>' +
      '<div><span>估价区间</span><b>¥' + g.lo + ' – ' + g.hi + '</b><em>建议价 ¥' + g.suggest + '（<i class="' + posCls + '">' + pos + '</i>）</em></div>' +
      '<div><span>再流通减碳</span><b>' + M.carbonOf(x.cat, x.cond).toFixed(1) + ' kg</b><em>CO₂e · 按分类因子折算</em></div>' +
      '<div><span>位置 / 卖家</span><b class="md-bld">' + esc(b.name) + '</b><em>' + esc(x.seller) + ' · ' + x.posted + ' 上架 · ' + (x.views || 0) + ' 次浏览</em></div>' +
      '</div>' +
      (sold || reserved ? '<div class="md-lock">' + (sold ? '这件已经成交了。' : '这笔闲置已有待交接的订单，取消后才能重新预约。') + '</div>' :
        '<div class="md-book"><label for="mdPick">交接点</label><select id="mdPick">' + opts + '</select>' +
        '<div class="md-calc" id="mdCalc">—</div>' +
        '<button class="btn btn-lime" id="mdConfirm">确认预约交接 →</button>' +
        '<p class="fine">预约只在本机生成待交接单，不涉及真实支付；见面时验货再确认完成。</p></div>') +
      '<button class="link md-fav" id="mdFav">' + (state.favs.indexOf(x.id) >= 0 ? '♥ 已收藏' : '♡ 收藏这件') + '</button>';
    $('#modalBody').innerHTML = body;
    $('#modal').hidden = false;
    document.body.classList.add('no-scroll');

    var favBtn = $('#mdFav');
    if (favBtn) favBtn.addEventListener('click', function () {
      var i = state.favs.indexOf(x.id);
      if (i >= 0) { state.favs.splice(i, 1); favBtn.textContent = '♡ 收藏这件'; } else { state.favs.push(x.id); favBtn.textContent = '♥ 已收藏'; }
      save(); renderMarket();
    });
    var sel = $('#mdPick');
    function updCalc() {
      if (!sel) return;
      var pid = sel.value, rt = M.route(x.bld, pid), p = null;
      D.PICKUPS.forEach(function (q) { if (q.id === pid) p = q; });
      var extra = D.META.pickupCarbon;
      var c0 = M.carbonOf(x.cat, x.cond), c1 = Math.round((c0 + extra) * 10) / 10;
      $('#mdCalc').innerHTML = '<span>' + esc(b.name) + ' → ' + (p ? p.name : pid) + '</span><b>步行 ' + rt.dist + ' m · 约 ' + M.walkMin(rt.dist) + ' 分钟</b><em>本单减碳 ' + c1.toFixed(1) + ' kg（含自提 ' + extra + ' kg）</em>';
    }
    if (sel) { sel.addEventListener('change', updCalc); updCalc(); }
    var cf = $('#mdConfirm');
    if (cf) cf.addEventListener('click', function () {
      var pid = sel.value, p = null; D.PICKUPS.forEach(function (q) { if (q.id === pid) p = q; });
      var o = { id: 'OD-' + mmdd() + '-' + pad2(state.seqO++), lid: x.id, title: x.title, cat: x.cat, price: x.price, cond: x.cond, from: x.bld, to: pid, mode: p.name, createdAt: nowStr(), status: 'pending', buyer: '我' };
      state.orders.unshift(o);
      save(); closeModal();
      ui.ordTab = 'all'; ui.routeOrder = o.id;
      toast('预约成功，订单号 ' + o.id);
      showView('orders');
    });
  }
  function closeModal() { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; document.body.classList.remove('no-scroll'); }

  // ---------- 03 发布 ----------
  function initPublish() {
    $('#pCat').innerHTML = D.CATS.map(function (k) { return '<option value="' + k.id + '">' + k.name + '</option>'; }).join('');
    $('#pCond').innerHTML = D.CONDS.map(function (c) { return '<option value="' + c.id + '"' + (c.id === 90 ? ' selected' : '') + '>' + c.name + '</option>'; }).join('');
    $('#pBld').innerHTML = D.BLDG.filter(function (b) { return b.kind !== 'depot'; }).map(function (b) { return '<option value="' + b.id + '">' + b.name + '</option>'; }).join('');
    ['pCat', 'pCond', 'pOrig'].forEach(function (id) { $('#' + id).addEventListener('input', updateGuide); $('#' + id).addEventListener('change', updateGuide); });
    $('#useSuggest').addEventListener('click', function () {
      var g = currentGuide();
      if (!g.suggest) { toast('先填一个原价，才能算建议价'); $('#pOrig').focus(); return; }
      $('#pPrice').value = g.suggest; toast('已填入建议价 ¥' + g.suggest);
    });
    $('#pubForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var title = $('#pTitle').value.trim(), orig = +$('#pOrig').value, price = +$('#pPrice').value;
      if (!title) { toast('给闲置起个名字'); return; }
      if (!(orig > 0)) { toast('原价要大于 0'); return; }
      if (!(price > 0)) { toast('期望价要大于 0，或点「用建议价填入」'); return; }
      if (price > orig * 1.2) { toast('期望价比原价还高，检查一下是不是填反了'); return; }
      var x = {
        id: 'SH-' + (state.seqL < 10 ? '00' : state.seqL < 100 ? '0' : '') + state.seqL++, title: title, cat: $('#pCat').value, price: Math.round(price), orig: Math.round(orig),
        cond: +$('#pCond').value, bld: $('#pBld').value, seller: $('#pSeller').value.trim() || '匿名同学', posted: todayStr(), views: 0, status: 'on',
        desc: $('#pDesc').value.trim() || '卖家没有写描述，可以约在驿站当面看货。'
      };
      state.listings.unshift(x); save();
      $('#pubForm').reset(); $('#pSeller').value = '南苑1栋·我'; updateGuide();
      ui.cat = 'all'; ui.bld = null; ui.q = ''; ui.sort = 'new'; $('#q').value = ''; $('#sort').value = 'new';
      toast('已发布：' + x.id + ' · ' + x.title);
      showView('market');
    });
  }
  function currentGuide() {
    var orig = +$('#pOrig').value || 0;
    return M.priceGuide(orig, +$('#pCond').value, $('#pCat').value);
  }
  function updateGuide() {
    var g = currentGuide(), cat = $('#pCat').value, cond = +$('#pCond').value;
    if (g.suggest) {
      $('#gSuggest').textContent = g.suggest;
      $('#gRange').textContent = '¥' + g.lo + ' – ¥' + g.hi;
      $('#gRate').textContent = M.condOf(cond).k.toFixed(2) + ' × ' + M.catOf(cat).resale.toFixed(2) + ' = ' + g.rate.toFixed(3);
    } else {
      $('#gSuggest').textContent = '—'; $('#gRange').textContent = '填原价后自动算'; $('#gRate').textContent = '—';
    }
    $('#gCarbon').textContent = M.carbonOf(cat, cond).toFixed(1);
    var same = state.listings.filter(function (x) { return x.cat === cat && x.status === 'on'; });
    if (same.length) {
      var avg = Math.round(same.reduce(function (s, x) { return s + x.price; }, 0) / same.length);
      $('#gRef').textContent = '同类在售 ' + same.length + ' 件，均价 ¥' + avg;
    } else { $('#gRef').textContent = '同类暂无在售'; }
  }

  // ---------- 04 沙盘 ----------
  var mapInited = false;
  function enterMap() {
    if (!mapInited && window.SHIYI_3D) {
      window.SHIYI_3D.init($('#gl'));
      window.SHIYI_3D.onPick(function (id) { onPickBuilding(id); });
      mapInited = true;
    } else if (window.SHIYI_3D) {
      window.SHIYI_3D.resize();
    }
    if (window.SHIYI_3D) window.SHIYI_3D.refresh(state);
    renderOrderSel();
    if (ui.picked) onPickBuilding(ui.picked, true);
  }
  function renderOrderSel() {
    var opts = ['<option value="">— 不显示路线 —</option>'];
    var order = state.orders.slice().sort(function (a, b) {
      var rank = { pending: 0, done: 1, cancel: 2 };
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      return b.createdAt.localeCompare(a.createdAt);
    });
    order.forEach(function (o) {
      var f = M.bldOf(o.from), t = M.bldOf(o.to);
      opts.push('<option value="' + o.id + '">' + o.id + ' · ' + o.title.slice(0, 12) + ' · ' + (f ? f.short : '') + '→' + (t ? t.short : '') + (o.status === 'pending' ? '（待交接）' : '') + '</option>');
    });
    var sel = $('#orderSel');
    sel.innerHTML = opts.join('');
    var want = ui.routeOrder || (order[0] && order[0].id) || '';
    if (want && orderOf(want)) { sel.value = want; } else { sel.value = ''; }
    sel.onchange = function () { ui.routeOrder = sel.value || null; drawRoute(); };
    drawRoute();
  }
  function drawRoute() {
    var o = ui.routeOrder ? orderOf(ui.routeOrder) : null;
    if (!o) {
      if (window.SHIYI_3D) window.SHIYI_3D.clearRoute();
      $('#rcFrom').textContent = '—'; $('#rcTo').textContent = '—'; $('#rcMode').textContent = '在上方选一笔订单，或去集市预约';
      $('#rcDist').textContent = '—'; $('#rcMin').textContent = '—'; $('#rcCarbon').textContent = '—';
      $('#rcPath').textContent = '选订单后，沙盘上会画出沿校园路网的交接路线。';
      $('#mapDist').textContent = '—';
      return;
    }
    var f = M.bldOf(o.from), t = M.bldOf(o.to), rt = M.orderRoute(o);
    if (window.SHIYI_3D && mapInited) window.SHIYI_3D.showRoute(o);
    $('#rcFrom').textContent = f ? f.name : o.from; $('#rcTo').textContent = t ? t.name : o.to;
    $('#rcMode').textContent = (o.mode || '当面交接') + ' · ' + o.id + ' · ' + (o.status === 'pending' ? '待交接' : o.status === 'done' ? '已完成' : '已取消');
    $('#rcDist').textContent = rt.dist; $('#rcMin').textContent = rt.min; $('#rcCarbon').textContent = M.orderCarbon(o).toFixed(1);
    var mid = Math.max(0, (rt.nodes ? rt.nodes.length : 2) - 2);
    $('#rcPath').textContent = '从 ' + (f ? f.name : o.from) + ' 出发，沿校园路网经过 ' + mid + ' 个路口、' + Math.max(1, (rt.nodes ? rt.nodes.length : 2) - 1) + ' 段道路，到达 ' + (t ? t.name : o.to) + '。';
    $('#mapDist').textContent = rt.dist;
  }
  function onPickBuilding(id, silent) {
    ui.picked = id;
    var b = M.bldOf(id); if (!b) return;
    if (window.SHIYI_3D) window.SHIYI_3D.focusOn(id);
    var on = state.listings.filter(function (x) { return x.bld === id && x.status === 'on' && !isReserved(x.id); }).sort(function (a, b) { return b.posted.localeCompare(a.posted); });
    var all = state.listings.filter(function (x) { return x.bld === id && x.status === 'on'; });
    $('#pickName').textContent = b.name;
    $('#pickGo').hidden = !all.length;
    $('#pickGo').onclick = function () { ui.bld = id; ui.cat = 'all'; ui.q = ''; $('#q').value = ''; showView('market'); };
    if (!all.length) { $('#pickList').innerHTML = '<p class="muted">这栋楼目前没有在架的闲置。</p>'; }
    else {
      $('#pickList').innerHTML = '<div class="pick-sum"><b>' + all.length + '</b> 件在架' + (all.length > on.length ? '（' + (all.length - on.length) + ' 件已预订）' : '') + '</div>' + all.slice(0, 4).map(function (x) {
        var k = M.catOf(x.cat);
        return '<button class="pick-item" data-open="' + x.id + '"><span class="pi-g ' + x.cat + '">' + GLYPH[x.cat] + '</span><span class="pi-t"><b>' + esc(x.title) + '</b><em>' + k.name + ' · ' + M.condOf(x.cond).name + '</em></span><span class="pi-p">¥' + x.price + '</span></button>';
      }).join('');
      $$('#pickList .pick-item').forEach(function (el) { el.addEventListener('click', function () { openDetail(el.dataset.open); }); });
    }
    $('#glPick').textContent = '已选：' + b.name + ' · ' + all.length + ' 件在架';
    if (!silent) toast('已聚焦 ' + b.name);
  }

  // ---------- 05 订单 ----------
  function renderOrders() {
    var list = state.orders.slice().sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id); });
    var cnt = { all: list.length, pending: 0, done: 0, cancel: 0 };
    list.forEach(function (o) { cnt[o.status] = (cnt[o.status] || 0) + 1; });
    $$('#orderTabs button').forEach(function (b) {
      var st = b.dataset.st;
      b.classList.toggle('on', st === ui.ordTab);
      b.textContent = ({ all: '全部', pending: '待交接', done: '已完成', cancel: '已取消' })[st] + ' ' + (cnt[st] || 0);
    });
    var show = ui.ordTab === 'all' ? list : list.filter(function (o) { return o.status === ui.ordTab; });
    $('#ordCount').textContent = list.length;
    $('#orderEmpty').hidden = show.length > 0;
    $('#orderList').innerHTML = show.map(function (o) {
      var f = M.bldOf(o.from), t = M.bldOf(o.to), rt = M.orderRoute(o);
      var badge = o.status === 'pending' ? '<span class="ob pending">待交接</span>' : o.status === 'done' ? '<span class="ob done">已完成</span>' : '<span class="ob cancel">已取消</span>';
      var acts = '';
      if (o.status === 'pending') acts = '<button class="btn-mini primary" data-act="done" data-id="' + o.id + '">确认完成</button><button class="btn-mini" data-act="cancel" data-id="' + o.id + '">取消预约</button>';
      acts += '<button class="btn-mini" data-act="route" data-id="' + o.id + '">沙盘看路线 →</button>';
      return '<article class="order-card ' + o.status + '" data-id="' + o.id + '">' +
        '<div class="oc-l"><div class="oc-top"><span class="oc-id">' + o.id + '</span>' + badge + '</div>' +
        '<h3>' + esc(o.title) + '</h3>' +
        '<div class="oc-route"><span>' + (f ? f.name : o.from) + '</span><i>→</i><span>' + (t ? t.name : o.to) + '</span><em>' + esc(o.mode || '当面交接') + '</em></div>' +
        '<div class="oc-meta"><span>' + o.createdAt + '</span><span>订单价 <b>¥' + o.price + '</b></span></div></div>' +
        '<div class="oc-r"><div class="oc-nums"><div><b>' + rt.dist + '</b><span>米</span></div><div><b>' + rt.min + '</b><span>分钟</span></div><div><b>' + M.orderCarbon(o).toFixed(1) + '</b><span>kg 减碳</span></div></div>' +
        '<div class="oc-acts">' + acts + '</div></div></article>';
    }).join('');
    $$('#orderList [data-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        var o = orderOf(b.dataset.id); if (!o) return;
        if (b.dataset.act === 'done') {
          o.status = 'done'; var l = listingOf(o.lid); if (l) l.status = 'sold';
          save(); renderOrders(); renderTicker(); toast('已确认完成：' + o.title + '，减碳 +' + M.orderCarbon(o).toFixed(1) + ' kg');
        } else if (b.dataset.act === 'cancel') {
          if (!window.confirm('取消这笔预约？闲置会重新回到集市。')) return;
          o.status = 'cancel'; save(); renderOrders(); renderTicker(); toast('已取消预约');
        } else if (b.dataset.act === 'route') {
          ui.routeOrder = o.id; showView('map');
        }
      });
    });
  }

  // ---------- 06 导出 ----------
  var EXP = {
    listings: { file: '校园二手交易平台-闲置清单.csv', title: '闲置清单.csv', mime: 'text/csv;charset=utf-8' },
    orders: { file: '校园二手交易平台-交接单.csv', title: '交接单.csv', mime: 'text/csv;charset=utf-8' },
    report: { file: '校园二手交易平台-循环周报.md', title: '循环周报.md', mime: 'text/markdown;charset=utf-8' },
    backup: { file: '校园二手交易平台-备份.json', title: '全量备份.json', mime: 'application/json;charset=utf-8' }
  };
  function exportText(key) {
    if (key === 'listings') return M.exportListingsCsv(state.listings);
    if (key === 'orders') return M.exportOrdersCsv(state.orders);
    if (key === 'report') return M.exportReportMd(state.listings, state.orders, stats());
    return M.exportBackupJson({ listings: state.listings, orders: state.orders });
  }
  function renderExport() {
    var txt = exportText(ui.exp);
    var e = EXP[ui.exp];
    $('#pvTitle').textContent = e.title;
    $('#pvMeta').textContent = txt.length.toLocaleString() + ' 字符 · ' + Math.max(1, txt.split('\n').length) + ' 行';
    $('#pvBody').textContent = txt.length > 6000 ? txt.slice(0, 6000) + '\n…（预览截断，下载获取完整文件）' : txt;
    $$('#expCards .exp-card').forEach(function (c) { c.classList.toggle('on', c.dataset.exp === ui.exp); });
  }
  function download(key) {
    var txt = exportText(key), e = EXP[key];
    var blob = new Blob([txt], { type: e.mime });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = e.file; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 800);
    toast('已生成 ' + e.file);
  }

  // ---------- 绑定 ----------
  function bind() {
    $$('.rail-nav button').forEach(function (b) { b.addEventListener('click', function () { showView(b.dataset.view); }); });
    $$('[data-goto]').forEach(function (b) { b.addEventListener('click', function (ev) { ev.preventDefault(); showView(b.dataset.goto); }); });
    $('#q').addEventListener('input', function () { ui.q = $('#q').value; renderMarket(); });
    $('#sort').addEventListener('change', function () { ui.sort = $('#sort').value; renderMarket(); });
    $('#clearFilter').addEventListener('click', function () { ui.cat = 'all'; ui.bld = null; ui.q = ''; ui.sort = 'new'; $('#q').value = ''; $('#sort').value = 'new'; renderMarket(); });
    $$('#orderTabs button').forEach(function (b) { b.addEventListener('click', function () { ui.ordTab = b.dataset.st; renderOrders(); }); });
    $$('#expCards .exp-card').forEach(function (c) { c.addEventListener('click', function (ev) { ui.exp = c.dataset.exp; renderExport(); }); });
    $$('#expCards [data-dl]').forEach(function (b) { b.addEventListener('click', function (ev) { ev.stopPropagation(); download(b.dataset.dl); }); });
    $$('[data-cam]').forEach(function (b) { b.addEventListener('click', function () { if (window.SHIYI_3D && mapInited) window.SHIYI_3D.setView(b.dataset.cam); $$('[data-cam]').forEach(function (x) { x.classList.toggle('on', x === b); }); }); });
    $$('#modal [data-close]').forEach(function (b) { b.addEventListener('click', closeModal); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !$('#modal').hidden) closeModal(); });
    window.addEventListener('hashchange', function () {
      var h = (location.hash || '').replace('#', '');
      if (VIEW_NAMES[h] && h !== ui.view) showView(h);
    });
  }

  function init() {
    state = load();
    var d = new Date();
    $('#tbDate').textContent = d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate());
    bind(); initPublish();
    var h = (location.hash || '').replace('#', '');
    showView(VIEW_NAMES[h] ? h : 'overview');
    window.SHIYI_APP = {
      state: state, ui: ui, stats: stats, showView: showView, openDetail: openDetail, save: save,
      reset: function () { localStorage.removeItem(KEY); state = freshState(); save(); ui.view = 'overview'; showView('overview'); }
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
