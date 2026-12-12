// Операции с 3D-векторами (координаты CS1: X — ширина, Y — глубина, Z — высота, мм).
(function () {
  'use strict';

  MC.vec = {
    add(a, b) {
      return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    },

    dot(a, b) {
      return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    },

    unit(a) {
      const length = Math.hypot(a[0], a[1], a[2]) || 1;
      return [a[0] / length, a[1] / length, a[2] / length];
    },
  };
})();
