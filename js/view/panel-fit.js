// 指令按鈕太多放不下時，逐級縮小按鈕，讓右下角不出現捲軸。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var LEVELS = ['dense', 'denser', 'densest'];

  // box：會出現捲軸的容器。從原本大小開始，仍超出就再加一級
  function fit(box) {
    LEVELS.forEach(function (level) { box.classList.remove(level); });
    for (var i = 0; i < LEVELS.length && box.scrollHeight > box.clientHeight + 1; i++) box.classList.add(LEVELS[i]);
  }

  RTS.panelFit = { LEVELS: LEVELS, fit: fit };
})();
