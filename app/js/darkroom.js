// A hidden panel that packs many looks into one zip. Opens with seven taps on the logo, or the old arrow-key code.
import { filterFile, table, tri, zip } from './files.js'
export function secret(logo, open) {
  const roll = logo.querySelector('svg'), KEYS = 'ArrowUp ArrowUp ArrowDown ArrowDown ArrowLeft ArrowRight ArrowLeft ArrowRight b a'.split(' '); let taps = 0, timer, at = 0
  const grow = n => roll.style.transform = n > 2 ? `scale(${1 + (n - 2) * .16})` : ''
  logo.addEventListener('click', () => { clearTimeout(timer); timer = setTimeout(() => grow(taps = 0), 900); grow(++taps); if (taps === 7) { clearTimeout(timer); grow(taps = 0); open() } })
  addEventListener('keydown', e => { if (e.target.closest?.('input,textarea,select,dialog')) return; const k = e.key.length > 1 ? e.key : e.key.toLowerCase(); at = k === KEYS[at] ? at + 1 : k === KEYS[0] ? (at === 2 ? 2 : 1) : 0; if (at === KEYS.length) { at = 0; open() } })
}
// A look boiled down to 125 colours, to tell later whether it has changed enough to see
const G = [0, .25, .5, .75, 1], lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116
const lab = (r, g, b) => { [r, g, b] = [lin(r), lin(g), lin(b)]; const x = f((.4124 * r + .3576 * g + .1805 * b) / .9505), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)] }
export const print = T => G.flatMap(b => G.flatMap(g => G.flatMap(r => tri(T, r, g, b).map(v => Math.round(Math.max(0, Math.min(1, v)) * 255)))))
// Pure, bright colours count for little: photos hardly have them
const WEIGHT = G.flatMap(b => G.flatMap(g => G.map(r => (1 - Math.max(r, g, b) + Math.min(r, g, b)) ** 3))), TOTAL = WEIGHT.reduce((s, v) => s + v)
export const apart = (a, b) => { let d = 0; for (let i = 0; i < a.length; i += 3) { const p = lab(a[i], a[i + 1], a[i + 2]), q = lab(b[i], b[i + 1], b[i + 2]); d += WEIGHT[i / 3] * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) } return d / TOTAL }
const pack = a => btoa(String.fromCharCode(...a)), unpack = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), VISIBLE = 3.5
const APPS = [['snapseed', 'Snapseed'], ['snapseed-dng', 'Snapseed RAW'], ['lightroom', 'Lightroom']], SETS = [['all', 'All', () => 1], ['film', 'Film sims', l => l.film], ['recipes', 'Recipes', l => !l.film && !l.mine], ['mine', 'Yours', l => l.mine]]

export function darkroom({ el, p, close, fill, S, looks, mix, store, say }) {
  let app = 'snapseed', set = 'all', fresh = false, run = 0
  const had = () => store('simroll-had') || {}, extra = l => app === 'lightroom' ? mix(l).grain + mix(l).clarity : '', NOTE = { snapseed: 'For JPEG photos. In Snapseed: Manage Looks, then import.', 'snapseed-dng': 'For RAW photos (DNG). These look wrong on JPEGs.', lightroom: 'Colour profiles, plus presets for grain and clarity, in two folders.' }
  const draw = async () => {
    const me = ++run, seg = (list, on, pick) => el('div', { className: 'seg' }, ...list.map(([v, t]) => { const b = el('button', { onclick: () => { pick(v); draw() } }, t); b.setAttribute('aria-pressed', v === on); return b }))
    const known = had()[app], sw = el('input', { type: 'checkbox', checked: fresh && !!known, disabled: !known, onchange: () => { fresh = sw.checked; draw() } }), go = el('button', { className: 'b f go', disabled: true }, 'Counting…'), out = el('div', { role: 'status' })
    fill(el('div', { className: 'top' }, el('div', {}, el('h2', {}, 'Darkroom'), p('You found it. Pack the looks you want into one zip.')), close()), seg(APPS, app, v => app = v), seg(SETS, set, v => set = v), el('label', { className: 'sw' }, 'Only what changed since last time', sw), el('p', { className: 'note' }, known ? NOTE[app] : NOTE[app] + ' Nothing packed for this app here yet.'), go, out); S.classList.add('lab')
    const live = () => me === run && S.open, list = [], prints = {}, chosen = looks.filter(SETS.find(s => s[0] === set)[2]).filter(l => l.id !== 'provia' || app === 'snapseed-dng'), kind = app   // Provia changes nothing, except on RAW
    try {
      await Promise.all(chosen.map(async l => prints[l.id] = print(await table(l.id)))); if (!live()) return
      for (const l of chosen) { const o = known?.[l.id]; if (!sw.checked || !o || o[1] !== l.name || o[2] !== extra(l) || apart(unpack(o[0]), prints[l.id]) > VISIBLE) list.push(l) }
    } catch (e) { console.error(e); go.textContent = 'Some looks didn’t load. Try again'; go.disabled = false; go.onclick = draw; return }
    const many = n => n === 1 ? '1 look' : n + ' looks'; if (!list.length) { go.textContent = sw.checked ? 'Nothing changed. You’re up to date' : 'No looks here yet'; return }
    go.textContent = `Make a zip of ${many(list.length)}`; go.disabled = false
    go.onclick = async () => {
      go.disabled = true; const used = new Set, once = n => { const m = n.match(/^(.*?)((?: DNG| - profile| - preset)?\.\w+)$/); let q = n, i = 2; while (used.has(q.toLowerCase())) q = `${m[1]} ${i++}${m[2]}`; used.add(q.toLowerCase()); return q }
      async function* files() {
        for (const [i, l] of list.entries()) {
          if (!live()) throw Error('closed'); go.textContent = `Making ${i + 1} of ${list.length}…`; await new Promise(r => setTimeout(r)); const { grain, clarity } = mix(l)
          const add = async (k, dir) => { const [n, file] = await filterFile(k, l, grain, clarity); return [once(dir + n), await file.text()] }
          yield await add(kind, kind === 'lightroom' ? '1 Profiles/' : ''); if (kind === 'lightroom' && (grain !== 'off' || clarity)) yield await add('lightroom-preset', '2 Presets/')
        }
      }
      try {
        const blob = await zip(files()); if (!live()) return
        const file = new File([blob], `Simroll ${APPS.find(a => a[0] === kind)[1]} ${new Date().toLocaleDateString('en-CA')}.zip`, { type: 'application/zip' })
        const done = () => { const h = had(); h[kind] = { ...h[kind], ...Object.fromEntries(list.map(l => [l.id, [pack(prints[l.id]), l.name, extra(l)]])) }; store('simroll-had', h) }
        const save = el('button', { className: 'b f go' }, `Save the zip (${(file.size / 1e6).toFixed(1)} MB)`); save.onclick = () => { const a = el('a', { href: URL.createObjectURL(file), download: file.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); done(); save.textContent = 'Saved ✓' }
        go.replaceWith(save); if (navigator.canShare?.({ files: [file] })) save.after(el('button', { className: 'b go', onclick: () => navigator.share({ files: [file] }).then(done, e => { if (e.name !== 'AbortError') say('Sharing didn’t work. Save the zip instead.') }) }, 'Send to another app'))
      } catch (e) { if (!live()) return; console.error(e); go.textContent = 'That didn’t work. Try again'; go.disabled = false }
    }
  }
  return () => { fresh = !!had()[app]; draw() }
}
