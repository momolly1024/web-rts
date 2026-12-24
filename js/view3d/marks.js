// 貼地的選取圈與牲畜歸屬圈。view 是 stage.js 的場景狀態（用到 scene 與 marks）。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  // 選取圈與牲畜歸屬圈，貼在地面所以不會蓋住模型
  function mark(view, seen, id, key, x, z, make) {
    var m = view.marks.get(id);
    if (!m || m.userData.key !== key) {
      if (m) view.scene.remove(m);
      m = make();
      m.userData.key = key;
      view.scene.add(m);
      view.marks.set(id, m);
    }
    m.position.set(x, 0, z);
    seen.add(id);
  }

  function update(view, app, known) {
    var seen = new Set(), selected = new Set(app.selection), S = RTS.shapes;
    known.forEach(function (e) {
      if (e.kind === 'animal' && e.owner !== null) {
        var color = parseInt(RTS.data.players[e.owner].color.slice(1), 16);
        mark(view, seen, 'o' + e.id, 'o' + e.owner, e.x, e.y, function () {
          var g = new THREE.Group();
          S.ring(g, 0.4, 0.09, color);
          S.cylinder(g, 0.015, 0.015, 0.45, 0x1c1a17, -0.25, 0.4, 0, 4);
          S.box(g, 0.2, 0.13, 0.02, color, -0.15, 0.72, 0);
          return g;
        });
      }
      if (!selected.has(e.id)) return;
      var tone = e.owner === app.human ? 0xfff3b0 : e.owner === null ? 0xffffff : 0xff8a7a;
      if (e.w === undefined) {
        mark(view, seen, 's' + e.id, 's' + tone, e.x, e.y, function () {
          var g = new THREE.Group();
          S.ring(g, 0.44, 0.06, tone, 0.09);      // 高過田壟
          return g;
        });
      } else {
        mark(view, seen, 's' + e.id, 's' + tone + ':' + e.w + 'x' + e.h, e.x + e.w / 2, e.y + e.h / 2, function () {
          var g = new THREE.Group();
          [-1, 1].forEach(function (side) {
            S.box(g, e.w, 0.04, 0.07, tone, 0, 0.02, side * e.h / 2);
            S.box(g, 0.07, 0.04, e.h, tone, side * e.w / 2, 0.02, 0);
          });
          return g;
        });
      }
    });
    view.marks.forEach(function (m, id) {
      if (seen.has(id)) return;
      view.scene.remove(m);
      view.marks.delete(id);
    });
  }

  RTS.marks3d = { update: update };
})();
