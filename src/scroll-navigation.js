import { byId } from './render.js';
import { t } from './i18n.js';

export function bindScrollNavigation({ hero, detailsSection, dialogs, screensaver, updateMotion, heroMotionScrollLimit }) {
  const snapHint = byId('snap-hint');
  const snapHintLabel = snapHint.querySelector('span');
  // 桌面端（鼠标/触控板）走滚轮提示，触屏设备仍用「松手返回封面」。
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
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
    touchOrigin = !screensaver.active && !event.target.closest('dialog, .hourly-scroll') && event.touches.length === 1 ? {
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
    if (!origin || !touch || screensaver.active || dialogs.some((dialog) => dialog.open)) {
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
    if (event.ctrlKey || screensaver.active || dialogs.some((dialog) => dialog.open)) return;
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
}
