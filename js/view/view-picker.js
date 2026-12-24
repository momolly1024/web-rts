// 起始畫面的 3D／2D 選擇：立刻套用並記住；網址帶 ?2d 時以 2D 開場。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var KEY = 'rts.view';

  // storage 回傳 localStorage；無痕模式等情況可能丟例外，讀寫失敗就只在本次有效
  function initial(search, storage) {
    if (/[?&]2d\b/.test(search)) return '2d';
    try {
      return storage().getItem(KEY) === '2d' ? '2d' : '3d';
    } catch (err) {
      return '3d';
    }
  }

  // box：選擇用的 fieldset；view3d：需有 setWanted(bool) 與 failed
  function create(box, view3d, storage, search) {
    var mode = initial(search, storage);

    function input(value) { return box.querySelector('input[value="' + value + '"]'); }

    ['3d', '2d'].forEach(function (value) {
      input(value).addEventListener('change', function () {
        mode = value;
        view3d.setWanted(mode === '3d');
        try { storage().setItem(KEY, mode); } catch (err) { /* 存不了就算了 */ }
      });
    });
    view3d.setWanted(mode === '3d');

    function refresh() {
      input('3d').disabled = !!view3d.failed;
      input(view3d.failed ? '2d' : mode).checked = true;
    }
    view3d.onFail = refresh;

    return {
      show: function (visible) {
        box.hidden = !visible;
        refresh();
      }
    };
  }

  RTS.viewPicker = { create: create, initial: initial };
})();
