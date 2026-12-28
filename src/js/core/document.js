// Документ конфигурации — формат хранения, экспорта и импорта (002, S3–S5).
// {"version": 1, "type": "rack", "name": "Стеллаж 1", "params": {...}}
// Состав params определяет тип: у параметра поле doc задаёт путь в params
// (по умолчанию — код параметра). Значения записываются так, как они хранятся
// в приложении: числовые параметры — числом, остальные — строкой.
(function () {
  'use strict';

  const VERSION = 1;

  function pathOf(param) {
    return param.doc || [param.code];
  }

  function get(object, path) {
    let node = object;
    for (const key of path) {
      if (node === null || typeof node !== 'object') return undefined;
      node = node[key];
    }
    return node;
  }

  function set(object, path, value) {
    let node = object;
    for (const key of path.slice(0, -1)) {
      if (!node[key] || typeof node[key] !== 'object') node[key] = {};
      node = node[key];
    }
    node[path[path.length - 1]] = value;
  }

  function titleOf(type, code) {
    const param = MC.params.allParams(type).find((entry) => entry.code === code);
    return param ? param.title : code;
  }

  // Введённые строки из валидных значений (включая динамические параметры).
  function toRaw(type, values) {
    const raw = {};
    for (const param of MC.params.paramList(type, values)) raw[param.code] = String(values[param.code]);
    return raw;
  }

  function toParams(type, values) {
    const params = {};
    for (const param of MC.params.paramList(type, values)) {
      set(params, pathOf(param), values[param.code]);
    }
    return params;
  }

  function serialize(type, name, values) {
    return { version: VERSION, type: type.id, name, params: toParams(type, values) };
  }

  // Читает значение параметра из params документа в «введённую» строку.
  // Явное приведение: в JSON число может быть записано и строкой ("1200").
  // Числа записываются так, как они хранятся в приложении: без «хвоста» двоичной
  // арифметики — 1900.005 приходит строкой "1900.005", а не "1900.0049999999999".
  function readRaw(docParams, param) {
    const value = get(docParams, pathOf(param));
    if (MC.params.isNumeric(param)) {
      const number = MC.params.toNumber(value);
      return Number.isFinite(number) ? String(number) : '';
    }
    if (param.type === 'boolean') return value === true || value === 'true' ? 'true' : 'false';
    return typeof value === 'string' ? value : '';
  }

  // Проверяет params документа по правилам типа. Возвращает { ok, values, raw } или { ok: false, error }.
  function deserialize(type, docParams) {
    if (!docParams || typeof docParams !== 'object' || Array.isArray(docParams)) {
      return { ok: false, error: 'отсутствуют параметры конструкции' };
    }
    // Статические параметры читаются первыми: от режима и количества полок
    // зависит набор динамических полей.
    const staticRaw = {};
    for (const param of MC.params.allParams(type)) staticRaw[param.code] = readRaw(docParams, param);
    const probe = MC.params.parse(type, staticRaw);
    const raw = { ...staticRaw };
    for (const param of type.dynamicParams ? type.dynamicParams(probe.values) : []) {
      raw[param.code] = readRaw(docParams, param);
    }
    const parsed = MC.params.parse(type, raw);
    if (!parsed.ok) {
      const code = Object.keys(parsed.errors)[0];
      return { ok: false, error: `недопустимое значение параметра «${titleOf(type, code)}»: ${parsed.errors[code]}` };
    }
    // Пересчитанные связанные параметры (общая высота складывается из расстояний
    // между полками) попадают и в введённые значения.
    return { ok: true, values: parsed.values, raw: parsed.patch ? { ...raw, ...parsed.patch } : raw };
  }

  // Разбирает текст JSON-файла. Возвращает { ok, type, values, raw, name } или { ok: false, error }.
  function parse(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch (error) {
      return { ok: false, error: 'Файл не является корректным JSON.' };
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, error: 'Файл не содержит конфигурацию конструкции.' };
    }
    if (data.version !== VERSION) {
      const version = data.version === undefined ? 'не указана' : data.version;
      return { ok: false, error: `Неподдерживаемая версия формата: ${version}.` };
    }
    const type = MC.types.get(data.type);
    if (!type) return { ok: false, error: `Неизвестный тип конструкции: ${data.type}.` };

    const result = deserialize(type, data.params);
    if (!result.ok) return { ok: false, error: `Недопустимые параметры конструкции: ${result.error}.` };
    return { ok: true, type, values: result.values, raw: result.raw, name: typeof data.name === 'string' ? data.name.trim() : '' };
  }

  MC.document = { VERSION, toRaw, toParams, serialize, deserialize, parse };
})();
