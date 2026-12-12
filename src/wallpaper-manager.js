import { byId, element, icon } from './render.js';
import { t } from './i18n.js';
import { localDayPeriod } from './weather.js';
import { nextRotationScene, reconcileRotationPlaylist, rotationCandidates } from './scene-rotation.js';
import { createWallpaperPreloader, defaultWallpaperEffects, loadWallpapers, normalizeWallpaperEffects, removeWallpapers, saveWallpaper, wallpaperMimeType } from './wallpaper-cache.js';

export function createWallpaperManager({ settings, savedSettings, defaults, save, hero, settingsDialog, motionAllowed, weather, revealTools }) {
  const sceneArt = hero.querySelector('.scene');
  const sceneUploadedImage = byId('scene-uploaded-image');
  const wallpaperBrightnessChannels = byId('local-wallpaper-brightness')?.children;
  const wallpaperBlurFilter = byId('local-wallpaper-blur');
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
  const systemTheme = matchMedia('(prefers-color-scheme: dark)');
  // 调试用：`?theme=light|dark` 和 `?period=day|night` 优先于设置，且不写入存储。
  const appearanceParams = new URLSearchParams(location.search);
  const urlTheme = appearanceParams.get('theme');
  const forcedTheme = ['light', 'dark'].includes(urlTheme) ? urlTheme : null;
  const urlPeriod = appearanceParams.get('period');
  const forcedPeriod = ['day', 'night'].includes(urlPeriod) ? urlPeriod : null;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const sceneRadios = [...sceneDialog.querySelectorAll('input[name="scene"]')];
  const sceneOptions = sceneRadios.map((radio) => radio.value);
  const sceneRotationInputs = [];
  const pendingCards = [];
  let catalogReady = false;
  let selectionChanged = false;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  // 浏览器计时器的延迟上限是 32 位有符号整数毫秒。
  const maxSceneRotationSeconds = 2_147_483;
  const minSceneRotationSeconds = 3;
  let themeColorTimer;

  settings.sceneFollowLocalTime = savedSettings?.sceneFollowLocalTime !== false;
  if (savedSettings?.scene === 'random' || sceneOptions.includes(savedSettings?.scene) || /^upload-\d+$/.test(savedSettings?.scene)) {
    settings.scene = savedSettings.scene;
  }
  const savedRotation = savedSettings?.sceneRotationSeconds;
  if (Number.isInteger(savedRotation) && savedRotation > 0 && savedRotation <= maxSceneRotationSeconds) {
    settings.sceneRotationSeconds = Math.max(minSceneRotationSeconds, savedRotation);
  }
  Object.assign(settings, reconcileRotationPlaylist(sceneOptions, savedSettings));
  settings.wallpaperEffects = Object.fromEntries(Object.entries(savedSettings?.wallpaperEffects ?? {})
    .filter(([id]) => /^upload-\d+$/.test(id))
    .map(([id, effects]) => [id, normalizeWallpaperEffects(effects)]));
  // 旧版的随机背景同时控制启动与轮播，迁移已经在使用的随机轮播。
  settings.sceneShuffle = typeof savedSettings?.sceneShuffle === 'boolean' ? savedSettings.sceneShuffle
    : settings.scene === 'random' && settings.sceneRotationSeconds > 0;
  settings.sceneListExpanded = savedSettings?.sceneListExpanded !== false;
  const savedSceneTab = sceneTabs.find((tab) => tab.dataset.sceneTab === savedSettings?.sceneTab);
  settings.sceneTab = (savedSceneTab ?? sceneWallpaperTab).dataset.sceneTab;
  let activeScene = sceneOptions.includes(settings.scene) ? settings.scene : defaults.scene;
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

  async function restoreWallpapers() {
    const wallpapers = await loadWallpapers().catch(() => null);
    for (const { id, name, blob } of wallpapers ?? []) {
      const value = `upload-${id}`;
      if (localWallpaperUrls.has(value)) continue;
      const url = URL.createObjectURL(blob);
      localWallpaperUrls.set(value, url);
      sceneOptions.push(value);
      pendingCards.push({ id, name, url });
    }
    // 兼容未保存 known 列表的旧版，恢复期间用户已改动的设置优先。
    if (!Array.isArray(savedSettings?.sceneRotationKnown)) settings.sceneRotationKnown = [...sceneOptions];
    Object.assign(settings, reconcileRotationPlaylist(sceneOptions, settings));
    catalogReady = true;
    if (sceneRotationInputs.length) prepareCards();
    if (!selectionChanged && (settings.scene === 'random' || localWallpaperUrls.has(settings.scene))) {
      activeScene = resolveScene(settings.scene);
      if (sceneDialog.open) previewScene(currentScenePreference(), activeScene);
      else applyAppearance();
    } else if (wallpapers && settings.scene !== 'random' && !sceneOptions.includes(settings.scene)) {
      settings.scene = defaults.scene;
    }
    if (sceneDialog.open) updateRotationPool();
    scheduleSceneRotation();
  }

  // 只有打开背景面板时才需要上传缩略图和轮播列表。
  function prepareCards() {
    for (const { id, name, url } of pendingCards) sceneRadios.push(appendWallpaperCard(id, name, url));
    pendingCards.length = 0;
    for (const radio of sceneRadios.slice(sceneRotationInputs.length)) {
      const input = appendRotationInput(radio);
      input.checked = !settings.sceneRotationExcluded.includes(input.value);
      if (input.value === document.documentElement.dataset.scene) input.setAttribute('aria-current', 'true');
      sceneRotationInputs.push(input);
    }
  }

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

  function updateScenePeriod(local) {
    const followLocalTime = scenePreview ? sceneFollowLocalTime.checked : settings.sceneFollowLocalTime;
    const period = forcedPeriod ?? (followLocalTime
      ? localDayPeriod(local ?? weather.localTime(), weather.data)
      : (resolvedTheme() === 'dark' ? 'night' : 'day'));
    if (hero.dataset.period !== period) hero.dataset.period = period;
  }

  function resolveScene(preference, previousScene) {
    if (preference !== 'random') return preference;
    const candidates = sceneOptions.filter((scene) => scene !== previousScene);
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function canRunSceneRotation() {
    return catalogReady && settings.sceneRotationSeconds > 0 && !document.hidden && (!sceneDialog.open || sceneList.inert);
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

  // 默认山湖随 HTML 直接显示，其余风景按需读取。
  let landscapes;
  let landscapeRequest;

  async function loadLandscapes() {
    const response = await fetch(new URL('../assets/landscapes.svg', import.meta.url));
    if (!response.ok) throw new Error(`壁纸加载失败 HTTP ${response.status}`);
    const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
    if (svg.documentElement.localName !== 'svg') throw new Error('壁纸文件格式错误');
    landscapes = new Map([...svg.documentElement.children].map((layer) => [
      layer.classList[1].slice('scene-'.length), document.importNode(layer, true),
    ]));
  }

  function ensureLandscapes() {
    if (landscapes) return Promise.resolve();
    return landscapeRequest ??= loadLandscapes().finally(() => { landscapeRequest = null; });
  }

  function mountLandscapes(scene) {
    if (!landscapes) return;
    // 面板缩略图通过 <use> 引用画作。关闭后只保留当前风景，避免重复 id。
    for (const [name, layer] of landscapes) {
      if (name === scene || (sceneDialog.open && layer.querySelector('[id^="art-"]'))) {
        if (!layer.isConnected) sceneUploadedImage.before(layer);
      } else {
        layer.remove();
      }
    }
  }

  function prepareScene(scene, priority) {
    const url = localWallpaperUrls.get(scene);
    if (url) return wallpaperPreloader.prepare(url, priority);
    if (scene === defaults.scene || landscapes?.has(scene)) return null;
    return ensureLandscapes();
  }

  function warmWallpaper(scene) {
    if (!document.hidden && scene !== document.documentElement.dataset.scene) {
      void prepareScene(scene, 'low')?.catch(() => {});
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

  async function applyAppearance({ automatic = false } = {}) {
    const requestId = ++appearanceRequestId;
    pendingSceneAppearance = undefined;
    const scene = scenePreview?.scene ?? activeScene;
    if (document.documentElement.dataset.scene !== scene) {
      try {
        const ready = prepareScene(scene, 'high');
        if (ready) await ready;
        if (requestId !== appearanceRequestId) return;
        if (scene !== defaults.scene && !localWallpaperUrls.has(scene) && !landscapes?.has(scene)) {
          throw new Error('缺少壁纸图层');
        }
      } catch {
        if (requestId !== appearanceRequestId) return;
        const visible = document.documentElement.dataset.scene;
        if (sceneDialog.open) sceneUploadStatus.textContent = t('sceneLoadError');
        commitAppearance(sceneOptions.includes(visible) ? visible : defaults.scene, automatic);
        return;
      }
    }
    if (sceneUploadStatus.textContent === t('sceneLoadError')) sceneUploadStatus.textContent = '';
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
      mountLandscapes(scene);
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
    selectionChanged = true;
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

  function openSceneDialog({ tab = sceneTabs.find((option) => option.dataset.sceneTab === settings.sceneTab), expanded = settings.sceneListExpanded } = {}) {
    prepareCards();
    resetSceneSettingsDraft();
    previewScene(currentScenePreference(), activeScene);
    selectSceneTab(tab);
    setSceneListExpanded(expanded);
    sceneDialog.showModal();
    void ensureLandscapes().then(() => {
      if (sceneDialog.open) mountLandscapes(document.documentElement.dataset.scene);
    }, () => {
      if (sceneDialog.open) sceneUploadStatus.textContent = t('sceneLoadError');
    });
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
    mountLandscapes(document.documentElement.dataset.scene);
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
  systemTheme.addEventListener('change', applyAppearance);

  return { restoreWallpapers, applyAppearance, updateScenePeriod, scheduleSceneRotation, clearSceneGhost, requestSceneClose };
}
