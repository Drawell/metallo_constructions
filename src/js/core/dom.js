// Вспомогательные функции для построения интерфейса.
(function () {
  'use strict';

  MC.dom = {
    // el('button', 'btn btn-primary', 'Сохранить')
    el(tag, className, text) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    },

    button(label, className, onClick) {
      const node = MC.dom.el('button', className, label);
      node.type = 'button';
      node.addEventListener('click', onClick);
      return node;
    },

    $(id) {
      return document.getElementById(id);
    },
  };
})();
