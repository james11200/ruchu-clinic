(() => {
  'use strict';

  function element(parent, tag, name) {
    const el = document.createElement(tag);
    el.className = 'reader-' + name;
    parent.append(el);
    return el;
  }

  function button(parent, name, label, action) {
    const el = element(parent, 'button', name);
    el.type = 'button';
    el.setAttribute('aria-label', label);
    el.addEventListener('click', action);
    return el;
  }

  const dialog = element(document.body, 'dialog', 'modal');
  dialog.setAttribute('aria-labelledby', 'reader-title');
  const header = element(dialog, 'div', 'header');
  const english = element(header, 'span', 'english');
  english.lang = 'en';
  const label = element(header, 'span', 'label');
  const zoom = button(header, 'zoom', '放大照片', () => setZoom(!zoomed));
  const close = button(header, 'close', '關閉', () => dialog.close());
  close.autofocus = true;

  const scroll = element(dialog, 'div', 'scroll');
  scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-label', '閱讀內容');
  const media = element(scroll, 'div', 'media');
  const copy = element(scroll, 'div', 'copy');
  const title = element(copy, 'h2', 'title');
  title.id = 'reader-title';
  title.setAttribute('aria-live', 'polite');
  const subtitle = element(copy, 'p', 'subtitle');
  const description = element(copy, 'p', 'description');
  const body = element(copy, 'p', 'body');
  const link = element(copy, 'a', 'link');
  link.rel = 'noopener noreferrer';

  const footer = element(dialog, 'div', 'footer');
  button(footer, 'prev', '上一則', () => step(-1));
  const count = element(footer, 'span', 'count');
  button(footer, 'next', '下一則', () => step(1));

  let items = [];
  let current = 0;
  let opener;
  let gallery = false;
  let zoomed = false;
  let drag;

  function setZoom(active) {
    zoomed = active;
    zoom.setAttribute('aria-pressed', String(active));
    zoom.setAttribute('aria-label', active ? '還原照片大小' : '放大照片至兩倍');
    zoom.textContent = active ? '1×' : '2×';
    media.classList.toggle('is-zoomed', active);
    if (active) {
      media.scrollLeft = (media.scrollWidth - media.clientWidth) / 2;
      media.scrollTop = (media.scrollHeight - media.clientHeight) / 2;
    }
  }

  // At 1× allow vertical scrolling. At 2× the native scroll area pans on touch.
  media.addEventListener('pointerdown', event => {
    drag = null;
    if (!gallery || zoom.hidden || !event.isPrimary || event.button !== 0) return;
    media.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY,
      left: media.scrollLeft, top: media.scrollTop, moved: false };
  });
  media.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > 7) drag.moved = true;
    if (zoomed && event.pointerType === 'mouse' && drag.moved) {
      media.scrollLeft = drag.left - dx;
      media.scrollTop = drag.top - dy;
    }
  });
  media.addEventListener('pointercancel', () => { drag = null; });
  media.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 8) setZoom(!zoomed);
    else if (!zoomed && items.length > 1 && Math.abs(dx) > Math.max(40, Math.abs(dy) * 1.3)) {
      step(dx < 0 ? 1 : -1);
    }
    drag = null;
  });

  function render() {
    const item = items[current];
    const photo = !gallery && item.image && !item.description && !item.body;
    dialog.classList.toggle('reader-gallery', gallery && Boolean(item.image));
    dialog.classList.toggle('reader-photo', Boolean(photo));
    dialog.classList.toggle('reader-split', Boolean(!gallery && item.image && !photo));
    drag = null;
    zoom.hidden = true;
    setZoom(false);
    media.replaceChildren();
    media.hidden = !item.image;
    if (item.image) {
      const image = element(media, 'img', 'image');
      image.alt = item.alt || item.title;
      if (gallery) {
        image.draggable = false;
        image.onload = () => {
          if (!image.isConnected) return;
          dialog.style.setProperty('--ratio', image.naturalWidth / image.naturalHeight);
          zoom.hidden = false;
        };
        image.onerror = () => {
          if (image.isConnected) media.textContent = '暫時無法顯示這張照片。';
        };
      }
      image.src = item.image;
    }
    title.textContent = item.title;
    subtitle.textContent = item.subtitle || '';
    description.textContent = item.description || '';
    body.textContent = item.body || '';

    link.hidden = !/^(https:\/\/|tel:|mailto:)/i.test(item.url || '');
    link.removeAttribute('href');
    if (!link.hidden) {
      link.href = item.url;
      link.target = link.protocol === 'https:' ? '_blank' : '_self';
      link.textContent = link.protocol === 'tel:' ? '撥打電話'
        : link.protocol === 'mailto:' ? '撰寫郵件' : '開啟連結';
    }
    count.textContent = [current + 1, items.length].map(n => String(n).padStart(2, '0')).join('  /  ');
    scroll.scrollTop = 0;
  }

  function step(delta) {
    if (document.activeElement === link || document.activeElement === zoom) scroll.focus({ preventScroll: true });
    current = (current + delta + items.length) % items.length;
    render();
  }

  dialog.addEventListener('keydown', event => {
    if (items.length < 2 || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      event.stopPropagation();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  function outside(event) {
    const rect = dialog.getBoundingClientRect();
    return event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right
      || event.clientY < rect.top || event.clientY > rect.bottom);
  }
  let fromBackdrop = false;
  dialog.addEventListener('pointerdown', event => { fromBackdrop = outside(event); });
  dialog.addEventListener('click', event => {
    if (fromBackdrop && outside(event)) dialog.close();
    fromBackdrop = false;
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  });

  window.openReader = options => {
    if (!Array.isArray(options?.items) || !options.items.length) return;
    items = options.items;
    gallery = Boolean(options.gallery);
    const index = options.index;
    current = Number.isInteger(index) && index >= 0 && index < items.length ? index : 0;
    english.textContent = options.english || '';
    label.textContent = options.label || '';
    footer.hidden = items.length < 2;
    render();
    if (!dialog.open) {
      opener = document.activeElement;
      dialog.showModal();
    }
    close.focus({ preventScroll: true });
  };
})();
