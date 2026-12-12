// Тип конструкции «Стеллаж» (003-rack.md). Реализует контракт TC1–TC5 из 002-functional.md.
// Геометрия — по осям труб: габариты W, D, H отсчитываются между осями крайних стоек,
// рамка полки 2×W + 2×D и настил W×D лежат на этих осях. Полки позиционируются по верху
// настила; верхняя полка всегда на общей высоте H (003, G3), зазор до неё — производный.
// Промежутки между промежуточными полками — одно значение или по парам (individualGaps).
(function () {
  'use strict';

  // Опции труб для стоек и каркаса полок (003, разд. 2).
  const TUBES = ['sq10x10x1.5', 'sq10x10x2', 'rt20x10x1.5', 'rt20x10x2'];
  const DECKS = ['osb', 'plywood'];
  const DECK_THICKNESSES = [8, 10, 13];

  const COLOR = {
    upright: [112, 128, 148],
    frame: [138, 154, 172],
    osb: [214, 178, 122],
    plywood: [230, 206, 158],
  };

  function tubeOptions() {
    return TUBES.map((code) => ({
      value: code,
      label: `${MC.catalog.tubeTitle(code)} · ${MC.catalog.tubeMassPerMeter(code).toFixed(2)} кг/м`,
    }));
  }

  // Схема стеллажа (003, G1–G4): k промежутков между стойками, оси стоек по X,
  // полки по верху настила. Верхняя полка всегда на общей высоте (003, G3),
  // зазор между ней и предпоследней полкой — производный.
  function layout(v) {
    const bays = Math.ceil(v.width / v.uprightStep - 1e-9);
    const uprightXs = Array.from({ length: bays + 1 }, (_, i) => (v.width * i) / bays);
    const gaps = stepGaps(v); // промежутки между парами соседних полок, кроме верхней
    const shelfZs = [v.bottomOffset];
    for (const gap of gaps) shelfZs.push(shelfZs[shelfZs.length - 1] + gap);
    shelfZs.push(v.height);
    return { bays, uprightXs, shelfZs, gaps };
  }

  // Промежуточные промежутки (003, P6, P13): одно значение или индивидуальные.
  function stepGaps(v) {
    const count = Math.max(0, v.shelfCount - 2);
    if (!v.individualGaps) return Array.from({ length: count }, () => v.shelfGap);
    return Array.from({ length: count }, (_, i) => v[`shelfGap${i + 1}`]);
  }

  // Динамические параметры: отдельные расстояния между парами полок (003, P13).
  // Полей n − 2: зазор до верхней полки остаётся производным (003, G4).
  function dynamicParams(values) {
    if (!values.individualGaps) return [];
    const count = Math.max(0, Math.round(values.shelfCount) - 2);
    return Array.from({ length: count }, (_, i) =>
      Object.assign(number(`shelfGap${i + 1}`, `Между полками ${i + 1} и ${i + 2}`, 500, { min: 100 }), { group: 'dimensions' })
    );
  }

  // Размер (003, G5): от точки a до точки b, линия размера вынесена на вектор off (мм).
  function dim(a, b, off, value) {
    return { a, b, off, text: String(Number(value.toFixed(2))) };
  }

  function dimensions(v, scheme) {
    const pad = 0.06 * Math.max(v.width, v.depth, v.height);
    const dims = [
      dim([0, 0, 0], [v.width, 0, 0], [0, -2 * pad, 0], v.width), // общая ширина
      dim([v.width, 0, 0], [v.width, v.depth, 0], [pad, 0, 0], v.depth), // общая глубина
      dim([v.width, 0, 0], [v.width, 0, v.height], [pad, -2 * pad, 0], v.height), // общая высота
    ];

    // Фактический шаг стоек (003, G1)
    for (let i = 0; i < scheme.bays; i++) {
      dims.push(dim([scheme.uprightXs[i], 0, 0], [scheme.uprightXs[i + 1], 0, 0], [0, -pad, 0], v.width / scheme.bays));
    }

    // Расстояние от низа до первой полки, промежутки между промежуточными полками
    // и производный зазор до верхней полки (003, G5)
    const left = [-pad, 0, 0];
    if (v.bottomOffset > 0) dims.push(dim([0, 0, 0], [0, 0, v.bottomOffset], left, v.bottomOffset));
    for (let i = 0; i + 2 < scheme.shelfZs.length; i++) {
      dims.push(dim([0, 0, scheme.shelfZs[i]], [0, 0, scheme.shelfZs[i + 1]], left, scheme.gaps[i]));
    }
    const topGap = v.height - scheme.shelfZs[scheme.shelfZs.length - 2]; // 003, G4
    dims.push(dim([0, 0, scheme.shelfZs[scheme.shelfZs.length - 2]], [0, 0, v.height], left, topGap));
    return dims;
  }

  function build(values) {
    const v = values;
    const scheme = layout(v);
    const upright = MC.catalog.tube(v.uprightMaterial);
    const frame = MC.catalog.tube(v.shelfFrameMaterial);
    // Ориентация сечений: у стойки прямоугольной трубы большая сторона — поперёк
    // длины (по Y), меньшая — вдоль (по X) (003, G2); у деталей каркаса сторона a
    // стоит вертикально, b — поперёк детали.
    const upAlongX = Math.min(upright.a, upright.b || upright.a);
    const upAlongY = Math.max(upright.a, upright.b || upright.a);
    const frA = frame.a;
    const frB = frame.b || frame.a;
    const elements = [];

    // Стойки: два ряда — передний (y = 0) и задний (y = D), от низа до верха (003, G1–G2)
    for (const x of scheme.uprightXs) {
      for (const y of [0, v.depth]) {
        elements.push(
          MC.geom.box([x - upAlongX / 2, y - upAlongY / 2, 0], [x + upAlongX / 2, y + upAlongY / 2, v.height], {
            material: 'metal',
            color: COLOR.upright,
          })
        );
      }
    }

    // Полки: настил верхом на z, рамка под ним (003, G3); верхняя полка — на общей высоте
    const edgeXs = [scheme.uprightXs[0], scheme.uprightXs[scheme.uprightXs.length - 1]];
    for (const z of scheme.shelfZs) {
      for (const y of [0, v.depth]) {
        elements.push(MC.geom.box([0, y - frB / 2, z - v.deckThickness - frA], [v.width, y + frB / 2, z - v.deckThickness], { material: 'metal', color: COLOR.frame }));
      }
      for (const x of edgeXs) {
        elements.push(MC.geom.box([x - frB / 2, 0, z - v.deckThickness - frA], [x + frB / 2, v.depth, z - v.deckThickness], { material: 'metal', color: COLOR.frame }));
      }
      elements.push(
        MC.geom.box([0, 0, z - v.deckThickness], [v.width, v.depth, z], { material: 'nonmetal', color: COLOR[v.deckType] })
      );
    }

    return { elements, dims: dimensions(v, scheme) };
  }

  // Строка таблицы материалов — деталь из трубы.
  function tubeRow(name, materialCode, lengthMm, count) {
    const lengthM = (lengthMm * count) / 1000;
    return {
      name,
      material: MC.catalog.tubeShortName(materialCode),
      lengthMm,
      sizeMm: null,
      count,
      amount: lengthM,
      unit: 'м',
      mass: MC.catalog.tubeMassPerMeter(materialCode) * lengthM,
    };
  }

  function detailing(values) {
    const v = values;
    const scheme = layout(v);
    const uprightCount = 2 * (scheme.bays + 1); // 003, G1
    const shelves = scheme.shelfZs.length;
    const rows = [
      tubeRow('Стойка', v.uprightMaterial, v.height, uprightCount), // 003, M2
      tubeRow('Полка, продольная', v.shelfFrameMaterial, v.width, 2 * shelves),
      tubeRow('Полка, поперечная', v.shelfFrameMaterial, v.depth, 2 * shelves),
    ];

    // Настил (003, M3)
    const areaM2 = (v.width / 1000) * (v.depth / 1000) * shelves;
    rows.push({
      name: 'Настил полки',
      material: `${MC.catalog.sheetTitle(v.deckType)} ${v.deckThickness} мм`,
      lengthMm: null,
      sizeMm: [v.width, v.depth],
      count: shelves,
      amount: areaM2,
      unit: 'м²',
      mass: MC.catalog.sheetMass(v.deckType, areaM2, v.deckThickness),
    });
    return { rows };
  }

  function number(code, title, def, extra) {
    return Object.assign({ code, title, type: 'number', unit: 'мм', def, step: 50 }, extra);
  }

  MC.types.register({
    id: 'rack',
    title: 'Стеллаж',

    // Параметры (003, разд. 2): P8–P11 — материалы, P1–P7 — размеры.
    groups: [
      {
        id: 'materials',
        title: 'Материалы',
        params: [
          { code: 'uprightMaterial', title: 'Материал стоек', type: 'select', def: 'rt20x10x2', options: tubeOptions() },
          { code: 'shelfFrameMaterial', title: 'Материал каркаса полок', type: 'select', def: 'rt20x10x1.5', options: tubeOptions() },
          {
            code: 'deckType',
            doc: ['deckMaterial', 'type'],
            title: 'Материал полки',
            type: 'select',
            def: 'osb',
            options: DECKS.map((code) => ({ value: code, label: MC.catalog.sheetTitle(code) })),
          },
          {
            code: 'deckThickness',
            doc: ['deckMaterial', 'thickness'],
            title: 'Толщина полки',
            type: 'select',
            number: true,
            unit: 'мм',
            def: '10',
            options: DECK_THICKNESSES.map((value) => ({ value: String(value), label: String(value) })),
          },
        ],
      },
      {
        id: 'dimensions',
        title: 'Размеры',
        params: [
          number('width', 'Общая ширина', 1000, { min: 0, minStrict: true, max: 20000 }),
          number('depth', 'Общая глубина', 500, { min: 0, minStrict: true, max: 20000 }),
          number('height', 'Общая высота', 1800, { min: 0, minStrict: true, max: 20000 }),
          number('shelfCount', 'Количество полок', 3, { unit: 'шт', step: 1, min: 2, integer: true }),
          {
            code: 'individualGaps',
            title: 'Отдельное расстояние для каждой пары полок',
            type: 'boolean',
            def: false,
            hint: 'Задать расстояние между каждой парой соседних полок; зазор до верхней полки по-прежнему подстраивается под общую высоту',
          },
          number('bottomOffset', 'Расстояние от низа до первой полки', 30, { min: 0 }),
          number('shelfGap', 'Расстояние между полками', 500, { min: 100, visibleIf: (values) => !values.individualGaps }),
          number('uprightStep', 'Шаг стоек', 600, {
            min: 0,
            minStrict: true,
            hint: 'Максимальное расстояние между стойками; фактический шаг может быть меньше',
          }),
        ],
      },
    ],

    // Межполевые правила (003, V4–V5, V9); проверки отдельных полей — в MC.params.
    validate(values) {
      const errors = {};
      // Верхняя полка всегда на общей высоте: зазор между ней и предпоследней
      // полкой производный и не может быть меньше 100 мм (003, G4, V4)
      const gaps = stepGaps(values);
      const sumGaps = gaps.reduce((sum, gap) => sum + gap, 0);
      const topGap = values.height - (values.bottomOffset + sumGaps);
      if (topGap < 100 - 1e-9) {
        const message = 'Между последней и предпоследней полкой должно быть не меньше 100 мм';
        errors.shelfCount = message;
        errors.bottomOffset = message;
        errors.height = message;
        if (values.individualGaps) {
          for (let i = 1; i <= gaps.length; i++) errors[`shelfGap${i}`] = message;
        } else {
          errors.shelfGap = message;
        }
      }
      // Под первой полкой должны помещаться настил и рамка (003, V9)
      const frame = MC.catalog.tube(values.shelfFrameMaterial);
      const underFirst = Number((values.deckThickness + (frame ? frame.a : 0)).toFixed(2));
      if (values.bottomOffset < underFirst - 1e-9) {
        const message = `Под первой полкой недостаточно места — нужно не меньше ${underFirst} мм`;
        const mark = (code) => {
          if (!errors[code]) errors[code] = message;
        };
        mark('bottomOffset');
        mark('shelfFrameMaterial');
        mark('deckThickness');
      }
      if (values.uprightStep > values.width) {
        errors.uprightStep = 'Шаг стоек не должен превышать ширину конструкции';
      }
      return errors;
    },

    dynamicParams,
    build,
    detailing,
  });
})();
