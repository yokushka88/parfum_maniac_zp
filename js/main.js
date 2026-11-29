/* Точка входа. */
(function () {
  'use strict';
  var PM = window.PM;
  function start() {
    PM.checkout.init();
    PM.ui.init();
    PM.catalog.init();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
