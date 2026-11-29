#!/usr/bin/env node
/* Рендерит apple-touch-icon.png (180×180) и assets/og-image.png (1200×630) через Playwright.
   Запуск: node site/tools/render-images.js */
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const SITE = path.resolve(__dirname, '..');
const FONTS = '<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;1,500;1,600&family=Manrope:wght@500;600&subset=cyrillic&display=block" rel="stylesheet">';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();

  await page.setViewportSize({ width: 180, height: 180 });
  await page.setContent('<html><head>' + FONTS + '</head><body style="margin:0;background:#14100E">' +
    '<div style="width:180px;height:180px;display:flex;align-items:center;justify-content:center;background:radial-gradient(80% 80% at 80% 10%,rgba(138,35,56,.5),transparent 60%),#14100E">' +
    '<span style="font:italic 600 128px/1 \'Cormorant Garamond\',serif;color:#D9AE62;margin-top:-10px">M</span></div></body></html>');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(SITE, 'apple-touch-icon.png') });

  // OG: используем ту же SVG-графику флаконов, что и на сайте
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.goto('file://' + path.join(SITE, 'index.html').replace(/\\/g, '/'));
  const bottles = await page.evaluate(() => [
    PM.bottleSVG({ brand: 'Parfum', gender: 'женский', shape: 0 }),
    PM.bottleSVG({ brand: 'Maniac', gender: 'унисекс', shape: 1 }),
    PM.bottleSVG({ brand: 'Niche', gender: 'мужской', shape: 2 })
  ]);
  await page.setContent('<html><head>' + FONTS + '</head><body style="margin:0">' +
    '<div style="position:relative;width:1200px;height:630px;overflow:hidden;background:radial-gradient(120% 80% at 85% 10%,rgba(138,35,56,.55) 0%,rgba(138,35,56,0) 55%),radial-gradient(90% 70% at 10% 100%,rgba(217,174,98,.18) 0%,rgba(217,174,98,0) 60%),#14100E;font-family:Manrope,sans-serif">' +
    '<div style="position:absolute;left:80px;top:170px;width:620px">' +
    '<div style="font:600 18px/1.4 Manrope,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#D9AE62">Оригинальная парфюмерия · Запорожье</div>' +
    '<div style="margin-top:18px;font:600 104px/1 \'Cormorant Garamond\',serif;color:#F3EADF">Parfum <em style="font-weight:500;color:#D9AE62">Maniac</em></div>' +
    '<div style="margin-top:26px;font:500 28px/1.4 Manrope,sans-serif;color:#BFB0A0">Распив от 3 мл и полные флаконы.<br>Доставка по Украине.</div></div>' +
    '<div style="position:absolute;right:70px;bottom:40px;width:440px;height:520px">' +
    '<div style="position:absolute;left:50%;top:50%;width:380px;height:380px;transform:translate(-50%,-50%);background:radial-gradient(circle,rgba(217,174,98,.25),transparent 70%)"></div>' +
    '<div style="position:absolute;width:36%;left:2%;bottom:4%">' + bottles[0] + '</div>' +
    '<div style="position:absolute;width:46%;left:27%;bottom:0;z-index:2">' + bottles[1] + '</div>' +
    '<div style="position:absolute;width:33%;right:2%;bottom:6%">' + bottles[2] + '</div></div></div></body></html>');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SITE, 'assets', 'og-image.png') });

  await browser.close();
  console.log('ok: apple-touch-icon.png, assets/og-image.png');
})();
