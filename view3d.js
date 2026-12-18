/* 校园二手交易平台 · 3D 校园循环沙盘（three.js r128，本地 vendor，无外部请求） */
(function () {
  'use strict';
  var D = window.SHIYI_DATA, M = window.SHIYI_MODEL;
  var THREE = window.THREE;

  var scene, camera, renderer, raycaster, mouse, root, container;
  var bldMeshes = {}, bldMats = {}, markers = {}, labels = [];
  var routeGroup = null, movingDot = null, routePts = [], routeLen = 0, routeDist = 0, routeT = 0;
  var cam = { theta: -0.62, phi: 0.92, r: 640, tx: 0, ty: 0, tz: 15, gTheta: -0.62, gPhi: 0.92, gR: 640, gTx: 0, gTy: 0, gTz: 15 };
  var drag = null, pickCb = null, hovered = null, selected = null;
  var running = false, ready = false, clock = null, stateRef = null;

  var COL = {
    bg: 0x0b0f0c, plate: 0x16211a, plateEdge: 0x2a3a2e, road: 0x33463a, roadHi: 0x44594a,
    dorm: 0xe7dfc9, teach: 0x6f9482, life: 0xd99a52, sport: 0xc0583f, depot: 0xc9f24b,
    roof: 0x1b2620, lime: 0xc9f24b, amber: 0xffb03a, verm: 0xff5a36
  };

  function init(el) {
    container = el;
    if (ready) { onResize(); return; }
    if (!THREE) { el.innerHTML = '<div class="gl-fail">三维组件未加载：缺少 vendor/three.min.js</div>'; return; }
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(COL.bg, 620, 1500);
    camera = new THREE.PerspectiveCamera(36, el.clientWidth / Math.max(1, el.clientHeight), 1, 4000);
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(el.clientWidth, Math.max(1, el.clientHeight));
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);

    raycaster = new THREE.Raycaster(); mouse = new THREE.Vector2();
    root = new THREE.Group(); scene.add(root);

    scene.add(new THREE.HemisphereLight(0xdff5c8, 0x101a14, 0.95));
    var dir = new THREE.DirectionalLight(0xfff0d0, 0.85); dir.position.set(260, 520, 180); scene.add(dir);
    var rim = new THREE.DirectionalLight(0x9be86a, 0.35); rim.position.set(-320, 200, -240); scene.add(rim);

    buildPlate(); buildRoads(); buildBuildings(); buildLabels(); buildMarkers();
    clock = new THREE.Clock();
    bindEvents();
    ready = true; running = true; onResize(); tick();
  }

  function buildPlate() {
    var g = new THREE.BoxGeometry(540, 8, 470);
    var m = new THREE.MeshStandardMaterial({ color: COL.plate, roughness: 0.95, metalness: 0.02 });
    var mesh = new THREE.Mesh(g, m); mesh.position.set(0, -4, 10); root.add(mesh);
    var eg = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: COL.plateEdge, transparent: true, opacity: 0.9 }));
    eg.position.copy(mesh.position); root.add(eg);
    // 细网格（50 m）
    var grid = new THREE.GridHelper(500, 10, 0x2c4033, 0x22332a);
    grid.position.set(0, 0.05, 10); grid.material.transparent = true; grid.material.opacity = 0.55; root.add(grid);
    // 校区铭牌底座
    var base2 = new THREE.Mesh(new THREE.BoxGeometry(540, 2, 470), new THREE.MeshStandardMaterial({ color: 0x0d1410, roughness: 1 }));
    base2.position.set(0, -9, 10); root.add(base2);
  }

  function roadSegment(a, b, w, y, color, op) {
    var dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
    if (len < 0.01) return null;
    var geo = new THREE.BoxGeometry(len, 0.6, w);
    var mat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: op === undefined ? 0.9 : op });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2);
    mesh.rotation.y = -Math.atan2(dz, dx);
    root.add(mesh);
    return mesh;
  }

  function buildRoads() {
    var pts = M.graph().pts;
    D.ROADS.forEach(function (e) { roadSegment(pts[e[0]], pts[e[1]], 9, 0.35, COL.road, 0.95); });
    D.SPUR.forEach(function (e) { roadSegment(pts[e[0]], pts[e[1]], 4.5, 0.32, COL.roadHi, 0.75); });
    // 中轴虚线（发光点）
    D.ROADS.forEach(function (e) {
      var a = pts[e[0]], b = pts[e[1]], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      var n = Math.floor(len / 34);
      for (var i = 0; i < n; i++) {
        var t = (i + 0.5) / n;
        var dot = new THREE.Mesh(new THREE.CircleGeometry(1.1, 8), new THREE.MeshBasicMaterial({ color: COL.lime, transparent: true, opacity: 0.5 }));
        dot.rotation.x = -Math.PI / 2; dot.position.set(a[0] + dx * t, 0.72, a[1] + dz * t); root.add(dot);
      }
    });
  }

  function kindColor(k) {
    if (k === 'dorm') return COL.dorm; if (k === 'teach') return COL.teach; if (k === 'life') return COL.life;
    if (k === 'sport') return COL.sport; return COL.depot;
  }

  function buildBuildings() {
    D.BLDG.forEach(function (b) {
      var grp = new THREE.Group(); grp.position.set(b.x, 0, b.z);
      var h = b.h * 1.35; // 显示放大：真实判定仍用米制平面坐标，层高做了视觉夸张
      var mat = new THREE.MeshStandardMaterial({ color: kindColor(b.kind), roughness: 0.72, metalness: 0.06, emissive: 0x000000 });
      var body = new THREE.Mesh(new THREE.BoxGeometry(b.w, h, b.d), mat);
      body.position.y = h / 2; grp.add(body);
      // 屋顶压顶
      var roof = new THREE.Mesh(new THREE.BoxGeometry(b.w + 3, 2.2, b.d + 3), new THREE.MeshStandardMaterial({ color: b.kind === 'depot' ? 0x8fbf2c : COL.roof, roughness: 0.8 }));
      roof.position.y = h + 1.1; grp.add(roof);
      // 檐口线
      var edge = new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry), new THREE.LineBasicMaterial({ color: 0x0b120e, transparent: true, opacity: 0.55 }));
      edge.position.y = h / 2; grp.add(edge);
      // 窗带（宿舍/教学：横向发光条）
      if (b.kind === 'dorm' || b.kind === 'teach') {
        var rows = Math.max(2, Math.floor(h / 7));
        for (var r = 0; r < rows; r++) {
          var strip = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.82, 1.1, 0.4), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.42 }));
          strip.position.set(0, 4 + r * (h - 6) / rows, b.d / 2 + 0.25); grp.add(strip);
          var strip2 = strip.clone(); strip2.position.z = -b.d / 2 - 0.25; grp.add(strip2);
        }
      }
      if (b.kind === 'depot') {
        var glow = new THREE.Mesh(new THREE.BoxGeometry(b.w + 10, 0.4, b.d + 10), new THREE.MeshBasicMaterial({ color: COL.lime, transparent: true, opacity: 0.35 }));
        glow.position.y = 0.5; grp.add(glow);
      }
      body.userData.bld = b.id; body.userData.isBld = true;
      grp.userData.bldId = b.id;
      root.add(grp);
      bldMeshes[b.id] = body; bldMats[b.id] = mat;
    });
  }

  function makeLabel(text, color, scale) {
    var c = document.createElement('canvas'); c.width = 256; c.height = 72;
    var x = c.getContext('2d');
    x.fillStyle = 'rgba(11,15,12,0.72)'; roundRect(x, 4, 10, 248, 52, 10); x.fill();
    x.strokeStyle = color; x.lineWidth = 2; roundRect(x, 4, 10, 248, 52, 10); x.stroke();
    x.fillStyle = '#f3eddf'; x.font = '600 30px "Noto Sans SC","Microsoft YaHei",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, 128, 37);
    var tex = new THREE.CanvasTexture(c); tex.minFilter = THREE.LinearFilter;
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(46 * (scale || 1), 13 * (scale || 1), 1);
    return sp;
  }
  function roundRect(x, a, b, w, h, r) {
    x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath();
  }

  function buildLabels() {
    D.BLDG.forEach(function (b) {
      if (b.kind === 'depot') return;
      var sp = makeLabel(b.name, 'rgba(201,242,75,0.55)', 1);
      sp.position.set(b.x, b.h * 1.35 + 16, b.z); root.add(sp); labels.push(sp);
    });
    D.BLDG.filter(function (b) { return b.kind === 'depot'; }).forEach(function (b) {
      var sp = makeLabel(b.name, 'rgba(201,242,75,0.9)', 0.86);
      sp.position.set(b.x, 16, b.z); root.add(sp); labels.push(sp);
    });
  }

  function buildMarkers() {
    D.BLDG.forEach(function (b) {
      var g = new THREE.Group(); g.position.set(b.x, b.h * 1.35 + 26, b.z);
      var oct = new THREE.Mesh(new THREE.OctahedronGeometry(5.2, 0), new THREE.MeshBasicMaterial({ color: COL.lime }));
      g.add(oct);
      var halo = new THREE.Mesh(new THREE.RingGeometry(6.4, 8.2, 24), new THREE.MeshBasicMaterial({ color: COL.lime, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
      halo.rotation.x = -Math.PI / 2; halo.position.y = -8; g.add(halo);
      g.visible = false; root.add(g);
      markers[b.id] = { grp: g, oct: oct, halo: halo, n: 0 };
    });
  }

  function refresh(state) {
    stateRef = state;
    if (!ready || !state) return;
    var counts = {};
    state.listings.forEach(function (x) { if (x.status === 'on') counts[x.bld] = (counts[x.bld] || 0) + 1; });
    Object.keys(markers).forEach(function (id) {
      var m = markers[id], n = counts[id] || 0; m.n = n; m.grp.visible = n > 0;
      var s = 0.8 + Math.min(4, n) * 0.12; m.grp.scale.set(s, s, s);
    });
  }

  function clearRoute() {
    if (routeGroup) { root.remove(routeGroup); routeGroup = null; }
    movingDot = null; routePts = []; routeLen = 0; routeDist = 0;
  }

  // 显示一条交接路线：从卖家楼栋到交接点，沿校园路网
  function showRoute(order) {
    clearRoute();
    if (!order || !ready) return null;
    var rt = M.orderRoute(order);
    if (!rt.pts || rt.pts.length < 2) return null;
    var v3 = rt.pts.map(function (p) { return new THREE.Vector3(p[0], 2.2, p[1]); });
    var curve = new THREE.CatmullRomCurve3(v3, false, 'catmullrom', 0.06);
    var tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 1.9, 8, false), new THREE.MeshBasicMaterial({ color: COL.lime }));
    routeGroup = new THREE.Group(); routeGroup.add(tube);
    // 起点 / 终点标记
    var s = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 0.8, 24), new THREE.MeshBasicMaterial({ color: COL.amber, transparent: true, opacity: 0.85 }));
    s.position.set(rt.pts[0][0], 1.2, rt.pts[0][1]); routeGroup.add(s);
    var e = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 0.8, 24), new THREE.MeshBasicMaterial({ color: COL.lime, transparent: true, opacity: 0.85 }));
    e.position.set(rt.pts[rt.pts.length - 1][0], 1.2, rt.pts[rt.pts.length - 1][1]); routeGroup.add(e);
    // 起点光柱
    var beam = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 34, 12, 1, true), new THREE.MeshBasicMaterial({ color: COL.amber, transparent: true, opacity: 0.28, side: THREE.DoubleSide }));
    beam.position.set(rt.pts[0][0], 17, rt.pts[0][1]); routeGroup.add(beam);
    root.add(routeGroup);
    movingDot = new THREE.Mesh(new THREE.SphereGeometry(4.2, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    root.add(movingDot);
    routePts = rt.pts; routeDist = rt.dist; routeLen = 0; routeT = 0;
    for (var i = 1; i < v3.length; i++) routeLen += v3[i].distanceTo(v3[i - 1]);
    return rt;
  }

  function setView(name) {
    var v = {
      iso: { theta: -0.62, phi: 0.92, r: 640, tx: 0, ty: 0, tz: 15 },
      top: { theta: -1.5708, phi: 0.06, r: 620, tx: 0, ty: 0, tz: 10 },
      south: { theta: 0.0, phi: 0.95, r: 470, tx: 0, ty: 0, tz: 110 },
      north: { theta: 3.14, phi: 0.95, r: 470, tx: 0, ty: 0, tz: -60 },
      depot: { theta: -0.4, phi: 0.78, r: 330, tx: 150, ty: 0, tz: -40 }
    }[name] || { theta: -0.62, phi: 0.92, r: 640, tx: 0, ty: 0, tz: 15 };
    cam.gTheta = v.theta; cam.gPhi = v.phi; cam.gR = v.r; cam.gTx = v.tx; cam.gTy = v.ty; cam.gTz = v.tz;
  }

  function focusOn(bldId) {
    var b = M.bldOf(bldId); if (!b) return;
    cam.gTx = b.x * 0.7; cam.gTz = b.z * 0.7 + 10; cam.gR = 420; cam.gPhi = 0.86;
    selected = bldId; highlight();
  }

  function highlight() {
    D.BLDG.forEach(function (b) {
      var m = bldMats[b.id]; if (!m) return;
      if (b.id === selected) m.emissive.setHex(0x4a5a1a);
      else if (b.id === hovered) m.emissive.setHex(0x263014);
      else m.emissive.setHex(0x000000);
    });
  }

  function onResize() {
    if (!ready || !container) return;
    var w = container.clientWidth, h = container.clientHeight;
    if (w < 10 || h < 10) return;
    camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h);
  }

  function bindEvents() {
    var dom = renderer.domElement;
    dom.style.touchAction = 'none';
    dom.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, moved: 0, sx: e.clientX, sy: e.clientY, t: Date.now() }; dom.setPointerCapture(e.pointerId); });
    dom.addEventListener('pointermove', function (e) {
      var r = dom.getBoundingClientRect();
      mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1; mouse.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      if (drag) {
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
        cam.gTheta -= dx * 0.0052; cam.gPhi = Math.max(0.08, Math.min(1.45, cam.gPhi - dy * 0.0042));
      } else {
        var hb = pick(); if (hb !== hovered) { hovered = hb; highlight(); dom.style.cursor = hb ? 'pointer' : 'grab'; }
      }
    });
    dom.addEventListener('pointerup', function (e) {
      if (drag && drag.moved < 8 && Date.now() - drag.t < 500) {
        var hb = pick();
        if (hb) { selected = hb; highlight(); if (pickCb) pickCb(hb); }
      }
      drag = null;
    });
    dom.addEventListener('pointercancel', function () { drag = null; });
    dom.addEventListener('wheel', function (e) { e.preventDefault(); cam.gR = Math.max(190, Math.min(1050, cam.gR * (1 + Math.sign(e.deltaY) * 0.09))); }, { passive: false });
    dom.addEventListener('dblclick', function () { setView('iso'); });
    window.addEventListener('resize', onResize);
  }

  function pick() {
    raycaster.setFromCamera(mouse, camera);
    var arr = Object.keys(bldMeshes).map(function (k) { return bldMeshes[k]; });
    var hit = raycaster.intersectObjects(arr, false);
    return hit.length ? hit[0].object.userData.bld : null;
  }

  function tick() {
    if (!running) return;
    requestAnimationFrame(tick);
    var t = clock ? clock.getElapsedTime() : 0;
    // 相机缓动
    var k = 0.085;
    cam.theta += (cam.gTheta - cam.theta) * k; cam.phi += (cam.gPhi - cam.phi) * k; cam.r += (cam.gR - cam.r) * k;
    cam.tx += (cam.gTx - cam.tx) * k; cam.ty += (cam.gTy - cam.ty) * k; cam.tz += (cam.gTz - cam.tz) * k;
    var sp = Math.sin(cam.phi), cp = Math.cos(cam.phi);
    camera.position.set(cam.tx + cam.r * sp * Math.sin(cam.theta), cam.ty + cam.r * cp, cam.tz + cam.r * sp * Math.cos(cam.theta));
    camera.lookAt(cam.tx, cam.ty, cam.tz);
    // 标记浮动
    Object.keys(markers).forEach(function (id, i) {
      var m = markers[id]; if (!m.grp.visible) return;
      m.oct.rotation.y = t * 1.2 + i; m.oct.position.y = Math.sin(t * 2 + i) * 1.8;
      m.halo.scale.setScalar(1 + 0.18 * Math.sin(t * 2.4 + i));
    });
    // 路线动画
    if (movingDot && routePts.length > 1) {
      routeT = (routeT + 0.0055) % 1;
      var f = routeT * (routePts.length - 1), i0 = Math.floor(f), i1 = Math.min(routePts.length - 1, i0 + 1), fr = f - i0;
      movingDot.position.set(routePts[i0][0] + (routePts[i1][0] - routePts[i0][0]) * fr, 4.5 + Math.sin(t * 5) * 0.8, routePts[i0][1] + (routePts[i1][1] - routePts[i0][1]) * fr);
    }
    renderer.render(scene, camera);
  }

  window.SHIYI_3D = {
    init: init, refresh: refresh, showRoute: showRoute, clearRoute: clearRoute, setView: setView, focusOn: focusOn,
    onPick: function (cb) { pickCb = cb; },
    resize: onResize,
    isReady: function () { return ready; },
    info: function () { return { ready: ready, buildings: Object.keys(bldMeshes).length, routeDist: routeDist }; }
  };
})();
