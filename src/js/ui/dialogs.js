// Модальные диалоги (004-ui.md, DL1–DL3; разд. 3 и 6): каркас диалога, confirm / alert
// и встроенный запрос подтверждения внутри открытого диалога.
(function () {
  'use strict';

  const el = MC.dom.el;
  const button = MC.dom.button;

  let overlay;
  let titleEl;
  let bodyEl;
  let footerEl;
  let closeBtn;
  let current = null; // параметры открытого диалога
  let lastFocus = null; // элемент, которому возвращается фокус

  function isOpen() {
    return current !== null;
  }

  function close() {
    if (!current) return;
    const closing = current;
    current = null;
    overlay.hidden = true;
    bodyEl.replaceChildren();
    footerEl.replaceChildren();
    if (closing.onClose) closing.onClose();
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  // options: { title, content: Node, buttons: [{ label, primary, pushLeft, onClick(close) }], onClose }
  function open(options) {
    if (current) close();
    lastFocus = document.activeElement;
    current = options;

    titleEl.textContent = options.title;
    bodyEl.replaceChildren(options.content);
    footerEl.replaceChildren(
      ...(options.buttons || []).map((spec) => {
        const className = 'btn' + (spec.primary ? ' btn-primary' : '') + (spec.pushLeft ? ' push-left' : '');
        return button(spec.label, className, () => spec.onClick(close));
      })
    );
    overlay.hidden = false;

    const focusTarget = bodyEl.querySelector('input, select, textarea') || footerEl.querySelector('.btn-primary') || closeBtn;
    focusTarget.focus();
  }

  // Диалог с вопросом; результат — true, если выбрана подтверждающая кнопка.
  function confirm({ title, message, okLabel = 'ОК', cancelLabel = 'Отмена' }) {
    return new Promise((resolve) => {
      MC.dialog.open({
        title,
        content: el('p', 'dialog-text', message),
        buttons: [
          {
            label: okLabel,
            primary: true,
            onClick: (closeDialog) => {
              resolve(true);
              closeDialog();
            },
          },
          { label: cancelLabel, onClick: (closeDialog) => closeDialog() },
        ],
        onClose: () => resolve(false),
      });
    });
  }

  function alert({ title, message }) {
    return new Promise((resolve) => {
      MC.dialog.open({
        title,
        content: el('p', 'dialog-text', message),
        buttons: [{ label: 'ОК', primary: true, onClick: (closeDialog) => closeDialog() }],
        onClose: () => resolve(),
      });
    });
  }

  // Запрос подтверждения внутри открытого диалога (перезапись, удаление, потеря изменений):
  // message + кнопки «действие» и «Отмена» в элементе notice.
  function askInline(notice, { message, actionLabel, onAction }) {
    notice.replaceChildren(
      el('span', '', message),
      button(actionLabel, 'btn btn-small btn-primary', () => {
        hideNotice(notice);
        onAction();
      }),
      button('Отмена', 'btn btn-small', () => hideNotice(notice))
    );
    notice.hidden = false;
  }

  function hideNotice(notice) {
    notice.hidden = true;
    notice.replaceChildren();
  }

  function init() {
    overlay = MC.dom.$('dialog-overlay');
    titleEl = MC.dom.$('dialog-title');
    bodyEl = MC.dom.$('dialog-body');
    footerEl = MC.dom.$('dialog-footer');
    closeBtn = MC.dom.$('dialog-close');

    closeBtn.addEventListener('click', close);
    overlay.addEventListener('pointerdown', (event) => {
      if (event.target === overlay) close();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && current) close();
    });
    // Фокус не уходит из диалога при нажатии Tab.
    overlay.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      const focusable = overlay.querySelectorAll('button, input, select, textarea');
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  MC.dialog = { init, isOpen, open, close, confirm, alert, askInline, hideNotice };
})();
