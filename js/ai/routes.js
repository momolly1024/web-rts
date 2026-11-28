// AI 進攻路線：中路直攻，或先繞到左翼、右翼的中繼點再攻向目標。只透過指令介面操作。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});
  var AI = RTS.ai || (RTS.ai = {});

  var LANES = ['mid', 'left', 'right'];

  // 第 wave 波（從 1 起算）走哪一路：開始繞路前一律中路，之後三路隨機（可能和上一波相同）。
  // 亂數由地圖 seed 與波次決定，每局不同、同一局重跑結果相同
  function pick(cfg, wave, seed) {
    if (!cfg.flank.fromWave || wave < cfg.flank.fromWave) return 'mid';
    var rand = RTS.util.rng((seed + wave * 7919) >>> 0);
    rand();
    return LANES[Math.floor(rand() * LANES.length)];
  }

  // 側翼中繼點：起點與目標的中點往旁邊偏移，限制在地圖內；中路沒有中繼點
  function waypoint(cfg, map, from, to, lane) {
    if (lane === 'mid') return null;
    var side = (lane === 'left' ? 1 : -1) * cfg.flank.offset, margin = cfg.flank.margin;
    var dx = to.x - from.x, dy = to.y - from.y;
    return {
      x: RTS.util.clamp((from.x + to.x) / 2 + dy * side, margin, map.width - margin),
      y: RTS.util.clamp((from.y + to.y) / 2 - dx * side, margin, map.height - margin)
    };
  }

  // 這名士兵還要不要先去中繼點；到了或走太久就放棄，之後直攻目標
  function heading(cfg, time, unit, via) {
    if (!via || via === true) return null;
    return time < via.until && RTS.util.dist(unit.x, unit.y, via.x, via.y) > cfg.flank.reach ? via : null;
  }

  AI.routes = { pick: pick, waypoint: waypoint, heading: heading };
})();
