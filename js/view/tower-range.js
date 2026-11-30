// 箭塔射程顯示：放置預覽、選取己方或看得見的敵方箭塔時，在地面畫出射程圈。只讀取世界狀態。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var STEPS = 64;
  var OWN = { fill: 'rgba(255,243,176,0.10)', line: '#fff3b0' };
  var ENEMY = { fill: 'rgba(255,138,122,0.10)', line: '#ff8a7a' };

  // 射程圈在螢幕上的頂點：世界座標上的圓，經鏡頭投影成橢圓
  function outline(cam, world, b) {
    var c = RTS.world.center(b), r = RTS.towers.rangeOf(world, b), pts = [];
    for (var i = 0; i < STEPS; i++) {
      var t = i / STEPS * Math.PI * 2;
      pts.push(RTS.camera.worldToScreen(cam, c.x + r * Math.cos(t), c.y + r * Math.sin(t)));
    }
    return pts;
  }

  function ring(ctx, app, b) {
    var style = b.owner === app.human ? OWN : ENEMY;
    ctx.beginPath();
    outline(app.cam, app.world, b).forEach(function (p, i) {
      if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = style.fill;
    ctx.fill();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = style.line;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // entities 是玩家目前知道的實體；迷霧中記住的舊樣貌（ghost）不畫
  function targets(app, entities) {
    var selected = new Set(app.selection);
    return entities.filter(function (e) {
      return e.kind === 'building' && !e.ghost && selected.has(e.id) && !!RTS.data.buildings[e.type].attack;
    });
  }

  function draw(ctx, app, entities) {
    targets(app, entities).forEach(function (b) { ring(ctx, app, b); });
  }

  RTS.towerRange = { draw: draw, ring: ring, targets: targets, outline: outline };
})();
