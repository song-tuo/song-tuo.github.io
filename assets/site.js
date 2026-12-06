/* Independent native interactions; no Cargo runtime or external API. */
(() => {
  if (window.SongDongNavigationUI) return;
  const eventElement = target => target?.nodeType === 1 ? target : target?.parentElement;
  const editableTarget = target => {
    const element = eventElement(target);
    return !!element && (element.matches('input,textarea') || element.isContentEditable);
  };
  const citationFor = node => eventElement(node)?.closest('[data-copyable-citation]');
  // A keyboard copy can target the body even when the selection is inside the citation.
  const citationSelected = () => {
    const selection = window.getSelection();
    return selection?.rangeCount === 1 && !selection.isCollapsed &&
      !!citationFor(selection.getRangeAt(0).commonAncestorContainer);
  };
  for (const type of ['selectstart','copy','cut','paste']) {
    document.addEventListener(type,event => {
      if (editableTarget(event.target)) return;
      if (type === 'selectstart' && citationFor(event.target)) return;
      if (type === 'copy' && citationSelected()) return;
      event.preventDefault();
    },true);
  }
  document.addEventListener('keydown',event => {
    if (editableTarget(event.target) || event.altKey || event.shiftKey) return;
    if ((event.ctrlKey || event.metaKey) && ['a','c','x','v'].includes(event.key.toLowerCase())) {
      if (event.key.toLowerCase() === 'c' && citationSelected()) return;
      event.preventDefault();
    }
  },true);
  // Suppress the text/image callout and drag paths without intercepting taps,
  // scrolling, pinch zoom, Tab navigation, or controls inside an editor.
  for (const type of ['contextmenu','dragstart']) {
    document.addEventListener(type,event => {
      if (type === 'contextmenu' && citationFor(event.target)) return;
      if (!editableTarget(event.target)) event.preventDefault();
    },true);
  }
  const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)');
  const mobile = matchMedia('(max-width:800px)');
  const nav = document.querySelector('.site-nav');
  const menu = document.querySelector('[data-menu]');
  const ease = 'cubic-bezier(.22,.68,0,1)';
  const lockScroll = () => { document.body.style.overflow = nav?.classList.contains('menu-open') || document.querySelector('.lightbox[open]') ? 'hidden' : ''; };
  const setMenu = requested => {
    const open = requested && mobile.matches, wasOpen = nav?.classList.contains('menu-open');
    // A touch tap in WebKit can leave focus on body while keys still target the index.
    if (!open && wasOpen && (nav.contains(document.activeElement) || document.activeElement === document.body)) {
      menu?.focus({preventScroll:true});
    }
    nav?.classList.toggle('menu-open',open);
    if (nav) nav.inert = mobile.matches && !open;
    menu?.setAttribute('aria-expanded',String(open));
    if (menu) menu.textContent = open ? 'Close' : 'Index';
    const main = document.querySelector('main');
    if (main) main.inert = open;
    lockScroll();
  };
  menu?.addEventListener('click',() => setMenu(!nav.classList.contains('menu-open')));
  mobile.addEventListener('change',() => setMenu(false));
  setMenu(false);
  window.addEventListener('keydown',event => {
    if (!nav?.classList.contains('menu-open') || document.querySelector('.lightbox[open]')) return;
    if (event.key === 'Escape') setMenu(false);
    if (event.key !== 'Tab') return;
    const headerLinks = document.querySelectorAll('.mobile-header a[href],.mobile-header button');
    const focusable = [...headerLinks,...nav.querySelectorAll('a[href],button,[tabindex="0"]')].filter(el => !el.closest('[inert]') && el.getClientRects().length);
    const first = focusable[0], last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  });

  const normalizePath = path => {
    try { path = decodeURIComponent(path); } catch (_) {}
    return path.replace(/\/index\.html$/,'').replace(/\/$/,'');
  };
  const homePath = new URL(nav?.querySelector('h1 a')?.href || location.href).pathname;
  const scrollKey = () => `songdong:nav-scroll:${homePath}:${mobile.matches ? 'mobile' : 'desktop'}`;
  const rememberNav = () => { try { sessionStorage.setItem(scrollKey(),String(nav?.scrollTop || 0)); } catch (_) {} };
  const restoreNav = () => { try { if (nav) nav.scrollTop = Number(sessionStorage.getItem(scrollKey())) || 0; } catch (_) {} };
  // A touch browser can move a synthesized click onto a nearby link. Check
  // where the finger actually lifted, including the shorter line of a title.
  function projectAtPoint(x,y) {
    const link = document.elementFromPoint(x,y)?.closest('a.project-link');
    if (!link) return null;
    const lines = Array.from(link.querySelector('.nav-title').getClientRects());
    if (lines.length < 2) return link;
    const distance = rect => Math.abs(y - (rect.top + rect.bottom) / 2);
    const line = lines.reduce((a,b) => distance(a) <= distance(b) ? a : b);
    return x >= line.left && x <= line.right ? link : null;
  }
  let touchedProject;
  nav?.addEventListener('pointerup',event => {
    touchedProject = event.isPrimary && event.pointerType === 'touch'
      ? projectAtPoint(event.clientX,event.clientY) : undefined;
  },{passive:true});
  nav?.addEventListener('click',event => {
    const touched = touchedProject;
    touchedProject = undefined;
    if (touched === undefined || event.detail === 0) return;
    const link = eventElement(event.target)?.closest('a.project-link');
    if (link && link !== touched) {
      event.preventDefault();
      event.stopPropagation();
    }
  },true);
  document.querySelectorAll('.site-nav a').forEach(link => {
    if (link.closest('li')) {
      if (!link.querySelector(':scope > .nav-title')) {
        const label = document.createElement('span'); label.className = 'nav-title';
        label.append(...link.childNodes); link.append(label);
      }
      link.classList.add('project-link');
    }
    link.addEventListener('click',event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target === '_blank' || link.hasAttribute('download')) return;
      rememberNav(); link.classList.add('is-opening');
      // The navigation controller commits normal project clicks; modified clicks remain native.
    });
  });
  const syncNavigation = (url = location.href) => {
    const current = normalizePath(new URL(url,location.href).pathname);
    document.querySelectorAll('.site-nav a,.mobile-header [data-personal-link]').forEach(link => {
      const active = normalizePath(new URL(link.href,location.href).pathname) === current && !!current;
      link.classList.toggle('active',active);
      if (active) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
      link.classList.remove('is-opening');
    });
  };
  window.SongDongNavigationUI = {closeMenu:() => setMenu(false),sync:syncNavigation};
  syncNavigation();
  restoreNav();
  window.addEventListener('pagehide',rememberNav);
  window.addEventListener('pageshow',() => {
    restoreNav(); document.querySelectorAll('.site-nav .is-opening').forEach(link => link.classList.remove('is-opening'));
  });
  requestAnimationFrame(() => requestAnimationFrame(() => nav?.classList.add('nav-ready')));

  const prideFlag = document.querySelector('.site-nav media-item[hash="I2692364029107349555621185121801"]');
  if (prideFlag) {
    prideFlag.classList.add('pride-flag');
    prideFlag.querySelector('img')?.setAttribute('alt','Rainbow flag — love is love');
    const prideMessage = document.createElement('span');
    prideMessage.className = 'pride-message';
    prideMessage.setAttribute('aria-hidden','true');
    prideMessage.textContent = 'love is love';
    prideFlag.append(prideMessage);
    const revealPride = event => prideFlag.classList.toggle('is-hovered',event.pointerType === 'mouse' || event.pointerType === 'pen');
    const resetPride = () => prideFlag.classList.remove('is-hovered');
    prideFlag.addEventListener('pointerenter',revealPride);
    prideFlag.addEventListener('pointermove',revealPride);
    prideFlag.addEventListener('pointerleave',resetPride);
    prideFlag.addEventListener('pointercancel',resetPride);
    window.addEventListener('blur',resetPride);
  }

  window.SongDongPage.register('site-content',scope => {
    const main = document.querySelector('main');
    if (!main) return;
    const mediaUpdates = [];
    let pocketOpen = !!window.TuoTuoPocket?.debug.open;
    const mediaCovered = () => main.inert || nav?.classList.contains('menu-open') || pocketOpen;
    const updateCoverage = () => mediaUpdates.forEach(update => update());
    scope.listen(document,'songdong:pocketchange',event => {pocketOpen=event.detail.open;updateCoverage();});
    if (nav) scope.observe(new MutationObserver(updateCoverage)).observe(nav,{attributes:true,attributeFilter:['class','inert']});
    main.querySelectorAll('gallery-grid,gallery-justify,column-set').forEach(el => {
      ['columns','gutter','mobile-columns','mobile-gutter'].forEach(name => { if (el.hasAttribute(name)) el.style.setProperty(`--${name}`,el.getAttribute(name)); });
      const align = el.getAttribute('vertical-align');
      if (align) el.style.alignItems = ({bottom:'end',top:'start',center:'center'})[align] || align;
    });
    main.querySelectorAll('gallery-grid > media-item').forEach(el => el.style.setProperty('--span',el.getAttribute('grid-span') || '1'));
    main.querySelectorAll('column-unit').forEach(el => el.style.setProperty('--span',el.getAttribute('span') || '1'));

    main.querySelectorAll('gallery-slideshow').forEach((gallery,galleryIndex) => {
      const slides = [...gallery.children].filter(el => el.matches('media-item'));
      if (!slides.length) return;
      gallery.setAttribute('role','region'); gallery.setAttribute('aria-label',`Image slideshow ${galleryIndex+1}`);
      for (let surface = gallery; surface; surface = surface.parentElement) {
        const background = getComputedStyle(surface).backgroundColor;
        if (background !== 'rgba(0, 0, 0, 0)' && background !== 'transparent') {
          gallery.style.setProperty('--slide-surface',background); break;
        }
      }
      const firstImage = slides[0].querySelector('img');
      // Use intrinsic dimensions, not the CSS-stretched image box. Keep this
      // frame stable across slides; object-fit:contain preserves every artwork.
      const dimensions = [
        [Number(firstImage?.getAttribute('width')),Number(firstImage?.getAttribute('height'))],
        [firstImage?.naturalWidth,firstImage?.naturalHeight]
      ].find(([width,height]) => Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0);
      const ratio = dimensions ? dimensions[0] / dimensions[1] : 1.5;
      gallery.style.setProperty('--gallery-ratio',ratio);
      let index = 0, displayed = 0, revision = 0, animations = [];
      let paused = reducedMotion.matches, visible = false, touching = false;
      let timer = 0, scheduleVersion = 0, progressAnimation;
      let counter, counterCurrent, counterDigit, counterGhost, counterAnimations = [];
      let progress, feedback, retry, failedTarget = null, failedDirection = 1, loadingTimer = 0, cancelDecode = null;
      let updateToggle = () => {};
      const delay = 2000;
      const settleCounter = () => {
        counterAnimations.forEach(animation => animation.cancel()); counterAnimations = [];
        counterGhost?.remove(); counterGhost = null;
      };
      const updateCounter = (target,direction) => {
        if (!counterDigit) return;
        const label = String(target + 1).padStart(2,'0'), previousLabel = counterDigit.textContent;
        settleCounter();
        counterDigit.textContent = label;
        if (label === previousLabel || reducedMotion.matches || !counterDigit.animate) return;
        // Only the current number moves. The fixed-width slot and total stay still.
        const ghost = counterDigit.cloneNode(); ghost.textContent = previousLabel;
        ghost.classList.add('slide-counter-outgoing'); counterCurrent.append(ghost); counterGhost = ghost;
        const offset = direction < 0 ? -.45 : .45;
        const motion = {duration:160,easing:'cubic-bezier(.2,.65,.3,1)'};
        const currentAnimations = [
          ghost.animate([{transform:'translateY(0)',opacity:1},{transform:`translateY(${-offset}em)`,opacity:0}],motion),
          counterDigit.animate([{transform:`translateY(${offset}em)`,opacity:.6},{transform:'translateY(0)',opacity:1}],motion)
        ];
        counterAnimations = currentAnimations;
        Promise.allSettled(currentAnimations.map(animation => animation.finished)).then(() => {
          ghost.remove();
          if (counterAnimations === currentAnimations) {counterAnimations = [];counterGhost = null;}
        });
      };
      const canAutoplay = () => scope.active && visible && !paused && !touching && !document.hidden && !mediaCovered() && !document.querySelector('.lightbox[open]');
      const stopTimer = () => {
        clearTimeout(timer);timer = 0;scheduleVersion++;
        progressAnimation?.cancel(); progressAnimation = null;
        gallery.dataset.playing = 'false';
      };
      const prepareNext = () => {
        if (!scope.active || !visible) return;
        slides[(index + 1) % slides.length].querySelectorAll('img').forEach(image => {
          image.loading = 'eager';
          image.decode?.().catch(() => {});
        });
      };
      const schedule = () => {
        stopTimer();
        if (!canAutoplay()) return;
        prepareNext();
        gallery.dataset.playing = 'true';
        if (progress?.animate && !reducedMotion.matches) {
          progressAnimation = progress.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{duration:delay,easing:'linear',fill:'forwards'});
        }
        const scheduled = scheduleVersion;
        timer = window.setTimeout(async () => {
          timer = 0;
          if (scheduled !== scheduleVersion || !canAutoplay()) return;
          await show(index + 1, scheduled);
          if (scheduled === scheduleVersion) schedule();
        }, delay);
      };
      slides.forEach((slide,i) => {
        slide.hidden = i !== 0; slide.inert = i !== 0;
        slide.setAttribute('role','group'); slide.setAttribute('aria-roledescription','slide');
        slide.setAttribute('aria-label',`Slide ${i+1} of ${slides.length}`); slide.setAttribute('aria-hidden',String(i !== 0));
      });
      const show = async (next, automaticVersion = null, direction = 1) => {
        if (!scope.active) return false;
        // A new request settles the last committed number while its image decodes.
        settleCounter();
        index = (next+slides.length)%slides.length;
        const target = index, version = ++revision, incoming = slides[target];
        cancelDecode?.();
        const images = [...incoming.querySelectorAll('img')];
        clearTimeout(loadingTimer);
        gallery.setAttribute('aria-busy','true');
        if (feedback) {
          const retryFocused = document.activeElement === retry;
          feedback.hidden = !retryFocused; retry.hidden = !retryFocused;
          retry.setAttribute('aria-disabled','true');
          if (retryFocused) feedback.firstChild.textContent = 'Loading image…';
        }
        loadingTimer = window.setTimeout(() => {
          if (!scope.active || version !== revision || !feedback) return;
          feedback.firstChild.textContent = 'Loading image…'; feedback.hidden = false;
        },250);
        images.forEach(image => image.loading = 'eager');
        // Decode first so the previous image remains visible while the file loads.
        await new Promise(resolve => {
          let done = false;
          const finish = () => {
            if (done) return; done = true; clearTimeout(deadline);
            if (cancelDecode === finish) cancelDecode = null;
            resolve();
          };
          const deadline = window.setTimeout(finish,12000);
          cancelDecode = finish;
          Promise.allSettled(images.map(image => image.decode ? image.decode() : Promise.resolve())).then(finish);
        });
        if (!scope.active || version !== revision) return false;
        clearTimeout(loadingTimer); gallery.removeAttribute('aria-busy');
        retry?.removeAttribute('aria-disabled');
        if (automaticVersion !== null && (automaticVersion !== scheduleVersion || !canAutoplay())) {
          if (feedback) feedback.hidden = true;
          index = displayed;return false;
        }
        if (images.some(image => !image.complete || !image.naturalWidth)) {
          index = displayed; failedTarget = target; failedDirection = direction; paused = true; stopTimer(); updateToggle();
          if (feedback) {
            feedback.firstChild.textContent = 'Image could not load. The previous image is still shown.';
            retry.hidden = false; feedback.hidden = false;
          }
          return false;
        }
        if (feedback) {
          if (document.activeElement === retry) gallery.querySelector('.slide-toggle')?.focus({preventScroll:true});
          feedback.hidden = true; retry.hidden = true;
        }
        failedTarget = null;
        animations.forEach(animation => animation.cancel()); animations = [];
        const previous = slides[displayed];
        slides.forEach((slide,i) => {
          slide.hidden = i !== target && slide !== previous; slide.inert = i !== target;
          slide.setAttribute('aria-hidden',String(i !== target)); slide.style.zIndex = i === target ? '1' : '0';
        });
        displayed = target;
        updateCounter(target,direction);
        const finish = () => { if (scope.active && version === revision) slides.forEach((slide,i) => slide.hidden = i !== target); };
        if (reducedMotion.matches || previous === incoming || !incoming.animate) { finish(); return true; }
        // Keep the outgoing image opaque underneath; fading both creates a white dip.
        animations = [incoming.animate([{opacity:0},{opacity:1}],{duration:420,easing:ease})];
        Promise.allSettled(animations.map(animation => animation.finished)).then(finish);
        return true;
      };
      scope.cleanup(() => {
        revision++; visible = false; stopTimer(); cancelDecode?.(); clearTimeout(loadingTimer); gallery.removeAttribute('aria-busy');
        animations.forEach(animation => animation.cancel()); animations = [];
        settleCounter();
        gallery.querySelectorAll(':scope > .slide-counter,:scope > .slide-progress,:scope > .slide-button,:scope > .slide-toggle,:scope > .slide-feedback').forEach(control => control.remove());
      });
      if (slides.length < 2) return;
      feedback = document.createElement('div'); feedback.className = 'slide-feedback'; feedback.hidden = true;
      const message = document.createElement('span'); message.setAttribute('role','status');
      retry = document.createElement('button'); retry.type = 'button'; retry.textContent = 'Retry'; retry.hidden = true;
      feedback.append(message,retry); gallery.append(feedback);
      const retryFailed = () => {
        if (failedTarget === null || retry.getAttribute('aria-disabled') === 'true') return;
        slides[failedTarget].querySelectorAll('img').forEach(image => {image.src = image.src;});
        show(failedTarget,null,failedDirection).then(applied => {if (applied) schedule();});
      };
      scope.listen(retry,'click',retryFailed);
      gallery.setAttribute('autoplay-delay','2');
      counter = document.createElement('span'); counter.className = 'slide-counter'; counter.setAttribute('aria-hidden','true');
      counterCurrent = document.createElement('span'); counterCurrent.className = 'slide-counter-current';
      counterCurrent.style.setProperty('--counter-digits',String(Math.max(2,String(slides.length).length)));
      counterDigit = document.createElement('span'); counterDigit.className = 'slide-counter-digit'; counterDigit.textContent = '01';
      const counterTotal = document.createElement('span'); counterTotal.className = 'slide-counter-total'; counterTotal.textContent = ` / ${String(slides.length).padStart(2,'0')}`;
      counterCurrent.append(counterDigit); counter.append(counterCurrent,counterTotal);
      const track = document.createElement('span'); track.className = 'slide-progress'; track.setAttribute('aria-hidden','true');
      progress = document.createElement('span'); track.append(progress); gallery.append(counter,track);
      const toggle = document.createElement('button');
      updateToggle = () => {
        toggle.textContent = paused ? 'Play' : 'Pause';
        toggle.setAttribute('aria-label',paused ? 'Play slideshow' : 'Pause slideshow');
        gallery.setAttribute('aria-live',paused ? 'polite' : 'off');
      };
      // Manual navigation resets the two-second reading window without changing
      // the visitor's explicit Play/Pause choice.
      const step = direction => {stopTimer();show(index + direction,null,direction).then(applied => {if (applied) schedule();});};
      for (const [direction,label,symbol] of [[-1,'Previous image','‹'],[1,'Next image','›']]) {
        const button = document.createElement('button'); button.type = 'button'; button.className = `slide-button ${direction === -1 ? 'prev' : 'next'}`;
        button.textContent = symbol; button.setAttribute('aria-label',label); scope.listen(button,'click',() => step(direction)); gallery.append(button);
      }
      toggle.type = 'button'; toggle.className = 'slide-toggle';
      scope.listen(toggle,'click',() => {paused = !paused;updateToggle();if (failedTarget !== null && !paused) retryFailed(); else schedule();}); updateToggle(); gallery.append(toggle);
      scope.listen(gallery,'keydown',event => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); step(event.key === 'ArrowLeft' ? -1 : 1); } });
      scope.listen(reducedMotion,'change',() => {if (reducedMotion.matches) {settleCounter();paused = true;updateToggle();}schedule();});
      scope.observe(new IntersectionObserver(entries => {
        if (!scope.active) return;
        visible = entries[0].isIntersecting;schedule();
      })).observe(gallery);
      scope.listen(document,'visibilitychange',schedule);
      scope.listen(document,'songdong:lightboxchange',schedule);
      mediaUpdates.push(schedule);
      scope.listen(window,'pagehide',stopTimer);
      scope.listen(window,'pageshow',schedule);
      let touchStart;
      scope.listen(gallery,'touchstart',event => {const t = event.changedTouches[0];touchStart = {x:t.screenX,y:t.screenY};touching = true;stopTimer();},{passive:true});
      scope.listen(gallery,'touchend',event => {
        touching = false;
        const t = event.changedTouches[0], dx = t.screenX-(touchStart?.x ?? t.screenX), dy = t.screenY-(touchStart?.y ?? t.screenY);
        // Vertical reading gestures must not turn the slideshow as a side effect.
        if (Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)*1.25) step(dx<0 ? 1 : -1);else schedule();
        touchStart = null;
      },{passive:true});
      scope.listen(gallery,'touchcancel',() => {touching = false;schedule();},{passive:true});
    });

    const zoomables = [...document.querySelectorAll('media-item[data-zoom]')];
    if (zoomables.length) {
      const dialog = document.createElement('dialog'); dialog.className = 'lightbox'; dialog.setAttribute('aria-label','Image viewer');
      dialog.innerHTML = '<button type="button" class="close" aria-label="Close image viewer">×</button><button type="button" class="detail-toggle" aria-label="View at twice the fitted size" aria-pressed="false">2×</button><div class="lightbox-stage" role="group" aria-label="Image detail" tabindex="-1"><img alt=""></div><div class="lightbox-paging"><button type="button" class="previous" aria-label="Previous image">‹</button><span class="counter" aria-live="polite"></span><button type="button" class="next" aria-label="Next image">›</button></div><div class="lightbox-feedback" hidden><span role="status"></span><button type="button" class="retry" hidden>Retry image</button></div>';
      document.body.append(dialog);
      const image = dialog.querySelector('img');
      const feedback = dialog.querySelector('.lightbox-feedback'), message = feedback.querySelector('[role="status"]'), retry = feedback.querySelector('.retry');
      let active = 0, group = zoomables, returnFocus, revision = 0, closing = false, imageAnimation, dialogAnimation;
      let loadController = null, loadingTimer = 0, failedTarget = null;
      const stage = dialog.querySelector('.lightbox-stage');
      const zoomButton = dialog.querySelector('.detail-toggle');
      let zoomed = false, panX = 0, panY = 0, maxX = 0, maxY = 0;
      let gesture = null, lastTap = null, blankStagePress = false;
      const panTo = (x, y) => {
        panX = Math.max(-maxX, Math.min(maxX, x));
        panY = Math.max(-maxY, Math.min(maxY, y));
        image.style.transform = zoomed ? `translate(${panX}px, ${panY}px) scale(2)` : '';
      };
      const measurePan = () => {
        // The image is centered at its fitted size. Only pan where 2× exceeds the stage.
        maxX = Math.max(0, (2 * image.offsetWidth - stage.clientWidth) / 2);
        maxY = Math.max(0, (2 * image.offsetHeight - stage.clientHeight) / 2);
      };
      const setZoom = (on, x = 0, y = 0) => {
        zoomed = Boolean(on && !image.hidden && image.naturalWidth);
        if (gesture && stage.hasPointerCapture(gesture.id)) stage.releasePointerCapture(gesture.id);
        gesture = null; lastTap = null;
        stage.classList.toggle('is-zoomed', zoomed);
        stage.classList.remove('is-dragging');
        stage.tabIndex = zoomed ? 0 : -1;
        zoomButton.setAttribute('aria-pressed', String(zoomed));
        if (zoomed) measurePan();
        panTo(x, y);
      };
      scope.listen(zoomButton,'click',event => {
        setZoom(!zoomed);
        if (zoomed && event.detail === 0) stage.focus({preventScroll:true});
      });
      scope.listen(image,'load',() => {
        if (zoomed) { measurePan(); panTo(panX, panY); }
      });
      scope.listen(window,'resize',() => { if (dialog.open) setZoom(false); });
      scope.listen(stage,'pointerdown',event => {
        if (!event.isPrimary) {
          lastTap = null; gesture = null; blankStagePress = false;
          stage.classList.remove('is-dragging');
          return;
        }
        blankStagePress = !zoomed && event.target === stage && event.button === 0;
        if (event.button !== 0 || (event.target !== image && !zoomed)) return;
        gesture = {id:event.pointerId, x:event.clientX, y:event.clientY, baseX:panX, baseY:panY, moved:false};
        if (zoomed) stage.setPointerCapture(event.pointerId);
      });
      scope.listen(stage,'pointermove',event => {
        if (!gesture || event.pointerId !== gesture.id) return;
        const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
        if (Math.hypot(dx, dy) > 5) gesture.moved = true;
        if (zoomed && gesture.moved) {
          stage.classList.add('is-dragging');
          panTo(gesture.baseX + dx, gesture.baseY + dy);
        }
      });
      scope.listen(stage,'pointerup',event => {
        if (!gesture || gesture.id !== event.pointerId) return;
        const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
        const tap = !gesture.moved && Math.hypot(dx,dy) < 6;
        gesture = null; stage.classList.remove('is-dragging');
        if (!tap) {
          lastTap = null;
          if (!zoomed && event.pointerType === 'touch' && group.length > 1 &&
              Math.abs(dx) >= 48 && Math.abs(dx) >= 1.5 * Math.abs(dy)) {
            const direction = dx < 0 ? 1 : -1;
            view(active + direction,false,direction);
          }
          return;
        }
        const {clientX:x, clientY:y, timeStamp:t} = event;
        if (lastTap && t - lastTap.t < 380 && Math.hypot(x - lastTap.x, y - lastTap.y) < 28) {
          const bounds = stage.getBoundingClientRect();
          setZoom(!zoomed, bounds.left + bounds.width / 2 - x, bounds.top + bounds.height / 2 - y);
        } else { lastTap = {x,y,t}; }
      });
      scope.listen(stage,'pointercancel',() => {
        gesture = null; lastTap = null; blankStagePress = false; stage.classList.remove('is-dragging');
      });
      scope.listen(stage,'keydown',event => {
        if (!zoomed) return;
        const move = {ArrowLeft:[48,0], ArrowRight:[-48,0], ArrowUp:[0,48], ArrowDown:[0,-48]}[event.key];
        if (move) { event.preventDefault(); event.stopPropagation(); panTo(panX + move[0], panY + move[1]); }
      });
      const cancelLoad = () => {
        clearTimeout(loadingTimer);loadController?.abort();loadController = null;
        dialog.removeAttribute('aria-busy');
        retry.removeAttribute('aria-disabled');
      };
      const decodeImage = (src,signal,timeout=8000) => new Promise((resolve,reject) => {
        const asset = new Image();let done = false;
        const finish = error => {
          if(done) return;done = true;clearTimeout(deadline);signal.removeEventListener('abort',abort);
          if(error) {asset.src = '';reject(error);} else resolve(asset.src);
        };
        const abort = () => finish(new DOMException('Aborted','AbortError'));
        const deadline = window.setTimeout(() => finish(new Error('Image load timed out')),timeout);
        signal.addEventListener('abort',abort,{once:true});
        if(signal.aborted) {abort();return;}
        asset.src = src;
        asset.decode().then(() => finish(asset.complete && asset.naturalWidth ? null : new Error('Image unavailable')),finish);
      });
      const view = async (index,opening = false,direction = 1) => {
        if (!scope.active || closing) return;
        setZoom(false);
        cancelLoad();loadController = new AbortController();
        const signal = loadController.signal;
        active = (index+group.length)%group.length;
        const target = active, original = group[target].querySelector('img'), version = ++revision;
        const preview = original.currentSrc || original.src, full = original.dataset.original || preview;
        failedTarget = null;
        const retryFocused = document.activeElement === retry;
        feedback.hidden = !retryFocused;retry.hidden = !retryFocused;
        retry.setAttribute('aria-disabled','true');
        if(retryFocused) message.textContent = 'Loading image…';
        if (opening) {
          image.hidden = !(original.complete && original.naturalWidth);
          if(!image.hidden) image.src = preview;
          else image.removeAttribute('src');
          image.alt = original.alt;
          zoomButton.disabled = image.hidden;
          dialog.querySelector('.counter').textContent = `${target+1} / ${group.length}`;
        }
        dialog.setAttribute('aria-busy','true');
        loadingTimer = window.setTimeout(() => {
          if(!scope.active || version !== revision || signal.aborted || !dialog.open) return;
          message.textContent = 'Loading image…';feedback.hidden = false;
        },250);
        let source, previewOnly = false;
        try {source = await decodeImage(full,signal);}
        catch(error) {
          if(error.name === 'AbortError') return;
          if(full !== preview) {
            try {
              source = original.complete && original.naturalWidth ? preview : await decodeImage(preview,signal,2500);
              previewOnly = true;
            } catch (_) { /* Keep the current image and offer a retry below. */ }
          }
        }
        if (!scope.active || version !== revision || signal.aborted || !dialog.open) return;
        clearTimeout(loadingTimer);loadController = null;
        dialog.removeAttribute('aria-busy');
        retry.removeAttribute('aria-disabled');
        if(source) {
          // Swap a decoded image in one frame; never fade the current image to white.
          imageAnimation?.cancel();image.hidden = false;image.src = source;image.alt = original.alt;zoomButton.disabled = false;
          dialog.querySelector('.counter').textContent = `${target+1} / ${group.length}`;
        }
        if(!source || previewOnly) {
          failedTarget = target;retry.hidden = false;feedback.hidden = false;
          message.textContent = previewOnly ? 'Full-size image unavailable. Preview shown.' : opening ? 'Image could not load. Retry or close the viewer.' : 'Image could not load. The previous image is still shown.';
        } else {
          if(document.activeElement === retry) dialog.querySelector('.close').focus({preventScroll:true});
          feedback.hidden = true;retry.hidden = true;
        }
      };
      const close = () => {
        if (!scope.active || closing || !dialog.open) return;
        closing = true; revision++;cancelLoad();
        const finish = () => { if (!scope.active) return; if (dialog.open) dialog.close(); closing = false; };
        if (reducedMotion.matches || !dialog.animate) { finish(); return; }
        dialogAnimation?.cancel();
        dialogAnimation = dialog.animate([{opacity:1},{opacity:0}],{duration:150,easing:'ease-out'});
        dialogAnimation.finished.then(finish,finish);
      };
      zoomables.forEach(el => {
        let handle = el;
        if (el.hasAttribute('data-loop')) {
          // Independent sibling buttons keep animation playback and enlargement
          // usable by keyboard without nesting one button inside another.
          handle = document.createElement('button');
          handle.type = 'button'; handle.className = 'loop-enlarge'; el.append(handle);
          scope.cleanup(() => handle.remove());
        } else {handle.tabIndex = 0; handle.setAttribute('role','button');}
        handle.setAttribute('aria-label',`Enlarge ${el.querySelector('img').alt}`);
        const open = () => {
          if (!scope.active || !el.isConnected) return;
          dialogAnimation?.cancel(); imageAnimation?.cancel();
          group = zoomables.filter(item => Boolean(item.closest('.site-nav')) === Boolean(el.closest('.site-nav')));
          dialog.querySelectorAll('.previous,.next,.counter').forEach(control => control.hidden = group.length < 2);
          returnFocus = handle; closing = false; dialog.showModal();document.dispatchEvent(new Event('songdong:lightboxchange'));view(group.indexOf(el),true); lockScroll();
          if (!reducedMotion.matches && dialog.animate) dialogAnimation = dialog.animate([{opacity:0},{opacity:1}],{duration:220,easing:ease});
        };
        scope.listen(handle,'click',open); if (handle === el) scope.listen(handle,'keydown',event => { if (event.target===handle && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); open(); } });
      });
      scope.listen(dialog.querySelector('.close'),'click',close);
      scope.listen(retry,'click',() => {if(failedTarget !== null && retry.getAttribute('aria-disabled') !== 'true') view(failedTarget);});
      scope.listen(dialog.querySelector('.previous'),'click',() => view(active-1,false,-1)); scope.listen(dialog.querySelector('.next'),'click',() => view(active+1,false,1));
      scope.listen(dialog,'click',event => {
        if (event.target === dialog) close();
        else if (event.target === stage && blankStagePress && !zoomed) close();
        blankStagePress = false;
      });
      scope.listen(dialog,'cancel',event => { event.preventDefault(); close(); });
      scope.listen(dialog,'keydown',event => { if (group.length > 1 && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) { event.preventDefault(); const direction = event.key === 'ArrowLeft' ? -1 : 1; view(active+direction,false,direction); } });
      scope.listen(dialog,'close',() => {
        if (!scope.active) return;
        revision++; setZoom(false); cancelLoad(); lockScroll();
        const usable = element => element?.isConnected && !element.closest('[inert],[hidden]') && element.getClientRects().length;
        let target = returnFocus;
        if (!usable(target)) target = returnFocus?.closest('gallery-slideshow')?.querySelector('.slide-toggle');
        if (!usable(target)) {target=main.querySelector('[data-project-title]');if(target)target.tabIndex=-1;}
        if (usable(target)) target.focus({preventScroll:true});
        document.dispatchEvent(new Event('songdong:lightboxchange'));
      });
      scope.cleanup(() => {
        revision++; closing = true; returnFocus = null;cancelLoad();
        imageAnimation?.cancel(); dialogAnimation?.cancel();
        if (dialog.open) dialog.close();
        dialog.remove(); lockScroll();
      });
    }
  });
})();
