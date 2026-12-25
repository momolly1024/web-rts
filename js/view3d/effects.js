// 3D 的演出：釣竿、釣線與浮標，釣上岸的魚（或破靴子）與水花，投石器的石彈與落地塵土，
// 主堡倒塌的落石與塵浪。只讀取世界狀態。view 是 stage.js 的場景狀態（用到 scene、live、wreck）。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var CHUNKS = 36, PUFFS = 22, DROPS = 5, GRAVITY = 9;

  // 固定亂數：同一編號每幀結果相同
  function rnd(i, k) {
    var s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
    return s - Math.floor(s);
  }

  // 過場開始 t 秒時第 i 塊落石的位置（相對主堡中心，單位為格）；還沒掉下來回傳 null。
  // 由屋頂高度往外拋，落地彈一次後留在原地成為瓦礫堆。
  function chunk(i, t, size) {
    var age = t - (0.4 + rnd(i, 21) * 1.5);
    if (age < 0) return null;
    var h0 = 0.8 + rnd(i, 22) * 1.8, fall = Math.sqrt(2 * h0 / GRAVITY), bounce = 0.3 * GRAVITY * fall;
    var after = age - fall, settle = fall + 2 * bounce / GRAVITY;
    var y = after < 0 ? h0 - GRAVITY * age * age / 2 : Math.max(0, bounce * after - GRAVITY * after * after / 2);
    var moving = Math.min(age, settle), angle = rnd(i, 23) * Math.PI * 2;
    var reach = size * (0.15 + rnd(i, 24) * 0.3) + rnd(i, 25) * 0.6 * moving;
    return {
      x: Math.cos(angle) * reach, y: y, z: Math.sin(angle) * reach,
      spin: rnd(i, 28) * 6 + moving * (rnd(i, 29) - 0.5) * 14
    };
  }

  function fishModel(kind) {
    var S = RTS.shapes, g = new THREE.Group();
    if (kind === 'boot') {
      S.box(g, 0.16, 0.3, 0.16, 0x6f4b2f, -0.04, -0.12, 0);
      S.box(g, 0.3, 0.12, 0.17, 0x6f4b2f, 0.03, -0.18, 0);
      return g;
    }
    var look = RTS.fishingView.FISH[kind], color = parseInt(look.body.slice(1), 16), r = look.size * 1.2;
    S.ball(g, r, color, 0, 0, 0).scale.set(1.25, 0.7, 0.45);
    var tail = S.cylinder(g, 0, r * 0.6, r * 0.85, color, 0, 0, 0, 4);
    tail.rotation.z = -Math.PI / 2;
    tail.position.set(-r * 1.55, 0, 0);
    tail.scale.z = 0.3;
    [-1, 1].forEach(function (side) { S.ball(g, r * 0.11, 0x1c1a17, r * 0.85, r * 0.14, side * r * 0.36); });
    g.userData.tail = tail;
    return g;
  }

  function catchModel(fx) {
    var g = new THREE.Group(), body = fishModel(fx.fish), drops = [];
    g.add(body);
    for (var i = 0; i < DROPS; i++) drops.push(RTS.shapes.ball(g, 0.05, 0xe1f4ff, 0, 0, 0));
    g.userData = { body: body, drops: drops };
    return g;
  }

  function poseCatch(g, fx) {
    var t = fx.age / fx.life, fly = Math.min(1, t / 0.55), body = g.userData.body;
    var dx = fx.x2 - fx.x1, dz = fx.y2 - fx.y1;
    body.visible = fly < 1;
    body.position.set(fx.x1 + dx * fly, Math.sin(fly * Math.PI) * 1.1 + 0.4 * fly + RTS.terrain3d.WATER_LEVEL * (1 - fly), fx.y1 + dz * fly);
    // 頭朝村民、在空中翻滾
    body.rotation.set(0, -Math.atan2(dz, dx), fly * Math.PI * (fx.fish === 'boot' ? 4 : 2), 'YZX');
    if (body.children[0] && body.children[0].userData.tail) {
      body.children[0].userData.tail.rotation.y = Math.sin(fx.age * 30) * 0.5;
    }
    var s = t / 0.35;
    g.userData.drops.forEach(function (d, i) {
      var k = i - (DROPS - 1) / 2;
      d.visible = s < 1;
      d.position.set(fx.x1 + k * 0.18 * s, (0.5 - Math.abs(k) * 0.1) * Math.sin(s * Math.PI), fx.y1 - k * 0.12 * s);
      d.position.y += RTS.terrain3d.WATER_LEVEL;
    });
  }

  function visible(app, x, y) {
    return RTS.fog.tile(app.world, app.human, Math.floor(x), Math.floor(y)) === RTS.fog.VISIBLE;
  }

  // 把長度 1 的細桿拉到兩點之間
  function stretch(rod, a, b) {
    var along = new THREE.Vector3().subVectors(b, a), length = along.length();
    rod.position.copy(a).addScaledVector(along, 0.5);
    rod.scale.set(1, length, 1);
    rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.divideScalar(length || 1));
  }

  function tackleModel() {
    var S = RTS.shapes, g = new THREE.Group(), lines = [];
    var pole = S.cylinder(g, 0.016, 0.03, 1, 0x6b4a2b, 0, 0, 0, 5);
    for (var i = 0; i < 6; i++) lines.push(S.cylinder(g, 0.007, 0.007, 1, 0xf0f0e6, 0, 0, 0, 3));
    var bob = new THREE.Group();
    S.ball(bob, 0.065, 0xe8503c, 0, 0, 0);
    S.ball(bob, 0.042, 0xf4f1e6, 0, 0.055, 0);
    g.add(bob);
    var ripple = S.ring(g, 1, 0.12, 0xe1f4ff, 0);
    g.userData = { pole: pole, lines: lines, bob: bob, ripple: ripple };
    return g;
  }

  // 拋竿中的村民：快上鉤時浮標亂跳、竿子彎低、釣線拉直
  function poseTackle(g, u, time) {
    var o = u.order, part = g.userData;
    var bite = o.timer > 0 && o.timer <= RTS.data.fishing.bite;
    // 浮標落在水格中靠岸的位置
    var wx = o.wx + 0.5 + (u.x - o.wx - 0.5) * 0.2, wz = o.wy + 0.5 + (u.y - o.wy - 0.5) * 0.2;
    var len = Math.hypot(wx - u.x, wz - u.y) || 1, dx = (wx - u.x) / len, dz = (wz - u.y) / len;
    var hand = new THREE.Vector3(u.x + dx * 0.14, 0.34, u.y + dz * 0.14);
    var tip = new THREE.Vector3(u.x + dx * 0.55, bite ? 0.55 : 0.9, u.y + dz * 0.55);
    var phase = time * (bite ? 22 : 2.5) + u.id;
    var float = new THREE.Vector3(wx, RTS.terrain3d.WATER_LEVEL + 0.03 + Math.sin(phase) * (bite ? 0.07 : 0.015), wz);
    stretch(part.pole, hand, tip);
    var last = tip, n = part.lines.length;
    part.lines.forEach(function (line, i) {
      var t = (i + 1) / n, next = new THREE.Vector3().lerpVectors(tip, float, t);
      if (!bite) next.y -= Math.sin(t * Math.PI) * 0.18;     // 沒魚時釣線下垂
      stretch(line, last, next);
      last = next;
    });
    part.bob.position.copy(float);
    var ring = (time * (bite ? 2.4 : 0.6) + u.id * 0.37) % 1;
    part.ripple.position.set(wx, RTS.terrain3d.WATER_LEVEL + 0.02, wz);
    part.ripple.scale.setScalar(0.08 + ring * (bite ? 0.4 : 0.28));
  }

  function shotModel() {
    var S = RTS.shapes, g = new THREE.Group();
    var stone = S.ball(g, 0.13, 0x9aa0a6, 0, 0, 0);
    var shade = S.cylinder(g, 0.12, 0.12, 0.004, 0x3c4a28, 0, 0, 0, 10);
    shade.castShadow = false;
    g.userData = { stone: stone, shade: shade };
    return g;
  }

  // 飛行中的石彈：高度和 2D 版的拋物線一致
  function poseShot(g, s, at) {
    var peak = 0.8 + s.flight * 0.9;
    var h = 0.55 * (1 - at.t) + 4 * peak * at.t * (1 - at.t);
    g.userData.stone.position.set(at.x, h * 0.82, at.z);        // 格的投影高度換成場景高度
    g.userData.stone.rotation.set(at.t * 9, at.t * 5, 0);
    g.userData.shade.position.set(at.x, 0.015, at.z);
  }

  function boomModel() {
    var S = RTS.shapes, g = new THREE.Group(), bits = [], puffs = [];
    var geometry = new THREE.IcosahedronGeometry(1, 1);
    var dust = new THREE.MeshLambertMaterial({ color: 0xb39a72, transparent: true, depthWrite: false });
    for (var i = 0; i < 9; i++) bits.push(S.gem(g, 0.06 + rnd(i, 41) * 0.05, i % 2 ? 0x9aa0a6 : 0x6f665c, 0, 0, 0));
    for (var k = 0; k < 8; k++) {
      var puff = new THREE.Mesh(geometry, dust);
      g.add(puff);
      puffs.push(puff);
    }
    g.userData = { bits: bits, puffs: puffs, dispose: function () { geometry.dispose(); dust.dispose(); } };
    return g;
  }

  // 落地：塵土擴散到傷害半徑，碎石往外飛
  function poseBoom(g, fx) {
    var t = fx.age / fx.life, radius = RTS.data.units.catapult.attack.splash.radius;
    g.position.set(fx.x2, 0, fx.y2);
    g.userData.bits.forEach(function (m, i) {
      var a = i * 0.7 + 0.4, out = radius * (0.3 + rnd(i, 42) * 0.7) * t;
      m.position.set(Math.cos(a) * out, Math.sin(t * Math.PI) * (0.8 + rnd(i, 43) * 0.9), Math.sin(a) * out);
      m.rotation.set(t * 8 + i, t * 5, 0);
    });
    g.userData.puffs.forEach(function (p, i) {
      var a = i * Math.PI / 4, out = radius * (0.5 + 0.7 * t);
      p.position.set(Math.cos(a) * out, 0.25 + 0.6 * t, Math.sin(a) * out);
      p.scale.setScalar(0.28 + 0.38 * t);
    });
    g.userData.puffs[0].material.opacity = 0.85 * (1 - t);
  }

  // 依來源物件增減模型：alive 回傳 { 模型鍵, 擺姿勢 }
  function sync(view, app) {
    var world = app.world, seen = new Set();
    function show(source, make, pose) {
      var g = view.live.get(source);
      if (!g) {
        g = make();
        view.scene.add(g);
        view.live.set(source, g);
      }
      pose(g);
      seen.add(source);
    }
    world.entities.forEach(function (u) {
      if (!RTS.fishingView.isCasting(u) || !visible(app, u.x, u.y)) return;
      show(u, tackleModel, function (g) { poseTackle(g, u, world.time); });
    });
    world.shots.forEach(function (s) {
      var t = Math.min(1, s.age / s.flight);
      var at = { t: t, x: s.x1 + (s.x2 - s.x1) * t, z: s.y1 + (s.y2 - s.y1) * t };
      if (!visible(app, at.x, at.z)) return;
      show(s, shotModel, function (g) { poseShot(g, s, at); });
    });
    world.effects.forEach(function (fx) {
      if ((fx.type !== 'catch' && fx.type !== 'boom') || !visible(app, fx.x2, fx.y2)) return;
      if (fx.type === 'catch') show(fx, function () { return catchModel(fx); }, function (g) { poseCatch(g, fx); });
      else show(fx, boomModel, function (g) { poseBoom(g, fx); });
    });
    view.live.forEach(function (g, source) {
      if (seen.has(source)) return;
      remove(view, g);
      view.live.delete(source);
    });
  }

  function remove(view, g) {
    view.scene.remove(g);
    if (g.userData.dispose) g.userData.dispose();
  }

  function wreckModel(ruin) {
    var S = RTS.shapes, group = new THREE.Group(), chunks = [], puffs = [];
    var roof = parseInt(RTS.data.players[ruin.owner].color.slice(1), 16);
    var geometry = new THREE.IcosahedronGeometry(1, 1);
    for (var i = 0; i < CHUNKS; i++) {
      var w = 0.16 + rnd(i, 26) * 0.2;
      var box = S.box(group, w, w * (0.5 + rnd(i, 27) * 0.5), w * 0.8, i % 3 === 0 ? roof : i % 2 ? 0x9a958a : 0x5b4a38);
      chunks.push(box);
    }
    for (var k = 0; k < PUFFS; k++) {
      // 每團塵土各自淡出，材質不能共用
      var puff = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: 0xc8b99b, transparent: true, depthWrite: false }));
      group.add(puff);
      puffs.push(puff);
    }
    group.userData = { chunks: chunks, puffs: puffs, geometry: geometry };
    return group;
  }

  function dropWreck(view) {
    if (!view.wreck) return;
    view.scene.remove(view.wreck.group);
    view.wreck.group.userData.puffs.forEach(function (p) { p.material.dispose(); });
    view.wreck.group.userData.geometry.dispose();
    view.wreck = null;
  }

  function poseWreck(group, t, size) {
    group.userData.chunks.forEach(function (m, i) {
      var at = chunk(i, t, size);
      m.visible = !!at;
      if (!at) return;
      m.position.set(at.x, at.y + 0.08, at.z);
      m.rotation.set(at.spin, at.spin * 0.7, at.spin * 0.4);
    });
    group.userData.puffs.forEach(function (p, i) {
      var age = (t - (0.5 + rnd(i, 31) * 1.6)) / 1.2;
      p.visible = age > 0 && age < 1;
      if (!p.visible) return;
      var angle = rnd(i, 32) * Math.PI * 2, reach = size * (0.3 + 0.55 * age);
      p.position.set(Math.cos(angle) * reach, 0.2 + age * (0.4 + rnd(i, 33)), Math.sin(angle) * reach);
      p.scale.setScalar(0.25 + 0.5 * age);
      p.material.opacity = 0.55 * (1 - age);
    });
  }

  // 過場播完後瓦礫堆留在原地，直到換一局
  function wreck(view, app) {
    var f = app.finale;
    if (!f) return;
    if (!view.wreck || view.wreck.finale !== f) {
      dropWreck(view);
      view.wreck = { finale: f, group: wreckModel(f.ruin) };
      view.wreck.group.position.set(f.center.x, 0, f.center.y);
      view.scene.add(view.wreck.group);
    }
    poseWreck(view.wreck.group, f.t, f.ruin.w);
  }

  function reset(view) {
    view.live.forEach(function (g) { remove(view, g); });
    view.live.clear();
    dropWreck(view);
  }

  function update(view, app) {
    sync(view, app);
    wreck(view, app);
  }

  RTS.effects3d = { update: update, reset: reset, chunk: chunk };
})();
