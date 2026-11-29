/* Drawer корзины: список, оформление заказа, экран «готово». */
(function () {
  'use strict';
  var PM = (window.PM = window.PM || {});
  var FORM_KEY = 'pm_checkout_v1';
  var STEPS = ['cart', 'checkout', 'done'];
  var TITLES = { cart: 'Кошик', checkout: 'Оформлення', done: 'Замовлення' };

  var els = {};
  var step = 'cart';
  var isOpen = false;
  var returnFocus = null;
  var orderText = '';

  function $(id) { return document.getElementById(id); }
  function fld(k) { return els.form.elements[k]; }

  /* ---------- Открытие / закрытие ---------- */
  function open(toStep) {
    if (!isOpen) {
      returnFocus = document.activeElement;
      isOpen = true;
      els.root.classList.add('is-open');
      document.body.classList.add('drawer-open');
      PM.lockScroll(true);
    }
    go(toStep || (step === 'done' ? 'done' : 'cart'), true);
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    els.root.classList.remove('is-open');
    document.body.classList.remove('drawer-open');
    PM.lockScroll(false);
    if (step === 'done') finishOrder();
    var target = returnFocus && document.contains(returnFocus) && returnFocus.offsetParent !== null ? returnFocus : $('cart-open');
    if (target && target.focus) target.focus({ preventScroll: true });
  }

  function go(next, focus) {
    if (next === 'checkout' && PM.cart.count() === 0) next = 'cart';
    step = next;
    var idx = STEPS.indexOf(next);
    els.track.style.transform = 'translateX(' + (-100 * idx) + '%)';
    els.steps.forEach(function (s) {
      var on = s.getAttribute('data-step') === next;
      if (on) s.removeAttribute('inert'); else s.setAttribute('inert', '');
      s.setAttribute('aria-hidden', on ? 'false' : 'true');
    });
    els.back.hidden = next !== 'checkout';
    els.titleText.textContent = TITLES[next];
    els.count.textContent = next === 'cart' && PM.cart.count() ? '(' + PM.cart.count() + ')' : '';
    if (next === 'checkout') renderSummary();
    if (focus) {
      setTimeout(function () {
        var target = next === 'checkout' ? $('f-name') : next === 'done' ? $('done-title') : els.panel.querySelector('[data-drawer-close]');
        if (target) target.focus({ preventScroll: true });
      }, 60);
    }
  }

  /* ---------- Корзина ---------- */
  function thumbHTML(p) {
    return '<span class="cart-line__thumb ph--' + PM.genderKey(p.gender) + '">' +
      PM.bottleSVG({ brand: p.brand || p.name, gender: p.gender, shape: PM.hash(p.id) % 3, label: false }) + '</span>';
  }

  function renderCart() {
    var lines = PM.cart.lines();
    var count = PM.cart.count();
    els.list.innerHTML = lines.map(function (l) {
      var p = l.product, v = l.variant;
      var atMin = l.qty <= 1;
      var atMax = l.qty >= PM.cart.MAX_QTY;
      var title = (p.brand ? p.brand + ' ' : '') + p.name;
      return '<li class="cart-line" data-id="' + PM.esc(l.id) + '" data-v="' + PM.esc(l.v) + '">' +
        thumbHTML(p) +
        '<div class="cart-line__info">' +
        '<p class="cart-line__brand">' + PM.esc(p.brand) + '</p>' +
        '<p class="cart-line__name">' + PM.esc(p.name) + '</p>' +
        '<p class="cart-line__vol">' + PM.esc(PM.capitalize(PM.typeLabel(v.type)) + ' ' + (v.unit || v.volume_ml + ' мл')) + ' · ' + PM.formatPrice(v.price) + '</p>' +
        '<div class="stepper" role="group" aria-label="Кількість: ' + PM.esc(title) + '">' +
        '<button type="button" class="stepper__btn" data-act="dec" aria-label="' + (atMin ? 'Видалити з кошика' : 'Зменшити кількість') + '">' +
        '<svg class="icon" aria-hidden="true"><use href="#' + (atMin ? 'i-trash' : 'i-minus') + '"/></svg></button>' +
        '<span class="stepper__val" aria-live="polite">' + l.qty + '</span>' +
        '<button type="button" class="stepper__btn" data-act="inc" aria-label="Збільшити кількість"' + (atMax ? ' disabled' : '') + '>' +
        '<svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg></button>' +
        '</div></div>' +
        '<div class="cart-line__side">' +
        '<p class="cart-line__sum">' + PM.formatPrice(l.sum) + '</p>' +
        '<button type="button" class="cart-line__remove" data-act="remove">Видалити</button>' +
        '</div></li>';
    }).join('');
    els.empty.hidden = lines.length > 0;
    els.list.hidden = lines.length === 0;
    els.foot.hidden = lines.length === 0;
    els.total.textContent = PM.formatPrice(PM.cart.total());
    if (step === 'cart') els.count.textContent = count ? '(' + count + ')' : '';
    if (step === 'checkout') {
      if (!count) go('cart');
      else renderSummary();
    }
  }

  function renderSummary() {
    var lines = PM.cart.lines();
    $('summary-text').textContent = PM.itemsWord(PM.cart.count()) + ' · ' + PM.formatPrice(PM.cart.total());
    $('summary-list').innerHTML = lines.map(function (l) {
      return '<li><span>' + PM.esc(l.product.brand + ' ' + l.product.name) + ', ' + PM.esc(l.variant.unit || l.variant.volume_ml + ' мл') +
        ' × ' + l.qty + '</span><strong>' + PM.formatPrice(l.sum) + '</strong></li>';
    }).join('');
  }

  /* ---------- Форма ---------- */
  function formatPhone(value) {
    var d = String(value).replace(/\D/g, '');
    if (!d) return '';
    if (d.indexOf('380') === 0) { /* ok */ }
    else if (d.indexOf('80') === 0) d = '3' + d;
    else if (d.indexOf('0') === 0) d = '38' + d;
    else d = '380' + d;
    // после «+380» люди часто набирают номер в национальном формате (067…): ноль после 380 лишний
    if (d.indexOf('3800') === 0) d = '380' + d.slice(4);
    d = d.slice(0, 12);
    var out = '+380';
    var rest = d.slice(3);
    if (rest.length) out += ' ' + rest.slice(0, 2);
    if (rest.length > 2) out += ' ' + rest.slice(2, 5);
    if (rest.length > 5) out += ' ' + rest.slice(5, 7);
    if (rest.length > 7) out += ' ' + rest.slice(7, 9);
    return out;
  }

  var validators = {
    name: function (v) { return v.trim().length >= 2 ? '' : 'Вкажіть ім\'я'; },
    phone: function (v) { return v.replace(/\D/g, '').length === 12 ? '' : 'Вкажіть телефон у форматі +380 67 123 45 67'; },
    city: function (v) { return v.trim().length >= 2 ? '' : 'Вкажіть місто'; },
    branch: function (v) { return v.trim().length >= 1 ? '' : 'Вкажіть відділення або поштомат'; }
  };

  function validateField(input) {
    var fn = validators[input.name];
    if (!fn) return true;
    var msg = fn(input.value);
    var err = $(input.id + '-err');
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    input.closest('.field').classList.toggle('has-error', !!msg);
    if (err) { err.textContent = msg; err.hidden = !msg; }
    return !msg;
  }

  function formData() {
    var f = els.form;
    var contact = f.querySelector('input[name="contact"]:checked');
    return {
      name: fld('name').value.trim(),
      phone: fld('phone').value.trim(),
      city: fld('city').value.trim(),
      branch: fld('branch').value.trim(),
      contact: contact ? contact.value : 'Telegram',
      comment: fld('comment').value.trim()
    };
  }

  function buildOrderText(d) {
    var lines = PM.cart.lines();
    var out = [];
    out.push('Вітаю! Хочу оформити замовлення з сайту Parfum Maniac:');
    out.push('');
    lines.forEach(function (l, i) {
      var v = l.variant;
      out.push((i + 1) + '. ' + l.product.brand + ' — ' + l.product.name + ', ' + (v.type ? PM.typeLabel(v.type) + ' ' : '') + (v.unit || v.volume_ml + ' мл') +
        ' × ' + l.qty + ' = ' + PM.formatPrice(l.sum));
    });
    out.push('');
    out.push('Разом: ' + PM.formatPrice(PM.cart.total()) + ' (без доставки)');
    out.push('');
    out.push('Ім\'я: ' + d.name);
    out.push('Телефон: ' + d.phone);
    out.push('Місто: ' + d.city);
    out.push('Відділення НП: ' + d.branch);
    out.push('Зв\'язатися: ' + d.contact);
    if (d.comment) out.push('Коментар: ' + d.comment);
    return out.join('\n').replace(/ /g, ' ');
  }

  function showCopyResult(ok) {
    els.hint.classList.toggle('is-error', !ok);
    els.hint.textContent = ok
      ? 'Текст замовлення скопійовано — вставте його в чат'
      : 'Не вдалося скопіювати автоматично — виділіть текст замовлення нижче й скопіюйте його';
  }

  function onSubmit(e) {
    e.preventDefault();
    var inputs = ['f-name', 'f-phone', 'f-city', 'f-branch'].map($);
    var firstBad = null;
    inputs.forEach(function (i) { if (!validateField(i) && !firstBad) firstBad = i; });
    if (firstBad) { firstBad.focus(); return; }
    if (!PM.cart.count()) { go('cart', true); return; }

    var d = formData();
    PM.store.set(FORM_KEY, { name: d.name, phone: d.phone, city: d.city, branch: d.branch, contact: d.contact });
    orderText = buildOrderText(d);
    els.orderText.value = orderText;

    var btn = els.submit;
    btn.setAttribute('aria-busy', 'true');
    btn.disabled = true;
    PM.copyText(orderText).then(function (ok) {
      btn.removeAttribute('aria-busy');
      btn.disabled = false;
      showCopyResult(ok);
      go('done', true);
    });
  }

  /** Корзина очищается только после экрана «готово» */
  function finishOrder() {
    if (step !== 'done') return;
    PM.cart.clear();
    fld('comment').value = '';
    step = 'cart';
    go('cart');
  }

  function restoreForm() {
    var saved = PM.store.get(FORM_KEY, null);
    if (!saved || typeof saved !== 'object') return;
    ['name', 'phone', 'city', 'branch'].forEach(function (k) {
      if (typeof saved[k] === 'string') fld(k).value = saved[k];
    });
    if (typeof saved.contact === 'string') {
      // форма раньше сохраняла русское «Звонок»
      var c = /^(звон|дзвін)/i.test(saved.contact) ? 'Дзвінок' : saved.contact;
      var r = els.form.querySelector('input[name="contact"][value="' + c.replace(/"/g, '') + '"]');
      if (r) r.checked = true;
    }
  }

  PM.drawer = { open: open, close: close, isOpen: function () { return isOpen; } };

  PM.checkout = {
    init: function () {
      els.root = $('cart-drawer');
      els.panel = els.root.querySelector('.drawer__panel');
      els.track = $('drawer-track');
      els.steps = Array.prototype.slice.call(els.root.querySelectorAll('.drawer__step'));
      els.back = $('drawer-back');
      els.titleText = $('drawer-title-text');
      els.count = $('drawer-count');
      els.list = $('cart-list');
      els.empty = $('cart-empty');
      els.foot = $('cart-foot');
      els.total = $('cart-total');
      els.form = $('checkout-form');
      els.submit = $('checkout-submit');
      els.hint = $('copy-hint');
      els.orderText = $('order-text');

      go('cart');
      renderCart();
      restoreForm();
      PM.cart.onChange(renderCart);

      els.root.addEventListener('click', function (e) {
        if (e.target.closest('[data-drawer-close]')) close();
      });
      els.root.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); close(); return; }
        PM.trapFocus(els.panel, e);
      });
      els.back.addEventListener('click', function () { go('cart', true); });
      $('to-checkout').addEventListener('click', function () { go('checkout', true); });
      $('cart-to-catalog').addEventListener('click', function () {
        close();
        var c = $('catalog');
        if (c) c.scrollIntoView({ behavior: PM.reducedMotion() ? 'auto' : 'smooth' });
      });

      els.list.addEventListener('click', function (e) {
        var b = e.target.closest('[data-act]');
        if (!b) return;
        var li = b.closest('.cart-line');
        var id = li.getAttribute('data-id'), v = li.getAttribute('data-v');
        var line = PM.cart.lines().filter(function (l) { return l.id === id && l.v === v; })[0];
        if (!line) return;
        var act = b.getAttribute('data-act');
        var removing = act === 'remove' || (act === 'dec' && line.qty <= 1);
        PM.cart.setQty(id, v, act === 'inc' ? line.qty + 1 : removing ? 0 : line.qty - 1);
        // вернуть фокус на ту же кнопку после перерисовки
        var sel = '.cart-line[data-id="' + id + '"][data-v="' + v + '"] [data-act="' + act + '"]';
        var again = removing ? null : els.list.querySelector(sel);
        if (again) again.focus();
        else { var f = els.list.querySelector('[data-act]') || $('cart-to-catalog'); if (f) f.focus(); }
      });

      var phone = fld('phone');
      phone.addEventListener('focus', function () { if (!phone.value) phone.value = '+380 '; });
      phone.addEventListener('input', function () {
        var atEnd = phone.selectionStart === phone.value.length;
        var formatted = formatPhone(phone.value);
        if (formatted !== phone.value) {
          phone.value = formatted;
          if (atEnd) phone.setSelectionRange(formatted.length, formatted.length);
        }
      });
      ['f-name', 'f-phone', 'f-city', 'f-branch'].forEach(function (id) {
        var input = $(id);
        input.addEventListener('blur', function () {
          if (id === 'f-phone' && input.value.replace(/\D/g, '') === '380') input.value = '';
          if (input.value || input.getAttribute('aria-invalid') === 'true') validateField(input);
        });
        input.addEventListener('input', function () {
          if (input.getAttribute('aria-invalid') === 'true' && validators[input.name](input.value) === '') validateField(input);
        });
      });
      els.form.addEventListener('submit', onSubmit);

      $('copy-again').addEventListener('click', function () {
        PM.copyText(orderText).then(function (ok) {
          showCopyResult(ok);
          if (ok) PM.toast('Текст замовлення скопійовано — вставте його в чат');
          else { els.orderText.focus(); els.orderText.select(); }
        });
      });
      $('done-back').addEventListener('click', function () { close(); });
    }
  };
})();
