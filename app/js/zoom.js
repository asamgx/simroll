// Full screen photo: pinch, scroll or double tap to zoom, drag to move, hold the button for the original.
export function fullScreen({ look, opts, step, done }) {
  const $ = s => document.querySelector(s), F = $('#full'), c = F.querySelector('canvas'), D = Math.min(3, devicePixelRatio || 1), limit = (v, a, b) => Math.max(a, Math.min(b, v))
  let z = 1, x = .5, y = .5, held = false, wait = 0, rest, points = new Map(), tap = 0, start, moved   // z: 1 fits the screen. x, y: middle of the view, 0..1
  const area = () => ({ w: innerWidth, h: innerHeight - $('#fb').offsetHeight }), fit = () => { const { w, h } = area(), s = Math.min(w / FL.photo.w, h / FL.photo.h); return { w: FL.photo.w * s, h: FL.photo.h * s } }
  const real = () => Math.max(FL.photo.fullW / D / fit().w, 1.5), most = () => Math.max(4, real() * 2)   // real: one photo pixel for each screen pixel
  function draw(moving) {
    wait = 0; if (!F.open) return; const a = area(), f = fit(), W = f.w * z, H = f.h * z, w = Math.min(a.w, W), h = Math.min(a.h, H), p = w / W, q = h / H; x = limit(x, p / 2, 1 - p / 2); y = limit(y, q / 2, 1 - q / 2)
    const cw = Math.round(w * D), ch = Math.round(h * D); if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; c.style.width = w + 'px'; c.style.height = h + 'px' } c.style.bottom = innerHeight - a.h + 'px'
    FL.paint(c, held ? null : look().id, { ...(held ? {} : opts()), crop: [x - p / 2, y - q / 2, p, q], moving }); $('#fn').textContent = look().name; $('#fz').textContent = z > 1.01 ? 'Fit' : 'Zoom in'; $('#fo').hidden = !held
  }
  addEventListener('look', () => draw(false))
  const soon = () => { wait ||= requestAnimationFrame(() => draw(true)); clearTimeout(rest); rest = setTimeout(() => draw(false), 160) }
  function zoom(to, px, py) {   // keeps the spot under the finger where it is
    const a = area(), f = fit(), dx = px - a.w / 2, dy = py - a.h / 2; to = limit(to, 1, most()); x += dx / (f.w * z) - dx / (f.w * to); y += dy / (f.h * z) - dy / (f.h * to); z = to; soon()
  }
  const toggle = (px = area().w / 2, py = area().h / 2) => zoom(z > 1.01 ? 1 : real(), px, py)
  const middle = () => { const p = [...points.values()]; return { x: p.reduce((a, q) => a + q.x, 0) / p.length, y: p.reduce((a, q) => a + q.y, 0) / p.length, d: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 } }
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); points.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = points.size > 1; start = middle(); c.style.cursor = 'grabbing' }
  c.onpointermove = e => {
    if (!points.has(e.pointerId)) return; points.set(e.pointerId, { x: e.clientX, y: e.clientY }); const m = middle(), f = fit(); if (!moved && Math.hypot(m.x - start.x, m.y - start.y) < 6) return; moved = true
    x -= (m.x - start.x) / (f.w * z); y -= (m.y - start.y) / (f.h * z); if (m.d && start.d) zoom(z * m.d / start.d, m.x, m.y); else soon(); start = m
  }
  c.onpointerup = c.onpointercancel = e => { if (!points.delete(e.pointerId)) return; if (points.size) { start = middle(); return } c.style.cursor = ''; if (moved || e.type === 'pointercancel') { tap = 0; return } if (e.timeStamp - tap < 320) { tap = 0; toggle(e.clientX, e.clientY) } else tap = e.timeStamp }
  F.addEventListener('wheel', e => { e.preventDefault(); zoom(z * Math.exp(-e.deltaY * (e.deltaMode ? 20 : 1) * (e.ctrlKey ? .01 : .002)), e.clientX, e.clientY) }, { passive: false })
  let from; F.addEventListener('gesturestart', e => { e.preventDefault(); from = z }); F.addEventListener('gesturechange', e => { e.preventDefault(); if (!points.size) zoom(from * e.scale, e.clientX, e.clientY) })   // trackpad pinch in Safari
  const hold = v => { if (held !== v) { held = v; draw() } }, h = $('#fh'); h.onpointerdown = e => { h.setPointerCapture(e.pointerId); hold(true) }; h.onpointerup = h.onpointercancel = h.onblur = () => hold(false); h.oncontextmenu = c.oncontextmenu = e => e.preventDefault()
  h.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true) } }; h.onkeyup = () => hold(false)
  const go = d => { step(d); draw() }; $('#fp').onclick = () => go(-1); $('#fq').onclick = () => go(1); $('#fz').onclick = () => toggle(); $('#fx').onclick = () => F.close()
  F.onkeydown = e => { const k = { ArrowLeft: () => go(-1), ArrowRight: () => go(1), '+': () => zoom(z * 1.4, area().w / 2, area().h / 2), '=': () => zoom(z * 1.4, area().w / 2, area().h / 2), '-': () => zoom(z / 1.4, area().w / 2, area().h / 2), 0: () => zoom(1, 0, 0) }[e.key]; if (k) { e.preventDefault(); k() } }
  const b = $('#big'); b.onpointerdown = e => e.stopPropagation(); b.onclick = async () => { z = 1; x = y = .5; held = false; F.showModal(); draw(); await FL.detail(true); F.open ? draw() : FL.detail(false) }
  F.onclose = () => { points.clear(); clearTimeout(rest); held = false; FL.detail(false); done() }; addEventListener('resize', () => F.open && draw())
}
