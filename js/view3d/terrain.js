// 地面、水面、迷霧與地圖外景觀。地面貼圖只畫一次；迷霧是蓋在上面的小貼圖，改變時只重傳它。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var PX = 10;             // 每格的貼圖像素
  var MIN_MARGIN = 26, MAX_MARGIN = 120;     // 地圖外鋪多少格景觀
  var GRASS = ['#7b9a4b', '#759447', '#80a04f'];
  var OUTER = ['#56693a', '#52653a', '#5a6e3d'];
  var WATER = '#4480ae', WATER_OUT = '#335d7e', SHORE = '#b9a974';
  var WATER_LEVEL = -0.16, BANK = 0x8a6f45;     // 水面比地面低這麼多，露出岸壁

  function canvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function waterAt(map, x, y) {
    if (x >= 0 && y >= 0 && x < map.width && y < map.height) return map.terrain[y * map.width + x] === RTS.map.TERRAIN.WATER;
    var t = RTS.scenery.tileAt(x, y, map.width, map.height);
    return !!t && t.water;
  }

  // 整張地面的底圖（不含迷霧）。水格留透明，底下是另一層較低的水面
  function paintBase(map, MARGIN) {
    var W = map.width + MARGIN * 2, H = map.height + MARGIN * 2;
    var c = canvas(W * PX, H * PX), g = c.getContext('2d');
    for (var y = -MARGIN; y < map.height + MARGIN; y++) {
      for (var x = -MARGIN; x < map.width + MARGIN; x++) {
        if (waterAt(map, x, y)) continue;
        var inside = x >= 0 && y >= 0 && x < map.width && y < map.height;
        var hash = Math.abs((x * 73 + y * 151 + x * y * 7) % 17);
        var px = (x + MARGIN) * PX, py = (y + MARGIN) * PX;
        g.fillStyle = (inside ? GRASS : OUTER)[hash % 3];
        g.fillRect(px, py, PX, PX);
        // 草葉斑點
        for (var i = 0; i < 4; i++) {
          var n = (hash * 31 + i * 47 + x * 13 + y * 29) & 1023;
          g.fillStyle = i % 2 ? 'rgba(255,255,200,0.12)' : 'rgba(20,40,0,0.14)';
          g.fillRect(px + n % (PX - 1), py + (n >> 4) % (PX - 2), 1, 2);
        }
        g.fillStyle = SHORE;        // 臨水的地面鋪一圈沙岸
        if (waterAt(map, x - 1, y)) g.fillRect(px, py, 2, PX);
        if (waterAt(map, x + 1, y)) g.fillRect(px + PX - 2, py, 2, PX);
        if (waterAt(map, x, y - 1)) g.fillRect(px, py, PX, 2);
        if (waterAt(map, x, y + 1)) g.fillRect(px, py + PX - 2, PX, 2);
      }
    }
    g.strokeStyle = '#1c1a17';
    g.lineWidth = 4;
    g.strokeRect(MARGIN * PX - 2, MARGIN * PX - 2, map.width * PX + 4, map.height * PX + 4);
    g.strokeStyle = 'rgba(244,231,190,0.75)';
    g.lineWidth = 1.5;
    g.strokeRect(MARGIN * PX - 2, MARGIN * PX - 2, map.width * PX + 4, map.height * PX + 4);
    return c;
  }

  // 水面貼圖：地圖內外深淺不同，加幾道波光
  function paintWater(map, MARGIN) {
    var W = map.width + MARGIN * 2, H = map.height + MARGIN * 2;
    var c = canvas(W * PX, H * PX), g = c.getContext('2d');
    g.fillStyle = WATER_OUT;
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = WATER;
    g.fillRect(MARGIN * PX, MARGIN * PX, map.width * PX, map.height * PX);
    g.fillStyle = 'rgba(220,242,255,0.28)';
    for (var i = 0; i < W * H; i += 3) {
      var n = (i * 7919) % 9973;
      g.fillRect((i % W) * PX + n % 5, ((i / W) | 0) * PX + n % 9, 4 + n % 3, 1);
    }
    return c;
  }

  // 岸壁：每個臨水的陸地邊立一片從地面到水面的牆
  function banks(map, MARGIN) {
    var points = [];
    function wall(ax, az, bx, bz) {
      points.push(ax, 0, az, bx, 0, bz, bx, WATER_LEVEL, bz, ax, 0, az, bx, WATER_LEVEL, bz, ax, WATER_LEVEL, az);
    }
    for (var y = -MARGIN; y < map.height + MARGIN; y++) {
      for (var x = -MARGIN; x < map.width + MARGIN; x++) {
        if (waterAt(map, x, y)) continue;
        if (waterAt(map, x - 1, y)) wall(x, y, x, y + 1);
        if (waterAt(map, x + 1, y)) wall(x + 1, y + 1, x + 1, y);
        if (waterAt(map, x, y - 1)) wall(x + 1, y, x, y);
        if (waterAt(map, x, y + 1)) wall(x, y + 1, x + 1, y + 1);
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: BANK, side: THREE.DoubleSide }));
  }

  function instanced(name, spots, height) {
    var source = null;
    RTS.assets3d.store.models[name].scene.traverse(function (o) { if (o.isMesh && !source) source = o; });
    var mesh = new THREE.InstancedMesh(source.geometry, RTS.assets3d.atlas(0xfefefe), spots.length);
    var size = RTS.assets3d.size(name), dummy = new THREE.Object3D(), color = new THREE.Color();
    spots.forEach(function (s, i) {
      dummy.position.set(s.x, 0, s.z);
      dummy.rotation.y = s.turn;
      dummy.scale.setScalar(height * s.grow / size.y);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.setScalar(s.shade));
    });
    mesh.frustumCulled = false;
    return mesh;
  }

  // 地圖外的樹、石頭與睡蓮；越遠越暗
  function decorations(map, MARGIN) {
    var group = new THREE.Group(), trees = [[], []], rocks = [], lilies = [];
    for (var y = -MARGIN; y < map.height + MARGIN; y++) {
      for (var x = -MARGIN; x < map.width + MARGIN; x++) {
        var t = RTS.scenery.tileAt(x, y, map.width, map.height);
        if (!t) continue;
        var spot = {
          x: x + 0.5, z: y + 0.5, turn: t.variant, grow: 0.9 + (t.variant % 3) * 0.1,
          shade: 0.82 - t.shade * 0.08
        };
        if (t.tree) trees[t.variant % 2].push(spot);
        else if (t.water && (x * 7 + y * 3) % 5 === 0) lilies.push(spot);
        else if (!t.water && RTS.scenery.distanceOut(x, y, map.width, map.height) > 1 && Math.abs(x * 31 + y * 17) % 29 === 0) {
          rocks.push(spot);
        }
      }
    }
    group.add(instanced('tree_single_A', trees[0], 1.15));
    group.add(instanced('tree_single_B', trees[1], 1.15));
    group.add(instanced('rock_single_A', rocks, 0.4));
    var pads = instanced('waterlily_A', lilies, 0.08);
    pads.position.y = WATER_LEVEL;
    group.add(pads);
    return group;
  }

  function marginFor(cam) {
    return RTS.util.clamp(RTS.camera.reach(cam) + 2, MIN_MARGIN, MAX_MARGIN);
  }

  function create(scene, map, cam) {
    var MARGIN = marginFor(cam), base = paintBase(map, MARGIN), fog = canvas(map.width, map.height);
    var texture = new THREE.CanvasTexture(base);
    texture.anisotropy = 4;
    var plane = new THREE.PlaneGeometry(map.width + MARGIN * 2, map.height + MARGIN * 2);
    plane.rotateX(-Math.PI / 2);
    var ground = new THREE.Mesh(plane, new THREE.MeshLambertMaterial({ map: texture, alphaTest: 0.5 }));
    ground.position.set(map.width / 2, 0, map.height / 2);
    ground.receiveShadow = true;
    scene.add(ground);
    var waterTexture = new THREE.CanvasTexture(paintWater(map, MARGIN));
    var water = new THREE.Mesh(plane, new THREE.MeshLambertMaterial({ map: waterTexture }));
    water.position.set(map.width / 2, WATER_LEVEL, map.height / 2);
    water.receiveShadow = true;
    var shore = banks(map, MARGIN);
    scene.add(water, shore);
    var fogTexture = new THREE.CanvasTexture(fog);
    var cover = new THREE.PlaneGeometry(map.width, map.height);
    cover.rotateX(-Math.PI / 2);
    var veil = new THREE.Mesh(cover, new THREE.MeshBasicMaterial({ map: fogTexture, transparent: true, depthWrite: false }));
    veil.position.set(map.width / 2, 0.005, map.height / 2);
    scene.add(veil);
    var decor = decorations(map, MARGIN);
    scene.add(decor);

    var states = new Uint8Array(map.width * map.height).fill(255);
    var fogData = fog.getContext('2d').createImageData(map.width, map.height);

    function update(world, human) {
      water.position.y = WATER_LEVEL + Math.sin(world.time * 1.6) * 0.012;     // 水面輕輕起伏
      var changed = false;
      for (var i = 0; i < states.length; i++) {
        var s = RTS.fog.tile(world, human, i % map.width, (i / map.width) | 0);
        if (s === states[i]) continue;
        states[i] = s;
        fogData.data[i * 4 + 3] = s === RTS.fog.UNEXPLORED ? 255 : s === RTS.fog.EXPLORED ? 115 : 0;
        changed = true;
      }
      if (!changed) return;
      fog.getContext('2d').putImageData(fogData, 0, 0);
      fogTexture.needsUpdate = true;
    }

    function dispose() {
      scene.remove(ground, water, shore);
      water.material.dispose();
      waterTexture.dispose();
      shore.geometry.dispose();
      shore.material.dispose();
      scene.remove(decor);
      scene.remove(veil);
      cover.dispose();
      veil.material.dispose();
      fogTexture.dispose();
      decor.children.forEach(function (m) { m.dispose(); });     // 只放掉 instance 緩衝，幾何與材質是共用的
      plane.dispose();
      ground.material.dispose();
      texture.dispose();
    }

    // 視窗放大後原本鋪的範圍可能不夠
    function fits(next) { return marginFor(next) <= MARGIN; }

    return { update: update, dispose: dispose, fits: fits };
  }

  RTS.terrain3d = { create: create, WATER_LEVEL: WATER_LEVEL };
})();
