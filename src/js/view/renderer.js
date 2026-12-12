// Вьюпорт: параллельная проекция, вращение вокруг вертикальной оси и зум
// (002-functional.md, W1–W5; 004-ui.md, разд. 4).
(function () {
  'use strict';

  const PITCH = (20 * Math.PI) / 180; // угол обзора сверху
  const YAW_DEFAULT = (-30 * Math.PI) / 180; // 002, W5: начальный поворот 30°
  const ZOOM_MIN = 0.4;
  const ZOOM_MAX = 40;
  const BACKGROUND = '#f3f5f7'; // совпадает с --bg в css/app.css
  const EDGE_COLOR = 'rgba(30, 41, 59, 0.42)';
  const DIM_COLOR = '#1e293b';
  const FONT = '12px -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  const LABEL_OFFSET = 12; // отступ подписи размера от линии, px

  let canvas;
  let ctx;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let scene = null;
  let bounds = null;
  let dims = [];
  let dimsVisible = false;
  let yaw = YAW_DEFAULT;
  let zoom = 1;
  let dragging = false;
  let lastX = 0;
  let frameRequested = false;
  let SX = new Float64Array(16);
  let SY = new Float64Array(16);

  const shadeCache = new Map();

  function requestRender() {
    if (frameRequested) return;
    frameRequested = true;
    requestAnimationFrame(render);
  }

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    requestRender();
  }

  // Оси взгляда для текущего угла, масштаб «вписать в кадр» и проекция мм → px.
  function makeView() {
    const st = Math.sin(yaw);
    const ct = Math.cos(yaw);
    const sp = Math.sin(PITCH);
    const cp = Math.cos(PITCH);
    const d = [st * cp, ct * cp, -sp]; // направление взгляда
    const r = [ct, -st, 0]; // экранная ось X
    const u = [st * sp, ct * sp, cp]; // экранная ось Y (вверх)
    // Свет слева спереди и сверху — закреплён за камерой, даёт три тона граней.
    const light = MC.vec.unit([-0.5 * r[0] + 0.25 * u[0] - 0.83 * d[0], -0.5 * r[1] + 0.25 * u[1] - 0.83 * d[1], -0.5 * r[2] + 0.25 * u[2] - 0.83 * d[2]]);

    // Экранная точка = (p·r, −p·u). В кадр вписывается всё показанное (002, W5).
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const extend = (point) => {
      const x = MC.vec.dot(point, r);
      const y = MC.vec.dot(point, u);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    };
    for (const x of [bounds.min[0], bounds.max[0]]) {
      for (const y of [bounds.min[1], bounds.max[1]]) {
        for (const z of [bounds.min[2], bounds.max[2]]) extend([x, y, z]);
      }
    }
    if (dimsVisible) {
      for (const dim of dims) {
        extend(MC.vec.add(dim.a, dim.off));
        extend(MC.vec.add(dim.b, dim.off));
      }
    }

    const margin = 16 + 0.05 * Math.min(width, height);
    const spanX = maxX - minX || 1;
    const spanY = maxY - minY || 1;
    const scale = Math.max(1e-9, Math.min((width - 2 * margin) / spanX, (height - 2 * margin) / spanY)) * zoom;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    return {
      d,
      light,
      center: [width / 2, height / 2],
      project(point) {
        return [width / 2 + scale * (MC.vec.dot(point, r) - cx), height / 2 - scale * (MC.vec.dot(point, u) - cy)];
      },
    };
  }

  // Цвет грани: базовый цвет × освещённость (0.58…1).
  function shade(polygon, lambert) {
    const level = Math.round((0.58 + 0.42 * Math.max(0, lambert)) * 32);
    const key = polygon.baseKey + '|' + level;
    let color = shadeCache.get(key);
    if (!color) {
      const k = level / 32;
      const base = polygon.base;
      color = `rgb(${Math.round(base[0] * k)}, ${Math.round(base[1] * k)}, ${Math.round(base[2] * k)})`;
      shadeCache.set(key, color);
    }
    return color;
  }

  function drawPolygon(polygon, view) {
    const n = polygon.n;
    const facing = n[0] * view.d[0] + n[1] * view.d[1] + n[2] * view.d[2];
    if (facing >= 0) return; // грань отвёрнута от зрителя

    const pts = polygon.pts;
    const count = pts.length;
    if (count > SX.length) {
      SX = new Float64Array(count * 2);
      SY = new Float64Array(count * 2);
    }
    for (let i = 0; i < count; i++) {
      const point = view.project(pts[i]);
      SX[i] = point[0];
      SY[i] = point[1];
    }

    ctx.fillStyle = shade(polygon, MC.vec.dot(n, view.light));
    ctx.beginPath();
    ctx.moveTo(SX[0], SY[0]);
    for (let i = 1; i < count; i++) ctx.lineTo(SX[i], SY[i]);
    ctx.closePath();
    ctx.fill();

    // Обводка только исходных рёбер элемента.
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      if (!polygon.flags[i]) continue;
      const j = i + 1 === count ? 0 : i + 1;
      ctx.moveTo(SX[i], SY[i]);
      ctx.lineTo(SX[j], SY[j]);
    }
    ctx.stroke();
  }

  // Обход дерева: сначала дальняя от зрителя ветвь, затем грани узла, затем ближняя.
  function drawModel(view) {
    const stack = [scene.root];
    while (stack.length) {
      const node = stack.pop();
      if (node.draw) {
        drawPolygon(node.draw, view);
        continue;
      }
      const n = node.poly.n;
      const facing = n[0] * view.d[0] + n[1] * view.d[1] + n[2] * view.d[2];
      const near = facing < 0 ? node.front : node.back;
      const far = facing < 0 ? node.back : node.front;
      if (near) stack.push(near);
      for (let i = node.here.length - 1; i >= 0; i--) stack.push({ draw: node.here[i] });
      if (far) stack.push(far);
    }
  }

  // Размеры: выносные линии, линия размера с засечками и подпись снаружи конструкции.
  function drawDims(view) {
    ctx.strokeStyle = DIM_COLOR;
    ctx.fillStyle = DIM_COLOR;
    ctx.lineWidth = 1;
    ctx.font = FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const dim of dims) {
      const a = view.project(MC.vec.add(dim.a, dim.off));
      const b = view.project(MC.vec.add(dim.b, dim.off));
      const a0 = view.project(dim.a);
      const b0 = view.project(dim.b);

      ctx.beginPath();
      ctx.moveTo(a0[0], a0[1]);
      ctx.lineTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.lineTo(b0[0], b0[1]);
      ctx.stroke();

      let ex = b[0] - a[0];
      let ey = b[1] - a[1];
      const length = Math.hypot(ex, ey) || 1;
      ex /= length;
      ey /= length;
      // Подпись — с внешней стороны конструкции.
      let px = -ey;
      let py = ex;
      const mx = (a[0] + b[0]) / 2;
      const my = (a[1] + b[1]) / 2;
      if (px * (mx - view.center[0]) + py * (my - view.center[1]) < 0) {
        px = -px;
        py = -py;
      }
      const tx = mx + px * LABEL_OFFSET;
      const ty = my + py * LABEL_OFFSET;
      ctx.lineWidth = 3;
      ctx.strokeStyle = BACKGROUND;
      ctx.strokeText(dim.text, tx, ty);
      ctx.lineWidth = 1;
      ctx.strokeStyle = DIM_COLOR;
      ctx.fillText(dim.text, tx, ty);

      // Засечки под 45° к линии размера.
      const kx = (ex + px) * Math.SQRT1_2 * 4;
      const ky = (ey + py) * Math.SQRT1_2 * 4;
      ctx.beginPath();
      ctx.moveTo(a[0] - kx, a[1] - ky);
      ctx.lineTo(a[0] + kx, a[1] + ky);
      ctx.moveTo(b[0] - kx, b[1] - ky);
      ctx.lineTo(b[0] + kx, b[1] + ky);
      ctx.stroke();
    }
  }

  function render() {
    frameRequested = false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (!scene || !scene.root || !bounds) return;
    const view = makeView();
    ctx.lineWidth = 1;
    ctx.strokeStyle = EDGE_COLOR;
    ctx.lineJoin = 'round';
    drawModel(view);
    if (dimsVisible) drawDims(view);
  }

  function init(element) {
    canvas = element;
    ctx = canvas.getContext('2d');
    new ResizeObserver(resize).observe(canvas.parentElement);
    resize();

    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      dragging = true;
      lastX = event.clientX;
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add('dragging');
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      yaw += ((event.clientX - lastX) * 2 * Math.PI) / 1000; // 1000 px — полный оборот
      lastX = event.clientX;
      requestRender();
    });
    const stopDragging = () => {
      dragging = false;
      canvas.classList.remove('dragging');
    };
    canvas.addEventListener('pointerup', stopDragging);
    canvas.addEventListener('pointercancel', stopDragging);
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault(); // колесо масштабирует конструкцию, а не страницу
      const delta = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY;
      zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom * Math.exp(-delta * 0.0015)));
      requestRender();
    }, { passive: false });
  }

  MC.view = {
    init,

    setModel(model) {
      scene = MC.scene.build(model.elements);
      bounds = MC.geom.bounds(model.elements);
      dims = model.dims || [];
      requestRender();
    },

    setDimensionsVisible(visible) {
      dimsVisible = visible;
      requestRender();
    },

    // 002, W3
    reset() {
      yaw = YAW_DEFAULT;
      zoom = 1;
      requestRender();
    },
  };
})();
