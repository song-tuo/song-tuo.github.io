/* Both canvases cache glyphs. Resolve the face before either one measures text. */
window.SongDongFontsReady = (async () => {
  const family = '"Bodoni Moda", Georgia, "Times New Roman", serif';
  if (document.readyState === 'loading') {
    await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, {once:true}));
  }
  if (document.querySelector('.home-page')) {
    const load = () => Promise.all([500, 600].map(weight => document.fonts.load(`${weight} 54px "Bodoni Moda"`)));
    try {
      const [faces] = await load();
      if (!faces.length && document.readyState !== 'complete') {
        await new Promise(resolve => window.addEventListener('load', resolve, {once:true}));
        await load();
      }
    } catch { /* Use the shared serif fallback when the local face is unavailable. */ }
  }
  return family;
})();
