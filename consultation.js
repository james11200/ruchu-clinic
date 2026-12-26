(() => {
  const dialog = document.createElement('dialog');
  dialog.id = 'consultation';
  dialog.className = 'consult-dialog';
  dialog.setAttribute('aria-labelledby', 'consult-title');
  dialog.setAttribute('aria-describedby', 'consult-note');
  dialog.innerHTML = `
    <div class="consult-panel">
      <button class="consult-close" type="button" aria-label="關閉預約諮詢">
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 5l14 14M5 19L19 5"/>
        </svg>
      </button>
      <p class="consult-kicker" lang="en">Consultation</p>
      <h2 id="consult-title" tabindex="-1" autofocus>預約諮詢</h2>
      <p class="consult-intro">你不需要先決定要做什麼療程。<br>帶著你的疑問來，讓我們一起了解什麼適合你，什麼可以不做。</p>
      <p id="consult-note">線上預約尚未開放。您可以先整理想問的問題，複製後留存。</p>
      <fieldset>
        <legend>想了解的項目<span>可複選</span></legend>
        <div class="consult-options">
          ${['初診流程', '諮詢費用', '可預約時段', '交通方式'].map(topic => `
            <label><input type="checkbox" value="${topic}">${topic}</label>
          `).join('')}
        </div>
      </fieldset>
      <label for="consult-message">詢問內容</label>
      <textarea id="consult-message" readonly rows="3"></textarea>
      <div class="consult-actions">
        <button class="consult-copy" type="button">
          <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="8" y="8" width="12" height="13" rx="2"/>
            <path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2"/>
          </svg>
          複製詢問內容
        </button>
        <a class="consult-link" hidden>
          <span></span>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 19L19 5M5 5h14v14"/>
          </svg>
        </a>
      </div>
      <p class="consult-status" role="status"></p>
    </div>`;
  document.body.append(dialog);

  const message = dialog.querySelector('textarea');
  const status = dialog.querySelector('.consult-status');
  const link = dialog.querySelector('.consult-link');
  const channel = window.RUCHU?.links?.[0];
  if (/^(https:\/\/|mailto:|tel:)/i.test(channel?.url)) {
    link.href = channel.url;
    link.querySelector('span').textContent = channel.title;
    if (link.protocol === 'https:') {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    link.hidden = false;
    dialog.querySelector('#consult-note').textContent = '可直接透過下方管道預約，或先勾選項目，複製想詢問的內容。';
  }

  if (link.hidden) {
    dialog.querySelector('#consult-title').textContent = '諮詢準備';
    for (const button of document.querySelectorAll('.book')) {
      button.firstChild.textContent = '諮詢準備';
    }
  }

  let treatment;
  function updateMessage() {
    const topics = Array.from(dialog.querySelectorAll('input:checked'), input => input.value);
    message.value = topics.length
      ? `您好，我想預約如初本然的初次諮詢，也想了解${topics.join('、')}，謝謝您。`
      : '您好，我想預約如初本然的初次諮詢，請問該如何安排？';
    if (treatment) {
      const name = treatment.querySelector('summary').textContent;
      const question = treatment.querySelector('.question').textContent;
      message.value += '\n關於' + name + '，' + question;
    }
    message.rows = treatment ? 6 : 3;
    status.textContent = '';
  }
  dialog.addEventListener('change', updateMessage);
  updateMessage();

  dialog.querySelector('.consult-copy').addEventListener('click', async () => {
    const text = message.value;
    try {
      await navigator.clipboard.writeText(text);
      if (message.value === text) status.textContent = '已複製，尚未送出預約。';
    } catch {
      if (!dialog.open || message.value !== text) return;
      message.focus();
      message.select();
      message.setSelectionRange(0, text.length);
      status.textContent = '無法自動複製，請手動複製上方文字。';
    }
  });

  let opener;
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-consult]');
    if (!trigger || dialog.open) return;
    event.preventDefault();
    opener = trigger;
    treatment = trigger.closest('[data-topics]');
    updateMessage();
    dialog.showModal();
    dialog.scrollTop = 0;
  });
  dialog.querySelector('.consult-close').addEventListener('click', () => dialog.close());
  let onBackdrop = false;
  dialog.addEventListener('pointerdown', event => { onBackdrop = event.target === dialog; });
  dialog.addEventListener('click', event => {
    if (onBackdrop && event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (!dialog.open) opener?.focus({ preventScroll: true });
  });
})();
