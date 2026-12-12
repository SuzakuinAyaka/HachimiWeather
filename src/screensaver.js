import { byId } from './render.js';
import { formatDate, locale } from './i18n.js';

export function createScreensaver({ settings, hero, detailsSection, settingsDialog, dialogs, motionAllowed, localTime, onChange, updateDaylight }) {
  const saverTools = byId('saver-tools');
  const saverEditor = byId('saver-editor');
  let saver = false;
  let saverEntering = false;
  let saverAnimations = [];
  let previewOnly = false;
  let saverEditorOrigin = null;
  let usedFullscreen = false;
  let hideToolsTimer;
  let wakeLock;
  let requestingWakeLock = false;

  function updateClock() {
    if (!saver || (!settings.clock && !settings.date)) return;
    const { date, clock } = localTime();
    const node = byId('clock');
    const datetime = `${date}T${clock}`;
    if (node.dateTime === datetime && node.lang === locale()) return;
    node.dateTime = datetime;
    node.lang = locale();
    node.textContent = clock;
    byId('clock-date').textContent = formatDate(date, 'full');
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
    document.body.toggleAttribute('data-saver', active);
    saverTools.hidden = !active;
    detailsSection.hidden = active;
    onChange(active);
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

  // 封面与屏保工具栏各有一个编辑屏保按钮，共用同一行为。
  for (const button of document.querySelectorAll('.saver-edit-trigger')) {
    button.addEventListener('click', openSaverEditor);
  }
  byId('saver-edit-done').addEventListener('click', closeSaverEditor);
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
  settingsDialog.addEventListener('close', revealTools);

  return { get active() { return saver; }, revealTools, keepScreenAwake, updateClock };
}
