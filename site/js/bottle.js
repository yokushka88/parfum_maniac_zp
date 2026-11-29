/* SVG-заглушка флакона (design.md, раздел 8). Возвращает строку SVG. */
(function () {
  'use strict';
  var PM = (window.PM = window.PM || {});
  var uidCounter = 0;

  var JUICE = {
    'женский': ['#E8A0A8', '#8A2338'],
    'мужской': ['#C9B48A', '#6B5A3A'],
    'унисекс': ['#E8C27E', '#BE9349']
  };

  PM.genderKey = function (g) {
    g = String(g || '').toLowerCase();
    if (g.indexOf('жен') === 0 || g === 'female') return 'female';
    if (g.indexOf('муж') === 0 || g === 'male') return 'male';
    return 'unisex';
  };

  function juiceFor(gender) {
    var k = PM.genderKey(gender);
    return k === 'female' ? JUICE['женский'] : k === 'male' ? JUICE['мужской'] : JUICE['унисекс'];
  }

  /** Подпись на этикетке: бренд uppercase; длиннее 16 символов — инициалы */
  function labelFor(brand) {
    var b = String(brand || '').trim();
    if (b.length > 16) {
      return b.split(/[\s-]+/).map(function (w) { return w.charAt(0); }).join('').toUpperCase();
    }
    return b.toUpperCase();
  }

  /**
   * opts: { brand, gender, shape: 0|1|2, decant: bool (показать атомайзер), label: bool }
   */
  PM.bottleSVG = function (opts) {
    var u = 'b' + (++uidCounter);
    var j = juiceFor(opts.gender);
    var label = labelFor(opts.brand);
    var fs = label.length > 10 ? 10 : label.length > 7 ? 11.5 : label.length > 5 ? 13 : 15;
    var ls = label.length > 7 ? 1 : 1.5;
    var shape = opts.shape % 3;
    var aria = opts.aria ? ' role="img" aria-label="' + PM.esc(opts.aria) + '"' : ' aria-hidden="true" focusable="false"';

    var defs =
      '<defs>' +
      '<linearGradient id="' + u + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F3EADF" stop-opacity=".22"/><stop offset=".5" stop-color="#F3EADF" stop-opacity=".06"/><stop offset="1" stop-color="#F3EADF" stop-opacity=".14"/></linearGradient>' +
      '<linearGradient id="' + u + 'j" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + j[0] + '" stop-opacity=".6"/><stop offset="1" stop-color="' + j[1] + '" stop-opacity=".42"/></linearGradient>' +
      '<linearGradient id="' + u + 'c" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#BE9349"/><stop offset=".5" stop-color="#E8C27E"/><stop offset="1" stop-color="#9C7536"/></linearGradient>' +
      '<clipPath id="' + u + 'k"><ellipse cx="100" cy="150" rx="60" ry="66"/></clipPath>' +
      '</defs>';

    var body, labelY;
    if (shape === 0) {
      // A: прямоугольный
      body =
        '<rect x="78" y="20" width="44" height="34" rx="4" fill="url(#' + u + 'c)"/>' +
        '<rect x="90" y="54" width="20" height="12" fill="#BE9349" opacity=".8"/>' +
        '<rect x="40" y="66" width="120" height="160" rx="14" fill="url(#' + u + 'g)" stroke="#F3EADF" stroke-opacity=".35" stroke-width="1.5"/>' +
        '<rect x="48" y="104" width="104" height="114" rx="9" fill="url(#' + u + 'j)"/>' +
        '<rect x="52" y="76" width="8" height="132" rx="4" fill="#FFFFFF" opacity=".18"/>' +
        '<rect x="62" y="132" width="76" height="40" rx="2" fill="#14100E" opacity=".55"/>';
      labelY = 157;
    } else if (shape === 1) {
      // B: круглый
      body =
        '<rect x="82" y="22" width="36" height="40" rx="5" fill="url(#' + u + 'c)"/>' +
        '<ellipse cx="100" cy="22" rx="18" ry="4" fill="#E8C27E"/>' +
        '<rect x="91" y="62" width="18" height="16" fill="#BE9349" opacity=".8"/>' +
        '<ellipse cx="100" cy="150" rx="66" ry="72" fill="url(#' + u + 'g)" stroke="#F3EADF" stroke-opacity=".35" stroke-width="1.5"/>' +
        '<rect x="34" y="122" width="132" height="110" fill="url(#' + u + 'j)" clip-path="url(#' + u + 'k)"/>' +
        '<path d="M52 118 Q56 96 74 86" stroke="#FFFFFF" stroke-opacity=".22" stroke-width="7" stroke-linecap="round" fill="none"/>' +
        '<rect x="62" y="134" width="76" height="36" rx="2" fill="#14100E" opacity=".55"/>';
      labelY = 157;
    } else {
      // C: высокий нишевый
      body =
        '<path d="M74 14 L82 6 H118 L126 14 V50 H74 Z" fill="url(#' + u + 'c)"/>' +
        '<path d="M82 6 L74 14 H126 L118 6 Z" fill="#E8C27E" opacity=".7"/>' +
        '<rect x="58" y="50" width="84" height="180" rx="6" fill="url(#' + u + 'g)" stroke="#F3EADF" stroke-opacity=".35" stroke-width="1.5"/>' +
        '<rect x="65" y="92" width="70" height="131" rx="4" fill="url(#' + u + 'j)"/>' +
        '<rect x="66" y="58" width="7" height="160" rx="3.5" fill="#FFFFFF" opacity=".18"/>' +
        '<rect x="62" y="130" width="76" height="40" rx="2" fill="#14100E" opacity=".55"/>';
      labelY = 155;
    }

    var text = opts.label === false ? '' :
      '<text x="100" y="' + labelY + '" text-anchor="middle" font-family="Cormorant Garamond, Georgia, serif" font-size="' + fs + '" font-weight="600" letter-spacing="' + ls + '" fill="#F3EADF">' + PM.esc(label) + '</text>';

    var atomizer = opts.decant == null ? '' :
      '<g class="atomizer" transform="translate(12 0) rotate(-8 168 170)">' +
      '<rect x="158" y="92" width="20" height="12" rx="3" fill="url(#' + u + 'c)"/>' +
      '<rect x="154" y="104" width="28" height="120" rx="14" fill="url(#' + u + 'g)" stroke="#F3EADF" stroke-opacity=".4" stroke-width="1.2"/>' +
      '<rect x="158" y="150" width="20" height="68" rx="10" fill="url(#' + u + 'j)"/>' +
      '</g>';

    return '<svg class="bottle" viewBox="0 0 200 250" xmlns="http://www.w3.org/2000/svg"' + aria + '>' +
      defs + atomizer + '<g class="bottle__main">' + body + text + '</g>' + '</svg>';
  };
})();
