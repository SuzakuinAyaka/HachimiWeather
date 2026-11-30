export function bindCityOrderDrag(list, dialog, moveCity, announceCancellation) {
  let drag;

  function setMarker(row, edge) {
    if (drag.marker === row && drag.edge === edge) return;
    drag.marker?.removeAttribute(drag.edge);
    drag.marker = row;
    drag.edge = edge;
    row?.setAttribute(edge, '');
  }

  function updateDrag() {
    const bounds = list.getBoundingClientRect();
    const y = Math.max(bounds.top, Math.min(drag.y, bounds.bottom));
    const layoutY = y - bounds.top - list.clientTop + list.scrollTop;
    const rows = Array.from(list.children).filter((row) => row !== drag.row);
    drag.before = rows.find((row) => layoutY < row.offsetTop + row.offsetHeight / 2) ?? null;
    if (drag.before === drag.row.nextElementSibling) setMarker(null, '');
    else if (drag.before) setMarker(drag.before, 'data-drop-before');
    else setMarker(rows.at(-1), 'data-drop-after');
    const shift = y - drag.startY + drag.startTop - bounds.top + list.scrollTop - drag.startScroll;
    drag.row.style.translate = `0 ${shift}px`;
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
        const limit = Math.max(0, last.offsetTop + last.offsetHeight - list.clientHeight);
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
    cancelAnimationFrame(pending);
    setMarker(null, '');
    drag = null;
    list.removeAttribute('data-reordering-drag');
    row.removeAttribute('data-dragging');
    row.style.removeProperty('translate');
    if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
  }

  list.addEventListener('pointerdown', (event) => {
    const handle = event.target.closest('.city-drag-handle');
    if (!handle || drag || event.button !== 0 || !event.isPrimary) return;
    const row = handle.closest('li');
    for (const item of list.children) item.getAnimations().forEach((animation) => animation.cancel());
    const bounds = list.getBoundingClientRect();
    drag = {
      row, handle, pointerId: event.pointerId, y: event.clientY, startY: event.clientY,
      startTop: bounds.top, startScroll: list.scrollTop, frame: 0, before: row.nextElementSibling,
    };
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
  });
  list.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.pointerId) return;
    drag.y = event.clientY;
    if (drag.frame || Math.abs(drag.y - drag.startY) < 5) return;
    drag.row.dataset.dragging = '';
    list.dataset.reorderingDrag = '';
    frame();
  });
  list.addEventListener('pointerup', (event) => {
    if (event.pointerId !== drag?.pointerId) return;
    if (drag.frame) {
      drag.y = event.clientY;
      updateDrag();
      const { row, before } = drag;
      const releaseTop = row.getBoundingClientRect().top;
      reset();
      moveCity(row, before, null, releaseTop);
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
