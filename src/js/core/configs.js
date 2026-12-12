// Сохранённые конфигурации пользователя — список под именами (002, S2).
// Запись: { id, name, doc }, где doc — документ в формате 002, S5.
(function () {
  'use strict';

  const KEY = 'mc.configs.v1';

  const stored = MC.store.load(KEY, []);
  // Повреждённое хранилище не должно ломать приложение: оставляем только целые записи.
  let items = Array.isArray(stored)
    ? stored.filter((item) => item && typeof item.id === 'string' && typeof item.name === 'string' && item.doc && typeof item.doc === 'object')
    : [];

  function persist() {
    MC.store.save(KEY, items);
  }

  MC.savedConfigs = {
    list() {
      return items.slice().sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    },

    get(id) {
      return items.find((item) => item.id === id) || null;
    },

    findByName(name) {
      return items.find((item) => item.name === name) || null;
    },

    create(name, doc) {
      const item = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), name, doc };
      items.push(item);
      persist();
      return item;
    },

    update(id, name, doc) {
      const item = items.find((entry) => entry.id === id);
      if (!item) return null;
      item.name = name;
      item.doc = doc;
      persist();
      return item;
    },

    remove(id) {
      items = items.filter((item) => item.id !== id);
      persist();
    },
  };
})();
