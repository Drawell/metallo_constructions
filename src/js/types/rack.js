// Тип конструкции «Стеллаж»: общее описание — 003-rack.md, расчёт материалов —
// 003-rack-materials.md. Реализует контракт TC1–TC6 из 002-functional.md.
// Габариты W, D, H — по наружным граням стоек (003-rack.md, G1); каркас полки идёт
// от грани до грани стоек, настил W×D — во весь габарит (G3). Расстояния задаются
// в чистую: bottomOffset — от низа до низа рамки первой полки, расстояние между
// полками — от верха настила до низа рамки следующей (одно общее или отдельное для
// каждой пары, individualGaps). Общая высота привязана к полкам: верх настила верхней
// полки совпадает с верхом стоек.
(function () {
  'use strict';

  // Опции труб для стоек и каркаса полок (003, разд. 2).
  const TUBES = ['sq10x10x1.5', 'sq10x10x2', 'rt20x10x1.5', 'rt20x10x2'];
  const DECKS = ['osb', 'plywood'];
  const DECK_THICKNESSES = [8, 10, 13];

  const MIN_GAP = 100; // минимальное расстояние между полками, мм
  const GAP_DEFAULT = 500; // расстояние между полками по умолчанию, мм
  const EPS = 1e-6;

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

  // Число без «хвоста» двоичной арифметики: 1029.9990000000001 → «1029.999».
  function format(x) {
    return String(Number(x.toFixed(6)));
  }

  // Пересчитанное общее расстояние — до 0.001 мм (1900 мм на 3 промежутка → 623.333).
  function formatGap(x) {
    return String(Number(x.toFixed(3)));
  }

  function sum(items) {
    return items.reduce((total, item) => total + item, 0);
  }

  // Размеры сечения стойки вдоль осей: вдоль длины (X) — меньшая сторона трубы,
  // поперёк длины (Y) — большая (003, G2).
  function uprightSizes(v) {
    const tube = MC.catalog.tube(v.uprightMaterial);
    return { x: Math.min(tube.a, tube.b || tube.a), y: Math.max(tube.a, tube.b || tube.a) };
  }

  // Толщина полки (003, G3): рамка — сторона a трубы каркаса (стоит вертикально),
  // плюс настил. NaN, если материал каркаса или толщина настила ещё не определены.
  function shelfThickness(v) {
    const frame = MC.catalog.tube(v.shelfFrameMaterial);
    const deck = Number(v.deckThickness);
    return frame && Number.isFinite(deck) ? frame.a + deck : NaN;
  }

  // Схема стеллажа: габариты W и D — по наружным граням стоек, крайние стойки —
  // вровень с ними; k промежутков между стойками ряда, оси соседних стоек на
  // одном расстоянии; полки снизу вверх, расстояния в чистую (003, G3): низ
  // рамки первой полки — на bottomOffset, каждая следующая — на расстоянии от
  // верха настила предыдущей. shelfZs — верх настила каждой полки, frameBottoms —
  // низ её рамки.
  function layout(v) {
    const upright = uprightSizes(v);
    const bays = Math.max(1, Math.ceil((v.width - upright.x) / v.uprightStep - 1e-9));
    const pitch = (v.width - upright.x) / bays;
    const uprightXs = Array.from({ length: bays + 1 }, (_, i) => upright.x / 2 + pitch * i);
    const gaps = gapsOf(v) || [];
    const thick = shelfThickness(v);
    const frameBottoms = [v.bottomOffset];
    const shelfZs = [v.bottomOffset + thick];
    for (const gap of gaps) {
      frameBottoms.push(shelfZs[shelfZs.length - 1] + gap);
      shelfZs.push(frameBottoms[frameBottoms.length - 1] + thick);
    }
    // Верхняя полка — точно на общей высоте: сумма округлённых расстояний может
    // отличаться от неё на доли миллиметра.
    shelfZs[shelfZs.length - 1] = v.height;
    return { bays, pitch, upright, uprightXs, shelfZs, frameBottoms, gaps };
  }

  // Длины деталей каркаса полки (003, G3): каждая идёт от стойки до стойки —
  // от грани до грани. Продольная — между соседними стойками ряда, поперечная —
  // между передней и задней стойками столбца.
  function frameLengths(v, scheme) {
    return {
      along: scheme.pitch - scheme.upright.x,
      across: v.depth - 2 * scheme.upright.y,
    };
  }

  // Расстояния между соседними полками снизу вверх: общее значение (shelfGap) или
  // отдельные (shelfGap1 — между полками 1 и 2, shelfGap2 — между полками 2 и 3, …).
  // null, если какое-то из расстояний ещё не определено.
  function gapsOf(v) {
    const count = Number.isInteger(v.shelfCount) ? Math.max(0, v.shelfCount - 1) : NaN;
    if (!(count >= 0)) return null;
    const gaps = Array.from({ length: count }, (_, i) => (v.individualGaps ? v[`shelfGap${i + 1}`] : v.shelfGap));
    return gaps.every(Number.isFinite) ? gaps : null;
  }

  // Коды параметров расстояний для набора значений.
  function gapCodes(v) {
    return v.individualGaps ? Array.from({ length: Math.max(0, v.shelfCount - 1) }, (_, i) => `shelfGap${i + 1}`) : ['shelfGap'];
  }

  // Высота, собранная из полок (003, G4): расстояние от низа до первой полки +
  // толщины всех полок + расстояния между полками. null, если она ещё не определена.
  function builtHeight(v) {
    const gaps = gapsOf(v);
    const thick = shelfThickness(v);
    return gaps && Number.isFinite(v.bottomOffset) && Number.isFinite(thick) ? v.bottomOffset + thick * (gaps.length + 1) + sum(gaps) : null;
  }

  // Минимальная высота (003, G9): отступ, толщины всех полок и промежутки по 100 мм.
  function minHeight(v, gaps) {
    return v.bottomOffset + shelfThickness(v) * (gaps.length + 1) + MIN_GAP * gaps.length;
  }

  // Общее расстояние, при котором высота сохраняется (003, G7, G12): высота без
  // отступа и толщин полок, делённая на число промежутков.
  function commonGap(height, v) {
    const gaps = gapsOf(v);
    return (height - v.bottomOffset - shelfThickness(v) * (gaps.length + 1)) / gaps.length;
  }

  // Допуск расхождения высоты с суммой расстояний: пересчитанное общее расстояние
  // округляется до 0.001 мм.
  function heightTolerance(gapCount) {
    return 0.0005 * gapCount + EPS;
  }

  // Динамические параметры: «Полка k» — расстояние между полками k и k+1,
  // k = 1..n−1; в панели перечисляются сверху вниз, от «Полка n−1» до «Полка 1».
  function dynamicParams(values) {
    if (!values.individualGaps || !Number.isFinite(values.shelfCount)) return [];
    const count = Math.max(2, Math.round(values.shelfCount));
    return Array.from({ length: count - 1 }, (_, i) => {
      const k = count - 1 - i;
      return Object.assign(number(`shelfGap${k}`, `Полка ${k}`, GAP_DEFAULT, { min: MIN_GAP, wide: true, hint: `В чистую: от верха настила полки ${k} до низа рамки полки ${k + 1}` }), {
        group: 'dimensions',
        insertBefore: 'bottomOffset',
      });
    });
  }

  // Приводит введённые значения расстояний в соответствие с действующей
  // конфигурацией: previous — последняя валидная, changed — код параметра,
  // который менял пользователь.
  //   При смене режима (individualGaps) расстояния переносятся из действующей
  //     конфигурации, а не вспоминаются прежние значения полей: при включении
  //     каждая пара получает своё действующее расстояние; при выключении общее
  //     расстояние — высота делится поровну и сохраняется.
  //   Когда полок стало больше, новое поле «Полка k» получает расстояние под ним
  //     (или общее значение, если отдельные только что включены).
  function completeRaw(raw, previous, changed) {
    const count = MC.params.parseNumber(raw.shelfCount);
    if (!(count >= 2)) return;
    const gaps = previous ? gapsOf(previous) : null;

    if (changed === 'individualGaps') {
      if (!gaps || gaps.length === 0) return;
      if (raw.individualGaps === 'true') {
        gaps.forEach((gap, i) => {
          raw[`shelfGap${i + 1}`] = format(gap);
        });
      } else {
        raw.shelfGap = formatGap(commonGap(previous.height, previous));
      }
      return;
    }

    if (raw.individualGaps !== 'true') return;
    const wasIndividual = previous && previous.individualGaps === true;
    for (let k = 1; k < Math.round(count); k++) {
      const code = `shelfGap${k}`;
      if (raw[code] !== undefined) continue;
      const carried = wasIndividual ? previous[code] ?? previous[`shelfGap${k - 1}`] : previous && previous.shelfGap;
      raw[code] = String(carried !== undefined && carried !== null ? carried : GAP_DEFAULT);
    }
  }

  // Пересборка связанных параметров: общая высота = расстояние от низа до первой
  // полки + толщины всех полок + все расстояния между полками, сверху ничего не
  // выступает.
  // Когда пользователь меняет высоту, пересчитываются расстояния:
  //   общее — пропорционально, то есть остаётся равным;
  //   отдельные — при увеличении растёт только верхнее; при уменьшении верхнее
  //   убывает до минимума, затем следующее под ним — и так до низа.
  // Когда меняется что-то другое, высота меняется ровно на изменение полок (отступ,
  // число полок, толщина полки, режим расстояний), а при вводе расстояния вручную
  // складывается заново. При чтении из хранилища (context не задан) запасённая
  // высота сохраняется, если сходится с полками, иначе собирается из расстояний.
  // context.base — значения на момент начала ввода в поле: при наборе высоты
  // символ за символом каждое промежуточное значение применяется к исходным
  // расстояниям, а не к результату предыдущего символа.
  // Возвращает правку введённых значений (код → строка) или null.
  function rebalance(values, context = {}) {
    const gaps = gapsOf(values);
    const bottom = values.bottomOffset;
    if (!gaps || !Number.isFinite(bottom)) return null;

    if (context.changed === 'height') {
      if (!Number.isFinite(values.height)) return null;
      if (!values.individualGaps) {
        if (gaps.length === 0) return null;
        const gap = commonGap(values.height, values);
        if (gap < MIN_GAP - EPS) return null; // ниже минимума — ошибку покажет validate
        return { shelfGap: formatGap(gap) };
      }
      // Отдельные расстояния перераспределяются от значений на момент начала ввода
      const from = context.base && context.base.shelfCount === values.shelfCount ? context.base : values;
      const start = gapsOf(from);
      const was = start ? builtHeight(from) : null;
      const next = start && was !== null ? shiftGaps(start, values.height - was) : null;
      if (!next) return null;
      return Object.fromEntries(next.map((gap, i) => [`shelfGap${i + 1}`, format(gap)]));
    }

    const built = builtHeight(values);
    if (built === null) return null;
    const base = context.base;
    const previous = base && !gapCodes(values).includes(context.changed) ? builtHeight(base) : null;
    // Набранная раньше высота не «плывёт» из-за округления пересчитанных расстояний
    // (2000 мм на 3 промежутка → 656.667, в сумме 1970.001)
    if (previous !== null && Math.abs(base.height - previous) <= heightTolerance(gaps.length)) {
      // Изменение меньше точности расстояний высоту не меняет
      const delta = built - previous;
      return { height: format(Math.abs(delta) <= heightTolerance(gaps.length) ? base.height : base.height + delta) };
    }
    if (context.changed === undefined && Math.abs(values.height - built) <= heightTolerance(gaps.length)) return null;
    return { height: format(built) };
  }

  // Новые отдельные расстояния при изменении высоты на delta. Возвращает null,
  // если высоту нужно уменьшить сильнее, чем позволяют минимумы расстояний.
  function shiftGaps(gaps, delta) {
    const next = gaps.slice();
    const top = next.length - 1;
    if (delta >= 0) {
      next[top] += delta;
      return next;
    }
    let need = -delta;
    for (let i = top; i >= 0 && need > EPS; i--) {
      const cut = Math.min(need, next[i] - MIN_GAP);
      if (cut <= 0) continue;
      next[i] -= cut;
      need -= cut;
    }
    return need > EPS ? null : next;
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
      // общая высота — выносится за заднее правое ребро: у переднего линия ложится на стойку
      dim([v.width, v.depth, 0], [v.width, v.depth, v.height], [pad, pad, 0], v.height),
    ];

    // Фактический шаг стоек — между осями соседних стоек (003, G1)
    for (let i = 0; i < scheme.bays; i++) {
      dims.push(dim([scheme.uprightXs[i], 0, 0], [scheme.uprightXs[i + 1], 0, 0], [0, -pad, 0], scheme.pitch));
    }

    // Высоты полок в чистую — у переднего левого ребра, напротив общей высоты
    // (003, G5): от низа до низа рамки первой полки, затем от верха настила
    // полки до низа рамки следующей
    const left = [-pad, 0, 0];
    if (v.bottomOffset > 0) dims.push(dim([0, 0, 0], [0, 0, scheme.frameBottoms[0]], left, v.bottomOffset));
    for (let i = 0; i + 1 < scheme.shelfZs.length; i++) {
      dims.push(dim([0, 0, scheme.shelfZs[i]], [0, 0, scheme.frameBottoms[i + 1]], left, scheme.gaps[i]));
    }
    return dims;
  }

  function build(values) {
    const v = values;
    const scheme = layout(v);
    const frame = MC.catalog.tube(v.shelfFrameMaterial);
    // У деталей каркаса сторона a стоит вертикально, b — поперёк детали.
    const frA = frame.a;
    const frB = frame.b || frame.a;
    const upX = scheme.upright.x;
    const upY = scheme.upright.y;
    const rowYs = [upY / 2, v.depth - upY / 2]; // оси переднего и заднего рядов стоек
    const elements = [];

    // Стойки: два ряда, от низа до общей высоты; крайние — вровень с габаритами
    // стеллажа (003, G1–G2)
    for (const x of scheme.uprightXs) {
      for (const y of rowYs) {
        elements.push(
          MC.geom.box([x - upX / 2, y - upY / 2, 0], [x + upX / 2, y + upY / 2, v.height], {
            material: 'metal',
            color: COLOR.upright,
          })
        );
      }
    }

    // Полки: настил W×D верхом на z, рамка под ним; z — верх настила, низ рамки —
    // на z − tл − frA (003, G3); каркас идёт от стойки до стойки (003, G3):
    // продольные детали — по одной в каждом промежутке между соседними стойками
    // ряда, поперечные — у крайних столбцов.
    const columnXs = [scheme.uprightXs[0], scheme.uprightXs[scheme.uprightXs.length - 1]];
    const frameBottom = (z) => z - v.deckThickness - frA;
    const frameTop = (z) => z - v.deckThickness;
    for (const z of scheme.shelfZs) {
      for (const y of rowYs) {
        for (let i = 0; i < scheme.bays; i++) {
          elements.push(
            MC.geom.box([scheme.uprightXs[i] + upX / 2, y - frB / 2, frameBottom(z)], [scheme.uprightXs[i + 1] - upX / 2, y + frB / 2, frameTop(z)], {
              material: 'metal',
              color: COLOR.frame,
            })
          );
        }
      }
      for (const x of columnXs) {
        elements.push(MC.geom.box([x - frB / 2, upY, frameBottom(z)], [x + frB / 2, v.depth - upY, frameTop(z)], { material: 'metal', color: COLOR.frame }));
      }
      elements.push(MC.geom.box([0, 0, z - v.deckThickness], [v.width, v.depth, z], { material: 'nonmetal', color: COLOR[v.deckType] }));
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
    const lengths = frameLengths(v, scheme);
    const rows = [
      tubeRow('Стойка', v.uprightMaterial, v.height, uprightCount),
      tubeRow('Полка, продольная', v.shelfFrameMaterial, lengths.along, 2 * scheme.bays * shelves), // по детали между соседними стойками
      tubeRow('Полка, поперечная', v.shelfFrameMaterial, lengths.across, 2 * shelves),
    ];

    // Настил (003-rack-materials.md, M3)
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
            hint: 'Толщина листа настила (ОСП или фанеры)',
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
          number('height', 'Общая высота', 1120, {
            min: 0,
            minStrict: true,
            max: 20000,
            hint: 'Складывается из расстояния до первой полки, расстояний между полками и толщины полок (рамка + настил). При изменении высоты расстояния пересчитываются: общее — пропорционально, отдельные — начиная с верхнего',
          }),
          number('shelfCount', 'Количество полок', 3, { unit: 'шт', step: 1, min: 2, integer: true }),
          {
            code: 'individualGaps',
            title: 'Отдельное расстояние для каждой пары полок',
            type: 'boolean',
            def: false,
            hint: 'Задать расстояние для каждой пары соседних полок отдельно',
          },
          number('shelfGap', 'Высота каждой полки', GAP_DEFAULT, {
            min: MIN_GAP,
            wide: true,
            visibleIf: (values) => !values.individualGaps,
            hint: 'В чистую: от верха настила полки до низа рамки следующей',
          }),
          number('bottomOffset', 'Расстояние от низа до первой полки', 30, { min: 0, hint: 'От низа стеллажа до низа рамки первой полки' }),
          number('uprightStep', 'Шаг стоек', 600, {
            min: 0,
            minStrict: true,
            hint: 'Максимальное расстояние между стойками; фактический шаг может быть меньше',
          }),
        ],
      },
    ],

    // Межполевые правила (003, V4–V5, V10–V11); проверки отдельных полей — в MC.params.
    validate(values) {
      const errors = {};
      // Ошибка ставится каждому связанному полю, не заменяя уже поставленную
      const mark = (message, codes) => {
        for (const code of codes) {
          if (!errors[code]) errors[code] = message;
        }
      };
      // Высота задаётся полками. Расхождение с собранной из полок высотой больше
      // округления пересчитанных расстояний означает, что запрошенная высота меньше
      // минимальной: расстояния уже не получается уменьшить (003, V4)
      const gaps = gapsOf(values);
      const built = builtHeight(values);
      if (gaps && built !== null && Math.abs(values.height - built) > heightTolerance(gaps.length)) {
        errors.height =
          values.height < built ? `Общая высота не может быть меньше ${format(minHeight(values, gaps))} мм` : 'Общая высота не соответствует расстояниям между полками';
      }
      if (values.uprightStep > values.width) {
        errors.uprightStep = 'Шаг стоек не должен превышать ширину конструкции';
      }
      // Детали каркаса полки идут между стойками (003, G3) и должны помещаться (003, V10–V11)
      const lengths = frameLengths(values, layout(values));
      if (lengths.along <= EPS) {
        mark('Продольная деталь полки не помещается между стойками — увеличьте ширину или выберите другие стойки', ['width', 'uprightMaterial']);
      }
      if (lengths.across <= EPS) {
        mark('Поперечная деталь полки не помещается между стойками — увеличьте глубину или выберите другие стойки', ['depth', 'uprightMaterial']);
      }
      return errors;
    },

    dynamicParams,
    completeRaw,
    rebalance,
    build,
    detailing,
  });
})();
