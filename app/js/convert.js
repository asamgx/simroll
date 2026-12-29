// Recipe text -> camera settings -> filter table. Same maths as pipeline/engine.py and pipeline/recipes.py.
import { table, tri } from './files.js'
const SIMS = [['eterna-bleach', /(eterna )?bleach bypass/], ['eterna', /eterna( cinema)?/], ['classic-chrome', /classic chrome/], ['classic-neg', /classic neg(ative)?\b/], ['nostalgic-neg', /nostalgic neg(ative)?\b/],
  ['reala-ace', /reala( ace)?/], ['pro-neg-hi', /pro\.? ?neg(ative)?\.? ?hi(gh)?\b/], ['pro-neg-std', /pro\.? ?neg(ative)?\.? ?st(an)?d(ard)?\b/], ['velvia', /velvia/], ['astia', /astia/], ['provia', /provia/],
  ['acros-ye', /acros ?\+? ?(ye\b|yellow)/], ['acros-r', /acros ?\+? ?(r\b|red)/], ['acros-g', /acros ?\+? ?(g\b|green)/], ['acros', /acros/],
  ['monochrome-ye', /monochrome ?\+? ?(ye\b|yellow)/], ['monochrome-r', /monochrome ?\+? ?(r\b|red)/], ['monochrome-g', /monochrome ?\+? ?(g\b|green)/], ['monochrome', /monochrome(?! ?(colou?r|\())/], ['sepia', /sepia/]]
const NUM = '([+-]?\\d+(?:\\.\\d+)?)', only = new RegExp(`^${NUM}$`)
const findSim = l => { const h = SIMS.map(([k, r]) => [k, l.search(r)]).filter(x => x[1] >= 0); h.sort((a, b) => a[1] - b[1]); return h[0]?.[0] }
export function parseRecipe(text) {
  let L = text.replace(/[\u2212\u2012-\u2014]/g, '-').replace(/½/g, '.5').replace(/[\u2018\u2019]/g, "'").toLowerCase().split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const hi = L.findIndex((l, i) => /^highlights?( tone)?\b/.test(l) && (/\d/.test(l) || only.test(L[i - 1] || '') || only.test(L[i + 1] || '')))
  if (L.length > 70 && hi >= 0) L = L.slice(Math.max(0, hi - 30), hi + 25)   // whole web page: keep the recipe only
  const found = [], s = { sim: null, grain: 'off', cce: 'off', fxb: 'off', wb: 'auto', kelvin: 0, r: 0, b: 0, hl: 0, sh: 0, col: 0, clarity: 0, sharp: 0, warm: 0, green: 0 }, set = (k, v) => { if (v != null && !found.includes(k)) { s[k] = v; found.push(k) } }
  const label = { hl: /^highlights?( tone)?\b/, sh: /^shadows?( tone)?\b/, col: /^colou?r(?! ?chrome)\b/, clarity: /^clarity\b/, sharp: /^sharp(ness|ening)?\b/, nr: /^(high iso )?(nr|noise red(uction|\.)?)/ }
  // Some sites print the number above its label, others below. Decide once for the whole recipe.
  const bare = L.map((l, i) => Object.values(label).some(r => r.test(l) && !/\d/.test(l)) ? i : -1).filter(i => i >= 0)
  const above = bare.length > 0 && bare.filter(i => only.test(L[i - 1] || '')).length >= bare.length && only.test(L[bare[0] - 1] || '')
  const near = i => L[i + (above ? -1 : 1)] || ''
  L.forEach((l, i) => {
    for (const k of ['hl', 'sh', 'col', 'clarity', 'sharp', 'nr']) if (label[k].test(l)) { const m = l.replace(label[k], '').match(new RegExp(`^[^\\d+-]{0,12}${NUM}`)) || (!/\d/.test(l) && near(i).match(only)); if (m) set(k, +m[1]) }
    const eff = (k, r) => { if (r.test(l)) { const v5 = l.match(/(strong|weak|off)[^,;/]*x-trans v\b/), v = v5 ? v5[1] : (l.replace(r, '').match(/strong|weak|off/) || (!/strong|weak|off/.test(l) && (L[i + 1] || '').match(/^(strong|weak|off)$/)) || [])[0]; set(k, v) } }
    eff('fxb', /^((colou?r )?chrome )?(effect )?fx ?blue|^colou?r chrome (effect )?blue/); if (!/fx|blue/.test(l)) eff('cce', /^colou?r chrome( effect)?/)
    if (/^grain( effect)?\b/.test(l)) { const t = /strong|weak|off/.test(l) ? l : L[i + 1] || '', g = t.match(/strong|weak|off/)?.[0]; if (g) set('grain', g === 'off' ? g : `${g}-${/large/.test(t) || /^large$/.test(L[i + 2] || '') ? 'large' : 'small'}`) }
    if (/^(white balance|wb)\b/.test(l) || (/\d{4,5} ?k\b/.test(l) && !found.includes('wb'))) {
      const t = l + ' ' + (/\d|auto|daylight|shade/.test(l.replace(/^(white balance|wb)/, '')) ? '' : L[i + 1] || ''), sh = L.slice(i, i + 3).join(' '), k = t.match(/(\d{4,5}) ?k?\b/)
      const wb = k ? 'kelvin' : /daylight|fine|sunny/.test(t) ? 'daylight' : /shade|cloudy/.test(t) ? 'shade' : /incandescent|tungsten/.test(t) ? 'incandescent' : /fluor/.test(t) ? 'fluorescent-' + ((t.match(/fluor\w*\.?(?: light)? ?-?#?([123])/) || [])[1] || (/cool/.test(t) ? 3 : /warm/.test(t) ? 2 : 1)) : /auto|awb/.test(t) ? 'auto' : null
      if (k) set('kelvin', +k[1]); set('wb', wb)
      const side = (w, c) => sh.match(new RegExp(`([+-]?\\d+) ?${w}\\b`)) || sh.match(new RegExp(`\\b(?:${w}|${c}) ?:? ?([+-]?\\d+)`))
      const R = side('red', 'r'), B = side('blue', 'b'); if (R) set('r', +R[1]); if (B) set('b', +B[1])
    }
    if (/^(wb |white balance )?shift/.test(l)) { const R = l.match(/(?:red|r) ?:? ?([+-]?\d+)/) || l.match(/([+-]?\d+) ?red/), B = l.match(/(?:blue|b) ?:? ?([+-]?\d+)/) || l.match(/([+-]?\d+) ?blue/); if (R) set('r', +R[1]); if (B) set('b', +B[1]) }
    if (/^(dynamic range|d-?range)\b(?! priority)/.test(l)) { const t = /\d|auto/.test(l) ? l : near(i), v = t.match(/(100|200|400)/)?.[1] || t.match(/auto/)?.[0]; if (v) set('dr', v) }
    if (/monochromatic|\bwc\b|toning/.test(l)) { const w = l.match(/(?:wc|warm\/?cool) ?:? ?([+-]?\d+)/), g = l.match(/(?:mg|magenta\/?green) ?:? ?([+-]?\d+)/); if (w) set('warm', +w[1]); if (g) set('green', +g[1]) }
  })
  // Trust a settings line first, then a short line that starts with a simulation name, and article text only as a last resort.
  const f = L.findIndex((l, i) => /^film sim(ulation)?( mode)? ?:/.test(l) && findSim(l) || /^film sim(ulation)?$/.test(l) && findSim(L[i + 1] || '')), h = L.findIndex(l => label.hl.test(l))
  const short = L.map((l, i) => [i, l]).filter(([, l]) => l.length < 45 && SIMS.some(([, r]) => l.search(r) === 0)).sort((a, b) => Math.abs(a[0] - h) - Math.abs(b[0] - h))[0]
  s.sim = f >= 0 ? findSim(L[f].replace(/^film sim(ulation)?/, '')) || findSim(L[f + 1]) : short ? findSim(short[1]) : L.map(findSim).find(Boolean) || null
  if (s.sim) found.push('sim')
  return { settings: s, found }
}
const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v, dec = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, enc = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const interp = (x, X, Y) => { const n = X.length; if (x <= X[0]) return Y[0]; if (x >= X[n - 1]) return Y[n - 1]; let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; X[m] <= x ? a = m : b = m } return Y[a] + (Y[b] - Y[a]) * (x - X[a]) / (X[b] - X[a]) }
// Error left over by the engine, borrowed from camera-tested recipes with similar settings
function borrowed(E, S) {
  const o = k => ({ off: 0, weak: .5, strong: 1 })[S[k]], mk = S.wb === 'kelvin' ? 1e4 / S.kelvin : ({ daylight: 1.89, shade: 1.33, 'fluorescent-1': 1.6, 'fluorescent-2': 2.1, 'fluorescent-3': 2.4, incandescent: 3.3 })[S.wb] ?? 1.8, mono = /^(acros|mono)/.test(S.sim), fam = mono ? S.sim.split('-')[0] : S.sim
  const f = [S.hl / 2, S.sh / 2, S.col / 3, S.clarity / 4, S.r / 5, S.b / 5, (mk - 1.8) / .4, S.wb.startsWith('auto') ? 0 : .7, o('cce') * .8, o('fxb') * .8], c = new Float64Array(45)
  for (const r of E.recipes) if (r.mono === mono) { const same = fam === r.fam ? 1 : 0, d = f.reduce((a, v, i) => a + (v - r.feat[i]) ** 2, 0), g = Math.exp(-d / 4.5), k = .4 * same + .2 * g + .4 * same * g + .15 * f.reduce((a, v, i) => a + v * r.feat[i], 0); for (let i = 0; i < 45; i++) c[i] += k * r.borrow[i] }
  return ([r, g, b]) => { const m = (r + g + b) / 3, q = m * (1 - m), h = m - .5; r -= m; b -= m; const p = [q, q * h, q * h * h * 4, r, b, r * m, b * m, r * m * m, b * m * m, r * r, b * b, r * b, r * r * m, b * b * m, r * b * m]; g -= m; return [r + m, g + m, b + m].map((v, k) => clamp(p.reduce((a, w, i) => a + w * c[i * 3 + k], v))) }
}
// E: converter numbers, S: settings, base: film simulation table (null for Provia)
function makeRender(E, S, base) {
  const P = Object.fromEntries(E.names.map((n, i) => [n, E.p[i]])), G = E.tone.map((_, i) => i / (E.tone.length - 1)), M = E.rgb2xyz, W = E.white, I = E.xyz2rgb, SET = [-2, -1, 0, 1, 2, 3, 4], mono = /^(acros|mono)/.test(S.sim), q = 6 / 29
  const g = ['r', 'g', 'b'].map(c => P[`r_${c}`] * S.r + P[`r2_${c}`] * S.r * Math.abs(S.r) / 9 + P[`b_${c}`] * S.b + P[`b2_${c}`] * S.b * Math.abs(S.b) / 9)
  if (!S.wb.startsWith('auto') && !/^(acros|mono)/.test(S.sim)) { const av = k => E.scenes.reduce((a, s) => a + P[k + s], 0) / E.scenes.length, m = S.wb === 'kelvin' ? 1e4 / S.kelvin : P['wb_' + S.wb], t = S.wb === 'kelvin' ? 0 : P['tint_' + S.wb], d = m - av('T_'); g[0] -= P.k_r * d; g[1] += P.k_g * d + t - av('t_'); g[2] -= P.k_b * d }
  const gain = g.map(Math.exp), curve = (T, s) => T[1].map(r => interp(s, SET, r)), H = curve(E.hl, S.hl), Z = curve(E.sh, S.sh), hk = S.hl > 0 ? P['hl+'] : P['hl-'], zk = S.sh > 0 ? P['sh+'] : P['sh-']
  return (...e) => {
    e = e.map((v, c) => clamp(interp(enc(Math.max(dec(interp(v, E.tone, G)), 1e-6) * gain[c]), G, E.tone)))
    if (base) e = tri(base, ...e)
    const l = e.map(v => dec(clamp(v))), F = M.map((r, i) => { const v = (r[0] * l[0] + r[1] * l[1] + r[2] * l[2]) / W[i]; return v > q ** 3 ? Math.cbrt(v) : v / (3 * q * q) + 4 / 29 })
    let L = 116 * F[1] - 16, a = 500 * (F[0] - F[1]), b = 200 * (F[1] - F[2]); const C = Math.hypot(a, b)
    if (!mono) {
      const t = Math.atan2(b, a), h = (t * 180 / Math.PI + 360) % 360; let k = 1 + P.col * S.col
      if (S.cce !== 'off') { const st = S.cce === 'strong'; L -= (st ? P.cce_s : P.cce_w) * interp(L, [7, 22, 37, 52, 65], st ? [3.5, 4.7, 4.7, .3, 0] : [1.3, .8, .8, 0, 0]) * smooth(10, 40, C) * interp(h, [0, 30, 60, 95, 140, 190, 230, 300, 340, 360], [1.1, .9, .8, 2, .9, .5, 0, .1, .6, 1.1]); k *= 1 + (st ? 1 : .5) * (P.cce_sat + P.cce_sat_cos * Math.cos(t) + P.cce_sat_sin * Math.sin(t) + P.cce_sat_light * (L - 50) / 50) * smooth(3, 30, C) }
      if (S.fxb !== 'off') { const st = S.fxb === 'strong'; L -= (st ? P.fxb_s : P.fxb_w) * (st ? 1 : .5) * interp(C, [5, 17, 32, 50, 68], [0, 2.7, 8.1, 19.8, 25.7]) * smooth(215, 245, h) * (1 - smooth(300, 325, h)) * smooth(0, 25, L) }
      k *= 1 + P[S.hl > 0 ? 'hl_sat+' : 'hl_sat-'] * S.hl * L / 60 + P[S.sh > 0 ? 'sh_sat+' : 'sh_sat-'] * S.sh * (1 - L / 100) * 1.5; a *= k; b *= k
    }
    L += hk * interp(L, E.hl[0], H) + zk * interp(L, E.sh[0], Z); L += S.clarity * (P.cl_hi * interp(L, [50, 75, 100], [0, 1, 0]) + P.cl_lo * interp(L, [0, 25, 50], [0, 1, 0]))
    if (mono) { const f = smooth(0, 20, L) * (1 - smooth(90, 100, L)); b += P.warm * S.warm * f; a += P.green * S.green * f }
    const y = (L + 16) / 116, X = [y + a / 500, y, y - b / 200].map((v, i) => (v > q ? v ** 3 : 3 * q * q * (v - 4 / 29)) * W[i])
    return I.map(r => enc(clamp(r[0] * X[0] + r[1] * X[1] + r[2] * X[2])))
  }
}

let numbers
const load = () => numbers ??= (async () => {
  const get = async f => { const r = await fetch(`filters/${f}`); if (!r.ok) throw Error(f + ' is missing'); return r.json() }, [c, i] = window.CONVERTER || await Promise.all([get('converter.json'), get('index.json')])
  return { names: Object.keys(c.params), p: Object.values(c.params), tone: c.tone, hl: c.highlight, sh: c.shadow, scenes: c.scenes, rgb2xyz: c.rgb2xyz, xyz2rgb: c.xyz2rgb, white: c.white, recipes: i.recipes.map(r => ({ mono: r.grey, fam: r.family, feat: r.describe, borrow: r.borrow })) }
})().catch(e => { numbers = null; throw e })
export async function convert(settings, n = 33) {   // -> filter table, red changing fastest
  const E = await load(), base = settings.sim === 'provia' ? null : await table(settings.sim), f = makeRender(E, settings, base), g = borrowed(E, settings), t = new Float32Array(n ** 3 * 3); let i = 0
  for (let b = 0; b < n; b++) for (let v = 0; v < n; v++) for (let r = 0; r < n; r++, i += 3) t.set(g(f(r / (n - 1), v / (n - 1), b / (n - 1))), i)
  return { n, t }
}
// Every setting inside the camera's own limits, whatever a pasted text, a link or an old recipe says
export const GREY = /^(acros|mono|sepia)/
const LIMITS = { hl: [-2, 4, .5], sh: [-2, 4, .5], col: [-4, 4, 1], clarity: [-5, 5, 1], r: [-9, 9, 1], b: [-9, 9, 1], sharp: [-4, 4, 1], nr: [-4, 4, 1], warm: [-18, 18, 1], green: [-18, 18, 1], kelvin: [2500, 10000, 10] }
const CHOICES = { sim: ['provia', ...SIMS.map(x => x[0])], grain: ['off', 'weak-small', 'weak-large', 'strong-small', 'strong-large'], cce: ['off', 'weak', 'strong'], fxb: ['off', 'weak', 'strong'], wb: ['auto', 'daylight', 'shade', 'fluorescent-1', 'fluorescent-2', 'fluorescent-3', 'incandescent', 'kelvin'], dr: ['100', 'auto', '200', '400'] }
export function tidy(s) {
  const o = {}; for (const k in CHOICES) o[k] = CHOICES[k].includes(String(s[k])) ? String(s[k]) : CHOICES[k][0]
  for (const k in LIMITS) { const [a, b, d] = LIMITS[k], v = +s[k]; o[k] = k === 'kelvin' && !v ? 5500 : Number.isFinite(v) ? Math.round(Math.max(a, Math.min(b, v)) / d) * d || 0 : 0 } return o
}
// The filter for a set of settings. from: a camera-tested recipe they started as. What the camera photos taught us about that one is kept for
// small changes and fades out between 3 and 5 changed settings, where tests show the settings alone do better. A different film starts fresh.
const far = (a, b) => a.sim !== b.sim ? 9 : ['hl', 'sh', 'col', 'r', 'b', 'warm', 'green'].reduce((n, k) => n + Math.min(1, Math.abs(a[k] - b[k])), 0) + (a.cce !== b.cce) + (a.fxb !== b.fxb) + (a.wb !== b.wb || a.wb === 'kelvin' && a.kelvin !== b.kelvin), learnt = {}
export async function recipe(settings, from = null, n = 33) {   // -> filter table, and cl: the weights for clarity
  const s = tidy(settings), T = await convert(s, n), plain = v => DATA.clarity.map(w => w * v), k = from ? 1 - smooth(3, 5, far(s, tidy(from.s))) : 0, cl = plain(s.clarity); if (!k) return { ...T, cl: s.clarity ? cl : null }
  const own = plain(from.clarity || 0), add = await (learnt[from.id + n] ??= (async () => { const [A, B] = await Promise.all([convert(tidy(from.s), n), table(from.id)]), o = new Float32Array(A.t.length); let i = 0; for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++, i += 3) tri(B, r / (n - 1), g / (n - 1), b / (n - 1)).forEach((v, c) => { o[i + c] = v - A.t[i + c] }); return o })().catch(e => { delete learnt[from.id + n]; throw e }))
  return { n, t: T.t.map((v, i) => clamp(v + k * add[i])), cl: from.cl || s.clarity ? cl.map((v, i) => v + k * ((from.cl?.[i] || 0) - own[i])) : null }
}
