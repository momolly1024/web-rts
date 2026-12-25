// 背景音樂：用 WebAudio 即時合成的原創小曲，和平與戰鬥各一首，不需要音檔。開關與音效分開。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var STORAGE_KEY = 'lords-at-war.music';
  var VOLUME = 0.16;          // 墊在音效底下
  var AHEAD = 0.4;            // 秒：提前排好的長度
  var HOLD = 8;               // 秒：交戰停止後戰鬥曲再撐多久

  // 一小節 8 個八分音符；melody 是 MIDI 音高，0 為休止，root 是該小節和弦根音
  var TUNES = {
    // D 多利安調式，慢板撥弦
    calm: { bpm: 76, bars: [
      { root: 50, melody: [69, 0, 74, 72, 69, 0, 65, 67] },
      { root: 48, melody: [67, 0, 64, 0, 72, 71, 67, 0] },
      { root: 53, melody: [69, 0, 72, 74, 77, 0, 76, 72] },
      { root: 48, melody: [76, 74, 72, 0, 67, 0, 0, 0] },
      { root: 50, melody: [74, 0, 77, 76, 74, 0, 69, 72] },
      { root: 45, melody: [72, 0, 69, 0, 76, 74, 72, 69] },
      { root: 48, melody: [67, 69, 72, 0, 71, 67, 64, 67] },
      { root: 50, melody: [62, 0, 0, 0, 69, 0, 0, 0] }
    ] },
    // 慢而沉：低音域銅管長音配戰鼓
    battle: { bpm: 72, bars: [
      { root: 50, melody: [62, 0, 0, 0, 65, 0, 64, 0] },
      { root: 46, melody: [62, 0, 0, 0, 58, 0, 0, 0] },
      { root: 48, melody: [60, 0, 0, 0, 64, 0, 67, 0] },
      { root: 45, melody: [64, 0, 0, 0, 0, 0, 0, 0] },
      { root: 50, melody: [65, 0, 0, 0, 67, 0, 69, 0] },
      { root: 43, melody: [67, 0, 0, 0, 62, 0, 0, 0] },
      { root: 45, melody: [64, 0, 65, 0, 64, 0, 61, 0] },
      { root: 50, melody: [62, 0, 0, 0, 0, 0, 0, 0] }
    ] }
  };

  function frequency(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  // 從這一步起到下一個音或小節結束共幾步
  function held(melody, at) {
    var end = at + 1;
    while (end < 8 && !melody[end]) end++;
    return end - at;
  }

  // 某一步（八分音符序號）要發出的聲音：{ kind, midi, time（秒） }
  function notes(mood, step) {
    var tune = TUNES[mood], beat = 60 / tune.bpm, eighth = step % 8;
    var bar = tune.bars[Math.floor(step / 8) % tune.bars.length], note = bar.melody[eighth], out = [];
    if (mood === 'calm') {
      if (note) out.push({ kind: 'pluck', midi: note, time: beat * 2.2 });
      if (eighth === 0) out.push({ kind: 'drone', midi: bar.root - 12, time: beat * 4 });
      if (eighth === 2 || eighth === 6) out.push({ kind: 'pluck', midi: bar.root + 7, time: beat * 1.5 });
    } else {
      if (note) out.push({ kind: 'brass', midi: note, time: beat * held(bar.melody, eighth) / 2 });
      if (eighth === 0) {
        out.push({ kind: 'drone', midi: bar.root - 12, time: beat * 4.2 });
        out.push({ kind: 'bass', midi: bar.root - 12, time: beat * 3.5 });
      }
      if (eighth === 0 || eighth === 5) out.push({ kind: 'kick', time: 0.4 });
    }
    return out;
  }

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

  // env.storage：回傳 localStorage 的函式；env.AudioContext：瀏覽器的建構子（沒有就靜音）
  function create(env) {
    var on = true, audio = null, master = null;
    var mood = 'calm', step = 0, next = 0, battleUntil = 0, world = null;
    try { on = env.storage().getItem(STORAGE_KEY) !== 'off'; } catch (e) { on = true; }

    // 瀏覽器要等使用者操作過才能出聲
    function unlock() {
      if (!on || !env.AudioContext) return;
      if (!audio) {
        audio = new env.AudioContext();
        master = audio.createGain();
        master.gain.value = VOLUME;
        master.connect(audio.destination);
      }
      if (audio.state === 'suspended') audio.resume();
    }

    function envelope(start, peak, attack, length) {
      var gain = audio.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(peak, start + attack);
      gain.gain.exponentialRampToValueAtTime(0.001, start + length);
      gain.connect(master);
      return gain;
    }

    function osc(wave, freq, start, length, out) {
      var o = audio.createOscillator();
      o.type = wave;
      o.frequency.setValueAtTime(freq, start);
      o.connect(out);
      o.start(start);
      o.stop(start + length);
      return o;
    }

    function sound(n, start) {
      if (n.kind === 'kick') {
        var drum = osc('sine', 120, start, n.time, envelope(start, 1, 0.002, n.time));
        drum.frequency.exponentialRampToValueAtTime(45, start + n.time);
      } else {
        var f = frequency(n.midi);
        if (n.kind === 'pluck') {
          osc('triangle', f, start, n.time, envelope(start, 0.6, 0.008, n.time));
          osc('sine', f * 2, start, n.time * 0.4, envelope(start, 0.15, 0.004, n.time * 0.4));
        } else if (n.kind === 'drone') {
          osc('sine', f, start, n.time, envelope(start, 0.35, n.time * 0.3, n.time));
          osc('sine', f * 1.5, start, n.time, envelope(start, 0.15, n.time * 0.4, n.time));
        } else if (n.kind === 'brass') {
          // 兩支微微錯開的鋸齒波，慢起音，聽起來像一排號角
          var dark = audio.createBiquadFilter();
          dark.type = 'lowpass';
          dark.frequency.value = 900;
          dark.connect(envelope(start, 0.45, 0.18, n.time * 1.1));
          osc('sawtooth', f, start, n.time * 1.1, dark);
          osc('sawtooth', f * 1.006, start, n.time * 1.1, dark);
        } else {
          var soft = audio.createBiquadFilter();
          soft.type = 'lowpass';
          soft.frequency.value = 600;
          soft.connect(envelope(start, 0.5, 0.02, n.time));
          osc('sawtooth', f, start, n.time, soft);
        }
      }
    }

    // 每個畫面呼叫一次
    function frame(app) {
      if (!on || !audio || audio.state !== 'running') return;
      var now = audio.currentTime;
      if (app.world !== world) { world = app.world; mood = 'calm'; step = 0; battleUntil = 0; }
      if (!app.world.over && !app.paused && fighting(app)) battleUntil = now + HOLD;
      var want = moodFor(app.world, now, battleUntil);
      if (want !== mood) { mood = want; step = 0; }
      if (next < now) next = now + 0.05;        // 剛開啟或分頁切回來：不補播落後的音
      while (next < now + AHEAD) {
        notes(mood, step).forEach(function (n) { sound(n, next); });
        next += 30 / TUNES[mood].bpm;
        step++;
      }
    }

    function toggle() {
      on = !on;
      try { env.storage().setItem(STORAGE_KEY, on ? 'on' : 'off'); } catch (e) { /* 僅本次有效 */ }
      unlock();
      if (master) master.gain.value = on ? VOLUME : 0;    // 已排好的音也立刻靜掉
      return on;
    }

    return {
      enabled: function () { return on; }, mood: function () { return mood; },
      toggle: toggle, unlock: unlock, frame: frame
    };
  }

  RTS.music = { create: create, notes: notes, fighting: fighting, moodFor: moodFor, TUNES: TUNES, STORAGE_KEY: STORAGE_KEY };
})();
