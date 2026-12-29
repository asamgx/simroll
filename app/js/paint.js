/* Draws the photo through a filter on the graphics chip, on screen and at full size for saving. */
window.FL = (() => {
  const looks = DATA.looks, by = Object.fromEntries(looks.map(l => [l.id, l])), gl = document.createElement('canvas').getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true }), cv = gl.canvas
  const VS = `#version 300 es
  in vec2 p; out vec2 v; uniform vec4 crop; void main(){ vec2 q=p*.5+.5; v=crop.xy+vec2(q.x,1.-q.y)*crop.zw; gl_Position=vec4(p,0,1);} `
  const FS = `#version 300 es
  precision highp float; precision highp sampler2D; precision highp sampler3D; in vec2 v; out vec4 o; uniform sampler2D img,near,far,noise; uniform sampler3D A,B; uniform float k,split,clar,gr; uniform vec2 px; uniform vec3 cl[20];
  const mat3 M=mat3(.4123908,.2126390,.0193308,.3575843,.7151687,.1191948,.1804808,.0721923,.9505322); const vec3 W=vec3(.95047,1,1.08883);
  vec3 dec(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); } vec3 enc(vec3 c){ return mix(c*12.92,1.055*pow(max(c,1e-6),vec3(1./2.4))-.055,step(.0031308,c)); }
  vec3 lab(vec3 c){ vec3 t=M*dec(c)/W,f=mix(t/.12841855+4./29.,pow(max(t,1e-6),vec3(1./3.)),step(.00885645,t)); return vec3(116.*f.y-16.,500.*(f.x-f.y),200.*(f.y-f.z)); }
  vec3 rgb(vec3 q){ float y=(q.x+16.)/116.; vec3 f=vec3(y+q.y/500.,y,y-q.z/200.); return enc(clamp(inverse(M)*(mix(.12841855*(f-4./29.),f*f*f,step(6./29.,f))*W),0.,1.)); }
  // Clarity: how much lighter each spot is than its surroundings, at five sizes, times the weights measured for the recipe
  vec3 clarity(){ vec4 a=texture(near,v); vec2 b=texture(far,v).rg; float d[5]=float[5](a.x,a.y,a.z,a.w,b.x),t=b.y/100.-.5; vec3 s=vec3(0); for(int i=0;i<5;i++) s+=d[i]*(cl[i*4]+t*cl[i*4+1]+t*t*cl[i*4+2]+abs(d[i])/20.*cl[i*4+3]); return s; }
  float tone(float L){ return L<10.?mix(.3,1.,L/10.):L<30.?mix(1.,1.05,(L-10.)/20.):L<50.?mix(1.05,1.04,(L-30.)/20.):L<70.?mix(1.04,1.,(L-50.)/20.):L<90.?mix(1.,.9,(L-70.)/20.):mix(.9,.4,(L-90.)/10.); }
  vec3 L(sampler3D t,vec3 c){ float n=float(textureSize(t,0).x); return texture(t,c*((n-1.)/n)+.5/n).rgb; }
  void main(){ vec3 c=texture(img,v).rgb; if(v.x<split){ o=vec4(L(B,c),1); return; }
    vec3 r=mix(c,L(A,c),k); if(clar>0.) r=rgb(lab(r)+clar*clarity());
    if(gr>0.) r+=gr*texelFetch(noise,ivec2(v*px)&1023,0).r*tone(lab(vec3(dot(r,vec3(.2126,.7152,.0722)))).x); o=vec4(clamp(r,0.,1.),1); }`
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x }
  const P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P); gl.useProgram(P)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(P, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(P, 'p'), 2, gl.FLOAT, false, 0, 0)
  const U = n => gl.getUniformLocation(P, n), u = Object.fromEntries(['crop', 'img', 'near', 'far', 'noise', 'A', 'B', 'k', 'split', 'clar', 'gr', 'px', 'cl'].map(n => [n, U(n)])); gl.uniform1i(u.img, 0); gl.uniform1i(u.near, 1); gl.uniform1i(u.A, 2); gl.uniform1i(u.B, 3); gl.uniform1i(u.far, 4); gl.uniform1i(u.noise, 5); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  const par = (T, m = gl.LINEAR) => { for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(T, k, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, m); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR) }
  const tabs = new Map(), id = Uint8Array.from({ length: 17 ** 3 * 3 }, (_, i) => { const p = i / 3 | 0; return [p % 17, (p / 17 | 0) % 17, p / 289 | 0][i % 3] * 255 / 16 })
  const lut = k => by[k]?.lut || window.LUTS?.[k], has = k => !k || sharp.has(k) || !!lut(k)
  const table = k => { if (!tabs.has(k)) { const a = k ? Uint8Array.from(atob(lut(k)), c => c.charCodeAt(0)) : id, n = Math.round(Math.cbrt(a.length / 3)), t = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, t); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, n, n, n, 0, gl.RGB, gl.UNSIGNED_BYTE, a); par(gl.TEXTURE_3D); tabs.set(k, t) } return tabs.get(k) }
  // The small tables are for instant previews. `full` swaps in the real filter, with its own steps and 16-bit values
  const sharp = new Set(), full = (k, { n, t }) => { if (sharp.has(k)) return; const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, x); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB16F, n, n, n, 0, gl.RGB, gl.FLOAT, t); par(gl.TEXTURE_3D); if (tabs.has(k)) gl.deleteTexture(tabs.get(k)); tabs.set(k, x); sharp.add(k) }
  const live1 = (l, T) => { by[l.id] = l; sharp.delete(l.id); full(l.id, T) }   // a look that keeps changing, and is not in the list
  const add = l => { looks.unshift(by[l.id] = l) }, remove = l => { looks.splice(looks.indexOf(l), 1); delete by[l.id]; gl.deleteTexture(tabs.get(l.id)); tabs.delete(l.id); sharp.delete(l.id) }
  const photo = { w: 1, h: 1, name: 'photo', file: null, bitmap: null }; let T = [], small, near = false, turn = 0, shown = null
  function use(src, w, h, max = 2400) {
    const s = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); if (max === 2400) { small = c; near = false }
    T.forEach(t => gl.deleteTexture(t)); T = [c].map((x, i) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, x); if (!i) gl.generateMipmap(gl.TEXTURE_2D); par(gl.TEXTURE_2D, i ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR); return t }); photo.w = c.width; photo.h = c.height; photo.portrait = c.height > c.width
  }
  // Clarity needs the surroundings of each spot: blurs of a 600 px copy, made once per photo. Wide blurs run on smaller copies.
  const data = (unit, inner, w, h, format, type, a, filter) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, type, a); par(gl.TEXTURE_2D, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); return t }
  function blur(a, w, h, s) {
    const r = Math.ceil(4 * s), K = Float32Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / 2 / s / s)), sum = K.reduce((x, y) => x + y), t = new Float32Array(a.length), o = new Float32Array(a.length)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let k = -r; k <= r; k++) v += K[k + r] * a[y * w + Math.max(0, Math.min(w - 1, x + k))]; t[y * w + x] = v / sum }
    for (let y = 0; y < h; y++) for (let k = -r; k <= r; k++) { const q = Math.max(0, Math.min(h - 1, y + k)) * w, m = K[k + r] / sum; for (let x = 0; x < w; x++) o[y * w + x] += m * t[q + x] } return o
  }
  const half = (a, w, h, W, H) => { const o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = Math.min(2 * x + 1, w - 1), Y = Math.min(2 * y + 1, h - 1); o[y * W + x] = (a[2 * y * w + 2 * x] + a[2 * y * w + X] + a[Y * w + 2 * x] + a[Y * w + X]) / 4 } return o }
  function surroundings() {
    if (near) return; const s = Math.min(1, 600 / Math.max(small.width, small.height)), w = Math.round(small.width * s), h = Math.round(small.height * s), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w; c.height = h; g.imageSmoothingQuality = 'high'; g.drawImage(small, 0, 0, w, h)
    const d = g.getImageData(0, 0, w, h).data, lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, n = w * h, L = new Float32Array(n); for (let i = 0; i < n; i++) { const y = .212639 * lin(d[i * 4]) + .7151687 * lin(d[i * 4 + 1]) + .0721923 * lin(d[i * 4 + 2]); L[i] = y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : y * 24389 / 27 }
    const levels = [[L, w, h]]; for (let i = 0; i < 3; i++) { const [a, x, y] = levels[i], X = Math.ceil(x / 2), Y = Math.ceil(y / 2); levels.push([half(a, x, y, X, Y), X, Y]) }
    const A = new Float32Array(n * 4), B = new Float32Array(n * 2); [[1, 0], [3, 0], [8, 1], [20, 2], [50, 3]].forEach(([size, l], k) => {
      const [a, W, H] = levels[l], z = 2 ** l, b = blur(a, W, H, Math.sqrt(size * size - (z * z - 1) / 12) / z)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, p = Math.max(0, Math.min(W - 1, (x + .5) / z - .5)), q = Math.max(0, Math.min(H - 1, (y + .5) / z - .5)), X = p | 0, Y = q | 0, X1 = Math.min(W - 1, X + 1), Y1 = Math.min(H - 1, Y + 1), f = p - X, e = q - Y, m = (b[Y * W + X] * (1 - f) + b[Y * W + X1] * f) * (1 - e) + (b[Y1 * W + X] * (1 - f) + b[Y1 * W + X1] * f) * e, v = 20 * Math.tanh((L[i] - m) / 20); k < 4 ? A[i * 4 + k] = v : B[i * 2] = v }
    }); for (let i = 0; i < n; i++) B[i * 2 + 1] = L[i]
    maps.forEach(t => gl.deleteTexture(t)); maps = [data(1, gl.RGBA16F, w, h, gl.RGBA, gl.FLOAT, A, gl.LINEAR), data(4, gl.RG16F, w, h, gl.RG, gl.FLOAT, B, gl.LINEAR)]; near = true
  }
  // Grain as measured on camera photos, in smooth areas of 49 recipes: strength in L* at 1200 px wide, size as a share of the long side.
  // Black and white recipes show the same weak grain whether it is set to small or large
  const AMOUNT = { 'weak-small': .35, 'weak-large': .55, 'strong-small': .67, 'strong-large': 1.12 }, SIZE = { small: 1 / 5000, large: 1 / 3000 }, N = 1024; let maps = [], speck = [0, null]
  function noise(sigma) {   // repeating tile, blurred to the grain size, standard deviation 1
    if (speck[0] === sigma) { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, speck[1]); return } let s = 20261225; const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
    const a = Float32Array.from({ length: N * N }, () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.28318530718 * rnd())), b = new Float32Array(N * N), o = new Float32Array(N * N), r = Math.ceil(3 * sigma), K = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / 2 / sigma / sigma))
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0; for (let k = -r; k <= r; k++) v += K[k + r] * a[y * N + (x + k & N - 1)]; b[y * N + x] = v }
    for (let y = 0; y < N; y++) for (let k = -r; k <= r; k++) { const q = (y + k & N - 1) * N, m = K[k + r]; for (let x = 0; x < N; x++) o[y * N + x] += m * b[q + x] }
    let v = 0; for (const x of o) v += x * x; v = Math.sqrt(v / o.length); for (let i = 0; i < o.length; i++) o[i] /= v; gl.deleteTexture(speck[1]); speck = [sigma, data(5, gl.R32F, N, N, gl.RED, gl.FLOAT, o, gl.NEAREST)]
  }
  // `turn` counts the photos asked for: one that arrives after a newer request is dropped
  const sample = i => new Promise((ok, no) => { const m = new Image, me = ++turn; m.onload = () => { if (me !== turn) return ok(false); use(m, m.naturalWidth, m.naturalHeight); set(DATA.names[i], null, m, m.naturalWidth, m.naturalHeight); ok(true) }; m.onerror = () => me === turn ? no(Error('Photo did not load')) : ok(false); m.src = DATA.samples[i] })
  const set = (name, file, bitmap, w, h, raw = null) => { if (photo.bitmap?.close) photo.bitmap.close(); Object.assign(photo, { name, file, bitmap, fullW: w, fullH: h, raw }) }, base = f => f.name.replace(/\.[^.]+$/, '') || 'photo'
  const decode = async f => {   // Safari may open a HEIC as an image but not as a bitmap, so try both
    try { return await createImageBitmap(f, { imageOrientation: 'from-image' }) } catch { const u = URL.createObjectURL(f), m = new Image; try { m.src = u; await m.decode(); const c = document.createElement('canvas'); c.width = m.naturalWidth; c.height = m.naturalHeight; c.getContext('2d').drawImage(m, 0, 0); return c } finally { URL.revokeObjectURL(u) } }
  }
  const cantOpen = f => !/\.(heic|heif|hif)$/i.test(f.name) ? 'This browser can’t open that file. Try a JPEG, or a DNG for RAW.' : /Mac|iPhone|iPad/.test(navigator.userAgent) ? 'This browser can’t open HEIC photos. Open this page in Safari, or use a JPEG.' : 'This browser can’t open HEIC photos. Save it as a JPEG first, then try again.'
  const open = async (f, step) => {
    const me = ++turn; try {
    if (window.openRaw && window.isRaw(f.name)) { const r = await window.openRaw(f, null, step); if (me !== turn) return r.bitmap.close(), false; use(r.bitmap, r.w, r.h); set(base(f), f, r.bitmap, r.w, r.h, r); return true }
    const b = await decode(f); if (me !== turn) return b.close?.(), false; use(b, b.width, b.height); set(base(f), f, null, b.width, b.height); b.close?.(); return true
    } catch (e) { if (me !== turn) return false; throw e }
  }
  /* opts: strength 0..1, grain 'weak-small'.., clarity -5..5, split 0..1 with from = look on the left (null is the original), crop [x,y,w,h] in 0..1, moving: keep the
     grain size of the last picture, because making a new one is too slow while zooming */
  function paint(c, look, { strength = 1, grain = 'off', clarity = 0, split = 0, from = null, crop = [0, 0, 1, 1], moving = false } = {}) {
    if (has(look)) shown = look; else look = shown   // until its filter arrives, keep the last look
    const w = c.width, h = c.height; if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h) }
    const a = table(look), b = table(from); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, a); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_3D, b)
    const z = Math.min(1, Math.max(photo.fullW, photo.fullH) / Math.max(w / crop[2], h / crop[3])), W = z * w / crop[2], H = z * h / crop[3], long = Math.max(W, H), g = SIZE[(grain || '').split('-')[1]], amount = by[look]?.bw && /^weak/.test(grain) ? .63 : AMOUNT[grain] || 0, cl = by[look]?.cl
    if (cl) { surroundings(); gl.uniform3fv(u.cl, cl) } if (amount && !(moving && speck[0])) noise(Math.max(.4, Math.round(g * long * 10) / 10))
    gl.viewport(0, 0, w, h); gl.uniform4f(u.crop, ...crop); gl.uniform1f(u.k, strength); gl.uniform1f(u.split, split); gl.uniform1f(u.clar, cl ? strength : 0); gl.uniform1f(u.gr, amount && amount * strength * Math.sqrt((g * g + (.45 / 1200) ** 2) / (g * g + (.45 / long) ** 2)) * .01); gl.uniform2f(u.px, W, H)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); c.getContext('2d').drawImage(cv, 0, cv.height - h, w, h, 0, 0, w, h)
  }
  // Full screen: swaps in a copy with up to 4096 pixels on the long side, so zooming shows real detail, and puts the small one back after
  let light = null; async function detail(on) {
    const long = Math.max(photo.fullW, photo.fullH), bind = () => T.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t) })
    if (!on) { if (light) { T.forEach(t => gl.deleteTexture(t)); T = light; light = null; bind() } return }
    if (light || long <= 2400) return; const src = photo.bitmap || await decode(photo.file), keep = { w: photo.w, h: photo.h, portrait: photo.portrait }, old = T
    T = []; try { use(src, photo.fullW, photo.fullH, Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE))); light = old } catch (e) { T.forEach(t => gl.deleteTexture(t)); T = old; bind(); console.warn(e) } finally { Object.assign(photo, keep); if (src !== photo.bitmap) src.close?.() }
  }
  const nameFor = look => `${photo.name} - ${look ? by[look].name : 'Original'}`.replace(/[\/\\:*?"<>|]/g, '-') + '.jpg'
  // The whole photo at its full size, drawn in squares so the graphics chip can cope. -> { blob, w, h, reduced }
  async function finished(look, o) {
    const f = photo.file, W = photo.fullW, H = photo.fullH, src = photo.bitmap || await decode(f), keep = { w: photo.w, h: photo.h, portrait: photo.portrait }
    for (let max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 16384); max >= 1024; max = Math.min(max, Math.max(W, H)) / 1.5 | 0) {
      const old = T; T = []; let out; try {
        use(src, W, H, max); out = document.createElement('canvas'); out.width = photo.w; out.height = photo.h; const g = out.getContext('2d'), c = document.createElement('canvas')
        for (let y = 0; y < out.height; y += 2048) for (let x = 0; x < out.width; x += 2048) { c.width = Math.min(2048, out.width - x); c.height = Math.min(2048, out.height - y); paint(c, look, { ...o, split: 0, crop: [x / out.width, y / out.height, c.width / out.width, c.height / out.height] }); g.drawImage(c, x, y) }
        if (g.getImageData(out.width - 1, out.height - 1, 1, 1).data[3] !== 255 || gl.getError()) out = null
      } catch { out = null } finally { T.forEach(t => gl.deleteTexture(t)); T = old; T.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t) }); Object.assign(photo, keep) }
      const b = out && await new Promise(r => out.toBlob(r, 'image/jpeg', .97)); if (!b) continue
      if (src !== photo.bitmap) src.close?.(); return { blob: b, w: out.width, h: out.height, reduced: out.width < W }
    }
    throw Error('Photo is too large to save here')
  }
  const SIM = { 'eterna-bleach': 'Bleach Bypass', 'bleach-bypass': 'Bleach Bypass', 'classic-chrome': 'Classic Chrome', 'classic-neg': 'Classic Neg.', 'nostalgic-neg': 'Nostalgic Neg.', 'reala-ace': 'Reala Ace', eterna: 'Eterna', velvia: 'Velvia', astia: 'Astia', provia: 'Provia', 'pro-neg-hi': 'Pro Neg. Hi', 'pro-neg-std': 'Pro Neg. Std', acros: 'Acros', 'acros-g': 'Acros + G', 'acros-r': 'Acros + R', monochrome: 'Monochrome', 'monochrome-ye': 'Monochrome + Ye' }
  const facts = l => l.film ? 'Film simulation' : `${SIM[l.sim] || l.sim}, ${l.grain === 'off' ? 'no grain' : l.grain.replace('-', ' ') + ' grain'}${l.clarity ? `, clarity ${l.clarity > 0 ? '+' : '−'}${Math.abs(l.clarity)}` : ''}`
  const GROUPS = [['All', () => 1], ['Film simulations', l => l.film], ['Portrait', l => l.tags?.includes('portrait')], ['Daylight', l => l.tags?.includes('daylight')], ['Night', l => l.tags?.some(t => /night|indoor/.test(t))], ['Black and white', l => l.bw]]
  const mix = l => ({ grain: l?.grain || 'off', clarity: l?.clarity || 0 })
  let live; const say = (t, ms = 2600) => { live ||= document.body.appendChild(Object.assign(document.createElement('div'), { className: 'toast', role: 'status' })); live.textContent = t; live.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => live.classList.remove('on'), ms) }
  const drop = (fn) => { addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', async e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) fn(f) }) }
  const favs = new Set(JSON.parse((() => { try { return localStorage.simroll || '[]' } catch { return '[]' } })())), fav = k => { favs.has(k) ? favs.delete(k) : favs.add(k); try { localStorage.simroll = JSON.stringify([...favs]) } catch {} return favs.has(k) }
  return { SIM, looks, by, photo, sample, open, cantOpen, has, paint, detail, full, live: live1, add, remove, finished, nameFor, facts, GROUPS, mix, say, drop, favs, fav }
})()
