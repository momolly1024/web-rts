// 組幾何圖形的小工具：沒有現成素材的部分（城牆、攻城器械、武器等）用它拼。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var geometries = {};

  function geometry(key, make) {
    return geometries[key] || (geometries[key] = make());
  }

  function mesh(group, geo, color, x, y, z) {
    var m = new THREE.Mesh(geo, RTS.assets3d.flat(color));
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = m.receiveShadow = true;
    if (group) group.add(m);
    return m;
  }

  // 長方體，y 給的是底面高度
  function box(group, w, h, d, color, x, y, z) {
    var geo = geometry('b' + [w, h, d], function () { return new THREE.BoxGeometry(w, h, d); });
    return mesh(group, geo, color, x, (y || 0) + h / 2, z);
  }

  // 圓柱或圓錐（rTop 為 0），y 給的是底面高度
  function cylinder(group, rTop, rBottom, h, color, x, y, z, sides) {
    var n = sides || 8;
    var geo = geometry('c' + [rTop, rBottom, h, n], function () { return new THREE.CylinderGeometry(rTop, rBottom, h, n); });
    return mesh(group, geo, color, x, (y || 0) + h / 2, z);
  }

  function ball(group, r, color, x, y, z) {
    var geo = geometry('s' + r, function () { return new THREE.IcosahedronGeometry(r, 1); });
    return mesh(group, geo, color, x, y, z);
  }

  function gem(group, r, color, x, y, z) {
    var geo = geometry('o' + r, function () { return new THREE.OctahedronGeometry(r, 0); });
    return mesh(group, geo, color, x, y, z);
  }

  // 一段圓弧管（弓身）
  function arc(group, r, tube, angle, color) {
    var geo = geometry('a' + [r, tube, angle], function () { return new THREE.TorusGeometry(r, tube, 5, 12, angle); });
    return mesh(group, geo, color);
  }

  // 貼地的圓環（選取圈、歸屬圈）
  function ring(group, radius, width, color, y) {
    var geo = geometry('r' + [radius, width], function () {
      var g = new THREE.RingGeometry(radius - width, radius, 32);
      g.rotateX(-Math.PI / 2);
      return g;
    });
    var mat = RTS.assets3d.material('ring' + color, function () {
      return new THREE.MeshBasicMaterial({ color: color, depthWrite: false });
    });
    var m = new THREE.Mesh(geo, mat);
    m.position.y = y || 0.02;
    m.renderOrder = 1;
    if (group) group.add(m);
    return m;
  }

  // 把放好的模型移到群組中心、貼地，並縮到指定寬度與高度以內
  function fit(name, object, width, height) {
    var store = RTS.assets3d.store.models[name], s = RTS.assets3d.size(name);
    var k = Math.min(width / Math.max(s.x, s.z), height / s.y);
    var c = store.box.getCenter(new THREE.Vector3());
    object.scale.setScalar(k);
    object.position.set(-c.x * k, -store.box.min.y * k, -c.z * k);
    var holder = new THREE.Group();
    holder.add(object);
    return holder;
  }

  RTS.shapes = { box: box, cylinder: cylinder, ball: ball, gem: gem, arc: arc, ring: ring, fit: fit, mesh: mesh };
})();
