// Checks that the app's recipe maths gives the same colours as the Python version. See check_app.py.
import { readFileSync } from 'node:fs'
const at = new URL('../', import.meta.url), read = f => readFileSync(new URL(f, at))
globalThis.window = {}
globalThis.fetch = async f => { const b = read('filters/app/' + f.replace('filters/', '')); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) } }
globalThis.DATA = JSON.parse(read('app/data.js').toString().replace(/^window\.DATA=/, '').replace(/;\s*$/, ''))
const { convert, recipe, known, tidy } = await import(new URL('app/js/convert.js', at)), { table } = await import(new URL('app/js/files.js', at)), { points, cases } = JSON.parse(read('pipeline/app_check.json'))
let worst = 0, bad = 0
for (const { settings, colours } of cases) {
  const { n, t } = await convert(settings, 17); let most = 0
  points.forEach(([r, g, b], i) => colours[i].forEach((v, c) => { most = Math.max(most, Math.abs(v - t[((b * n + g) * n + r) * 3 + c]) * 255) }))
  worst = Math.max(worst, most); if (most > 1) { bad++; console.log(`Differs by ${most.toFixed(1)} of 255:`, JSON.stringify(settings)) }
}
console.log(`${cases.length} sets of settings, largest difference ${worst.toFixed(2)} of 255`)
// A recipe opened in the playground and not changed yet has to be its own filter
let jump = 0
for (const l of DATA.looks.filter(l => !l.film)) { const A = await table(l.id), B = await recipe(l.s, l, A.n); A.t.forEach((v, i) => { jump = Math.max(jump, Math.abs(v - B.t[i]) * 255) }); if (JSON.stringify(tidy(l.s)) !== JSON.stringify(tidy(tidy(l.s)))) bad++ }
// The same settings without saying which recipe they are have to end up at that filter too
let lost = 0
for (const l of DATA.looks.filter(l => l.match && !l.film)) { const k = known({ ...l.s }); if (k !== l) { lost++; console.log(l.name, 'was taken for', k?.name) } else { const A = await table(l.id), B = await recipe({ ...l.s }, null, A.n); A.t.forEach((v, i) => { jump = Math.max(jump, Math.abs(v - B.t[i]) * 255) }) } }
bad += lost; console.log(`Recipes not recognised by their settings: ${lost}`)
console.log(`Unchanged recipes, largest difference ${jump.toFixed(2)} of 255`)
if (bad || jump > 1) process.exit(1)
