(() => {
  'use strict';
  const one = (selector, scope = document) => scope.querySelector(selector);
  const all = selector => document.querySelectorAll(selector);
  const data = window.RUCHU;
  const preview = window.RUCHU_PREVIEW;
  const content = id => data[id].length ? data[id] : preview[id];
  const pad = n => String(n).padStart(2, '0');

  function add(parent, tag, text, className) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    parent.append(el);
    return el;
  }

  if (!document.documentElement.hasAttribute('data-show-drafts')) {
    for (const section of all('[data-requires-material]')) {
      if (data[section.dataset.section].length) continue;
      section.hidden = true;
      for (const link of all('nav a[href="#' + section.id + '"]')) link.hidden = true;
    }
  }

  if (!one('.chapter-list section:not([hidden])')) {
    one('#expertise-title').textContent = '專業理念';
  }

  const filters = one('.filters');
  const treatments = all('[data-topics]');
  filters.hidden = false;
  filters.addEventListener('click', event => {
    const selected = event.target.closest('[data-filter]');
    if (!selected) return;
    const topic = selected.dataset.filter;
    for (const button of filters.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button === selected));
    }
    let count = 0;
    for (const row of treatments) {
      row.hidden = topic !== 'all' && !row.dataset.topics.split(' ').includes(topic);
      if (row.hidden) row.open = false;
      else count++;
    }
    one('.filter-count').textContent = '共 ' + count + ' 項';
  });

  const mast = one('.mast');
  const menu = one('#menu');
  const logo = one('.brand');
  if (data.logo.length) {
    const { image, title, alt } = data.logo[0];
    const custom = new Image();
    custom.src = image;
    custom.alt = alt || title;
    custom.className = 'brand-custom';
    logo.replaceChildren(custom);
    const icon = one('link[rel="icon"]');
    icon.removeAttribute('type');
    icon.href = image;
  }
  for (const target of all('.menu .brand, footer .brand')) {
    target.replaceChildren(...Array.from(logo.children, node => node.cloneNode(true)));
  }
  function positionHeader() {
    mast.classList.toggle('solid', window.scrollY > 65);
  }
  positionHeader();
  window.addEventListener('scroll', positionHeader, { passive: true });
  one('.menu-open').addEventListener('click', () => menu.showModal());
  menu.addEventListener('click', event => {
    if (event.target.closest('a, .menu-close')) menu.close();
  });

  // Keep manual navigation stable for reading and for reduced motion users.
  const hero = one('.hero');
  const slides = content('hero');
  const gallery = one('.hero-art');
  const rail = one('.rail i');
  const explore = one('.explore');
  let current = 0;
  const pictures = slides.map((slide, index) => {
    const img = new Image();
    img.alt = '';
    img.fetchPriority = index === 0 ? 'high' : 'low';
    img.src = slide.image;
    gallery.append(img);
    return img;
  });
  const opening = one('.opening');
  if (data.logo.length) opening.replaceChildren(one('.brand-custom').cloneNode(true));
  const finishOpening = () => opening.classList.add('ready');
  if (location.hash || window.scrollY || pictures[0].complete) {
    opening.remove();
  } else {
    pictures[0].decode().then(finishOpening, finishOpening);
  }
  hero.classList.toggle('custom', Boolean(data.hero.length));
  one('.total').textContent = pad(slides.length);
  rail.style.width = 100 / slides.length + '%';
  if (slides.length < 2) {
    one('.progress').hidden = true;
    one('.controls').hidden = true;
  }

  function showSlide(n) {
    current = (n + slides.length) % slides.length;
    const slide = slides[current];
    pictures.forEach((img, i) => img.classList.toggle('active', i === current));
    hero.classList.toggle('light', slide.image === 'assets/interior.webp');
    const eyebrow = one('.eyebrow', hero);
    eyebrow.textContent = slide.subtitle || 'THE TRUTH CLINIC';
    eyebrow.lang = slide.subtitle ? 'zh-Hant-TW' : 'en';
    one('h1').textContent = slide.title;
    one('.hero-lead').textContent = slide.description || '';
    one('.current').textContent = pad(current + 1);
    rail.style.transform = 'translateX(' + current * 100 + '%)';
    explore.href = slide.url || slide.target || '#about';
    one('span', explore).textContent = slide.action || (slide.url ? '了解更多' : '探索如初');
  }
  showSlide(0);
  one('.prev').addEventListener('click', () => showSlide(current - 1));
  one('.next').addEventListener('click', () => showSlide(current + 1));
  hero.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      showSlide(current + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  let start;
  hero.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  hero.addEventListener('touchend', event => {
    if (!start) return;
    const dx = event.changedTouches[0].clientX - start.clientX;
    const dy = event.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > Math.max(54, Math.abs(dy) * 1.5)) showSlide(current + (dx < 0 ? 1 : -1));
    start = null;
  }, { passive: true });

  const casePhotos = content('cases').filter(item => item.image);
  const caseTexts = data.cases.filter(item => !item.image);
  const topics = {
    about: ['品牌理念', 'About The Truth Clinic'],
    space: ['診所空間', 'Our Space'],
    doctors: ['醫師團隊', 'Doctors'],
    devices: ['儀器介紹', 'Technology'],
    certificates: ['診所證書', 'Credentials'],
    cases: ['治療案例', 'Cases'],
    caseTexts: ['治療案例', 'Cases'],
    guide: ['閱讀指南', 'Guide'],
    stories: ['美麗如初見證', 'True Stories'],
    journal: ['衛教專欄', 'Journal'],
    visit: ['地址與交通', 'Visit']
  };
  function readButton(parent, id, index, className) {
    const button = add(parent, 'button', '', className);
    button.dataset.read = id;
    button.dataset.index = index;
    button.setAttribute('aria-haspopup', 'dialog');
    return button;
  }
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-read]');
    if (!trigger) return;
    const id = trigger.dataset.read;
    const [label, english] = topics[id];
    trigger.focus({ preventScroll: true });
    const items = { cases: casePhotos, caseTexts, guide: preview.guide }[id] || content(id);
    window.openReader({ label, english, items, gallery: id === 'cases', index: Number(trigger.dataset.index || 0) });
  });

  const photos = content('space');
  one('.photo img').src = photos[0].image;
  one('.photo img').alt = photos[0].alt || photos[0].title;
  one('.photo-count').textContent = pad(photos.length) + (photos.length === 1 ? ' photo' : ' photos');
  if (!data.space.length) one('.caption span').textContent = '診所空間示意';
  const intro = data.about[0] || preview.aboutIntro;
  one('.about-intro').textContent = intro.title;
  one('.about-copy .prose').textContent = intro.description || intro.subtitle || '';

  const arrow = one('.explore .icon');
  const track = one('.case-track');
  track.hidden = !casePhotos.length;
  one('.case-note').hidden = Boolean(data.cases.length);
  casePhotos.forEach((item, index) => {
    const button = readButton(add(track, 'li'), 'cases', index, 'case-photo');
    button.setAttribute('aria-label', '放大照片，' + item.title);
    const frame = add(button, 'span', '', 'case-frame');
    const image = add(frame, 'img');
    image.loading = 'lazy';
    image.draggable = false;
    image.alt = item.alt || item.title;
    image.src = item.image;
    const zoom = arrow.cloneNode(true);
    one('use', zoom).setAttribute('href', '#enlarge');
    frame.append(zoom);
    const title = add(button, 'span', '', 'case-title');
    add(title, 'small', pad(index + 1));
    add(title, 'span', item.title);
  });
  caseTexts.forEach((item, index) => {
    const button = readButton(one('.case-details'), 'caseTexts', index, 'article-row');
    add(button, 'small', pad(index + 1));
    add(button, 'span', item.title);
    button.append(arrow.cloneNode(true));
  });
  const portrait = data.doctors.find(item => item.image);
  if (portrait) {
    const photo = one('.care-photo img');
    photo.src = portrait.image;
    photo.alt = portrait.alt || portrait.title;
    photo.classList.add('portrait');
  }
  const examples = [];
  if (!data.hero.length) examples.push('首頁輪播');
  if (!data.space.length) examples.push('診所空間');
  if (!portrait) examples.push('諮詢照片');
  const note = one('.demo-info');
  if (!examples.length) note.remove();
  else if (examples.length < 3) note.textContent = examples.join('、') + '為情境示意';

  function showChapter(id, open) {
    const section = document.getElementById(id);
    const button = one('.chapter', section);
    button.setAttribute('aria-expanded', String(open));
    one('.chapter-body', section).hidden = !open;
  }
  for (const container of all('.chapter-list section')) {
    const id = container.id;
    const button = one('.chapter', container);
    button.addEventListener('click', () => showChapter(id, button.getAttribute('aria-expanded') !== 'true'));
    const panel = one('.chapter-body', container);
    if (!data[id].length) {
      add(panel, 'p', preview[id]);
    } else {
      data[id].forEach((item, i) => {
        const row = readButton(panel, id, i);
        add(row, 'span', item.title);
        row.append(arrow.cloneNode(true));
      });
    }
  }
  // Expand the destination before measuring its scroll position, including repeat clicks.
  function reveal(hash) {
    const id = hash.slice(1);
    if (['doctors', 'devices', 'certificates'].includes(id)) showChapter(id, true);
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (link) reveal(link.hash);
  });
  window.addEventListener('hashchange', () => reveal(location.hash));
  reveal(location.hash);

  content('journal').forEach((article, i) => {
    const button = readButton(one('.articles'), 'journal', i, 'article-row');
    add(button, 'small', pad(i + 1));
    add(button, 'span', article.title);
    button.append(arrow.cloneNode(true));
  });

  const visit = one('.visit-items');
  const links = one('.link-items');
  if (!data.visit.length) add(visit, 'p', '診所地址、Ａ棟入口與交通方式將於此公布。');
  data.visit.forEach((item, index) => {
    add(visit, 'p', [item.title, item.subtitle, item.description].filter(Boolean).join('\n'));
    if (item.image || item.body || item.url) {
      const details = readButton(visit, 'visit', index);
      add(details, 'span', '查看交通資訊');
      details.append(arrow.cloneNode(true));
    }
  });
  if (!data.links.length) {
    const prepare = add(links, 'button', '諮詢準備');
    prepare.dataset.consult = '';
    prepare.setAttribute('aria-haspopup', 'dialog');
    prepare.append(arrow.cloneNode(true));
    add(links, 'p', '線上預約尚未開放。');
  }
  for (const item of data.links) {
    const link = add(links, 'a', item.title);
    link.href = item.url;
    if (link.protocol === 'https:') {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    link.append(one('.book .icon').cloneNode(true));
  }
})();
