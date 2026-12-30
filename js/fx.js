// Small motion layer. It lives outside the page content, so a re-render never cuts an animation.
const layer = document.getElementById('fx');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const SPRING = 'cubic-bezier(.3, 1.6, .5, 1)';

export function pop(el) {
  if (el && !calm.matches) el.animate([{ transform: 'scale(.94)' }, { transform: 'scale(1)' }], { duration: 260, easing: SPRING });
}

// Pictures arc from one element to another.
export function fly(srcs, from, to, done) {
  const a = from?.getBoundingClientRect();
  const b = to?.getBoundingClientRect();
  if (!a?.width || !b?.width || calm.matches) { done?.(); return; }
  srcs.slice(0, 8).forEach((src, i, all) => {
    const img = Object.assign(new Image(), { src, alt: '' });
    layer.append(img);
    const x0 = a.x + a.width / 2 - 20;
    const y0 = a.y + a.height / 2 - 20;
    const x1 = b.x + b.width / 2 - 20;
    const y1 = b.y + b.height / 2 - 20;
    const lift = Math.min(y0, y1) - 40;
    img.animate([
      { transform: `translate(${x0}px, ${y0}px) scale(.6)`, opacity: 0 },
      { transform: `translate(${x0 + (x1 - x0) * 0.35 + (i - all.length / 2) * 14}px, ${lift}px) scale(1.15)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${x1}px, ${y1}px) scale(.6)`, opacity: 1 },
    ], { duration: 620, delay: i * 70, easing: 'ease-in-out', fill: 'backwards' }).finished.finally(() => { img.remove(); if (i === all.length - 1) done?.(); });
  });
}

export function countUp(el, from, to, format) {
  if (!el) return;
  if (calm.matches || from === to) { el.textContent = format(to); return; }
  const start = performance.now();
  const step = (now) => {
    if (!el.isConnected) return;
    const k = Math.min(1, (now - start) / 400);
    el.textContent = format(Math.round(from + (to - from) * k));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  pop(el.closest('button') || el);
}
