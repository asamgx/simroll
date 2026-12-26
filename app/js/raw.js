// Opens a RAW file in the browser: LibRaw reads it, then `develop` turns the sensor light into a Provia photo,
// the starting point every filter expects. Browser version of the research develop.py.
export const RAW = /\.(dng|raf|cr2|cr3|nef|nrw|arw|orf|rw2|pef|srw|3fr|iiq)$/i
const libraw = () => new Worker(window.RAWFILES?.worker || 'raw/worker.js', { type: window.RAWFILES ? 'classic' : 'module' })

function develop() {   // runs as its own worker, so it can't use anything from outside
  const XYZ = [[.4124564, .3575761, .1804375], [.2126729, .7151522, .0721750], [.0193339, .1191920, .9503041]], P3 = [[.4865709, .2656677, .1982173], [.2289746, .6917385, .0792869], [0, .0451134, 1.0439444]]
  const BFD = [[.8951, .2664, -.1614], [-.7502, 1.7135, .0367], [.0389, -.0685, 1.0296]], D50 = [.96422, 1, .82521], D65 = [.95047, 1, 1.08883], EYE = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
  const mul = (a, b) => a.map(r => b[0].map((_, j) => r.reduce((s, v, k) => s + v * b[k][j], 0))), app = (m, v) => m.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]), diag = v => EYE.map((r, i) => r.map(x => x * v[i]))
  const inv = m => { const [[a, b, c], [d, e, f], [g, h, i]] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C; return [[A, c * h - b * i, b * f - c * e], [B, a * i - c * g, c * d - a * f], [C, b * g - a * h, a * e - b * d]].map(r => r.map(v => v / D)) }
  const even = m => m.map(r => { const s = r[0] + r[1] + r[2]; return r.map(v => v / s) }), adapt = (from, to) => { const f = app(BFD, from), t = app(BFD, to); return mul(inv(BFD), mul(diag(t.map((v, i) => v / f[i])), BFD)) }
  const KELVIN = { 1: 5500, 2: 4150, 3: 2856, 4: 5500, 9: 5500, 10: 6500, 11: 7500, 12: 6430, 13: 5000, 14: 4150, 15: 3450, 17: 2856, 18: 4874, 19: 6774, 20: 5503, 21: 6504, 22: 7504, 23: 5003, 24: 3200 }
  function matrix(c) {   // white-balanced camera colour to linear sRGB, following the DNG specification
    const sq = m => { const s = m?.slice(0, 3).map(r => r.slice(0, 3)); return s?.flat().some(v => v) ? s : null }, [a, b] = c.dng_color, nz = c.dng_levels.asshotneutral.slice(0, 3), CM = [sq(a.colormatrix), sq(b.colormatrix)]
    if ((CM[0] || CM[1]) && nz.every(v => v > 0)) {
      const T = [KELVIN[a.illuminant] || 6504, KELVIN[b.illuminant] || 6504], AB = diag(c.dng_levels.analogbalance.map(v => v || 1)), CC = [sq(a.calibration), sq(b.calibration)], FM = [sq(a.forwardmatrix), sq(b.forwardmatrix)]
      const mix = ([p, q], k) => { if (!p || !q || T[0] === T[1]) return p || q; const w = Math.max(0, Math.min(1, (1 / k - 1 / T[1]) / (1 / T[0] - 1 / T[1]))); return p.map((r, i) => r.map((v, j) => v * w + q[i][j] * (1 - w))) }
      let k = 5000, w, cc; for (let i = 0; i < 30; i++) { cc = mix(CC, k) || EYE; w = app(inv(mul(mul(AB, cc), mix(CM, k))), nz); const s = w[0] + w[1] + w[2], x = w[0] / s, y = w[1] / s, n = (x - .332) / (.1858 - y); k = .5 * k + .5 * Math.max(2000, Math.min(15000, 449 * n ** 3 + 3525 * n ** 2 + 6823.3 * n + 5520.33)) }
      const F = mix(FM, k), I = inv(mul(AB, cc)); let X
      if (F) X = mul(F, mul(diag(app(I, nz).map(v => 1 / v)), mul(I, diag(nz)))); else X = mul(adapt(w.map(v => v / w[1]), D50), mul(inv(mul(mul(AB, cc), mix(CM, k))), diag(nz)))
      return even(mul(inv(XYZ), mul(adapt(D50, D65), X)))
    }
    const m = sq(c.cam_xyz); return m ? inv(even(mul(m, XYZ))) : EYE
  }
  function opcodes(buf) {   // lens corrections phones store in a DNG: { 51009: [[id, view]], 51022: … }
    const v = new DataView(buf), out = { 51009: [], 51022: [] }, le = v.getUint16(0) === 0x4949; if (!le && v.getUint16(0) !== 0x4d4d || v.getUint16(2, le) !== 42) return out
    const u16 = p => v.getUint16(p, le), u32 = p => v.getUint32(p, le), SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 7: 1, 13: 4 }, dirs = [], read = o => { const d = {}, n = u16(o); for (let i = 0; i < n; i++) { const p = o + 2 + i * 12, t = u16(p + 2), c = u32(p + 4), s = (SIZE[t] || 8) * c; d[u16(p)] = { t, c, s, at: s > 4 ? u32(p + 8) : p + 8 } } dirs.push(d); return d }
    const num = e => e && (e.t === 3 ? u16(e.at) : u32(e.at)), first = read(u32(4)); if (first[330]) for (let i = 0; i < first[330].c; i++) read(u32(first[330].at + i * 4))
    const raws = dirs.filter(d => [32803, 34892].includes(num(d[262]))), d = raws.find(d => !num(d[254])) || raws[0], cfa = d?.[33422]; if (cfa) out.cfa = [0, 1, 2, 3].map(i => v.getUint8(cfa.at + i))
    for (const t of [51009, 51022]) { const e = d?.[t]; if (!e) continue; let p = e.at + 4; for (let n = v.getUint32(e.at); n--;) { const size = v.getUint32(p + 12); out[t].push([v.getUint32(p), new DataView(buf, p + 16, size)]); p += 16 + size } } return out
  }
  function gain(a, W, H, maps, cfa) {   // lens shading: one small map per colour of the sensor's 2×2 pattern
    const per = [[], [], []]; for (const m of maps) maps.length === 4 && cfa ? per[cfa[(m.getUint32(0) & 1) * 2 + (m.getUint32(4) & 1)]].push(m) : per.forEach(p => p.push(m))
    per.forEach((ms, c) => { if (!ms.length) return; const f = m => [m.getUint32(32), m.getUint32(36), m.getFloat64(40), m.getFloat64(48), m.getFloat64(56), m.getFloat64(64), m.getUint32(72)], [mv, mh, sv, sh, ov, oh, mp] = f(ms[0]), g = new Float32Array(mv * mh); for (const m of ms) for (let i = 0; i < g.length; i++) g[i] += m.getFloat32(76 + 4 * i * mp) / ms.length
      const ax = (q, n, s, o, m) => m > 1 ? Math.max(0, Math.min(m - 1, ((q + .5) / n - o) / s)) : 0, X = Float32Array.from({ length: W }, (_, x) => ax(x, W, sh, oh, mh)), row = new Float32Array(mh)
      for (let y = 0; y < H; y++) { const q = ax(y, H, sv, ov, mv), j = Math.min(q | 0, Math.max(mv - 2, 0)), t = q - j, j1 = Math.min(j + 1, mv - 1); for (let i = 0; i < mh; i++) row[i] = g[j * mh + i] * (1 - t) + g[j1 * mh + i] * t; for (let x = 0, p = y * W * 3 + c; x < W; x++, p += 3) { const i = Math.min(X[x] | 0, Math.max(mh - 2, 0)), u = X[x] - i; a[p] = Math.min(65535, a[p] * (row[i] * (1 - u) + row[Math.min(i + 1, mh - 1)] * u)) } } })
  }
  const centre = (W, H, cx, cy) => { cx *= W - 1; cy *= H - 1; return [cx, cy, Math.hypot(Math.max(cx, W - 1 - cx), Math.max(cy, H - 1 - cy))] }
  function warp(a, W, H, d) {
    const n = d.getUint32(0), f = i => d.getFloat64(4 + i * 8), [cx, cy, m] = centre(W, H, f(6 * n), f(6 * n + 1)), o = new Uint16Array(a.length)
    for (let c = 0; c < 3; c++) { const k = Array.from({ length: 6 }, (_, i) => f((n === 3 ? c : 0) * 6 + i)); for (let y = 0; y < H; y++) { const dy = (y - cy) / m; for (let x = 0; x < W; x++) { const dx = (x - cx) / m, r = dx * dx + dy * dy, s = k[0] + r * (k[1] + r * (k[2] + r * k[3])); let u = cx + m * (s * dx + k[4] * 2 * dx * dy + k[5] * (r + 2 * dx * dx)), v = cy + m * (s * dy + k[5] * 2 * dx * dy + k[4] * (r + 2 * dy * dy)); u = u < 0 ? 0 : u > W - 1 ? W - 1 : u; v = v < 0 ? 0 : v > H - 1 ? H - 1 : v; const i = Math.min(u | 0, W - 2), j = Math.min(v | 0, H - 2), p = u - i, q = v - j, b = (j * W + i) * 3 + c, e = b + W * 3; o[(y * W + x) * 3 + c] = (a[b] * (1 - p) + a[b + 3] * p) * (1 - q) + (a[e] * (1 - p) + a[e + 3] * p) * q + .5 } } } return o
  }
  function vignette(a, W, H, d) { const k = [0, 8, 16, 24, 32, 40, 48].map(i => d.getFloat64(i)), [cx, cy, m] = centre(W, H, k[5], k[6]); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const r = ((x - cx) ** 2 + (y - cy) ** 2) / m / m, g = 1 + r * (k[0] + r * (k[1] + r * (k[2] + r * (k[3] + r * k[4])))), p = (y * W + x) * 3; for (let c = 0; c < 3; c++) a[p + c] = Math.min(65535, a[p + c] * g) } }
  const ENC = Float32Array.from({ length: 65537 }, (_, i) => { const v = i / 65536; return v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055 }), DEC = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 })
  function painter(M, ev, T) {   // sensor light -> 8-bit Provia; when brightened, highlights roll off instead of clipping
    const g = Math.exp(.072) * 2 ** ev, m = mul(mul(inv(P3), XYZ), M).flat().map(v => v * g / 65535), n = Math.round(Math.cbrt(T.length / 3)), k = .35, U = (g - k) / (1 - k), N = n - 1, sr = n * n * 3, sg = n * 3
    return (a, p, o, q) => {
      let r = Math.max(0, m[0] * a[p] + m[1] * a[p + 1] + m[2] * a[p + 2]), G = Math.max(0, m[3] * a[p] + m[4] * a[p + 1] + m[5] * a[p + 2]), b = Math.max(0, m[6] * a[p] + m[7] * a[p + 1] + m[8] * a[p + 2])
      if (g > 1.1) { const h = Math.max(r, G, b); if (h > k) { const u = (h - k) / (1 - k), s = (k + (1 - k) * u * (1 + u / U ** 2) / (1 + u)) / h; r *= s; G *= s; b *= s } }
      const e = v => { v = Math.min(v, 1) * 65536; const i = v | 0; return (i > 65535 ? 1 : ENC[i] + (ENC[i + 1] - ENC[i]) * (v - i)) * N }; r = e(r); G = e(G); b = e(b); const i = Math.min(r | 0, N - 1), j = Math.min(G | 0, N - 1), l = Math.min(b | 0, N - 1), x = r - i, y = G - j, z = b - l, B = i * sr + j * sg + l * 3
      for (let c = 0; c < 3; c++) { const t = B + c, f = t => T[t] * (1 - z) + T[t + 3] * z; o[q + c] = ((f(t) * (1 - y) + f(t + sg) * y) * (1 - x) + (f(t + sr) * (1 - y) + f(t + sr + sg) * y) * x) / 257 + .5 }
    }
  }
  function light(d, w, h, s) { let t = 0, n = 0; for (let y = h >> 2; y < h - (h >> 2); y++) for (let x = w >> 2; x < w - (w >> 2); x++, n++) { const p = (y * w + x) * s; t += Math.cbrt(.2126 * DEC[d[p]] + .7152 * DEC[d[p + 1]] + .0722 * DEC[d[p + 2]]) } return t / n }
  onmessage = async ({ data: { img, W, H, crop, colour, flip, buf, thumb, table: T, ev } }) => {
    try {
      let a = img; const O = opcodes(buf), maps = O[51009].filter(o => o[0] === 9).map(o => o[1]); L = Uint16Array.from({ length: 65536 }, (_, i) => { const v = i / 65535; return Math.round(65535 * (v < .0812428583 ? v / 4.5 : ((v + .0992968268) / 1.0992968268) ** (1 / .45))) })
      for (let i = 0; i < a.length; i++) a[i] = L[a[i]]   // LibRaw always applies the BT.709 curve here, so undo it
      if (maps.length) gain(a, W, H, maps, O.cfa)
      for (const [id, d] of O[51022]) if (id === 1) a = warp(a, W, H, d); else if (id === 3) vignette(a, W, H, d)
      if (crop) { const [x, y, w, h] = crop, o = new Uint16Array(w * h * 3); for (let j = 0; j < h; j++) { const s = ((y + j) * W + x) * 3; o.set(a.subarray(s, s + w * 3), j * w * 3) } a = o; W = w; H = h }
      const M = matrix(colour)
      if (ev == null) { ev = 0; if (thumb) try { const b = await createImageBitmap(new Blob([thumb], { type: 'image/jpeg' })), z = 250 / Math.max(b.width, b.height), w = Math.round(b.width * z), h = Math.round(b.height * z), c = new OffscreenCanvas(w, h).getContext('2d'); c.drawImage(b, 0, 0, w, h); const goal = light(c.getImageData(0, 0, w, h).data, w, h, 4), k = Math.max(1, Math.min(W, H) / 250 | 0), sw = Math.ceil(W / k), sh = Math.ceil(H / k), s = new Uint8ClampedArray(sw * sh * 3); let lo = -2, hi = 4
        for (let i = 0; i < 9; i++) { const e = (lo + hi) / 2, f = painter(M, e, T); for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) f(a, (y * k * W + x * k) * 3, s, (y * sw + x) * 3); if (light(s, sw, sh, 3) < goal) lo = e; else hi = e } ev = Math.round((lo + hi) * 50) / 100 } catch { ev = 0 } }
      const f = painter(M, ev, T), turn = flip === 5 || flip === 6, w = turn ? H : W, h = turn ? W : H, o = new Uint8ClampedArray(w * h * 4).fill(255)
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = flip === 3 ? (H - 1 - y) * W + W - 1 - x : flip === 6 ? x * w + H - 1 - y : flip === 5 ? (W - 1 - x) * w + y : y * W + x; f(a, (y * W + x) * 3, o, q * 4) }
      postMessage({ data: o, w, h, ev }, [o.buffer])
    } catch (e) { postMessage({ error: e.message }) }
  }
}

let provia
export async function openRaw(file, ev = null, step = () => {}) {   // -> { bitmap, w, h, ev, small }. step(how far, 0..1) is called along the way
  provia ??= (async () => { const r = window.BINS ? new Response(new Blob([Uint8Array.from(atob(BINS['raw-provia']), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate'))) : await fetch('filters/raw-provia.bin'); return new Uint16Array(await r.arrayBuffer()) })().catch(e => { provia = null; throw e })
  const w = libraw(), dead = new Promise((_, no) => { w.onerror = () => no(Error('RAW reader stopped')) }); dead.catch(() => {}); let id = 0; const call = (fn, ...args) => Promise.race([dead, new Promise((ok, no) => { const i = id++, h = e => { if (e.data.id !== i) return; w.removeEventListener('message', h); e.data.error ? no(Error(e.data.error)) : ok(e.data.out) }; w.addEventListener('message', h); w.postMessage({ id: i, fn, args }) })])
  try {
    const buf = await file.arrayBuffer(); step(.15); const set = { outputBps: 16, noAutoBright: true, useCameraWb: true, outputColor: 0, userFlip: 0 }, start = more => call('open', new Uint8Array(buf.slice(0)), { ...set, ...more })
    const fuji = /\.raf$/i.test(file.name) ? { userQual: 2 } : {}; await start(fuji); step(.4); const m = await call('metadata', true), small = m.raw_width * m.raw_height > 30e6 && matchMedia('(pointer:coarse)').matches; if (small) await start({ halfSize: true })   // phones run out of memory on very large RAWs
    const thumb = await call('thumbnailData').then(t => t?.format === 'jpeg' ? t.data : null, () => null), i = await call('imageData'); if (i.colors !== 3 || i.bits !== 16) throw Error('Unsupported RAW'); step(.65)
    const c = m.color_data, colour = { dng_color: c.dng_color, dng_levels: c.dng_levels, cam_xyz: c.cam_xyz }, q = m.raw_inset_crops?.[0], z = small ? 2 : 1, box = q && q.cwidth && q.cheight && q.cleft < 65000 ? [q.cleft, q.ctop, q.cwidth, q.cheight].map(v => v / z | 0) : null, crop = box && box[0] + box[2] <= i.width && box[1] + box[3] <= i.height ? box : null, d = new Worker(URL.createObjectURL(new Blob([`(${develop})()`], { type: 'text/javascript' })))
    const r = await new Promise(async (ok, no) => { d.onmessage = e => e.data.error ? no(Error(e.data.error)) : ok(e.data); d.onerror = e => no(Error(e.message)); d.postMessage({ img: i.data, W: i.width, H: i.height, crop, colour, flip: m.flip, buf, thumb, table: await provia, ev }, [i.data.buffer, buf]) }).finally(() => d.terminate())
    return { bitmap: await createImageBitmap(new ImageData(r.data, r.w, r.h)), w: r.w, h: r.h, ev: r.ev, small }
  } finally { w.terminate() }
}
