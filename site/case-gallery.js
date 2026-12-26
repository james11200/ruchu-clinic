(() => {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const section = document.getElementById('cases');
    const track = section?.querySelector('.case-track');
    const controls = section?.querySelector('.case-controls');
    if (section?.hidden || !track || !controls) return;

    const cards = [...track.children];
    if (cards.length < 2) {
      controls.hidden = true;
      return;
    }
    const prev = section.querySelector('.case-prev');
    const next = section.querySelector('.case-next');
    const position = section.querySelector('.case-position');
    const meter = section.querySelector('.case-meter i');
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const pad = n => String(n).padStart(2, '0');
    let stops = [];
    let visible = 1;
    let max = 0;

    function nearest() {
      const x = track.scrollLeft;
      return stops.reduce((best, left, i) =>
        Math.abs(left - x) < Math.abs(stops[best] - x) ? i : best, 0);
    }

    function update() {
      if (controls.hidden) return;
      const x = Math.max(0, Math.min(track.scrollLeft, max));
      prev.disabled = x <= 1;
      next.disabled = x >= max - 1;
      const first = nearest() + 1;
      const range = visible > 1 ? pad(first) + ' – ' + pad(first + visible - 1) : pad(first);
      const label = range + ' / ' + pad(cards.length);
      if (position.textContent !== label) position.textContent = label;
      meter.style.transform = 'translateX(' + (100 * x / track.clientWidth) + '%)';
    }

    function measure() {
      max = track.scrollWidth - track.clientWidth;
      controls.hidden = max <= 1;
      if (controls.hidden) return;
      const bounds = cards.map(card => card.getBoundingClientRect());
      const start = bounds[0].left;
      // Ignore partial previews. The last stop aligns the final card's right edge.
      visible = Math.max(1, bounds.filter(rect => rect.right - start <= track.clientWidth + 1).length);
      stops = bounds.slice(0, cards.length - visible).map(rect => rect.left - start);
      stops.push(max);
      meter.style.width = (100 * track.clientWidth / track.scrollWidth) + '%';
      update();
    }

    function moveTo(index) {
      if (controls.hidden) return;
      const left = stops[Math.max(0, Math.min(index, stops.length - 1))];
      track.scrollTo({ left, behavior: reduceMotion.matches ? 'instant' : 'smooth' });
      if (reduceMotion.matches) update();
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    observer.observe(cards[0]);
    track.addEventListener('scroll', update, { passive: true });
    prev.addEventListener('click', () => moveTo(nearest() - 1));
    next.addEventListener('click', () => moveTo(nearest() + 1));
    section.addEventListener('keydown', event => {
      if (!track.contains(event.target) && !controls.contains(event.target)) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const direction = event.key === 'ArrowRight' ? 1 : -1;
      const card = event.target.closest('.case-track > li');
      const index = card ? cards.indexOf(card) + direction : nearest() + direction;
      if (card) cards[index]?.querySelector('.case-photo')?.focus({ preventScroll: true });
      moveTo(index);
    });

    // Touch and trackpad gestures stay native. Only mouse drags need emulation.
    let drag;
    let moved = false;
    track.addEventListener('dragstart', event => event.preventDefault());
    track.addEventListener('pointerdown', event => {
      moved = false;
      if (controls.hidden || event.pointerType !== 'mouse' || event.button !== 0) return;
      drag = { id: event.pointerId, x: event.clientX, left: track.scrollLeft, index: nearest() };
      event.target.setPointerCapture(event.pointerId);
    });
    track.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      const dx = drag.x - event.clientX;
      if (!moved && Math.abs(dx) < 6) return;
      moved = true;
      track.classList.add('is-dragging');
      track.scrollLeft = drag.left + dx;
    });
    track.addEventListener('lostpointercapture', event => {
      if (drag?.id !== event.pointerId) return;
      if (moved) {
        const distance = track.scrollLeft - drag.left;
        let index = nearest();
        if (index === drag.index && Math.abs(distance) > 45) index += Math.sign(distance);
        track.classList.remove('is-dragging');
        moveTo(index);
      }
      drag = null;
    });
    track.addEventListener('click', event => {
      if (!moved || event.detail === 0) return;
      event.preventDefault();
      event.stopPropagation();
    }, true);
  });
})();
