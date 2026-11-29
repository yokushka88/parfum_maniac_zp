/* Общие утилиты. Все модули живут в window.PM (без ES-модулей, чтобы сайт открывался и как file://). */
(function () {
  'use strict';
  var PM = (window.PM = window.PM || {});

  var CONTACTS = {
    telegramUser: 'parfum_maniac_zp',
    telegramUrl: 'https://t.me/parfum_maniac_zp',
    instagramUrl: 'https://www.instagram.com/parfum_maniac_zp/'
  };
  PM.contacts = CONTACTS;

  var nf;
  try { nf = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 }); } catch (e) { nf = null; }

  /** 1250 -> «1 250 грн» (неразрывные пробелы) */
  PM.formatPrice = function (n) {
    var num = Math.round(Number(n) || 0);
    var s = nf ? nf.format(num) : String(num).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    s = s.replace(/[\s ]/g, ' ');
    return s + ' грн';
  };

  /** plural(3, ['товар','товари','товарів']) */
  PM.plural = function (n, forms) {
    var a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return forms[2];
    if (b > 1 && b < 5) return forms[1];
    if (b === 1) return forms[0];
    return forms[2];
  };
  PM.itemsWord = function (n) { return n + ' ' + PM.plural(n, ['товар', 'товари', 'товарів']); };

  /* ---------- Нормализация значений из prices.json ----------
     Сравниваем не сырые строки, а ключи: принимаются украинские, русские и английские
     варианты, регистр и лишние пробелы не важны. */
  function low(s) { return String(s == null ? '' : s).trim().toLowerCase().replace(/ё/g, 'е'); }
  PM.norm = low;

  /** «жіночий» / «женский» / female -> 'female'; «чоловічий» / «мужской» / male -> 'male'; иначе 'unisex' */
  PM.genderKey = function (g) {
    g = low(g);
    if (/^(жін|жен|fem|wom)/.test(g)) return 'female';
    if (/^(чол|муж|male|man|men)/.test(g)) return 'male';
    return 'unisex';
  };
  PM.GENDER_LABELS = { female: 'Жіночий', male: 'Чоловічий', unisex: 'Унісекс' };

  /** «розпив» / «распив» / decant -> 'decant'; «флакон» / bottle -> 'bottle'; иначе сама строка */
  PM.typeKey = function (t) {
    t = low(t);
    if (/^(розпив|распив|decant|пробн|відлив|отлив)/.test(t)) return 'decant';
    if (/^(флакон|bottle|full)/.test(t)) return 'bottle';
    return t;
  };
  PM.TYPE_LABELS = { decant: 'розпив', bottle: 'флакон' };
  PM.typeLabel = function (t) { var k = PM.typeKey(t); return PM.TYPE_LABELS[k] || String(t || ''); };

  /** Категории: украинские / русские / английские названия -> ключ; неизвестные — как есть */
  var CATEGORIES = [
    { key: 'luxury', label: 'Люкс', re: /^(люкс|lux)/ },
    { key: 'selective', label: 'Селективна', re: /^(селектив|selective)/ },
    { key: 'niche', label: 'Нішева', re: /^(ніш|ниш|niche)/ },
    { key: 'arabic', label: 'Арабська', re: /^(араб|arab)/ }
  ];
  PM.categoryKey = function (c) {
    c = low(c);
    if (!c) return '';
    for (var i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i].re.test(c)) return CATEGORIES[i].key;
    return c;
  };
  PM.categoryLabel = function (c) {
    var k = PM.categoryKey(c);
    for (var i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i].key === k) return CATEGORIES[i].label;
    return PM.capitalize(String(c || '').trim());
  };

  PM.esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  PM.capitalize = function (s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); };

  PM.hash = function (str) {
    var h = 0; str = String(str);
    for (var i = 0; i < str.length; i++) { h = (h * 31 + str.charCodeAt(i)) | 0; }
    return Math.abs(h);
  };

  /* localStorage — всегда через try/catch (приватный режим, запрет cookies, webview) */
  PM.store = {
    get: function (key, fallback) {
      try {
        var v = window.localStorage.getItem(key);
        return v == null ? fallback : JSON.parse(v);
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { window.localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
    },
    remove: function (key) {
      try { window.localStorage.removeItem(key); } catch (e) { /* ignore */ }
    }
  };

  PM.reducedMotion = function () {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  };

  /* ---------- Блокировка прокрутки body (меню, drawer) ---------- */
  var locks = 0;
  PM.lockScroll = function (on) {
    locks = Math.max(0, locks + (on ? 1 : -1));
    document.documentElement.classList.toggle('is-locked', locks > 0);
  };

  /* ---------- Ловушка фокуса ---------- */
  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
  PM.focusables = function (root) {
    return Array.prototype.filter.call(root.querySelectorAll(FOCUSABLE), function (el) {
      if (el.closest('[inert]') || el.closest('[hidden]')) return false;
      return el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0;
    });
  };
  PM.trapFocus = function (root, e) {
    if (e.key !== 'Tab') return;
    var list = PM.focusables(root);
    if (!list.length) { e.preventDefault(); return; }
    var first = list[0], last = list[list.length - 1];
    if (e.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !root.contains(document.activeElement))) {
      e.preventDefault(); first.focus();
    }
  };

  /* ---------- Радиогруппа из кнопок: стрелки, Home/End, roving tabindex ---------- */
  PM.radioGroup = function (group, onSelect) {
    group.addEventListener('click', function (e) {
      var btn = e.target.closest('[role="radio"]');
      if (!btn || !group.contains(btn) || btn.getAttribute('aria-disabled') === 'true') return;
      PM.radioSelect(group, btn);
      onSelect(btn);
    });
    group.addEventListener('keydown', function (e) {
      var keys = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
      if (keys.indexOf(e.key) < 0) return;
      var radios = Array.prototype.filter.call(group.querySelectorAll('[role="radio"]'), function (r) {
        return r.getAttribute('aria-disabled') !== 'true';
      });
      if (!radios.length) return;
      var i = radios.indexOf(document.activeElement);
      if (e.key === 'Home') i = 0;
      else if (e.key === 'End') i = radios.length - 1;
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') i = (i + 1) % radios.length;
      else i = (i - 1 + radios.length) % radios.length;
      e.preventDefault();
      var next = radios[i];
      PM.radioSelect(group, next);
      next.focus();
      onSelect(next);
    });
  };
  PM.radioSelect = function (group, btn) {
    Array.prototype.forEach.call(group.querySelectorAll('[role="radio"]'), function (r) {
      var on = r === btn;
      r.setAttribute('aria-checked', on ? 'true' : 'false');
      r.tabIndex = on ? 0 : -1;
    });
  };

  /* ---------- Toast ---------- */
  var toastTimer;
  PM.toast = function (text, action) {
    var host = document.getElementById('toast-host');
    if (!host) return;
    host.innerHTML = '';
    var el = document.createElement('div');
    el.className = 'toast';
    var span = document.createElement('span');
    span.textContent = text;
    el.appendChild(span);
    if (action) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-link';
      b.textContent = action.label;
      b.addEventListener('click', function () { hide(); action.onClick(); });
      el.appendChild(b);
    }
    host.appendChild(el);
    // reflow для анимации появления
    void el.offsetWidth;
    el.classList.add('is-shown');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hide, action ? 4000 : 3000);
    function hide() {
      el.classList.remove('is-shown');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 300);
    }
  };

  /* ---------- Буфер обмена: Clipboard API, затем execCommand ---------- */
  PM.copyText = function (text) {
    function legacy() {
      var ok = false;
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '0';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      var active = document.activeElement;
      ta.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      if (active && active.focus) { try { active.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
      return ok;
    }
    try {
      if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacy(); });
      }
    } catch (e) { /* fallthrough */ }
    return Promise.resolve(legacy());
  };
})();
