/* 拾遗 SHIYI · 业务模型：道路最短路、估价、减碳、统计与导出（纯前端，无外部依赖） */
(function () {
  'use strict';
  var D = window.SHIYI_DATA;

  function catOf(id) { for (var i = 0; i < D.CATS.length; i++) if (D.CATS[i].id === id) return D.CATS[i]; return null; }
  function condOf(v) { v = +v; for (var i = 0; i < D.CONDS.length; i++) if (D.CONDS[i].id === v) return D.CONDS[i]; return D.CONDS[3]; }
  function bldOf(id) { for (var i = 0; i < D.BLDG.length; i++) if (D.BLDG[i].id === id) return D.BLDG[i]; return null; }

  // ---------- 路网 ----------
  var G = null;
  function graph() {
    if (G) return G;
    var pts = {}, adj = {};
    Object.keys(D.NODES).forEach(function (k) { pts[k] = D.NODES[k].slice(); adj[k] = []; });
    D.BLDG.forEach(function (b) { pts[b.id] = [b.x, b.z]; adj[b.id] = []; });
    function len(a, b) { var dx = pts[a][0] - pts[b][0], dz = pts[a][1] - pts[b][1]; return Math.hypot(dx, dz); }
    D.ROADS.concat(D.SPUR).forEach(function (e) {
      var a = e[0], b = e[1];
      if (!pts[a] || !pts[b]) return;
      var w = len(a, b);
      adj[a].push({ to: b, w: w }); adj[b].push({ to: a, w: w });
    });
    G = { pts: pts, adj: adj, len: len };
    return G;
  }

  // Dijkstra：返回按顺序的节点 id 列表、总距离（米）与折线坐标
  function route(from, to) {
    var g = graph();
    if (from === to) return { nodes: [from], dist: 0, pts: [g.pts[from].slice()] };
    var dist = {}, prev = {}, done = {}, keys = Object.keys(g.adj);
    keys.forEach(function (k) { dist[k] = Infinity; });
    if (!(from in dist) || !(to in g.adj)) return { nodes: [], dist: 0, pts: [] };
    dist[from] = 0;
    for (var n = 0; n < keys.length; n++) {
      var u = null, best = Infinity;
      keys.forEach(function (k) { if (!done[k] && dist[k] < best) { best = dist[k]; u = k; } });
      if (u === null || u === to) break;
      done[u] = true;
      g.adj[u].forEach(function (ed) {
        var nd = dist[u] + ed.w;
        if (nd < dist[ed.to]) { dist[ed.to] = nd; prev[ed.to] = u; }
      });
    }
    if (!(to in prev) && to !== from) return { nodes: [], dist: 0, pts: [] };
    var path = [to], cur = to;
    while (cur !== from) { cur = prev[cur]; path.unshift(cur); }
    var pts = path.map(function (k) { return g.pts[k].slice(); });
    return { nodes: path, dist: Math.round(dist[to]), pts: pts };
  }

  function walkMin(m) { return Math.max(1, Math.round(m / D.META.walkSpeed / 60)); }

  // ---------- 估价 ----------
  // 建议价 = 原价 × 成色系数 × 分类残值率，取整到 5 元；区间 ±15%
  function priceGuide(orig, condId, catId) {
    var c = condOf(condId), k = catOf(catId);
    orig = Math.max(0, +orig || 0);
    if (!k || orig <= 0) return { suggest: 0, lo: 0, hi: 0, rate: 0 };
    var raw = orig * c.k * k.resale;
    var suggest = Math.max(1, Math.round(raw / 5) * 5);
    return { suggest: suggest, lo: Math.max(1, Math.round(suggest * 0.85)), hi: Math.round(suggest * 1.15), rate: c.k * k.resale };
  }

  // ---------- 减碳 ----------
  // 单件再流通减碳 = 分类因子 × 成色系数；自提再计入避免的包装与末端配送
  function carbonOf(catId, condId) {
    var k = catOf(catId), c = condOf(condId);
    if (!k) return 0;
    return Math.round(k.factor * c.k * 10) / 10;
  }
  function orderCarbon(o) {
    var base = carbonOf(o.cat, o.cond);
    var mode = o.mode || '';
    var extra = /驿站|自提/.test(mode) ? D.META.pickupCarbon : D.META.deliveryCarbon;
    return Math.round((base + extra) * 10) / 10;
  }
  function orderRoute(o) {
    var r = route(o.from, o.to);
    return { dist: r.dist, min: walkMin(r.dist), pts: r.pts, nodes: r.nodes };
  }

  // ---------- 统计 ----------
  function summary(listings, orders) {
    var on = listings.filter(function (x) { return x.status === 'on'; });
    var sold = listings.filter(function (x) { return x.status === 'sold'; });
    var done = orders.filter(function (x) { return x.status === 'done'; });
    var pending = orders.filter(function (x) { return x.status === 'pending'; });
    var carbon = 0, dist = 0, mins = 0;
    done.forEach(function (o) { carbon += orderCarbon(o); var rt = orderRoute(o); dist += rt.dist; mins += rt.min; });
    var byCat = {}, byBld = {};
    listings.forEach(function (x) {
      byCat[x.cat] = byCat[x.cat] || { n: 0, on: 0, sold: 0, value: 0 };
      byCat[x.cat].n++; byCat[x.cat][x.status === 'sold' ? 'sold' : 'on']++; byCat[x.cat].value += x.price;
      byBld[x.bld] = (byBld[x.bld] || 0) + 1;
    });
    var totalOrig = 0; sold.forEach(function (x) { totalOrig += x.orig; });
    var soldVal = 0; sold.forEach(function (x) { soldVal += x.price; });
    return {
      on: on.length, sold: sold.length, total: listings.length,
      doneOrders: done.length, pendingOrders: pending.length,
      carbon: Math.round(carbon * 10) / 10,
      carbonPickup: Math.round(done.filter(function (o) { return /驿站|自提/.test(o.mode || ''); }).length * D.META.pickupCarbon * 10) / 10,
      dist: dist, mins: mins, avgMin: done.length ? Math.round(mins / done.length) : 0,
      byCat: byCat, byBld: byBld,
      soldVal: soldVal, soldOrig: totalOrig,
      turnover: listings.length ? Math.round(sold.length / listings.length * 100) : 0
    };
  }

  // ---------- 导出 ----------
  function csvCell(v) {
    v = v === null || v === undefined ? '' : String(v);
    return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function csv(rows) {
    return '\ufeff' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n';
  }
  function exportListingsCsv(listings) {
    var rows = [['编号', '名称', '分类', '分类名', '现价(元)', '原价(元)', '成色', '成色系数', '所在楼栋', '卖家', '发布日', '浏览', '状态', '单件减碳(kg)']];
    listings.forEach(function (x) {
      var c = condOf(x.cond), k = catOf(x.cat), b = bldOf(x.bld);
      rows.push([x.id, x.title, x.cat, k ? k.name : '', x.price, x.orig, c.name, c.k.toFixed(2), b ? b.name : x.bld, x.seller, x.posted, x.views || 0, x.status === 'sold' ? '已成交' : '在售', carbonOf(x.cat, x.cond).toFixed(1)]);
    });
    return csv(rows);
  }
  function exportOrdersCsv(orders) {
    var rows = [['订单号', '闲置编号', '名称', '成交价(元)', '成色', '起点楼栋', '交接点', '交接方式', '下单时间', '状态', '步行距离(m)', '步行约(分钟)', '减碳(kg)']];
    orders.forEach(function (o) {
      var rt = orderRoute(o), fb = bldOf(o.from), tb = bldOf(o.to);
      rows.push([o.id, o.lid, o.title, o.price, o.cond, fb ? fb.name : o.from, tb ? tb.name : o.to, o.mode || '', o.createdAt, o.status === 'done' ? '已完成' : o.status === 'pending' ? '待交接' : '已取消', rt.dist, rt.min, orderCarbon(o).toFixed(1)]);
    });
    return csv(rows);
  }
  function exportReportMd(listings, orders, stats) {
    var lines = [], L = function (s) { lines.push(s); };
    L('# 拾遗 SHIYI · 校园闲置循环周报');
    L('');
    L('- 生成时间：' + new Date().toLocaleString('zh-CN'));
    L('- 数据范围：' + D.META.campus + ' · 示例数据（教学演练用，非真实交易）');
    L('- 口径：减碳 = 分类因子 × 成色系数，自提单另加 ' + D.META.pickupCarbon + ' kg（避免二次包装与末端配送）；步行速度 ' + D.META.walkSpeed + ' m/s');
    L('');
    L('## 一、总体');
    L('');
    L('| 指标 | 数值 |');
    L('| --- | --- |');
    L('| 闲置总数 | ' + stats.total + ' 件 |');
    L('| 在售 | ' + stats.on + ' 件 |');
    L('| 已成交 | ' + stats.sold + ' 件 |');
    L('| 成交率 | ' + stats.turnover + '% |');
    L('| 已完成订单 | ' + stats.doneOrders + ' 单 |');
    L('| 累计减碳 | ' + stats.carbon.toFixed(1) + ' kg CO2e |');
    L('| 自提订单额外减碳 | ' + stats.carbonPickup.toFixed(1) + ' kg CO2e |');
    L('| 交接步行总距离 | ' + stats.dist + ' m（平均 ' + stats.avgMin + ' 分钟/单） |');
    L('');
    L('## 二、分类分布');
    L('');
    L('| 分类 | 件数 | 在售 | 已成交 | 挂牌总价(元) | 单件因子(kg) |');
    L('| --- | --- | --- | --- | --- | --- |');
    D.CATS.forEach(function (k) {
      var c = stats.byCat[k.id] || { n: 0, on: 0, sold: 0, value: 0 };
      L('| ' + k.name + ' | ' + c.n + ' | ' + c.on + ' | ' + c.sold + ' | ' + c.value + ' | ' + k.factor.toFixed(1) + ' |');
    });
    L('');
    L('## 三、楼栋分布');
    L('');
    L('| 楼栋 | 在架件数 |');
    L('| --- | --- |');
    D.BLDG.forEach(function (b) { if (stats.byBld[b.id]) L('| ' + b.name + ' | ' + stats.byBld[b.id] + ' |'); });
    L('');
    L('## 四、订单明细');
    L('');
    L('| 订单号 | 闲置 | 交接 | 距离(m) | 步行(min) | 减碳(kg) | 状态 |');
    L('| --- | --- | --- | --- | --- | --- | --- |');
    orders.forEach(function (o) {
      var rt = orderRoute(o), fb = bldOf(o.from), tb = bldOf(o.to);
      L('| ' + o.id + ' | ' + o.title + ' | ' + (fb ? fb.short : o.from) + ' → ' + (tb ? tb.short : o.to) + '（' + (o.mode || '') + '） | ' + rt.dist + ' | ' + rt.min + ' | ' + orderCarbon(o).toFixed(1) + ' | ' + (o.status === 'done' ? '已完成' : o.status === 'pending' ? '待交接' : '已取消') + ' |');
    });
    L('');
    L('> 说明：本报告由浏览器本地生成，全部数据保存在本机 localStorage，未上传服务器。');
    return lines.join('\n');
  }
  function exportBackupJson(state) {
    return JSON.stringify({
      app: '拾遗 SHIYI', version: D.META.version, exportedAt: new Date().toISOString(),
      campus: D.META.campus, note: '教学示例数据，非真实交易',
      listings: state.listings, orders: state.orders
    }, null, 2);
  }

  window.SHIYI_MODEL = {
    catOf: catOf, condOf: condOf, bldOf: bldOf,
    graph: graph, route: route, walkMin: walkMin,
    priceGuide: priceGuide, carbonOf: carbonOf, orderCarbon: orderCarbon, orderRoute: orderRoute,
    summary: summary,
    exportListingsCsv: exportListingsCsv, exportOrdersCsv: exportOrdersCsv,
    exportReportMd: exportReportMd, exportBackupJson: exportBackupJson
  };
})();
