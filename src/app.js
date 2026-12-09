import { cacheIsUsable, cityTime, defaultCity, degrees, fetchCityRanges, fetchForecast, isCity, localDayPeriod, localizeCity, locationForecastArea, readCachedForecast, readCachedLocationForecast, searchCities } from './weather.js';
import { byId, element, icon, renderCity, renderDaylight, renderForecast } from './render.js';
import { formatDate, initializeLanguagePicker, locale, resolveLocale, setLocale, t, translatePage } from './i18n.js';
import { cityNameInLocale } from './city-names.js';
import { lookupLocationName, readBrowserPosition } from './location.js';
import { bindCityOrderDrag } from './city-order-drag.js';
import { nextRotationScene, reconcileRotationPlaylist, rotationCandidates } from './scene-rotation.js';
import { createWallpaperPreloader, defaultWallpaperEffects, loadWallpapers, normalizeWallpaperEffects, removeWallpapers, saveWallpaper, wallpaperMimeType } from './wallpaper-cache.js';

const hero = byId('top');
const sceneArt = hero.querySelector('.scene');
const sceneUploadedImage = byId('scene-uploaded-image');
const wallpaperBrightnessChannels = byId('local-wallpaper-brightness')?.children;
const wallpaperBlurFilter = byId('local-wallpaper-blur');
const detailsSection = byId('details');
const snapHint = byId('snap-hint');
const snapHintLabel = snapHint.querySelector('span');
const quickForecast = byId('quick-forecast');
const quickForecastSlot = byId('quick-forecast-slot');
const forecastCardPanel = byId('forecast-card-panel');
const forecastRestorePanel = byId('forecast-restore-panel');
const forecastToggle = byId('forecast-toggle');
const forecastPin = byId('forecast-pin');
const forecastMobileCollapse = byId('forecast-mobile-collapse');
const forecastMobileRestore = byId('forecast-mobile-restore');
const cityDialog = byId('city-dialog');
const savedCitiesList = byId('saved-cities');
const cityAddToggle = byId('city-add-toggle');
const cityListStatus = byId('city-list-status');
const cancelCityDrag = bindCityOrderDrag(savedCitiesList, cityDialog, moveSavedCity, () => {
  cityListStatus.textContent = t('reorderCancelled');
});
const locationOption = byId('location-choice');
const searchPanel = byId('search-panel');
const searchForm = byId('city-form');
const cityQuery = byId('city-query');
const searchHint = byId('search-hint');
const searchMessage = byId('search-message');
const cityResults = byId('city-results');
const settingsDialog = byId('settings-dialog');
const sceneDialog = byId('scene-dialog');
const sceneDiscardDialog = byId('scene-discard-dialog');
const sceneList = byId('scene-list');
const sceneListScroll = sceneList.querySelector('.dialog-scroll');
const sceneListToggle = byId('scene-list-toggle');
const sceneSettingsShortcut = byId('scene-settings-shortcut');
const scenePreviewName = byId('scene-preview-name');
const scenePrevious = byId('scene-prev');
const sceneNext = byId('scene-next');
const sceneRandom = byId('scene-random');
const sceneFollowLocalTime = byId('scene-follow-local-time');
const sceneShuffle = byId('scene-shuffle');
const sceneWallpaperTab = byId('scene-wallpaper-tab');
const scenePlaylistTab = byId('scene-playlist-tab');
const sceneSettingsTab = byId('scene-settings-tab');
const sceneTabs = [...byId('scene-tabs').querySelectorAll('[role="tab"]')];
const sceneRotation = byId('scene-rotation');
const sceneRotationCustom = byId('scene-rotation-custom');
const sceneRotationAmount = byId('scene-rotation-amount');
const sceneRotationUnit = byId('scene-rotation-unit');
const sceneRotationError = byId('scene-rotation-error');
const sceneRotationAutoAdd = byId('scene-rotation-auto-add');
const sceneRotationCount = byId('scene-rotation-count');
const sceneRotationOff = byId('scene-rotation-off');
const sceneRotationUnavailable = byId('scene-rotation-unavailable');
const sceneRotationChecks = byId('scene-rotation-checks');
const scenePlaylistUploads = byId('scene-playlist-uploads');
const scenePlaylistUploadCards = byId('scene-playlist-upload-cards');
const scenePlaylistBuiltinCards = byId('scene-playlist-built-in-cards');
const sceneRotationNow = byId('scene-rotation-now');
const sceneApply = byId('scene-apply');
const sceneApplyControls = byId('scene-apply-controls');
const sceneApplyStatus = byId('scene-apply-status');
const sceneUploadInput = byId('scene-upload-input');
const sceneUploadStatus = byId('scene-upload-status');
const sceneGallery = byId('scene-wallpaper-panel');
const sceneUploadedGroup = byId('scene-uploaded-group');
const sceneUploadedCards = byId('scene-uploaded-cards');
const sceneBulkToggle = byId('scene-bulk-delete-toggle');
const sceneBulkActions = byId('scene-bulk-actions');
const sceneBulkCount = byId('scene-bulk-count');
const sceneBulkSelectAll = byId('scene-bulk-select-all');
const sceneBulkDelete = byId('scene-bulk-delete');
let wallpaperBrowseScroll;
const localWallpaperUrls = new Map();
const wallpaperPreloader = createWallpaperPreloader();
const sceneWallpaperEffects = byId('scene-wallpaper-effects');
const sceneBrightness = byId('scene-wallpaper-brightness');
const sceneBlur = byId('scene-wallpaper-blur');
const wallpaperEffectsDraft = new Map();
const sceneDeleteDialog = byId('scene-delete-wallpaper-dialog');
const sceneDeleteTitle = byId('scene-delete-wallpaper-title');
const sceneDeleteName = byId('scene-delete-wallpaper-name');
const sceneDeleteSubmit = byId('scene-delete-wallpaper-submit');
const sceneDeleteCancel = byId('scene-delete-wallpaper-cancel');
const sceneDeleteError = byId('scene-delete-wallpaper-error');
let sceneDeleteTargets = [];
const dialogs = [cityDialog, settingsDialog, sceneDialog];
const saverTools = byId('saver-tools');
const saverEditor = byId('saver-editor');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
// 调试用：`?theme=light|dark` 和 `?period=day|night` 优先于设置，且不写入存储。
const appearanceParams = new URLSearchParams(location.search);
const urlTheme = appearanceParams.get('theme');
const forcedTheme = ['light', 'dark'].includes(urlTheme) ? urlTheme : null;
const urlPeriod = appearanceParams.get('period');
const forcedPeriod = ['day', 'night'].includes(urlPeriod) ? urlPeriod : null;
const glassMotion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
// 桌面端（鼠标/触控板）走滚轮提示，触屏设备仍用「松手返回封面」。
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const mobileForecastLayout = matchMedia('(max-width: 520px), (max-width: 1024px) and (pointer: coarse)');
const motionAllowed = matchMedia('(prefers-reduced-motion: no-preference)');
const supportsGlassEdge = CSS.supports('backdrop-filter', 'blur(1px)') && CSS.supports('mask-composite', 'exclude');
const settingInputs = [...document.querySelectorAll('[data-setting]')];
for (const { id, name, blob } of await loadWallpapers().catch(() => [])) {
  appendWallpaperCard(id, name, URL.createObjectURL(blob));
}
const sceneRadios = [...sceneDialog.querySelectorAll('input[name="scene"]')];
const sceneOptions = sceneRadios.map((radio) => radio.value);
const sceneRotationInputs = sceneRadios.map(appendRotationInput);

function appendWallpaperCard(id, name, url) {
  const value = `upload-${id}`;
  const card = element('div', 'scene-local-card');
  const label = element('label');
  label.dataset.preview = value;
  const radio = element('input');
  radio.type = 'radio';
  radio.name = 'scene';
  radio.value = value;
  const preview = element('img', 'scene-swatch scene-local-swatch');
  preview.alt = '';
  preview.loading = 'lazy';
  preview.src = url;
  const nameLabel = element('span', 'scene-local-name', name);
  nameLabel.id = `${value}-name`;
  nameLabel.title = name;
  const selection = element('div', 'scene-local-selection');
  const selectionLabel = element('label');
  const checkbox = element('input');
  checkbox.type = 'checkbox';
  checkbox.value = value;
  checkbox.setAttribute('aria-labelledby', nameLabel.id);
  selectionLabel.append(checkbox);
  selection.append(selectionLabel);
  const remove = element('button', 'scene-local-delete');
  remove.type = 'button';
  remove.dataset.removeWallpaper = value;
  remove.dataset.i18nLabel = 'sceneDeleteWallpaper';
  remove.setAttribute('aria-label', t('sceneDeleteWallpaper'));
  remove.setAttribute('aria-describedby', nameLabel.id);
  remove.append(icon('trash'));
  label.append(radio, preview, nameLabel);
  card.append(label, remove, selection);
  sceneUploadedCards.append(card);
  sceneUploadedGroup.hidden = false;
  localWallpaperUrls.set(value, url);
  return radio;
}

function appendRotationInput(radio) {
  const source = radio.labels[0];
  const label = element('label', 'scene-playlist-card');
  label.dataset.preview = source.dataset.preview;
  const input = element('input', 'visually-hidden');
  input.type = 'checkbox';
  input.value = radio.value;
  input.id = `scene-playlist-choice-${radio.value}`;
  label.htmlFor = input.id;
  const name = source.lastElementChild.cloneNode(true);
  name.removeAttribute('id');
  const status = element('span', 'scene-playlist-card-status');
  status.setAttribute('aria-hidden', 'true');
  const included = element('span', 'scene-playlist-included', t('scenePlaylistIncluded'));
  included.dataset.i18n = 'scenePlaylistIncluded';
  const excluded = element('span', 'scene-playlist-excluded', t('scenePlaylistExcluded'));
  excluded.dataset.i18n = 'scenePlaylistExcluded';
  status.append(included, excluded);
  const current = element('span', 'scene-playlist-card-current', t('scenePlaylistCurrent'));
  current.dataset.i18n = 'scenePlaylistCurrent';
  current.setAttribute('aria-hidden', 'true');
  label.append(input, source.querySelector('.scene-swatch').cloneNode(true), name, status, current);
  const uploaded = localWallpaperUrls.has(radio.value);
  if (uploaded) scenePlaylistUploads.hidden = false;
  (uploaded ? scenePlaylistUploadCards : scenePlaylistBuiltinCards).append(label);
  return input;
}
const themeColor = document.querySelector('meta[name="theme-color"]');
const defaults = { clock: true, date: true, city: true, temperature: true, forecast: false, compactRange: false, expandedForecast: false, saverExpanded: false, motion: true, performance: false, location: false, unit: 'celsius', dateFormat: 'md', dateSeparator: '/', datePadZero: true, theme: 'system', scene: 'lake', sceneRotationSeconds: 0 };
const interval = 15 * 60 * 1000;
// 浏览器计时器的延迟上限是 32 位有符号整数毫秒。
const maxSceneRotationSeconds = 2_147_483;
const minSceneRotationSeconds = 3;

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
settings.sceneFollowLocalTime = savedSettings?.sceneFollowLocalTime !== false;
if (savedSettings?.scene === 'random' || sceneOptions.includes(savedSettings?.scene)) settings.scene = savedSettings.scene;
const savedRotation = savedSettings?.sceneRotationSeconds;
if (Number.isInteger(savedRotation) && savedRotation > 0 && savedRotation <= maxSceneRotationSeconds) {
  settings.sceneRotationSeconds = Math.max(minSceneRotationSeconds, savedRotation);
}
Object.assign(settings, reconcileRotationPlaylist(sceneOptions, savedSettings));
settings.wallpaperEffects = Object.fromEntries([...localWallpaperUrls.keys()]
  .filter((id) => savedSettings?.wallpaperEffects?.[id])
  .map((id) => [id, normalizeWallpaperEffects(savedSettings.wallpaperEffects[id])]));
// 旧版的随机背景同时控制启动与轮播，迁移已经在使用的随机轮播。
settings.sceneShuffle = typeof savedSettings?.sceneShuffle === 'boolean' ? savedSettings.sceneShuffle
  : settings.scene === 'random' && settings.sceneRotationSeconds > 0;
settings.sceneListExpanded = savedSettings?.sceneListExpanded !== false;
const savedSceneTab = sceneTabs.find((tab) => tab.dataset.sceneTab === savedSettings?.sceneTab);
settings.sceneTab = (savedSceneTab ?? sceneWallpaperTab).dataset.sceneTab;
let activeScene = resolveScene(settings.scene);
const previousScenes = [];
let scenePreview = null;
let sceneGhost;
let sceneGhostCount = 0;
let pendingSceneAppearance;
let appearanceRequestId = 0;
let sceneRotationTimer;
let sceneRotationNeedsRestart = false;
let sceneSaveFeedback = '';
let sceneActionAfterDiscard = null;
const sceneTabScrollPositions = new Map();
// 单位与日期格式等非布尔设置走各自的选项初始化，同样要从存储恢复。
for (const key of ['unit', 'dateFormat', 'dateSeparator']) {
  if (typeof savedSettings?.[key] === 'string') settings[key] = savedSettings[key];
}

const savedCityList = read('city-list');
const legacyCity = read('city');
const cities = Array.isArray(savedCityList?.cities)
  ? [...new Map(savedCityList.cities.filter(isCity).map((place) => [place.id, place])).values()]
  : [];
let city = cities.find((place) => place.id === savedCityList?.activeId) ?? cities[0] ??
  (isCity(legacyCity) ? legacyCity : defaultCity);
if (!cities.length) cities.push(city);
const pinnedCityIds = new Set(Array.isArray(savedCityList?.pinnedIds)
  ? cities.filter(({ id }) => savedCityList.pinnedIds.includes(id)).map(({ id }) => id)
  : []);
cities.sort((a, b) => Number(pinnedCityIds.has(b.id)) - Number(pinnedCityIds.has(a.id)));
let followsLocation = settings.location && savedCityList?.followsLocation === true;
let locationCity = null;
let locationStatus = settings.location ? 'locating' : '';
let locationRequest;
let locationNeedsFocus = false;
let data = null;
let forecastSavedAt;
let status = 'loading';
let lastRequest = 0;
let forecastRequest;
let searchRequest;
let displayedSearchResults = [];
const cityRanges = new Map();
let cityRangeRequest;
const cityNames = new Map();
const cityNameRequests = new Map();
let saver = false;
let forecastExpanded = settings.expandedForecast;
let saverEntering = false;
let saverAnimations = [];
let previewOnly = false;
let saverEditorOrigin = null;
let usedFullscreen = false;
let hideToolsTimer;
let wakeLock;
let requestingWakeLock = false;
let heroVisible = true;
const heroMotionScrollLimit = 24;
let glassFrame = 0;
let themeColorTimer;
let glassPointer;

function weatherCity() {
  return followsLocation ? locationCity : city;
}

function revealLoadedData(node) {
  if (motionAllowed.matches) {
    node.animate([{ opacity: .45, translate: '0 3px' }, { opacity: 1, translate: '0 0' }], {
      duration: 180, easing: 'ease-out',
    });
  }
}

function renderWeatherCity() {
  const target = weatherCity();
  const display = target?.name ? cityForDisplay(target) : { name: t(!target && data ? 'lastLocation' : 'currentLocation') };
  const cityLabel = byId(saver ? 'saver-city' : 'city-label');
  const revealedName = followsLocation && target?.name && cityLabel.textContent !== display.name;
  renderCity(display);
  if (revealedName) revealLoadedData(cityLabel);
}

function render() {
  renderWeatherCity();
  renderForecast({
    data,
    status,
    unit: settings.unit === 'fahrenheit' ? '°F' : '°C',
    dateStyle: { format: settings.dateFormat, separator: settings.dateSeparator, pad: settings.datePadZero },
  });
  updateDaylight();
  applySettings();
}

function updateDaylight() {
  const local = weatherLocalTime();
  updateScenePeriod(local);
  if (!saver) renderDaylight(data?.daily, local);
}

function weatherLocalTime() {
  const timezone = data?.timezone || weatherCity()?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  return cityTime(new Date(), timezone);
}

function updateScenePeriod(local) {
  const followLocalTime = scenePreview ? sceneFollowLocalTime.checked : settings.sceneFollowLocalTime;
  const period = forcedPeriod ?? (followLocalTime
    ? localDayPeriod(local ?? weatherLocalTime(), data)
    : (resolvedTheme() === 'dark' ? 'night' : 'day'));
  if (hero.dataset.period !== period) hero.dataset.period = period;
}

function restoreCachedWeather(target) {
  const now = new Date();
  const cached = followsLocation
    ? readCachedLocationForecast(read, now, target, settings.unit)
    : readCachedForecast(target.id, read, now, settings.unit);
  data = cached?.data ?? null;
  forecastSavedAt = cached?.savedAt;
  return Boolean(cached);
}

async function loadWeather() {
  const requestedCity = weatherCity();
  if (!requestedCity) return;
  forecastRequest?.abort();
  const request = new AbortController();
  const isLocation = followsLocation;
  forecastRequest = request;
  lastRequest = Date.now();
  if (!data) {
    status = restoreCachedWeather(requestedCity) ? 'refreshing' : 'loading';
    render();
  }

  let changed = false;
  try {
    const forecast = await fetchForecast(requestedCity, { signal: request.signal, cache: isLocation ? 'no-store' : 'no-cache', unit: settings.unit });
    if (request.signal.aborted) return;
    changed = JSON.stringify(data) !== JSON.stringify(forecast);
    data = forecast;
    forecastSavedAt = Date.now();
    status = 'ready';
    if (isLocation) {
      save('forecast.location', { area: locationForecastArea(requestedCity), data, savedAt: forecastSavedAt, unit: settings.unit });
    } else {
      save(`forecast.${requestedCity.id}`, { cityId: requestedCity.id, data, savedAt: forecastSavedAt, unit: settings.unit });
    }
  } catch {
    if (request.signal.aborted) return;
    if (!cacheIsUsable(data, forecastSavedAt, new Date())) data = null;
    status = data ? 'cached' : 'error';
  }
  render();
  if (changed && !document.hidden && motionAllowed.matches && !settings.performance) {
    const viewportHeight = window.innerHeight;
    const visible = [...document.querySelectorAll('#temperature-block, #quick-days, #quick-extra-days, #hourly-figure, #daily-list, .conditions-list, .daylight-times')].filter((node) => {
      const { top, bottom, height } = node.getBoundingClientRect();
      return height > 0 && bottom > 0 && top < viewportHeight;
    });
    for (const node of visible) revealLoadedData(node);
  }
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

function resolveScene(preference, previousScene) {
  if (preference !== 'random') return preference;
  const candidates = sceneOptions.filter((scene) => scene !== previousScene);
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function canRunSceneRotation() {
  return settings.sceneRotationSeconds > 0 && !document.hidden && (!sceneDialog.open || sceneList.inert);
}

function recentRotationScenes() {
  const visibleScene = document.documentElement.dataset.scene;
  return visibleScene && visibleScene !== activeScene
    ? [visibleScene, ...previousScenes].slice(0, 2)
    : previousScenes;
}

function nextPlaybackScene(direction = 1, { excluded = settings.sceneRotationExcluded, shuffle = settings.sceneShuffle } = {}) {
  return nextRotationScene(sceneOptions, excluded, activeScene, {
    direction, shuffle, previous: recentRotationScenes(),
  });
}

function scheduleSceneRotation() {
  clearTimeout(sceneRotationTimer);
  if (!canRunSceneRotation()) return;
  const next = nextPlaybackScene();
  if (next === activeScene) return;
  warmWallpaper(next);
  sceneRotationTimer = setTimeout(() => {
    if (canRunSceneRotation()) playScene(next, { automatic: true });
  }, settings.sceneRotationSeconds * 1000);
}

function playScene(scene, appearanceOptions) {
  clearTimeout(sceneRotationTimer);
  // 等壁纸实际应用后再计时，自定义壁纸解码期间保留当前画面。
  sceneRotationNeedsRestart = true;
  activeScene = scene;
  if (sceneDialog.open) previewScene(currentScenePreference(), scene, appearanceOptions);
  else applyAppearance(appearanceOptions);
}

function restartSceneRotationAfterAppearance() {
  if (!sceneRotationNeedsRestart) return;
  sceneRotationNeedsRestart = false;
  scheduleSceneRotation();
}

function sceneAfter(scene, direction) {
  const index = sceneOptions.indexOf(scene);
  return sceneOptions[(index + direction + sceneOptions.length) % sceneOptions.length];
}

function warmWallpaper(scene) {
  const url = localWallpaperUrls.get(scene);
  if (url && !document.hidden && scene !== document.documentElement.dataset.scene) {
    void wallpaperPreloader.prepare(url, 'low').catch(() => {});
  }
}

// 场景切换时旧画面会保留为快照并淡出，需要把快照上的配色变量冻结在切换前的值。
const sceneSnapshotVariables = [
  '--sky-top', '--sky-low', '--glow', '--cloud',
  '--ridge-far', '--ridge-high', '--ridge-mid', '--ridge-low', '--ridge-near',
  '--shore', '--water-top', '--water-bottom', '--water-light',
  '--scene-sunlight', '--scene-moonlight',
  '--tower-frame', '--tower-white', '--pearl-band', '--pearl-rose',
  '--tokyo-orange', '--volcano-ember',
  '--land-hue', '--sky-hue', '--light-hue',
  '--sky-saturation', '--horizon-saturation', '--sky-light', '--horizon-light',
  '--cloud-light', '--far-light', '--detail-light', '--mid-light',
  '--low-light', '--near-light', '--shore-light', '--sky-ink-light',
  '--tower-frame-light', '--tower-white-light', '--pearl-band-light',
  '--pearl-rose-light', '--tokyo-orange-light', '--volcano-ember-light',
];

function clearSceneGhost() {
  if (!sceneGhost) return;
  const ghost = sceneGhost;
  sceneGhost = null;
  pendingSceneAppearance = undefined;
  hero.removeAttribute('data-scene-fading');
  for (const animation of ghost.getAnimations()) animation.cancel();
  ghost.remove();
}

function captureScene() {
  if (!sceneArt?.getClientRects().length) return null;
  const ghost = sceneArt.cloneNode(false);
  ghost.classList.add('scene-ghost');
  // 只复制正在绘制的图层，跳过其他壁纸与未显示的天气效果。
  for (const layer of sceneArt.children) {
    const display = getComputedStyle(layer).display;
    if (layer.localName !== 'defs' && display === 'none') continue;
    const copy = layer.cloneNode(true);
    if (layer.localName !== 'defs') {
      copy.style.display = display;
      const animated = '.motion';
      const originals = layer.querySelectorAll(animated);
      const copies = copy.querySelectorAll(animated);
      for (const [index, node] of originals.entries()) freezeSceneMotion(node, copies[index]);
      if (layer.matches(animated)) freezeSceneMotion(layer, copy);
    }
    ghost.append(copy);
  }
  // 快照要保留旧配色，同时避免与正本重复的渐变和图案 id。
  const prefix = `scene-ghost-${++sceneGhostCount}-`;
  const ids = new Set();
  for (const node of ghost.querySelectorAll('[id]')) {
    ids.add(node.id);
    node.id = prefix + node.id;
  }
  for (const node of ghost.querySelectorAll('*')) {
    for (const attribute of [...node.attributes]) {
      if (!attribute.value.includes('#')) continue;
      attribute.value = attribute.value.replace(/#([\w-]+)/g, (match, id) => (ids.has(id) ? `#${prefix}${id}` : match));
    }
  }
  const computed = getComputedStyle(sceneArt);
  for (const name of sceneSnapshotVariables) {
    const value = computed.getPropertyValue(name);
    if (value) ghost.style.setProperty(name, value);
  }
  return ghost;
}

function freezeSceneMotion(original, copy) {
  const style = getComputedStyle(original);
  copy.style.animation = 'none';
  copy.style.transform = style.transform;
  copy.style.opacity = style.opacity;
}

function applyAppearance({ automatic = false } = {}) {
  const requestId = ++appearanceRequestId;
  pendingSceneAppearance = undefined;
  const scene = scenePreview?.scene ?? activeScene;
  const url = localWallpaperUrls.get(scene);
  if (url && document.documentElement.dataset.scene !== scene) {
    // 等新壁纸解码完再替换，快速连续切换时只应用当前选中的壁纸。
    void wallpaperPreloader.prepare(url).then(() => true, () => false).then((ready) => {
      if (requestId === appearanceRequestId && localWallpaperUrls.get(scene) === url) {
        const visible = document.documentElement.dataset.scene;
        commitAppearance(ready ? scene : (sceneOptions.includes(visible) ? visible : defaults.scene), automatic);
      }
    });
    return;
  }
  commitAppearance(scene, automatic);
}

function resolvedTheme() {
  return forcedTheme ?? (settings.theme === 'system' ? (systemTheme.matches ? 'dark' : 'light') : settings.theme);
}

function commitAppearance(scene, automatic) {
  const root = document.documentElement;
  const theme = resolvedTheme();
  const previousScene = root.dataset.scene;
  const sceneChanged = previousScene !== scene;
  const themeChanged = root.dataset.theme !== theme;
  if (!sceneChanged && !themeChanged) {
    applyWallpaperEffects(scene);
    restartSceneRotationAfterAppearance();
    return;
  }
  const animateScene = Boolean(previousScene && sceneChanged && !hero.hasAttribute('data-paused') &&
    settings.motion && !settings.performance && motionAllowed.matches);
  // 连点时先让当前淡出结束，只保留最后一张待切换的壁纸。
  if (sceneGhost && animateScene && !themeChanged) {
    pendingSceneAppearance = { scene, automatic };
    return;
  }
  clearSceneGhost();
  // 触屏只过渡壁纸和封面遮罩，避免逐帧更新全页配色。
  const animatePalette = animateScene && !themeChanged && finePointer.matches;
  const ghost = animateScene ? captureScene() : null;
  hero.toggleAttribute('data-scene-fading', Boolean(ghost));
  root.toggleAttribute('data-scene-transition', animatePalette);
  if (sceneChanged) {
    if (previousScene) {
      previousScenes.unshift(previousScene);
      if (previousScenes.length > 2) previousScenes.pop();
    }
    const wallpaperUrl = localWallpaperUrls.get(scene);
    root.toggleAttribute('data-local-wallpaper', Boolean(wallpaperUrl));
    if (sceneUploadedImage) {
      sceneUploadedImage.toggleAttribute('hidden', !wallpaperUrl);
      if (wallpaperUrl) sceneUploadedImage.setAttribute('href', wallpaperUrl);
      else sceneUploadedImage.removeAttribute('href');
    }
    applyWallpaperEffects(scene);
    root.dataset.scene = scene;
    byId(`scene-playlist-choice-${previousScene}`)?.removeAttribute('aria-current');
    byId(`scene-playlist-choice-${scene}`)?.setAttribute('aria-current', 'true');
  }
  if (themeChanged) {
    root.dataset.theme = theme;
    updateScenePeriod();
  }
  const updateThemeColor = () => {
    themeColor.content = getComputedStyle(root).backgroundColor;
  };
  // 触屏自动轮播时保留地址栏颜色，避免系统界面跟着壁纸突然换色。
  if (!automatic || finePointer.matches || themeChanged) updateThemeColor();
  clearTimeout(themeColorTimer);
  if (animatePalette) {
    // --ground 还在渐变，等插值结束后再把地址栏主题色同步到最终值。
    themeColorTimer = setTimeout(updateThemeColor, 560);
  }
  if (ghost) {
    sceneArt.after(ghost);
    sceneGhost = ghost;
    const finishFade = () => {
      if (sceneGhost !== ghost) return;
      const next = pendingSceneAppearance;
      clearSceneGhost();
      if (next) commitAppearance(next.scene, next.automatic);
    };
    ghost.addEventListener('animationend', (event) => {
      if (event.target === ghost) finishFade();
    });
    // 动画被浏览器跳过时也要移除快照，避免它一直盖住新场景。
    setTimeout(finishFade, 900);
  }
  restartSceneRotationAfterAppearance();
  if (sceneDialog.open) updateSceneStepper();
}

function wallpaperEffects(scene) {
  return wallpaperEffectsDraft.get(scene) ?? settings.wallpaperEffects[scene] ?? defaultWallpaperEffects;
}

function applyWallpaperEffects(scene) {
  if (!sceneUploadedImage) return;
  const { brightness, blur } = wallpaperEffects(scene);
  if (!localWallpaperUrls.has(scene) || (brightness === 100 && blur === 0)) {
    sceneUploadedImage.removeAttribute('filter');
    return;
  }
  for (const channel of wallpaperBrightnessChannels) channel.setAttribute('slope', brightness / 100);
  wallpaperBlurFilter.setAttribute('stdDeviation', blur);
  sceneUploadedImage.setAttribute('filter', 'url(#local-wallpaper-filter)');
}

function syncWallpaperEffectControls(scene) {
  sceneWallpaperEffects.hidden = !localWallpaperUrls.has(scene);
  if (sceneWallpaperEffects.hidden) return;
  const { brightness, blur } = wallpaperEffects(scene);
  sceneBrightness.value = brightness;
  sceneBlur.value = blur;
  for (const [input, outputId, label] of [
    [sceneBrightness, 'scene-brightness-value', `${brightness}%`],
    [sceneBlur, 'scene-blur-value', `${blur} px`],
  ]) {
    input.setAttribute('aria-valuetext', label);
    byId(outputId).value = label;
  }
}

function previewWallpaperEffects(next) {
  if (sceneWallpaperEffects.hidden || !scenePreview) return;
  const { scene } = scenePreview;
  const saved = settings.wallpaperEffects[scene] ?? defaultWallpaperEffects;
  if (next.brightness === saved.brightness && next.blur === saved.blur) wallpaperEffectsDraft.delete(scene);
  else wallpaperEffectsDraft.set(scene, next);
  syncWallpaperEffectControls(scene);
  applyWallpaperEffects(scene);
  updateSceneApply();
}

if (sceneUploadedImage) {
  new ResizeObserver(() => {
    if (!hero.clientWidth || !hero.clientHeight) return;
    // 和外层 SVG 的居中裁切对齐，竖图在手机上可按完整高度显示。
    const ratio = hero.clientWidth / hero.clientHeight;
    const width = Math.min(1600, 1000 * ratio);
    const height = Math.min(1000, 1600 / ratio);
    sceneUploadedImage.setAttribute('x', (1600 - width) / 2);
    sceneUploadedImage.setAttribute('y', (1000 - height) / 2);
    sceneUploadedImage.setAttribute('width', width);
    sceneUploadedImage.setAttribute('height', height);
  }).observe(hero, { box: 'border-box' });
}

function showSelectedScene() {
  if (sceneList.inert || sceneWallpaperTab.getAttribute('aria-selected') !== 'true' || sceneBulkToggle.hidden) return;
  const selected = sceneRadios.find((radio) => radio.value === scenePreview?.scene);
  selected?.closest('label').scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function syncSceneSelection(preference) {
  sceneRandom.checked = preference === 'random';
  for (const radio of sceneRadios) radio.checked = radio.value === preference;
}

function previewScene(preference, scene, appearanceOptions) {
  scenePreview = { scene };
  syncSceneSelection(preference);
  const name = sceneRadios.find((radio) => radio.value === scene).labels[0].lastElementChild.textContent;
  const local = localWallpaperUrls.has(scene);
  scenePreviewName.textContent = name;
  scenePreviewName.classList.toggle('scene-local-name', local);
  if (local) scenePreviewName.title = name;
  else scenePreviewName.removeAttribute('title');
  syncWallpaperEffectControls(scene);
  applyAppearance(appearanceOptions);
  warmWallpaper(sceneAfter(scene, 1));
  warmWallpaper(sceneAfter(scene, -1));
  updateRotationPool();
}

function selectScene(preference, scene = resolveScene(preference)) {
  activeScene = scene;
  if (settings.scene !== preference) {
    settings.scene = preference;
    save('settings', settings);
  }
  previewScene(preference, scene);
}

function sceneStepperPlayback() {
  if (sceneList.inert) {
    return settings.sceneRotationSeconds > 0
      ? { excluded: settings.sceneRotationExcluded, shuffle: settings.sceneShuffle }
      : null;
  }
  if (scenePlaylistTab.getAttribute('aria-selected') === 'true') {
    return { excluded: readRotationExcluded(), shuffle: sceneShuffle.checked };
  }
  return null;
}

function updateSceneStepper() {
  const playback = sceneStepperPlayback();
  const shuffling = playback?.shuffle ?? false;
  const canStep = !playback || rotationCandidates(
    sceneOptions, playback.excluded, activeScene, shuffling ? recentRotationScenes() : [],
  ).length > 0;
  scenePrevious.hidden = shuffling;
  sceneNext.hidden = shuffling;
  sceneRotationNow.hidden = !shuffling;
  scenePrevious.disabled = !canStep;
  sceneNext.disabled = !canStep;
  sceneRotationNow.disabled = !canStep;
}

function stepScene(direction) {
  const playback = sceneStepperPlayback();
  if (playback) {
    const next = nextPlaybackScene(direction, playback);
    if (next !== activeScene) playScene(next);
    return;
  }
  selectScene(sceneAfter(scenePreview.scene, direction));
  showSelectedScene();
}

async function uploadWallpaper(file) {
  sceneUploadInput.disabled = true;
  sceneUploadStatus.textContent = t('sceneUploading');
  let url;
  try {
    const type = await wallpaperMimeType(file);
    if (!type) {
      sceneUploadStatus.textContent = t('sceneUploadInvalid');
      return;
    }
    const blob = file.slice(0, file.size, type);
    url = URL.createObjectURL(blob);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      sceneUploadStatus.textContent = t('sceneUploadInvalid');
      return;
    }
    const id = await saveWallpaper(blob, file.name);
    const radio = appendWallpaperCard(id, file.name, url);
    url = null;
    sceneRadios.push(radio);
    sceneOptions.push(radio.value);
    Object.assign(settings, reconcileRotationPlaylist([radio.value], settings));
    save('settings', settings);
    const rotationInput = appendRotationInput(radio);
    rotationInput.checked = !settings.sceneRotationExcluded.includes(radio.value);
    sceneRotationInputs.push(rotationInput);
    if (sceneDialog.open && scenePreview) {
      selectScene(radio.value);
      showSelectedScene();
    }
    scheduleSceneRotation();
    sceneUploadStatus.textContent = t('sceneUploadAdded');
  } catch {
    sceneUploadStatus.textContent = t('sceneUploadStorage');
  } finally {
    if (url) URL.revokeObjectURL(url);
    sceneUploadInput.disabled = false;
  }
}

function unregisterWallpapers(values) {
  const removed = new Set(values);
  for (const value of removed) {
    const index = sceneOptions.indexOf(value);
    const url = localWallpaperUrls.get(value);
    const [radio] = sceneRadios.splice(index, 1);
    const [rotation] = sceneRotationInputs.splice(index, 1);
    radio.closest('.scene-local-card').remove();
    rotation.closest('label').remove();
    sceneOptions.splice(index, 1);
    localWallpaperUrls.delete(value);
    wallpaperPreloader.forget(url);
    wallpaperEffectsDraft.delete(value);
    delete settings.wallpaperEffects[value];
    // 旧背景淡出期间仍需读取已删除壁纸的内存地址。
    setTimeout(() => URL.revokeObjectURL(url), 900);
  }
  settings.sceneRotationKnown = settings.sceneRotationKnown.filter((scene) => !removed.has(scene));
  settings.sceneRotationExcluded = settings.sceneRotationExcluded.filter((scene) => !removed.has(scene));
  sceneUploadedGroup.hidden = localWallpaperUrls.size === 0;
  scenePlaylistUploads.hidden = sceneUploadedGroup.hidden;
  if (removed.has(settings.scene)) settings.scene = defaults.scene;
  if (removed.has(activeScene)) activeScene = resolveScene(settings.scene);
  if (removed.has(scenePreview?.scene)) previewScene(currentScenePreference(), activeScene);
  else updateRotationPool();
  save('settings', settings);
}

function updateBulkWallpaperSelection() {
  const count = sceneUploadedCards.querySelectorAll('.scene-local-selection input:checked').length;
  sceneBulkCount.textContent = t('sceneBulkSelectedCount', { count });
  sceneBulkDelete.disabled = count === 0;
}

function setBulkWallpaperMode(managing) {
  if (sceneBulkToggle.hidden === managing) return;
  if (managing) wallpaperBrowseScroll = { left: sceneGallery.scrollLeft, top: sceneListScroll.scrollTop };
  sceneGallery.toggleAttribute('data-managing-uploads', managing);
  sceneBulkToggle.hidden = managing;
  sceneBulkActions.hidden = !managing;
  if (managing) {
    sceneGallery.scrollLeft = 0;
    sceneListScroll.scrollTop = 0;
  } else {
    for (const input of sceneUploadedCards.querySelectorAll('.scene-local-selection input:checked')) input.checked = false;
    sceneGallery.scrollLeft = wallpaperBrowseScroll.left;
    sceneListScroll.scrollTop = wallpaperBrowseScroll.top;
  }
  updateBulkWallpaperSelection();
}

function currentScenePreference() {
  return settings.scene === 'random' ? 'random' : activeScene;
}

function updateRotationValidity() {
  const tooShort = sceneRotation.value === 'custom'
    && sceneRotationAmount.valueAsNumber * Number(sceneRotationUnit.value) < minSceneRotationSeconds;
  const message = tooShort ? t('sceneRotationMinimum') : '';
  sceneRotationAmount.setCustomValidity(message);
  if (tooShort) sceneRotationAmount.setAttribute('aria-invalid', 'true');
  else sceneRotationAmount.removeAttribute('aria-invalid');
  sceneRotationError.textContent = message;
  sceneRotationError.hidden = !message;
  updateSceneApply();
}

function flashRotationError() {
  if (!settings.motion || !motionAllowed.matches) return;
  sceneRotationError.removeAttribute('data-flash');
  // 强制重排，让连续点击时也能重新播放高亮动画。
  void sceneRotationError.offsetWidth;
  sceneRotationError.setAttribute('data-flash', '');
}

function updateRotationFields() {
  const custom = sceneRotation.value === 'custom';
  sceneRotationCustom.hidden = !custom;
  sceneRotationAmount.disabled = !custom;
  const unit = Number(sceneRotationUnit.value);
  sceneRotationAmount.min = String(Math.ceil(minSceneRotationSeconds / unit));
  sceneRotationAmount.max = String(Math.floor(maxSceneRotationSeconds / unit));
  updateRotationValidity();
}

function resetSceneSettingsDraft() {
  if (sceneSaveFeedback === 'sceneSaveError') sceneSaveFeedback = '';
  sceneFollowLocalTime.checked = settings.sceneFollowLocalTime;
  wallpaperEffectsDraft.clear();
  const seconds = settings.sceneRotationSeconds;
  sceneRotation.value = String(seconds);
  if (!sceneRotation.value) {
    sceneRotation.value = 'custom';
    const unit = seconds % 3600 === 0 ? 3600 : seconds % 60 === 0 ? 60 : 1;
    sceneRotationUnit.value = String(unit);
    sceneRotationAmount.value = String(seconds / unit);
  } else {
    sceneRotationUnit.value = '60';
    sceneRotationAmount.value = '10';
  }
  updateRotationFields();
  sceneShuffle.checked = settings.sceneShuffle;
  sceneRotationAutoAdd.checked = settings.sceneRotationAutoAdd;
  for (const input of sceneRotationInputs) input.checked = !settings.sceneRotationExcluded.includes(input.value);
  updateRotationPool();
}

function readRotationExcluded() {
  return sceneRotationInputs.filter((input) => !input.checked).map((input) => input.value);
}

function updateRotationPool() {
  const excluded = readRotationExcluded();
  const selected = sceneOptions.length - excluded.length;
  const previous = sceneShuffle.checked ? recentRotationScenes() : [];
  const canRotate = rotationCandidates(sceneOptions, excluded, scenePreview?.scene, previous).length > 0;
  const count = t('sceneRotationPoolCount', { selected, total: sceneOptions.length });
  if (sceneRotationCount.textContent !== count) sceneRotationCount.textContent = count;
  const rotationOff = sceneRotation.value === '0';
  sceneRotationOff.hidden = !rotationOff;
  sceneRotationUnavailable.hidden = rotationOff || canRotate;
  updateSceneApply();
  updateSceneStepper();
}

function readSceneRotation() {
  return sceneRotation.value === 'custom'
    ? sceneRotationAmount.valueAsNumber * Number(sceneRotationUnit.value)
    : Number(sceneRotation.value);
}

function hasSceneSettingsChanges() {
  return scenePreview && (readSceneRotation() !== settings.sceneRotationSeconds
    || sceneShuffle.checked !== settings.sceneShuffle
    || sceneRotationAutoAdd.checked !== settings.sceneRotationAutoAdd
    || sceneFollowLocalTime.checked !== settings.sceneFollowLocalTime
    || wallpaperEffectsDraft.size > 0
    || sceneRotationInputs.some((input) => !input.checked !== settings.sceneRotationExcluded.includes(input.value)));
}

function updateSceneApply() {
  const dirty = Boolean(hasSceneSettingsChanges());
  const saved = !dirty && sceneSaveFeedback === 'sceneApplied';
  const failed = dirty && sceneSaveFeedback === 'sceneSaveError';
  sceneApplyControls.hidden = sceneWallpaperTab.getAttribute('aria-selected') === 'true';
  sceneApply.setAttribute('aria-disabled', String(!dirty));
  const label = t(saved ? 'sceneApplied' : 'sceneApply');
  if (sceneApply.textContent !== label) sceneApply.textContent = label;
  const message = saved || failed ? t(sceneSaveFeedback) : '';
  sceneApplyStatus.classList.toggle('visually-hidden', !failed);
  if (sceneApplyStatus.textContent !== message) sceneApplyStatus.textContent = message;
}

function requestSceneClose(afterClose) {
  const close = () => {
    sceneDialog.close();
    afterClose?.();
  };
  if (hasSceneSettingsChanges()) confirmSceneDiscard(close);
  else close();
}

function confirmSceneDiscard(action, focusOnCancel) {
  if (sceneDiscardDialog.open) return;
  sceneActionAfterDiscard = action;
  // 取消切换时，让原生弹窗把焦点还给当前页签。
  focusOnCancel?.focus({ preventScroll: true });
  sceneDiscardDialog.showModal();
}

function applySettings() {
  document.documentElement.toggleAttribute('data-performance', settings.performance);
  if (settings.performance) clearSceneGhost();
  applyAppearance();
  hero.dataset.motion = settings.motion ? 'on' : 'off';
  byId('city-button').hidden = saver;
  byId('saver-city-display').hidden = !saver || !settings.city;
  byId('temperature-block').hidden = saver && !settings.temperature;
  byId('today-range-full').classList.toggle('visually-hidden', settings.compactRange);
  byId('today-range-compact').hidden = !settings.compactRange;
  // 屏保与普通模式的默认展开互不影响。
  setForecastExpanded(forecastExpanded);
  byId('weather-message').hidden = status !== 'cached' || (saver && !settings.temperature);
  syncForecastVisibility();
  saverEditor.querySelector('input[name="saverExpanded"]').disabled = !settings.forecast;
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

function setSaver(active, focusExit = false) {
  saver = active;
  forecastExpanded = active ? settings.saverExpanded : settings.expandedForecast;
  document.body.toggleAttribute('data-saver', active);
  saverTools.hidden = !active;
  detailsSection.hidden = active;
  applySettings();
  hero.scrollTop = 0;

  if (active) {
    hero.scrollIntoView({ behavior: 'instant' });
    revealTools();
    if (focusExit) byId('exit-saver').focus({ preventScroll: true });
    return;
  }

  if (settingsDialog.open) settingsDialog.close();
  saverEditor.hidden = true;
  saverEditor.inert = false;
  delete saverEditor.dataset.closing;
  previewOnly = false;
  clearTimeout(hideToolsTimer);
  delete saverTools.dataset.active;
  wakeLock?.release().catch(() => {});
  wakeLock = null;
  updateDaylight();
  byId('enter-saver').focus({ preventScroll: true });
}

function transitionSaver(active, focusExit = false) {
  for (const animation of saverAnimations) animation.cancel();
  saverAnimations = [];
  setSaver(active, focusExit);
  if (!settings.motion || !motionAllowed.matches) return;
  const weather = hero.querySelector('.hero-bottom');
  // 只补间可见的前景，背景持续显示，切换时仍可点按控件。
  const moving = settings.performance ? [weather] :
    [weather, ...(active ? [saverTools, byId('saver-clock')] : [hero.querySelector('.hero-header')])];
  const frames = settings.performance
    ? [{ opacity: .55 }, { opacity: 1 }]
    : [{ opacity: .25, translate: '0 8px' }, { opacity: 1, translate: '0 0' }];
  const timing = { duration: settings.performance ? 140 : 230, easing: 'cubic-bezier(.22, .68, .27, 1)' };
  saverAnimations = moving.filter((element) => !element.hidden).map((element) => element.animate(frames, timing));
}

async function enterSaver(event) {
  if (saverEntering || saver) return;
  saverEntering = true;
  try {
    if (document.fullscreenEnabled) {
      await document.documentElement.requestFullscreen().catch(() => {});
    }
    transitionSaver(true, event.detail === 0);
    void keepScreenAwake();
  } finally {
    saverEntering = false;
  }
}

function exitSaver() {
  if (document.fullscreenElement === document.documentElement) {
    document.exitFullscreen().catch(() => transitionSaver(false));
    return;
  }
  transitionSaver(false);
}

function openSaverEditor(event) {
  // 记住打开编辑器的按钮，关闭时焦点回到原处（封面按钮或屏保工具栏按钮）。
  saverEditorOrigin = event?.currentTarget ?? null;
  previewOnly = !saver;
  settingsDialog.close();
  if (previewOnly) setSaver(true);
  saverTools.hidden = true;
  saverEditor.hidden = false;
  byId('saver-edit-done').focus({ preventScroll: true });
}

async function closeSaverEditor() {
  if (saverEditor.hidden || saverEditor.inert) return;
  saverEditor.inert = true;
  saverEditor.dataset.closing = '';
  const animations = saverEditor.getAnimations();
  if (animations.length) {
    await Promise.allSettled(animations.map((animation) => animation.finished));
    if (!saverEditor.hasAttribute('data-closing')) return;
  }
  saverEditor.hidden = true;
  saverEditor.inert = false;
  delete saverEditor.dataset.closing;
  if (previewOnly) {
    setSaver(false);
    // 从显示设置进入预览：关闭编辑器后焦点回到封面上的设置按钮。
    document.querySelector('.hero-actions .settings-trigger').focus({ preventScroll: true });
    return;
  }
  saverTools.hidden = false;
  revealTools();
  // 来源按钮可能随工具栏一起重新显现，直接回到它，否则回落到设置按钮。
  (saverEditorOrigin?.isConnected ? saverEditorOrigin : saverTools.querySelector('.settings-trigger')).focus({ preventScroll: true });
}

function updateMotion() {
  const leavingHero = !saver && window.scrollY > heroMotionScrollLimit;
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

function saveCities() {
  save('city-list', { cities, activeId: city.id, followsLocation, pinnedIds: [...pinnedCityIds] });
}

function cityForDisplay(place) {
  const language = locale();
  const translated = cityNames.get(`${language}.${place.id}`);
  if (translated) return translated;
  if (place.locale === language || !language.startsWith('zh') || (place.locale && !place.locale.startsWith('zh'))) return place;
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
  forecastSavedAt = undefined;
  if (target) {
    void loadWeather();
  } else {
    const locating = locationStatus === 'locating';
    const canUseLastLocation = locating || ['locationUnavailable', 'locationTimeout'].includes(locationStatus);
    const cached = canUseLastLocation && restoreCachedWeather(null);
    status = locating ? (cached ? 'refreshing' : 'loading') : (cached ? 'cached' : 'error');
    render();
  }
}

function renderLocation() {
  const message = locationStatus ? t(locationStatus) : '';
  const locating = ['locating', 'namingLocation'].includes(locationStatus);
  const locationPending = followsLocation && locating;
  hero.toggleAttribute('data-location-pending', locationPending);
  byId('saver-location-pin').toggleAttribute('hidden', !locationPending);
  byId('location-detail').inert = !settings.location;
  const name = locationCity?.name ? cityForDisplay(locationCity).name : '';
  // 定位与查询城市名进行中，城市名位置直接显示占位提示；失败等原因仍走状态行。
  const placeholder = locating ? message : '';
  const nameNode = byId('location-name');
  if (nameNode.textContent !== (name || placeholder)) {
    nameNode.textContent = name || placeholder;
    if (name && cityDialog.open) revealLoadedData(nameNode);
  }
  nameNode.toggleAttribute('data-loading', Boolean(placeholder));
  locationOption.toggleAttribute('data-loading', locating);
  if (followsLocation) locationOption.setAttribute('aria-current', 'true');
  else locationOption.removeAttribute('aria-current');
  byId('location-choice-active').hidden = !followsLocation;

  const activeMessage = followsLocation && (!saver || settings.city) ? message : '';
  const temperatureBlock = byId('temperature-block');
  const loadingWeather = followsLocation && !data && status === 'loading';
  temperatureBlock.toggleAttribute('data-location-loading', loadingWeather);
  byId('current-condition').toggleAttribute('data-loading', loadingWeather && !locating);
  const weatherStatus = byId('location-weather-status');
  weatherStatus.classList.toggle('visually-hidden', locating);
  weatherStatus.hidden = !activeMessage;
  for (const [node, text] of [
    [weatherStatus, activeMessage],
    [byId('location-city-status'), locating ? '' : message],
  ]) {
    if (node.textContent !== text) node.textContent = text;
    node.toggleAttribute('data-loading', node !== weatherStatus && Boolean(text) && locating);
  }
}

function locationFailed(issue) {
  const previous = weatherCity();
  locationCity = null;
  locationStatus = issue;
  if (issue === 'locationDenied') save('forecast.location', null);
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
    const language = locale();
    const needsName = !locationCity.name || locationCity.locale !== language;
    locationStatus = needsName ? 'namingLocation' : '';
    if (followsLocation) {
      changeWeatherTarget(previous);
      if (Date.now() - lastRequest >= interval) void loadWeather();
    }
    renderLocation();

    if (needsName) {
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
  save('forecast.location', null);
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

function updateUnitSetting() {
  // 单位变化让已有数据和城市气温缓存全部过期，按新单位重新拉取；缓存按单位区分，旧单位数据不会被误用。
  data = null;
  forecastSavedAt = undefined;
  cityRanges.clear();
  void loadWeather();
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

function currentCityRange(id) {
  const range = cityRanges.get(id);
  const now = new Date();
  return range && now.getTime() - range.savedAt < interval && range.date === cityTime(now, range.timezone).date
    ? range
    : null;
}

function renderCityRange(node, id) {
  const range = currentCityRange(id);
  const wasLoading = node.hasAttribute('data-loading');
  const loading = !range && Boolean(cityRangeRequest);
  node.toggleAttribute('data-loading', loading);
  if (!range || (!Number.isFinite(range.high) && !Number.isFinite(range.low))) {
    node.textContent = t(loading ? 'loadingCityRange' : 'noCityRange');
    return;
  }
  const high = degrees(range.high);
  const low = degrees(range.low);
  const values = element('span', 'city-card-range-values');
  values.setAttribute('aria-hidden', 'true');
  values.append(element('strong', null, high), ' / ', element('span', 'low', low));
  node.replaceChildren(values, element('span', 'visually-hidden', t('range', { high, low })));
  if (wasLoading) revealLoadedData(node);
}

function renderCityRanges() {
  for (const row of savedCitiesList.children) {
    renderCityRange(row.querySelector('.city-card-range'), Number(row.dataset.cityId));
  }
}

async function loadCityRanges() {
  cityRangeRequest?.abort();
  const missing = cities.filter(({ id }) => !currentCityRange(id));
  if (!missing.length) return;
  const request = new AbortController();
  cityRangeRequest = request;
  renderCityRanges();
  try {
    for (let offset = 0; offset < missing.length; offset += 24) {
      const batch = missing.slice(offset, offset + 24);
      try {
        const ranges = await fetchCityRanges(batch, { signal: request.signal, unit: settings.unit });
        request.signal.throwIfAborted();
        for (const [id, range] of ranges) {
          if (cities.some((place) => place.id === id)) cityRanges.set(id, { ...range, savedAt: Date.now() });
        }
        renderCityRanges();
      } catch {
        if (request.signal.aborted) return;
        // 其余批次仍可加载，失败项收尾时显示暂不可用。
      }
    }
  } finally {
    if (cityRangeRequest === request) {
      cityRangeRequest = null;
      if (cityDialog.open) renderCityRanges();
    }
  }
}

function settleRow(row, releasedRect) {
  if (!motionAllowed.matches || settings.performance || !releasedRect) return;
  const finish = row.getBoundingClientRect();
  const x = releasedRect.left - finish.left;
  const y = releasedRect.top - finish.top;
  if (x || y) row.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { duration: 150, easing: 'ease-out' });
}

function moveSavedCity(row, before, button, releasedRect, committed = false) {
  const rows = [...savedCitiesList.children];
  const index = rows.indexOf(row);
  let place;
  let next;
  if (committed) {
    // 拖拽期间卡片已实时插入最终位置，这里只需同步数据顺序。
    place = cities.find((item) => String(item.id) === row.dataset.cityId);
    next = index;
    if (!place) return false;
    if (cities[next] === place) {
      // 放回了原位置：只让卡片落回槽位，不改动数据。
      settleRow(row, releasedRect);
      return false;
    }
  } else {
    if (before === row || before === row.nextElementSibling) return false;
    const destination = before ? rows.indexOf(before) : rows.length;
    next = destination > index ? destination - 1 : destination;
    place = cities[index];
  }
  const hadFocus = button === document.activeElement;
  const positions = motionAllowed.matches && !settings.performance && !committed ? rows.map((item) => item.getBoundingClientRect()) : [];
  if (!committed) for (const item of rows) item.getAnimations().forEach((animation) => animation.cancel());

  if (committed) {
    cities.splice(cities.indexOf(place), 1);
    cities.splice(next, 0, place);
    settleRow(row, releasedRect);
  } else {
    cities.splice(index, 1);
    cities.splice(next, 0, place);
    if (typeof savedCitiesList.moveBefore === 'function') savedCitiesList.moveBefore(row, before);
    else savedCitiesList.insertBefore(row, before);
  }
  row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (hadFocus) button.focus({ preventScroll: true });
  updateCityOrderButtons();
  saveCities();
  cityListStatus.textContent = t('movedPlace', { place: cityForDisplay(place).name, position: next + 1, count: cities.length });
  positions.forEach((rect, oldIndex) => {
    const item = rows[oldIndex];
    const start = item === row && releasedRect ? releasedRect : rect;
    const finish = item.getBoundingClientRect();
    const x = start.left - finish.left;
    const y = start.top - finish.top;
    if (x || y) item.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { duration: 150, easing: 'ease-out' });
  });
  return true;
}

function setPinButton(row, button, pinned) {
  row.toggleAttribute('data-pinned', pinned);
  button.setAttribute('aria-pressed', String(pinned));
  button.title = t(pinned ? 'unpinCity' : 'pinCity');
}

function toggleCityPin(place, row, button) {
  cancelCityDrag();
  const pinned = !pinnedCityIds.has(place.id);
  const before = pinned ? savedCitiesList.firstElementChild :
    [...savedCitiesList.children].find((item) => item !== row && !item.hasAttribute('data-pinned')) ?? null;
  if (pinned) pinnedCityIds.add(place.id);
  else pinnedCityIds.delete(place.id);
  setPinButton(row, button, pinned);
  if (!moveSavedCity(row, before, button)) {
    updateCityOrderButtons();
    saveCities();
  }
  cityListStatus.textContent = t(pinned ? 'pinnedPlace' : 'unpinnedPlace', { place: cityForDisplay(place).name });
}

function cityOrderNeighbor(row, backwards) {
  const neighbor = backwards ? row.previousElementSibling : row.nextElementSibling;
  return neighbor?.hasAttribute('data-pinned') === row.hasAttribute('data-pinned') ? neighbor : null;
}

function updateCityOrderButtons() {
  for (const row of savedCitiesList.children) {
    const handle = row.querySelector('.city-drag-handle');
    const controls = row.querySelector('.city-order-buttons');
    const [up, down] = controls.children;
    const focused = controls.contains(document.activeElement) ? document.activeElement : null;
    up.disabled = !cityOrderNeighbor(row, true);
    down.disabled = !cityOrderNeighbor(row, false);
    handle.disabled = up.disabled && down.disabled;
    if (handle.disabled) {
      controls.hidden = true;
      handle.setAttribute('aria-expanded', 'false');
    }
    if (focused?.disabled) {
      const fallback = handle.disabled ? row.querySelector('.city-card-select') : up.disabled ? down : up;
      fallback.focus({ preventScroll: true });
    }
  }
}

function showSavedCities() {
  cancelCityDrag();
  savedCitiesList.replaceChildren(...cities.map((place) => {
    const row = element('li');
    row.dataset.cityId = place.id;
    const display = cityForDisplay(place);
    const choice = element('button', 'city-card-select');
    choice.type = 'button';
    choice.append(cityLocation(display));
    if (!followsLocation && place.id === city.id) choice.setAttribute('aria-current', 'true');
    const range = element('span', 'city-card-range');
    renderCityRange(range, place.id);
    choice.append(range);
    choice.addEventListener('click', () => selectCity(place));

    const actions = element('div', 'city-card-actions');
    const handle = element('button', 'city-drag-handle');
    handle.type = 'button';
    handle.dataset.cityAction = 'reorderPlace';
    handle.title = t('reorderPlace', { place: display.name });
    handle.setAttribute('aria-describedby', 'city-order-help');
    handle.setAttribute('aria-controls', `city-order-${place.id}`);
    handle.setAttribute('aria-expanded', 'false');
    handle.append(icon('grip'));
    const orderButtons = element('div', 'city-order-buttons');
    orderButtons.id = `city-order-${place.id}`;
    orderButtons.hidden = true;
    const moveByOne = (backward, button) => {
      cancelCityDrag();
      const neighbor = cityOrderNeighbor(row, backward);
      if (neighbor) moveSavedCity(row, backward ? neighbor : neighbor.nextElementSibling, button);
    };
    for (const [backward, label] of [[true, 'moveCityUp'], [false, 'moveCityDown']]) {
      const step = element('button', '', t(label));
      step.type = 'button';
      step.dataset.i18n = label;
      step.addEventListener('click', () => moveByOne(backward, step));
      orderButtons.append(step);
    }
    handle.addEventListener('click', () => {
      const open = orderButtons.hidden;
      for (const other of savedCitiesList.querySelectorAll('.city-order-buttons:not([hidden])')) {
        other.hidden = true;
        other.previousElementSibling.querySelector('.city-drag-handle').setAttribute('aria-expanded', 'false');
      }
      orderButtons.hidden = !open;
      handle.setAttribute('aria-expanded', String(open));
    });
    handle.addEventListener('keydown', (event) => {
      const backward = ['ArrowUp', 'ArrowLeft'].includes(event.key);
      if (!backward && !['ArrowDown', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      moveByOne(backward, handle);
    });
    const pin = element('button', 'city-pin');
    pin.type = 'button';
    pin.dataset.cityAction = 'pinPlace';
    pin.append(icon('pushpin'));
    setPinButton(row, pin, pinnedCityIds.has(place.id));
    pin.addEventListener('click', () => toggleCityPin(place, row, pin));

    const remove = element('button', 'city-remove');
    remove.type = 'button';
    remove.dataset.cityAction = 'removePlace';
    remove.title = t('removeCity');
    remove.disabled = cities.length === 1;
    remove.append(icon('close'));
    remove.addEventListener('click', () => {
      const previous = weatherCity();
      const index = cities.indexOf(place);
      cities.splice(index, 1);
      pinnedCityIds.delete(place.id);
      cityRanges.delete(place.id);
      if (place.id === city.id) city = cities[0];
      saveCities();
      if (!followsLocation) {
        refreshCityName(city);
        changeWeatherTarget(previous);
      }
      showSavedCities();
      showSearchResults(displayedSearchResults);
      savedCitiesList.children[Math.min(index, cities.length - 1)].querySelector('.city-card-select').focus();
      cityListStatus.textContent = t('removedPlace', { place: cityForDisplay(place).name });
    });
    actions.append(handle, pin, remove);
    row.append(choice, actions, orderButtons);
    labelCityActions(row, display);
    return row;
  }));
  updateCityOrderButtons();
}

function setSearchPanelOpen(open) {
  if (open) cancelCityDrag();
  cityAddToggle.setAttribute('aria-expanded', String(open));
  const label = cityAddToggle.querySelector('[data-i18n]');
  label.dataset.i18n = open ? 'closeCitySearch' : 'addCityTitle';
  label.textContent = t(label.dataset.i18n);
  searchPanel.inert = !open;
  searchPanel.hidden = !open;
  if (open) {
    searchForm.reset();
    resetSearch();
  } else {
    searchRequest?.abort();
  }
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
  cityResults.replaceChildren(...rows);
  cityResults.hidden = !rows.length;
}

function updateSearchMessage(message = '') {
  searchHint.hidden = Boolean(message);
  searchMessage.textContent = message;
}

function resetSearch() {
  searchRequest?.abort();
  showSearchResults([]);
  cityQuery.removeAttribute('aria-invalid');
  updateSearchMessage();
}

async function handleSearch(event) {
  event.preventDefault();
  if (searchPanel.hidden) return;
  resetSearch();
  const query = cityQuery.value.trim();
  if (Array.from(query).length < 2) {
    cityQuery.setAttribute('aria-invalid', 'true');
    updateSearchMessage(t('searchTooShort'));
    return;
  }
  const request = new AbortController();
  searchRequest = request;
  updateSearchMessage(t('searching'));
  try {
    const results = await searchCities(query, { locale: locale(), signal: request.signal });
    if (request.signal.aborted) return;
    showSearchResults(results);
    updateSearchMessage(results.length
      ? t(results.length === 1 ? 'foundOne' : 'foundMany', { count: results.length })
      : t('searchNoResults', { query }));
  } catch {
    if (!request.signal.aborted) updateSearchMessage(t('searchError'));
  }
}

for (const dialog of dialogs) {
  const dismiss = dialog === sceneDialog ? () => requestSceneClose() : () => dialog.close();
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
byId('city-button').addEventListener('click', () => {
  setSearchPanelOpen(false);
  cityListStatus.textContent = '';
  showSavedCities();
  cityDialog.showModal();
  cities.forEach(refreshCityName);
  void loadCityRanges();
});
cityAddToggle.addEventListener('click', () => {
  const open = searchPanel.hidden;
  setSearchPanelOpen(open);
  cityDialog.querySelector('.dialog-scroll').scrollTop = 0;
  (open ? cityQuery : cityAddToggle).focus({ preventScroll: true });
});
locationOption.addEventListener('click', () => {
  const previous = weatherCity();
  if (!followsLocation) {
    followsLocation = true;
    saveCities();
  }
  // 尚无定位结果时，选择定位城市即触发一次检测，成功后自动加载对应天气。
  if (locationCity) changeWeatherTarget(previous);
  else void refreshLocation();
  renderLocation();
  cityDialog.close();
});
searchForm.addEventListener('submit', handleSearch);
cityQuery.addEventListener('input', resetSearch);
cityDialog.addEventListener('close', () => {
  if (cityDialog.open) return;
  searchRequest?.abort();
  cityRangeRequest?.abort();
  cityRangeRequest = null;
});

document.querySelectorAll('.settings-trigger').forEach((button) => {
  button.addEventListener('click', () => settingsDialog.showModal());
});
settingsDialog.addEventListener('close', revealTools);
function openSceneDialog({ tab = sceneTabs.find((option) => option.dataset.sceneTab === settings.sceneTab), expanded = settings.sceneListExpanded } = {}) {
  resetSceneSettingsDraft();
  previewScene(currentScenePreference(), activeScene);
  selectSceneTab(tab);
  setSceneListExpanded(expanded);
  sceneDialog.showModal();
  if (!sceneList.inert) scheduleSceneRotation();
  showSelectedScene();
}
document.querySelectorAll('.scene-trigger').forEach((button) => {
  button.addEventListener('click', () => openSceneDialog());
});
byId('settings-open-background').addEventListener('click', () => {
  settingsDialog.close();
  openSceneDialog({ tab: sceneSettingsTab, expanded: true });
  sceneListScroll.scrollTop = 0;
});
byId('scene-open-display').addEventListener('click', () => {
  requestSceneClose(() => settingsDialog.showModal());
});
sceneDialog.addEventListener('close', () => {
  if (sceneDialog.open) return;
  sceneSaveFeedback = '';
  setBulkWallpaperMode(false);
  scenePreview = null;
  wallpaperEffectsDraft.clear();
  updateScenePeriod();
  syncSceneSelection(currentScenePreference());
  applyAppearance();
  if (!sceneList.inert) scheduleSceneRotation();
  revealTools();
});
sceneDialog.addEventListener('cancel', (event) => {
  if (!hasSceneSettingsChanges()) return;
  event.preventDefault();
  requestSceneClose();
});
sceneDiscardDialog.addEventListener('close', () => {
  const action = sceneActionAfterDiscard;
  sceneActionAfterDiscard = null;
  const discard = sceneDiscardDialog.returnValue === 'discard';
  sceneDiscardDialog.returnValue = '';
  if (discard) action?.();
});
function setSceneListExpanded(expanded, { remember = false } = {}) {
  sceneList.inert = !expanded;
  sceneListToggle.setAttribute('aria-expanded', String(expanded));
  sceneSettingsShortcut.hidden = expanded;
  if (remember) {
    settings.sceneListExpanded = expanded;
    save('settings', settings);
  }
  updateSceneStepper();
  if (sceneDialog.open) scheduleSceneRotation();
}
function selectSceneTab(tab) {
  if (tab.getAttribute('aria-selected') === 'true') return;
  if (tab !== sceneWallpaperTab) setBulkWallpaperMode(false);
  const current = sceneTabs.find((option) => option.getAttribute('aria-selected') === 'true');
  sceneTabScrollPositions.set(current, sceneListScroll.scrollTop);
  for (const option of sceneTabs) {
    const selected = option === tab;
    option.setAttribute('aria-selected', String(selected));
    option.tabIndex = selected ? 0 : -1;
    byId(option.getAttribute('aria-controls')).hidden = !selected;
  }
  updateSceneApply();
  updateSceneStepper();
  sceneListScroll.scrollTop = sceneTabScrollPositions.get(tab) ?? 0;
  const tabKey = tab.dataset.sceneTab;
  if (settings.sceneTab !== tabKey) {
    settings.sceneTab = tabKey;
    save('settings', settings);
  }
  if (sceneDialog.open && settings.motion && !settings.performance && motionAllowed.matches) {
    const panel = byId(tab.getAttribute('aria-controls'));
    for (const animation of panel.getAnimations()) animation.cancel();
    panel.animate([
      { opacity: 0, translate: sceneTabs.indexOf(tab) > sceneTabs.indexOf(current) ? '6px 0' : '-6px 0' },
      { opacity: 1, translate: '0 0' },
    ], { duration: 180, easing: 'ease-out' });
  }
}
function requestSceneTab(tab, { expand = false } = {}) {
  const switching = tab.getAttribute('aria-selected') !== 'true';
  if (!switching && !expand) return;
  const select = () => {
    selectSceneTab(tab);
    if (expand) {
      setSceneListExpanded(true, { remember: true });
      sceneListScroll.scrollTop = 0;
    }
    tab.focus({ preventScroll: expand });
  };
  if (switching && hasSceneSettingsChanges()) {
    const current = sceneTabs.find((option) => option.getAttribute('aria-selected') === 'true');
    confirmSceneDiscard(() => {
      resetSceneSettingsDraft();
      updateScenePeriod();
      syncWallpaperEffectControls(scenePreview.scene);
      applyWallpaperEffects(scenePreview.scene);
      select();
    }, expand ? sceneSettingsShortcut : current);
    return;
  }
  select();
}
for (const tab of sceneTabs) {
  tab.addEventListener('click', (event) => {
    event.preventDefault();
    requestSceneTab(tab);
  });
  tab.addEventListener('keydown', (event) => {
    let target;
    switch (event.key) {
      case 'ArrowLeft': target = sceneTabs.at(sceneTabs.indexOf(tab) - 1); break;
      case 'ArrowRight': target = sceneTabs[(sceneTabs.indexOf(tab) + 1) % sceneTabs.length]; break;
      case 'Home': target = sceneTabs[0]; break;
      case 'End': target = sceneTabs.at(-1); break;
      case ' ': target = tab; break;
      default: return;
    }
    event.preventDefault();
    requestSceneTab(target);
  });
}
sceneSettingsShortcut.addEventListener('click', () => requestSceneTab(sceneSettingsTab, { expand: true }));
sceneListToggle.addEventListener('click', () => {
  setSceneListExpanded(sceneList.inert, { remember: true });
  showSelectedScene();
});
sceneDialog.querySelector('.scene-heading-actions').addEventListener('touchend', (event) => {
  const button = event.target.closest('button');
  const [touch] = event.changedTouches;
  if (!button || !touch || !event.cancelable) return;
  // 以手指实际落点为准，避免浏览器将按钮间隙的轻触吸附到相邻按钮。
  const { left, right, top, bottom } = button.getBoundingClientRect();
  if (touch.clientX < left || touch.clientX >= right || touch.clientY < top || touch.clientY >= bottom) {
    event.preventDefault();
  }
}, { passive: false });
sceneRotation.addEventListener('change', () => {
  updateRotationFields();
  updateRotationPool();
});
sceneRotationUnit.addEventListener('change', updateRotationFields);
sceneRotationAmount.addEventListener('input', updateRotationValidity);
sceneRotationAmount.addEventListener('change', updateRotationValidity);
sceneRotationAmount.addEventListener('invalid', (event) => {
  // 用行内提示替代浏览器的原生气泡，与页面其它消息保持一致。
  event.preventDefault();
  setSceneListExpanded(true);
  selectSceneTab(scenePlaylistTab);
  if (!sceneRotationError.textContent) {
    sceneRotationError.textContent = t('sceneRotationMinimum');
    sceneRotationError.hidden = false;
  }
  sceneRotationError.scrollIntoView({ block: 'nearest' });
  sceneRotationAmount.focus({ preventScroll: true });
  flashRotationError();
});
sceneRotationError.addEventListener('animationend', (event) => {
  if (event.target === sceneRotationError) sceneRotationError.removeAttribute('data-flash');
});
sceneRotationChecks.addEventListener('change', updateRotationPool);
sceneShuffle.addEventListener('change', updateRotationPool);
sceneRotationAutoAdd.addEventListener('change', updateSceneApply);
sceneFollowLocalTime.addEventListener('change', () => {
  updateScenePeriod();
  updateSceneApply();
});
for (const [id, checked] of [['scene-rotation-select-all', true], ['scene-rotation-clear-all', false]]) {
  byId(id).addEventListener('click', () => {
    for (const input of sceneRotationInputs) input.checked = checked;
    updateRotationPool();
  });
}
sceneRotationNow.addEventListener('click', () => stepScene(1));
scenePrevious.addEventListener('click', () => stepScene(-1));
sceneNext.addEventListener('click', () => stepScene(1));
byId('scene-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (sceneApplyControls.hidden || !hasSceneSettingsChanges()) return;
  const next = {
    ...settings,
    sceneRotationSeconds: readSceneRotation(),
    sceneRotationExcluded: [
      ...settings.sceneRotationExcluded.filter((scene) => !sceneOptions.includes(scene)),
      ...readRotationExcluded(),
    ],
    sceneRotationAutoAdd: sceneRotationAutoAdd.checked,
    sceneShuffle: sceneShuffle.checked,
    sceneFollowLocalTime: sceneFollowLocalTime.checked,
    wallpaperEffects: { ...settings.wallpaperEffects, ...Object.fromEntries(wallpaperEffectsDraft) },
  };
  if (save('settings', next)) {
    Object.assign(settings, next);
    wallpaperEffectsDraft.clear();
    sceneSaveFeedback = 'sceneApplied';
    if (sceneList.inert) scheduleSceneRotation();
  } else {
    sceneSaveFeedback = 'sceneSaveError';
  }
  updateSceneApply();
});
languagePicker.addEventListener('change', () => {
  setLocale(languagePicker.value);
  save('locale', locale());
  translatePage(document);
  render();
  if (!followsLocation) refreshCityName(city);
});
// 封面与屏保工具栏各有一个编辑屏保按钮，共用同一行为。
for (const button of document.querySelectorAll('.saver-edit-trigger')) {
  button.addEventListener('click', openSaverEditor);
}
byId('saver-edit-done').addEventListener('click', closeSaverEditor);
for (const input of settingInputs) {
  input.checked = settings[input.name];
  input.addEventListener('change', () => {
    settings[input.name] = input.checked;
    if (input.name === (saver ? 'saverExpanded' : 'expandedForecast')) forecastExpanded = input.checked;
    save('settings', settings);
    if (input.name === 'location') updateLocationSetting();
    if (input.name === 'datePadZero') render();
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
    applyAppearance();
  });
}
syncSceneSelection(settings.scene);
sceneRandom.addEventListener('change', () => {
  const scene = scenePreview.scene;
  if (sceneRandom.checked) selectScene('random', resolveScene('random', scene));
  else selectScene(scene);
});
sceneDialog.addEventListener('change', ({ target }) => {
  if (target.matches('input[name="scene"]:checked')) selectScene(target.value);
});
sceneUploadInput.addEventListener('change', () => {
  const [file] = sceneUploadInput.files;
  sceneUploadInput.value = '';
  if (file) void uploadWallpaper(file);
});
sceneWallpaperEffects.addEventListener('input', () => {
  previewWallpaperEffects({ brightness: sceneBrightness.valueAsNumber, blur: sceneBlur.valueAsNumber });
});
byId('scene-wallpaper-effects-reset').addEventListener('click', () => previewWallpaperEffects(defaultWallpaperEffects));
sceneBulkToggle.addEventListener('click', () => {
  setBulkWallpaperMode(true);
  sceneBulkSelectAll.focus();
});
byId('scene-bulk-cancel').addEventListener('click', () => {
  setBulkWallpaperMode(false);
  sceneBulkToggle.focus();
});
sceneBulkSelectAll.addEventListener('click', () => {
  for (const input of sceneUploadedCards.querySelectorAll('.scene-local-selection input')) input.checked = true;
  updateBulkWallpaperSelection();
});
sceneUploadedCards.addEventListener('change', ({ target }) => {
  if (target.matches('.scene-local-selection input')) updateBulkWallpaperSelection();
});
sceneBulkDelete.addEventListener('click', () => {
  const selected = [...sceneUploadedCards.querySelectorAll('.scene-local-selection input:checked')];
  confirmWallpaperDeletion(selected.map((input) => input.value));
});
sceneUploadedCards.addEventListener('click', (event) => {
  const button = event.target.closest('[data-remove-wallpaper]');
  if (button) confirmWallpaperDeletion([button.dataset.removeWallpaper]);
});
function confirmWallpaperDeletion(values) {
  if (!values.length || sceneDeleteDialog.open) return;
  sceneDeleteTargets = values;
  const single = values.length === 1;
  sceneDeleteTitle.textContent = single ? t('sceneDeleteWallpaperTitle') : t('sceneBulkDeleteTitle', { count: values.length });
  sceneDeleteName.textContent = single ? byId(`${values[0]}-name`).textContent : t('sceneBulkDeleteDescription');
  sceneDeleteError.hidden = true;
  sceneDeleteDialog.showModal();
}
sceneDeleteCancel.addEventListener('click', () => sceneDeleteDialog.close());
sceneDeleteDialog.addEventListener('cancel', (event) => {
  if (sceneDeleteSubmit.disabled) event.preventDefault();
});
byId('scene-delete-wallpaper-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (sceneDeleteSubmit.disabled) return;
  const values = sceneDeleteTargets;
  const bulk = sceneBulkToggle.hidden;
  sceneDeleteSubmit.disabled = true;
  sceneDeleteCancel.disabled = true;
  try {
    await removeWallpapers(values.map((value) => Number(value.slice('upload-'.length))));
    sceneDeleteDialog.close();
    unregisterWallpapers(values);
    if (bulk) setBulkWallpaperMode(false);
    sceneUploadStatus.textContent = values.length === 1 ? t('sceneWallpaperDeleted') : t('sceneBulkDeleted', { count: values.length });
    const nextControl = bulk && !sceneUploadedGroup.hidden ? sceneBulkToggle : sceneUploadedCards.querySelector('.scene-local-delete');
    (nextControl ?? sceneUploadInput).focus({ preventScroll: true });
  } catch {
    sceneDeleteError.textContent = t('sceneDeleteWallpaperError');
    sceneDeleteError.hidden = false;
  } finally {
    sceneDeleteSubmit.disabled = false;
    sceneDeleteCancel.disabled = false;
  }
});
const unitRadios = [...document.querySelectorAll('input[name="unit"]')];
for (const radio of unitRadios) {
  radio.checked = radio.value === settings.unit;
  radio.addEventListener('change', () => {
    if (!radio.checked) return;
    settings.unit = radio.value;
    save('settings', settings);
    updateUnitSetting();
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
systemTheme.addEventListener('change', applyAppearance);
if (supportsGlassEdge) {
  detailsSection.addEventListener('pointermove', trackGlassEdge, { passive: true });
  quickForecast.addEventListener('pointermove', trackGlassEdge, { passive: true });
  // 封面、屏保工具栏与背景面板使用同一套鼠标边缘高亮。
  hero.addEventListener('pointermove', trackGlassEdge, { passive: true });
  for (const button of [sceneRotationNow, sceneBulkToggle]) {
    button.addEventListener('pointermove', trackGlassEdge, { passive: true });
  }
}

byId('retry-weather').addEventListener('click', () => {
  if (followsLocation && !locationCity) void refreshLocation();
  else void loadWeather();
});
function setForecastExpanded(expanded) {
  byId('quick-more').inert = !expanded;
  forecastToggle.setAttribute('aria-expanded', String(expanded));
  forecastToggle.querySelector('span').textContent = t(expanded ? 'collapse' : 'show7');
  byId('quick-title').textContent = t(expanded ? 'next7' : 'next3');
}
function syncForecastVisibility() {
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
byId('enter-saver').addEventListener('click', enterSaver);
byId('exit-saver').addEventListener('click', exitSaver);
hero.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'mouse') revealTools();
});
document.addEventListener('keydown', (event) => {
  if (!saver || event.key !== 'Escape' || dialogs.some((dialog) => dialog.open)) return;
  if (!saverEditor.hidden) {
    event.preventDefault();
    closeSaverEditor();
  } else if (!document.fullscreenElement) {
    exitSaver();
  }
});
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement === document.documentElement) {
    if (saver || saverEntering) usedFullscreen = true;
    else document.exitFullscreen().catch(() => {});
  } else if (usedFullscreen) {
    usedFullscreen = false;
    if (saver) transitionSaver(false);
  }
});
document.addEventListener('visibilitychange', () => {
  updateMotion();
  scheduleSceneRotation();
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
  scheduleSceneRotation();
  locationNeedsFocus = true;
  refreshLocationOnFocus();
});

new IntersectionObserver(([entry]) => {
  heroVisible = entry.isIntersecting;
  updateMotion();
}).observe(hero);
scheduleSceneRotation();
setInterval(() => {
  if (document.hidden) return;
  updateDaylight();
  if ((!followsLocation || !locationRequest) && Date.now() - lastRequest >= interval) void loadWeather();
}, 60_000);
setInterval(() => { if (!document.hidden) updateClock(); }, 1_000);
setTimeout(() => { hero.dataset.detailsQuiet = ''; }, 5_000);
// 滚轮与触摸滑屏的整页切换：首屏向下滚进详情，详情顶部向上滚回首屏。
// 切页仍由原生平滑滚动完成，提示遮罩跟随实际滚动进度。
let snapHold = 0;
let snapRelease;
let snapHintFade;
function releaseSnap() {
  clearTimeout(snapRelease);
  window.removeEventListener('scrollend', onSnapScrollEnd);
  snapHold = 0;
  if (!snapHintFade) return;
  snapHintFade = null;
  setSnapHint(false);
  snapHint.style.removeProperty('--snap-hint-opacity');
  snapHint.removeAttribute('data-scroll-fade');
}
function onSnapScrollEnd() {
  // 松手可能先收到拖拽本身的 scrollend，切页还没到目标位置。
  if (snapHintFade && Math.abs(window.scrollY - (snapHintFade.start + snapHintFade.distance)) > 1) return;
  releaseSnap();
}
function snapTo(target) {
  boundaryAt = 0; // 任何整页滚动都结束越界会话
  clearTimeout(boundaryIdleTimer);
  // 切页动画期间吞掉后续连发，落位（scrollend）或短暂超时后放行。
  snapHold = Date.now() + 500;
  clearTimeout(snapRelease);
  snapRelease = setTimeout(releaseSnap, 500);
  window.addEventListener('scrollend', onSnapScrollEnd);
  if (snapHintActive) {
    const distance = target.getBoundingClientRect().top;
    if (Math.abs(distance) > 1) {
      const opacity = Number(getComputedStyle(snapHint).opacity);
      snapHintFade = { start: window.scrollY, distance, opacity };
      snapHint.style.setProperty('--snap-hint-opacity', opacity);
      snapHint.setAttribute('data-scroll-fade', '');
    } else {
      setSnapHint(false);
    }
  }
  target.scrollIntoView({ block: 'start' });
}
const edgeLimit = () => window.innerHeight / 4;
let boundaryAt = 0;        // 视口越过详情页顶（封面露出）的时刻；0 = 未越界
let boundaryIdleTimer = 0; // 越界后停手自动吸附回详情顶的定时器
let lastUpAt = 0;          // 最近一次向上滚轮的时刻
let prevUpAt = 0;          // 上上次向上滚轮的时刻
let upInterval = 0;        // 向上滚轮的平均间隔（指数平滑，毫秒）
function boundaryCheck() {
  // 触摸拖拽中或用户仍在滚动（0.9 秒内滚过）时不吸附，稍后重查；
  // 定时器时长自适应滚轮节奏（见 wheel 监听），用户的下一格总能先于吸附到达。
  if (touchOrigin || Date.now() - lastUpAt < 900) {
    boundaryIdleTimer = setTimeout(boundaryCheck, 500);
    return;
  }
  if (boundaryAt && detailsSection.getBoundingClientRect().top > 0 &&
    Math.abs(hero.getBoundingClientRect().top) >= edgeLimit()) {
    boundaryAt = 0;
    snapTo(detailsSection);
  }
}
// 越界状态跟踪：滚出详情页顶（封面露出且不在封面顶邻域）即进入越界状态，启动
// 「停手吸附」定时器——时长随用户的滚轮节奏自适应（间隔的 1.25 倍），保证下一格
// 滚轮先于吸附到达；用户滚回详情内或封面顶则退出越界状态。
let lastScrollTop = window.scrollY;
let scrollingUp = false;
window.addEventListener('scroll', () => {
  const scrollTop = window.scrollY;
  if (scrollTop !== lastScrollTop) {
    // 封面还在退场时就暂停天气动效，回到顶部附近后恢复。
    if ((scrollTop > heroMotionScrollLimit) !== (lastScrollTop > heroMotionScrollLimit)) updateMotion();
    scrollingUp = scrollTop < lastScrollTop; // 仅向上滚（朝封面方向）才提示
    lastScrollTop = scrollTop;
  }
  const detailsTop = detailsSection.getBoundingClientRect().top;
  const heroTop = hero.getBoundingClientRect().top;
  const over = detailsTop > 0 && Math.abs(heroTop) >= edgeLimit();
  if (snapHintFade) {
    const { start, distance, opacity } = snapHintFade;
    const progress = Math.min(1, Math.max(0, (scrollTop - start) / distance));
    snapHint.style.setProperty('--snap-hint-opacity', opacity * (1 - progress));
    // 不支持 scrollend 的浏览器也能在停止滚动后清除遮罩。
    clearTimeout(snapRelease);
    snapRelease = setTimeout(releaseSnap, 500);
  } else if (!touchOrigin && finePointer.matches) {
    // 桌面端向上滚出详情页顶即亮提示，再滚一格就吸附回封面。
    setSnapHint(scrollingUp && heroTop < 0 && detailsTop > 0, 'snapToTopWheel');
  }
  if (over && !boundaryAt) {
    boundaryAt = Date.now();
    clearTimeout(boundaryIdleTimer);
    boundaryIdleTimer = setTimeout(boundaryCheck, Math.min(6000, Math.max(1200, Math.round(upInterval * 1.25))));
  } else if (!over && boundaryAt) {
    boundaryAt = 0;
    clearTimeout(boundaryIdleTimer);
  }
}, { passive: true });
let touchOrigin;
let snapHintActive = false;
let snapHintKey = '';
function setSnapHint(active, labelKey = 'snapToTop') {
  if (active && snapHintKey !== labelKey) {
    snapHintKey = labelKey;
    snapHintLabel.dataset.i18n = labelKey;
    snapHintLabel.textContent = t(labelKey);
  }
  if (snapHintActive === active) return;
  snapHintActive = active;
  snapHint.toggleAttribute('data-active', active);
}
document.addEventListener('touchstart', (event) => {
  const [touch] = event.touches;
  setSnapHint(false);
  touchOrigin = !saver && !event.target.closest('dialog, .hourly-scroll') && event.touches.length === 1 ? {
    x: touch.clientX,
    y: touch.clientY,
    detailsTop: detailsSection.getBoundingClientRect().top,
    everConfirmed: false,
  } : null;
}, { passive: true });
document.addEventListener('touchcancel', () => {
  touchOrigin = null;
  setSnapHint(false);
}, { passive: true });
document.addEventListener('touchmove', (event) => {
  if (!touchOrigin || event.touches.length !== 1) return;
  const [touch] = event.touches;
  const dy = touch.clientY - touchOrigin.y;
  const dx = touch.clientX - touchOrigin.x;
  // 把页面拖出详情页顶（封面露出）才亮「松手返回封面」；拖回详情页内立即熄灭。
  const overTop = detailsSection.getBoundingClientRect().top > 0;
  const toward = dy >= 40 && Math.abs(dy) > Math.abs(dx) && overTop;
  if (toward) touchOrigin.everConfirmed = true;
  setSnapHint(toward);
}, { passive: true });
document.addEventListener('touchend', (event) => {
  const [touch] = event.changedTouches;
  const origin = touchOrigin;
  const confirmed = snapHintActive;
  touchOrigin = null;
  if (!origin || !touch || saver || dialogs.some((dialog) => dialog.open)) {
    setSnapHint(false);
    return;
  }
  const cancelled = !confirmed && origin.everConfirmed;
  const dx = touch.clientX - origin.x;
  const dy = touch.clientY - origin.y;
  if (!cancelled && (Math.abs(dy) <= Math.abs(dx) || Math.abs(dy) < 40)) {
    setSnapHint(false);
    return;
  }
  let target;
  if (cancelled || (dy < 0 && origin.detailsTop > 0)) {
    // 拖回取消或从封面向下翻页时，归位到详情顶部。
    target = detailsSection;
  } else if (dy > 0 && confirmed) {
    target = hero; // 松手时封面仍露着 → 确认回封面
  } else {
    setSnapHint(false);
    return;
  }
  if (event.cancelable) event.preventDefault(); // 可以取消时，用切页取代松手后的惯性滚动。
  snapTo(target);
}, { passive: false });
document.addEventListener('wheel', (event) => {
  if (event.ctrlKey || saver || dialogs.some((dialog) => dialog.open)) return;
  if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
  if (event.deltaY < 0) {
    const now = Date.now();
    const gap = Math.min(now - prevUpAt, 10000);
    if (prevUpAt && gap > 0) upInterval = upInterval ? Math.round(upInterval * 0.6 + gap * 0.4) : gap;
    prevUpAt = now;
    lastUpAt = now;
  }
  if (Date.now() < snapHold) {
    event.preventDefault();
    return;
  }
  const detailsTop = detailsSection.getBoundingClientRect().top;
  const heroTop = hero.getBoundingClientRect().top;
  // 已滚出详情页顶（封面露出）仍向上滚：整页回封面。滚回详情内或封面顶邻域则普通滚动。
  if (event.deltaY < 0 && detailsTop > 0 && Math.abs(heroTop) >= edgeLimit()) {
    event.preventDefault();
    snapTo(hero);
    return;
  }
  // 首屏（封面顶）向下滚进详情。
  if (event.deltaY > 0 && Math.abs(heroTop) < edgeLimit()) {
    event.preventDefault();
    snapTo(detailsSection);
  }
}, { passive: false });
if (!followsLocation) {
  refreshCityName(city);
  void loadWeather();
}
void refreshLocation();
