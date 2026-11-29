#!/usr/bin/env node
/*
 * Smoke-тест лендинга через Playwright + скриншоты.
 * Запуск: node site/tools/check-site.js
 * Поднимает python3 -m http.server из папки site, проверяет консоль, горизонтальный скролл,
 * фильтры, смену объёма, корзину, оформление заказа, file://, пустой каталог.
 */
'use strict';
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const SITE = path.resolve(__dirname, '..');
const PORT = 8765;
const BASE = 'http://127.0.0.1:' + PORT + '/';
const SHOTS = path.join(SITE, 'reports', 'screens');

let failures = 0;
function check(cond, msg) {
  if (cond) console.log('  ok   ' + msg);
  else { failures++; console.log('  FAIL ' + msg); }
}

function watch(page, label) {
  const errors = [];
  page.on('console', (m) => {
    // «GL Driver Message … GPU stall due to ReadPixels» — служебное предупреждение headless-Chromium при снятии скриншота, не ошибка сайта
    if (m.type() === 'warning' && /GL Driver Message/.test(m.text())) return;
    if (m.type() === 'error' || m.type() === 'warning') errors.push('[' + m.type() + '] ' + m.text());
  });
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
  page.on('requestfailed', (r) => {
    const u = r.url();
    if (u.startsWith(BASE) || u.startsWith('file:')) errors.push('[requestfailed] ' + u);
  });
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(BASE)) errors.push('[http ' + r.status() + '] ' + r.url()); });
  return () => { console.log('  ' + label + ': ошибок/предупреждений в консоли: ' + errors.length); errors.forEach((e) => console.log('     ' + e)); return errors; };
}

async function revealAll(page) {
  await page.evaluate(async () => {
    const h = document.documentElement.scrollHeight;
    for (let y = 0; y < h; y += Math.floor(window.innerHeight * 0.6)) {
      window.scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    await new Promise((r) => setTimeout(r, 300));
  });
  await page.waitForTimeout(700);
  // карта (iframe с loading=lazy) должна успеть загрузиться
  await page.locator('.map iframe').scrollIntoViewIfNeeded();
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(2500);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(300);
}

/*
 * Полностраничный скриншот. Chromium не рисует больше ~16384 физических пикселей за раз,
 * поэтому длинная страница при deviceScaleFactor 2 снимается кусками и склеивается (Pillow).
 * Фиксированные sticky-бар и toast на время снимка скрываются (иначе они «висят» посреди страницы).
 */
async function fullShot(page, file) {
  const css = await page.addStyleTag({ content: '.sticky-bar,.toast-host{display:none!important}' });
  const { w, h } = await page.evaluate(() => ({ w: document.documentElement.clientWidth, h: document.documentElement.scrollHeight }));
  const CHUNK = 3000;
  const parts = [];
  for (let y = 0, i = 0; y < h; y += CHUNK, i++) {
    const part = file.replace(/\.png$/, '.part' + i + '.png');
    await page.screenshot({ path: part, fullPage: true, clip: { x: 0, y, width: w, height: Math.min(CHUNK, h - y) } });
    parts.push(part);
  }
  await css.evaluate((el) => el.remove());
  const py = 'import sys,os\nfrom PIL import Image\nims=[Image.open(p) for p in sys.argv[2:]]\n' +
    'out=Image.new("RGB",(ims[0].width,sum(i.height for i in ims)))\ny=0\nfor i in ims:\n  out.paste(i,(0,y)); y+=i.height\n' +
    'out.save(sys.argv[1], optimize=True)\nfor p in sys.argv[2:]: os.remove(p)\n';
  const r = require('child_process').spawnSync('python3', ['-c', py, file].concat(parts), { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('склейка скриншота: ' + r.stderr);
}

async function overflowX(page) {
  return page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const bad = [];
    document.querySelectorAll('body *').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0) return;
      if ((r.right > w + 1 || r.left < -1) && !el.closest('.chips, .reviews, .drawer, .mobile-menu, .sprite, .hero__art, .cta-box, .skip-link')) {
        bad.push((el.className && el.className.baseVal === undefined ? el.className : el.tagName) + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
      }
    });
    return { scroll: document.documentElement.scrollWidth, client: w, bad: bad.slice(0, 10) };
  });
}

(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: SITE, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 800));
  const browser = await chromium.launch();
  try {
    /* ---------------- Mobile 360 ---------------- */
    console.log('\n[mobile 360]');
    const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE.slice(0, -1) });
    const page = await ctx.newPage();
    const report = watch(page, 'mobile');
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.waitForSelector('.product-card');

    check(await page.isVisible('#demo-bar'), 'демо-плашка видна (demo: true)');
    check((await page.textContent('#demo-bar')).includes('Демо-версія: асортимент, ціни та контакти орієнтовні'), 'текст демо-плашки');
    const html = await page.content();
    check(!/\[DEMO\]|TODO|\+380 00/.test(await page.evaluate(() => document.body.innerText)), 'на странице нет [DEMO], TODO и фиктивного телефона');
    check(!/href="tel:/.test(html), 'нет tel:-ссылок');
    check((await page.getAttribute('html', 'lang')) === 'uk', 'html lang="uk"');
    const ruText = await page.evaluate(() => {
      const t = document.body.innerText + ' ' + Array.from(document.querySelectorAll('[aria-label],[alt],[title],[placeholder]'))
        .map((e) => [e.getAttribute('aria-label'), e.getAttribute('alt'), e.getAttribute('title'), e.getAttribute('placeholder')].join(' ')).join(' ');
      return (t.match(/[^\s]*[ыэъё][^\s]*/gi) || []).slice(0, 10);
    });
    check(ruText.length === 0, 'на странице нет русских букв ы/э/ъ/ё' + (ruText.length ? ': ' + ruText.join(', ') : ''));

    // Hero: флаконы вращаются (transform меняется между кадрами)
    const frame = () => page.$$eval('#hero-art .hero__spin', (els) => els.map((e) => getComputedStyle(e).transform));
    const f1 = await frame();
    await page.waitForTimeout(700);
    const f2 = await frame();
    check(f1.length === 3 && f1.every((t, i) => t !== 'none' && t !== f2[i]), 'hero: 3 флакона, transform меняется между кадрами');
    const shine = await page.$$eval('#hero-art .hero__shine > span', (els) => els.map((e) => getComputedStyle(e).animationName));
    check(shine.length === 3 && shine.every((n) => n === 'hero-shine'), 'hero: блик анимирован');
    check((await page.$$('.product-card')).length === 15, '15 карточек товаров');
    let ov = await overflowX(page);
    check(ov.scroll <= 360, 'нет горизонтального скролла на 360 (scrollWidth=' + ov.scroll + ')');
    if (ov.bad.length) console.log('     вылезают:', ov.bad);

    // Фильтры
    await page.click('#f-gender [data-value="female"]');
    await page.waitForTimeout(450);
    let metas = await page.$$eval('.product-card__meta', (els) => els.map((e) => e.textContent));
    check(metas.length === 4 && metas.every((m) => m.startsWith('Жіночий')), 'фильтр «Жіночі»: ' + metas.length + ' шт.');
    check(await page.isVisible('#f-reset'), 'кнопка «Сбросить» появилась');
    await page.click('#f-cat [data-value="arabic"]');
    await page.waitForTimeout(450);
    metas = await page.$$eval('.product-card__meta', (els) => els.map((e) => e.textContent));
    check(metas.length === 1 && metas[0] === 'Жіночий · Арабська', 'фильтр «Жіночі» + «Арабська»: ' + metas.join('|'));
    check((await page.textContent('#f-count')) === 'Знайдено: 1', 'счётчик «Знайдено: 1»');
    await page.click('#f-gender [data-value="male"]');
    await page.waitForTimeout(450);
    metas = await page.$$eval('.product-card__meta', (els) => els.map((e) => e.textContent));
    check(metas.length === 1 && metas[0] === 'Чоловічий · Арабська', 'фильтр «Чоловічі» + «Арабська»');
    await page.click('#f-cat [data-value="selective"]');
    await page.waitForTimeout(450);
    check(await page.isVisible('#catalog-nothing'), 'пусто после фильтра: показан блок «За цими фільтрами нічого немає»');
    await page.click('#f-reset-2');
    await page.waitForTimeout(450);
    check((await page.$$('.product-card')).length === 15, 'сброс фильтров: снова 15');
    check(!(await page.isVisible('#f-reset')), '«Сбросить» скрыт без активных фильтров');
    // клавиатура в радиогруппе
    await page.focus('#f-gender [data-value="all"]');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(450);
    check((await page.getAttribute('#f-gender [data-value="female"]', 'aria-checked')) === 'true', 'стрелка вправо в фильтре выбирает следующий чип');
    await page.click('#f-gender [data-value="all"]');
    await page.waitForTimeout(450);

    // Смена объёма
    const card = page.locator('.product-card[data-id="dior-sauvage-edp"]');
    check((await card.locator('[data-price]').textContent()).replace(/\s/g, ' ') === '180 грн', 'Sauvage по умолчанию 3 мл = 180 грн');
    await card.locator('.vol', { hasText: '10 мл' }).click();
    check((await card.locator('[data-price]').textContent()).replace(/\s/g, ' ') === '500 грн', 'Sauvage 10 мл = 500 грн');
    await card.locator('.vol', { hasText: '100 мл' }).click();
    check((await card.locator('[data-price]').textContent()).replace(/\s/g, ' ') === '5 200 грн', 'Sauvage флакон 100 мл = 5 200 грн');
    check((await card.locator('[data-type]').textContent()) === 'флакон', 'подпись типа «флакон»');

    // Добавление в корзину
    await card.locator('[data-add]').click();
    check(await card.locator('[data-add]').evaluate((b) => b.classList.contains('is-done')), 'кнопка показывает «У кошику»');
    check((await page.textContent('#cart-count')) === '1', 'счётчик корзины = 1');
    check(await page.isVisible('.toast'), 'toast «Додано» показан');
    const khamrah = page.locator('.product-card[data-id="lattafa-khamrah"]');
    await khamrah.locator('.vol', { hasText: '5 мл' }).click();
    await khamrah.locator('[data-add]').click();
    await khamrah.locator('[data-add]').click();
    check((await page.textContent('#cart-count')) === '3', 'счётчик корзины = 3');
    check(await page.isVisible('#sticky-bar .sticky-bar__full'), 'sticky-бар показывает сумму');
    check((await page.textContent('#sticky-total')).replace(/\s/g, ' ') === '5 380 грн', 'sticky-бар: 5 380 грн');
    await page.waitForTimeout(4200); // toast уходит
    await page.screenshot({ path: path.join(SHOTS, 'mobile-360-catalog.png') });

    // Корзина
    await page.click('#sticky-open');
    await page.waitForTimeout(500);
    check(await page.isVisible('#cart-list'), 'drawer открыт');
    check((await page.$$('.cart-line')).length === 2, 'в корзине 2 строки');
    check((await page.textContent('#cart-total')).replace(/\s/g, ' ') === '5 380 грн', 'итого 5 380 грн');
    ov = await overflowX(page);
    check(ov.scroll <= 360, 'нет горизонтального скролла с открытой корзиной');
    await page.screenshot({ path: path.join(SHOTS, 'mobile-360-cart.png') });
    await page.click('.cart-line[data-id="lattafa-khamrah"] [data-act="inc"]');
    check((await page.textContent('.cart-line[data-id="lattafa-khamrah"] .stepper__val')) === '3', 'степпер +1');
    await page.click('.cart-line[data-id="lattafa-khamrah"] [data-act="dec"]');
    check((await page.textContent('#cart-total')).replace(/\s/g, ' ') === '5 380 грн', 'степпер −1, итого снова 5 380 грн');
    // Esc закрывает, фокус возвращается
    await page.keyboard.press('Escape');
    await page.waitForTimeout(450);
    check(!(await page.evaluate(() => PM.drawer.isOpen())), 'Esc закрывает drawer');
    check(await page.evaluate(() => document.activeElement && document.activeElement.id === 'sticky-open'), 'фокус вернулся на кнопку, открывшую корзину');
    // localStorage
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('pm_cart_v1')));
    check(Array.isArray(stored) && stored.length === 2, 'корзина сохранена в localStorage');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.product-card');
    check((await page.textContent('#cart-count')) === '3', 'корзина пережила перезагрузку');

    // Оформление
    await page.click('#cart-open');
    await page.waitForTimeout(450);
    await page.click('#to-checkout');
    await page.waitForTimeout(450);
    check((await page.textContent('#drawer-title-text')) === 'Оформлення', 'шаг «Оформлення»');
    await page.click('#checkout-submit');
    const errs = await page.$$eval('.field__error:not([hidden])', (e) => e.length);
    check(errs === 4, 'пустая форма: 4 ошибки (' + errs + ')');
    check(await page.evaluate(() => document.activeElement.id === 'f-name'), 'фокус на первом ошибочном поле');
    await page.fill('#f-name', 'Тест Покупатель');
    await page.click('#f-phone');
    await page.keyboard.type('0671234567');
    check((await page.inputValue('#f-phone')) === '+380 67 123 45 67', 'маска телефона: ' + await page.inputValue('#f-phone'));
    await page.fill('#f-city', 'Запоріжжя');
    await page.fill('#f-branch', 'Відділення № 12');
    await page.fill('#f-comment', 'Зателефонуйте перед відправкою');
    await page.screenshot({ path: path.join(SHOTS, 'mobile-360-checkout.png') });
    await page.click('#checkout-submit');
    await page.waitForTimeout(600);
    check((await page.textContent('#copy-hint')).includes('Текст замовлення скопійовано — вставте його в чат'), 'подсказка «Текст замовлення скопійовано — вставте його в чат»');
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    check(clip.includes('Dior — Sauvage Eau de Parfum, флакон 100 мл × 1 = 5 200 грн') && clip.includes('Lattafa — Khamrah, розпив 5 мл × 2 = 180 грн') && clip.includes('Разом: 5 380 грн') && clip.includes('Відділення НП: Відділення № 12') && clip.includes('+380 67 123 45 67'), 'в буфере обмена текст заказа');
    check((await page.getAttribute('#done-telegram', 'href')) === 'https://t.me/parfum_maniac_zp', 'ссылка на https://t.me/parfum_maniac_zp');
    check((await page.inputValue('#order-text')) === clip, 'текст заказа показан на экране');
    await page.screenshot({ path: path.join(SHOTS, 'mobile-360-done.png') });
    console.log('     --- текст заказа ---\n' + clip.split('\n').map((l) => '     ' + l).join('\n'));
    await page.click('#done-back');
    await page.waitForTimeout(450);
    check((await page.evaluate(() => PM.cart.count())) === 0, 'после экрана «готово» корзина очищена');
    check(await page.isHidden('#cart-count'), 'счётчик корзины скрыт при 0');

    // Мобильное меню
    await page.click('#menu-open');
    await page.waitForTimeout(500);
    check(await page.isVisible('#mobile-menu .mobile-menu__nav'), 'мобильное меню открывается');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    check((await page.getAttribute('#menu-open', 'aria-expanded')) === 'false', 'Esc закрывает меню');

    // FAQ
    await page.click('#faq-list details:nth-child(1) summary');
    await page.click('#faq-list details:nth-child(2) summary');
    const openCount = await page.$$eval('#faq-list details[open]', (e) => e.length);
    check(openCount === 1, 'FAQ: открыт только один пункт');
    await page.click('#faq-list details:nth-child(2) summary');

    // Скриншот mobile
    await page.evaluate(() => window.scrollTo(0, 0));
    await revealAll(page);
    ov = await overflowX(page);
    check(ov.scroll <= 360, 'финально нет горизонтального скролла на 360');
    await fullShot(page, path.join(SHOTS, 'mobile-360.png'));
    const mErr = report();
    check(mErr.length === 0, 'mobile: консоль чистая');
    await ctx.close();

    /* ---------------- Desktop 1280 ---------------- */
    console.log('\n[desktop 1280]');
    const dctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    const dpage = await dctx.newPage();
    const dreport = watch(dpage, 'desktop');
    await dpage.goto(BASE, { waitUntil: 'networkidle' });
    await dpage.waitForSelector('.product-card');
    check(!(await dpage.isVisible('#sticky-bar')), 'sticky-бар скрыт на desktop');
    check(await dpage.isVisible('.site-nav'), 'навигация видна на desktop');
    // добавить и открыть корзину с клавиатуры
    await dpage.locator('.product-card[data-id="creed-aventus"] .vol', { hasText: '5 мл' }).click();
    await dpage.locator('.product-card[data-id="creed-aventus"] [data-add]').click();
    await dpage.focus('#cart-open');
    await dpage.keyboard.press('Enter');
    await dpage.waitForTimeout(500);
    check((await dpage.textContent('#cart-total')).replace(/\s/g, ' ') === '520 грн', 'desktop: корзина 520 грн');
    // ловушка фокуса
    for (let i = 0; i < 12; i++) await dpage.keyboard.press('Tab');
    check(await dpage.evaluate(() => document.querySelector('.drawer__panel').contains(document.activeElement)), 'фокус удерживается в drawer');
    await dpage.screenshot({ path: path.join(SHOTS, 'desktop-1280-cart.png') });
    await dpage.keyboard.press('Escape');
    await dpage.waitForTimeout(450);
    await dpage.evaluate(() => PM.cart.clear());
    await revealAll(dpage);
    await fullShot(dpage, path.join(SHOTS, 'desktop-1280.png'));
    const dErr = dreport();
    check(dErr.length === 0, 'desktop: консоль чистая');
    await dctx.close();

    /* ---------------- file:// ---------------- */
    console.log('\n[file://]');
    const fctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const fpage = await fctx.newPage();
    const freport = watch(fpage, 'file://');
    await fpage.goto('file://' + path.join(SITE, 'index.html'));
    await fpage.waitForSelector('.product-card');
    check((await fpage.$$('.product-card')).length === 15, 'file://: 15 карточек из встроенной копии');
    check(await fpage.isVisible('#demo-bar'), 'file://: демо-плашка');
    await fpage.waitForTimeout(500);
    const fErr = freport();
    check(fErr.length === 0, 'file://: консоль чистая');
    await fctx.close();

    /* ---------------- prefers-reduced-motion ---------------- */
    console.log('\n[reduced motion]');
    const rctx = await browser.newContext({ viewport: { width: 360, height: 780 }, reducedMotion: 'reduce' });
    const rpage = await rctx.newPage();
    const rreport = watch(rpage, 'reduced');
    await rpage.goto(BASE, { waitUntil: 'networkidle' });
    await rpage.waitForSelector('#hero-art .hero__spin');
    const rm = await rpage.$$eval('#hero-art .hero__spin', (els) => els.map((e) => getComputedStyle(e).animationName + '|' + getComputedStyle(e).transform));
    check(rm.length === 3 && rm.every((x) => x === 'none|none'), 'reduced motion: флаконы не вращаются');
    check(rreport().length === 0, 'reduced: консоль чистая');
    await rctx.close();

    /* ---------------- Старые (русские) значения в prices.json ---------------- */
    console.log('\n[русские значения в данных]');
    const legacy = JSON.parse(require('fs').readFileSync(path.join(SITE, 'content', 'prices.json'), 'utf8'));
    const RU = { 'жіночий': 'женский', 'чоловічий': 'мужской', 'унісекс': 'унисекс', 'нішева': 'нишевая', 'селективна': 'селективная', 'арабська': 'арабская', 'розпив': 'распив' };
    legacy.items.forEach((p) => {
      p.gender = RU[p.gender] || p.gender;
      p.category = RU[p.category] || p.category;
      p.variants.forEach((v) => { v.type = RU[v.type] || v.type; });
    });
    const lctx = await browser.newContext({ viewport: { width: 360, height: 780 } });
    const lpage = await lctx.newPage();
    const lreport = watch(lpage, 'legacy');
    await lpage.route('**/content/prices.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(legacy) }));
    // старая корзина с русским ключом варианта должна мигрировать
    await lpage.addInitScript(() => { try { localStorage.setItem('pm_cart_v1', JSON.stringify([{ id: 'lattafa-khamrah', v: 'распив-5', qty: 2 }])); } catch (e) {} });
    await lpage.goto(BASE, { waitUntil: 'networkidle' });
    await lpage.waitForSelector('.product-card');
    check((await lpage.$$eval('#f-gender .chip', (e) => e.map((x) => x.textContent))).join('|') === 'Усі|Жіночі|Чоловічі|Унісекс', 'русские gender -> украинские чипы');
    await lpage.click('#f-gender [data-value="female"]');
    await lpage.click('#f-cat [data-value="arabic"]');
    await lpage.waitForTimeout(450);
    const lm = await lpage.$$eval('.product-card__meta', (els) => els.map((e) => e.textContent));
    check(lm.length === 1 && lm[0] === 'Жіночий · Арабська', 'русские значения: фильтр и подписи по-украински: ' + lm.join('|'));
    check(await lpage.$eval('.product-card', (c) => c.classList.contains('is-decant') && c.querySelector('[data-type]').textContent === 'розпив'), 'русское «распив» распознано как розпив');
    check((await lpage.textContent('#cart-count')) === '2', 'старая корзина («распив-5») мигрировала');
    check(lreport().length === 0, 'legacy: консоль чистая');
    await lctx.close();

    /* ---------------- Пустой каталог ---------------- */
    console.log('\n[пустой prices.json]');
    const ectx = await browser.newContext({ viewport: { width: 360, height: 780 } });
    const epage = await ectx.newPage();
    const ereport = watch(epage, 'empty');
    await epage.route('**/content/prices.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ demo: false, items: [] }) }));
    await epage.goto(BASE, { waitUntil: 'networkidle' });
    await epage.waitForSelector('#catalog-placeholder:not([hidden])');
    check(await epage.isVisible('#catalog-placeholder'), 'пустой каталог: плашка «Каталог оновлюється»');
    check(!(await epage.isVisible('#filters')), 'пустой каталог: фильтры скрыты');
    check(!(await epage.isVisible('#demo-bar')), 'demo: false — плашки нет');
    await epage.locator('#catalog').scrollIntoViewIfNeeded();
    await epage.waitForTimeout(600);
    await epage.screenshot({ path: path.join(SHOTS, 'mobile-360-empty-catalog.png') });
    check(ereport().length === 0, 'empty: консоль чистая');
    await ectx.close();
  } finally {
    await browser.close();
    server.kill();
  }
  console.log('\n' + (failures ? 'ПРОВАЛЕНО проверок: ' + failures : 'Все проверки пройдены'));
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
