import { cacheIsUsable, cityTime, defaultCity, fetchForecast, isCity, searchCities } from './weather.js';
import { byId, createRainDrops, element, icon, renderDaylight, renderForecast } from './render.js';

const hero = byId('top');
const detailsSection = byId('details');
const quickForecast = byId('quick-forecast');
const cityDialog = byId('city-dialog');
const cityColumns = byId('city-columns');
const settingsDialog = byId('settings-dialog');
const saverTools = byId('saver-tools');
const saverEditor = byId('saver-editor');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
// 调试用：`?theme=light|dark` 在本次会话中强制主题，优先于显示设置且不写入存储。
const urlTheme = new URLSearchParams(location.search).get('theme');
const forcedTheme = ['light', 'dark'].includes(urlTheme) ? urlTheme : null;
const glassMotion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
const supportsGlassEdge = CSS.supports('backdrop-filter', 'blur(1px)') && CSS.supports('mask-composite', 'exclude');
const settingInputs = [...document.querySelectorAll('[data-setting]')];
const defaults = { clock: true, date: true, city: true, temperature: true, forecast: false, compactRange: false, expandedForecast: false, motion: true, performance: false, theme: 'system' };
const interval = 15 * 60 * 1000;

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(`hachimi.${key}`));
  } catch {
    return null;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(`hachimi.${key}`, JSON.stringify(value));
  } catch {
    // 浏览器禁用存储时，设置在本次打开期间仍然有效。
  }
}

const savedSettings = read('settings');
const settings = { ...defaults };
// 旧版用 clock 同时控制时间和日期。
if (typeof savedSettings?.clock === 'boolean') settings.date = savedSettings.clock;
for (const input of settingInputs) {
  if (typeof savedSettings?.[input.name] === 'boolean') settings[input.name] = savedSettings[input.name];
}
if (['light', 'dark'].includes(savedSettings?.theme)) settings.theme = savedSettings.theme;

const savedCityList = read('city-list');
const legacyCity = read('city');
const cities = Array.isArray(savedCityList?.cities)
  ? [...new Map(savedCityList.cities.filter(isCity).map((place) => [place.id, place])).values()]
  : [];
let city = cities.find((place) => place.id === savedCityList?.activeId) ?? cities[0] ??
  (isCity(legacyCity) ? legacyCity : defaultCity);
if (!cities.length) cities.push(city);
let data = null;
let status = 'loading';
let lastRequest = 0;
let forecastRequest;
let searchRequest;
let displayedSearchResults = [];
let saver = false;
let previewOnly = false;
let usedFullscreen = false;
let hideToolsTimer;
let wakeLock;
let requestingWakeLock = false;
let heroVisible = true;
let glassFrame = 0;
let glassPointer;

function render() {
  renderForecast({ city, data, status });
  updateDaylight();
  applySettings();
}

function updateDaylight() {
  if (saver) return;
  const local = data ? cityTime(new Date(), data.timezone || city.timezone) : null;
  renderDaylight(data?.daily, local);
}

async function loadWeather() {
  forecastRequest?.abort();
  const request = new AbortController();
  const requestedCity = city;
  forecastRequest = request;
  lastRequest = Date.now();
  const cached = read('forecast');
  if (!data) {
    if (cached?.cityId === city.id && cacheIsUsable(cached.data, cached.savedAt, new Date())) {
      data = cached.data;
      status = 'refreshing';
    } else {
      status = 'loading';
    }
    render();
  }

  try {
    const forecast = await fetchForecast(requestedCity, { signal: request.signal });
    if (request.signal.aborted) return;
    data = forecast;
    status = 'ready';
    save('forecast', { cityId: requestedCity.id, data, savedAt: Date.now() });
  } catch {
    if (request.signal.aborted) return;
    const useCache = cached?.cityId === requestedCity.id && cacheIsUsable(cached.data, cached.savedAt, new Date());
    data = useCache ? cached.data : null;
    status = useCache ? 'cached' : 'error';
  }
  render();
}

const longDate = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long', timeZone: 'UTC' });

function updateClock() {
  if (!saver || (!settings.clock && !settings.date)) return;
  const { date, clock } = cityTime(new Date(), data?.timezone || city.timezone);
  const node = byId('clock');
  const datetime = `${date}T${clock}`;
  if (node.dateTime === datetime) return;
  node.dateTime = datetime;
  node.textContent = clock;
  byId('clock-date').textContent = longDate.format(new Date(`${date}T12:00:00Z`));
}

function applySettings() {
  document.documentElement.dataset.theme = forcedTheme ?? (settings.theme === 'system' ? (systemTheme.matches ? 'dark' : 'light') : settings.theme);
  document.documentElement.toggleAttribute('data-performance', settings.performance);
  hero.dataset.motion = settings.motion ? 'on' : 'off';
  byId('city-button').hidden = saver;
  byId('saver-city').hidden = !saver || !settings.city;
  byId('temperature-block').hidden = saver && !settings.temperature;
  byId('today-range-full').classList.toggle('visually-hidden', settings.compactRange);
  byId('today-range-compact').hidden = !settings.compactRange;
  setForecastExpanded(settings.expandedForecast);
  byId('weather-message').hidden = status !== 'cached' || (saver && !settings.temperature);
  quickForecast.hidden = saver && !settings.forecast;
  byId('saver-clock').hidden = !saver || (!settings.clock && !settings.date);
  byId('clock').hidden = !settings.clock;
  byId('clock-date').hidden = !settings.date;
  updateClock();
}

function revealTools() {
  if (!saver) return;
  saverTools.dataset.active = '';
  clearTimeout(hideToolsTimer);
  hideToolsTimer = setTimeout(() => { delete saverTools.dataset.active; }, 3000);
}

async function keepScreenAwake() {
  if (!saver || previewOnly || document.hidden || !navigator.wakeLock || wakeLock || requestingWakeLock) return;
  requestingWakeLock = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!saver) {
      await lock.release();
      return;
    }
    if (lock.released) return;
    wakeLock = lock;
    lock.addEventListener('release', () => {
      if (wakeLock === lock) wakeLock = null;
    }, { once: true });
  } catch {
    // 不能锁定屏幕时，普通全屏模式仍可使用。
  } finally {
    requestingWakeLock = false;
  }
}

function setSaver(active) {
  saver = active;
  document.body.toggleAttribute('data-saver', active);
  saverTools.hidden = !active;
  detailsSection.hidden = active;
  applySettings();

  if (active) {
    hero.scrollIntoView({ behavior: 'instant' });
    revealTools();
    byId('exit-saver').focus({ preventScroll: true });
    return;
  }

  if (settingsDialog.open) settingsDialog.close();
  saverEditor.hidden = true;
  previewOnly = false;
  clearTimeout(hideToolsTimer);
  delete saverTools.dataset.active;
  wakeLock?.release().catch(() => {});
  wakeLock = null;
  updateDaylight();
  byId('enter-saver').focus({ preventScroll: true });
}

function enterSaver() {
  setSaver(true);
  if (document.fullscreenEnabled) document.documentElement.requestFullscreen().catch(() => {});
  void keepScreenAwake();
}

function exitSaver() {
  setSaver(false);
  if (document.fullscreenElement === document.documentElement) document.exitFullscreen().catch(() => {});
}

function openSaverEditor() {
  previewOnly = !saver;
  settingsDialog.close();
  if (previewOnly) setSaver(true);
  saverTools.hidden = true;
  saverEditor.hidden = false;
  saverEditor.querySelector('input').focus({ preventScroll: true });
}

function closeSaverEditor() {
  saverEditor.hidden = true;
  if (previewOnly) {
    setSaver(false);
    document.querySelector('.hero-actions .settings-trigger').focus({ preventScroll: true });
    return;
  }
  saverTools.hidden = false;
  revealTools();
  saverTools.querySelector('.settings-trigger').focus({ preventScroll: true });
}

function updateMotion() {
  hero.toggleAttribute('data-paused', document.hidden || !heroVisible);
}

function trackGlassEdge(event) {
  if (settings.performance || !glassMotion.matches || event.pointerType !== 'mouse') return;
  const panel = event.target.closest('.panel, .quick-forecast');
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

function saveCities() {
  save('city-list', { cities, activeId: city.id });
}

function changeCity(nextCity) {
  const changed = city.id !== nextCity.id;
  city = nextCity;
  saveCities();
  if (!changed) return;
  data = null;
  void loadWeather();
}

function selectCity(nextCity) {
  const saved = cities.find(({ id }) => id === nextCity.id);
  if (!saved) cities.push(nextCity);
  changeCity(saved ?? nextCity);
  cityDialog.close();
}

function cityLocation(place) {
  const location = element('span', 'city-location', place.name);
  if (place.region) location.append(element('small', null, place.region));
  return location;
}

function showSavedCities() {
  const list = byId('saved-cities');
  list.replaceChildren(...cities.map((place, index) => {
    const row = element('li');
    const choice = element('button', 'city-choice');
    choice.type = 'button';
    choice.append(cityLocation(place));
    if (place.id === city.id) {
      choice.setAttribute('aria-current', 'true');
      choice.append(element('span', 'city-action-label', '当前'));
    } else {
      choice.append(icon('chevron'));
    }
    choice.addEventListener('click', () => selectCity(place));
    const remove = element('button', 'city-remove');
    remove.type = 'button';
    remove.setAttribute('aria-label', `移除${[place.name, place.region].filter(Boolean).join('，')}`);
    remove.title = '移除城市';
    remove.disabled = cities.length === 1;
    remove.append(icon('close'));
    remove.addEventListener('click', () => {
      cities.splice(index, 1);
      changeCity(place.id === city.id ? cities[0] : city);
      showSavedCities();
      showSearchResults(displayedSearchResults);
      list.querySelectorAll('.city-choice')[Math.min(index, cities.length - 1)].focus();
      byId('city-list-status').textContent = `已移除${place.name}`;
    });
    row.append(choice, remove);
    return row;
  }));
}

function setPanelOpen(open) {
  cityColumns.classList.toggle('open', open);
}

function showSearchEmpty(text) {
  const empty = element('li', 'search-empty', text);
  empty.setAttribute('aria-hidden', 'true');
  byId('city-results').replaceChildren(empty);
}

function showSearchResults(results) {
  displayedSearchResults = results;
  const rows = results.map((result) => {
    const row = element('li');
    const button = element('button');
    button.type = 'button';
    const action = cities.some(({ id }) => id === result.id) ? '切换' : '添加并切换';
    button.append(cityLocation(result), element('span', 'city-action-label', action));
    button.addEventListener('click', () => selectCity(result));
    row.append(button);
    return row;
  });
  byId('city-results').replaceChildren(...rows);
}

async function handleSearch(event) {
  event.preventDefault();
  searchRequest?.abort();
  const query = byId('city-query').value.trim();
  const message = byId('search-message');
  if (Array.from(query).length < 2) {
    setPanelOpen(false);
    showSearchResults([]);
    message.textContent = '输入至少 2 个字符搜索城市';
    return;
  }
  const request = new AbortController();
  searchRequest = request;
  setPanelOpen(true);
  showSearchResults([]);
  message.textContent = '正在搜索…';
  try {
    const results = await searchCities(query, { signal: request.signal });
    if (request.signal.aborted) return;
    if (results.length) showSearchResults(results);
    else showSearchEmpty('试试英文城市名');
    message.textContent = results.length ? `找到 ${results.length} 个地点` : '没有找到城市，试试英文城市名';
  } catch {
    if (!request.signal.aborted) {
      showSearchEmpty('搜索失败');
      message.textContent = '暂时无法搜索城市，请重试';
    }
  }
}

for (const dialog of [cityDialog, settingsDialog]) {
  dialog.querySelector('.close-button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}
byId('city-button').addEventListener('click', () => {
  byId('city-form').reset();
  setPanelOpen(false);
  byId('search-message').textContent = '输入至少 2 个字符搜索城市';
  byId('city-list-status').textContent = '';
  showSearchResults([]);
  showSavedCities();
  cityDialog.showModal();
});
byId('city-form').addEventListener('submit', handleSearch);
byId('city-query').addEventListener('input', () => {
  searchRequest?.abort();
  setPanelOpen(false);
  showSearchResults([]);
  byId('search-message').textContent = '输入至少 2 个字符搜索城市';
});
cityDialog.addEventListener('close', () => searchRequest?.abort());

document.querySelectorAll('.settings-trigger').forEach((button) => {
  button.addEventListener('click', () => settingsDialog.showModal());
});
settingsDialog.addEventListener('close', revealTools);
byId('saver-edit-trigger').addEventListener('click', openSaverEditor);
byId('saver-edit-done').addEventListener('click', closeSaverEditor);
for (const input of settingInputs) {
  input.checked = settings[input.name];
  input.addEventListener('change', () => {
    settings[input.name] = input.checked;
    save('settings', settings);
    applySettings();
  });
}
const themeRadios = [...document.querySelectorAll('input[name="theme"]')];
for (const radio of themeRadios) {
  radio.checked = radio.value === settings.theme;
  radio.addEventListener('change', () => {
    if (!radio.checked) return;
    settings.theme = radio.value;
    save('settings', settings);
    applySettings();
  });
}
systemTheme.addEventListener('change', applySettings);
if (supportsGlassEdge) {
  detailsSection.addEventListener('pointermove', trackGlassEdge, { passive: true });
  quickForecast.addEventListener('pointermove', trackGlassEdge, { passive: true });
}

byId('retry-weather').addEventListener('click', () => { void loadWeather(); });
const forecastToggle = byId('forecast-toggle');
function setForecastExpanded(expanded) {
  byId('quick-more').inert = !expanded;
  forecastToggle.setAttribute('aria-expanded', String(expanded));
  forecastToggle.querySelector('span').textContent = expanded ? '收起' : '展开 7 天';
  byId('quick-title').textContent = expanded ? '未来 7 天' : '未来 3 天';
}
forecastToggle.addEventListener('click', () => {
  settings.expandedForecast = !settings.expandedForecast;
  save('settings', settings);
  applySettings();
});
byId('enter-saver').addEventListener('click', enterSaver);
byId('exit-saver').addEventListener('click', exitSaver);
hero.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'mouse') revealTools();
});
document.addEventListener('keydown', (event) => {
  if (!saver || event.key !== 'Escape' || settingsDialog.open) return;
  if (!saverEditor.hidden) {
    event.preventDefault();
    closeSaverEditor();
  } else if (!document.fullscreenElement) {
    exitSaver();
  }
});
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement === document.documentElement) {
    if (saver) usedFullscreen = true;
    else document.exitFullscreen().catch(() => {});
  } else if (usedFullscreen) {
    usedFullscreen = false;
    if (saver) setSaver(false);
  }
});
document.addEventListener('visibilitychange', () => {
  updateMotion();
  if (document.hidden) return;
  updateClock();
  updateDaylight();
  void keepScreenAwake();
  if (Date.now() - lastRequest >= interval) void loadWeather();
});

new IntersectionObserver(([entry]) => {
  heroVisible = entry.isIntersecting;
  updateMotion();
}).observe(hero);
setInterval(() => {
  if (document.hidden) return;
  updateDaylight();
  if (Date.now() - lastRequest >= interval) void loadWeather();
}, 60_000);
setInterval(() => { if (!document.hidden) updateClock(); }, 1_000);
setTimeout(() => { hero.dataset.detailsQuiet = ''; }, 5_000);
createRainDrops();
void loadWeather();
