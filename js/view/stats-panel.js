// 結束視窗的統計：雙方對照表與軍隊規模折線圖。資料來自 RTS.stats，本檔只負責顯示。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var CHART_HEIGHT = 170;
  var PAD = { left: 30, right: 10, top: 10, bottom: 26 };

  function $(id) { return document.getElementById(id); }

  function t(key, params) {
    return RTS.i18n.t(key, params);
  }

  // 秒數 → m:ss
  function clock(seconds) {
    var s = Math.floor(seconds + 1e-6);     // 模擬時間是步長累乘，避免 599.9999 顯示成 9:59
    var m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  function cell(tag, content, className) {
    var node = document.createElement(tag);
    if (content !== undefined) node.textContent = content;
    if (className) node.className = className;
    return node;
  }

  // onChange：開關統計後請 hud 重畫覆蓋視窗
  function create(app, onChange) {
    var open = false, available = false;
    var button = $('overlay-stats'), section = $('stats'), table = $('stats-table'), canvas = $('stats-chart');

    function players() {
      var human = app.human, other = app.world.players.map(function (p, i) { return i; })
        .filter(function (i) { return i !== human; })[0];
      return [human, other];
    }

    function fillTable() {
      var pids = players(), world = app.world;
      var sums = pids.map(function (pid) { return RTS.stats.summary(world, pid); });
      while (table.firstChild) table.removeChild(table.firstChild);

      var head = document.createElement('tr');
      head.appendChild(cell('th'));
      [t('stats.you'), t('stats.computer')].forEach(function (name, i) {
        var th = cell('th', name, 'num');
        th.style.color = RTS.data.players[pids[i]].color;
        head.appendChild(th);
      });
      var thead = document.createElement('thead');
      thead.appendChild(head);
      table.appendChild(thead);
      var body = document.createElement('tbody');
      table.appendChild(body);

      function row(label, values, className) {
        var tr = document.createElement('tr');
        if (className) tr.className = className;
        tr.appendChild(cell('th', label));
        values.forEach(function (v) { tr.appendChild(cell('td', String(v), 'num')); });
        body.appendChild(tr);
      }
      function pick(fn) { return sums.map(fn); }

      var group = document.createElement('tr');
      group.className = 'group';
      var gth = cell('th', t('stats.gathered'));
      gth.colSpan = 3;
      group.appendChild(gth);
      body.appendChild(group);
      RTS.data.resources.forEach(function (r) {
        row(t('resource.' + r), pick(function (s) { return s.gathered[r]; }), 'sub');
      });
      row(t('stats.trained'), pick(function (s) { return s.trained; }));
      row(t('stats.kills'), pick(function (s) { return s.kills; }));
      row(t('stats.lost'), pick(function (s) { return s.lost; }));
      row(t('stats.built'), pick(function (s) { return s.built; }));
      row(t('stats.razed'), pick(function (s) { return s.razed; }));
      row(t('stats.buildingsLost'), pick(function (s) { return s.buildingsLost; }));
      for (var lv = 1; lv < RTS.data.ages.length; lv++) {
        row(t('stats.ageTime', { age: t('age.' + lv) }), pick(function (s) {
          return s.ages[lv] === undefined ? '—' : clock(s.ages[lv]);
        }));
      }
      var length = document.createElement('tr');
      length.appendChild(cell('th', t('stats.length')));
      var td = cell('td', clock(world.time), 'num');
      td.colSpan = 2;
      length.appendChild(td);
      body.appendChild(length);
    }

    // 軍隊人數折線圖：x 為分鐘、y 為人數
    function drawChart() {
      var width = canvas.clientWidth;
      if (!width) return;
      var ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(CHART_HEIGHT * ratio);
      var ctx = canvas.getContext('2d');
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, CHART_HEIGHT);

      var pids = players(), world = app.world;
      var series = pids.map(function (pid) { return RTS.stats.summary(world, pid).army; });
      var endTime = Math.max(world.time, 1), top = 1;
      series.forEach(function (s) { s.forEach(function (p) { top = Math.max(top, p[1]); }); });
      var x0 = PAD.left, x1 = width - PAD.right, y0 = CHART_HEIGHT - PAD.bottom, y1 = PAD.top;
      function sx(time) { return x0 + (x1 - x0) * time / endTime; }
      function sy(n) { return y0 - (y0 - y1) * n / top; }

      var style = getComputedStyle(document.body);
      ctx.font = '11px ' + style.fontFamily;
      ctx.strokeStyle = 'rgba(201, 162, 74, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0 + 0.5, y1);
      ctx.lineTo(x0 + 0.5, y0 + 0.5);
      ctx.lineTo(x1, y0 + 0.5);
      ctx.stroke();

      ctx.fillStyle = '#ece5d0';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(top), x0 - 5, y1 + 4);
      ctx.fillText('0', x0 - 5, y0);
      // x 軸：依長度挑整數分鐘的刻度
      var minutes = endTime / 60, stepMin = Math.max(1, Math.ceil(minutes / 8));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (var m = 0; m <= minutes; m += stepMin) ctx.fillText(String(m), sx(m * 60), y0 + 4);
      ctx.textAlign = 'right';
      ctx.fillText(t('stats.minutes'), x1, y0 + 14);

      series.forEach(function (points, i) {
        if (!points.length) return;
        ctx.strokeStyle = RTS.data.players[pids[i]].color;
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        points.forEach(function (p, k) {
          if (k) ctx.lineTo(sx(p[0]), sy(p[1]));
          else ctx.moveTo(sx(p[0]), sy(p[1]));
        });
        ctx.stroke();
      });
    }

    button.addEventListener('click', function () {
      open = !open;
      onChange();
    });
    window.addEventListener('resize', function () {
      if (available && open) drawChart();
    });

    // show：目前是否為結束視窗；keep：同一個視窗重畫（例如切換語言）時保留開關狀態
    function update(show, keep) {
      available = show;
      if (!show || !keep) open = false;
      button.hidden = !show;
      button.textContent = t(open ? 'button.achievements' : 'button.stats');
      button.setAttribute('aria-expanded', String(open));
      section.hidden = !(show && open);
      if (show && open) {
        fillTable();
        drawChart();
      }
    }

    return {
      update: update,
      isOpen: function () { return available && open; }
    };
  }

  RTS.statsPanel = { create: create, clock: clock };
})();
