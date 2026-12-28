// Приложение: состояние, пересчёт модели, меню «Файл», хранение
// (002-functional.md, разд. 2, 6, 9; 004-ui.md, разд. 2–3).
(function () {
  'use strict';

  const el = MC.dom.el;
  const button = MC.dom.button;
  const $ = MC.dom.$;

  const SESSION_KEY = 'mc.session.v1';
  const UI_KEY = 'mc.ui.v1';
  const DEFAULT_UI = { panelWidth: 320, panelCollapsed: false, tableCollapsed: false, showDimensions: false, showNonMetal: true };
  const FORBIDDEN_IN_FILE_NAME = /[\\/:*?"<>|]/g;

  const state = {
    typeId: null,
    raw: {}, // введённые значения (строки)
    values: null, // последняя валидная конфигурация (002, разд. 6)
    name: '', // имя текущей конфигурации
    savedId: null, // запись в браузере, к которой привязана конфигурация (004, F2)
    dirty: false, // конфигурация менялась после последнего сохранения (004, F5)
    stale: false, // введённые значения невалидны
    ui: { ...DEFAULT_UI },
  };
  let model = null; // геометрия и деталировка последней валидной конфигурации
  let importDialog = null; // открытый диалог «Открыть» — приёмник результатов импорта
  let builtSignature = null; // состав видимых полей, по которому построена панель
  let editBase = null; // значения на момент входа в поле (пока поле в фокусе)

  function currentType() {
    return MC.types.get(state.typeId);
  }

  // --- Сеанс и состояние интерфейса (002, S1; 004, L6) -------------------------

  function sanitizeUi(ui) {
    const width = Number(ui.panelWidth);
    return {
      panelWidth: Number.isFinite(width) ? width : DEFAULT_UI.panelWidth, // границы задаёт MC.layout
      panelCollapsed: ui.panelCollapsed === true,
      tableCollapsed: ui.tableCollapsed === true,
      showDimensions: ui.showDimensions === true,
      showNonMetal: ui.showNonMetal !== false,
    };
  }

  function loadState() {
    const ui = MC.store.load(UI_KEY, {});
    const session = MC.store.load(SESSION_KEY, null);
    const saved = session && typeof session === 'object' ? session : null;

    state.ui = sanitizeUi({ ...DEFAULT_UI, ...(ui && typeof ui === 'object' ? ui : {}) });
    state.typeId = saved && MC.types.get(saved.typeId) ? saved.typeId : MC.types.list()[0].id;
    const defaults = MC.params.defaults(currentType());
    state.raw = saved && saved.raw && typeof saved.raw === 'object' ? saved.raw : defaults;
    state.name = saved && typeof saved.name === 'string' ? saved.name : '';
    state.savedId = saved && typeof saved.savedId === 'string' ? saved.savedId : null;
    state.dirty = Boolean(saved && saved.dirty);

    // Последняя валидная конфигурация: из сеанса, иначе значения по умолчанию.
    state.values = null;
    if (saved && saved.lastValid) {
      const restored = MC.document.deserialize(currentType(), saved.lastValid);
      if (restored.ok) state.values = restored.values;
    }
    if (!state.values) state.values = MC.params.parse(currentType(), defaults).values;
  }

  function saveSession() {
    MC.store.save(SESSION_KEY, {
      typeId: state.typeId,
      raw: state.raw,
      lastValid: MC.document.toParams(currentType(), state.values),
      name: state.name,
      savedId: state.savedId,
      dirty: state.dirty,
    });
  }

  function updateTitle() {
    document.title = `${state.name || currentType().title}${state.dirty ? ' *' : ''} — ${MC.meta.name}`;
  }

  // --- Модель -------------------------------------------------------------------

  // Показывает последнюю валидную конфигурацию с учётом тумблеров (004, R2).
  function showModel() {
    const elements = model.built.elements.filter((item) => state.ui.showNonMetal || item.material === 'metal');
    MC.view.setModel({ elements, dims: model.built.dims });
    MC.view.setDimensionsVisible(state.ui.showDimensions);
  }

  // Панель перестраивается, только когда меняется состав видимых полей: появляются
  // или исчезают условные и динамические параметры.
  function fieldSignature(type, values) {
    return MC.params.paramList(type, values)
      .filter((param) => !param.visibleIf || param.visibleIf(values))
      .map((param) => param.code)
      .join(',');
  }

  // Пока поле в фокусе, связанные параметры пересчитываются от значений на момент
  // входа в него: при наборе высоты символ за символом каждое промежуточное значение
  // применяется к исходным расстояниям, а не к результату предыдущего символа.
  function onFieldFocus() {
    editBase = { ...state.values };
  }

  function onFieldBlur() {
    editBase = null;
  }

  // Пересчёт после любого изменения параметров; changed — код параметра, который
  // менял пользователь. При невалидном вводе модель остаётся прежней — «последняя
  // валидная конфигурация» (002, разд. 6).
  function update(changed) {
    const type = currentType();
    if (type.completeRaw) type.completeRaw(state.raw, state.values, changed);
    const parsed = MC.params.parse(type, state.raw, changed ? { changed, base: editBase || state.values } : undefined);
    state.stale = !parsed.ok;
    // Пересчитанные связанные параметры становятся введёнными значениями
    if (parsed.patch) Object.assign(state.raw, parsed.patch);
    if (parsed.ok) state.values = parsed.values;
    model = { built: type.build(state.values), detailing: type.detailing(state.values) };

    const signature = fieldSignature(type, state.values);
    if (signature !== builtSignature) {
      builtSignature = signature;
      MC.panel.build(type, state.raw, state.values);
    }
    if (parsed.patch) MC.panel.setValues(parsed.patch);
    MC.panel.showErrors(parsed.errors);
    $('badge-stale').hidden = !state.stale;
    $('badge-stale-table').hidden = !state.stale;
    MC.table.render(model.detailing);
    showModel();
    updateTitle();
    MC.menu.setEnabled('save', !state.stale);
    MC.menu.setEnabled('save-as', !state.stale);
    saveSession();
  }

  function onParamChange(code, value) {
    if (state.raw[code] === value) return;
    state.raw[code] = value;
    state.dirty = true;
    update(code);
  }

  // --- Конфигурации: открыть, сохранить, импорт, экспорт (004, разд. 3) ---------

  function currentDocument() {
    return MC.document.serialize(currentType(), state.name, state.values);
  }

  // Делает валидную конфигурацию текущей (после открытия, импорта или смены типа).
  function adopt(typeId, values, name, savedId, dirty) {
    state.typeId = typeId;
    state.values = values;
    state.raw = MC.document.toRaw(MC.types.get(typeId), values);
    state.name = name;
    state.savedId = savedId;
    state.dirty = dirty;
    MC.panel.build(currentType(), state.raw);
    MC.menu.setTypes(MC.types.list(), state.typeId);
    update();
  }

  // 004, F2: конфигурация, привязанная к записи, перезаписывает её; иначе — «Сохранить как».
  function save() {
    if (state.stale) return;
    const record = state.savedId ? MC.savedConfigs.get(state.savedId) : null;
    if (!record || record.doc.type !== state.typeId) return saveAs();

    MC.savedConfigs.update(record.id, state.name, currentDocument());
    state.dirty = false;
    updateTitle();
    saveSession();
  }

  function writeSaved(name) {
    const doc = MC.document.serialize(currentType(), name, state.values);
    const existing = MC.savedConfigs.findByName(name);
    const record = existing ? MC.savedConfigs.update(existing.id, name, doc) : MC.savedConfigs.create(name, doc);
    state.name = name;
    state.savedId = record.id;
    state.dirty = false;
    MC.dialog.close();
    updateTitle();
    saveSession();
  }

  // 004, F3: имя + сохранение в браузер; «Экспорт в файл…» скачивает JSON (002, S3).
  function saveAs() {
    if (state.stale) return;

    const input = el('input', 'text-input');
    input.value = state.name;
    const label = el('label', 'dialog-field', 'Имя конфигурации');
    label.appendChild(input);
    const notice = el('div', 'dialog-notice');
    const error = el('p', 'dialog-error');
    notice.hidden = true;
    error.hidden = true;

    const content = el('div');
    content.append(label, notice, error);

    const fail = (message) => {
      error.textContent = message;
      error.hidden = false;
      input.classList.add('invalid');
      input.focus();
    };

    const submit = () => {
      const name = input.value.trim();
      if (!name) return fail('Введите имя конфигурации.');
      const existing = MC.savedConfigs.findByName(name);
      if (existing && existing.id !== state.savedId) {
        // Совпадение имени — запрос подтверждения перезаписи
        return MC.dialog.askInline(notice, {
          message: `Конфигурация «${name}» уже существует. Перезаписать её?`,
          actionLabel: 'Перезаписать',
          onAction: () => writeSaved(name),
        });
      }
      writeSaved(name);
    };

    input.addEventListener('input', () => {
      error.hidden = true;
      input.classList.remove('invalid');
      MC.dialog.hideNotice(notice);
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') submit();
    });

    MC.dialog.open({
      title: 'Сохранить как',
      content,
      buttons: [
        { label: 'Экспорт в файл…', pushLeft: true, onClick: () => exportFile(input.value.trim() || state.name) },
        { label: 'Отмена', onClick: (close) => close() },
        { label: 'Сохранить', primary: true, onClick: submit },
      ],
    });
  }

  function exportFile(name) {
    const doc = MC.document.serialize(currentType(), name, state.values);
    const blob = new Blob([JSON.stringify(doc, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = el('a');
    link.href = url;
    link.download = `${(name || 'конструкция').replace(FORBIDDEN_IN_FILE_NAME, '_')}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    state.name = name;
    state.dirty = false; // конфигурация сохранена в файл
    MC.dialog.close();
    updateTitle();
    saveSession();
  }

  // 004, F1: список сохранённых конфигураций и импорт из файла (002, S2, S4).
  function openOpenDialog() {
    const list = el('div', 'config-list');
    const notice = el('div', 'dialog-notice');
    const error = el('p', 'dialog-error');
    notice.hidden = true;
    error.hidden = true;

    const content = el('div');
    content.append(el('p', 'dialog-text', 'Сохранённые конфигурации этого браузера:'), list, notice, error);

    const fail = (message) => {
      MC.dialog.hideNotice(notice);
      error.textContent = message;
      error.hidden = false;
    };

    const renderList = () => {
      const records = MC.savedConfigs.list();
      list.replaceChildren();
      if (!records.length) {
        list.appendChild(el('div', 'config-empty', 'Сохранённых конфигураций нет'));
        return;
      }
      for (const record of records) {
        const type = MC.types.get(record.doc.type);
        const item = el('div', 'config-item' + (record.id === state.savedId ? ' current' : ''));
        item.append(
          el('span', 'config-name', record.name),
          el('span', 'config-type', type ? type.title : String(record.doc.type)),
          button('Открыть', 'btn btn-small', () => {
            MC.dialog.hideNotice(notice);
            error.hidden = true;
            if (state.dirty) {
              return MC.dialog.askInline(notice, {
                message: 'Несохранённые изменения текущей конфигурации будут потеряны.',
                actionLabel: 'Открыть',
                onAction: () => openRecord(record),
              });
            }
            openRecord(record);
          }),
          button('Удалить', 'btn btn-small', () => {
            MC.dialog.hideNotice(notice);
            error.hidden = true;
            return MC.dialog.askInline(notice, {
              message: `Удалить конфигурацию «${record.name}»?`,
              actionLabel: 'Удалить',
              onAction: () => removeRecord(record),
            });
          })
        );
        list.appendChild(item);
      }
    };

    const openRecord = (record) => {
      const type = MC.types.get(record.doc.type);
      if (!type) return fail(`Тип конструкции «${record.doc.type}» не поддерживается.`);
      const result = MC.document.deserialize(type, record.doc.params);
      if (!result.ok) return fail(`Не удалось открыть конфигурацию: ${result.error}.`);
      adopt(type.id, result.values, record.name, record.id, false);
      MC.dialog.close();
    };

    const removeRecord = (record) => {
      MC.savedConfigs.remove(record.id);
      if (state.savedId === record.id) {
        state.savedId = null; // конфигурация остаётся открытой, но больше не сохранена в браузере
        saveSession();
      }
      renderList();
    };

    const acceptImport = (result) => {
      adopt(result.type.id, result.values, result.name, null, true);
      MC.dialog.close();
    };

    MC.dialog.open({
      title: 'Открыть',
      content,
      buttons: [
        { label: 'Импорт из файла…', pushLeft: true, onClick: () => $('file-import').click() },
        { label: 'Отмена', onClick: (close) => close() },
      ],
      onClose: () => {
        importDialog = null;
      },
    });
    importDialog = {
      fail,
      notice,
      accept: acceptImport,
    };
    renderList();
  }

  async function importFile(file) {
    if (!importDialog) return;
    const target = importDialog;

    let text;
    try {
      text = await file.text();
    } catch (error) {
      return target.fail('Не удалось прочитать файл.');
    }

    const result = MC.document.parse(text);
    if (!result.ok) return target.fail(result.error); // состояние приложения не меняется (004, S4)

    if (state.dirty) {
      return MC.dialog.askInline(target.notice, {
        message: 'Несохранённые изменения текущей конфигурации будут потеряны.',
        actionLabel: 'Заменить',
        onAction: () => target.accept(result),
      });
    }
    target.accept(result);
  }

  async function selectType(id) {
    if (id === state.typeId) return;
    const type = MC.types.get(id);
    if (!type) return;
    if (state.dirty) {
      const ok = await MC.dialog.confirm({
        title: 'Сменить тип конструкции',
        message: 'Несохранённые изменения текущей конфигурации будут потеряны. Продолжить?',
        okLabel: 'Продолжить',
      });
      if (!ok) return;
    }
    adopt(id, MC.params.parse(type, MC.params.defaults(type)).values, '', null, false);
  }

  function showAbout() {
    const content = el('div', 'about');
    content.append(
      el('p', 'about-name', MC.meta.name),
      el('p', 'about-version', `Версия ${MC.meta.version}`),
      el('p', '', MC.meta.description),
      el('p', 'about-note', MC.meta.offlineNote)
    );
    MC.dialog.open({
      title: 'О программе',
      content,
      buttons: [{ label: 'ОК', primary: true, onClick: (close) => close() }],
    });
  }

  // После выхода без сохранения следующий запуск открывает последнюю сохранённую
  // версию конфигурации, а не отброшенные изменения.
  function revertToSaved() {
    const record = state.savedId ? MC.savedConfigs.get(state.savedId) : null;
    const type = record ? MC.types.get(record.doc.type) : null;
    const result = record && type ? MC.document.deserialize(type, record.doc.params) : null;
    if (result && result.ok) {
      adopt(record.doc.type, result.values, record.name, record.id, false);
    } else {
      MC.store.remove(SESSION_KEY);
    }
  }

  // 004, F5
  async function exitApp() {
    if (state.dirty) {
      const ok = await MC.dialog.confirm({
        title: 'Выход',
        message: 'Есть несохранённые изменения. Выйти без сохранения?',
        okLabel: 'Выйти',
      });
      if (!ok) return;
      revertToSaved();
    }
    window.close();
    // Браузер может запретить закрыть вкладку, открытую вручную.
    setTimeout(() => {
      if (!window.closed) {
        MC.dialog.alert({ title: 'Выход', message: 'Браузер не разрешил закрыть вкладку. Закройте её вручную.' });
      }
    }, 150);
  }

  function onMenuAction(action, payload) {
    switch (action) {
      case 'open':
        return openOpenDialog();
      case 'save':
        return save();
      case 'save-as':
        return saveAs();
      case 'print':
        return window.print();
      case 'exit':
        return exitApp();
      case 'about':
        return showAbout();
      case 'type':
        return selectType(payload);
    }
  }

  // --- Запуск -------------------------------------------------------------------

  function init() {
    loadState();

    MC.dialog.init();
    MC.menu.init($('menubar'), $('menu-types'), onMenuAction);
    MC.panel.init($('type-params'), { change: onParamChange, focus: onFieldFocus, blur: onFieldBlur });
    MC.menu.setTypes(MC.types.list(), state.typeId);
    MC.table.init($('materials-rows'), $('materials-totals'));
    MC.layout.init(
      {
        sidebar: $('sidebar'),
        resizer: $('panel-resizer'),
        strip: $('side-strip'),
        collapseButton: $('btn-collapse-panel'),
        expandButton: $('btn-expand-panel'),
        tableBody: $('materials-body'),
        tableButton: $('btn-toggle-materials'),
      },
      (patch) => {
        Object.assign(state.ui, patch);
        MC.store.save(UI_KEY, state.ui);
        MC.layout.apply(state.ui);
      }
    );
    MC.layout.apply(state.ui);
    MC.view.init($('view-canvas'));

    $('btn-reset-view').addEventListener('click', () => MC.view.reset());

    // Тумблеры «Общие настройки» (004, R2)
    $('opt-dimensions').checked = state.ui.showDimensions;
    $('opt-dimensions').addEventListener('change', (event) => {
      state.ui.showDimensions = event.target.checked;
      MC.store.save(UI_KEY, state.ui);
      MC.view.setDimensionsVisible(state.ui.showDimensions);
    });
    $('opt-nonmetal').checked = state.ui.showNonMetal;
    $('opt-nonmetal').addEventListener('change', (event) => {
      state.ui.showNonMetal = event.target.checked;
      MC.store.save(UI_KEY, state.ui);
      showModel();
    });

    $('file-import').addEventListener('change', (event) => {
      const file = event.target.files[0];
      event.target.value = ''; // тот же файл можно выбрать снова
      if (file) importFile(file);
    });

    update();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
