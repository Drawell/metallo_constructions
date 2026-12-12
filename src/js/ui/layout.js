// Компоновка окна (004-ui.md, L3–L6): ширина и сворачивание правой панели,
// сворачивание таблицы материалов. Состояние хранит приложение: здесь только
// применение к документу, изменения сообщаются через onChange.
(function () {
  'use strict';

  const MIN_WIDTH = 240;
  const MAX_WIDTH = 480;
  const MIN_MAIN_WIDTH = 300;

  const refs = {};
  let onChange = () => {};
  let panelWidth = 320;
  let panelCollapsed = false;
  let tableCollapsed = false;

  function clampWidth(value) {
    const limit = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, window.innerWidth - MIN_MAIN_WIDTH));
    return Math.min(Math.max(value, MIN_WIDTH), limit);
  }

  function applyPanel() {
    document.documentElement.style.setProperty('--panel-width', panelWidth + 'px');
    refs.sidebar.hidden = panelCollapsed;
    refs.resizer.hidden = panelCollapsed;
    refs.strip.hidden = !panelCollapsed;
  }

  function applyTable() {
    refs.tableBody.hidden = tableCollapsed;
    refs.tableButton.setAttribute('aria-expanded', String(!tableCollapsed));
    refs.tableButton.title = tableCollapsed ? 'Развернуть таблицу' : 'Свернуть таблицу';
    refs.tableButton.textContent = tableCollapsed ? '▴' : '▾';
  }

  function apply(ui) {
    panelWidth = clampWidth(ui.panelWidth);
    panelCollapsed = ui.panelCollapsed;
    tableCollapsed = ui.tableCollapsed;
    applyPanel();
    applyTable();
  }

  // elements: { sidebar, resizer, strip, collapseButton, expandButton, tableBody, tableButton }
  function init(elements, handler) {
    Object.assign(refs, elements);
    onChange = handler;

    refs.collapseButton.addEventListener('click', () => onChange({ panelCollapsed: true }));
    refs.expandButton.addEventListener('click', () => onChange({ panelCollapsed: false }));
    refs.tableButton.addEventListener('click', () => onChange({ tableCollapsed: !tableCollapsed }));

    // Ширина панели меняется перетаскиванием её левой границы; вьюпорт занимает остаток.
    refs.resizer.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      refs.resizer.setPointerCapture(event.pointerId);
      const startX = event.clientX;
      const startWidth = panelWidth;

      const move = (moveEvent) => onChange({ panelWidth: startWidth + (startX - moveEvent.clientX) });
      const stop = () => {
        refs.resizer.removeEventListener('pointermove', move);
        refs.resizer.removeEventListener('pointerup', stop);
        refs.resizer.removeEventListener('pointercancel', stop);
      };
      refs.resizer.addEventListener('pointermove', move);
      refs.resizer.addEventListener('pointerup', stop);
      refs.resizer.addEventListener('pointercancel', stop);
    });
  }

  MC.layout = { init, apply };
})();
