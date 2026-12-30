// 建築的 3D 外觀。group 的原點在占地中心的地面；正門朝 +z（朝向 0），再依 dir 旋轉。
// 模型在 models-civil.js 與 models-military.js，風格依時代與民族（kit3d.style）。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var CIV_STONE = { greenwood: 0x8d8a6f, ironrock: 0x7a7f88, goldplain: 0xbfa77a };
  var STONE = 0x9a958a;

  // 每種外觀只組一次，之後複製（複本共用幾何與材質，不會越蓋越佔記憶體）
  var templates = {};

  function teamColor(owner) { return parseInt(RTS.data.players[owner].color.slice(1), 16); }

  function template(type, look) {
    var K = RTS.kit3d, name = K.style(look.civ, look.age);
    var links = look.links ? ['e', 'w', 's', 'n'].filter(function (d) { return look.links[d]; }).join('') : '';
    var key = [type, name, look.owner, look.age >= 2, look.variant || '', links, look.stage, look.w].join('|');
    if (!templates[key]) {
      var source = new THREE.Group();
      var model = RTS.modelsCivil[type] || RTS.modelsMilitary[type];
      model(source, K.palette(name, teamColor(look.owner)), look);
      // 作物要單獨縮放，先拆出來另外併
      var crops = source.getObjectByName('crops');
      if (crops) source.remove(crops);
      templates[key] = K.bake(source);
      if (crops) {
        var baked = K.bake(crops);
        baked.name = 'crops';
        templates[key].add(baked);
      }
    }
    return templates[key].clone(true);
  }

  // 帶骨架或會動的物件不能併網格，每棟各放一份
  function extras(group, type, look) {
    if (type === 'stable') {
      var horse = RTS.actors.animal('horse', 0.95);
      horse.position.set(0.35, 0, 0.55);
      horse.rotation.y = -0.8;
      group.add(horse);
    } else if (type === 'siegeWorkshop') {
      var engine = RTS.structures3d.catapult(teamColor(look.owner));
      engine.position.set(0.15, 0, 0.6);
      engine.rotation.y = 0.7;
      group.add(engine);
    }
  }

  // 城門是 1×4 的長條：工地逐格各畫一份，才看得出占哪幾格
  function gateSite(group, look, w, h) {
    var n = Math.max(w, h), alongX = w >= h;
    look.w = 1;
    for (var i = 0; i < n; i++) {
      var part = template('construction', look), at = i - (n - 1) / 2;
      part.position.set(alongX ? at : 0, 0, alongX ? 0 : at);
      group.add(part);
    }
  }

  // look：{ owner, civ, age, dir, h（占地深度）, stage（工地階段，完工為 -1）, variant（箭塔改建） }
  function create(type, w, look) {
    var group = new THREE.Group(), body = new THREE.Group();
    look.w = w;
    var site = look.stage >= 0 && type === 'gate';
    if (site) {
      gateSite(body, look, w, look.h);
    } else {
      var built = template(look.stage >= 0 ? 'construction' : type, look);
      body.add(built);
      if (look.stage < 0) extras(body, type, look);
      group.userData.crops = built.getObjectByName('crops');       // 依剩餘食物調整高度
    }
    body.rotation.y = site ? 0 : (look.dir || 0) * Math.PI / 2;     // 城門工地已照占地排好
    group.add(body);
    return group;
  }

  function wall(look, links) {
    look.links = links;
    look.stage = -1;
    look.dir = 0;
    return create('wall', 1, look);
  }

  // 模型沿 x 組好，直向時轉 90 度
  function gate(look, w, h) {
    var holder = new THREE.Group(), built = template('gate', look);
    if (h > w) built.rotation.y = Math.PI / 2;
    holder.add(built);
    return holder;
  }

  RTS.buildings3d = {
    create: create, wall: wall, gate: gate,
    stoneColor: function (civ) { return CIV_STONE[civ] || STONE; }
  };
})();
