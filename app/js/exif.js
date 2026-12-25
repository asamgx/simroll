// Carries the date, camera and (if wanted) location from the original photo into the saved JPEG.
const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 }
const MAIN = [271, 272, 306, 315, 33432], SKIP = [37500, 37510, 40960, 40965]   // skip maker notes and comments: they are private formats
const IN_EXIF = t => t >= 33434 && t <= 33437 || t >= 34850 && t <= 34866 || t >= 36864 && t <= 42240

export async function readInfo(file) {   // JPEG, HEIC and most RAW files -> { le, main, exif, gps } or null
  const buf = await file.arrayBuffer(), b = new Uint8Array(buf), v = new DataView(buf), tiff = p => { const s = p + 4 <= b.length ? v.getUint32(p) : 0; return s === 0x49492a00 || s === 0x4d4d002a }
  let at = tiff(0) ? 0 : -1; for (let i = 0; at < 0 && i < b.length - 14; i++) if (b[i] === 69 && b[i + 1] === 120 && b[i + 2] === 105 && b[i + 3] === 102 && !b[i + 4] && !b[i + 5] && tiff(i + 6)) at = i + 6
  if (at < 0) return null
  const le = b[at] === 73, u16 = p => v.getUint16(p, le), u32 = p => v.getUint32(p, le)
  const read = o => { const d = new Map; if (!o || at + o + 2 > b.length) return d; for (let n = u16(at + o), i = 0; i < n; i++) { const p = at + o + 2 + i * 12; if (p + 12 > b.length) break; const type = u16(p + 2), count = u32(p + 4), size = (SIZE[type] || 0) * count, q = size > 4 ? at + u32(p + 8) : p + 8; if (size && size <= 4000 && q + size <= b.length) d.set(u16(p), { type, count, data: b.slice(q, q + size) }) } return d }
  const one = e => { const d = new DataView(e.data.buffer); return e.type === 3 ? d.getUint16(0, le) : d.getUint32(0, le) }
  const first = read(u32(at + 4)), sub = t => first.has(t) ? read(one(first.get(t))) : new Map, exif = sub(34665), gps = sub(34853)
  for (const [t, e] of first) if (IN_EXIF(t) && t !== 34853 && t !== 34665 && !exif.has(t)) exif.set(t, e)
  for (const t of [...exif.keys()]) if (!IN_EXIF(t) || SKIP.includes(t)) exif.delete(t)
  const place = [2, 4].some(t => gps.has(t) && gps.get(t).data.some(Boolean))
  return { le, main: new Map([...first].filter(([t]) => MAIN.includes(t))), exif, gps: place ? gps : null }
}

export function writeInfo({ le, main, exif, gps }, { width, height, location }) {   // -> the EXIF part of a JPEG
  const num = (type, x) => { const d = new DataView(new ArrayBuffer(SIZE[type])); type === 3 ? d.setUint16(0, x, le) : d.setUint32(0, x, le); return { type, count: 1, data: new Uint8Array(d.buffer) } }
  main = new Map(main).set(274, num(3, 1)); exif = new Map(exif).set(40961, num(3, 1)).set(40962, num(4, width)).set(40963, num(4, height)); main.set(34665, num(4, 0)); if (gps && location) main.set(34853, num(4, 0))
  const dirs = [main, exif, ...(gps && location ? [gps] : [])], room = d => 6 + d.size * 12 + [...d.values()].reduce((a, e) => a + (e.data.length > 4 ? e.data.length + e.data.length % 2 : 0), 0), at = []; let p = 8; for (const d of dirs) { at.push(p); p += room(d) }
  main.set(34665, num(4, at[1])); if (dirs[2]) main.set(34853, num(4, at[2]))
  if (p + 8 > 65535) return null
  const o = new Uint8Array(p + 10), v = new DataView(o.buffer), B = 10; v.setUint16(0, 0xffe1); v.setUint16(2, p + 8); o.set([69, 120, 105, 102, 0, 0], 4); o.set(le ? [73, 73, 42, 0] : [77, 77, 0, 42], B); v.setUint32(B + 4, 8, le)
  dirs.forEach((d, k) => { let q = B + at[k], x = q + 6 + d.size * 12; v.setUint16(q, d.size, le); q += 2; for (const [t, e] of [...d].sort((a, b) => a[0] - b[0])) { v.setUint16(q, t, le); v.setUint16(q + 2, e.type, le); v.setUint32(q + 4, e.count, le); if (e.data.length > 4) { v.setUint32(q + 8, x - B, le); o.set(e.data, x); x += e.data.length + e.data.length % 2 } else o.set(e.data, q + 8); q += 12 } })
  return o
}
export const withInfo = (jpeg, part, name) => new File(part ? [jpeg.slice(0, 2), part, jpeg.slice(2)] : [jpeg], name, { type: 'image/jpeg' })
