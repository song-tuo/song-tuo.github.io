/* One persistent sheet for the directory, painted by the homepage renderer. */
(() => {
  'use strict';
  const nav = document.querySelector('.site-nav');
  const paper = nav?.querySelector('.index-wash');
  const bands = window.SongDongHomeBands;
  if (!paper || !bands) return;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', {alpha:false});
  if (!ctx) return;
  const mobile = matchMedia('(max-width:800px)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const forced = matchMedia('(forced-colors:active)');
  const size = bands.size;
  let colors, pixels, paint, frame, source, fade;
  let elapsed = 0, last = 0, lastTick = -1, request = 0;
  let active = false, dirty = true, suspended = false;

  const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2*x);

  function measure() {
    const bounds = paper.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return false;
    const w = Math.min(240, Math.max(1,Math.ceil(bounds.width*.46)));
    const h = Math.min(420, Math.max(1,Math.ceil(bounds.height*.46)));
    if (!frame || w !== canvas.width || h !== canvas.height) {
      canvas.width = w; canvas.height = h; frame = ctx.createImageData(w,h);
    }
    // Reframe the homepage's upper navy inlet and lower cobalt shelf for the index.
    source = new Int32Array(w*h);
    fade = new Float32Array(w*h);
    const fullWidthDrawer = mobile.matches;
    for (let y=0; y<h; y++) {
      const v=y/Math.max(1,h-1), row=Math.round(v*(size-1))*size;
      const left=.24+(fullWidthDrawer ? 0 : .26*(1-smooth(v/.58)));
      const arc=Math.sin(4.9*v+.4), fold=Math.sin(9.1*v-1.2);
      const start=.10+.09*arc+.04*fold, end=.90+.054*arc-.022*fold;
      for (let x=0; x<w; x++) {
        const u=x/Math.max(1,w-1), i=y*w+x;
        source[i]=(row+Math.round((left+(.97-left)*u)*(size-1)))*4;
        if (!fullWidthDrawer) fade[i]=smooth((u-start)/(end-start));
      }
    }
    dirty=false;
    return true;
  }

  function draw() {
    if (dirty && !measure()) return;
    if (!paint) {
      colors = new Uint8ClampedArray(size * size * 4);
      pixels = new Uint32Array(colors.buffer);
      paint = bands.makeField();
    }
    paint(pixels, reduced.matches ? 0 : elapsed*.0015);
    const out=frame.data;
    for (let i=0; i<source.length; i++) {
      const p=source[i], r=colors[p], g=colors[p+1], b=colors[p+2];
      const tone=(54*r+183*g+19*b)/256, f=fade[i];
      const density=(1-f)*(1-.70*f*(tone/255-.5));
      // Lift the value of the original ink while keeping its blue/teal hue.
      // The same opaque paper runs under every link, even as the directory scrolls.
      const lift=152-.45*tone+Math.max(0,(60-tone)*.22), j=i*4;
      out[j]=255-density*(255-lift-.78*r);
      out[j+1]=255-density*(255-lift-.78*g);
      out[j+2]=255-density*(255-lift-.78*b);
      out[j+3]=255;
    }
    ctx.putImageData(frame,0,0);
    if (!canvas.isConnected) paper.querySelector('.index-wash-ink').append(canvas);
  }

  function tick(now) {
    request=0;
    if (!active) return;
    elapsed += Math.max(0,now-last); last=now;
    const t=Math.floor(elapsed*24/1000);
    if (dirty || t!==lastTick || reduced.matches) { draw(); lastTick=t; }
    if (!reduced.matches) request=requestAnimationFrame(tick);
  }
  function wake() {
    if (active && !request) { last=performance.now(); request=requestAnimationFrame(tick); }
  }
  function sync() {
    const directoryVisible = mobile.matches
      ? nav.classList.contains('menu-open')
      : !!document.querySelector('body > main > .project-page');
    const visible = directoryVisible && !suspended && !document.hidden && !forced.matches;
    if (visible !== active) {
      active=visible;
      if (!active) { cancelAnimationFrame(request); request=0; return; }
      dirty=true;
    }
    wake();
  }
  function invalidate() { dirty=true; sync(); }
  new ResizeObserver(invalidate).observe(paper);
  new MutationObserver(sync).observe(nav,{attributes:true,attributeFilter:['class']});
  document.addEventListener('navigationcommit',sync);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('resize',invalidate,{passive:true});
  window.addEventListener('pageshow',()=>{suspended=false;invalidate();});
  window.addEventListener('pagehide',()=>{suspended=true;sync();});
  mobile.addEventListener('change',invalidate);
  reduced.addEventListener('change',invalidate);
  forced.addEventListener('change',invalidate);
  sync();
})();
