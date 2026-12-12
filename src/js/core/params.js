// Разбор и проверка параметров по описанию типа (002, TC2–TC3).
// Введённые значения хранятся строками (raw); валидные — в values, где числовые
// параметры всегда имеют тип number, булевы — boolean. Приведение к числу
// выполняется явно и только в toNumber() — через него проходят поля ввода,
// списки, JSON и хранилище. Параметры могут быть динамическими: их набор
// зависит от значений (type.dynamicParams(values)), и условно видимыми
// (param.visibleIf(values)) — скрытое поле не проверяется и не мешает модели.
(function () {
  'use strict';

  // Статические параметры типа.
  function allParams(type) {
    return type.groups.flatMap((group) => group.params);
  }

  // Полный список параметров для набора значений: статические + динамические.
  function paramList(type, values) {
    const staticList = allParams(type);
    if (!type.dynamicParams || !values) return staticList;
    return staticList.concat(type.dynamicParams(values));
  }

  // Числовой параметр: поле типа number или список с number: true (например толщина 8 / 10 / 13).
  function isNumeric(param) {
    return param.type === 'number' || param.number === true;
  }

  // Значения по умолчанию в виде введённых строк.
  function defaults(type) {
    const raw = {};
    for (const param of allParams(type)) raw[param.code] = String(param.def);
    return raw;
  }

  // Десятичное число с точкой или запятой; иначе NaN (003, V8).
  function parseNumber(text) {
    const s = text.trim().replace(',', '.');
    if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    return Number(s);
  }

  // Явное приведение к числу значения, пришедшего извне: число проходит как есть,
  // строка разбирается как десятичное число, всё остальное (null, объект, булево) — NaN.
  function toNumber(value) {
    if (typeof value === 'number') return value;
    if (typeof value !== 'string') return NaN;
    return parseNumber(value);
  }

  function checkNumber(param, text, value) {
    if (text.trim() === '') return 'Введите значение';
    if (Number.isNaN(value)) return 'Введите число';
    if (param.integer && !Number.isInteger(value)) return 'Введите целое число';
    if (param.min !== undefined) {
      if (param.minStrict ? value <= param.min : value < param.min) {
        return param.minStrict ? `Значение должно быть больше ${param.min}` : `Значение должно быть не меньше ${param.min}`;
      }
    }
    if (param.max !== undefined && value > param.max) return `Значение должно быть не больше ${param.max}`;
    return null;
  }

  // Разбирает один параметр. hidden — поле скрыто: ошибки не сообщаются, вместо
  // невалидного значения подставляется значение по умолчанию, чтобы набор values
  // оставался полным (геометрия читает все коды независимо от видимости).
  function parseOne(param, text, hidden) {
    if (param.type === 'boolean') return { value: text === 'true' };
    if (param.type === 'select') {
      if (param.options.some((option) => option.value === text)) {
        return { value: param.number ? toNumber(text) : text };
      }
      return hidden ? { value: String(param.def) } : { error: 'Выберите значение из списка' };
    }
    const value = toNumber(text);
    const error = checkNumber(param, text, value);
    if (!error) return { value };
    return hidden ? { value: Number(param.def) } : { error };
  }

  // Возвращает { ok, values, errors }, где errors — код параметра → текст ошибки.
  function parse(type, raw) {
    const values = {};
    const errors = {};
    let ok = true;

    const run = (param) => {
      const rawValue = raw[param.code];
      const text = rawValue === undefined || rawValue === null ? '' : String(rawValue);
      const hidden = param.visibleIf ? !param.visibleIf(values) : false;
      const result = parseOne(param, text, hidden);
      if (result.error) {
        errors[param.code] = result.error;
        ok = false;
      } else {
        values[param.code] = result.value;
      }
    };

    for (const param of allParams(type)) run(param);
    // Динамические параметры разбираются после статических: их набор зависит от значений.
    if (type.dynamicParams) for (const param of type.dynamicParams(values)) run(param);

    // Межполевые правила типа (например 003, V4–V5) — только когда каждое поле разбирается.
    if (ok) {
      const extra = type.validate ? type.validate(values) : null;
      if (extra) {
        for (const code of Object.keys(extra)) {
          errors[code] = extra[code];
          ok = false;
        }
      }
    }

    return { ok, values, errors };
  }

  MC.params = { allParams, paramList, isNumeric, defaults, parseNumber, toNumber, parse };
})();
