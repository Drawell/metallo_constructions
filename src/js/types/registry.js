// Реестр типов конструкций (002-functional.md, T1–T2, контракт TC1–TC5).
// Тип — модуль с полями:
//   id, title          — TC1: идентификатор и название
//   groups             — TC2: секции панели, в них параметры
//                        { code, title, type: 'number' | 'select', unit, def, ... }
//                        числовые значения приводятся к number явно (MC.params.toNumber);
//                        список с числовыми значениями помечается number: true —
//                        без этого значение останется строкой; параметр может быть
//                        булевым (type: 'boolean' — флажок) и условно видимым
//                        (visibleIf(values) — скрытое поле не проверяется)
//   dynamicParams(v)   — TC2: динамические параметры, набор зависит от значений;
//                        поле group задаёт секцию панели
//   validate(values)   — TC3: межполевые правила → { код параметра: текст ошибки }
//   build(values)      — TC4: { elements, dims } — геометрия и размеры для вьюпорта
//   detailing(values)  — TC5: { rows } — строки таблицы материалов
(function () {
  'use strict';

  const types = new Map();

  function register(type) {
    for (const field of ['id', 'title', 'groups', 'validate', 'build', 'detailing']) {
      if (type[field] === undefined) throw new Error(`Тип конструкции «${type.id}»: не задано поле «${field}»`);
    }
    if (types.has(type.id)) throw new Error(`Тип конструкции «${type.id}» уже зарегистрирован`);
    types.set(type.id, type);
  }

  MC.types = {
    register,

    get(id) {
      return types.get(id) || null;
    },

    list() {
      return [...types.values()].map((type) => ({ id: type.id, title: type.title }));
    },
  };
})();
