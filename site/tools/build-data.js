#!/usr/bin/env node
/*
 * Генерирует site/js/data.js — встроенную копию site/content/prices.json
 * (для открытия страницы как file://, где fetch недоступен) и список
 * реально существующих фото товаров в site/assets/img/.
 *
 * Запуск из корня репозитория или из любой папки:
 *   node site/tools/build-data.js
 * Перезапускать после каждого изменения prices.json или папки assets/img.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const SITE = path.resolve(__dirname, '..');
const SRC = path.join(SITE, 'content', 'prices.json');
const IMG_DIR = path.join(SITE, 'assets', 'img');
const OUT = path.join(SITE, 'js', 'data.js');

const raw = fs.readFileSync(SRC, 'utf8');
const data = JSON.parse(raw); // упадёт с понятной ошибкой, если JSON битый

if (!data || !Array.isArray(data.items)) {
  throw new Error('prices.json: ожидается объект с массивом items');
}

let images = [];
try {
  images = fs.readdirSync(IMG_DIR)
    .filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f))
    .map((f) => 'assets/img/' + f)
    .sort();
} catch (e) {
  images = [];
}

const banner = '/* СГЕНЕРИРОВАНО site/tools/build-data.js из site/content/prices.json.\n' +
  '   Не редактировать вручную: после правки prices.json запустите\n' +
  '   node site/tools/build-data.js */\n';

const out = banner +
  'window.PM_DATA = ' + JSON.stringify(data) + ';\n' +
  'window.PM_IMAGES = ' + JSON.stringify(images) + ';\n';

fs.writeFileSync(OUT, out);
console.log('data.js: товаров ' + data.items.length + ', фото ' + images.length + ' -> ' + path.relative(process.cwd(), OUT));
