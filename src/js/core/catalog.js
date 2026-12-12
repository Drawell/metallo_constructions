// Каталог материалов: трубы и листовые материалы (002-functional.md, MA1–MA3).
// Новые опции добавляются сюда, а затем включаются в список опций типа конструкции.
(function () {
  'use strict';

  const STEEL_DENSITY = 7850; // кг/м³

  // Трубы. Размеры — в мм.
  const tubes = {
    'sq10x10x1.5': { shape: 'square', a: 10, t: 1.5 },
    'sq10x10x2': { shape: 'square', a: 10, t: 2 },
    'rt20x10x1.5': { shape: 'rect', a: 20, b: 10, t: 1.5 },
    'rt20x10x2': { shape: 'rect', a: 20, b: 10, t: 2 },
  };

  // Листовые материалы.
  const sheets = {
    osb: { title: 'ОСП', density: 650 },
    plywood: { title: 'Фанера', density: 680 },
  };

  function tube(code) {
    return typeof code === 'string' && Object.prototype.hasOwnProperty.call(tubes, code) ? tubes[code] : null;
  }

  function sheet(code) {
    return typeof code === 'string' && Object.prototype.hasOwnProperty.call(sheets, code) ? sheets[code] : null;
  }

  // Площадь сечения, мм² (002, MA2).
  function sectionArea(item) {
    const inner = item.a - 2 * item.t;
    if (item.shape === 'square') return item.a * item.a - inner * inner;
    if (item.shape === 'rect') return item.a * item.b - inner * (item.b - 2 * item.t);
    return Math.PI * item.t * (item.d - item.t);
  }

  function sizeLabel(item) {
    if (item.shape === 'round') return `⌀${item.d}×${item.t}`;
    return `${item.a}×${item.b || item.a}×${item.t}`;
  }

  MC.catalog = {
    STEEL_DENSITY,

    tube,
    tubeTitle(code) {
      const item = tube(code);
      if (!item) return String(code);
      const shape = { square: 'Квадратная труба', rect: 'Прямоугольная труба', round: 'Круглая труба' }[item.shape];
      return `${shape} ${sizeLabel(item)}`;
    },
    tubeShortName(code) {
      const item = tube(code);
      return item ? `труба ${sizeLabel(item)}` : String(code);
    },
    // Масса одного метра трубы, кг (002, MA2).
    tubeMassPerMeter(code) {
      return sectionArea(tube(code)) * 1e-6 * STEEL_DENSITY;
    },

    sheet,
    sheetTitle(code) {
      const item = sheet(code);
      return item ? item.title : String(code);
    },
    // Масса листа, кг (002, MA3): площадь в м², толщина в мм. Приводится к числу явно.
    sheetMass(code, areaM2, thicknessMm) {
      return sheet(code).density * Number(areaM2) * (Number(thicknessMm) / 1000);
    },
  };
})();
