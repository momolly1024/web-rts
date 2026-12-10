// 投石器的原創向量圖形、飛行中的石彈與落地塵土。只讀取世界狀態。
// 配重投石機：A 字高架、長投臂、玩家顏色的配重箱與投索；架設時放下支腳並壓下投臂，發射時投臂往前甩、車身彈一下。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});
  var draw = RTS.sprites.draw;

  var SWING = 0.6;          // 與 sim/siege.js 的投臂甩動秒數一致
  var WOOD = '#a8743f', WOOD_DARK = '#7a5230', IRON = '#6b7178', STONE = '#9aa0a6';

  function wheel(ctx, x, y, r) {
    draw.disc(ctx, x, y, r, r, '#5a3b22');
    draw.disc(ctx, x, y, r * 0.72, r * 0.72, '#8a5f3c');
    for (var i = 0; i < 3; i++) {
      var a = i * Math.PI / 3;
      draw.line(ctx, [x - Math.cos(a) * r * 0.7, y - Math.sin(a) * r * 0.7,
        x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7], '#5a3b22', 0.03);
    }
    draw.disc(ctx, x, y, r * 0.22, r * 0.22, IRON);
  }

  // 支腳：d 為架設程度（0 收起貼在車身、1 斜撐到地面）
  function leg(ctx, side, d) {
    var hipX = side * 0.4, hipY = -0.1;
    var footX = side * (0.46 + 0.16 * d), footY = -0.08 + 0.26 * d;
    draw.line(ctx, [hipX, hipY, footX, footY], WOOD_DARK, 0.06);
    if (d > 0.3) draw.disc(ctx, footX, footY, 0.07 * d, 0.03 * d, IRON, false);
  }

  // c 為玩家顏色組；e 為單位本身（多選圖示沒有 e，畫成收起的樣子）
  function catapult(ctx, c, swing, carry, fishing, e) {
    var d = e ? e.deploy || 0 : 0;
    var f = swing > 0 ? Math.min(1, swing / SWING) : 0;       // 1 剛發射 → 0 甩完
    var since = 1 - f;
    // 投臂：前 25% 時間往前甩，之後慢慢回到後方的待發位置
    var throwT = f > 0 ? (since < 0.25 ? since / 0.25 : 1 - (since - 0.25) / 0.75) : 0;
    var bounce = f > 0 ? -Math.abs(Math.sin(since * Math.PI * 3)) * 0.07 * f : 0;
    var lift = -0.04 * d;      // 支腳撐地時車身微微抬起

    draw.disc(ctx, 0, 0.2, 0.64, 0.14, 'rgba(0,0,0,0.3)', false);
    leg(ctx, -1, d);
    leg(ctx, 1, d);
    ctx.save();
    ctx.translate(0, lift + bounce);
    // 底座
    draw.poly(ctx, [-0.54, -0.16, 0.54, -0.16, 0.49, -0.02, -0.49, -0.02], WOOD);
    draw.line(ctx, [-0.49, -0.09, 0.49, -0.09], WOOD_DARK, 0.02);
    // A 字架：軸心不超過血條高度
    var pivotX = 0, pivotY = -0.62;
    draw.line(ctx, [-0.3, -0.14, pivotX, pivotY], WOOD_DARK, 0.07);
    draw.line(ctx, [0.3, -0.14, pivotX, pivotY], WOOD_DARK, 0.07);
    draw.line(ctx, [-0.14, -0.38, 0.14, -0.38], WOOD_DARK, 0.04);
    // 投臂：收起時近乎平放；架好後長端壓到後下方待發，發射時甩到前上方
    var rest = d >= 1 ? Math.PI - 0.55 : Math.PI - 0.1, flung = -1.35;
    var ang = rest + (flung - rest) * throwT;
    var tipX = pivotX + Math.cos(ang) * 0.6, tipY = pivotY + Math.sin(ang) * 0.6;
    var wX = pivotX - Math.cos(ang) * 0.2, wY = pivotY - Math.sin(ang) * 0.2;
    // 玩家顏色的配重箱，垂直吊在短端
    draw.line(ctx, [wX, wY, wX, wY + 0.1], '#3a2a1c', 0.025);
    draw.poly(ctx, [wX - 0.12, wY + 0.08, wX + 0.12, wY + 0.08, wX + 0.1, wY + 0.29, wX - 0.1, wY + 0.29], c.color);
    draw.line(ctx, [wX - 0.11, wY + 0.17, wX + 0.11, wY + 0.17], 'rgba(0,0,0,0.35)', 0.02);
    draw.line(ctx, [wX, wY, tipX, tipY], '#8a5f3c', 0.06);
    // 投索：架好待發時兜著石頭，其餘時候垂著
    if (!f && d >= 1) {
      draw.line(ctx, [tipX, tipY, tipX + 0.16, tipY + 0.05], '#3a2a1c', 0.015);
      draw.disc(ctx, tipX + 0.18, tipY + 0.05, 0.06, 0.055, STONE);
    } else {
      draw.line(ctx, [tipX, tipY, tipX + 0.04, tipY + 0.12], '#3a2a1c', 0.015);
    }
    draw.disc(ctx, pivotX, pivotY, 0.055, 0.055, IRON);
    ctx.restore();
    // 輪子（不隨車身彈跳）
    wheel(ctx, -0.35, 0.02, 0.15);
    wheel(ctx, 0.35, 0.02, 0.15);
  }
  RTS.sprites.units.catapult = catapult;

  function visible(world, human, x, y) {
    return RTS.fog.tile(world, human, Math.floor(x), Math.floor(y)) === RTS.fog.VISIBLE;
  }

  // 飛行中的石彈：沿拋物線飛，地上有影子
  function drawShots(ctx, cam, world, human) {
    world.shots.forEach(function (s) {
      var t = Math.min(1, s.age / s.flight);
      var gx = s.x1 + (s.x2 - s.x1) * t, gy = s.y1 + (s.y2 - s.y1) * t;
      if (!visible(world, human, gx, gy)) return;
      var ground = RTS.camera.worldToScreen(cam, gx, gy);
      var peak = 0.8 + s.flight * 0.9;                // 飛得越久拋得越高（格）
      var h = 0.55 * (1 - t) + 4 * peak * t * (1 - t);
      var r = cam.scale * 0.1;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(ground.x, ground.y, r, r / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = STONE;
      ctx.strokeStyle = '#1c1a17';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ground.x, ground.y - h * cam.scale, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  }

  // 落地：貼地的塵土圈擴散到傷害半徑，加幾顆往外飛的碎石
  function impact(ctx, cam, fx) {
    var t = fx.age / fx.life;
    var p = RTS.camera.worldToScreen(cam, fx.x2, fx.y2);
    var radius = RTS.data.units.catapult.attack.splash.radius;
    var r = cam.scale * radius * (0.3 + 0.7 * t);
    ctx.fillStyle = 'rgba(150,120,80,' + (0.45 * (1 - t)) + ')';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(120,110,100,' + (1 - t) + ')';
    for (var i = 0; i < 5; i++) {
      var a = i * 1.3 + 0.4, out = cam.scale * 0.5 * t;
      var hop = Math.sin(t * Math.PI) * cam.scale * 0.3;
      ctx.fillRect(p.x + Math.cos(a) * out - 2, p.y + Math.sin(a) * out / 2 - hop - 2, 4, 4);
    }
  }

  RTS.siegeView = { drawShots: drawShots, impact: impact };
})();
