// Saved recipes and favourites as one file, to keep them safe or move them to another browser. Nothing is sent anywhere.
import { tidy } from './convert.js'
const same = r => JSON.stringify([r.name, tidy(r.s)]), text = (v, n) => typeof v === 'string' ? v.slice(0, n) : ''
export const backupFile = (recipes, favourites) => new File([JSON.stringify({ app: 'simroll', version: 1, recipes, favourites }, null, 1)], `Simroll recipes ${new Date().toLocaleDateString('en-CA')}.json`, { type: 'application/json' })
// Reads a backup next to what is already saved. Never replaces a recipe: one that changed since comes in as a second copy
export function readBackup(json, saved) {
  let d; try { d = JSON.parse(json) } catch { return null } if (d?.app !== 'simroll' || !Array.isArray(d.recipes)) return null
  const have = new Map(saved.map(r => [same(r), r.id])), ids = new Set(saved.map(r => r.id)), moved = {}, added = []; let already = 0
  for (const q of d.recipes.slice(0, 1000)) {
    if (!q || typeof q.s !== 'object' || !q.s?.sim) continue
    const r = { id: text(q.id, 40), name: text(q.name, 40).trim() || 'My recipe', url: /^https?:\/\//.test(q.url) ? text(q.url, 500) : '', s: tidy(q.s), from: text(q.from, 60) || undefined }, old = have.get(same(r)); if (old) { moved[r.id] = old; already++; continue }
    let id = r.id; if (!/^mine-[a-z0-9-]+$/.test(id) || ids.has(id)) for (let i = 0; ids.has(id = `mine-${Date.now().toString(36)}-${i}`);) i++
    moved[r.id] = id; ids.add(id); have.set(same(r), id); added.push({ ...r, id })
  }
  return { added, already, favourites: (Array.isArray(d.favourites) ? d.favourites : []).filter(f => typeof f === 'string').map(f => moved[f] || f) }
}
