import { devices, media, modes } from './catalog.mjs'
import { connected, review } from './engine.mjs'

export function replacements(plan, node) {
  const needsVPN = connected(plan, node).some((e) => e.key === 'vpn')
  return Object.keys(devices).filter(
    (k) =>
      !devices[k].hidden &&
      k !== node.type &&
      (node.type === 'unmapped' || devices[k].group === devices[node.type].group) &&
      (!needsVPN || devices[k].modes),
  )
}
export function swap(plan, node, type, version = devices[type].version || '') {
  if (!replacements(plan, node).includes(type))
    throw new Error('Choose a replacement in the same category.')
  const before = devices[node.type],
    after = devices[type]
  const name = node.name === (before.label || before.model) ? after.label || after.model : node.name
  const replacement = { ...node, type, name, version, target: '', external: !!after.watts && node.external }
  const nodes = plan.nodes.map((n) => (n.id === node.id ? replacement : n))
  const adjustments = []
  const edges = plan.edges.map((e) => {
    if (!e.peers || (e.a !== node.id && e.b !== node.id)) return e
    const i = e.a === node.id ? 0 : 1,
      mode = e.peers[i].mode
    if (after.modes.includes(mode)) return e
    const next = after.modes.find((k) => k !== 'policy') || after.modes[0]
    const other = plan.nodes.find((n) => n.id === (i === 0 ? e.b : e.a))
    adjustments.push(
      'Tunnel to ' +
        other.name +
        ' changes from ' +
        modes[mode] +
        ' to ' +
        modes[next] +
        '. Recheck the retained selectors.',
    )
    return { ...e, peers: e.peers.map((peer, j) => (j === i ? { ...peer, mode: next } : peer)) }
  })
  const candidate = { ...plan, nodes, edges }
  const active = (p) =>
    review(p).filter((c) => c.level !== 'pass' && (c.id === node.id || c.related.includes(node.id)))
  const old = active(plan),
    now = active(candidate)
  const has = (xs, c) => xs.some((x) => x.id === c.id && x.level === c.level && x.title === c.title)
  return {
    candidate,
    adjustments,
    added: now.filter((c) => !has(old, c)),
    removed: old.filter((c) => !has(now, c)),
    remaining: now.filter((c) => has(old, c)),
  }
}

// A proposal must preserve both the requested bitrate and the actual run length.
// Check proposed links against both endpoints, including PoE and port usage.
export function alternatives(plan, e) {
  if (e.key === 'vpn') return []
  const eligible = Object.entries(media).filter(
    ([key, m]) => key !== e.key && m.rates?.[e.rate] >= e.length && !(key === 'cat6' && e.rate === 10),
  )
  return eligible
    .filter(([key]) => {
      const trial = { ...plan, edges: plan.edges.map((o) => (e.id === o.id ? { ...e, key } : o)) }
      return !review(trial).some(
        (c) =>
          c.level === 'error' &&
          (c.id === e.id || ([e.a, e.b].includes(c.id) && ['Power', 'Capacity'].includes(c.group))),
      )
    })
    .map(([k]) => k)
}
