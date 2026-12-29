// 畫面繪製（地圖外景觀見 scenery.js、地面見 ground.js）：實體、血條、效果、放置預覽、框選框。只讀取世界狀態。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  function path(ctx, pts) {
    ctx.beginPath();
    pts.forEach(function (p, i) { if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
    ctx.closePath();
  }

  // 在世界座標 (wx, wy) 建立以「格」為單位的繪圖座標系
  function local(ctx, cam, wx, wy, draw) {
    var p = RTS.camera.worldToScreen(cam, wx, wy);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(cam.scale, cam.scale);
    ctx.lineWidth = 1 / cam.scale;
    draw();
    ctx.restore();
  }

  // 已認領的牲畜：腳下色環加上方小旗，一眼看出是誰的
  function ownerMark(ctx, player) {
    ctx.beginPath();
    ctx.ellipse(0, 0.17, 0.42, 0.17, 0, 0, Math.PI * 2);
    ctx.fillStyle = player.color;
    ctx.fill();
    ctx.lineWidth = 0.04;
    ctx.strokeStyle = '#f4f1e6';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.04, -0.28);
    ctx.lineTo(-0.04, -0.66);
    ctx.strokeStyle = '#1c1a17';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.04, -0.66);
    ctx.lineTo(0.26, -0.57);
    ctx.lineTo(-0.04, -0.48);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 1 / 36;
    ctx.stroke();
  }

  // 兵種升級：頭頂加羽飾，第一級白、第二級金
  var HEAD = { ranger: -0.6, stoneguard: -0.6, lancer: -0.74, swordsman: -0.52, spearman: -0.5, archer: -0.58, longbowman: -0.58, cavalry: -0.74 };
  function plume(ctx, type, tier) {
    if (!tier || HEAD[type] === undefined) return;
    var y = HEAD[type];
    ctx.beginPath();
    ctx.moveTo(-0.02, y);
    ctx.quadraticCurveTo(-0.2, y - 0.2, -0.1, y - 0.3);
    ctx.quadraticCurveTo(0.02, y - 0.16, 0.04, y);
    ctx.closePath();
    ctx.fillStyle = tier >= 2 ? '#ffd84a' : '#f4f1e6';
    ctx.fill();
    ctx.strokeStyle = '#1c1a17';
    ctx.stroke();
  }

  // 建築擁有者的時代；記憶中的舊樣貌用最後看到時的時代
  function ageOf(world, e) {
    if (!world) return 0;
    return e.ghost ? e.age : RTS.research.age(world, e.owner);
  }

  // 結束過場中崩塌的主堡：先左右晃動，再往底部壓扁、沉入地面並淡出（e.collapse 為 0～1）
  function collapse(ctx, e) {
    var p = e.collapse, base = e.w / 2;
    ctx.translate(Math.sin(p * 70) * 0.06 * (1 - p), 0);
    ctx.translate(0, base);
    ctx.scale(1, 1 - 0.9 * p);
    ctx.translate(0, -base + e.w * 0.12 * p);
    ctx.globalAlpha *= 1 - p * p;
  }

  function drawEntity(ctx, cam, e, world) {
    var players = RTS.data.players;
    if (e.kind === 'node') {
      local(ctx, cam, e.x + 0.5, e.y + 0.5, function () {
        ctx.scale(RTS.depth.NODE_SCALE, RTS.depth.NODE_SCALE);
        RTS.sprites.nodes[e.type](ctx, e.id);
      });
    } else if (e.kind === 'building') {
      local(ctx, cam, e.x, e.y, function () {
        var civ = world ? world.players[e.owner].civ : null;
        if (e.collapse) collapse(ctx, e);
        if (e.complete) RTS.sprites.building(ctx, e.type, e.w, players[e.owner], e, civ, e.part, e.dir, ageOf(world, e));
        else RTS.sprites.construction(ctx, e.w, e.progress);
      });
    } else if (e.kind === 'animal') {
      local(ctx, cam, e.x, e.y, function () {
        if (e.owner !== null) ownerMark(ctx, players[e.owner]);
        ctx.scale(e.facing, 1);
        RTS.sprites.animals[e.type](ctx, e.owner === null ? null : players[e.owner].color);
      });
    } else {
      local(ctx, cam, e.x, e.y, function () {
        ctx.scale(e.facing, 1);
        var carry = e.carry.amount > 0 ? e.carry.resource : null;
        RTS.sprites.units[e.type](ctx, players[e.owner], e.swing, carry, RTS.fishingView.isCasting(e), e);
        if (world) plume(ctx, e.type, RTS.research.tier(world, e.owner, e.type));
      });
      if (world) RTS.fishingView.rod(ctx, cam, e, world.time);
    }
  }

  function isFlat(e) {
    var def = e.kind === 'building' && RTS.data.buildings[e.type];
    return !!def && !!def.walkable && !def.gate;       // 城門有柱子，照一般建築排序
  }

  function selectionMark(ctx, cam, e, human) {
    ctx.strokeStyle = e.owner === human ? '#fff3b0' : e.owner === null ? '#ffffff' : '#ff8a7a';
    ctx.lineWidth = 2;
    if (e.w === undefined) {
      var p = RTS.camera.worldToScreen(cam, e.x, e.y);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + cam.scale * 0.14, cam.scale * 0.38, cam.scale * 0.2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      path(ctx, RTS.camera.quad(cam, e.x, e.y, e.w, e.h));
      ctx.stroke();
    }
  }

  // 實體正上方的螢幕位置（height 以格的投影單位計）
  function above(cam, e, height) {
    var c = e.w === undefined ? e : { x: e.x + e.w / 2, y: e.y + e.h / 2 };
    var p = RTS.camera.worldToScreen(cam, c.x, c.y);
    return { x: p.x, y: p.y - height * cam.scale };
  }

  // 3D 模型比人形矮或高的血條高度（格的投影單位），未列出的用 1.22
  var SOLID_LIFT = { cavalry: 1.5, lancer: 1.5, ram: 0.95, sheep: 0.9, lamb: 0.65, deer: 1.25, boar: 0.85, piglet: 0.75 };

  function healthBar(ctx, cam, world, e) {
    var unit = e.w === undefined;
    var width = cam.scale * (unit ? 0.7 : (e.w + e.h) * 0.4);
    var solid = RTS.view3d && RTS.view3d.active;
    var lift = solid ? SOLID_LIFT[e.type] || 1.22 : 0.78;
    var top = above(cam, e, unit ? lift : RTS.depth.topOf(e, unit ? 0 : ageOf(world, e)) + 0.15);
    var ratio = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = '#1c1a17';
    ctx.fillRect(top.x - width / 2 - 1, top.y - 1, width + 2, 6);
    ctx.fillStyle = ratio > 0.6 ? '#6fd35a' : ratio > 0.3 ? '#f2c230' : '#e8503c';
    ctx.fillRect(top.x - width / 2, top.y, width * ratio, 4);
    if (!unit && !e.complete) {
      ctx.fillStyle = '#7fd0ff';
      ctx.fillRect(top.x - width / 2, top.y + 6, width * e.progress, 3);
    }
  }

  // 建築內有避難單位時，在屋頂上方標人數
  function garrisonBadge(ctx, cam, world, b) {
    var p = above(cam, b, RTS.depth.topOf(b, ageOf(world, b)) + 0.55);
    ctx.fillStyle = '#14202b';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3b0';
    ctx.font = 'bold 12px "JetGothic TW", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(RTS.garrison.count(b)), p.x, p.y + 1);
  }

  // 選取生產建築時顯示集結旗
  function rallyFlag(ctx, cam, b, color) {
    var from = RTS.camera.worldToScreen(cam, b.x + b.w / 2, b.y + b.h / 2);
    var to = RTS.camera.worldToScreen(cam, b.rally.x, b.rally.y);
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = '#fff3b0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(to.x, to.y);
    ctx.lineTo(to.x, to.y - 24);
    ctx.stroke();
    path(ctx, [{ x: to.x, y: to.y - 24 }, { x: to.x + 16, y: to.y - 19 }, { x: to.x, y: to.y - 13 }]);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();
  }

  function drawEffects(ctx, cam, world, human) {
    world.effects.forEach(function (fx) {
      if (RTS.fog.tile(world, human, Math.floor(fx.x2), Math.floor(fx.y2)) !== RTS.fog.VISIBLE) return;
      if (fx.type === 'catch') { RTS.fishingView.catchEffect(ctx, cam, fx, !!(RTS.view3d && RTS.view3d.active)); return; }
      if (fx.type === 'boom') { if (!(RTS.view3d && RTS.view3d.active)) RTS.siegeView.impact(ctx, cam, fx); return; }
      if (fx.type === 'launch') return;          // 只出聲，投臂動作畫在投石器上
      var t = fx.age / fx.life;
      var a = RTS.camera.worldToScreen(cam, fx.x1, fx.y1);
      var b = RTS.camera.worldToScreen(cam, fx.x2, fx.y2);
      var ground = fx.type === 'order';      // 下令標記貼在地面，戰鬥效果畫在身體高度
      if (!ground) {
        var solid = RTS.view3d && RTS.view3d.active;
        a.y -= cam.scale * (solid ? 0.65 : 0.25);
        b.y -= cam.scale * (solid ? 0.55 : 0.2);
      }
      ctx.lineWidth = 2;
      if (fx.type === 'arrow') {
        var x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        var len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        ctx.strokeStyle = '#2b2118';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - (b.x - a.x) / len * 12, y - (b.y - a.y) / len * 12);
        ctx.stroke();
      } else {
        var r = cam.scale * (fx.type === 'death' ? 0.2 + t * 0.5 : 0.1 + t * 0.2);
        ctx.strokeStyle = fx.type === 'death' ? 'rgba(60,20,10,' + (1 - t) + ')'
          : 'rgba(255,240,200,' + (1 - t) + ')';
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, r, ground ? r / 2 : r, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    });
  }

  // 城牆預覽：從起點到游標的每一格，可放綠、不可放紅
  function drawWallLine(ctx, app, spot) {
    var cam = app.cam, start = app.wallStart || spot;
    var tiles = RTS.construction.lineTiles(start.tx, start.ty, spot.tx, spot.ty);
    var stone = app.world.players[app.human].res.stone, cost = RTS.data.buildings.wall.cost.stone;
    tiles.forEach(function (t, i) {
      var ok = RTS.construction.canPlace(app.world, app.human, 'wall', t.x, t.y).ok && stone >= cost * (i + 1);
      path(ctx, RTS.camera.quad(cam, t.x, t.y, 1, 1));
      ctx.fillStyle = ok ? 'rgba(90,220,90,0.45)' : 'rgba(230,60,40,0.55)';
      ctx.fill();
      ctx.strokeStyle = ok ? '#c9ffb8' : '#ffb0a0';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  }

  function drawPlacement(ctx, app) {
    var spot = RTS.input.placementTile(app);
    if (!spot) return;
    if (app.placement === 'wall') { drawWallLine(ctx, app, spot); return; }
    var cam = app.cam, type = app.placement;
    var dir = spot.dir, area = RTS.world.footprint(type, dir);
    var check = RTS.construction.canPlace(app.world, app.human, type, spot.tx, spot.ty, dir);
    var ok = check.ok && RTS.world.canAfford(app.world, app.human, RTS.data.buildings[type].cost);
    var solid = RTS.view3d && RTS.view3d.active;     // 3D 模式的建築預覽由 view3d 畫
    path(ctx, RTS.camera.quad(cam, spot.tx, spot.ty, area.w, area.h));
    ctx.fillStyle = ok ? 'rgba(90,220,90,0.4)' : 'rgba(230,60,40,0.55)';
    ctx.fill();
    var ghost = { kind: 'building', type: type, owner: app.human, x: spot.tx, y: spot.ty, w: area.w, h: area.h };
    if (RTS.data.buildings[type].attack) RTS.towerRange.ring(ctx, app, ghost);
    ctx.globalAlpha = 0.6;
    if (!solid) RTS.depth.slices(ghost).forEach(function (s) {
      local(ctx, cam, s.x, s.y, function () {
        RTS.sprites.building(ctx, type, s.w, RTS.data.players[app.human], null, app.world.players[app.human].civ, s.part, dir,
          RTS.research.age(app.world, app.human));
      });
    });
    ctx.globalAlpha = 1;
    path(ctx, RTS.camera.quad(cam, spot.tx, spot.ty, area.w, area.h));
    ctx.strokeStyle = ok ? '#c9ffb8' : '#ffb0a0';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (!RTS.data.buildings[type].gate) doorMark(ctx, cam, spot, area.w, dir);
  }

  // 放置時標出正門那一邊（單位出來的方向），轉到背面時也看得出朝向
  function doorMark(ctx, cam, spot, size, dir) {
    var q = RTS.camera.quad(cam, spot.tx, spot.ty, size, size);
    var i = [2, 1, 0, 3][dir], a = q[i], b = q[(i + 1) % 4];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = '#ffe14a';
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  function draw(ctx, app) {
    var world = app.world, cam = app.cam;
    var solid = !!(RTS.view3d && RTS.view3d.active);   // 3D 模式：場景在下層畫布，這裡只畫覆蓋資訊
    if (solid) ctx.clearRect(0, 0, cam.viewW, cam.viewH);
    else {
      ctx.fillStyle = '#14202b';
      ctx.fillRect(0, 0, cam.viewW, cam.viewH);
      RTS.scenery.draw(ctx, cam);
      RTS.ground.draw(ctx, world, cam, app.human);
    }

    var known = RTS.fog.perceived(world, app.human);
    var falling = RTS.finale.ghost(app);      // 結束過場中正在崩塌的主堡（已從世界移除，另外補進來一起排序）
    if (falling) known = known.filter(function (e) { return e.id !== falling.id; }).concat([falling]);
    var visible = RTS.depth.sort(known.filter(function (e) {
      return RTS.depth.inView(cam, e);
    }));
    // 農田這類平地建築貼在地面，先畫，站在上面的單位才不會被蓋住
    var flat = visible.filter(isFlat);
    visible = visible.filter(function (e) { return !isFlat(e); });
    if (!solid) flat.forEach(function (e) {
      if (e.ghost) ctx.globalAlpha = 0.55;
      drawEntity(ctx, cam, e, world);
      ctx.globalAlpha = 1;
    });
    RTS.towerRange.draw(ctx, app, known);      // 塔在畫面外時射程圈仍可能看得到
    var selected = new Set(app.selection);
    if (!solid) flat.concat(visible).forEach(function (e) { if (selected.has(e.id)) selectionMark(ctx, cam, e, app.human); });

    var parts = [];
    visible.forEach(function (e) { parts.push.apply(parts, RTS.depth.slices(e)); });
    if (solid) visible.forEach(function (e) { if (e.kind === 'unit') RTS.fishingView.bite(ctx, cam, e, world.time); });
    else RTS.depth.sort(parts).forEach(function (e) {
      if (e.ghost) ctx.globalAlpha = 0.55;      // 記憶中的舊樣貌畫淡一些
      drawEntity(ctx, cam, e, world);
      ctx.globalAlpha = 1;
    });
    flat.concat(visible).forEach(function (e) {
      if (e.kind !== 'node' && !e.ghost && !e.collapse && (selected.has(e.id) || e.hp < e.maxHp)) healthBar(ctx, cam, world, e);
    });
    visible.forEach(function (e) {
      if (e.owner === app.human && !e.collapse && e.garrison && e.garrison.length) garrisonBadge(ctx, cam, world, e);
    });
    app.selection.forEach(function (id) {
      var b = RTS.world.get(world, id);
      if (b && b.owner === app.human && b.rally) rallyFlag(ctx, cam, b, RTS.data.players[b.owner].color);
    });
    drawEffects(ctx, cam, world, app.human);
    if (!solid) RTS.siegeView.drawShots(ctx, cam, world, app.human);
    if (app.placement) drawPlacement(ctx, app);

    var d = app.drag;
    if (d && d.active) {
      ctx.fillStyle = 'rgba(255,243,176,0.12)';
      ctx.strokeStyle = '#fff3b0';
      ctx.lineWidth = 1;
      ctx.fillRect(d.x0, d.y0, d.x1 - d.x0, d.y1 - d.y0);
      ctx.strokeRect(d.x0, d.y0, d.x1 - d.x0, d.y1 - d.y0);
    }
  }

  RTS.render = { draw: draw, placement: drawPlacement };
})();
