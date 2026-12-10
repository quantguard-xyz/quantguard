"use client";

import { useEffect, useRef } from "react";

/*
 * Hero texture: a dot matrix drawn on a canvas, denser towards the bottom, with a slow scanline sweeping down every 6 s.
 * Static (one frame) under reduced motion; paused while the tab is hidden or the panel is off screen.
 */
export function DotMatrix() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let raf = 0;
    let visible = true;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = () => {
      w = c.clientWidth;
      h = c.clientHeight;
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      const sweep = still ? -1 : ((t / 6000) % 1) * (h + 160) - 80;
      const step = 12;
      for (let y = step / 2; y < h; y += step) {
        const base = 0.05 + 0.22 * (y / h);
        const near = sweep < 0 ? 0 : Math.max(0, 1 - Math.abs(y - sweep) / 70);
        ctx.fillStyle = `rgba(10,10,10,${(base + near * 0.25).toFixed(3)})`;
        for (let x = step / 2; x < w; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, 1.15 + near * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };
    const loop = (t: number) => {
      if (visible && document.visibilityState === "visible") draw(t);
      raf = requestAnimationFrame(loop);
    };
    size();
    draw(0);
    const ro = new ResizeObserver(() => {
      size();
      draw(performance.now());
    });
    ro.observe(c);
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(c);
    if (!still) raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);
  return <canvas ref={ref} className="qg-dots" aria-hidden="true" />;
}
