// Таблица материалов: деталировка типа и итоги по материалам (003-rack-materials.md, M1, M4; 004-ui.md, L5).
(function () {
  'use strict';

  const el = MC.dom.el;

  let body;
  let foot;

  // Длина в мм: без лишних нулей (1800, 1000.5).
  function formatLength(mm) {
    return Number.isInteger(mm) ? String(mm) : String(Number(mm.toFixed(2)));
  }

  // Длина, площадь и масса: строго два знака после точки (002, MA4).
  function formatAmount(value) {
    return value.toFixed(2);
  }

  function cell(text, className) {
    return el('td', className, text);
  }

  function totalRow(label, amount, mass, className) {
    const row = el('tr', className);
    const name = cell(label);
    name.colSpan = 4;
    row.append(name, cell(amount, 'num'), cell(mass, 'num'));
    return row;
  }

  // detailing — результат detailing() типа (TC5) или null, когда модели ещё нет.
  function render(detailing) {
    body.replaceChildren();
    foot.replaceChildren();

    if (!detailing) {
      const row = el('tr');
      const empty = cell('Нет данных', 'materials-empty');
      empty.colSpan = 6;
      row.appendChild(empty);
      body.appendChild(row);
      return;
    }

    const groups = new Map(); // материал → итог
    for (const item of detailing.rows) {
      // Значения строки приводятся к числу явно: строки приходят от типа конструкции (TC5),
      // а сложение со строкой («+=») молча склеило бы итог вместо суммы.
      const lengthMm = Number(item.lengthMm);
      const amount = Number(item.amount);
      const mass = Number(item.mass);
      const row = el('tr');
      row.append(
        cell(item.name),
        cell(item.material),
        cell(item.lengthMm !== null && item.lengthMm !== undefined ? formatLength(lengthMm) : item.sizeMm.map(Number).join('×'), 'num'),
        cell(String(Number(item.count)), 'num'),
        cell(`${formatAmount(amount)} ${item.unit}`, 'num'),
        cell(formatAmount(mass), 'num')
      );
      body.appendChild(row);

      const group = groups.get(item.material) || { material: item.material, amount: 0, unit: item.unit, mass: 0 };
      group.amount += amount;
      group.mass += mass;
      groups.set(item.material, group);
    }

    // Итоги считаются от точных значений и округляются отдельно от строк (003-rack-materials.md, M6).
    let total = 0;
    for (const group of groups.values()) {
      total += group.mass;
      foot.appendChild(totalRow(`Итого ${group.material}`, `${formatAmount(group.amount)} ${group.unit}`, formatAmount(group.mass)));
    }
    foot.appendChild(totalRow('Общая масса конструкции', '', formatAmount(total), 'grand'));
  }

  function init(rows, totals) {
    body = rows;
    foot = totals;
  }

  MC.table = { init, render };
})();
