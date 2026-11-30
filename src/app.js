import { cacheIsUsable, cityTime, defaultCity, fetchForecast, isCity, localizeCity, searchCities } from './weather.js';
import { byId, createRainDrops, element, icon, renderCity, renderDaylight, renderForecast } from './render.js';
import { formatDate, locale, resolveLocale, setLocale, t, translatePage } from './i18n.js';
import { cityNameInLocale } from './city-names.js';

const hero = byId('top');
const detailsSection = byId('details');
const quickForecast = byId('quick-forecast');
const cityDialog = byId('city-dialog');
const cityColumns = byId('city-columns');
const savedCitiesList = byId('saved-cities');
const cityOrderToggle = byId('city-order-toggle');
const cityListStatus = byId('city-list-status');
const cityQuery = byId('city-query');
const searchMessage = byId('search-message');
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
const languagePicker = byId('language');
setLocale(resolveLocale(read('locale'), navigator.languages));
languagePicker.value = locale();
translatePage(document);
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
let reorderingCities = false;
const cityNames = new Map();
const cityNameRequests = new Map();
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
  renderCity(cityForDisplay(city));
  renderForecast({ data, status });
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

function updateClock() {
  if (!saver || (!settings.clock && !settings.date)) return;
  const { date, clock } = cityTime(new Date(), data?.timezone || city.timezone);
  const node = byId('clock');
  const datetime = `${date}T${clock}`;
  if (node.dateTime === datetime && node.lang === locale()) return;
  node.dateTime = datetime;
  node.lang = locale();
  node.textContent = clock;
  byId('clock-date').textContent = formatDate(date, 'full');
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

function cityForDisplay(place) {
  const language = locale();
  const translated = cityNames.get(`${language}.${place.id}`);
  if (translated) return translated;
  if (place.locale === language || language === 'en' || place.locale === 'en') return place;
  return { ...place, name: cityNameInLocale(place.name, language), region: cityNameInLocale(place.region ?? '', language) };
}

function refreshCityName(place) {
  const language = locale();
  const key = `${language}.${place.id}`;
  if (place.locale === language || cityNames.has(key) || cityNameRequests.has(key)) return;
  const request = localizeCity(place, language).then((translated) => {
    cityNames.set(key, translated);
    if (language !== locale()) return;
    if (city.id === place.id) renderCity(translated);
    if (!cityDialog.open) return;
    const row = savedCitiesList.querySelector(`[data-city-id="${place.id}"]`);
    if (row) {
      row.querySelector('.city-location').replaceWith(cityLocation(translated));
      labelCityActions(row, translated);
    }
  }).catch(() => {
    // 无法取得翻译时保留已有地名和天气。
  }).finally(() => cityNameRequests.delete(key));
  cityNameRequests.set(key, request);
}

function changeCity(nextCity) {
  const changed = city.id !== nextCity.id;
  city = nextCity;
  saveCities();
  if (!changed) {
    renderCity(cityForDisplay(city));
    return;
  }
  refreshCityName(city);
  data = null;
  void loadWeather();
}

function selectCity(nextCity) {
  const saved = cities.find(({ id }) => id === nextCity.id);
  if (!saved) cities.push(nextCity);
  else if (nextCity.locale === locale()) cityNames.set(`${locale()}.${nextCity.id}`, nextCity);
  changeCity(saved ?? nextCity);
  cityDialog.close();
}

function cityLocation(place) {
  const location = element('span', 'city-location', place.name);
  if (place.region) location.append(element('small', null, place.region));
  return location;
}

function placeLabel(place) {
  return [place.name, place.region].filter(Boolean).join(' · ');
}

function labelCityActions(row, place) {
  for (const button of row.querySelectorAll('[data-city-action]')) {
    button.setAttribute('aria-label', t(button.dataset.cityAction, { place: placeLabel(place) }));
  }
}

function updateMoveButtons(row, index) {
  const [up, down] = row.querySelectorAll('.city-order-button');
  up.disabled = index === 0;
  down.disabled = index === cities.length - 1;
}

function moveSavedCity(place, row, offset, button) {
  const index = cities.indexOf(place);
  const next = index + offset;
  if (index < 0 || next < 0 || next >= cities.length) return;

  const neighbor = savedCitiesList.children[next];
  const before = offset < 0 ? neighbor : neighbor.nextElementSibling;
  const hadFocus = document.activeElement === button;
  [cities[index], cities[next]] = [cities[next], cities[index]];
  if (typeof savedCitiesList.moveBefore === 'function') savedCitiesList.moveBefore(row, before);
  else savedCitiesList.insertBefore(row, before);
  updateMoveButtons(row, next);
  updateMoveButtons(neighbor, index);
  if (hadFocus) (button.disabled ? row.querySelector('.city-order-button:not(:disabled)') : button).focus();
  saveCities();
  cityListStatus.textContent = t('movedPlace', { place: cityForDisplay(place).name, position: next + 1, count: cities.length });
}

function cityOrderActions(place, row) {
  const actions = element('div', 'city-order-actions');
  for (const [offset, label] of [[-1, 'moveUp'], [1, 'moveDown']]) {
    const button = element('button', 'city-order-button');
    button.type = 'button';
    button.dataset.cityAction = `${label}Place`;
    button.title = t(label);
    button.append(icon('up'));
    button.addEventListener('click', () => moveSavedCity(place, row, offset, button));
    actions.append(button);
  }
  return actions;
}

function showSavedCities() {
  cityOrderToggle.disabled = cities.length < 2;
  cityOrderToggle.textContent = t(reorderingCities ? 'finishReorder' : 'reorderCities');
  savedCitiesList.replaceChildren(...cities.map((place, index) => {
    const row = element('li');
    row.dataset.cityId = place.id;
    const display = cityForDisplay(place);
    const choice = element(reorderingCities ? 'span' : 'button', 'city-choice');
    choice.append(cityLocation(display));
    if (place.id === city.id) {
      choice.setAttribute('aria-current', 'true');
      choice.append(element('span', 'city-action-label', t('active')));
    } else if (!reorderingCities) {
      choice.append(icon('chevron'));
    }
    if (reorderingCities) {
      row.append(choice, cityOrderActions(place, row));
      updateMoveButtons(row, index);
      labelCityActions(row, display);
      return row;
    }
    choice.type = 'button';
    choice.addEventListener('click', () => selectCity(place));
    const remove = element('button', 'city-remove');
    remove.type = 'button';
    remove.dataset.cityAction = 'removePlace';
    remove.title = t('removeCity');
    remove.disabled = cities.length === 1;
    remove.append(icon('close'));
    remove.addEventListener('click', () => {
      cities.splice(index, 1);
      changeCity(place.id === city.id ? cities[0] : city);
      showSavedCities();
      showSearchResults(displayedSearchResults);
      savedCitiesList.querySelectorAll('.city-choice')[Math.min(index, cities.length - 1)].focus();
      cityListStatus.textContent = t('removedPlace', { place: cityForDisplay(place).name });
    });
    row.append(choice, remove);
    labelCityActions(row, display);
    return row;
  }));
}

function setPanelOpen(open) {
  cityColumns.classList.toggle('open', open);
}

function showSearchResults(results) {
  displayedSearchResults = results;
  const rows = results.map((result) => {
    const row = element('li');
    const button = element('button');
    button.type = 'button';
    const action = t(cities.some(({ id }) => id === result.id) ? 'switchCity' : 'addCity');
    button.append(cityLocation(result), element('span', 'city-action-label', action));
    button.addEventListener('click', () => selectCity(result));
    row.append(button);
    return row;
  });
  byId('city-results').replaceChildren(...rows);
}

function resetSearch() {
  searchRequest?.abort();
  setPanelOpen(false);
  showSearchResults([]);
  cityQuery.removeAttribute('aria-invalid');
  searchMessage.textContent = '';
}

async function handleSearch(event) {
  event.preventDefault();
  resetSearch();
  const query = cityQuery.value.trim();
  if (Array.from(query).length < 2) {
    cityQuery.setAttribute('aria-invalid', 'true');
    searchMessage.textContent = t('searchTooShort');
    return;
  }
  const request = new AbortController();
  searchRequest = request;
  searchMessage.textContent = t('searching');
  try {
    const results = await searchCities(query, { locale: locale(), signal: request.signal });
    if (request.signal.aborted) return;
    showSearchResults(results);
    setPanelOpen(Boolean(results.length));
    searchMessage.textContent = results.length
      ? t(results.length === 1 ? 'foundOne' : 'foundMany', { count: results.length })
      : t('searchNoResults', { query });
  } catch {
    if (!request.signal.aborted) searchMessage.textContent = t('searchError');
  }
}

for (const dialog of [cityDialog, settingsDialog]) {
  dialog.querySelector('.close-button').addEventListener('click', () => dialog.close());
  if (!('closedBy' in dialog)) {
    dialog.addEventListener('click', (event) => {
      // 遮罩点击的目标是弹窗本身，回车提交的目标则是搜索按钮。
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
  }
}
byId('city-button').addEventListener('click', () => {
  byId('city-form').reset();
  resetSearch();
  cityListStatus.textContent = '';
  reorderingCities = false;
  showSavedCities();
  cityDialog.showModal();
  cities.forEach(refreshCityName);
});
cityOrderToggle.addEventListener('click', () => {
  reorderingCities = !reorderingCities;
  showSavedCities();
});
byId('city-form').addEventListener('submit', handleSearch);
cityQuery.addEventListener('input', resetSearch);
cityDialog.addEventListener('close', () => searchRequest?.abort());

document.querySelectorAll('.settings-trigger').forEach((button) => {
  button.addEventListener('click', () => settingsDialog.showModal());
});
settingsDialog.addEventListener('close', revealTools);
languagePicker.addEventListener('change', () => {
  setLocale(languagePicker.value);
  save('locale', locale());
  translatePage(document);
  render();
  refreshCityName(city);
});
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
  forecastToggle.querySelector('span').textContent = t(expanded ? 'collapse' : 'show7');
  byId('quick-title').textContent = t(expanded ? 'next7' : 'next3');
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
refreshCityName(city);
void loadWeather();
