import { config } from './settings.mjs'
import { devices } from './catalog.mjs'
export const isAP = (n) => devices[n.type].group === 'Access points'
export const dist = (f, a, b) => Math.hypot((b.x - a.x) * f.width, (b.y - a.y) * f.depth)
export const pin = (f, id) => f.pins.find((n) => n.id === id)
export const bends = (f, id) => f.paths.find((t) => t.id === id)?.points || []
export function routePoints(f, e) {
  const a = pin(f, e.a),
    b = pin(f, e.b)
  return a && b
    ? [a, ...bends(f, e.id).map((pt) => (pt.via ? f.marks.find((m) => m.id === pt.via) : pt)), b]
    : []
}
// Device pins stand in for the fixed outlets. Patching and vertical allowances are entered separately.
export function cableLength(f, e) {
  const points = routePoints(f, e)
  if (!points.length) return null
  const length = points.slice(1).reduce((a, b, i) => a + dist(f, points[i], b), 0)
  const { slack, patch } = config(e, 'edge')
  if (![slack, patch].every((v) => v.trim() !== '' && Number.isFinite(+v) && +v >= 0 && +v <= 1e6))
    return null
  const round = (m) => Math.ceil(m * 10 - 1e-9) / 10
  return {
    fixed: round(length + Number(slack)),
    patch: +patch,
    total: round(length + Number(slack) + Number(patch)),
  }
}
export const measured = (f, e) => cableLength(f, e)?.total ?? null
const side = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
export function wallsBetween(f, a, b) {
  return f.walls.filter(
    (w) => side(a, b, w.a) * side(a, b, w.b) < 0 && side(w.a, w.b, a) * side(w.a, w.b, b) < 0,
  ).length
}
export const radius = (n) => Math.min(500, Math.max(0, +config(n).radius || 0))
export function sample(f, nodes, pt) {
  const nearby = nodes.filter(
    (n) => isAP(n) && n.plan?.radio && pin(f, n.id) && dist(f, pin(f, n.id), pt) <= radius(n),
  )
  return !nearby.length ? 'gap' : nearby.some((n) => !wallsBetween(f, pin(f, n.id), pt)) ? 'near' : 'wall'
}
