// Сцена: элементы геометрии → полигоны для отрисовки (002, W2).
(function () {
  'use strict';

  function build(elements) {
    const polygons = [];
    for (const element of elements) {
      const baseKey = element.color.join(',');
      for (const face of MC.geom.faces(element)) {
        polygons.push({ pts: face.pts, flags: [true, true, true, true], n: face.n, base: element.color, baseKey });
      }
    }
    return { root: MC.bsp.build(polygons), size: polygons.length };
  }

  MC.scene = { build };
})();
