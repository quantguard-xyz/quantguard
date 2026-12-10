/* Kept outside any "use client" module: a constant exported from a client module is not readable in a server layout. */
/**
 * Runs before first paint: marks the page as JS-driven (motion classes hide content until it is revealed), unless reduced
 * motion is asked for. A fallback reveals everything after 1.2 s, so nothing stays hidden if the app never boots or the tab
 * is in the background.
 */
export const MOTION_BOOT =
  "(function(){try{if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;var d=document.documentElement;d.classList.add('js');setTimeout(function(){if(window.__qgMotion)return;document.querySelectorAll('[data-reveal],.qg-word,.qg-glyph,.qg-step').forEach(function(e){e.classList.add('on')})},1200)}catch(e){}})();";
