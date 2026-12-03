/* Old directory HTML loads this URL after its label. Give it the current destination. */
(() => {
  const nav = document.querySelector('.site-nav');
  const label = nav?.querySelector('.pocket-label');
  if (!label || label.closest('a')) return;

  const about = new URL('../about/', document.currentScript.src);
  const link = document.createElement('a');
  link.href = about.href;
  link.className = 'tuotuo-about';
  link.setAttribute('data-personal-link', '');
  link.setAttribute('aria-label', 'Tuo Tuo — About Me');
  link.textContent = '(Tuo Tuo)';
  // Cached pages may also retain their original red active-link stylesheet.
  link.style.color = 'inherit';
  link.style.textDecoration = 'none';
  const trigger = label.closest('.tuotuo-pocket-trigger') || label;
  trigger.replaceWith(link);
})();
