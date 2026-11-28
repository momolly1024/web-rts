// 網頁全螢幕：切換與查詢。doc 傳入 document（舊版 Safari 用 webkit 前綴）。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  function supported(doc) {
    return !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
  }

  function active(doc) {
    return !!(doc.fullscreenElement || doc.webkitFullscreenElement);
  }

  function toggle(doc) {
    var root = doc.documentElement, on = active(doc);
    var run = on ? doc.exitFullscreen || doc.webkitExitFullscreen
      : root.requestFullscreen || root.webkitRequestFullscreen;
    if (!run) return;
    var result = run.call(on ? doc : root);
    // 瀏覽器可能拒絕（例如嵌在不允許全螢幕的頁面裡），維持原狀即可
    if (result && result.catch) result.catch(function () {});
  }

  RTS.fullscreen = { supported: supported, active: active, toggle: toggle };
})();
