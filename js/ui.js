/* Интерфейс страницы: шапка, меню, sticky-бар, отзывы, FAQ, появление секций. */
(function () {
  'use strict';
  var PM = (window.PM = window.PM || {});
  function $(id) { return document.getElementById(id); }

  /* ---------- Шапка ---------- */
  function initHeader() {
    var header = $('site-header');
    var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------- Мобильное меню ---------- */
  function initMenu() {
    var menu = $('mobile-menu');
    var openBtn = $('menu-open');
    var closeBtn = $('menu-close');
    var isOpen = false;

    function open() {
      isOpen = true;
      menu.classList.add('is-open');
      document.body.classList.add('menu-open');
      openBtn.setAttribute('aria-expanded', 'true');
      PM.lockScroll(true);
      setTimeout(function () { closeBtn.focus(); }, 50);
    }
    function close(restore) {
      if (!isOpen) return;
      isOpen = false;
      menu.classList.remove('is-open');
      document.body.classList.remove('menu-open');
      openBtn.setAttribute('aria-expanded', 'false');
      PM.lockScroll(false);
      if (restore !== false) openBtn.focus();
    }
    openBtn.addEventListener('click', open);
    closeBtn.addEventListener('click', function () { close(); });
    menu.addEventListener('click', function (e) {
      if (e.target.closest('a[href^="#"]')) close(false);
    });
    menu.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      PM.trapFocus(menu, e);
    });
    window.addEventListener('resize', function () { if (isOpen && window.innerWidth >= 1024) close(false); });
  }

  /* ---------- Кнопка корзины и sticky-бар ---------- */
  function initCartUI() {
    var btn = $('cart-open');
    var badge = $('cart-count');
    var bar = $('sticky-bar');
    var lastCount = null;

    function update(evt) {
      var n = PM.cart.count();
      badge.textContent = n > 99 ? '99+' : String(n);
      badge.hidden = n === 0;
      btn.setAttribute('aria-label', 'Кошик, товарів: ' + n);
      bar.classList.toggle('has-items', n > 0);
      $('sticky-count').textContent = PM.itemsWord(n);
      $('sticky-total').textContent = PM.formatPrice(PM.cart.total());
      if (evt && evt.type === 'add' && lastCount !== null) {
        btn.classList.remove('is-bump');
        void btn.offsetWidth;
        btn.classList.add('is-bump');
      }
      lastCount = n;
    }
    PM.cart.onChange(update);
    update();

    btn.addEventListener('click', function () { PM.drawer.open('cart'); });
    $('sticky-open').addEventListener('click', function () { PM.drawer.open('cart'); });
    $('how-order').addEventListener('click', function () {
      if (PM.cart.count()) PM.drawer.open('cart');
      else $('catalog').scrollIntoView({ behavior: PM.reducedMotion() ? 'auto' : 'smooth' });
    });

    // пустая корзина: бар уезжает, пока каталог в зоне видимости
    var catalog = $('catalog');
    if ('IntersectionObserver' in window && catalog) {
      new IntersectionObserver(function (entries) {
        bar.classList.toggle('catalog-visible', entries[0].isIntersecting);
      }, { threshold: 0, rootMargin: '-30% 0px -30% 0px' }).observe(catalog);
    }
  }

  /* ---------- Hero: три флакона ----------
     Обёртки: .hero__bottle (появление) > .hero__float (парение) > .hero__spin (поворот rotateY)
     > SVG + .hero__shine (блик по стеклу, двигается синхронно с поворотом). Вся анимация — CSS. */
  function heroBottle(mod, opts) {
    return '<div class="hero__bottle hero__bottle--' + mod + '"><div class="hero__float"><div class="hero__spin">' +
      PM.bottleSVG(opts) +
      '<span class="hero__shine hero__shine--s' + opts.shape + '"><span></span></span>' +
      '</div></div></div>';
  }
  function initHeroArt() {
    var art = $('hero-art');
    if (!art) return;
    art.innerHTML =
      '<div class="hero__glow"></div>' +
      heroBottle('a', { brand: 'Parfum', gender: 'female', shape: 0 }) +
      heroBottle('b', { brand: 'Maniac', gender: 'unisex', shape: 1 }) +
      heroBottle('c', { brand: 'Niche', gender: 'male', shape: 2 });
  }

  /* ---------- Отзывы: точки и «Читать полностью» ---------- */
  function initReviews() {
    var lane = $('reviews-lane');
    var dotsHost = $('reviews-dots');
    if (!lane) return;
    var cards = Array.prototype.slice.call(lane.querySelectorAll('.review'));
    dotsHost.innerHTML = cards.map(function () { return '<span class="dot"></span>'; }).join('');
    var dots = Array.prototype.slice.call(dotsHost.children);

    function updateDots() {
      var center = lane.scrollLeft + lane.clientWidth / 2;
      var best = 0, bestDist = Infinity;
      cards.forEach(function (c, i) {
        var mid = c.offsetLeft - lane.offsetLeft + c.offsetWidth / 2;
        var d = Math.abs(mid - center);
        if (d < bestDist) { bestDist = d; best = i; }
      });
      if (lane.scrollLeft <= 2) best = 0;
      if (lane.scrollLeft + lane.clientWidth >= lane.scrollWidth - 2) best = cards.length - 1;
      dots.forEach(function (d, i) { d.classList.toggle('is-active', i === best); });
    }
    lane.addEventListener('scroll', function () { window.requestAnimationFrame(updateDots); }, { passive: true });

    function checkClamp() {
      cards.forEach(function (c) {
        var text = c.querySelector('.review__text');
        var more = c.querySelector('.review__more');
        if (c.classList.contains('is-expanded')) return;
        more.hidden = text.scrollHeight <= text.clientHeight + 2;
      });
      updateDots();
    }
    lane.addEventListener('click', function (e) {
      var more = e.target.closest('.review__more');
      if (!more) return;
      var card = more.closest('.review');
      card.classList.add('is-expanded');
      more.hidden = true;
    });
    window.addEventListener('resize', checkClamp);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(checkClamp);
    checkClamp();
  }

  /* ---------- FAQ: открыт только один пункт (на случай браузеров без details[name]) ---------- */
  function initFaq() {
    var list = $('faq-list');
    if (!list) return;
    var items = Array.prototype.slice.call(list.querySelectorAll('details'));
    items.forEach(function (d) {
      d.addEventListener('toggle', function () {
        if (!d.open) return;
        items.forEach(function (o) { if (o !== d && o.open) o.open = false; });
      });
    });
  }

  /* ---------- Появление секций ---------- */
  function initReveal() {
    var els = document.querySelectorAll('.reveal');
    if (PM.reducedMotion() || !('IntersectionObserver' in window)) {
      Array.prototype.forEach.call(els, function (el) { el.classList.add('is-visible'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-visible'); io.unobserve(en.target); }
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -5% 0px' });
    document.documentElement.classList.add('reveal-on');
    Array.prototype.forEach.call(els, function (el) { io.observe(el); });
  }

  PM.ui = {
    init: function () {
      initHeader();
      initMenu();
      initHeroArt();
      initCartUI();
      initReviews();
      initFaq();
      initReveal();
      document.documentElement.classList.add('is-ready');
    }
  };
})();
