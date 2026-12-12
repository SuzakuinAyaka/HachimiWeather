import { byId, renderDaylight, renderForecast } from './render.js';
import { initializeLanguagePicker, locale, resolveLocale, setLocale, t, translatePage } from './i18n.js';
import { createWeatherController } from './weather-controller.js';
import { createCityManager } from './city-manager.js';
import { createWallpaperManager } from './wallpaper-manager.js';
import { createScreensaver } from './screensaver.js';
import { bindScrollNavigation } from './scroll-navigation.js';

const hero = byId('top');
const detailsSection = byId('details');
const quickForecast = byId('quick-forecast');
const quickForecastSlot = byId('quick-forecast-slot');
const forecastCardPanel = byId('forecast-card-panel');
const forecastRestorePanel = byId('forecast-restore-panel');
const forecastToggle = byId('forecast-toggle');
const forecastPin = byId('forecast-pin');
const forecastMobileCollapse = byId('forecast-mobile-collapse');
const forecastMobileRestore = byId('forecast-mobile-restore');
const cityDialog = byId('city-dialog');
const settingsDialog = byId('settings-dialog');
const sceneDialog = byId('scene-dialog');
const dialogs = [cityDialog, settingsDialog, sceneDialog];
const saverEditor = byId('saver-editor');
const glassMotion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
const mobileForecastLayout = matchMedia('(max-width: 520px), (max-width: 1024px) and (pointer: coarse)');
const motionAllowed = matchMedia('(prefers-reduced-motion: no-preference)');
const supportsGlassEdge = CSS.supports('backdrop-filter', 'blur(1px)') && CSS.supports('mask-composite', 'exclude');
const settingInputs = [...document.querySelectorAll('[data-setting]')];
const defaults = { clock: true, date: true, city: true, temperature: true, forecast: false, compactRange: false, expandedForecast: false, saverExpanded: false, motion: true, performance: false, location: false, unit: 'celsius', dateFormat: 'md', dateSeparator: '/', datePadZero: true, theme: 'system', scene: 'lake', sceneRotationSeconds: 0 };

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(`hachimi.${key}`));
  } catch {
    return null;
  }
}

function save(key, value) {
  try {
    if (value === null) localStorage.removeItem(`hachimi.${key}`);
    else localStorage.setItem(`hachimi.${key}`, JSON.stringify(value));
    return true;
  } catch {
    // 浏览器禁用存储时，即时设置在本次打开期间仍然有效。
    return false;
  }
}

const savedSettings = read('settings');
const settings = { ...defaults };
settings.coverForecastPinned = savedSettings?.coverForecastPinned !== false;
settings.mobileForecastCollapsedFrom = [3, 7].includes(savedSettings?.mobileForecastCollapsedFrom)
  ? savedSettings.mobileForecastCollapsedFrom : null;
forecastPin.setAttribute('aria-pressed', String(settings.coverForecastPinned));
const languagePicker = byId('language');
setLocale(resolveLocale(read('locale'), navigator.languages));
initializeLanguagePicker(languagePicker);
translatePage(document);
// 旧版用 clock 同时控制时间和日期。
if (typeof savedSettings?.clock === 'boolean') settings.date = savedSettings.clock;
for (const input of settingInputs) {
  if (typeof savedSettings?.[input.name] === 'boolean') settings[input.name] = savedSettings[input.name];
}
if (['light', 'dark'].includes(savedSettings?.theme)) settings.theme = savedSettings.theme;
// 单位与日期格式等非布尔设置走各自的选项初始化，同样要从存储恢复。
for (const key of ['unit', 'dateFormat', 'dateSeparator']) {
  if (typeof savedSettings?.[key] === 'string') settings[key] = savedSettings[key];
}
let forecastExpanded = settings.expandedForecast;
let heroVisible = true;
const heroMotionScrollLimit = 24;
let glassFrame = 0;
let glassPointer;

const weather = createWeatherController({
  settings, read, save, render,
  getCity: () => cities.weatherCity(),
  isLocation: () => cities.followsLocation,
});
const cities = createCityManager({
  settings, weather, read, save, hero, motionAllowed, revealLoadedData,
  isSaver: () => screensaver.active,
});
const screensaver = createScreensaver({
  settings, hero, detailsSection, settingsDialog, dialogs, motionAllowed, updateDaylight,
  localTime: weather.localTime,
  onChange(active) {
    forecastExpanded = active ? settings.saverExpanded : settings.expandedForecast;
    applySettings();
  },
});
const wallpapers = createWallpaperManager({
  settings, savedSettings, defaults, save, hero, settingsDialog, motionAllowed, weather,
  revealTools: screensaver.revealTools,
});
bindScrollNavigation({ hero, detailsSection, dialogs, screensaver, updateMotion, heroMotionScrollLimit });

function revealLoadedData(node) {
  if (motionAllowed.matches) {
    node.animate([{ opacity: .45, translate: '0 3px' }, { opacity: 1, translate: '0 0' }], {
      duration: 180, easing: 'ease-out',
    });
  }
}

function render(changed = false) {
  cities.renderWeatherCity();
  renderForecast({
    data: weather.forecast(),
    status: weather.status,
    unit: settings.unit === 'fahrenheit' ? '°F' : '°C',
    dateStyle: { format: settings.dateFormat, separator: settings.dateSeparator, pad: settings.datePadZero },
  });
  updateDaylight();
  applySettings();
  if (changed && !document.hidden && motionAllowed.matches && !settings.performance) {
    const viewportHeight = window.innerHeight;
    const visible = [...document.querySelectorAll('#temperature-block, #quick-days, #quick-extra-days, #hourly-figure, #daily-list, .conditions-list, .daylight-times')].filter((node) => {
      const { top, bottom, height } = node.getBoundingClientRect();
      return height > 0 && bottom > 0 && top < viewportHeight;
    });
    for (const node of visible) revealLoadedData(node);
  }
}

function updateDaylight() {
  const local = weather.localTime();
  wallpapers.updateScenePeriod(local);
  if (!screensaver.active) renderDaylight(weather.data?.daily, local);
}

function applySettings() {
  const saver = screensaver.active;
  document.documentElement.toggleAttribute('data-performance', settings.performance);
  if (settings.performance) wallpapers.clearSceneGhost();
  wallpapers.applyAppearance();
  hero.dataset.motion = settings.motion ? 'on' : 'off';
  byId('city-button').hidden = saver;
  byId('saver-city-display').hidden = !saver || !settings.city;
  byId('temperature-block').hidden = saver && !settings.temperature;
  byId('today-range-full').classList.toggle('visually-hidden', settings.compactRange);
  byId('today-range-compact').hidden = !settings.compactRange;
  // 屏保与普通模式的默认展开互不影响。
  setForecastExpanded(forecastExpanded);
  byId('weather-message').hidden = weather.status !== 'cached' || (saver && !settings.temperature);
  syncForecastVisibility();
  saverEditor.querySelector('input[name="saverExpanded"]').disabled = !settings.forecast;
  byId('saver-clock').hidden = !saver || (!settings.clock && !settings.date);
  byId('clock').hidden = !settings.clock;
  byId('clock-date').hidden = !settings.date;
  cities.renderLocation();
  screensaver.updateClock();
}

function updateMotion() {
  const leavingHero = !screensaver.active && window.scrollY > heroMotionScrollLimit;
  hero.toggleAttribute('data-paused', document.hidden || !heroVisible || leavingHero);
}

function trackGlassEdge(event) {
  if (settings.performance || !glassMotion.matches || event.pointerType !== 'mouse') return;
  const panel = event.target.closest('.panel, .quick-forecast, .hero-control, .scene-edge-button:enabled');
  if (!panel) return;
  glassPointer = { panel, x: event.clientX, y: event.clientY };
  if (glassFrame) return;

  glassFrame = requestAnimationFrame(() => {
    glassFrame = 0;
    if (settings.performance || !glassMotion.matches) return;
    const { panel, x, y } = glassPointer;
    const bounds = panel.getBoundingClientRect();
    panel.style.setProperty('--glass-x', `${x - bounds.left}px`);
    panel.style.setProperty('--glass-y', `${y - bounds.top}px`);
  });
}

for (const dialog of dialogs) {
  const dismiss = dialog === sceneDialog ? () => wallpapers.requestSceneClose() : () => dialog.close();
  dialog.querySelector('.close-button').addEventListener('click', dismiss);
  if (!('closedBy' in dialog)) {
    dialog.addEventListener('click', (event) => {
      // 遮罩点击的目标是弹窗本身，回车提交的目标则是搜索按钮。
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss();
    });
  }
}
if (!('commandForElement' in HTMLButtonElement.prototype)) {
  // 旧版浏览器仍使用原生 dialog 的焦点管理。
  for (const button of document.querySelectorAll('[commandfor="settings-dialog"]')) {
    button.addEventListener('click', () => settingsDialog.showModal());
  }
}

languagePicker.addEventListener('change', () => {
  setLocale(languagePicker.value);
  save('locale', locale());
  translatePage(document);
  render();
  cities.refreshNames();
});
for (const input of settingInputs) {
  input.checked = settings[input.name];
  input.addEventListener('change', () => {
    settings[input.name] = input.checked;
    if (input.name === (screensaver.active ? 'saverExpanded' : 'expandedForecast')) forecastExpanded = input.checked;
    save('settings', settings);
    if (input.name === 'location') cities.updateLocationSetting();
    if (input.name === 'datePadZero') render();
    else applySettings();
  });
}
const themeRadios = [...document.querySelectorAll('input[name="theme"]')];
for (const radio of themeRadios) {
  radio.checked = radio.value === settings.theme;
  radio.addEventListener('change', () => {
    if (!radio.checked) return;
    settings.theme = radio.value;
    save('settings', settings);
    wallpapers.applyAppearance();
  });
}
const unitRadios = [...document.querySelectorAll('input[name="unit"]')];
for (const radio of unitRadios) {
  radio.checked = radio.value === settings.unit;
  radio.addEventListener('change', () => {
    if (!radio.checked) return;
    settings.unit = radio.value;
    save('settings', settings);
    cities.updateUnitSetting();
  });
}
const dateFormatPicker = byId('date-format');
dateFormatPicker.value = settings.dateFormat;
dateFormatPicker.addEventListener('change', () => {
  settings.dateFormat = dateFormatPicker.value;
  save('settings', settings);
  render();
});
const dateSeparatorRadios = [...document.querySelectorAll('input[name="dateSeparator"]')];
for (const radio of dateSeparatorRadios) {
  radio.checked = radio.value === settings.dateSeparator;
  radio.addEventListener('change', () => {
    if (!radio.checked) return;
    settings.dateSeparator = radio.value;
    save('settings', settings);
    render();
  });
}

if (supportsGlassEdge) {
  detailsSection.addEventListener('pointermove', trackGlassEdge, { passive: true });
  quickForecast.addEventListener('pointermove', trackGlassEdge, { passive: true });
  // 封面、屏保工具栏与背景面板使用同一套鼠标边缘高亮。
  hero.addEventListener('pointermove', trackGlassEdge, { passive: true });
  for (const button of [byId('scene-rotation-now'), byId('scene-bulk-delete-toggle')]) {
    button.addEventListener('pointermove', trackGlassEdge, { passive: true });
  }
}

function setForecastExpanded(expanded) {
  byId('quick-more').inert = !expanded;
  forecastToggle.setAttribute('aria-expanded', String(expanded));
  forecastToggle.querySelector('span').textContent = t(expanded ? 'collapse' : 'show7');
  byId('quick-title').textContent = t(expanded ? 'next7' : 'next3');
}
function syncForecastVisibility() {
  const saver = screensaver.active;
  const canCollapse = !saver && mobileForecastLayout.matches;
  const collapsed = canCollapse && settings.mobileForecastCollapsedFrom !== null;
  quickForecastSlot.hidden = saver && !settings.forecast;
  quickForecastSlot.toggleAttribute('data-mobile-fold', canCollapse);
  forecastCardPanel.inert = collapsed;
  forecastRestorePanel.hidden = !canCollapse;
  forecastRestorePanel.inert = !collapsed;
  forecastMobileCollapse.hidden = !canCollapse;
}
mobileForecastLayout.addEventListener('change', syncForecastVisibility);
forecastMobileCollapse.addEventListener('click', () => {
  settings.mobileForecastCollapsedFrom = forecastExpanded ? 7 : 3;
  save('settings', settings);
  syncForecastVisibility();
  forecastMobileRestore.focus({ preventScroll: true });
});
forecastMobileRestore.addEventListener('click', () => {
  forecastExpanded = settings.mobileForecastCollapsedFrom === 7;
  settings.mobileForecastCollapsedFrom = null;
  save('settings', settings);
  setForecastExpanded(forecastExpanded);
  syncForecastVisibility();
  forecastMobileCollapse.focus({ preventScroll: true });
});
forecastToggle.addEventListener('click', () => {
  // 点按只改变当前视图，默认值由封面设置与屏保编辑器分别控制。
  forecastExpanded = !forecastExpanded;
  setForecastExpanded(forecastExpanded);
});
forecastPin.addEventListener('click', () => {
  settings.coverForecastPinned = !settings.coverForecastPinned;
  forecastPin.setAttribute('aria-pressed', String(settings.coverForecastPinned));
  save('settings', settings);
});

new IntersectionObserver(([entry]) => {
  heroVisible = entry.isIntersecting;
  updateMotion();
}).observe(hero);

// 对齐整分钟，标签页隐藏时暂停，恢复时立即校准当地时间和缓存。
let minuteTimer;
function tick() {
  clearTimeout(minuteTimer);
  if (document.hidden) return;
  weather.refresh(cities.locating);
  screensaver.updateClock();
  updateDaylight();
  minuteTimer = setTimeout(tick, 60000 - Date.now() % 60000);
}

function resumePage() {
  updateMotion();
  wallpapers.scheduleSceneRotation();
  cities.onVisibilityChange();
  tick();
  if (!document.hidden) void screensaver.keepScreenAwake();
}

document.addEventListener('visibilitychange', resumePage);
window.addEventListener('pageshow', (event) => {
  if (event.persisted) resumePage();
});

cities.start();
void wallpapers.restoreWallpapers();
tick();
