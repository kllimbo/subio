import { find } from '../subscriptions/lookup.js';
import { openForm, changeRecord, askDelete } from '../ui/routes.js';
import { formView, detailsView, $ } from './dom.js';
import { returnTargetView, returnToPreviousView, canReturnToPreviousView } from './navigation.js';
import { screenState } from '../core/state.js';
import { translate } from '../locales/translate.js';

for (const type of ['gesturestart', 'gesturechange']) {
  document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
}

function clearSwipePreview(gesture) {
  if (!gesture) return;
  gesture.current.classList.remove('swipe-current');
  gesture.current.style.removeProperty('transform');
  gesture.current.style.removeProperty('transition');
  gesture.current.style.removeProperty('will-change');
  gesture.previous.classList.remove('swipe-underlay');
  for (const property of [
    'transform',
    'transition',
    'opacity',
    'filter',
    'top',
    'left',
    'right',
    'bottom',
  ])
    gesture.previous.style.removeProperty(property);
  if (gesture.previousWasHidden) gesture.previous.classList.add('hidden');
}

function prepareSwipePreview() {
  const current = [formView, detailsView, $('#catalog-view')].find(
    (view) => !view.classList.contains('hidden'),
  );
  const previous = returnTargetView();
  if (!current || !previous || current === previous) return null;
  const previousWasHidden = previous.classList.contains('hidden'),
    shell = current.closest('.phone-shell'),
    shellRect = shell.getBoundingClientRect(),
    currentRect = current.getBoundingClientRect();
  previous.classList.remove('hidden');
  previous.classList.add('swipe-underlay');
  previous.style.top = `${currentRect.top - shellRect.top}px`;
  previous.style.left = `${currentRect.left - shellRect.left}px`;
  previous.style.right = `${shellRect.right - currentRect.right}px`;
  previous.style.bottom = `${shellRect.bottom - currentRect.bottom}px`;
  current.classList.add('swipe-current');
  current.style.transition = 'none';
  current.style.transform = 'translate3d(0,0,0)';
  current.style.willChange = 'transform';
  previous.style.transition = 'none';
  previous.style.transform = 'translate3d(-24px,0,0) scale(.97)';
  previous.style.opacity = '.7';
  previous.style.filter = 'brightness(.88)';
  return { current, previous, previousWasHidden, startX: 0, startY: 0, dx: 0, dy: 0, active: false };
}

function settleSwipe(gesture, complete) {
  if (!gesture) return;
  if (!gesture.active) {
    clearSwipePreview(gesture);
    if (complete) returnToPreviousView();
    return;
  }
  if (complete && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    clearSwipePreview(gesture);
    returnToPreviousView();
    return;
  }
  const shouldLeave =
    complete && !(document.body.classList.contains('form-open') && screenState.formDirty);
  const duration = shouldLeave ? 250 : 210;
  gesture.current.style.transition = `transform ${duration}ms cubic-bezier(.22,.72,.2,1)`;
  gesture.previous.style.transition = `transform ${duration}ms cubic-bezier(.22,.72,.2,1), opacity ${duration}ms ease, filter ${duration}ms ease`;
  gesture.current.style.transform = shouldLeave
    ? `translate3d(${window.innerWidth + 32}px,0,0)`
    : 'translate3d(0,0,0)';
  gesture.previous.style.transform = shouldLeave
    ? 'translate3d(0,0,0) scale(1)'
    : 'translate3d(-24px,0,0) scale(.97)';
  gesture.previous.style.opacity = shouldLeave ? '1' : '.7';
  gesture.previous.style.filter = shouldLeave ? 'brightness(1)' : 'brightness(.88)';
  let finished = false;
  let timer;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    gesture.current.removeEventListener('transitionend', onTransitionEnd);
    clearSwipePreview(gesture);
    if (complete) returnToPreviousView();
  };
  const onTransitionEnd = (event) => {
    if (event.target === gesture.current && event.propertyName === 'transform') finish();
  };
  gesture.current.addEventListener('transitionend', onTransitionEnd);
  timer = setTimeout(finish, duration + 70);
}

let edgeSwipeStart = null;
document.addEventListener(
  'touchstart',
  (event) => {
    if (!canReturnToPreviousView() || event.touches.length !== 1) {
      edgeSwipeStart = null;
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('input,textarea,select,[contenteditable=true],.dialog-backdrop')) {
      edgeSwipeStart = null;
      return;
    }
    const touch = event.touches[0];
    if (touch.clientX > 26) {
      edgeSwipeStart = null;
      return;
    }
    edgeSwipeStart = { x: touch.clientX, y: touch.clientY, gesture: null };
  },
  { passive: true },
);

document.addEventListener(
  'touchmove',
  (event) => {
    if (!edgeSwipeStart || event.touches.length !== 1) return;
    const touch = event.touches[0],
      dx = touch.clientX - edgeSwipeStart.x,
      dy = touch.clientY - edgeSwipeStart.y;
    if (dx < 0 || Math.abs(dy) > Math.max(18, Math.abs(dx) * 0.75)) {
      if (edgeSwipeStart.gesture) settleSwipe(edgeSwipeStart.gesture, false);
      edgeSwipeStart = null;
      return;
    }
    if (dx < 5) return;
    if (!edgeSwipeStart.gesture) edgeSwipeStart.gesture = prepareSwipePreview();
    const gesture = edgeSwipeStart.gesture;
    if (!gesture) return;
    gesture.active = true;
    gesture.dx = dx;
    gesture.dy = dy;
    event.preventDefault();
    const progress = Math.min(1, dx / Math.max(220, window.innerWidth * 0.62));
    gesture.current.style.transform = `translate3d(${dx}px,0,0)`;
    gesture.previous.style.transform = `translate3d(${-24 + 24 * progress}px,0,0) scale(${0.97 + 0.03 * progress})`;
    gesture.previous.style.opacity = String(0.7 + 0.3 * progress);
    gesture.previous.style.filter = `brightness(${0.88 + 0.12 * progress})`;
  },
  { passive: false },
);

document.addEventListener(
  'touchend',
  (event) => {
    if (!edgeSwipeStart) return;
    const start = edgeSwipeStart;
    edgeSwipeStart = null;
    const touch = event.changedTouches[0],
      dx = touch ? touch.clientX - start.x : 0,
      dy = touch ? touch.clientY - start.y : 0;
    if (!start.gesture) return;
    settleSwipe(start.gesture, dx >= 88 && dx > Math.abs(dy) * 1.25);
  },
  { passive: true },
);

document.addEventListener(
  'touchcancel',
  () => {
    if (edgeSwipeStart?.gesture) settleSwipe(edgeSwipeStart.gesture, false);
    edgeSwipeStart = null;
  },
  { passive: true },
);

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const dialogRoot = $('#dialog-root');
  if (dialogRoot && dialogRoot.innerHTML.trim()) {
    dialogRoot.innerHTML = '';
    return;
  }
  const suggestions = $('#suggestions');
  if (suggestions && !suggestions.classList.contains('hidden')) {
    suggestions.classList.add('hidden');
  } else if (screenState.openRow) resetRow();
  else if (canReturnToPreviousView()) returnToPreviousView();
  else if (!$('#search-row').classList.contains('hidden')) $('#search-toggle').click();
});

function swipeMarkup(s, card) {
  return (
    '<div class="swipe-row"><div class="row-actions" hidden><button data-quick="edit">' +
    translate('edit_2') +
    '</button><button data-quick="archive">' +
    translate('archive_2') +
    '</button><button data-quick="delete">' +
    translate('delete') +
    '</button></div>' +
    card +
    '</div>'
  );
}
function resetRow(row = screenState.openRow) {
  if (!row) return;
  row.querySelector('article').style.translate = '';
  row.querySelector('.row-actions').hidden = true;
  if (screenState.openRow === row) screenState.openRow = null;
}
document.addEventListener(
  'pointerdown',
  (e) => {
    if (screenState.openRow && !screenState.openRow.contains(e.target)) resetRow();
  },
  true,
);
function bindSwipes(host) {
  resetRow();
  for (const row of host.querySelectorAll('.swipe-row')) {
    const card = row.querySelector('article'),
      actions = row.querySelector('.row-actions'),
      id = card.dataset.open;
    let drag = null,
      blockClick = false;
    card.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0 || e.clientX < 27) return;
      blockClick = false;
      drag = {
        x: e.clientX,
        y: e.clientY,
        offset: screenState.openRow === row ? parseInt(card.style.translate) : 0,
      };
      card.setPointerCapture(e.pointerId);
    };
    card.onpointermove = (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (!drag.moved) {
        if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 6) {
          drag = null;
          return;
        }
        if (Math.abs(dx) < 9) return;
        drag.moved = true;
        blockClick = true;
        row.classList.add('dragging');
      }
      drag.value = Math.min(92, Math.max(-164, dx + drag.offset));
      actions.hidden = false;
      actions.dataset.side = drag.value > 0 ? 'edit' : 'manage';
      card.style.translate = drag.value + 'px';
    };
    card.onpointerup = () => {
      row.classList.remove('dragging');
      if (drag?.moved) {
        if (Math.abs(drag.value) > 42) {
          card.style.translate = drag.value > 0 ? '92px' : '-164px';
          screenState.openRow = row;
        } else resetRow(row);
      }
      drag = null;
    };
    card.onpointercancel = () => {
      drag = null;
      row.classList.remove('dragging');
      resetRow(row);
    };
    card.addEventListener(
      'click',
      (e) => {
        if (blockClick || screenState.openRow === row) {
          e.stopImmediatePropagation();
          if (!blockClick) resetRow(row);
          blockClick = false;
        }
      },
      true,
    );
    actions.onclick = (e) => {
      const action = e.target.dataset.quick;
      if (!action) return;
      resetRow(row);
      if (action === 'edit') openForm(find(id), { fromList: true });
      if (action === 'archive') changeRecord(id, action);
      if (action === 'delete') askDelete(id);
    };
  }
}

export { swipeMarkup, bindSwipes };
