import assert from 'node:assert/strict';
import test from 'node:test';
import { createWallpaperPreloader, normalizeWallpaperEffects, wallpaperMimeType } from '../src/wallpaper-cache.js';

test('预解码与实际切换复用同一张图片，并限制缓存数量', async () => {
  const images = [];
  const preloader = createWallpaperPreloader(() => {
    const image = { decode: async () => {} };
    images.push(image);
    return image;
  });
  const next = preloader.prepare('next', 'low');
  assert.equal(images[0].fetchPriority, 'low');
  assert.equal(preloader.prepare('next'), next);
  assert.equal(images[0].fetchPriority, 'high');
  await preloader.prepare('other');
  await preloader.prepare('third');
  assert.equal(preloader.prepare('next'), next);
  await preloader.prepare('fourth');
  assert.equal(preloader.prepare('next'), next);
  await preloader.prepare('other');
  assert.equal(images.length, 5);
});

test('预解码失败后可重试，删除壁纸会释放缓存引用', async () => {
  let attempts = 0;
  const preloader = createWallpaperPreloader(() => ({
    decode: async () => {
      if (++attempts === 1) throw new Error('无法解码');
    },
  }));
  await assert.rejects(preloader.prepare('wallpaper'));
  const retry = preloader.prepare('wallpaper');
  await retry;
  preloader.forget('wallpaper');
  assert.notEqual(preloader.prepare('wallpaper'), retry);
  assert.equal(attempts, 3);
});

const ascii = (value, prefix = []) => new Blob([Uint8Array.from(prefix), value]);

test('根据文件内容识别常见位图格式', async () => {
  const cases = [
    [new Blob([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)]), 'image/png'],
    [new Blob([Uint8Array.of(255, 216, 255)]), 'image/jpeg'],
    [ascii('GIF89a'), 'image/gif'],
    [ascii('RIFF0000WEBP'), 'image/webp'],
    [ascii('ftypmif1\0\0\0\0avif', [0, 0, 0, 20]), 'image/avif'],
    [ascii('BM'), 'image/bmp'],
  ];
  for (const [file, expected] of cases) assert.equal(await wallpaperMimeType(file), expected);
});

test('拒绝伪装为位图的 SVG、文本和空文件', async () => {
  for (const file of [new Blob(['<svg/>'], { type: 'image/png' }), ascii('RIFF0000WAVE'), new Blob()]) {
    assert.equal(await wallpaperMimeType(file), null);
  }
});

test('未调整的壁纸使用 75% 明暗度和零模糊，已有数值限制在可调范围内', () => {
  assert.deepEqual(normalizeWallpaperEffects(), { brightness: 75, blur: 0 });
  assert.deepEqual(normalizeWallpaperEffects({ brightness: 63.3, blur: 18.8 }), { brightness: 63, blur: 19 });
  assert.deepEqual(normalizeWallpaperEffects({ brightness: -1, blur: 50 }), { brightness: 10, blur: 24 });
  assert.deepEqual(normalizeWallpaperEffects({ brightness: 0, blur: 3 }), { brightness: 10, blur: 3 });
  assert.deepEqual(normalizeWallpaperEffects({ brightness: '80', blur: NaN }), { brightness: 75, blur: 0 });
  assert.deepEqual(normalizeWallpaperEffects({ brightness: 180, blur: -1 }), { brightness: 150, blur: 0 });
});
