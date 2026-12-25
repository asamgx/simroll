/* Draws the packaging. Colours follow how warm the look turns a neutral grey; the picture follows the film
   simulation it is built on, and its proportions follow the recipe's own settings. */
export const NAVY = '#15142e', PAPER = '#fff'
const GROUND = [['#1d46d8', PAPER, ['#8fd3f0', '#f7a1bb', '#f7bd28']], ['#0b5d6e', PAPER, ['#f4b6c6', '#b9e6cf', '#f5852f']], ['#8cc9ea', NAVY, ['#1d46d8', '#e2402b', '#fff']], ['#117a50', PAPER, ['#f7bd28', '#b9e6cf', '#f7a1bb']],
  ['#b9e6cf', NAVY, ['#e2402b', '#117a50', '#1d46d8']], ['#b9a8ee', NAVY, ['#3c1f87', '#e2402b', '#f7bd28']], ['#f7a1bb', NAVY, ['#c31f45', '#1d46d8', '#fff']], ['#f7bd28', NAVY, ['#e2402b', '#117a50', '#fff']],
  ['#f5852f', NAVY, ['#4a1330', '#fff', '#1d46d8']], ['#e2402b', PAPER, ['#f9b9c6', '#4a1330', '#f7bd28']], ['#741b3b', PAPER, ['#f5852f', '#f7a1bb', '#8cc9ea']]]
const GREY = [['#15142e', PAPER, ['#fff', '#8b909a']], ['#fff', NAVY, ['#15142e', '#a9adb5']], ['#80858f', NAVY, ['#15142e', '#fff']], ['#c5c9d0', NAVY, ['#fff', '#15142e']]]
export function dress(looks) {
  const warm = l => { const b = atob(l.lut), p = (8 + 8 * 17 + 8 * 289) * 3; return b.charCodeAt(p) - b.charCodeAt(p + 2) }
  for (const l of looks) l.warm = warm(l)
  const col = looks.filter(l => !l.bw).sort((a, b) => a.warm - b.warm), bw = looks.filter(l => l.bw)
  col.forEach((l, i) => { const [g, t, a] = GROUND[Math.floor(i * GROUND.length / col.length)]; l.ink = { g, t, a: a[i % 3] } }); bw.forEach((l, i) => { const [g, t, a] = GREY[i % 4]; l.ink = { g, t, a: a[(i >> 2) % 2] } })
  return looks
}
// A pasted recipe takes the colours of the look closest to it in warmth
export function dressOne(l, looks) { const same = looks.filter(x => x.ink && x.bw === l.bw && x !== l), near = same.reduce((a, b) => Math.abs(b.warm - l.warm) < Math.abs(a.warm - l.warm) ? b : a); l.ink = near.ink; return l }
const TAU = Math.PI * 2, disc = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill() }, poly = (c, ...p) => { c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill() }
const FAMILY = {
  'classic-chrome': (c, { hl, sh, col }) => { const r = 25 + col * 2.4, y = 40 - hl * 5; disc(c, 50, y, r); c.save(); c.globalCompositeOperation = 'source-over'; c.fillStyle = c.ground; const n = 4; for (let i = 0; i < n; i++) c.fillRect(0, y + 1 + i * r / n, 100, 1.4 + i * 1.3 + (sh + 2) * .35); c.restore() },
  'classic-neg': (c, { sh, col }) => { const w = 9 + (sh + 2) * 2, g = 20 + col; for (let i = -6; i < 10; i++) poly(c, [i * g, 90], [i * g + w, 90], [i * g + w + 55, -5], [i * g + 55, -5]) },
  'nostalgic-neg': (c, { hl, col, sh }) => { disc(c, 66 + col * 3, 22 - hl * 3, 13); for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(-2, 100); for (let x = -2; x <= 102; x += 2) c.lineTo(x, 40 + k * 15 + (6 + sh * 1.4) * Math.sin(x / (13 + k * 4) + k * 2.1 + hl)); c.lineTo(102, 100); c.closePath(); c.globalAlpha = [.45, .7, 1][k]; c.fill() } c.globalAlpha = 1 },
  eterna: (c, { sh, hl }) => { const n = 7, o = [8, 70 + hl * 3]; for (let i = 0; i < n; i++) { const a = -.12 - i * .235, w = .07 + (sh + 2) * .01; poly(c, o, [o[0] + 160 * Math.cos(a - w), o[1] + 160 * Math.sin(a - w)], [o[0] + 160 * Math.cos(a + w), o[1] + 160 * Math.sin(a + w)]) } disc(c, ...o, 9) },
  'eterna-bleach': (c, { hl }) => { for (let k = 0; k < 3; k++) { const x = k * 33 - 4 + hl; poly(c, [x + 20, -2], [x + 36, -2], [x + 25, 30], [x + 38, 30], [x + 6, 84], [x + 16, 42], [x + 3, 42]) } },
  velvia: (c, { col }) => { for (let i = 0; i < 9; i++) { c.save(); c.translate(50, 42); c.rotate(i * TAU / 9); c.beginPath(); c.ellipse(0, -23 - col, 7.5, 15 + col, 0, 0, TAU); c.fill(); c.restore() } disc(c, 50, 42, 7) },
  astia: (c, { hl }) => { c.lineWidth = 5; for (let k = 0; k < 6; k++) { c.beginPath(); for (let x = -4; x <= 104; x += 2) c.lineTo(x, 9 + k * 13 + (5 - hl) * Math.sin(x / 11 + k * .55)); c.stroke() } },
  provia: c => { c.lineWidth = 7; for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(50, 78, 14 + k * 14, Math.PI, 0); c.stroke() } },
  'pro-neg': (c, { hl }) => { for (const [x, s] of [[24, .8], [76, .8], [50, 1.15]]) { c.fillStyle = s > 1 ? c.accent : c.soft; disc(c, x, 36 - hl * 2, 13 * s); c.beginPath(); c.ellipse(x, 84, 23 * s, 30 * s, 0, Math.PI, 0); c.fill() } },
  'reala-ace': (c, { col }) => { for (let i = 0; i < 12; i++) { const x = 14 + (i % 4) * 24, y = 14 + (i / 4 | 0) * 25; i === 6 ? disc(c, x, y, 11) : c.fillRect(x - 8 - col / 2, y - 8 - col / 2, 16 + col, 16 + col) } },
  acros: (c, { hl, sh }) => { c.lineWidth = 3 + (sh + 2) * .7; for (let k = 0; k < 7; k++) { c.beginPath(); c.arc(50 + k * hl, 42, 5 + k * 8, 0, TAU); c.stroke() } },
  monochrome: (c, { sh }) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) disc(c, 6 + x * 11.2 + (y % 2) * 5.6, 5 + y * 10.5, Math.max(.8, 6.2 - y * .72 + sh * .3)) },
  sepia: c => { for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(18 + k * 32, 38, 13, Math.PI, 0); c.lineTo(31 + k * 32, 84); c.lineTo(5 + k * 32, 84); c.fill() } }
}
const mixc = (a, b, t) => { const f = s => { s = s.length < 5 ? '#' + [...s.slice(1)].map(x => x + x).join('') : s; return [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)) }, A = f(a), B = f(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t))})` }
export { mixc }
const fam = s => FAMILY[s] ? s : s.startsWith('pro-neg') ? 'pro-neg' : s.startsWith('eterna-bleach') || s === 'bleach-bypass' ? 'eterna-bleach' : s.startsWith('mono') ? 'monochrome' : s.startsWith('acros') ? 'acros' : s.split('-')[0]
export function picture(c, l, x, y, w, h) {
  const s = l.s || { hl: 0, sh: 0, col: 0 }, k = Math.max(w / 100, h / 78); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x + (w - 100 * k) / 2, y + (h - 78 * k) / 2); c.scale(k, k); c.ground = l.ink.g; c.accent = l.ink.a; c.soft = mixc(l.ink.g, l.ink.a, .5); c.fillStyle = c.strokeStyle = l.ink.a; (FAMILY[fam(l.sim)] || FAMILY.provia)(c, s)
  const n = { 'weak-small': 90, 'weak-large': 70, 'strong-small': 260, 'strong-large': 190 }[l.grain] || 0; if (n) { let q = [...l.id].reduce((a, v) => a * 31 + v.charCodeAt(0) | 0, 7); const rnd = () => ((q = Math.imul(q ^ q >>> 15, 2246822507) + 0x9e3779b9 | 0) >>> 0) / 2 ** 32, r = l.grain.endsWith('large') ? .85 : .5; for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? l.ink.g : l.ink.t; disc(c, rnd() * 100, rnd() * 78, r) } }
  c.restore()
}
const WIDTHS = ['ultra-condensed', 'extra-condensed', 'condensed', 'semi-condensed', 'normal', 'semi-expanded', 'expanded', 'extra-expanded'], cache = {}
const measure = (c, t, k) => cache[t + k] ||= (c.font = `900 ${WIDTHS[k]} 100px Anybody`, c.measureText(t).width / 100)
export const lines = n => { const o = []; for (const x of n.replace(' + ', ' +').split(' ')) o.length && (o[o.length - 1].length + x.length < 5 || o.length > 2) ? o[o.length - 1] += ' ' + x : o.push(x); return o }
/* Each line is set as wide as the space, using the typeface's own width range. Returns the height used. */
export function setName(c, name, x, bottom, w, maxH, color) {
  const L = lines(name).map(t => { let k = WIDTHS.length - 1; const top = maxH / lines(name).length / .8; for (; k > 2; k--) if (w / measure(c, t, k) >= top * .8) break; return { t, k, size: Math.min(top, w / measure(c, t, k)) } }); let y = bottom; c.save(); c.fillStyle = color; c.textBaseline = 'alphabetic'
  for (const { t, k, size } of [...L].reverse()) { c.save(); c.font = `900 ${WIDTHS[k]} ${size}px Anybody`; const m = c.measureText(t).width; c.translate(x, y); c.scale(Math.min(1.12, w / m), 1); c.fillText(t, 0, 0); c.restore(); y -= size * .8 } c.restore(); return bottom - y
}
const panel = (c, x, y, w, h, l) => { c.fillStyle = l.ink.g; c.fillRect(x, y, w, h) }
export function front(c, l, x, y, w, h) { panel(c, x, y, w, h, l); picture(c, l, x, y, w, h * .56); const p = w * .065; setName(c, l.name, x + p, y + h - p * 1.1, w - 2 * p, h * .36, l.ink.t); if (l.film) { c.fillStyle = l.ink.t; c.fillRect(x, y + h * .56, w, h * .018) } }
export function side(c, l, x, y, w, h) { panel(c, x, y, w, h, l); c.save(); c.translate(x + w * .5, y + h * .06); c.rotate(Math.PI / 2); c.fillStyle = l.ink.t; c.textBaseline = 'middle'; let s = w * .42; c.font = `800 condensed ${s}px Anybody`; const m = c.measureText(l.name).width; if (m > h * .7) { s *= h * .7 / m; c.font = `800 condensed ${s}px Anybody` } c.fillText(l.name, 0, 0); c.restore(); c.save(); c.beginPath(); c.rect(x, y + h * .82, w, h * .18); c.clip(); picture(c, l, x, y + h * .82, w, h * .18); c.restore() }
export function top(c, l, x, y, w, h) { panel(c, x, y, w, h, l); setName(c, l.name.replace(/ /g, '\u00a0'), x + w * .06, y + h * .68, w * .88, h * .5, l.ink.t) }
const sg = v => { v = +v; return Number.isFinite(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) : '0' }, cap = s => (s = String(s).replace(/-/g, ' '), s[0].toUpperCase() + s.slice(1))
export function rows(l, SIM) { const s = l.s; if (!s) return []; const wb = s.wb === 'kelvin' ? `${s.kelvin} K` : s.wb.startsWith('auto') ? 'Auto' : cap(s.wb); return [['Film', SIM(l)], ['Grain', cap(s.grain).replace(' ', ', ')], ['Color Chrome', cap(s.cce)], ['Chrome Blue', cap(s.fxb)], ['White balance', wb], ['Shift', `R ${sg(s.r)}, B ${sg(s.b)}`], ['Range', s.dr === 'auto' ? 'Auto' : 'DR' + s.dr], ['Highlights', sg(s.hl)], ['Shadows', sg(s.sh)], ['Color', l.bw ? 'None' : sg(s.col)], ['Sharpness', sg(s.sharp)], ['Noise red.', sg(s.nr)], ['Clarity', sg(s.clarity)]] }
export function back(c, l, x, y, w, h, SIM) {
  panel(c, x, y, w, h, l); const p = w * .075, R = rows(l, SIM); c.fillStyle = l.ink.t; c.textBaseline = 'alphabetic'; const used = setName(c, l.name.length > 14 ? l.name : l.name.replace(/ /g, '\u00a0'), x + p, y + p + h * .085, w - 2 * p, h * .08, l.ink.t)
  const foot = l.match ? `Matches the camera ${l.match}%` : l.estimated ? 'Estimated, not camera-tested' : 'The starting point for every look'
  if (R.length) { const y0 = y + h * .165, lh = h * .7 / R.length, f = lh * .56; R.forEach(([a, b], i) => { const Y = y0 + i * lh; c.fillStyle = l.ink.t; c.globalAlpha = .28; c.fillRect(x + p, Y, w - 2 * p, Math.max(1, h * .0016)); c.globalAlpha = 1; c.textAlign = 'left'; c.font = `500 condensed ${f}px Anybody`; c.fillText(a, x + p, Y + lh * .7); c.textAlign = 'right'; c.font = `800 semi-condensed ${f}px Anybody`; c.fillText(b, x + w - p, Y + lh * .7) }); c.textAlign = 'left' }
  else { picture(c, l, x, y + h * .2, w, h * .4); c.fillStyle = l.ink.t; c.font = `600 condensed ${h * .042}px Anybody`; ['One of the camera’s own', 'film simulations.', 'Nothing else to set.'].forEach((t, i) => c.fillText(t, x + p, y + h * (.7 + i * .055))) }
  c.fillStyle = l.ink.t; const f = h * .032; c.font = `700 condensed ${f}px Anybody`; if (l.by) c.fillText('Recipe by ' + l.by, x + p, y + h - p - f * 1.25); c.fillText(foot, x + p, y + h - p)
}
export function wrap(c, l, w, h) { panel(c, 0, 0, w, h, l); picture(c, l, 0, h * .7, w, h * .3); c.save(); c.translate(w * .5, h * .05); c.rotate(Math.PI / 2); c.fillStyle = l.ink.t; c.textBaseline = 'middle'; let s = w * .15; c.font = `900 semi-expanded ${s}px Anybody`; const m = c.measureText(l.name).width; if (m > h * .6) c.font = `900 semi-expanded ${s * h * .6 / m}px Anybody`; c.fillText(l.name, 0, 0); c.restore() }
