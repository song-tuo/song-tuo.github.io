/* The home artwork extends behind the desktop index. Fade the paper under the type. */
(() => {
  'use strict';
  const desktop = matchMedia('(min-width:801px)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const personal = '.contact-page,.about-page,.publications-page';
  let layer, fade;

  function clear() {
    if (fade) {
      fade.onfinish = null;
      fade.cancel();
    }
    layer?.remove();
    layer = fade = null;
  }

  function copyPaint(element, style) {
    // Resolve gradients, grain scale, blend and mask from the mounted page,
    // including the reading-mode shade and the actual source image URL.
    for (const prop of ['background-color','background-image','background-size',
      'background-position','background-repeat','background-blend-mode',
      'mask-image','mask-size','mask-position','mask-repeat','opacity']) {
      element.style.setProperty(prop, style.getPropertyValue(prop));
    }
  }

  function captureBackdrop(container, backdrop, indexRect) {
    const rect = backdrop.getBoundingClientRect();
    const painting = document.createElement('div');
    Object.assign(painting.style, {
      position:'absolute', left:rect.left-indexRect.left+'px', top:rect.top-indexRect.top+'px',
      width:rect.width+'px', height:rect.height+'px'
    });
    if (backdrop.querySelector('.home-contour')) {
      // The outgoing main is replaced synchronously. Keep its actual last
      // ink frame, grain and reading veil together under the fading index.
      painting.className = 'home-page';
      if (backdrop.parentElement.querySelector('.home-stage.is-reading')) {
        const reading = document.createElement('span');
        reading.hidden = true;
        reading.className = 'home-stage is-reading';
        painting.append(reading);
      }
      painting.append(backdrop);
      container.append(painting);
      return;
    }
    copyPaint(painting, getComputedStyle(backdrop));
    for (const pseudo of ['::before','::after']) {
      const style = getComputedStyle(backdrop, pseudo);
      if (style.content === 'none' || style.content === 'normal') continue;
      const ink = document.createElement('div');
      Object.assign(ink.style, {position:'absolute', inset:style.inset});
      copyPaint(ink, style);
      painting.append(ink);
    }
    container.append(painting);
  }

  function transition(oldMain, newMain) {
    if (!desktop.matches || reduced.matches || !Element.prototype.animate) return;
    const backdrop = oldMain.querySelector('.home-page > .backdrop');
    const leavingHome = backdrop && newMain.querySelector(personal);
    const enteringHome = oldMain.querySelector(personal) && newMain.querySelector('.home-page');
    if (!leavingHome && !enteringHome) return;
    const nav = document.querySelector('.site-nav');
    const rect = nav.getBoundingClientRect();
    // Reversing an unfinished transition starts with the colour on screen.
    const opacity = layer ? 1 - Number(getComputedStyle(layer).opacity) : 1;
    clear();
    layer = document.createElement('div');
    layer.setAttribute('aria-hidden','true');
    layer.className = 'sidebar-surface-transition';
    Object.assign(layer.style, {
      position:'fixed', pointerEvents:'none', overflow:'hidden', isolation:'isolate',
      zIndex:String(Number(getComputedStyle(nav).zIndex)-1), left:rect.left+'px',
      top:rect.top+'px', width:rect.width+'px', height:rect.height+'px',
      opacity:String(opacity), backgroundColor:getComputedStyle(document.body).backgroundColor
    });
    if (leavingHome) captureBackdrop(layer, backdrop, rect);
    document.body.append(layer);
    fade = layer.animate([{opacity}, {opacity:0}], {
      duration:190, easing:'ease-in-out', fill:'both'
    });
    fade.onfinish = clear;
  }

  desktop.addEventListener('change', clear);
  reduced.addEventListener('change', clear);
  window.SongDongSidebarSurface = {transition};
})();

/* Keep the directory mounted while replacing the page beside it. */
(() => {
  'use strict';
  const nav=document.querySelector('.site-nav'), root=document.documentElement;
  const pageSelector='.home-page,[data-project-title],.contact-page,.about-page,.publications-page';
  if(!nav || !window.SongDongPage || !document.querySelector('main')?.querySelector(pageSelector)) return;
  const path=value=>{
    let pathname=new URL(value,location.href).pathname;
    // Hosting may encode punctuation in redirects (Sugar's commas become %2C).
    // Compare decoded paths so the same project keeps its in-document flight.
    try {pathname=decodeURIComponent(pathname);} catch (_) {}
    return pathname.replace(/\/index\.html$/,'/').replace(/\/$/,'');
  };
  const event=(name,url,extra={})=>document.dispatchEvent(new CustomEvent(name,{detail:{url,...extra}}));
  const cache=new Map(), warming=new Map();
  const cacheLimit=6, warmLimit=2;
  let intentTimer=0,intentLink=null;
  const documentKey=url=>`${url.origin}${path(url.href)}${url.search}`;
  let revision=0, controller=null, displayedURL=location.href, committing=false, pendingNavigation=null;
  let scrollTimer=0, lastScrollWrite=-Infinity;
  let notice=null, noticeTimer=0, waitingInMenu=false, busyTarget=null;
  function setBusy(target) {
    busyTarget?.removeAttribute('aria-busy');
    busyTarget=target;
    target?.setAttribute('aria-busy','true');
  }
  function clearNotice() {
    clearTimeout(noticeTimer);
    notice?.remove();
    notice=null;
  }
  function showNotice(link,url,retry=false) {
    clearNotice();
    if(!link?.isConnected) return;
    const box=document.createElement('div'), message=document.createElement('span');
    box.className='route-feedback';
    message.setAttribute('role','status');
    box.append(message);
    if(retry) {
      const again=document.createElement('button'), direct=document.createElement('a');
      again.type='button';again.textContent='Try again';
      again.addEventListener('click',event=>{
        // This button is about to leave the DOM; keep keyboard focus anchored.
        if(document.activeElement===again) link.focus({preventScroll:true});
        navigate(url,{link,keyboard:event.detail===0});
      });
      direct.href=url.href;direct.textContent='Open page directly';
      box.append(again,direct);
    }
    (link.closest('.project-neighbors') || link).after(box);
    notice=box;
    // Mount the live region first so assistive technology can hear the change.
    requestAnimationFrame(()=>{
      if(!box.isConnected) return;
      const item=link.matches('.project-link,.project-neighbors a')?'project':'page';
      message.textContent=retry?(navigator.onLine===false
        ? `You’re offline. Reconnect to open this ${item}.`
        : `This ${item} couldn’t load.`):`Opening ${item}…`;
    });
  }
  function cancelNavigation(reason) {
    if(!pendingNavigation) return;
    const url=pendingNavigation;pendingNavigation=null;
    const detail={cancelled:true,reason,destination:displayedURL};
    event('navigationcancel',url,detail);
    // Existing consumers finish their busy state on navigationend.
    event('navigationend',url,detail);
  }
  const resolve=(value,base)=>{try{return new URL(value,base).href;}catch(_){return value;}};
  function resolveContent(container,base) {
    for(const el of [container,...container.querySelectorAll('*')]) {
      for(const name of ['href','src','poster','data-original','data-loop-src']) {
        const value=el.getAttribute(name);
        if(value && !value.startsWith('#')) el.setAttribute(name,resolve(value,base));
      }
      const srcset=el.getAttribute('srcset');
      if(srcset && !srcset.trim().startsWith('data:')) el.setAttribute('srcset',srcset.split(',').map(part=>{
        const [url,...descriptor]=part.trim().split(/\s+/);return [resolve(url,base),...descriptor].join(' ');
      }).join(', '));
      const style=el.getAttribute('style');
      if(style?.includes('url(')) el.setAttribute('style',style.replace(/url\(\s*(['"]?)(.*?)\1\s*\)/g,(_,q,url)=>`url("${resolve(url,base).replace(/"/g,'%22')}")`));
    }
  }
  resolveContent(nav,displayedURL);
  const mobileHeader=document.querySelector('.mobile-header');
  if(mobileHeader) resolveContent(mobileHeader,displayedURL);
  const pagePaths=new Set([...nav.querySelectorAll('.project-link,a[data-personal-link]')].map(link=>path(link.href)));
  // The homepage renderer ships with the home document. When this session
  // started there, Back and Cancel can remount it without replacing the index.
  if(document.querySelector('main .home-page')) pagePaths.add(path(displayedURL));
  const canRoute=url=>url.origin===location.origin && pagePaths.has(path(url.href));
  const sameDocument=(url,previous=displayedURL)=>{
    const current=new URL(previous);
    return url.origin===current.origin && path(url.href)===path(current.href) && url.search===current.search;
  };
  const savedScroll=(url,state)=>{
    const saved=state?.__songdongProject;
    return saved?.url===url.href && Number.isFinite(saved.scrollY) && saved.scrollY>=0 ? saved.scrollY : null;
  };
  function scrollToLocation(url,position=null) {
    if(position!==null) {window.scrollTo({top:position,left:0,behavior:'instant'});return;}
    let id=url.hash.slice(1);
    try {id=decodeURIComponent(id);} catch (_) {}
    const target=id && document.getElementById(id);
    if(target) target.scrollIntoView({block:'start',behavior:'instant'});
    else window.scrollTo({top:0,left:0,behavior:'instant'});
  }
  function rememberScroll() {
    if(committing || location.href!==displayedURL) return;
    const state=history.state && typeof history.state==='object' ? history.state : {};
    if(state.__songdongProject?.url===displayedURL && state.__songdongProject.scrollY===scrollY) return;
    lastScrollWrite=performance.now();
    try {
      history.replaceState({...state,__songdongProject:{url:displayedURL,scrollY}},'',displayedURL);
    } catch(error) {
      // WebKit rate-limits History writes. A scroll checkpoint is optional;
      // the reader's explicit navigation must still get a chance to proceed.
      if(error.name!=='SecurityError') throw error;
    }
  }
  history.scrollRestoration='manual';
  const entryURL=new URL(displayedURL);
  const entryPosition=savedScroll(entryURL,history.state);
  if(entryPosition===null) {
    rememberScroll();
  } else {
    // On reload or a full history traversal, this document inherits an entry
    // from the previous visit. Restore it before a zero scroll can replace it.
    scrollToLocation(entryURL,entryPosition);
    const start=new AbortController();
    for(const type of ['wheel','touchstart','pointerdown','keydown']) {
      window.addEventListener(type,()=>start.abort(),{capture:true,passive:true,signal:start.signal});
    }
    window.addEventListener('pageshow',event=>{
      // Defer past the browser's own fragment restoration. An early user
      // gesture or a newer in-page navigation owns the position instead.
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        if(!event.persisted && !start.signal.aborted && !revision && location.href===entryURL.href) {
          scrollToLocation(entryURL,entryPosition);
          rememberScroll();
        }
        start.abort();
      }));
    },{once:true});
  }
  addEventListener('scroll',()=>{
    if(scrollTimer) return;
    const delay=Math.max(0,300-(performance.now()-lastScrollWrite));
    scrollTimer=setTimeout(()=>{scrollTimer=0;rememberScroll();},delay);
  },{passive:true});
  addEventListener('scrollend',rememberScroll,{passive:true});
  addEventListener('pagehide',rememberScroll);
  function navigateWithinPage(url,{pop=false,state=null,keyboard=false,keepPosition=false}={}) {
    // Fragment history belongs to the current document: keep its media and
    // reading controls mounted instead of fetching/replacing the project.
    const version=++revision;controller?.abort();controller=null;
    waitingInMenu=false;clearNotice();cancelNavigation('within-page');
    window.SongDongTitleParticles?.cancel();
    setBusy(null);
    window.SongDongNavigationUI?.closeMenu();
    window.SongDongNavigationUI?.sync(url.href);
    if(!pop) rememberScroll();
    committing=true;
    if(!pop && location.href!==url.href) history.pushState({},'',url.href);
    displayedURL=url.href;
    const position=pop?savedScroll(url,state):keepPosition?scrollY:null;
    const restore=()=>{
      if(version!==revision || location.href!==url.href) return;
      scrollToLocation(url,position);
      if(keyboard && url.hash) {
        let id=url.hash.slice(1);
        try {id=decodeURIComponent(id);} catch (_) {}
        const target=document.getElementById(id);
        if(target) {if(!target.hasAttribute('tabindex')) target.tabIndex=-1;target.focus({preventScroll:true});}
      } else if(keyboard && keepPosition) {
        const main=document.querySelector('main');
        const heading=main.querySelector('h1') || main;
        heading.tabIndex=-1;heading.focus({preventScroll:true});
      }
      committing=false;
      rememberScroll();
    };
    // A browser can apply persisted scroll/fragment state after dispatching
    // popstate. Restore after that traversal task, and ignore its transient
    // scroll events so they cannot overwrite the saved destination position.
    if(pop) requestAnimationFrame(restore);else restore();
  }
  class NativePageRequired extends Error {}
  async function fetchDocument(url,signal) {
    const requestURL=new URL(url.href);requestURL.hash='';
    const response=await fetch(requestURL.href,{signal,credentials:'same-origin',headers:{Accept:'text/html'}});
    if(response.status===408 || response.status===429 || response.status>=500) throw new Error('Temporary project load failure');
    if(!response.ok || !response.headers.get('content-type')?.includes('text/html') || !canRoute(new URL(response.url)) || path(response.url)!==path(url.href)) throw new NativePageRequired('Page response unavailable');
    const html=await response.text();
    if(signal.aborted) throw new DOMException('Aborted','AbortError');
    const record={html,base:response.url},key=documentKey(url);
    cache.delete(key);cache.set(key,record);
    if(cache.size>cacheLimit) cache.delete(cache.keys().next().value);
    return record;
  }
  function waitForDocument(promise,signal) {
    // A click shares an already-requested document. Cancelling that click must
    // stop its UI immediately without creating a second copy of the request.
    return new Promise((resolve,reject)=>{
      const abort=()=>reject(new DOMException('Aborted','AbortError'));
      if(signal.aborted) {abort();return;}
      signal.addEventListener('abort',abort,{once:true});
      promise.then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
    });
  }
  async function load(url,signal) {
    const key=documentKey(url);
    if(cache.has(key)) {
      const record=cache.get(key);cache.delete(key);cache.set(key,record);return record;
    }
    if(warming.has(key)) {
      try {return await waitForDocument(warming.get(key).promise,signal);}
      catch(error) {if(signal.aborted) throw error;}
      // Speculation may have timed out or failed before the actual click.
      // The explicit navigation still gets its own ordinary fetch attempt.
    }
    return fetchDocument(url,signal);
  }
  const connection=navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const canWarm=()=>!document.hidden && !connection?.saveData &&
    !/^(slow-2g|2g|3g)$/.test(connection?.effectiveType || '') &&
    !(connection?.downlink>0 && connection.downlink<1.5) && !(connection?.rtt>500);
  const routeLink=target=>target?.closest?.('.site-nav a.project-link,a[data-personal-link],.project-neighbors a[href],a[data-contact-back]');
  function clearIntent() {clearTimeout(intentTimer);intentTimer=0;intentLink=null;}
  function warm(link) {
    if(!canWarm()) return;
    const url=new URL(link.href,location.href),key=documentKey(url);
    if(!canRoute(url) || sameDocument(url) || cache.has(key) || warming.has(key) || warming.size>=warmLimit) return;
    const abort=new AbortController(),deadline=setTimeout(()=>abort.abort(),5000);
    const promise=fetchDocument(url,abort.signal).finally(()=>{clearTimeout(deadline);warming.delete(key);});
    warming.set(key,{promise,abort});promise.catch(()=>{});
  }
  function queueIntent(event) {
    if(event.type==='pointerover' && event.pointerType==='touch') return;
    const link=routeLink(event.target);
    if(!link || link===intentLink || !canWarm()) return;
    clearIntent();intentLink=link;
    // Passing across the index should not fetch every project. Warm only a
    // deliberate hover/focus, two requests at most, and retain six documents.
    intentTimer=setTimeout(()=>{clearIntent();warm(link);},100);
  }
  async function navigate(url,{link=null,keyboard=false,pop=false,restoreY=null}={}) {
    const version=++revision;
    clearNotice();
    controller?.abort();cancelNavigation('superseded');controller=new AbortController();
    const signal=controller.signal;
    const particles=window.SongDongTitleParticles;
    particles?.navigationScroll();
    const inIndex=!!link && nav.contains(link);
    waitingInMenu=inIndex && nav.classList.contains('menu-open');
    for(const old of nav.querySelectorAll('a.is-opening')) {
      if(old!==link) old.classList.remove('is-opening');
    }
    if(inIndex) link.classList.add('is-opening');
    const animated=inIndex && link.matches('.project-link') ? particles?.start(link,keyboard) : (particles?.cancel(),false);
    pendingNavigation=url.href;event('navigationstart',url.href);
    if(!pop) rememberScroll();
    setBusy(link || nav);
    if(link) noticeTimer=setTimeout(()=>showNotice(link,url),400);
    let fetching=true;
    const timeout=setTimeout(()=>controller?.signal===signal && controller.abort(),7000);
    try {
      const {html,base}=await load(url,signal);
      if(version!==revision) return;
      if(signal.aborted) throw new DOMException('Aborted','AbortError');
      fetching=false;waitingInMenu=false;clearNotice();
      const parsed=new DOMParser().parseFromString(html,'text/html');
      const next=parsed.querySelector('main'), pageStyle=parsed.querySelector('head > style[data-page-style]');
      if(!next?.querySelector(pageSelector) || !pageStyle || !parsed.querySelector('.site-nav')) throw new Error('Invalid portfolio page');
      resolveContent(next,base);
      const main=document.importNode(next,true);
      main.querySelectorAll('script').forEach(script=>script.remove());
      const style=document.querySelector('head > style[data-page-style]');
      if(!style) throw new Error('Missing page styles');
      committing=true;
      const outgoing=document.querySelector('main');
      window.SongDongSidebarSurface?.transition(outgoing,main);
      particles?.navigationScroll();
      window.SongDongNavigationUI?.closeMenu();
      window.SongDongPage.unmount();
      root.classList.toggle('title-flight-navigation',!!main.querySelector('[data-project-title]'));
      if(animated && particles.debug.active) root.classList.add('title-flight-pending');
      style.textContent=pageStyle.textContent;
      document.body.className=parsed.body.className;
      outgoing.replaceWith(main);
      document.title=parsed.title;
      for(const selector of ['meta[name="description"]','meta[name="robots"]','link[rel="canonical"]']) {
        const source=parsed.head.querySelector(selector), target=document.head.querySelector(selector);
        if(!source) { target?.remove(); continue; }
        if(!target) { document.head.append(document.importNode(source,true)); continue; }
        const attr=source.tagName==='META'?'content':'href';
        target.setAttribute(attr,source.getAttribute(attr));
      }
      if(!pop) {
        const state={__songdongProject:{url:url.href,scrollY:restoreY??0}};
        if(main.querySelector('.contact-page')) state.contactReturnURL=displayedURL;
        history[path(displayedURL)===path(url.href)?'replaceState':'pushState'](state,'',url.href);
      }
      displayedURL=url.href;
      scrollToLocation(url,restoreY);
      window.SongDongNavigationUI?.sync(url.href);
      window.SongDongPage.mount();
      // DOM replacement is complete; scrolling while the title mask prepares
      // must still update this history entry and survive a quick next click.
      committing=false;
      rememberScroll();
      event('navigationcommit',url.href);
      // Keyboard navigation must reach the new content even when particle
      // preparation is skipped, interrupted, or cannot produce a title mask.
      if(keyboard) {
        const heading=main.querySelector('[data-project-title],h1') || main;
        heading.tabIndex=-1;heading.focus({preventScroll:true});
      }
      if(animated) await particles.arrive();
      if(version!==revision) return;
      pendingNavigation=null;
      event('navigationend',url.href);
    } catch(error) {
      if(version!==revision) return;
      particles?.cancel();
      pendingNavigation=null;
      event('navigationerror',url.href,{message:error.message});
      waitingInMenu=false;clearNotice();
      if(fetching && link && !pop && !(error instanceof NativePageRequired)) {
        window.SongDongNavigationUI?.sync(displayedURL);
        showNotice(link,url,true);
      } else {
        // History has already moved on popstate. Native navigation also
        // handles missing/redirected pages and unsupported HTML as usual.
        history.scrollRestoration='auto';
        location[pop?'replace':'assign'](url.href);
      }
    } finally {
      clearTimeout(timeout);
      if(version===revision) {controller=null;committing=false;setBusy(null);}
    }
  }
  // Closing a slow mobile index is a deliberate return to the current page.
  new MutationObserver(()=>{
    if(!waitingInMenu || nav.classList.contains('menu-open')) return;
    ++revision;controller?.abort();controller=null;
    waitingInMenu=false;clearNotice();cancelNavigation('menu-closed');
    window.SongDongTitleParticles?.cancel();
    setBusy(null);
    window.SongDongNavigationUI?.sync(displayedURL);
  }).observe(nav,{attributes:true,attributeFilter:['class']});
  document.addEventListener('pointerover',queueIntent,{passive:true});
  document.addEventListener('focusin',queueIntent);
  for(const type of ['pointerout','focusout']) document.addEventListener(type,event=>{
    if(intentLink && intentLink.contains(event.target) && !intentLink.contains(event.relatedTarget)) clearIntent();
  });
  addEventListener('pagehide',()=>{clearIntent();for(const request of warming.values())request.abort.abort();});
  document.addEventListener('click',e=>{
    const link=e.target.closest('a[href]');
    if(!link || e.defaultPrevented || e.button!==0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || link.hasAttribute('download') || (link.target && link.target!=='_self')) return;
    const url=new URL(link.href,location.href);
    if(sameDocument(url) && url.hash) {
      e.preventDefault();clearIntent();navigateWithinPage(url,{keyboard:e.detail===0});
    } else if(routeLink(link) && canRoute(url)) {
      e.preventDefault();clearIntent();
      if(link.hasAttribute('data-personal-link') && path(url.href)===path(displayedURL)) {
        // The current page may carry a preview revision in its query string.
        // Reselecting its directory entry keeps the live player or draft.
        navigateWithinPage(new URL(displayedURL),{keyboard:e.detail===0,keepPosition:true});
        return;
      }
      navigate(url,{link,keyboard:e.detail===0});
    }
  });
  addEventListener('popstate',e=>{
    const url=new URL(location.href);
    if(sameDocument(url)) navigateWithinPage(url,{pop:true,state:e.state});
    else if(canRoute(url)) navigate(url,{pop:true,restoreY:savedScroll(url,e.state)});
    else {
      ++revision;controller?.abort();waitingInMenu=false;clearNotice();cancelNavigation('document-navigation');
      window.SongDongTitleParticles?.cancel();history.scrollRestoration='auto';
      // This reload completes a Back/Forward traversal to a different document.
      history.replaceState({...history.state,__openingHistoryTraversal:true},'');
      location.reload();
    }
  });
  // Also cover programmatic location.hash changes and browsers that dispatch
  // hashchange without popstate. A handled traversal already updated this URL.
  addEventListener('hashchange',()=>{
    const url=new URL(location.href);
    if(location.href!==displayedURL && sameDocument(url)) navigateWithinPage(url,{pop:true,state:history.state});
  });
})();

/* Use the whole first frame as the play target, then hand over to native controls. */
window.SongDongPage.register('about-film', scope => {
  const film = document.querySelector('main .about-film');
  if (!film) return;
  const video = film.querySelector('video');
  const start = film.querySelector('.about-film-start');
  if (!video || !start) return;
  const status = film.querySelector('.about-film-status');
  const direct = film.querySelector('.about-film-direct');
  let pending = false, retry = false, timer = 0, attempt = 0;

  function clearPending() {
    pending = false;
    clearTimeout(timer);
    start.removeAttribute('aria-busy');
  }
  function offerRetry(message) {
    clearPending();
    retry = true;
    video.controls = false;
    start.hidden = false;
    start.setAttribute('aria-label','Retry About Me');
    status.textContent = message;
    direct.hidden = false;
  }
  function playing() {
    clearPending();
    retry = false;
    const keyboard = start === document.activeElement && start.matches(':focus-visible');
    video.controls = true;
    start.hidden = true;
    direct.hidden = true;
    status.textContent = '';
    if (keyboard) video.focus({preventScroll:true});
  }
  function play() {
    if (pending) return;
    const current = ++attempt;
    pending = true;
    start.setAttribute('aria-busy','true');
    status.textContent = 'Starting video…';
    timer = setTimeout(() => {
      if (pending) offerRetry('Video is taking longer to start. Tap to retry.');
    }, 8000);
    try {
      if (retry || video.error) video.load();
      // Mobile browsers require play() inside the original trusted tap.
      const request = video.play();
      request?.catch(() => {
        if (scope.active && pending && current === attempt) offerRetry('Video could not start. Tap to retry.');
      });
    } catch {
      offerRetry('Video could not start. Tap to retry.');
    }
  }

  scope.listen(start,'click',play);
  scope.listen(video,'playing',playing);
  scope.listen(video,'error',() => offerRetry('Video could not load. Tap to retry.'));
  scope.listen(video,'ended',() => {
    clearPending();
    video.controls = false;
    start.setAttribute('aria-label','Replay About Me');
    start.hidden = false;
  });
  scope.cleanup(() => { ++attempt; clearPending(); video.pause(); });
  if (video.error) offerRetry('Video could not load. Tap to retry.');
  else if (!video.paused) playing();
  else {
    video.controls = false;
    direct.hidden = true;
    start.hidden = false;
  }
});
