// 單位與動物的 3D 模型和動作。模型正面朝 +z，原點在腳下。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var SCALE = 0.38;           // KayKit 角色原高約 2.3
  var WOOD = 0x7a5334, IRON = 0x9aa0a6, BONE = 0xe9e2cf;

  // 兵種外觀：base 角色模型、show 要顯示的配件、gear 自製武器、act 出手動作、size 體型
  var LOOKS = {
    villager:    { base: 'Rogue', show: [], gear: 'axe', hat: true, act: '1H_Melee_Attack_Chop', size: 0.9 },
    // 受傷的村民：帽子掉了、變光頭，血補滿才恢復
    hurtVillager: { base: 'Barbarian', show: ['1H_Axe'], act: '1H_Melee_Attack_Chop', size: 0.9 },
    swordsman:   { base: 'Knight', show: ['1H_Sword', 'Round_Shield', 'Knight_Helmet', 'Knight_Cape'], act: '1H_Melee_Attack_Chop' },
    spearman:    { base: 'Rogue', show: ['Rogue_Cape'], gear: 'spear', act: '1H_Melee_Attack_Stab' },
    archer:      { base: 'Rogue_Hooded', show: [], gear: 'bow', act: '1H_Ranged_Shoot' },
    longbowman:  { base: 'Rogue_Hooded', show: ['Rogue_Cape'], gear: 'longbow', act: '1H_Ranged_Shoot' },
    skirmisher:  { base: 'Barbarian', show: ['Barbarian_Round_Shield', 'Barbarian_Hat'], gear: 'javelin', act: 'Throw' },
    ranger:      { base: 'Rogue', show: [], gear: 'bow', act: '1H_Ranged_Shoot', cloth: 0x3f8f4a },
    stoneguard:  { base: 'Knight', show: ['2H_Sword', 'Knight_Helmet', 'Spike_Shield'], act: '2H_Melee_Attack_Chop', size: 1.15, cloth: 0x8b929c },
    healer:      { base: 'Mage', show: ['2H_Staff', 'Mage_Hat', 'Mage_Cape'], act: 'Spellcasting' },
    cavalry:     { base: 'Knight', show: ['1H_Sword', 'Knight_Helmet', 'Knight_Cape'], act: '1H_Melee_Attack_Chop', mount: true },
    lancer:      { base: 'Barbarian', show: ['Barbarian_Hat', 'Barbarian_Cape'], gear: 'spear', act: '1H_Melee_Attack_Stab', mount: true }
  };

  // 角色身上這些名稱的配件（未列在 show 就藏起來）
  var ACCESSORY = /(Sword|Shield|Axe|Mug|Hat|Helmet|Cape|Knife|Crossbow|Throwable|Spellbook|Wand|Staff)/;
  var CLOTH = /(_Body|_ArmLeft|_ArmRight|_Cape)$/;

  function sanitized(name) { return name.replace(/[\[\]\.:\/]/g, ''); }

  // 每個角色的色盤不同：依模型名稱各做一份灰階衣服材質
  function teamCloth(base, source, color) {
    return RTS.assets3d.material('team' + base + color, function () {
      // 不能用 map.clone()：複本與原貼圖共用影像，改了會讓整隻角色都變灰
      var t = new THREE.CanvasTexture(RTS.assets3d.grayscale(source.map.image));
      t.flipY = false;
      t.encoding = THREE.LinearEncoding;
      return new THREE.MeshLambertMaterial({ map: t, color: color });
    });
  }

  function skinMaterial(base, source) {
    return RTS.assets3d.material('skin' + base, function () {
      return new THREE.MeshLambertMaterial({ map: source.map });
    });
  }

  function gear(kind) {
    var S = RTS.shapes, g = new THREE.Group();
    if (kind === 'spear' || kind === 'javelin') {
      var len = kind === 'spear' ? 3.0 : 2.0;
      S.cylinder(g, 0.055, 0.055, len, WOOD, 0, -len * 0.35, 0, 6);
      S.cylinder(g, 0, 0.13, 0.36, IRON, 0, len * 0.65, 0, 6);
    } else if (kind === 'axe') {
      S.cylinder(g, 0.06, 0.06, 1.1, WOOD, 0, -0.3, 0, 6);
      S.box(g, 0.1, 0.34, 0.42, IRON, 0, 0.45, 0.18);
    } else {
      var r = kind === 'longbow' ? 1.05 : 0.75;
      var arc = S.arc(g, r, 0.06, Math.PI * 0.8, WOOD);
      arc.rotation.set(0, -Math.PI / 2, -Math.PI * 0.4);
      arc.position.z = -r * 0.55;
      var string = S.cylinder(g, 0.015, 0.015, r * 1.9, BONE, 0, -r * 0.95, -r * 0.24, 4);
      string.castShadow = false;
    }
    return g;
  }

  // 村民的草帽：掛在頭部骨架上，跟著點頭和倒地
  function strawHat() {
    var S = RTS.shapes, g = new THREE.Group();
    S.cylinder(g, 0.82, 0.88, 0.09, 0xd9b45a, 0, 0, 0, 14);
    S.cylinder(g, 0.4, 0.52, 0.34, 0xe6c66e, 0, 0.08, 0, 14);
    S.cylinder(g, 0.51, 0.53, 0.1, 0x8a5f36, 0, 0.09, 0, 14);
    g.position.y = 0.86;
    return g;
  }

  // 村民背上扛的東西，依資源種類切換（單位是角色模型的原始尺寸）
  function load() {
    var S = RTS.shapes, g = new THREE.Group(), kinds = {};
    ['food', 'wood', 'gold', 'stone'].forEach(function (name) { g.add(kinds[name] = new THREE.Group()); });
    S.ball(kinds.food, 0.34, 0xb8285a, 0, 0, 0);
    S.box(kinds.food, 0.14, 0.18, 0.14, 0xe9e2cf, 0, 0.26, 0);
    [-0.13, 0.19].forEach(function (y, i) {
      S.cylinder(kinds.wood, 0.17, 0.17, 1.1, WOOD, 0, -0.55, 0, 7);
      var log = kinds.wood.children[i];
      log.rotation.z = Math.PI / 2;
      log.position.set(0, y, 0);
    });
    [[-0.16, 0, 0.3], [0.2, 0.05, 0.24], [0, 0.28, 0.22]].forEach(function (p) {
      S.gem(kinds.gold, p[2], 0xf7c531, p[0], p[1], 0);
      S.ball(kinds.stone, p[2] * 0.95, 0x9aa0a6, p[0], p[1], 0);
    });
    g.position.set(0, 1.05, -0.55);
    return { group: g, show: function (name) { for (var k in kinds) kinds[k].visible = k === name; } };
  }

  // 共用的動作控制：play(名稱) 會淡入切換
  function animator(model, clips) {
    var mixer = new THREE.AnimationMixer(model), current = null, currentName = null;
    return {
      play: function (name, once) {
        if (name === currentName) return;
        var clip = THREE.AnimationClip.findByName(clips, name);
        if (!clip) return;
        var next = mixer.clipAction(clip);
        next.reset();
        next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat);
        next.clampWhenFinished = !!once;
        if (current) current.crossFadeTo(next, 0.15);
        next.play();
        current = next;
        currentName = name;
      },
      update: function (dt) { mixer.update(dt); },
      seek: function (t) { if (current) current.time = t % current.getClip().duration; }
    };
  }

  function character(name, teamColor) {
    var look = LOOKS[name], asset = RTS.assets3d.store.models[look.base];
    var model = THREE.SkeletonUtils.clone(asset.scene);
    var color = look.cloth || teamColor;
    var hands = {};
    model.traverse(function (o) {
      if (o.name === sanitized('handslot.r')) hands.r = o;
      if (o.name === sanitized('handslot.l')) hands.l = o;
    });
    model.traverse(function (o) {
      var label = o.name;
      if (ACCESSORY.test(label) && !/Mage_(Head|Body|Arm|Leg)/.test(label)) {
        var keep = look.show.indexOf(label) >= 0;
        if (!keep) o.visible = false;
      }
      if (!o.isMesh) return;
      var owner = o.isSkinnedMesh ? o.name : o.name || o.parent.name;
      o.material = CLOTH.test(owner) ? teamCloth(look.base, o.material, color) : skinMaterial(look.base, o.material);
      o.castShadow = true;
      o.frustumCulled = false;      // 骨架動畫的包圍盒不準
    });
    if (look.gear) {
      var hand = /bow/.test(look.gear) ? hands.l : hands.r;
      if (hand) hand.add(gear(look.gear));
    }
    if (look.hat) {
      var head = model.getObjectByName('head');
      if (head) head.add(strawHat());
    }
    model.scale.setScalar(SCALE * (look.size || 1));
    return { model: model, look: look, anim: animator(model, asset.animations) };
  }

  // 動物模型縮到指定高度；回傳 { model, anim }
  var HEIGHT = { sheep: 0.55, lamb: 0.36, deer: 0.85, boar: 0.5, horse: 0.85 };

  function beast(type, height) {
    var name = type === 'lamb' ? 'sheep' : type;
    var asset = RTS.assets3d.store.models[name];
    var model = THREE.SkeletonUtils.clone(asset.scene);
    var s = RTS.assets3d.size(name);
    model.scale.multiplyScalar(height / s.y);
    model.traverse(function (o) {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.frustumCulled = false;
      // 小黑羊整隻染黑，野豬染深棕
      var tint = type === 'lamb' ? 0x55505a : type === 'boar' ? 0x8a5c48 : 0;
      var boost = type === 'sheep' ? 1.55 : 1;      // 綿羊要看起來是白羊（歸屬以白／黑羊區分）
      var list = Array.isArray(o.material) ? o.material : [o.material];
      var next = list.map(function (m) {
        return RTS.assets3d.material('beast' + name + m.name + tint, function () {
          var out = new THREE.MeshLambertMaterial({ map: m.map, color: m.color });
          if (tint) out.color.multiply(new THREE.Color(tint));
          out.color.multiplyScalar(boost);
          return out;
        });
      });
      o.material = Array.isArray(o.material) ? next : next[0];
    });
    var anim = animator(model, asset.animations);
    anim.play('Idle');
    anim.update(0);
    return { model: model, anim: anim };
  }

  // 建築裝飾用的靜態動物
  function animal(type, height) {
    var g = new THREE.Group();
    g.add(beast(type, height).model);
    return g;
  }

  function isHurt(u) { return u.type === 'villager' && u.hp < u.maxHp; }

  // 一個單位：group（位置與朝向）＋ step(u, state, dt)
  function unit(u, teamColor) {
    var color = parseInt(teamColor.slice(1), 16);
    var group = new THREE.Group();
    if (u.type === 'ram' || u.type === 'catapult') {
      var engine = RTS.structures3d[u.type](color);
      group.add(engine);
      return { group: group, step: function (e) { engine.userData.update(e); } };
    }
    var rider = character(isHurt(u) ? 'hurtVillager' : u.type, color), mount = null, saddle = null, pack = null;
    if (u.type === 'villager') {
      pack = load();
      pack.show(null);
      rider.model.add(pack.group);
    }
    if (rider.look.mount) {
      mount = beast('horse', 0.72);
      group.add(mount.model);
      rider.model.position.set(0, 0.22, -0.05);
      rider.model.scale.multiplyScalar(0.85);
      group.add(saddle = RTS.shapes.box(null, 0.26, 0.06, 0.34, color, 0, 0.4, -0.04));
    }
    group.add(rider.model);
    return {
      group: group,
      step: function (e, state, dt) {
        if (pack) pack.show(e.carry.amount > 0 ? e.carry.resource : null);
        if (mount) {
          mount.anim.play(state === 'move' ? 'Gallop' : 'Idle');
          mount.anim.update(dt);
          rider.anim.play(state === 'act' ? rider.look.act : 'Sit_Chair_Idle');
        } else if (state === 'act') rider.anim.play(rider.look.act);
        else if (state === 'work') rider.anim.play('1H_Melee_Attack_Chop');
        else if (state === 'move') rider.anim.play(e.type === 'villager' ? 'Walking_A' : 'Running_A');
        else rider.anim.play('Idle');
        rider.anim.update(dt);
      },
      die: function (dt) {
        if (pack) pack.show(null);
        rider.anim.play('Death_A', true);
        rider.anim.update(dt);
        if (!mount) return;
        // 騎士落到馬旁的地上，馬跟著倒下
        saddle.visible = false;
        rider.model.position.y = Math.max(0, rider.model.position.y - dt * 0.9);
        rider.model.position.x = Math.min(0.4, rider.model.position.x + dt * 1.6);
        mount.anim.play('Death', true);
        mount.anim.update(dt);
      }
    };
  }

  // 一隻野生或圈養的動物
  function creature(e) {
    var group = new THREE.Group(), b = beast(e.type, HEIGHT[e.type]);
    group.add(b.model);
    return {
      group: group,
      step: function (a, state, dt) {
        if (state === 'move') b.anim.play(a.type === 'deer' ? 'Gallop' : THREE.AnimationClip.findByName(
          RTS.assets3d.store.models[a.type === 'lamb' ? 'sheep' : a.type].animations, 'Walk') ? 'Walk' : 'Gallop');
        else b.anim.play('Idle');
        b.anim.update(dt);
      }
    };
  }

  RTS.actors = { isHurt: isHurt, unit: unit, creature: creature, animal: animal };
})();
