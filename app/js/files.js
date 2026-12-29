// Turns a filter table into files for Lightroom and Snapseed.
export function tri({ n, t }, r, g, b) {   // red changes fastest
  const at = v => { v = Math.max(0, Math.min(1, v)) * (n - 1); const i = Math.min(n - 2, v | 0); return [i, v - i] }, [i, x] = at(r), [j, y] = at(g), [k, z] = at(b), o = [0, 0, 0]
  for (let q = 0; q < 8; q++) { const a = q & 1, c = q >> 1 & 1, d = q >> 2, w = (a ? x : 1 - x) * (c ? y : 1 - y) * (d ? z : 1 - z), p = (((k + d) * n + j + c) * n + i + a) * 3; o[0] += w * t[p]; o[1] += w * t[p + 1]; o[2] += w * t[p + 2] } return o
}
const each = (n, f) => { const t = new Float32Array(n ** 3 * 3); let i = 0; for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++, i += 3) t.set(f(r / (n - 1), g / (n - 1), b / (n - 1)), i); return { n, t } }
const grow = (T, n = 33) => T.n === n ? T : each(n, (...c) => tri(T, ...c)), got = {}
export const table = id => got[id] ??= (async () => {
  if (id === 'provia') return each(2, (...c) => c)   // the starting point: changes nothing
  let r; if (window.BINS) r = new Response(new Blob([Uint8Array.from(atob(BINS[id]), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate'))); else { r = await fetch(`filters/${id}.bin`); if (!r.ok) throw Error('Filter not found: ' + id) }
  const u = new Uint16Array(await r.arrayBuffer()), n = Math.round(Math.cbrt(u.length / 3)), t = new Float32Array(u.length)
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) for (let k = 0; k < 3; k++) t[((c * n + b) * n + a) * 3 + k] = u[((a * n + b) * n + c) * 3 + k] / 65535
  return { n, t }
})().catch(e => { delete got[id]; throw e })
export const put = (id, T) => { got[id] = Promise.resolve(T) }   // filters made from a pasted recipe
export const cubeText = ({ n, t }, name) => { const o = [`TITLE "${name.replace(/"/g, '')}"`, `LUT_3D_SIZE ${n}`]; for (let i = 0; i < t.length; i += 3) o.push(`${t[i].toFixed(6)} ${t[i + 1].toFixed(6)} ${t[i + 2].toFixed(6)}`); return o.join('\n') + '\n' }
function md5(b) {
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0), R = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21], n = b.length, m = new Uint8Array((n + 72 >> 6) << 6), V = new DataView(m.buffer); m.set(b); m[n] = 128; V.setUint32(m.length - 8, n * 8, true); V.setUint32(m.length - 4, n / 2 ** 29 | 0, true)
  let h = [0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476]
  for (let o = 0; o < m.length; o += 64) { let [A, B, C, D] = h; for (let i = 0; i < 64; i++) { const t = i >> 4, F = [B & C | ~B & D, D & B | ~D & C, B ^ C ^ D, C ^ (B | ~D)][t], g = [i, 5 * i + 1, 3 * i + 5, 7 * i][t] & 15, x = A + F + K[i] + V.getInt32(o + g * 4, true) | 0, r = R[t * 4 + (i & 3)]; A = D; D = C; C = B; B = B + (x << r | x >>> 32 - r) | 0 } h = [h[0] + A | 0, h[1] + B | 0, h[2] + C | 0, h[3] + D | 0] }
  const o = new DataView(new ArrayBuffer(16)); h.forEach((v, i) => o.setInt32(i * 4, v, true)); return [...new Uint8Array(o.buffer)].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase()
}
const ABC = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?`'|()[]{}@%$#"   // Adobe DNG SDK's base-85 alphabet
function b85(b) { const o = []; for (let i = 0; i < b.length; i += 4) { const n = Math.min(4, b.length - i); let v = 0; for (let k = n - 1; k >= 0; k--) v = v * 256 + b[i + k]; for (let k = 0; k <= n; k++) { o.push(ABC[v % 85]); v = Math.floor(v / 85) } } return o.join('') }
// Lightroom slider values [amount, size] that give the camera's grain strength, measured on three grain exports from Lightroom on a phone.
// Lightroom's grain is a little finer than the camera's at these sizes. The camera's weak grain is stronger in black and white.
const LRGRAIN = { 'weak-small': [10, 20], 'weak-large': [19, 32], 'strong-small': [26, 20], 'strong-large': [37, 32] }, LRGRAIN_BW = { ...LRGRAIN, 'weak-small': [19, 20], 'weak-large': [22, 32] }
// Lightroom's clarity works differently and changes more of the photo. These values leave the smallest difference from the camera's.
const lrClarity = v => Math.round(v * (v > 0 ? 2 : 4))
export async function xmpText(T, name, { grain = 'off', clarity = 0, bw = false, group = 'Fuji recipes', kind = 'preset', tableIn = 'top' } = {}) {
  const n = 32, b = new Uint8Array(16 + n ** 3 * 6 + 28), V = new DataView(b.buffer), id = i => Math.floor((i * 65535 + (n >> 1)) / (n - 1)); [1, 1, 3, n].forEach((v, i) => V.setUint32(i * 4, v, true)); let p = 16
  for (let r = 0; r < n; r++) for (let g = 0; g < n; g++) for (let u = 0; u < n; u++) tri(T, r / (n - 1), g / (n - 1), u / (n - 1)).forEach((v, c) => { V.setUint16(p, Math.round(Math.max(0, Math.min(1, v)) * 65535) - id([r, g, u][c]) & 65535, true); p += 2 })
  ;[0, 1, 0].forEach(v => { V.setUint32(p, v, true); p += 4 }); V.setFloat64(p, 0, true); V.setFloat64(p + 8, 2, true)   // sRGB in and out, amount 0-200%
  const z = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()), pack = new Uint8Array(z.length + 4); new DataView(pack.buffer).setUint32(0, b.length, true); pack.set(z, 4)
  const h = md5(b), enc = new TextEncoder(), uid = t => md5(enc.encode('simroll1' + t + h))   // new ids whenever the layout changes, or Lightroom skips the file as a duplicate
  const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'), sign = v => (v > 0 ? '+' : '') + v, [ga, gs] = (bw ? LRGRAIN_BW : LRGRAIN)[grain] || [0, 25]
  const attrs = (o, pad) => Object.entries(o).map(([k, v]) => `\n${pad}crs:${k}="${v}"`).join(''), alt = (t, v, p) => `\n${p}<crs:${t}>\n${p} <rdf:Alt>\n${p}  <rdf:li xml:lang="x-default"${v ? `>${esc(v)}</rdf:li>` : '/>'}\n${p} </rdf:Alt>\n${p}</crs:${t}>`
  // Same fields and order as files saved by Lightroom, which keep the table at the top and only refer to it inside the look.
  // Lightroom said it imported earlier layouts but never showed them.
  const top = (type, id, more) => ({ PresetType: type, Cluster: '', UUID: uid(id), SupportsAmount2: 'False', SupportsAmount: 'False', SupportsColor: 'True', SupportsMonochrome: 'True', SupportsHighDynamicRange: 'True', SupportsNormalDynamicRange: 'True', SupportsSceneReferred: 'True', SupportsOutputReferred: 'True', RequiresRGBTables: 'False', ShowInPresets: 'True', ShowInQuickActions: 'False', CameraModelRestriction: '', Copyright: '', ContactInfo: '', Version: '15.4', CompatibleVersion: '251920384', ProcessVersion: '15.4', ...more, HasSettings: 'True' })
  const use = { ConvertToGrayscale: 'False', RGBTable: h }, data = { ['Table_' + h]: b85(pack) }, sliders = { Clarity2012: sign(lrClarity(clarity)), GrainAmount: ga, GrainSize: gs, GrainFrequency: 50 }
  const look = `\n   <crs:Look>\n    <rdf:Description${attrs({ Name: esc(name), Amount: 1, UUID: uid('look' + group + name), SupportsAmount: 'false', SupportsMonochrome: 'true', SupportsOutputReferred: 'true' }, '     ')}>${alt('Group', group, '     ')}\n     <crs:Parameters>\n      <rdf:Description${attrs({ Version: '15.4', ProcessVersion: '15.4', ...use, ...(tableIn === 'look' ? data : {}) }, '       ')}/>\n     </crs:Parameters>\n    </rdf:Description>\n   </crs:Look>`
  // kind: 'profile' (colour only) and 'sliders' (grain and clarity only) both show up in Lightroom. 'preset', all in one, imports but stays hidden.
  // 'one' is a profile that also carries grain and clarity: being tested.
  const head = kind === 'one' ? top('Look', 'one' + group + name + grain + clarity, { ...sliders, ...use, ...data }) : kind === 'profile' ? top('Look', 'look' + group + name, { ...use, ...data }) : top('Normal', kind + group + name + ga + '/' + gs + '/' + lrClarity(clarity), { ...sliders, ...(kind === 'preset' && tableIn === 'top' ? data : {}) })
  return `<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Simroll">\n <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n  <rdf:Description rdf:about=""\n    xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"${attrs(head, '   ')}>${alt('Name', name, '   ')}${alt('ShortName', '', '   ')}${alt('SortName', '', '   ')}${alt('Group', group, '   ')}${alt('Description', '', '   ')}${kind === 'preset' ? look : ''}\n  </rdf:Description>\n </rdf:RDF>\n</x:xmpmeta>\n`
}
const CRC = Int32Array.from({ length: 256 }, (_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? i >>> 1 ^ 0xEDB88320 : i >>> 1; return i })
export async function zip(files) {   // [[name, text]], or a generator so they needn't all be in memory -> Blob
  const enc = new TextEncoder(), parts = [], dir = [], now = new Date, time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, date = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate(); let at = 0, size = 0, count = 0
  for await (const [name, text] of files) {
    count++
    const n = enc.encode(name), raw = enc.encode(text), z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); let c = -1; for (const v of raw) c = c >>> 8 ^ CRC[(c ^ v) & 255]
    const head = new DataView(new ArrayBuffer(26)); [20, 0x800, 8, time, date].forEach((v, i) => head.setUint16(i * 2, v, true)); [~c, z.length, raw.length].forEach((v, i) => head.setUint32(10 + i * 4, v, true)); head.setUint16(22, n.length, true)
    const local = Uint8Array.of(80, 75, 3, 4), tail = new DataView(new ArrayBuffer(14)); tail.setUint32(10, at, true)   // comment length, disk, attributes, then where the file starts
    parts.push(local, head.buffer, n, z); dir.push(Uint8Array.of(80, 75, 1, 2, 20, 0), head.buffer, tail.buffer, n); at += 30 + n.length + z.length; size += 46 + n.length
  }
  const end = new DataView(new ArrayBuffer(22)); [80, 75, 5, 6].forEach((v, i) => end.setUint8(i, v)); end.setUint16(8, count, true); end.setUint16(10, count, true); end.setUint32(12, size, true); end.setUint32(16, at, true)
  return new Blob([...parts, ...dir, end.buffer], { type: 'application/zip' })
}

const safe = t => t.replace(/[\/\\:*?"<>|]/g, '-')
// kind: 'lightroom' (colour profile), 'lightroom-preset' (grain and clarity), 'snapseed' (for JPEGs) or 'snapseed-dng'. Returns [file name, Blob]
export async function filterFile(kind, look, grain, clarity) {
  const T = await table(look.id), name = safe(look.name), xml = t => new Blob([t], { type: 'application/octet-stream' })
  if (kind === 'snapseed') return [name + '.cube', xml(cubeText(grow(T), look.name))]
  if (kind === 'snapseed-dng') { const B = await table('snapseed-dng-base'); return [name + ' DNG.cube', xml(cubeText(each(33, (...c) => tri(T, ...tri(B, ...c))), look.name + ' DNG'))] }
  if (kind === 'lightroom') return [name + ' - profile.xmp', xml(await xmpText(T, look.name, { group: 'Simroll', kind: 'profile' }))]
  return [name + ' - preset.xmp', xml(await xmpText(T, look.name, { grain, clarity, bw: look.bw, group: 'Simroll: grain + clarity', kind: 'sliders' }))]
}
