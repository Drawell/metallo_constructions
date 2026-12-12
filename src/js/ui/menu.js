// Строка меню (004-ui.md, L2, MN1–MN3): подменю раскрываются по клику,
// при открытом меню наведение переключает на соседнее, закрытие — клик вне меню или Esc.
(function () {
  'use strict';

  const el = MC.dom.el;

  let menubar;
  let typesMenu;
  let onAction = () => {};
  let openMenu = null;

  function close() {
    if (!openMenu) return;
    openMenu.classList.remove('open');
    openMenu.querySelector('.menu-btn').setAttribute('aria-expanded', 'false');
    openMenu = null;
  }

  function open(menu) {
    close();
    openMenu = menu;
    menu.classList.add('open');
    menu.querySelector('.menu-btn').setAttribute('aria-expanded', 'true');
  }

  function init(root, typesPopup, handler) {
    menubar = root;
    typesMenu = typesPopup;
    onAction = handler;

    menubar.addEventListener('click', (event) => {
      const top = event.target.closest('.menu-btn');
      if (top) {
        const menu = top.closest('[data-menu]');
        if (menu) {
          if (openMenu === menu) close();
          else open(menu);
        } else {
          close();
        }
      }

      const typeItem = event.target.closest('[data-type]');
      if (typeItem) {
        close();
        onAction('type', typeItem.dataset.type);
        return;
      }

      const item = event.target.closest('[data-action]');
      if (item && !item.disabled) {
        close();
        onAction(item.dataset.action);
      }
    });

    menubar.addEventListener('mouseover', (event) => {
      const top = event.target.closest('.menu-btn');
      if (!top || !openMenu) return;
      const menu = top.closest('[data-menu]');
      if (menu && menu !== openMenu) open(menu);
    });

    document.addEventListener('pointerdown', (event) => {
      if (openMenu && !menubar.contains(event.target)) close();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !MC.dialog.isOpen()) close();
    });
  }

  // Пункт текущего типа отмечается (004, MN2).
  function setTypes(list, currentId) {
    typesMenu.replaceChildren(
      ...list.map((item) => {
        const node = el('button', '', item.title);
        node.type = 'button';
        node.setAttribute('role', 'menuitem');
        node.dataset.type = item.id;
        if (item.id === currentId) node.setAttribute('aria-current', 'true');
        return node;
      })
    );
  }

  function setEnabled(action, enabled) {
    for (const item of menubar.querySelectorAll(`[data-action="${action}"]`)) item.disabled = !enabled;
  }

  MC.menu = { init, setTypes, setEnabled };
})();
