import { cacheIsUsable, cityTime, defaultCity, fetchForecast, isCity, localizeCity, searchCities } from './weather.js';
import { byId, createRainDrops, element, icon, renderCity, renderDaylight, renderForecast } from './render.js';
import { formatDate, locale, resolveLocale, setLocale, t, translatePage } from './i18n.js';
import { cityNameInLocale } from './city-names.js';
import { lookupLocationName, readBrowserPosition } from './location.js';
import { bindCityOrderDrag } from './city-order-drag.js';

const hero = byId('top');
const detailsSection = byId('details');
const quickForecast = byId('quick-forecast');
const cityDialog = byId('city-dialog');
const cityColumns = byId('city-columns');
const savedCitiesList = byId('saved-cities');
const cityOrderToggle = byId('city-order-toggle');
const cityListStatus = byId('city-list-status');
const cancelCityDrag = bindCityOrderDrag(savedCitiesList, cityDialog, moveSavedCity, () => {
  cityListStatus.textContent = t('reorderCancelled');
});
const locationOption = byId('location-choice');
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
const reorderMotion = matchMedia('(prefers-reduced-motion: no-preference)');
const supportsGlassEdge = CSS.supports('backdrop-filter', 'blur(1px)') && CSS.supports('mask-composite', 'exclude');
const settingInputs = [...document.querySelectorAll('[data-setting]')];
const defaults = { clock: true, date: true, city: true, temperature: true, forecast: false, compactRange: false, expandedForecast: false, motion: true, performance: false, location: false, theme: 'system' };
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
let followsLocation = settings.location && savedCityList?.followsLocation === true;
let locationCity = null;
let locationStatus = settings.location ? 'locating' : '';
let locationRequest;
let locationNeedsFocus = false;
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

function weatherCity() {
  return followsLocation ? locationCity : city;
}

function renderWeatherCity() {
  const target = weatherCity();
  renderCity(target?.name ? cityForDisplay(target) : { name: t('currentLocation') });
}

function render() {
  renderWeatherCity();
  renderForecast({ data, status });
  updateDaylight();
  applySettings();
}

function updateDaylight() {
  if (saver) return;
  const local = data ? cityTime(new Date(), data.timezone || weatherCity()?.timezone) : null;
  renderDaylight(data?.daily, local);
}

async function loadWeather() {
  const requestedCity = weatherCity();
  if (!requestedCity) return;
  forecastRequest?.abort();
  const request = new AbortController();
  const useStoredForecast = !followsLocation;
  forecastRequest = request;
  lastRequest = Date.now();
  const cached = useStoredForecast ? read('forecast') : null;
  const canUseCache = () => cached?.cityId === requestedCity.id && cacheIsUsable(cached.data, cached.savedAt, new Date());
  if (!data) {
    if (canUseCache()) {
      data = cached.data;
      status = 'refreshing';
    } else {
      status = 'loading';
    }
    render();
  }

  try {
    const forecast = await fetchForecast(requestedCity, { signal: request.signal, cache: useStoredForecast ? undefined : 'no-store' });
    if (request.signal.aborted) return;
    data = forecast;
    status = 'ready';
    if (useStoredForecast) save('forecast', { cityId: requestedCity.id, data, savedAt: Date.now() });
  } catch {
    if (request.signal.aborted) return;
    const useCache = canUseCache();
    data = useCache ? cached.data : null;
    status = useCache ? 'cached' : 'error';
  }
  render();
}

function updateClock() {
  if (!saver || (!settings.clock && !settings.date)) return;
  const timezone = data?.timezone || (followsLocation ? Intl.DateTimeFormat().resolvedOptions().timeZone : city.timezone);
  const { date, clock } = cityTime(new Date(), timezone);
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
  renderLocation();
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
  save('city-list', { cities, activeId: city.id, followsLocation });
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
    if (!followsLocation && city.id === place.id) renderCity(translated);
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

function changeWeatherTarget(previous) {
  const target = weatherCity();
  if (target && previous?.id === target.id) {
    renderWeatherCity();
    return;
  }
  forecastRequest?.abort();
  data = null;
  if (target) {
    void loadWeather();
  } else {
    status = locationStatus === 'locating' ? 'loading' : 'error';
    render();
  }
}

function renderLocation() {
  const message = locationStatus ? t(locationStatus) : '';
  byId('location-entry').hidden = !settings.location;
  byId('location-name').textContent = locationCity?.name ? cityForDisplay(locationCity).name : '';
  locationOption.disabled = !locationCity;
  if (followsLocation) locationOption.setAttribute('aria-current', 'true');
  else locationOption.removeAttribute('aria-current');
  byId('location-choice-active').hidden = !followsLocation;

  const activeMessage = followsLocation && (!saver || settings.city) ? message : '';
  const weatherStatus = byId('location-weather-status');
  weatherStatus.hidden = !activeMessage;
  for (const [node, text] of [
    [weatherStatus, activeMessage],
    [byId('location-city-status'), message],
    [byId('location-settings-status'), message],
  ]) {
    if (node.textContent !== text) node.textContent = text;
  }
}

function locationFailed(issue) {
  const previous = weatherCity();
  locationCity = null;
  locationStatus = issue;
  if (followsLocation) changeWeatherTarget(previous);
  renderLocation();
}

async function refreshLocation() {
  if (!settings.location || locationRequest) return;
  if (!isSecureContext || !navigator.geolocation) {
    locationFailed('locationUnsupported');
    return;
  }
  const request = new AbortController();
  locationRequest = request;
  locationStatus = 'locating';
  if (followsLocation && !locationCity) changeWeatherTarget(null);
  renderLocation();

  try {
    const coords = await readBrowserPosition(navigator.geolocation);
    request.signal.throwIfAborted();

    // 天气预报不需要设备级精度，位置只在本页内保留。
    const latitude = Number(coords.latitude.toFixed(3));
    const longitude = Number(coords.longitude.toFixed(3));
    const id = `location:${latitude},${longitude}`;
    const previous = weatherCity();
    if (locationCity?.id !== id) locationCity = { id, latitude, longitude, name: '' };
    if (followsLocation) {
      changeWeatherTarget(previous);
      if (Date.now() - lastRequest >= interval) void loadWeather();
    }
    renderLocation();

    const language = locale();
    if (!locationCity.name || locationCity.locale !== language) {
      const name = await lookupLocationName(coords, language, { signal: request.signal }).catch(() => null);
      request.signal.throwIfAborted();
      if (name) locationCity = { ...locationCity, ...name };
    }
    locationStatus = locationCity.name ? '' : 'locationNameUnavailable';
    if (followsLocation) renderWeatherCity();
    renderLocation();
  } catch (error) {
    if (request.signal.aborted) return;
    locationFailed({ 1: 'locationDenied', 3: 'locationTimeout' }[error?.code] ?? 'locationUnavailable');
  } finally {
    if (locationRequest === request) locationRequest = null;
  }
}

function updateLocationSetting() {
  if (settings.location) {
    void refreshLocation();
    return;
  }
  const previous = weatherCity();
  locationRequest?.abort();
  locationRequest = null;
  locationCity = null;
  locationStatus = '';
  followsLocation = false;
  saveCities();
  changeWeatherTarget(previous);
  refreshCityName(city);
  renderLocation();
}

function refreshLocationOnFocus() {
  // 切回标签页可能同时触发可见性与焦点事件，只消耗一次离开标记。
  if (!locationNeedsFocus || document.hidden || !document.hasFocus()) return;
  locationNeedsFocus = false;
  void refreshLocation();
}

function selectCity(nextCity) {
  const previous = weatherCity();
  const saved = cities.find(({ id }) => id === nextCity.id);
  if (!saved) cities.push(nextCity);
  else if (nextCity.locale === locale()) cityNames.set(`${locale()}.${nextCity.id}`, nextCity);
  city = saved ?? nextCity;
  followsLocation = false;
  saveCities();
  refreshCityName(city);
  changeWeatherTarget(previous);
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
  const [up, down, top] = row.querySelectorAll('.city-order-button');
  up.disabled = top.disabled = index === 0;
  down.disabled = index === cities.length - 1;
}

function moveSavedCity(row, before, button, releaseTop) {
  if (before === row || before === row.nextElementSibling) return;
  const rows = [...savedCitiesList.children];
  const index = rows.indexOf(row);
  const destination = before ? rows.indexOf(before) : rows.length;
  const next = destination > index ? destination - 1 : destination;
  const hadFocus = button === document.activeElement;
  const positions = reorderMotion.matches ? rows.map((item) => item.getBoundingClientRect().top) : [];
  for (const item of rows) item.getAnimations().forEach((animation) => animation.cancel());

  const [place] = cities.splice(index, 1);
  cities.splice(next, 0, place);
  if (typeof savedCitiesList.moveBefore === 'function') savedCitiesList.moveBefore(row, before);
  else savedCitiesList.insertBefore(row, before);
  [...savedCitiesList.children].forEach(updateMoveButtons);
  row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (hadFocus) (button.disabled ? row.querySelector('.city-order-button:not(:disabled)') : button).focus({ preventScroll: true });
  saveCities();
  cityListStatus.textContent = t('movedPlace', { place: cityForDisplay(place).name, position: next + 1, count: cities.length });
  positions.forEach((top, oldIndex) => {
    const item = rows[oldIndex];
    const start = item === row && releaseTop !== undefined ? releaseTop : top;
    const shift = start - item.getBoundingClientRect().top;
    if (shift) item.animate([{ translate: `0 ${shift}px` }, { translate: '0 0' }], { duration: 150, easing: 'ease-out' });
  });
}

function cityOrderActions(row) {
  const actions = element('div', 'city-order-actions');
  const controls = [
    ['moveUp', 'up', () => row.previousElementSibling],
    ['moveDown', 'up', () => row.nextElementSibling.nextElementSibling],
    ['moveTop', 'move-top', () => savedCitiesList.firstElementChild],
  ];
  for (const [label, symbol, destination] of controls) {
    const button = element('button', 'city-order-button');
    button.type = 'button';
    button.dataset.cityAction = `${label}Place`;
    button.title = t(label);
    button.append(icon(symbol));
    button.addEventListener('click', () => {
      cancelCityDrag();
      moveSavedCity(row, destination(), button);
    });
    actions.append(button);
  }
  return actions;
}

function showSavedCities() {
  cancelCityDrag();
  cityOrderToggle.disabled = cities.length < 2;
  cityOrderToggle.textContent = t(reorderingCities ? 'finishReorder' : 'reorderCities');
  savedCitiesList.replaceChildren(...cities.map((place, index) => {
    const row = element('li');
    row.dataset.cityId = place.id;
    const display = cityForDisplay(place);
    const choice = element(reorderingCities ? 'span' : 'button', 'city-choice');
    choice.append(cityLocation(display));
    if (!followsLocation && place.id === city.id) {
      choice.setAttribute('aria-current', 'true');
      choice.append(element('span', 'city-action-label', t('active')));
    } else if (!reorderingCities) {
      choice.append(icon('chevron'));
    }
    if (reorderingCities) {
      const handle = element('span', 'city-drag-handle');
      handle.setAttribute('aria-hidden', 'true');
      handle.title = t('dragToReorder');
      handle.append(icon('grip'));
      row.append(handle, choice, cityOrderActions(row));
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
      const previous = weatherCity();
      cities.splice(index, 1);
      if (place.id === city.id) city = cities[0];
      saveCities();
      if (!followsLocation) {
        refreshCityName(city);
        changeWeatherTarget(previous);
      }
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
locationOption.addEventListener('click', () => {
  if (!locationCity) return;
  const previous = weatherCity();
  followsLocation = true;
  saveCities();
  changeWeatherTarget(previous);
  renderLocation();
  cityDialog.close();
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
  if (!followsLocation) refreshCityName(city);
});
byId('saver-edit-trigger').addEventListener('click', openSaverEditor);
byId('saver-edit-done').addEventListener('click', closeSaverEditor);
for (const input of settingInputs) {
  input.checked = settings[input.name];
  input.addEventListener('change', () => {
    settings[input.name] = input.checked;
    save('settings', settings);
    if (input.name === 'location') updateLocationSetting();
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

byId('retry-weather').addEventListener('click', () => {
  if (followsLocation && !locationCity) void refreshLocation();
  else void loadWeather();
});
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
  if (document.hidden) {
    locationNeedsFocus = true;
    return;
  }
  refreshLocationOnFocus();
  updateClock();
  updateDaylight();
  void keepScreenAwake();
  if (!followsLocation && Date.now() - lastRequest >= interval) void loadWeather();
});
window.addEventListener('blur', () => { locationNeedsFocus = true; });
window.addEventListener('focus', refreshLocationOnFocus);
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  locationNeedsFocus = true;
  refreshLocationOnFocus();
});

new IntersectionObserver(([entry]) => {
  heroVisible = entry.isIntersecting;
  updateMotion();
}).observe(hero);
setInterval(() => {
  if (document.hidden) return;
  updateDaylight();
  if ((!followsLocation || !locationRequest) && Date.now() - lastRequest >= interval) void loadWeather();
}, 60_000);
setInterval(() => { if (!document.hidden) updateClock(); }, 1_000);
setTimeout(() => { hero.dataset.detailsQuiet = ''; }, 5_000);
createRainDrops();
if (followsLocation) {
  render();
} else {
  refreshCityName(city);
  void loadWeather();
}
void refreshLocation();
