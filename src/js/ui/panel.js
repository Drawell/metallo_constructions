// Правая панель: секция «Частные настройки» строится из описания параметров типа
// (002, TC2; 004, R3). Поля бывают условно видимыми (visibleIf) и динамическими
// (type.dynamicParams) — панель перестраивается при смене их набора.
// Ошибки показываются у полей (002, разд. 6).
(function () {
  'use strict';

  const el = MC.dom.el;

  let container;
  let onChange = () => {};
  let fields = {}; // код параметра → { field, input, error }

  // Флажок — булев параметр (например режим отдельных расстояний между полками).
  function makeToggle(param, value) {
    const wrap = el('label', 'toggle');
    const input = el('input');
    input.type = 'checkbox';
    input.id = 'param-' + param.code;
    input.dataset.code = param.code;
    input.checked = value === true || value === 'true';
    if (param.hint) wrap.title = param.hint;
    wrap.append(input, el('span', '', param.title));
    fields[param.code] = { field: wrap, input, error: null };
    return wrap;
  }

  function makeField(param, value) {
    if (param.type === 'boolean') return makeToggle(param, value);

    // wide — поле во всю ширину панели (блок расстояний между полками)
    const field = el('div', 'field' + (param.wide || param.type === 'select' ? ' field-wide' : ''));
    const label = el('label', '', param.title);
    const control = el('div', 'field-control');
    const error = el('div', 'field-error');
    const id = 'param-' + param.code;

    let input;
    if (param.type === 'number') {
      input = el('input', 'field-input');
      input.type = 'text'; // своя обработка: принимает и точку, и запятую
      input.inputMode = 'decimal';
      input.spellcheck = false;
      input.dataset.step = param.step || 1;
    } else {
      input = el('select', 'field-input');
      for (const option of param.options) {
        const node = el('option', '', option.label);
        node.value = option.value;
        input.appendChild(node);
      }
    }
    input.id = id;
    input.dataset.code = param.code;
    label.htmlFor = id;
    if (param.hint) label.title = param.hint;
    input.value = value === undefined || value === null ? '' : value;

    control.appendChild(input);
    if (param.unit) control.appendChild(el('span', 'unit', param.unit));
    error.hidden = true;
    field.append(label, control, error);
    fields[param.code] = { field, input, error };
    return field;
  }

  function build(type, raw, values) {
    // Поле в фокусе пересоздаётся вместе с панелью — фокус и каретка возвращаются в него
    const active = document.activeElement;
    const focused = active && container.contains(active) ? active.dataset.code : null;

    fields = {};
    container.replaceChildren();

    // Динамические параметры (например поля «Полка N») вставляются в свою секцию,
    // до параметра insertBefore (если он есть среди видимых полей группы).
    const dynamic = new Map();
    if (type.dynamicParams && values) {
      for (const param of type.dynamicParams(values)) {
        const groupId = param.group || type.groups[type.groups.length - 1].id;
        if (!dynamic.has(groupId)) dynamic.set(groupId, []);
        dynamic.get(groupId).push(param);
      }
    }

    for (const group of type.groups) {
      const section = el('div', 'param-group');
      const grid = el('div', 'param-grid');
      section.appendChild(el('h4', 'param-group-title', group.title));

      const nodes = [];
      for (const param of group.params) {
        if (param.visibleIf && values && !param.visibleIf(values)) continue; // скрытое поле не рисуется
        nodes.push({ param });
      }
      for (const param of dynamic.get(group.id) || []) {
        const at = param.insertBefore ? nodes.findIndex((node) => node.param.code === param.insertBefore) : -1;
        if (at === -1) nodes.push({ param });
        else nodes.splice(at, 0, { param });
      }
      for (const node of nodes) grid.appendChild(makeField(node.param, raw[node.param.code]));

      section.appendChild(grid);
      container.appendChild(section);
    }

    if (focused && fields[focused]) {
      const input = fields[focused].input;
      input.focus();
      // каретка — в конец текстового поля; у флажка и списка выделения нет,
      // и вызов setSelectionRange на них бросает исключение
      if (input.type === 'text') input.setSelectionRange(input.value.length, input.value.length);
    }
  }

  // Подставляет пересчитанные значения связанных параметров в их поля. Поле в фокусе
  // не трогается — его значение вводит пользователь.
  function setValues(patch) {
    for (const code of Object.keys(patch)) {
      const input = fields[code] && fields[code].input;
      if (input && input !== document.activeElement && input.value !== patch[code]) input.value = patch[code];
    }
  }

  // errors: код параметра → текст ошибки (без ошибок — пустой объект).
  function showErrors(errors) {
    for (const code of Object.keys(fields)) {
      const { field, input, error } = fields[code];
      if (!error) continue; // булев параметр не может быть ошибочным
      const message = errors[code];
      error.textContent = message || '';
      error.hidden = !message;
      field.classList.toggle('invalid', Boolean(message));
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
    }
  }

  // handlers: change(code, value) — изменилось значение параметра; focus() / blur() —
  // пользователь вошёл в поле параметра / покинул его.
  function init(element, handlers) {
    container = element;
    onChange = handlers.change;

    const fieldOf = (target) => target.closest('[data-code]');

    const report = (target) => {
      const input = fieldOf(target);
      if (!input) return;
      onChange(input.dataset.code, input.type === 'checkbox' ? (input.checked ? 'true' : 'false') : input.value);
    };

    container.addEventListener('input', (event) => report(event.target));
    container.addEventListener('change', (event) => report(event.target));
    container.addEventListener('focusin', (event) => {
      if (fieldOf(event.target)) handlers.focus();
    });
    container.addEventListener('focusout', (event) => {
      if (fieldOf(event.target)) handlers.blur();
    });

    // Стрелки вверх/вниз меняют числовое значение на шаг поля.
    container.addEventListener('keydown', (event) => {
      const input = event.target.closest('[data-step]');
      if (!input || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
      event.preventDefault();
      const step = Number(input.dataset.step) * (event.key === 'ArrowUp' ? 1 : -1);
      const value = MC.params.parseNumber(input.value);
      const next = Number.isNaN(value) ? 0 : Math.round((value + step) * 1e6) / 1e6;
      input.value = String(next);
      onChange(input.dataset.code, input.value);
    });
  }

  MC.panel = { init, build, setValues, showErrors };
})();
