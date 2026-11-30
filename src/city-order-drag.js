export function bindCityOrderDrag(list, dialog, moveCity, announceCancellation) {
  let drag;
  let suppressCardClick = false;

  function setMarker(row, edge) {
    if (drag.marker === row && drag.edge === edge) return;
    drag.marker?.removeAttribute(drag.edge);
    drag.marker = row;
    drag.edge = edge;
    row?.setAttribute(edge, '');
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
    list.dataset.dropAxis = multipleColumns ? 'inline' : 'block';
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
    drag.before = target ?? groupEnd ?? null;
    if (drag.before === drag.row.nextElementSibling) setMarker(null, '');
    else if (target) setMarker(target, 'data-drop-before');
    else setMarker(rows.at(-1), 'data-drop-after');
    const shiftX = x - drag.startX + drag.startLeft - bounds.left;
    const shiftY = y - drag.startY + drag.startTop - bounds.top + list.scrollTop - drag.startScroll;
    const left = drag.row.offsetLeft + shiftX - list.scrollLeft;
    const top = drag.row.offsetTop + shiftY - list.scrollTop;
    const touchesEdge = left <= 0 || top <= 0 ||
      left + drag.row.offsetWidth >= list.clientWidth ||
      top + drag.row.offsetHeight >= list.clientHeight;
    list.toggleAttribute('data-drag-edge', touchesEdge);
    drag.row.style.translate = `${shiftX}px ${shiftY}px`;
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
        if (list.scrollTop === previous) dialog.scrollTop += step;
      }
    }
    updateDrag();
    drag.frame = requestAnimationFrame(frame);
  }

  function reset() {
    if (!drag) return;
    const { row, handle, pointerId, frame: pending } = drag;
    if (pending && handle.matches('.city-card-select')) suppressCardClick = true;
    cancelAnimationFrame(pending);
    setMarker(null, '');
    drag = null;
    list.removeAttribute('data-reordering-drag');
    list.removeAttribute('data-drag-edge');
    list.removeAttribute('data-drop-axis');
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
      frame: 0, before: row.nextElementSibling,
    };
    if (grip) event.preventDefault();
    handle.setPointerCapture(event.pointerId);
  });
  list.addEventListener('click', (event) => {
    // 按住卡片拖动后的合成点击不应切换城市。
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
      reset();
      moveCity(row, before, null, releasedRect);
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
