// 3D 場景：WebGL 畫布、鏡頭、燈光，以及讓場景物件跟上世界狀態。只讀取世界狀態。
// 血條、集結旗、放置格線、箭矢等仍由 view/render.js 畫在上層的 2D 畫布。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var DISTANCE = 60;
  var CORPSE = 1.3;          // 倒地動畫保留秒數
  var view = null, element = null, wanted = false;     // 起始畫面讀到玩家的選擇後才會設定

  function create(canvas) {
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    } catch (err) {
      console.warn('WebGL unavailable, keeping the 2D view', err);
      return null;
    }
    renderer.setClearColor(0x2c3820);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    var scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x777766, 0.72));
    var sun = new THREE.DirectionalLight(0xfff2d8, 0.55);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0008;
    scene.add(sun);
    scene.add(sun.target);
    var camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, DISTANCE * 3);
    return {
      renderer: renderer, scene: scene, camera: camera, sun: sun,
      pool: new Map(), corpses: [], marks: new Map(), catches: new Map(), wreck: null, world: null, terrain: null,
      time: 0, clock: 0, ghost: null, ghostKey: '', size: ''
    };
  }

  function aim(cam) {
    var o = RTS.camera.orthoView(cam), c = view.camera;
    c.left = -o.halfW;
    c.right = o.halfW;
    c.top = o.halfH;
    c.bottom = -o.halfH;
    var flat = Math.cos(o.elevation) * DISTANCE;
    c.position.set(o.target.x + Math.sin(o.yaw) * flat, Math.sin(o.elevation) * DISTANCE, o.target.y + Math.cos(o.yaw) * flat);
    c.lookAt(o.target.x, 0, o.target.y);
    c.updateProjectionMatrix();
    var reach = Math.max(o.halfW, o.halfH) * 1.8 + 3, s = view.sun.shadow.camera;
    view.sun.target.position.set(o.target.x, 0, o.target.y);
    view.sun.position.set(o.target.x - 8, 18, o.target.y + 6);
    if (s.right !== reach) {
      s.left = s.bottom = -reach;
      s.right = s.top = reach;
      s.far = 80;
      s.updateProjectionMatrix();
    }
  }

  function resize(cam) {
    var ratio = Math.min(2, window.devicePixelRatio || 1), size = cam.viewW + 'x' + cam.viewH + '@' + ratio;
    if (size === view.size) return;
    view.size = size;
    view.renderer.setPixelRatio(ratio);
    view.renderer.setSize(cam.viewW, cam.viewH, false);
  }

  // 移除物件；角色骨架的貼圖要另外釋放
  function drop(group) {
    view.scene.remove(group);
    group.traverse(function (o) { if (o.isSkinnedMesh) o.skeleton.dispose(); });
  }

  // 換一局：清掉舊物件，重鋪地面
  function reset(world, cam) {
    view.pool.forEach(function (item) { drop(item.group); });
    view.corpses.forEach(function (item) { drop(item.group); });
    view.marks.forEach(function (m) { view.scene.remove(m); });
    view.pool.clear();
    RTS.effects3d.reset(view);
    view.marks.clear();
    view.corpses = [];
    if (view.terrain) view.terrain.dispose();
    view.terrain = RTS.terrain3d.create(view.scene, world.map, cam);
    view.world = world;
    view.time = world.time;
  }

  // 已探索但看不見的東西換成暗色材質
  function dim(object) {
    object.traverse(function (o) {
      if (!o.isMesh) return;
      var source = o.material;
      o.material = RTS.assets3d.material('dim' + source.uuid, function () {
        var m = source.clone();
        m.color.multiplyScalar(0.55);
        return m;
      });
    });
  }

  function wallLinks(walls, e) {
    function has(x, y) { return walls.has(e.owner + ':' + x + ':' + y); }
    return { e: has(e.x + 1, e.y), w: has(e.x - 1, e.y), s: has(e.x, e.y + 1), n: has(e.x, e.y - 1) };
  }

  // 建築與天然物件：外觀由 key 決定，key 改變才重建
  function fixed(world, human, e, walls) {
    var key, make, dimmed;
    if (e.kind === 'node') {
      dimmed = RTS.fog.tile(world, human, e.x, e.y) !== RTS.fog.VISIBLE;
      key = 'n' + e.type + dimmed;
      make = function () { return RTS.structures3d.node(e.type, e.id); };
    } else {
      var civ = world.players[e.owner].civ;
      var age = e.ghost ? e.age : RTS.research.age(world, e.owner);
      var stage = e.complete ? -1 : Math.min(2, Math.floor(e.progress * 3));
      var links = e.type === 'wall' && e.complete ? wallLinks(walls, e) : null;
      var variant = e.branch || '';
      dimmed = !!e.ghost;
      key = [e.type, e.owner, civ, age, e.dir, e.w, stage, variant, dimmed, links && [links.e, links.w, links.s, links.n]].join('|');
      make = function () {
        var look = { owner: e.owner, civ: civ, age: age || 0, dir: e.dir, h: e.h, stage: stage, variant: variant };
        if (stage < 0 && e.type === 'wall') return RTS.structures3d.wall(look, links);
        if (stage < 0 && e.type === 'gate') return RTS.structures3d.gate(look, e.w, e.h);
        return RTS.buildings3d.create(e.type, e.w, look);
      };
    }
    var item = view.pool.get(e.id);
    if (!item || item.key !== key) {
      if (item) drop(item.group);
      item = { key: key, group: make() };
      if (dimmed) dim(item.group);
      view.scene.add(item.group);
      view.pool.set(e.id, item);
    }
    var cx = e.x + e.w / 2, cz = e.y + e.h / 2;
    item.group.position.set(cx, 0, cz);
    item.group.rotation.set(0, 0, 0);
    if (e.collapse !== undefined) {
      // 整座歪斜著沉進地面（不壓扁，壓扁看起來會像一張紙片）
      var p = e.collapse;
      if (item.height === undefined) item.height = new THREE.Box3().setFromObject(item.group).max.y;
      item.group.position.x += Math.sin(p * 70) * 0.08 * (1 - p);
      item.group.position.y = -item.height * 0.92 * p;
      item.group.rotation.set(-0.12 * p, 0, 0.26 * p);
    }
    var crops = item.group.userData.crops;
    if (crops && e.amount !== undefined) {
      var full = Math.max(1, RTS.farm.food(world, e.owner));
      crops.scale.y = 0.25 + 0.75 * Math.min(1, e.amount / full);
    }
    return item;
  }

  function heading(world, item, e, moved, dx, dz) {
    if (moved) return Math.atan2(dx, dz);
    var o = e.order || {}, target = o.targetId ? world.entities.get(o.targetId) : null;
    if (e.swing > 0 || item.casting) {
      var t = item.casting ? { x: o.wx + 0.5, y: o.wy + 0.5 } : target && RTS.world.center(target);
      if (t) return Math.atan2(t.x - e.x, t.y - e.y);
    }
    if (item.angle !== undefined) return item.angle;
    return Math.PI / 4 + e.facing * 0.6;
  }

  // 單位與動物
  function actor(world, e, dt) {
    var item = view.pool.get(e.id);
    var tier = e.kind === 'unit' ? RTS.research.tier(world, e.owner, e.type) : 0;
    // 開局畫面換民族時世界不重建，民族要算進 key（村民帽子顏色）
    var civ = e.kind === 'unit' ? world.players[e.owner].civ : '';
    var key = e.kind + e.type + e.owner + civ + ':' + tier + (e.kind === 'unit' && RTS.actors.isHurt(e) ? 'hurt' : '');
    if (!item || item.key !== key) {
      var before = item;
      if (item) drop(item.group);
      item = e.kind === 'unit' ? RTS.actors.unit(e, RTS.data.players[e.owner].color, civ) : RTS.actors.creature(e);
      item.key = key;
      item.x = e.x;
      item.y = e.y;
      item.still = 1;
      item.acting = 0;
      if (before) {       // 只是換外觀：沿用位置與朝向，不要轉一下
        item.x = before.x;
        item.y = before.y;
        item.angle = before.angle;
        item.still = before.still;
        item.acting = before.acting;
        item.placed = before.placed;
        item.group.rotation.y = before.group.rotation.y;
      }
      if (tier) {
        var mounted = e.type === 'cavalry' || e.type === 'lancer';
        item.badge = RTS.shapes.cylinder(item.group, 0, 0.07, 0.22, tier >= 2 ? 0xffd84a : 0xf4f1e6, 0, mounted ? 1.18 : 0.95, 0, 6);
      }
      view.scene.add(item.group);
      view.pool.set(e.id, item);
    }
    var dx = e.x - item.x, dz = e.y - item.y, moved = Math.hypot(dx, dz) > 0.001;
    item.entity = e;
    item.x = e.x;
    item.y = e.y;
    // 模擬步與畫面更新不同步，偶爾一幀沒位移：短暫停頓仍算移動中
    item.still = moved ? 0 : item.still + dt;
    item.acting = e.swing > 0 ? 0.45 : Math.max(0, item.acting - dt);
    item.casting = !!RTS.fishingView.isCasting(e);
    var walking = item.still < 0.12;
    var state = walking ? 'move' : item.acting > 0 ? (e.order && e.order.type === 'gather' ? 'work' : 'act') : 'idle';
    item.angle = heading(world, item, e, moved, dx, dz);
    item.group.position.set(e.x, 0, e.y);
    var turn = item.angle - item.group.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    // 剛建立時直接面向目標；之後只在模擬有前進時轉（多數畫面幀 dt 為 0，不能整段轉完）
    item.group.rotation.y += item.placed ? turn * Math.min(1, dt * 14) : turn;
    item.placed = true;
    item.step(e, state, dt);
    return item;
  }

  // 單位從畫面消失：血量歸零才播倒地；進駐建築或走進迷霧的直接移除
  function retire(item, dt) {
    if (!item.die || item.entity.hp > 0) { drop(item.group); return; }
    item.left = CORPSE;
    if (item.badge) item.badge.visible = false;
    item.die(dt);
    view.corpses.push(item);
  }

  // 放置建築的半透明預覽（城牆只用地面格子表示）
  function placement(app) {
    var spot = app.placement && app.placement !== 'wall' ? RTS.input.placementTile(app) : null;
    var civ = app.world.players[app.human].civ;
    var age = RTS.research.age(app.world, app.human);
    var key = spot ? [app.placement, spot.dir, civ, age].join('|') : '';
    if (key !== view.ghostKey) {
      if (view.ghost) drop(view.ghost);
      view.ghost = null;
      view.ghostKey = key;
      if (spot) {
        var area = RTS.world.footprint(app.placement, spot.dir);
        var look = { owner: app.human, civ: civ, age: age, dir: spot.dir, stage: -1, variant: '' };
        view.ghost = app.placement === 'gate' ? RTS.structures3d.gate(look, area.w, area.h)
          : RTS.buildings3d.create(app.placement, area.w, look);
        view.ghost.userData.area = area;
        view.ghost.traverse(function (o) {
          if (!o.isMesh) return;
          var source = o.material;
          o.castShadow = false;
          o.material = RTS.assets3d.material('ghost' + source.uuid, function () {
            var m = source.clone();
            m.transparent = true;
            m.opacity = 0.6;
            return m;
          });
        });
        view.scene.add(view.ghost);
      }
    }
    if (view.ghost) view.ghost.position.set(spot.tx + view.ghost.userData.area.w / 2, 0, spot.ty + view.ghost.userData.area.h / 2);
  }

  function draw(app) {
    var world = app.world;
    if (world !== view.world) reset(world, app.cam);
    else if (!view.terrain.fits(app.cam)) {
      view.terrain.dispose();
      view.terrain = RTS.terrain3d.create(view.scene, world.map, app.cam);
    }
    var dt = Math.max(0, Math.min(0.25, world.time - view.time));
    view.time = world.time;
    // 結束過場時模擬已停，倒地動畫改用實際的畫面間隔
    var now = performance.now();
    var fxDt = world.over ? Math.min(0.1, (now - view.clock) / 1000) : dt;
    view.clock = now;
    resize(app.cam);
    aim(app.cam);
    view.terrain.update(world, app.human);

    var known = RTS.fog.perceived(world, app.human);
    var falling = RTS.finale.ghost(app);
    if (falling) known = known.filter(function (e) { return e.id !== falling.id; }).concat([falling]);
    var walls = new Set();
    known.forEach(function (e) {
      if (e.type === 'wall') walls.add(e.owner + ':' + e.x + ':' + e.y);
      else if (e.type === 'gate') {
        for (var x = e.x; x < e.x + e.w; x++) for (var y = e.y; y < e.y + e.h; y++) walls.add(e.owner + ':' + x + ':' + y);
      }
    });

    var alive = new Set();
    known.forEach(function (e) {
      if (e.kind === 'unit' || e.kind === 'animal') actor(world, e, dt);
      else fixed(world, app.human, e, walls);
      alive.add(e.id);
    });
    view.pool.forEach(function (item, id) {
      if (alive.has(id)) return;
      view.pool.delete(id);
      retire(item, dt);
    });
    view.corpses = view.corpses.filter(function (item) {
      item.left -= fxDt;
      item.die(fxDt);
      if (item.left > 0) return true;
      drop(item.group);
      return false;
    });

    RTS.marks3d.update(view, app, known);
    RTS.effects3d.update(view, app);
    placement(app);
    view.renderer.render(view.scene, view.camera);
  }

  // 素材載好且玩家選 3D 才啟用，否則顯示原本的 2D 畫面
  function apply() {
    var was = api.active;
    api.active = !!view && wanted;
    if (api.active && !was) view.world = null;      // 2D 期間場景沒更新，整個重建
    if (element) element.hidden = !api.active;
    RTS.depth.setLift(api.active ? 0.35 : 0.15);
  }

  var booted = false;

  function boot() {
    if (booted || !wanted || !element || api.failed) return;
    booted = true;
    RTS.loader3d.notice(true);
    RTS.loader3d.load().then(function () {
      var made = create(element);
      if (!made) return fail();
      return RTS.assets3d.load().then(function () {
        if (RTS.assets3d.store.failed) return fail();
        view = made;
        RTS.loader3d.notice(false);
        apply();
      });
    }).catch(function (err) {
      console.error('3D files failed to load, keeping the 2D view', err);
      fail();
    });
  }

  function start(canvas) {
    element = canvas;
    apply();
    if (!RTS.loader3d.supported()) fail();
  }

  // 起始畫面可能已經開著，失敗時要通知它更新選項
  function fail() {
    api.failed = true;
    RTS.loader3d.notice(false);
    if (api.onFail) api.onFail();
  }

  function setWanted(value) {
    wanted = value;
    apply();
    boot();
    // 下載中改回 2D 就收掉提示，再切回 3D 時顯示
    RTS.loader3d.notice(value && booted && !view && !api.failed);
  }

  var api = {
    active: false, failed: false, onFail: null, start: start, setWanted: setWanted, draw: draw,
    stats: function () { return view && view.renderer.info; }
  };
  RTS.view3d = api;
})();
