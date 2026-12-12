// BSP-дерево: точный порядок отрисовки граней «дальние → ближние» (002, W2).
// Простая сортировка по глубине для стеллажа ошибается: настил и стойки пересекаются,
// и центр грани не определяет, что ближе. Дерево строится один раз на геометрию
// и не зависит от угла обзора; при отрисовке меняется только порядок обхода.
//
// Полигон: { pts: [[x, y, z], ...], flags: [bool, ...], n, base, baseKey }
//   flags[i] — ребро pts[i] → pts[i+1] является исходным ребром элемента (его нужно обводить);
//   рёбра, появившиеся при разрезе, не обводятся.
(function () {
  'use strict';

  const EPS = 1e-6; // допуск на принадлежность плоскости, мм
  const MAX_CANDIDATES = 24; // сколько полигонов проверяем как кандидата на разделитель
  const BACK = -1;
  const COPLANAR = 0;
  const FRONT = 1;
  const SPANNING = 2;

  function distance(plane, point) {
    return plane.n[0] * (point[0] - plane.p[0]) + plane.n[1] * (point[1] - plane.p[1]) + plane.n[2] * (point[2] - plane.p[2]);
  }

  // Где находится полигон относительно плоскости: позади, на ней, перед ней или пересекает её.
  function classify(polygon, plane) {
    let min = Infinity;
    let max = -Infinity;
    for (const point of polygon.pts) {
      const d = distance(plane, point);
      if (d < min) min = d;
      if (d > max) max = d;
    }
    if (max <= EPS) return min >= -EPS ? COPLANAR : BACK;
    if (min >= -EPS) return FRONT;
    return SPANNING;
  }

  function part(polygon, points, flags) {
    if (points.length < 3) return null;
    return { pts: points, flags, n: polygon.n, base: polygon.base, baseKey: polygon.baseKey };
  }

  // Делит полигон плоскостью на части позади и перед ней.
  function split(polygon, plane) {
    const { pts, flags } = polygon;
    const front = [], frontFlags = [], back = [], backFlags = [];
    const last = pts.length - 1;

    for (let i = 0; i <= last; i++) {
      const j = i === last ? 0 : i + 1;
      const a = pts[i];
      const b = pts[j];
      const da = distance(plane, a);
      const db = distance(plane, b);

      // Вершина на плоскости попадает в обе части; если её ребро уходит в другую часть,
      // в этой части от неё начинается линия разреза — её обводить не нужно.
      if (da >= -EPS) {
        front.push(a);
        frontFlags.push(db < -EPS ? false : flags[i]);
      }
      if (da <= EPS) {
        back.push(a);
        backFlags.push(db > EPS ? false : flags[i]);
      }
      if ((da > EPS && db < -EPS) || (da < -EPS && db > EPS)) {
        const t = da / (da - db);
        const m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        front.push(m);
        frontFlags.push(false);
        back.push(m);
        backFlags.push(false);
      }
    }
    return { front: part(polygon, front, frontFlags), back: part(polygon, back, backFlags) };
  }

  // Разделитель с минимумом разрезов и разбалансировкой ветвей (проверяем выборку).
  function chooseSplitter(list) {
    const step = Math.max(1, Math.floor(list.length / MAX_CANDIDATES));
    let best = list[0];
    let bestScore = Infinity;
    for (let i = 0; i < list.length; i += step) {
      const candidate = list[i];
      const plane = { n: candidate.n, p: candidate.pts[0] };
      let front = 0;
      let back = 0;
      let splits = 0;
      for (const polygon of list) {
        if (polygon === candidate) continue;
        const side = classify(polygon, plane);
        if (side === FRONT) front++;
        else if (side === BACK) back++;
        else if (side === SPANNING) {
          front++;
          back++;
          splits++;
        }
      }
      const score = splits * 2 + Math.abs(front - back);
      if (score < bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    return best;
  }

  // Узел: { poly, here: [полигоны в той же плоскости], front, back }.
  // Построение итеративное — глубина дерева не ограничена стеком вызовов.
  function build(polygons) {
    if (!polygons.length) return null;
    const root = {};
    const pending = [[polygons, root]];

    while (pending.length) {
      const [list, slot] = pending.pop();
      const splitter = chooseSplitter(list);
      const front = [];
      const back = [];
      slot.poly = splitter;
      slot.here = [splitter];
      slot.front = null;
      slot.back = null;

      const plane = { n: splitter.n, p: splitter.pts[0] };
      for (const polygon of list) {
        if (polygon === splitter) continue;
        const side = classify(polygon, plane);
        if (side === FRONT) front.push(polygon);
        else if (side === BACK) back.push(polygon);
        else if (side === COPLANAR) slot.here.push(polygon);
        else {
          const parts = split(polygon, plane);
          if (parts.front) front.push(parts.front);
          if (parts.back) back.push(parts.back);
        }
      }

      if (front.length) {
        slot.front = {};
        pending.push([front, slot.front]);
      }
      if (back.length) {
        slot.back = {};
        pending.push([back, slot.back]);
      }
    }
    return root;
  }

  MC.bsp = { build, EPS };
})();
