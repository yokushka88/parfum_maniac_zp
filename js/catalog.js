/* Каталог: загрузка prices.json, фильтры, карточки товаров. */
(function () {
  'use strict';
  var PM = (window.PM = window.PM || {});

  var GENDERS = [
    { value: 'женский', label: 'Женские' },
    { value: 'мужской', label: 'Мужские' },
    { value: 'унисекс', label: 'Унисекс' }
  ];

  var state = { gender: 'all', cat: 'all' };
  var products = [];
  var selected = {}; // id -> variantKey
  var els = {};

  /* ---------- Загрузка данных ---------- */
  function embedded() {
    return window.PM_DATA && Array.isArray(window.PM_DATA.items) ? window.PM_DATA : { items: [] };
  }
  function load() {
    // file:// — fetch не работает (и пишет ошибку в консоль), сразу берём встроенную копию
    if (location.protocol === 'file:' || !window.fetch) return Promise.resolve(embedded());
    return fetch('content/prices.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) { if (!d || !Array.isArray(d.items)) throw new Error('bad data'); return d; })
      .catch(function () { return embedded(); });
  }

  function normalize(data) {
    return (data.items || []).filter(function (p) {
      return p && p.id && p.name && Array.isArray(p.variants) && p.variants.length;
    }).map(function (p) {
      var variants = p.variants.filter(function (v) {
        return v && typeof v.price === 'number' && v.price > 0;
      });
      return {
        id: String(p.id),
        brand: p.brand || '',
        name: p.name,
        gender: p.gender || '',
        category: p.category || '',
        notes: Array.isArray(p.notes) ? p.notes : [],
        variants: variants,
        image: p.image || null,
        hit: p.hit === true || (Array.isArray(p.badges) && p.badges.indexOf('hit') >= 0),
        isNew: p['new'] === true || (Array.isArray(p.badges) && p.badges.indexOf('new') >= 0)
      };
    }).filter(function (p) { return p.variants.length > 0; });
  }

  /** Путь к фото относительно site/; используется, только если файл реально есть (см. tools/build-data.js) */
  function imagePath(p) {
    if (!p.image) return null;
    var path = String(p.image).replace(/^\.?\//, '').replace(/^site\//, '');
    var list = window.PM_IMAGES || [];
    return list.indexOf(path) >= 0 ? path : null;
  }

  function defaultVariant(p) {
    var best = null;
    p.variants.forEach(function (v) {
      if (!PM.variantInStock(v)) return;
      if (!best || (v.volume_ml || 0) < (best.volume_ml || 0)) best = v;
    });
    return best;
  }
  function variantByKey(p, key) {
    for (var i = 0; i < p.variants.length; i++) if (PM.variantKey(p.variants[i]) === key) return p.variants[i];
    return null;
  }
  PM.findProduct = function (id) {
    for (var i = 0; i < products.length; i++) if (products[i].id === id) return products[i];
    return null;
  };

  /* ---------- Рендер ---------- */
  function chipHTML(value, label, checked) {
    return '<button type="button" class="chip" role="radio" data-value="' + PM.esc(value) + '" aria-checked="' + (checked ? 'true' : 'false') + '" tabindex="' + (checked ? '0' : '-1') + '">' + PM.esc(label) + '</button>';
  }

  function renderFilters() {
    var genders = GENDERS.filter(function (g) {
      return products.some(function (p) { return p.gender === g.value; });
    });
    var cats = [];
    products.forEach(function (p) { if (p.category && cats.indexOf(p.category) < 0) cats.push(p.category); });

    els.gender.innerHTML = chipHTML('all', 'Все', state.gender === 'all') +
      genders.map(function (g) { return chipHTML(g.value, g.label, state.gender === g.value); }).join('');
    els.cat.innerHTML = chipHTML('all', 'Все', state.cat === 'all') +
      cats.map(function (c) { return chipHTML(c, PM.capitalize(c), state.cat === c); }).join('');

    els.gender.closest('.filter-group').hidden = genders.length < 2;
    els.cat.closest('.filter-group').hidden = cats.length < 2;
  }

  function cardHTML(p, index) {
    var v = variantByKey(p, selected[p.id]) || defaultVariant(p);
    var gk = PM.genderKey(p.gender);
    var img = imagePath(p);
    var title = (p.brand ? p.brand + ' ' : '') + p.name;
    var media = img
      ? '<img src="' + PM.esc(img) + '" alt="' + PM.esc(title) + ', флакон" loading="lazy" width="400" height="500">'
      : PM.bottleSVG({ brand: p.brand || p.name, gender: p.gender, shape: PM.hash(p.id) % 3, decant: true, aria: title });
    var badges = '';
    if (p.hit || p.isNew) {
      badges = '<div class="badges">' +
        (p.hit ? '<span class="badge badge--hit"><svg class="icon" aria-hidden="true"><use href="#i-star"/></svg>Хит</span>' : '') +
        (p.isNew ? '<span class="badge badge--new">Новинка</span>' : '') +
        '</div>';
    }
    var meta = [PM.capitalize(p.gender), PM.capitalize(p.category)].filter(Boolean).join(' · ');
    var notes = p.notes.length ? '<p class="product-card__notes">' + PM.esc(p.notes.join(', ')) + '</p>' : '';

    var volumes;
    if (p.variants.length === 1) {
      volumes = '<p class="product-card__single">' + PM.esc(p.variants[0].unit || (p.variants[0].volume_ml + ' мл')) + '</p>';
    } else {
      volumes = '<div class="volumes" role="radiogroup" aria-label="Объём: ' + PM.esc(title) + '">' +
        p.variants.map(function (x) {
          var key = PM.variantKey(x);
          var on = v && key === PM.variantKey(v);
          var stock = PM.variantInStock(x);
          var label = x.unit || (x.volume_ml + ' мл');
          var aria = PM.capitalize(x.type || '') + ' ' + label + (stock ? '' : ', нет в наличии');
          return '<button type="button" class="vol' + (x.type === 'флакон' ? ' vol--flacon' : '') + '" role="radio" data-v="' + PM.esc(key) + '"' +
            ' aria-checked="' + (on ? 'true' : 'false') + '" tabindex="' + (on ? '0' : '-1') + '"' +
            (stock ? '' : ' aria-disabled="true"') + ' aria-label="' + PM.esc(aria) + '">' + PM.esc(label) + '</button>';
        }).join('') + '</div>';
    }
    var isDecant = v && v.type === 'распив';
    var priceHTML = v
      ? '<span class="price" data-price>' + PM.formatPrice(v.price) + '</span><span class="product-card__type" data-type>' + PM.esc(v.type || '') + '</span>'
      : '<span class="price price--na">Нет в наличии</span>';

    return '<article class="product-card' + (isDecant ? ' is-decant' : '') + '" data-id="' + PM.esc(p.id) + '" style="--i:' + Math.min(index, 8) + '">' +
      '<div class="product-card__media ph--' + gk + '">' + badges + media + '</div>' +
      '<div class="product-card__body">' +
      '<p class="product-card__brand">' + PM.esc(p.brand) + '</p>' +
      '<h3 class="product-card__name">' + PM.esc(p.name) + '</h3>' +
      (meta ? '<p class="product-card__meta">' + PM.esc(meta) + '</p>' : '') +
      notes + volumes +
      '<p class="product-card__price" aria-live="polite">' + priceHTML + '</p>' +
      '<button type="button" class="btn btn--primary btn--cart" data-add' + (v ? '' : ' disabled') + '>' +
      '<span class="btn--cart__idle">В корзину</span><span class="btn--cart__done"><svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>В корзине</span></button>' +
      '</div></article>';
  }

  function filtered() {
    return products.filter(function (p) {
      return (state.gender === 'all' || p.gender === state.gender) && (state.cat === 'all' || p.category === state.cat);
    });
  }

  function renderGrid(animate) {
    var list = filtered();
    els.grid.innerHTML = list.map(cardHTML).join('');
    els.grid.setAttribute('aria-busy', 'false');
    if (animate !== false) els.grid.classList.add('cards-in');
    els.nothing.hidden = list.length > 0;
    els.grid.hidden = list.length === 0;
    els.count.textContent = 'Найдено: ' + list.length;
    var active = state.gender !== 'all' || state.cat !== 'all';
    els.reset.hidden = !active;
    els.grid.querySelectorAll('.volumes').forEach(function (g) {
      PM.radioGroup(g, function (btn) { onVolume(g.closest('.product-card'), btn.getAttribute('data-v')); });
    });
  }

  function swapGrid() {
    if (PM.reducedMotion()) { renderGrid(false); return; }
    var h = els.grid.offsetHeight;
    els.grid.style.minHeight = h ? Math.min(h, window.innerHeight) + 'px' : '';
    els.grid.classList.add('is-fading');
    setTimeout(function () {
      els.grid.classList.remove('cards-in');
      renderGrid(false);
      els.grid.classList.remove('is-fading');
      els.grid.style.minHeight = '';
    }, 200);
  }

  function onVolume(card, key) {
    var p = PM.findProduct(card.getAttribute('data-id'));
    var v = p && variantByKey(p, key);
    if (!v || !PM.variantInStock(v)) return;
    selected[p.id] = key;
    var price = card.querySelector('[data-price]');
    var type = card.querySelector('[data-type]');
    price.classList.remove('is-swapping');
    void price.offsetWidth;
    price.classList.add('is-swapping');
    price.textContent = PM.formatPrice(v.price);
    if (type) type.textContent = v.type || '';
    card.classList.toggle('is-decant', v.type === 'распив');
  }

  function onAdd(btn) {
    var card = btn.closest('.product-card');
    var p = PM.findProduct(card.getAttribute('data-id'));
    if (!p) return;
    var v = variantByKey(p, selected[p.id]) || defaultVariant(p);
    if (!v) return;
    PM.cart.add(p.id, PM.variantKey(v));
    btn.classList.add('is-done');
    clearTimeout(btn._t);
    btn._t = setTimeout(function () { btn.classList.remove('is-done'); }, 1500);
    PM.toast('Добавлено: ' + p.name + ', ' + (v.unit || v.volume_ml + ' мл'), {
      label: 'Корзина', onClick: function () { PM.drawer.open('cart'); }
    });
  }

  function resetFilters() {
    state.gender = 'all'; state.cat = 'all';
    renderFilters();
    swapGrid();
  }

  PM.catalog = {
    init: function () {
      els.grid = document.getElementById('catalog-grid');
      els.filters = document.getElementById('filters');
      els.gender = document.getElementById('f-gender');
      els.cat = document.getElementById('f-cat');
      els.count = document.getElementById('f-count');
      els.reset = document.getElementById('f-reset');
      els.nothing = document.getElementById('catalog-nothing');
      els.placeholder = document.getElementById('catalog-placeholder');

      PM.radioGroup(els.gender, function (btn) { state.gender = btn.getAttribute('data-value'); swapGrid(); });
      PM.radioGroup(els.cat, function (btn) { state.cat = btn.getAttribute('data-value'); swapGrid(); });
      els.reset.addEventListener('click', resetFilters);
      document.getElementById('f-reset-2').addEventListener('click', resetFilters);
      els.grid.addEventListener('click', function (e) {
        var add = e.target.closest('[data-add]');
        if (add && !add.disabled) onAdd(add);
      });

      return load().then(function (data) {
        var demoBar = document.getElementById('demo-bar');
        if (demoBar) demoBar.hidden = !(data && data.demo === true);
        products = normalize(data || {});
        PM.cart.setProducts(products);
        if (!products.length) {
          els.grid.innerHTML = '';
          els.grid.hidden = true;
          els.grid.setAttribute('aria-busy', 'false');
          els.filters.hidden = true;
          els.placeholder.hidden = false;
          return data;
        }
        els.filters.hidden = false;
        renderFilters();
        renderGrid();
        return data;
      });
    }
  };
})();
