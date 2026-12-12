// Геометрические примитивы, которыми тип конструкции описывает модель (002, TC4).
// Каждый примитив умеет отдавать грани — выпуклые многоугольники с внешней нормалью.
(function () {
  'use strict';

  // Знаки полудиагоналей углов параллелепипеда: обход против часовой стрелки при взгляде снаружи.
  const FACES = [
    [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], // +x
    [[-1, 1, -1], [-1, -1, -1], [-1, -1, 1], [-1, 1, 1]], // -x
    [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]], // +y
    [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]], // -y
    [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], // +z
    [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], // -z
  ];
  const NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

  // Короб — параллелепипед со сторонами, параллельными осям координат: от min до max (мм, CS1).
  // Свойства элемента: material — 'metal' | 'nonmetal' (004, R2.2), color — базовый цвет [r, g, b].
  // Координаты приводятся к числу явно: тип конструкции передаёт сюда значения из полей ввода,
  // а строка в координате (например '4010' вместо 4010) незаметно искажает модель.
  function box(min, max, props) {
    return Object.assign({ kind: 'box', min: min.map(Number), max: max.map(Number) }, props);
  }

  function faces(item) {
    const mn = item.min;
    const mx = item.max;
    return FACES.map((signs, index) => ({
      n: NORMALS[index],
      pts: signs.map((s) => [s[0] > 0 ? mx[0] : mn[0], s[1] > 0 ? mx[1] : mn[1], s[2] > 0 ? mx[2] : mn[2]]),
    }));
  }

  // Габариты набора элементов.
  function bounds(elements) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const item of elements) {
      for (let i = 0; i < 3; i++) {
        if (item.min[i] < min[i]) min[i] = item.min[i];
        if (item.max[i] > max[i]) max[i] = item.max[i];
      }
    }
    return elements.length ? { min, max } : null;
  }

  MC.geom = { box, faces, bounds };
})();
