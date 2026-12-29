// The recipe playground: a camera's settings as tiles, with the photo changing as you go. The maths is in convert.js, shared with pasted recipes.
import { recipe, tidy, GREY } from './convert.js'
import { front } from './art.js'
const OWS = [['off', 'Off'], ['weak', 'Weak'], ['strong', 'Strong']], sg = v => +v > 0 ? '+' + +v : +v < 0 ? '−' + -v : '0', toned = s => /^(acros|mono)/.test(s.sim)
const WB = [['auto', 'Auto'], ['daylight', 'Daylight'], ['shade', 'Shade'], ['fluorescent-1', 'Fluor. 1'], ['fluorescent-2', 'Fluor. 2'], ['fluorescent-3', 'Fluor. 3'], ['incandescent', 'Incand.'], ['kelvin', 'Kelvin']]
// k: key, n: name, s: short name for the tile, o: choices, or a, b, d: from, to and step. cam: changes the camera's photo only
const SET = [{ k: 'sim', n: 'Film simulation', s: 'Film' }, { k: 'grain', n: 'Grain', o: [['off', 'Off'], ['weak-small', 'Weak, small'], ['weak-large', 'Weak, large'], ['strong-small', 'Strong, small'], ['strong-large', 'Strong, large']] },
  { k: 'cce', n: 'Color Chrome Effect', s: 'Color Chrome', o: OWS, when: s => !GREY.test(s.sim) }, { k: 'fxb', n: 'Color Chrome FX Blue', s: 'FX Blue', o: OWS, when: s => !GREY.test(s.sim) },
  { k: 'wb', n: 'White balance', s: 'White bal.', o: WB }, { k: 'shift', n: 'White balance shift', s: 'WB shift' }, { k: 'dr', n: 'Dynamic range', s: 'Dyn. range', o: [['auto', 'Auto'], ['100', 'DR100'], ['200', 'DR200'], ['400', 'DR400']], cam: true },
  { k: 'hl', n: 'Highlight', a: -2, b: 4, d: .5 }, { k: 'sh', n: 'Shadow', a: -2, b: 4, d: .5 }, { k: 'col', n: 'Color', a: -4, b: 4, d: 1, when: s => !GREY.test(s.sim) },
  { k: 'warm', n: 'Warm / cool', a: -18, b: 18, d: 1, when: toned }, { k: 'green', n: 'Magenta / green', s: 'Mag. / green', a: -18, b: 18, d: 1, when: toned },
  { k: 'clarity', n: 'Clarity', a: -5, b: 5, d: 1 }, { k: 'sharp', n: 'Sharpness', a: -4, b: 4, d: 1, cam: true }, { k: 'nr', n: 'Noise reduction', s: 'Noise red.', a: -4, b: 4, d: 1, cam: true }]
// A recipe as part of a link, and back. Only what differs from a camera at zero is written
const PLAIN = tidy({})
export const toLink = ({ name, s, from }) => { const q = new URLSearchParams(); if (name) q.set('name', name); if (from) q.set('from', from); s = tidy(s); for (const k in PLAIN) if (s[k] !== PLAIN[k] && !(k === 'kelvin' && s.wb !== 'kelvin')) q.set(k, s[k]); return 'recipe?' + q }
export const fromLink = h => { const q = Object.fromEntries(new URLSearchParams(h.split('?')[1] || '')); return { name: (q.name || '').slice(0, 40), from: q.from, s: tidy(q) } }

export function playground({ el, films, look, photo, save, leave, changed, say }) {
  let s, start, base, title, cur, keep, draft, tiles = [], mark = () => {}
  const b = (cls, text, onclick) => el('button', { className: cls, onclick }, text), name = el('strong'), head = el('header', { id: 'ph' }, b('b', 'Close', () => leave(dirty())), name, b('b', 'Photo', photo), b('b f', 'Save recipe', () => save(result())))
  const edit = el('div', { id: 'pe' }), grid = el('div', { id: 'pt' }), panel = el('section', { id: 'play', ariaLabel: 'Recipe settings' }, edit, grid); document.body.append(head, panel); head.hidden = panel.hidden = true
  const same = (x, y, k) => k === 'shift' ? x.r === y.r && x.b === y.b : k === 'wb' ? x.wb === y.wb && (x.wb !== 'kelvin' || x.kelvin === y.kelvin) : x[k] === y[k]
  const used = () => SET.filter(x => !x.when || x.when(s)), dirty = () => SET.some(x => !same(s, start, x.k)), result = () => ({ ...keep, name: title, from: base?.id, s: clean() })
  const clean = () => { const o = { ...s }; for (const x of SET) if (x.when && !x.when(s)) o[x.k] = PLAIN[x.k]; return o }   // settings this film doesn't have go back to zero
  const say1 = x => x.k === 'sim' ? films.find(l => l.id === s.sim).name : x.k === 'shift' ? `R${sg(s.r)} B${sg(s.b)}` : x.k === 'wb' && s.wb === 'kelvin' ? s.kelvin + ' K' : x.o ? x.o.find(o => o[0] === s[x.k])[1] : sg(s[x.k])

  // One filter at a time. While a finger is moving a smaller one is made, and the full one follows
  let busy = false, next = 0, rest
  async function render(n) {
    if (busy) { next = n; return } busy = true
    try { const c = clean(), T = await recipe(c, base, n); draft = { id: 'draft', name: title, mine: true, sim: c.sim, s: c, grain: c.grain, clarity: c.clarity, cl: T.cl, bw: GREY.test(c.sim), tags: [] }; if (!panel.hidden) look(draft, T) } catch (e) { console.error(e); say('That setting didn’t load. Check your connection and try again.', 5000) }
    busy = false; if (next) { const n = next; next = 0; render(n) }
  }
  const put = (k, v) => { if (s[k] === v) return; s[k] = v; refresh(); render(17); clearTimeout(rest); rest = setTimeout(() => { render(33); changed(result()) }, 200) }

  const press = (e, on) => e.setAttribute('aria-pressed', on)
  function slider(x, k = x.k) {
    const i = el('input', { type: 'range', min: x.a, max: x.b, step: x.d, value: s[k], ariaLabel: x.n, oninput: () => put(k, +i.value) }), go = d => put(k, Math.max(x.a, Math.min(x.b, s[k] + d * x.d))), l = b('b', '−', () => go(-1)), r = b('b', '+', () => go(1)); l.ariaLabel = 'Less ' + x.n.toLowerCase(); r.ariaLabel = 'More ' + x.n.toLowerCase()
    return [el('div', { className: 'sl' }, l, i, r), () => { i.value = s[k]; l.disabled = s[k] <= x.a; r.disabled = s[k] >= x.b }]
  }
  function editor(x) {
    if (x.k === 'sim') { const all = films.map(l => { const c = el('canvas', { width: 160, height: 218 }); front(c.getContext('2d'), l, 0, 0, 160, 218); const t = el('button', { ariaLabel: l.name, onclick: () => put('sim', l.id) }, c); return [l.id, t] }), row = el('div', { className: 'sims' }, ...all.map(a => a[1])); requestAnimationFrame(() => { const t = all.find(a => a[0] === s.sim)[1]; row.scrollLeft = t.offsetLeft - row.offsetLeft - row.clientWidth / 2 + 29 }); return [row, () => all.forEach(([id, t]) => press(t, id === s.sim))] }
    if (x.k === 'shift') {   // the camera's colour square, with buttons for exact steps
      const sq = el('div', { className: 'sq' }), dot = el('i'), at = e => { const q = sq.getBoundingClientRect(), f = v => Math.max(-9, Math.min(9, Math.round(v * 19 - 9.5))) || 0; put('r', f((e.clientX - q.left) / q.width)); put('b', -f((e.clientY - q.top) / q.height) || 0) }
      sq.append(dot); sq.onpointerdown = e => { sq.setPointerCapture(e.pointerId); at(e); sq.onpointermove = at }; sq.onpointerup = sq.onpointercancel = () => { sq.onpointermove = null }
      const line = (k, n) => { const out = el('output'), go = d => put(k, Math.max(-9, Math.min(9, s[k] + d))), l = b('b', '−', () => go(-1)), r = b('b', '+', () => go(1)); l.ariaLabel = 'Less ' + n.toLowerCase(); r.ariaLabel = 'More ' + n.toLowerCase(); return [el('div', { className: 'ln' }, el('span', {}, n), l, out, r), () => { out.textContent = sg(s[k]); l.disabled = s[k] <= -9; r.disabled = s[k] >= 9 }] }
      const [R, r] = line('r', 'Red'), [B, u] = line('b', 'Blue'); return [el('div', { className: 'wbs' }, sq, el('div', {}, R, B)), () => { dot.style.left = (s.r + 9.5) / .19 + '%'; dot.style.top = (9.5 - s.b) / .19 + '%'; r(); u() }]
    }
    if (x.o) { const all = x.o.map(([v, t]) => [v, b('b', t, () => put(x.k, v))]), g = el('div', { className: 'ch n' + x.o.length }, ...all.map(a => a[1])), [K, k] = x.k === 'wb' ? slider({ a: 2500, b: 10000, d: 100, n: 'Kelvin' }, 'kelvin') : []; return [el('div', {}, g, ...(K ? [K] : [])), () => { all.forEach(([v, t]) => press(t, v === s[x.k])); if (K) { K.hidden = s.wb !== 'kelvin'; k() } }] }
    return slider(x)
  }
  function open(k) { cur = k; const x = SET.find(x => x.k === k), out = el('output'), [e, m] = editor(x); edit.replaceChildren(el('div', { className: 'hd' }, el('h2', {}, x.n), x.cam ? el('span', {}, 'For your camera only, no change here') : '', out), e); mark = () => { m(); out.textContent = x.k === 'shift' || x.o && x.k !== 'wb' ? '' : say1(x) }; refresh() }
  let shape
  function refresh() {
    const list = used(), key = list.map(x => x.k).join(); if (!list.some(x => x.k === cur)) return open('sim')
    if (shape !== key) { shape = key; tiles = list.map(x => { const v = el('b'), t = el('button', { className: x.cam ? 'cam' : '', onclick: () => open(x.k) }, v, x.s || x.n); t.x = x; t.v = v; return t }); reset = b('b', 'Reset', () => { s = { ...start }; open(cur); render(33); changed(result()) }); const c = b('b', 'Copy settings', copy); reset.style.gridColumn = 'span ' + (list.length % 4 ? 1 : 2); c.style.gridColumn = 'span 2'; grid.replaceChildren(...tiles, reset, c) }
    for (const t of tiles) { t.v.textContent = say1(t.x); press(t, t.x.k === cur); t.classList.toggle('new', !same(s, start, t.x.k)) } reset.disabled = !dirty(); mark()
  }
  let reset
  async function copy(e) { const t = e.target, text = [title, '', ...used().map(x => `${x.n}: ${x.k === 'shift' ? `${sg(s.r)} Red & ${sg(s.b)} Blue` : x.k === 'wb' && s.wb.startsWith('fluor') ? 'Fluorescent ' + s.wb.slice(-1) : x.k === 'wb' && s.wb === 'incandescent' ? 'Incandescent' : say1(x)}`)].join('\n').replaceAll('−', '-'); try { await navigator.clipboard.writeText(text); say('Settings copied as text') } catch { say('This browser didn’t allow copying') } }
  return {
    // more: what a saved recipe keeps, such as its id and link. from: the look it starts from
    open({ name: t, s: settings, from, ...more }) { title = t; keep = more; base = from; start = tidy(settings); s = { ...start }; shape = ''; name.textContent = t; head.hidden = panel.hidden = false; document.body.classList.add('play'); open('sim'); render(33) },
    close() { head.hidden = panel.hidden = true; document.body.classList.remove('play'); clearTimeout(rest); next = 0 }, get on() { return !panel.hidden }, result
  }
}
