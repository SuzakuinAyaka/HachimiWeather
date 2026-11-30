const motionAllowed = matchMedia('(prefers-reduced-motion: no-preference)');

export function bindCityOrderDrag(list, dialog, moveCity, announceCancellation) {
  // 对话框的滚动在内层 .dialog-scroll 上，拖拽到边缘时连带滚动它。
  const scroller = dialog.querySelector('.dialog-scroll') ?? dialog;
  let drag;
  let suppressCardClick = false;

  function cancelAnimations(items) {
    for (const item of items) item.getAnimations().forEach((animation) => animation.cancel());
  }

  // FLIP：记录移动前位置，重排后用反向补间让位移平滑过渡。
  function flip(items, starts) {
    if (!motionAllowed.matches || document.documentElement.hasAttribute('data-performance')) return;
    items.forEach((item, index) => {
      const { left, top } = item.getBoundingClientRect();
      const x = starts[index].left - left;
      const y = starts[index].top - top;
      if (x || y) item.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { duration: 150, easing: 'ease-out' });
    });
  }

  // 拖拽期间实时重排：被拖卡片移到哪里，其它卡片就立刻让位。
  function reorder(before) {
    drag.before = before;
    const row = drag.row;
    const siblings = [...list.children].filter((item) => item !== row);
    const starts = siblings.map((item) => item.getBoundingClientRect());
    cancelAnimations(siblings);
    const left = row.offsetLeft;
    const top = row.offsetTop;
    if (typeof list.moveBefore === 'function') list.moveBefore(row, before);
    else list.insertBefore(row, before);
    // 行的布局位置变了，补正跟随指针的位移量，被拖卡片才不会跳。
    drag.offsetX += left - row.offsetLeft;
    drag.offsetY += top - row.offsetTop;
    flip(siblings, starts);
  }

  // 取消拖拽时把卡片放回拖拽前的位置。
  function restoreOrder() {
    const row = drag.row;
    if (row.nextElementSibling === drag.originalNext) return;
    const siblings = [...list.children].filter((item) => item !== row);
    const released = row.getBoundingClientRect();
    const starts = siblings.map((item) => item.getBoundingClientRect());
    cancelAnimations(siblings);
    if (typeof list.moveBefore === 'function') list.moveBefore(row, drag.originalNext);
    else list.insertBefore(row, drag.originalNext);
    flip(siblings, starts);
    flip([row], [released]);
  }

  function updateDrag() {
    const bounds = list.getBoundingClientRect();
    const x = Math.max(bounds.left, Math.min(drag.x, bounds.right));
    const y = Math.max(bounds.top, Math.min(drag.y, bounds.bottom));
    const layoutX = x - bounds.left - list.clientLeft;
    const layoutY = y - bounds.top - list.clientTop + list.scrollTop;
    const children = [...list.children];
    const pinned = drag.row.hasAttribute('data-pinned');
    const rows = children.filter((row) => row !== drag.row && row.hasAttribute('data-pinned') === pinned);
    const multipleColumns = children.some((row) => row.offsetLeft !== children[0].offsetLeft);
    let target;
    if (multipleColumns) {
      const line = rows.find((row) => layoutY < row.offsetTop + row.offsetHeight);
      if (line) {
        target = layoutY < line.offsetTop ? line : rows.find((row) =>
          row.offsetTop > line.offsetTop ||
          (row.offsetTop === line.offsetTop && layoutX < row.offsetLeft + row.offsetWidth / 2));
      }
    } else {
      target = rows.find((row) => layoutY < row.offsetTop + row.offsetHeight / 2);
    }
    const groupEnd = pinned ? children.find((row) => !row.hasAttribute('data-pinned')) : null;
    const before = target ?? groupEnd ?? null;
    if (before !== drag.before) reorder(before);
    const shiftX = x - drag.startX + drag.startLeft - bounds.left;
    const shiftY = y - drag.startY + drag.startTop - bounds.top + list.scrollTop - drag.startScroll;
    const left = drag.row.offsetLeft + shiftX + drag.offsetX - list.scrollLeft;
    const top = drag.row.offsetTop + shiftY + drag.offsetY - list.scrollTop;
    const touchesEdge = left <= 0 || top <= 0 ||
      left + drag.row.offsetWidth >= list.clientWidth ||
      top + drag.row.offsetHeight >= list.clientHeight;
    list.toggleAttribute('data-drag-edge', touchesEdge);
    drag.row.style.translate = `${shiftX + drag.offsetX}px ${shiftY + drag.offsetY}px`;
  }

  function frame() {
    const bounds = list.getBoundingClientRect();
    const dialogBounds = dialog.getBoundingClientRect();
    const top = Math.max(bounds.top, dialogBounds.top);
    const bottom = Math.min(bounds.bottom, dialogBounds.bottom);
    const edge = Math.min(40, (bottom - top) / 3);
    if (edge > 0) {
      const speed = drag.y < top + edge ? (drag.y - top - edge) / edge :
        drag.y > bottom - edge ? (drag.y - bottom + edge) / edge : 0;
      const step = Math.max(-1, Math.min(1, speed)) * 10;
      if (step) {
        const previous = list.scrollTop;
        const last = list.lastElementChild;
        // 拖起的行会扩大视觉溢出，但滚动范围仍以列表行的实际位置为准。
        const limit = Math.max(0, last.offsetTop + last.offsetHeight + drag.paddingBottom - list.clientHeight);
        list.scrollTop = Math.max(0, Math.min(previous + step, limit));
        if (list.scrollTop === previous) scroller.scrollTop += step;
      }
    }
    updateDrag();
    drag.frame = requestAnimationFrame(frame);
  }

  function reset(restore = true) {
    if (!drag) return;
    const { row, handle, pointerId, frame: pending } = drag;
    if (pending) suppressCardClick = true;
    cancelAnimationFrame(pending);
    if (restore) restoreOrder();
    drag = null;
    list.removeAttribute('data-reordering-drag');
    list.removeAttribute('data-drag-edge');
    row.removeAttribute('data-dragging');
    row.style.removeProperty('translate');
    if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
  }

  list.addEventListener('pointerdown', (event) => {
    if (drag || event.button !== 0 || !event.isPrimary) return;
    suppressCardClick = false;
    const grip = event.target.closest('.city-drag-handle');
    const handle = grip ?? (event.pointerType === 'mouse' ? event.target.closest('.city-card-select') : null);
    if (!handle || handle.disabled || list.children.length < 2) return;
    const row = handle.closest('li');
    for (const item of list.children) item.getAnimations().forEach((animation) => animation.cancel());
    const bounds = list.getBoundingClientRect();
    drag = {
      row, handle, pointerId: event.pointerId, x: event.clientX, y: event.clientY,
      startX: event.clientX, startY: event.clientY, startLeft: bounds.left,
      startTop: bounds.top, startScroll: list.scrollTop, paddingBottom: parseFloat(getComputedStyle(list).paddingBottom),
      frame: 0, before: row.nextElementSibling, originalNext: row.nextElementSibling,
      offsetX: 0, offsetY: 0,
    };
    if (grip) event.preventDefault();
    handle.setPointerCapture(event.pointerId);
  });
  list.addEventListener('click', (event) => {
    // 拖动产生的合成点击不应切换城市或打开排序按钮。
    if (!suppressCardClick || !event.detail) return;
    suppressCardClick = false;
    event.preventDefault();
    event.stopPropagation();
  }, { capture: true });
  list.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.pointerId) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (drag.frame || Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 5) return;
    drag.row.dataset.dragging = '';
    list.dataset.reorderingDrag = '';
    frame();
  });
  list.addEventListener('pointerup', (event) => {
    if (event.pointerId !== drag?.pointerId) return;
    if (drag.frame) {
      drag.x = event.clientX;
      drag.y = event.clientY;
      updateDrag();
      const { row, before } = drag;
      const releasedRect = row.getBoundingClientRect();
      // 顺序已在拖拽中实时重排，松手只需提交数据，不再回滚。
      reset(false);
      moveCity(row, before, null, releasedRect, true);
    } else {
      reset();
    }
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    list.addEventListener(type, (event) => {
      if (event.pointerId === drag?.pointerId) reset();
    });
  }
  // 拖拽期间 Escape 只取消当前拖拽，保留城市管理弹窗。
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !drag) return;
    event.preventDefault();
    event.stopPropagation();
    const row = drag.frame ? drag.row : null;
    reset();
    if (row) {
      row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      announceCancellation();
    }
  }, { capture: true });
  dialog.addEventListener('close', reset);
  window.addEventListener('blur', reset);
  return reset;
}
