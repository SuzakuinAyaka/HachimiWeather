import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

// 仅浏览器回归测试使用 Playwright，静态站点和 npm test 无需安装依赖。
const { chromium } = createRequire(import.meta.url)('playwright');
const origin = 'http://localhost/HachimiWeather/';
let browser;
before(async () => {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
});
after(() => browser?.close());

function forecast(time, fahrenheit) {
  const start = Date.parse(time.slice(0, 10) + 'T00:00Z');
  const hour = (i) => new Date(start + i * 3600000).toISOString().slice(0, 16);
  const days = Array.from({ length: 8 }, (_, i) => hour(i * 24).slice(0, 10));
  const hours = Array.from({ length: 72 }, (_, i) => hour(i));
  return {
    timezone: 'Asia/Shanghai',
    current: { time, temperature_2m: fahrenheit ? 68 : 20, weather_code: 0 },
    hourly: { time: hours, temperature_2m: hours.map((_, i) => (fahrenheit ? 60 : 10) + i % 24) },
    daily: { time: days, sunrise: days.map((date) => date + 'T07:00'), weather_code: days.map(() => 0) },
  };
}

async function openPage(t, { mobile = false, init, midnight = false } = {}) {
  const page = await browser.newPage({
    viewport: { width: mobile ? 375 : 1280, height: 800 },
    locale: 'zh-CN', timezoneId: 'America/New_York', reducedMotion: 'reduce',
    isMobile: mobile, hasTouch: mobile,
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  page.setDefaultTimeout(4000);
  const state = { time: midnight ? '2026-12-12T23:45' : '2026-12-12T11:00', offline: false, files: [] };
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.href.startsWith(origin)) {
      const path = url.pathname.slice('/HachimiWeather/'.length) || 'index.html';
      if (/^(index\.html|(?:src|assets)\/(?:locales\/)?[\w-]+\.(?:js|css|svg))$/.test(path)) {
        state.files.push(path);
        return route.fulfill({ path });
      }
    }
    if (url.hostname !== 'api.open-meteo.com' || state.offline) return route.abort();
    const fahrenheit = url.searchParams.get('temperature_unit') === 'fahrenheit';
    return route.fulfill({ json: forecast(state.time, fahrenheit), headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await page.clock.install({ time: new Date(midnight ? '2026-12-12T15:55:00Z' : '2026-12-12T03:05:00Z') });
  if (init) await page.addInitScript(init);
  await page.goto(origin);
  await page.locator('#hourly-figure').waitFor();
  return { page, state };
}

test('切换华氏后，曲线极值和读屏文案使用相同单位', async (t) => {
  const { page } = await openPage(t);
  await page.locator('.hero-actions .settings-trigger').click();
  await page.locator('label:has(input[value="fahrenheit"])').click();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('#current-temperature').textContent === '68');
  assert.deepEqual(await page.locator('.chart-point-label').allTextContents(), ['83°F', '60°F']);
  assert.deepEqual(await page.locator('.hourly-extreme-key .visually-hidden').allTextContents(), [' 83°F', ' 60°F']);
});

test('屏保按城市当地时间跨日，同时刷新日期、天气和预报', async (t) => {
  const { page, state } = await openPage(t, { midnight: true });
  await page.locator('#enter-saver').click();
  await page.locator('#clock').waitFor();
  assert.equal(await page.locator('#clock').innerText(), '23:55');
  state.time = '2026-12-13T00:00';
  await page.clock.fastForward(5 * 60000);
  assert.equal(await page.locator('#clock').innerText(), '00:00');
  await page.waitForFunction(() => document.querySelector('#detail-update').textContent.includes('00:00'));
  assert.match(await page.locator('#daily-list .day-name').first().textContent(), /今天12\/13/);
  assert.match(await page.locator('#quick-days .day-name').first().textContent(), /明天12\/14/);
});

test('自动更新保留逐小时表格焦点和阅读位置，离线时也向前滚动时间窗口', async (t) => {
  const { page, state } = await openPage(t, { mobile: true });
  await page.locator('.hourly-table summary').click();
  const scroller = page.locator('.hourly-scroll');
  await scroller.evaluate((node) => { node.focus(); node.scrollLeft = 580; });
  const reading = () => scroller.evaluate((node) => ({
    focused: document.activeElement === node,
    time: [...node.querySelectorAll('time')].find((cell) => cell.getBoundingClientRect().left > 120)?.dateTime,
  }));
  const before = await reading();
  assert.ok(before.focused && before.time);
  state.time = '2026-12-12T11:15';
  await page.clock.fastForward(16 * 60000);
  await page.waitForFunction(() => document.querySelector('#detail-update').textContent.includes('11:15'));
  assert.deepEqual(await reading(), before);
  state.offline = true;
  await page.clock.fastForward(16 * 60000);
  await page.locator('#weather-message').waitFor();
  await page.clock.fastForward(2 * 3600000);
  await page.waitForFunction(() => document.querySelector('.hourly-table time')?.dateTime === '2026-12-12T14:00');
  assert.equal(await page.locator('.hourly-table time').count(), 24);
  assert.deepEqual(await reading(), before);
});

test('定位超时且没有请求目标时，上次定位缓存仍按三小时过期', async (t) => {
  const { page } = await openPage(t, { mobile: true, init: () => {
    localStorage.setItem('hachimi.settings', JSON.stringify({ location: true }));
    Object.defineProperty(navigator, 'geolocation', { value: {
      getCurrentPosition(ok, fail) {
        if (localStorage.getItem('hachimi.forecast.location')) fail({ code: 3 });
        else ok({ coords: { latitude: 30, longitude: 110 } });
      },
    } });
  } });
  await page.locator('#city-button').click();
  await page.locator('#location-choice').click();
  await page.waitForFunction(() => localStorage.getItem('hachimi.forecast.location'));
  await page.reload();
  await page.locator('#weather-message').waitFor();
  assert.equal(await page.locator('#current-temperature').innerText(), '20');
  await page.clock.fastForward(181 * 60000);
  assert.equal(await page.locator('#current-temperature').innerText(), '—');
  assert.equal(await page.locator('#weather-message').isVisible(), false);
  assert.equal(await page.locator('#retry-weather').isVisible(), true);
});

test('壁纸数据库挂起时天气和设置仍可用，默认场景无需字典或其他风景', async (t) => {
  const { page, state } = await openPage(t, { init: () => { indexedDB.open = () => ({}); } });
  assert.ok(!state.files.includes('src/chinese-characters.js'));
  assert.ok(!state.files.includes('assets/landscapes.svg'));
  assert.equal(await page.locator('.scene .scene-landscape:not(.scene-uploaded)').count(), 1);
  await page.locator('.hero-actions .settings-trigger').click();
  assert.equal(await page.locator('#settings-dialog').isVisible(), true);
});

test('按需加载的风景支持缩略图、逐张切换和关闭面板后的定时轮播', async (t) => {
  const { page, state } = await openPage(t);
  await page.locator('.hero-actions .scene-trigger').click();
  await page.waitForFunction(() => document.querySelector('#art-suzhou-garden'));
  const scenes = await page.locator('input[name="scene"]').evaluateAll((nodes) => nodes.map((n) => n.value));
  assert.equal(scenes.length, 37);
  assert.equal(new Set(scenes).size, scenes.length);
  for (const panel of ['#scene-wallpaper-panel', '#scene-playlist-built-in-cards']) {
    if (panel === '#scene-playlist-built-in-cards') await page.locator('#scene-playlist-tab').click();
    const previews = await page.locator(panel + ' .scene-art-swatch use').evaluateAll((nodes) =>
      nodes.map((node) => {
        const { width, height } = node.getBBox();
        return width > 0 && height > 0 ? node.getAttribute('href') : null;
      }));
    assert.deepEqual(previews, scenes.map((scene) => '#art-' + scene));
  }
  await page.locator('#scene-wallpaper-tab').click();
  for (const scene of [...scenes.slice(1), scenes[0]]) {
    await page.locator('#scene-next').click();
    await page.locator(`html[data-scene="${scene}"] .scene .scene-${scene}`).waitFor();
  }
  assert.equal(state.files.filter((path) => path === 'assets/landscapes.svg').length, 1);
  await page.locator('#scene-playlist-tab').click();
  await page.locator('#scene-rotation').selectOption('30');
  await page.locator('#scene-apply').click();
  await page.keyboard.press('Escape');
  await page.locator('#scene-dialog').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => !document.querySelector('#art-suzhou-garden'));
  await page.clock.fastForward(31000);
  await page.locator('html[data-scene="coast"] .scene-coast').waitFor();
  assert.equal(await page.locator('.scene .scene-landscape:not(.scene-uploaded)').count(), 2);
});

test('上传壁纸刷新后恢复选中状态，删除后回到默认背景', async (t) => {
  const { page } = await openPage(t);
  await page.locator('.hero-actions .scene-trigger').click();
  await page.locator('#scene-upload-input').setInputFiles('docs/screenshots/weather.jpg');
  await page.locator('html[data-scene="upload-1"]').waitFor();
  await page.reload();
  await page.locator('html[data-scene="upload-1"]').waitFor();
  await page.locator('.hero-actions .scene-trigger').click();
  assert.equal(await page.locator('#scene-playlist-choice-upload-1').isChecked(), true);
  await page.locator('.scene-local-delete').click();
  await page.locator('#scene-delete-wallpaper-submit').click();
  await page.locator('html[data-scene="lake"]').waitFor();
  assert.equal(await page.locator('.scene-local-card').count(), 0);
});

test('繁体界面拼音搜索时才加载简繁字典，选择城市后仍显示繁体', async (t) => {
  const { page, state } = await openPage(t, { mobile: true });
  await page.route('https://geocoding-api.open-meteo.com/**', (route) => route.fulfill({
    json: { results: [{ id: 1886760, name: '苏州', admin1: '江苏', latitude: 31.3, longitude: 120.6 }] },
    headers: { 'Access-Control-Allow-Origin': '*' },
  }));
  await page.locator('.hero-actions .settings-trigger').click();
  await page.locator('#language').selectOption('zh-TW');
  await page.keyboard.press('Escape');
  await page.locator('#city-button').click();
  await page.locator('#city-add-toggle').click();
  assert.ok(!state.files.includes('src/chinese-characters.js'));
  await page.locator('#city-query').fill('Suzhou');
  await page.locator('#city-query').press('Enter');
  await page.locator('#city-results button').click();
  assert.equal(await page.locator('#city-label').textContent(), '蘇州');
  assert.ok(state.files.includes('src/chinese-characters.js'));
});

test('后台跨日恢复时校准屏保并清空失效天气，重试只接受当天数据', async (t) => {
  const { page, state } = await openPage(t, { midnight: true });
  await page.locator('#enter-saver').click();
  await page.locator('#clock').waitFor();
  const hide = (hidden) => page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { value, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await hide(true);
  await page.clock.fastForward(8 * 60000);
  assert.equal(await page.locator('#clock').innerText(), '23:55');
  await hide(false);
  await page.waitForFunction(() => !document.querySelector('#retry-weather').hidden);
  assert.equal(await page.locator('#clock').innerText(), '00:03');
  assert.equal(await page.locator('#current-temperature').innerText(), '—');
  await page.locator('#exit-saver').click();
  state.time = '2026-12-13T00:00';
  await page.locator('#retry-weather').click();
  await page.locator('#hourly-figure').waitFor();
  assert.match(await page.locator('#daily-list .day-name').first().textContent(), /今天12\/13/);
});

test('禁用存储时可快速切换风景，动效结束后只保留最后一张', async (t) => {
  const { page } = await openPage(t, { init: () => {
    indexedDB.open = () => { throw new Error('storage disabled'); };
  } });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('.hero-actions .scene-trigger').click();
  await page.waitForFunction(() => document.querySelector('#art-suzhou-garden'));
  await page.evaluate(() => {
    for (const scene of ['coast', 'paris', 'tokyo']) {
      document.querySelector(`input[name="scene"][value="${scene}"]`).click();
    }
  });
  await page.waitForFunction(() => document.documentElement.dataset.scene === 'tokyo' && !document.querySelector('.scene-ghost'));
  await page.keyboard.press('Escape');
  await page.locator('#scene-dialog').waitFor({ state: 'hidden' });
  await page.locator('.scene-tokyo').waitFor();
  assert.equal(await page.locator('#i-pushpin').count(), 1);
  assert.equal(await page.locator('#current-temperature').innerText(), '20');
});
