/* Compose locally; the visitor chooses a mail app or copies the draft. */
(() => {
  'use strict';
  const form = document.querySelector('[data-contact-form]');
  if (!form) return;
  const recipient = form.dataset.recipient;
  const from = form.querySelector('[name="from"]');
  const message = form.querySelector('[name="message"]');
  const status = document.querySelector('[data-contact-status]');
  const copyAddress = document.querySelector('[data-copy-email]');
  const copyDraft = document.querySelector('[data-copy-draft]');
  const manualAddress = document.querySelector('[data-copy-fallback]');
  const manualDraft = document.querySelector('[data-draft-fallback]');
  const subject = 'Message from your portfolio';
  const body = () => message.value.trim().replace(/\r?\n/g,'\r\n') + '\r\n\r\nReply to: ' + from.value.trim();
  const draftText = () => 'To: ' + recipient + '\r\nSubject: ' + subject + '\r\n\r\n' + body();
  const updateDraft = () => {
    form.action = 'mailto:' + recipient + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body());
    message.setCustomValidity(message.value && !message.value.trim() ? 'Please write a message.' : '');
  };

  // A single tab-local draft belongs to its originating history entry.
  // Save as the user types, including the last keystroke before a reload.
  const storageKey = 'songdong:contact-draft';
  let entry = history.state?.contactEntry;
  let discarded = false;
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (entry && saved?.entry === entry) {
      from.value = saved.from;
      message.value = saved.message;
    }
  } catch (_) {}
  function save() {
    try {
      if (discarded || (!from.value && !message.value)) {
        if (entry && JSON.parse(sessionStorage.getItem(storageKey))?.entry === entry) sessionStorage.removeItem(storageKey);
        return;
      }
      if (!entry) {
        entry = crypto.randomUUID();
        history.replaceState({...history.state, contactEntry:entry}, '');
      }
      sessionStorage.setItem(storageKey, JSON.stringify({entry, from:from.value, message:message.value}));
    } catch (_) {} // A browser that disables session storage can still compose.
  }
  window.addEventListener('pageshow', event => {
    if (event.persisted && discarded) {form.reset(); copyDraft.hidden=true; manualDraft.hidden=true; manualAddress.hidden=true; status.textContent='';}
    discarded = false;
    updateDraft();
  });
  const backLinks = document.querySelectorAll('[data-contact-back]');
  for (const link of backLinks) link.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    discarded = true;
    save();
    form.reset();
    clearFeedback();
    updateDraft();
  });

  let revision = 0;
  const clearFeedback = () => {
    ++revision;
    copyDraft.hidden = true; manualDraft.hidden = true; manualAddress.hidden = true;
    status.textContent = '';
  };
  form.addEventListener('input', () => {discarded=false; updateDraft(); save(); clearFeedback();});
  form.addEventListener('submit', event => {
    event.preventDefault();
    updateDraft();
    if (!form.reportValidity()) return;
    clearFeedback();
    copyDraft.hidden = false;
    status.textContent = 'Continue in your email app, or copy the draft for webmail.';
    window.location.href = form.action;
  });

  const resetTimers = new WeakMap();
  async function copy(button, text, fallback, label) {
    if (button.getAttribute('aria-busy') === 'true') return;
    clearTimeout(resetTimers.get(button));
    const version = ++revision;
    const original = button === copyDraft ? 'Copy draft' : 'Copy';
    let copied = false;
    manualAddress.hidden = true; manualDraft.hidden = true;
    button.setAttribute('aria-disabled','true');
    button.setAttribute('aria-busy','true');
    button.textContent = 'Copying…';
    status.textContent = 'Copying ' + label + '…';
    try {
      await navigator.clipboard.writeText(text);
      if (revision === version) {
        copied = true;
        status.textContent = label[0].toUpperCase() + label.slice(1) + ' copied.';
      }
    } catch (_) {
      if (revision !== version) return;
      fallback.hidden = false;
      const field = fallback.querySelector('input,textarea');
      field.value = text; field.focus(); field.select();
      status.textContent = 'Automatic copy was unavailable. The ' + label + ' is selected for manual copying.';
    } finally {
      button.removeAttribute('aria-disabled');
      button.removeAttribute('aria-busy');
      button.textContent = copied ? 'Copied' : original;
      if (copied) resetTimers.set(button, setTimeout(() => {button.textContent = original;}, 1800));
    }
  }
  copyAddress.hidden = false;
  copyAddress.addEventListener('click', () => copy(copyAddress,recipient,manualAddress,'email address'));
  copyDraft.addEventListener('click', () => copy(copyDraft,draftText(),manualDraft,'email draft'));
  try {
    const previous = new URL(document.referrer);
    if (previous.origin === location.origin && previous.pathname !== location.pathname &&
        !/\/contact\/(?:index\.html)?$/.test(previous.pathname)) {
      backLinks.forEach(link => {link.href = previous.href;});
    }
  } catch (_) {}
  updateDraft();
  form.hidden = false;
})();
