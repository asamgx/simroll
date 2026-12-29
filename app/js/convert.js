// Recipe text -> camera settings -> filter table. Same maths as pipeline/engine.py.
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
const Q = 6 / 29, LEVEL = { off: 0, weak: .5, strong: 1 }, SET = [-2, -1, 0, 1, 2, 3, 4], mul = (m, a, b, c) => m.map(r => r[0] * a + r[1] * b + r[2] * c)
// A colour from a table that starts at `at` in T, blue changing fastest. Adds it to o, times k
function pick(T, at, n, r, g, b, o, k = 1) {
  const m = n - 1; r = clamp(r) * m; g = clamp(g) * m; b = clamp(b) * m; const i = Math.min(m - 1, r | 0), j = Math.min(m - 1, g | 0), l = Math.min(m - 1, b | 0); r -= i; g -= j; b -= l
  for (let q = 0; q < 8; q++) { const x = q >> 2, y = q >> 1 & 1, z = q & 1, w = k * (x ? r : 1 - r) * (y ? g : 1 - g) * (z ? b : 1 - b), p = at + (((i + x) * n + j + y) * n + l + z) * 3; o[0] += w * T[p]; o[1] += w * T[p + 1]; o[2] += w * T[p + 2] } return o
}
// Light gains (log red, green, blue) of a white balance, compared with daylight
function lightGain(E, S) {
  if (S.wb.startsWith('auto')) return [0, 0, 0]
  const at = k => [0, 1, 2].map(c => interp(Math.log(k), E.kelvin[0].map(Math.log), E.kelvin[1].map(v => v[c]))), g = S.wb === 'kelvin' ? at(S.kelvin) : E.presets[S.wb] || at(E.fluorescent[S.wb])
  return g.map((v, c) => v - E.presets.daylight[c])
}
// E: engine numbers, S: settings, base: film simulation table (null for Provia). Same steps as render() in pipeline/engine.py
function makeRender(E, S, base) {
  const P = E.params, W = E.white, M = E.rgb2xyz, mono = /^(acros|mono)/.test(S.sim), [n1, n2, n3] = E.sizes, curve = (T, s) => T[1].map(r => interp(s, SET, r)), lum = l => (M[1][0] * l[0] + M[1][1] * l[1] + M[1][2] * l[2]) / W[1]
  // How this film reacts to the settings, and the light gains of the white balance: a smooth curve plus what every single click does
  const R = E.react[E.films.indexOf(S.sim)], hl = S.hl * R[0], sh = S.sh * R[1], col = S.col * R[2], level = [LEVEL[S.cce], LEVEL[S.fxb]], cce = level[0] * R[3], fxb = level[1] * R[4], lg = mono ? [0, 0, 0] : lightGain(E, S)
  const shift = (k, i, v) => { const u = Math.abs(v) / 9, c = E.click[i + (v < 0)], a = Math.min(8, u * 9 | 0), w = u * 9 - a; return [0, 1, 2].map(q => (q === i ? Math.sign(v) * P[k + (v > 0 ? '+' : '-')] * u * (P.curve + (1 - P.curve) * u) : 0) + (a ? c[a - 1][q] : 0) * (1 - w) + c[a][q] * w) }
  const red = shift('r', 0, S.r), blue = shift('b', 2, S.b), gain = lg.map((v, c) => Math.exp(v + R[5] * red[c] + R[6] * blue[c]))
  const G = [0, 1, 2].map(i => [0, 1, 2].map(j => E.unsensor[i].reduce((a, v, k) => a + v * gain[k] * E.sensor[k][j], 0))), tk = Math.max(1 + P.cl_tone * S.clarity, .1), H = curve(E.highlight, hl * tk), Z = curve(E.shadow, sh * tk)
  const fromL = L => { const f = (Math.max(0, Math.min(100, L)) + 16) / 116; return f > Q ? f ** 3 : 3 * Q * Q * (f - 4 / 29) }, toF = v => v > Q ** 3 ? Math.cbrt(v) : v / (3 * Q * Q) + 4 / 29, provia = l => pick(E.T, E.at[1], n2, ...l.map(v => enc(v) / E.reach), [0, 0, 0])
  const lab = l => { const [x, y, z] = mul(M, ...l).map((v, i) => toF(v / W[i])); return [116 * y - 16, 500 * (x - y), 200 * (y - z)] }, unlab = (L, a, b) => { const y = (L + 16) / 116; return mul(E.xyz2rgb, ...[y + a / 500, y, y - b / 200].map((v, i) => (v > Q ? v ** 3 : 3 * Q * Q * (v - 4 / 29)) * W[i])).map(v => enc(clamp(v))) }
  const film = E.at[2] + E.films.indexOf(S.sim) * n3 ** 3 * 3, size = n3 ** 3 * 3, learned = new Float32Array(size), pair = (v, d) => [Math.max(v, 0) / d, Math.max(-v, 0) / d]
  ;[...pair(S.hl, 2), ...pair(S.sh, 2), ...pair(S.col, 3), ...pair(S.clarity, 3), ...pair(S.r, 4), ...pair(S.b, 4), ...level].forEach((v, k) => { if (v) for (let i = 0, a = E.at[3] + (14 * mono + k) * size; i < size; i++) learned[i] += v * E.T[a + i] })
  const add = e => { const o = pick(learned, 0, n3, ...e, [0, 0, 0]); if (mono) o.fill((o[0] + o[1] + o[2]) / 3); return e.map((v, c) => clamp(v + o[c])) }
  const tone = e => { const l = e.map(dec), L0 = 116 * toF(lum(l)) - 16; let L = L0 + interp(L0, E.highlight[0], H); L += interp(L, E.shadow[0], Z); const lift = fromL(L) / Math.max(fromL(L0), 1e-6); return l.map(v => enc(clamp(v * lift))) }
  return (x, light, still) => {   // Provia colour, its light, and that light through Provia
    const moved = mul(G, ...light).map(v => Math.max(v, 1e-7)), now = provia(moved); let e = x.map((v, c) => clamp(v + now[c] - still[c]))
    if (!mono && (cce || fxb)) {
      const [L, a, b] = lab(e.map(dec)), h = (Math.atan2(b, a + 1e-4) * 180 / Math.PI + 360) % 360, pure = Math.max(1e-3, Math.min(1, 1 - Math.min(...moved) / Math.max(...moved, 1e-6))), blue = smooth(195, 235, h) * (1 - smooth(300, 330, h))
      const k = Math.exp(-cce * P.cce * pure ** P.cce_pow * (1 - blue) * (1 - smooth(55, 99, L)) - fxb * P.fxb * pure ** P.fxb_pow * blue), dark = provia(moved.map(v => v * k)); e = e.map((v, c) => clamp(v + dark[c] - now[c]))
    }
    if (!mono) e = tone(e)
    { const o = pick(E.T, film, n3, ...e, [0, 0, 0]); if (mono) o.fill((o[0] + o[1] + o[2]) / 3); e = (base ? tri(base, ...e) : e).map((v, c) => clamp(v + o[c])) }
    if (mono) e = tone(e)   // in black and white, highlight and shadow come after the film look
    let [L, a, b] = lab(e.map(dec))
    if (!mono) { const C = Math.sqrt(a * a + b * b + 1e-4), h = Math.atan2(b, a + 1e-4), k = (1 + P.col * col + P.col2 * col * Math.abs(col)) * (1 + P.cl_sat * S.clarity) * (1 + cce * (P.cce_sat + P.cce_sat_cos * Math.cos(h) + P.cce_sat_sin * Math.sin(h) + P.cce_sat_light * (L - 50) / 50) * smooth(3, 30, C)); a *= k; b *= k }
    L += S.clarity * (P.cl_hi * interp(L, [50, 75, 100], [0, 1, 0]) + P.cl_lo * interp(L, [0, 25, 50], [0, 1, 0]))
    e = add(unlab(L, a, b))
    if (mono && (S.warm || S.green)) { [L, a, b] = lab(e.map(dec)); const w = interp(L, ...E.tintShape), t = i => w * (E.tint.warm[i] * S.warm + E.tint.green[i] * S.green); e = unlab(L, a + t(0), b + t(1)) }
    return e
  }
}

let numbers
const load = () => numbers ??= (async () => {
  const get = async f => { const r = await fetch(`filters/${f}`); if (!r.ok) throw Error(f + ' is missing'); return r }, E = window.CONVERTER || await (await get('engine.json')).json()
  const packed = window.BINS ? new Blob([Uint8Array.from(atob(BINS.engine), c => c.charCodeAt(0))]) : new Blob([await (await get('engine.bin')).arrayBuffer()])
  const u = new Uint16Array(await new Response(packed.stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), [a, b, c] = E.sizes.map(n => n ** 3 * 3), at = [0, a, a + b, a + b + E.films.length * c]
  return { ...E, at, T: Float32Array.from(u, (v, i) => i < a ? v / 65535 * 2 : i < a + b ? v / 65535 : v / 65535 - .5), grids: {} }
})().catch(e => { numbers = null; throw e })
// What stays the same for every recipe: the light behind each Provia colour
const grid = (E, n) => E.grids[n] ??= (() => { const o = []; for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) { const x = [r / (n - 1), g / (n - 1), b / (n - 1)], l = pick(E.T, 0, E.sizes[0], ...x, [0, 0, 0]).map(dec); o.push([x, l, pick(E.T, E.at[1], E.sizes[1], ...l.map(v => enc(v) / E.reach), [0, 0, 0])]) } return o })()
export async function convert(settings, n = 33) {   // -> filter table, red changing fastest
  const E = await load(), base = settings.sim === 'provia' ? null : await table(settings.sim), f = makeRender(E, settings, base), t = new Float32Array(n ** 3 * 3); grid(E, n).forEach((v, i) => t.set(f(...v), i * 3))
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
// The camera-tested recipe with these very settings, however they got here: pasted, typed in, shared or saved earlier
export const known = settings => { const s = tidy(settings); return DATA.looks.find(l => l.match && !l.film && !far(s, tidy(l.s)) && s.clarity === tidy(l.s).clarity) }
export async function recipe(settings, from = null, n = 33) {   // -> filter table, and cl: the weights for clarity
  from = known(settings) || from
  const s = tidy(settings), T = await convert(s, n), plain = v => DATA.clarity.map(w => w * v), k = from ? 1 - smooth(3, 5, far(s, tidy(from.s))) : 0, cl = plain(s.clarity); if (!k) return { ...T, cl: s.clarity ? cl : null }
  const own = plain(from.clarity || 0), add = await (learnt[from.id + n] ??= (async () => { const [A, B] = await Promise.all([convert(tidy(from.s), n), table(from.id)]), o = new Float32Array(A.t.length); let i = 0; for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++, i += 3) tri(B, r / (n - 1), g / (n - 1), b / (n - 1)).forEach((v, c) => { o[i + c] = v - A.t[i + c] }); return o })().catch(e => { delete learnt[from.id + n]; throw e }))
  return { n, t: T.t.map((v, i) => clamp(v + k * add[i])), cl: from.cl || s.clarity ? cl.map((v, i) => v + k * ((from.cl?.[i] || 0) - own[i])) : null }
}
