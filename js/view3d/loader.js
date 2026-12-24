// 3D 檔案的延遲載入：three.js 與約 15 MB 的素材，玩家要看 3D 時才插入 <script>，file:// 也能用。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var SCRIPTS = ['js/vendor/three.min.js', 'js/vendor/GLTFLoader.js', 'js/vendor/SkeletonUtils.js',
    'js/assets/buildings.js', 'js/assets/props.js', 'js/assets/char-knight.js', 'js/assets/char-barbarian.js',
    'js/assets/char-mage.js', 'js/assets/char-rogue.js', 'js/assets/char-rogue-hooded.js', 'js/assets/animals.js'];

  // async=false：同時下載、依序執行
  function inject(src) {
    return new Promise(function (resolve, reject) {
      var tag = document.createElement('script');
      tag.src = src;
      tag.async = false;
      tag.onload = resolve;
      tag.onerror = function () { reject(new Error('cannot load ' + src)); };
      document.head.appendChild(tag);
    });
  }

  function supported() {
    var probe = document.createElement('canvas');
    return !!(probe.getContext('webgl2') || probe.getContext('webgl'));
  }

  function load() { return Promise.all(SCRIPTS.map(inject)); }

  // 下載期間畫面還是 2D，顯示提示讓玩家知道等一下會換成 3D
  function notice(visible) {
    var box = document.getElementById('loading3d');
    if (box) box.hidden = !visible;
  }

  RTS.loader3d = { supported: supported, load: load, notice: notice };
})();
