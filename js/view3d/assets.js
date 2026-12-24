// 解析打包好的模型（js/assets/），提供模型複本、材質與尺寸。全部載完前 ready 為 false。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var store = { ready: false, failed: false, models: {}, atlas: null, grayAtlas: null };
  var materials = {};

  function bytes(base64) {
    var bin = atob(base64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }

  // 建築與道具是 JSON 文字（開頭為 {），角色與動物是 base64 的 glb
  function parse(loader, name, data) {
    return new Promise(function (resolve, reject) {
      loader.parse(data.charAt(0) === '{' ? data : bytes(data), '', function (gltf) {
        gltf.scene.updateMatrixWorld(true);
        linear(gltf.scene, data.charAt(0) !== '{');
        var box = new THREE.Box3().setFromObject(gltf.scene);
        store.models[name] = { scene: gltf.scene, animations: gltf.animations, box: box };
        resolve();
      }, reject);
    });
  }

  // 整個畫面不做色彩空間轉換（顏色照填的值呈現），所以把載入器預設的 sRGB 設定轉回來
  function linear(scene, convertColors) {
    var done = new Set();
    scene.traverse(function (o) {
      if (!o.isMesh) return;
      [].concat(o.material).forEach(function (m) {
        if (done.has(m)) return;
        done.add(m);
        if (m.map) m.map.encoding = THREE.LinearEncoding;
        else if (convertColors) m.color.convertLinearToSRGB();
      });
    });
  }

  function image(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = src;
    });
  }

  function atlasTexture(source) {
    var t = new THREE.Texture(source);
    t.flipY = false;                          // glTF 的貼圖座標原點在左上
    t.needsUpdate = true;
    return t;
  }

  // 色盤轉灰階並提亮：角色衣服用它乘上隊伍顏色
  function grayscale(img) {
    var c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    var g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    var d = g.getImageData(0, 0, c.width, c.height);
    for (var i = 0; i < d.data.length; i += 4) {
      var v = Math.min(255, 95 + (d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11) * 0.85);
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    }
    g.putImageData(d, 0, 0);
    return c;
  }

  var BUILDINGS = ['archeryrange', 'barracks', 'blacksmith', 'castle', 'church', 'home_A', 'home_B', 'lumbermill',
    'market', 'mine', 'tavern', 'tower_A', 'tower_B', 'tower_base', 'tower_catapult', 'windmill'];
  var OTHERS = ['atlas', 'Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded', 'sheep', 'deer', 'boar', 'horse',
    'building_scaffolding', 'building_stage_A', 'building_stage_B', 'building_stage_C', 'fence_wood_straight',
    'projectile_catapult', 'tree_single_A', 'tree_single_B', 'rock_single_A', 'rock_single_C', 'rock_single_E',
    'waterlily_A', 'barrel', 'crate_A_big', 'sack', 'resource_lumber', 'resource_stone', 'target', 'weaponrack',
    'wheelbarrow', 'tent', 'flag_blue', 'flag_red'];

  // 缺任何一個都不啟用 3D：遊戲中途才發現缺模型會讓主迴圈停住
  function missing(data) {
    var names = OTHERS.slice();
    BUILDINGS.forEach(function (n) { names.push('building_' + n + '_blue', 'building_' + n + '_red'); });
    return names.filter(function (n) { return !data || !data[n]; });
  }

  function load() {
    var data = RTS.assetData, loader;
    return Promise.resolve().then(function () {
      var lost = missing(data);
      if (lost.length) throw new Error('missing assets: ' + lost.join(', '));
      loader = new THREE.GLTFLoader();
      return image(data.atlas);
    }).then(function (img) {
      store.atlas = atlasTexture(img);
      store.grayAtlas = atlasTexture(grayscale(img));
      return Promise.all(Object.keys(data).filter(function (k) { return k !== 'atlas'; }).map(function (k) {
        return parse(loader, k, data[k]);
      }));
    }).then(function () {
      store.ready = true;
    }).catch(function (err) {
      store.failed = true;
      console.error('3D assets failed to load, keeping the 2D view', err);
    });
  }

  // 依鍵值共用材質，避免每個物件各建一份
  function material(key, make) {
    return materials[key] || (materials[key] = make());
  }

  // 單色材質（幾何圖形用）
  function flat(color) {
    return material('flat' + color, function () { return new THREE.MeshLambertMaterial({ color: color }); });
  }

  // 套色盤的材質；tint 是整體染色（民族風格）
  function atlas(tint) {
    return material('atlas' + tint, function () {
      return new THREE.MeshLambertMaterial({ map: store.atlas, color: tint });
    });
  }

  // 建築與道具的複本（靜態模型，換上色盤材質）
  function prop(name, tint) {
    var copy = store.models[name].scene.clone(true), mat = atlas(tint === undefined ? 0xffffff : tint);
    copy.traverse(function (o) {
      if (!o.isMesh) return;
      o.material = mat;
      o.castShadow = o.receiveShadow = true;
    });
    return copy;
  }

  function size(name) {
    var box = store.models[name].box;
    return { x: box.max.x - box.min.x, y: box.max.y - box.min.y, z: box.max.z - box.min.z };
  }

  RTS.assets3d = {
    store: store, load: load, prop: prop, size: size, flat: flat, atlas: atlas, material: material
  };
})();
