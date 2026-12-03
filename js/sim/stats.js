// 對局統計：結束畫面比較雙方的採集、訓練、戰果、時代與軍隊規模。
// 與成就共用 world.players[pid].stats（kills、lost、razed 由 achievements.js 記錄）。只讀寫自己的欄位，不碰 DOM。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  // 取得（必要時建立）某玩家的統計；中立（pid 為 null）回傳 null
  function of(world, pid) {
    if (pid === null || pid === undefined) return null;
    var s = world.players[pid].stats || (world.players[pid].stats = {});
    if (!s.gathered) {
      s.gathered = {};
      RTS.data.resources.forEach(function (r) { s.gathered[r] = 0; });
      s.ages = {};        // 時代等級 → 到達的秒數
      s.army = [];        // [秒數, 軍隊人數] 取樣
    }
    return s;
  }

  // 村民交貨（採集、捕魚、農田都經此）；市場交易不算
  function gathered(world, pid, resource, amount) {
    var s = of(world, pid);
    if (s) s.gathered[resource] = (s.gathered[resource] || 0) + amount;
  }

  function trained(world, pid) {
    RTS.achievements.bump(world, pid, 'trained');
  }

  // 施工完成（開局就完工的建築不經過這裡）
  function built(world, pid) {
    RTS.achievements.bump(world, pid, 'built');
  }

  function buildingLost(world, pid) {
    RTS.achievements.bump(world, pid, 'buildingsLost');
  }

  function ageReached(world, pid, level) {
    var s = of(world, pid);
    if (s && s.ages[level] === undefined) s.ages[level] = world.time;
  }

  function armySize(world, pid) {
    return RTS.world.unitsOf(world, pid).filter(function (u) {
      return RTS.data.units[u.type].military;
    }).length;
  }

  // 記錄雙方目前的軍隊人數；同一時間點只記一次
  function sample(world) {
    world.players.forEach(function (p, pid) {
      var army = of(world, pid).army, last = army[army.length - 1];
      if (last && last[0] === world.time) return;
      army.push([world.time, armySize(world, pid)]);
    });
  }

  // 每步呼叫：依 data.js 的間隔取樣
  function step(world) {
    var every = Math.max(1, Math.round(RTS.data.stats.sampleEvery / RTS.data.TICK));
    if (world.tick % every === 0) sample(world);
  }

  // 結束畫面用的整理結果
  function summary(world, pid) {
    var s = of(world, pid), stat = RTS.achievements.stat;
    var gatheredOut = {};
    RTS.data.resources.forEach(function (r) { gatheredOut[r] = Math.floor(s.gathered[r] || 0); });
    return {
      gathered: gatheredOut,
      trained: stat(world, pid, 'trained'),
      kills: stat(world, pid, 'kills'),
      lost: stat(world, pid, 'lost'),
      built: stat(world, pid, 'built'),
      razed: stat(world, pid, 'razed'),
      buildingsLost: stat(world, pid, 'buildingsLost'),
      ages: s.ages,
      army: s.army
    };
  }

  RTS.stats = {
    of: of, gathered: gathered, trained: trained, built: built, buildingLost: buildingLost,
    ageReached: ageReached, armySize: armySize, sample: sample, step: step, summary: summary
  };
})();
