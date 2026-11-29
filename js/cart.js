/* Модель корзины: хранится в localStorage (через PM.store с try/catch). */
(function () {
  'use strict';
  var PM = (window.PM = window.PM || {});
  var KEY = 'pm_cart_v1';
  var MAX_QTY = 20;

  var items = sanitize(PM.store.get(KEY, []));
  var listeners = [];
  var products = null; // id -> product, появится после загрузки каталога

  function sanitize(arr) {
    if (!Array.isArray(arr)) return [];
    return arr.filter(function (x) {
      return x && typeof x.id === 'string' && typeof x.v === 'string' && x.qty > 0;
    }).map(function (x) {
      return { id: x.id, v: migrateKey(x.v), qty: Math.min(MAX_QTY, Math.floor(x.qty)) };
    });
  }

  /** Ключ варианта строится из нормализованного типа: 'decant-5', 'bottle-100' */
  PM.variantKey = function (variant) {
    return PM.typeKey(variant.type) + '-' + String(variant.volume_ml != null ? variant.volume_ml : variant.unit);
  };
  /** Старые корзины хранили сырой тип («распив-5»): переводим в новый ключ */
  function migrateKey(v) {
    var i = v.lastIndexOf('-');
    return i > 0 ? PM.typeKey(v.slice(0, i)) + v.slice(i) : v;
  }
  PM.variantInStock = function (variant) {
    return !(variant.inStock === false || variant.in_stock === false || variant.available === false);
  };

  function save() { PM.store.set(KEY, items); }
  function emit(evt) { listeners.forEach(function (fn) { fn(evt || {}); }); }
  function find(id, v) {
    for (var i = 0; i < items.length; i++) if (items[i].id === id && items[i].v === v) return items[i];
    return null;
  }
  function resolve(line) {
    var p = products && products[line.id];
    if (!p) return null;
    var variant = null;
    for (var i = 0; i < p.variants.length; i++) if (PM.variantKey(p.variants[i]) === line.v) variant = p.variants[i];
    if (!variant || !PM.variantInStock(variant)) return null;
    return { key: line.id + '|' + line.v, id: line.id, v: line.v, product: p, variant: variant, qty: line.qty, sum: variant.price * line.qty };
  }

  PM.cart = {
    /** Подключить каталог; позиции, которых больше нет в prices.json, удаляются */
    setProducts: function (list) {
      products = {};
      list.forEach(function (p) { products[p.id] = p; });
      var before = items.length;
      items = items.filter(function (l) { return resolve(l) !== null; });
      if (items.length !== before) save();
      emit({ type: 'sync' });
    },
    ready: function () { return products !== null; },
    lines: function () {
      return items.map(resolve).filter(Boolean);
    },
    count: function () {
      return this.lines().reduce(function (s, l) { return s + l.qty; }, 0);
    },
    total: function () {
      return this.lines().reduce(function (s, l) { return s + l.sum; }, 0);
    },
    add: function (id, v) {
      var line = find(id, v);
      if (line) line.qty = Math.min(MAX_QTY, line.qty + 1);
      else items.push({ id: id, v: v, qty: 1 });
      save(); emit({ type: 'add', id: id, v: v });
    },
    setQty: function (id, v, qty) {
      var line = find(id, v);
      if (!line) return;
      if (qty <= 0) items.splice(items.indexOf(line), 1);
      else line.qty = Math.min(MAX_QTY, qty);
      save(); emit({ type: 'qty' });
    },
    remove: function (id, v) { this.setQty(id, v, 0); },
    clear: function () { items = []; save(); emit({ type: 'clear' }); },
    onChange: function (fn) { listeners.push(fn); },
    MAX_QTY: MAX_QTY
  };
})();
