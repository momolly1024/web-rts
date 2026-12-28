// 背景音樂：播放現成的 CC0 曲子（來源見 js/assets/CREDITS.md），和平與戰鬥各一首。開關與音效分開。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var STORAGE_KEY = 'lords-at-war.music';
  var VOLUME = 0.2;           // 墊在音效底下
  var HOLD = 8;               // 秒：交戰停止後戰鬥曲再撐多久

  var TRACKS = {
    calm: 'js/assets/music/bards-tale.ogg',
    battle: 'js/assets/music/war-theme.ogg'
  };

  // 玩家是否正在交戰：剛被打，或任一方正在攻擊對方
  function fighting(app) {
    var world = app.world, found = false;
    // 只看剛剛是否挨打；戰鬥曲的延續由 HOLD 控制
    var hit = world.players && world.players[app.human].attacked;
    if (hit && world.time - hit.time < 1) return true;
    world.entities.forEach(function (u) {
      if (found || u.kind !== 'unit' || !(u.swing > 0) || !u.order || u.order.type === 'gather') return;
      var target = u.order.targetId ? world.entities.get(u.order.targetId) : null;
      if (!target || target.owner === null || target.owner === undefined || target.owner === u.owner) return;
      found = u.owner === app.human || target.owner === app.human;
    });
    return found;
  }

  // 主堡倒下後（過場與結算畫面）維持戰鬥曲；換新局才回和平曲
  function moodFor(world, now, battleUntil) {
    if (world.over) return world.lastRuin ? 'battle' : 'calm';
    return now < battleUntil ? 'battle' : 'calm';
  }

  // env.storage：回傳 localStorage 的函式；env.Audio：瀏覽器的建構子（沒有就靜音）
  // env.now：目前秒數
  function create(env) {
    var on = true, unlocked = false, hidden = false, players = {};
    var mood = 'calm', battleUntil = 0, world = null;
    try { on = env.storage().getItem(STORAGE_KEY) !== 'off'; } catch (e) { on = true; }

    // 第一次要播時才建立，戰鬥曲不到開打不下載
    function player(name) {
      if (!players[name]) {
        var p = players[name] = new env.Audio(TRACKS[name]);
        p.loop = true;
        p.volume = VOLUME;
      }
      return players[name];
    }

    // 只讓目前情境的那首在播；另一首停在原位，下次接著放
    function sync() {
      if (!env.Audio || !unlocked) return;
      Object.keys(players).forEach(function (name) {
        if (name !== mood || !on || hidden) players[name].pause();
      });
      if (!on || hidden) return;
      var current = player(mood);
      if (!current.paused) return;
      var started = current.play();
      if (started && started.catch) started.catch(function () { /* 被瀏覽器擋下，下次再試 */ });
    }

    // 瀏覽器要等使用者操作過才能出聲
    function unlock() {
      unlocked = true;
      sync();
    }

    // 每個畫面呼叫一次
    function frame(app) {
      var now = env.now();
      if (app.world !== world) {
        world = app.world; mood = 'calm'; battleUntil = 0;
        Object.keys(players).forEach(function (name) { players[name].currentTime = 0; });
      }
      if (!app.world.over && !app.paused && fighting(app)) battleUntil = now + HOLD;
      mood = moodFor(app.world, now, battleUntil);
      sync();
    }

    function toggle() {
      on = !on;
      try { env.storage().setItem(STORAGE_KEY, on ? 'on' : 'off'); } catch (e) { /* 僅本次有效 */ }
      unlock();
      return on;
    }

    // 分頁切到背景時畫面不更新，音樂也要跟著停
    function setHidden(value) {
      hidden = value;
      sync();
    }

    return {
      enabled: function () { return on; }, mood: function () { return mood; },
      toggle: toggle, unlock: unlock, frame: frame, setHidden: setHidden
    };
  }

  RTS.music = { create: create, fighting: fighting, moodFor: moodFor, TRACKS: TRACKS, STORAGE_KEY: STORAGE_KEY };
})();
