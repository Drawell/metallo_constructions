// Доступ к localStorage с безопасным отказом (002, разд. 9; 001, A1–A2).
// Если хранилище недоступно (запрет в настройках браузера, переполнение), приложение
// продолжает работать — просто ничего не сохраняет.
(function () {
  'use strict';

  let storage = null;
  try {
    const probe = 'mc.probe';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    storage = window.localStorage;
  } catch (error) {
    storage = null;
  }

  MC.store = {
    get available() {
      return storage !== null;
    },

    // Читает JSON по ключу; при любой проблеме возвращает fallback.
    load(key, fallback) {
      if (!storage) return fallback;
      try {
        const text = storage.getItem(key);
        return text === null ? fallback : JSON.parse(text);
      } catch (error) {
        return fallback;
      }
    },

    save(key, value) {
      if (!storage) return false;
      try {
        storage.setItem(key, JSON.stringify(value));
        return true;
      } catch (error) {
        return false;
      }
    },

    remove(key) {
      if (!storage) return;
      try {
        storage.removeItem(key);
      } catch (error) {
        // хранилище недоступно — ничего не делаем
      }
    },
  };
})();
