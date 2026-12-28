import { empty, newSite, validate } from './model.mjs'
import { devices } from './catalog.mjs'
import { portKey, hostToken } from './source.mjs'
import { ipv4, subnet } from './engine.mjs'
const short = (s) => s.toLowerCase().split('.')[0]
const ends = (a, b) => [a, b].sort().join('|')
const add = (map, key, value) => {
  if (!map.has(key)) map.set(key, new Set())
  map.get(key).add(value)
}
const portsBySource = new WeakMap()
function portAt(r, name) {
  let index = portsBySource.get(r.source)
  if (!index) {
    index = new Map(r.source.interfaces.map((o) => [portKey(o.name), o]))
    portsBySource.set(r.source, index)
  }
  return index.get(portKey(name))
}
const identity = (id, name) => id + '/' + portKey(name)
const keyOf = (a, b) => ends(a.id, b.id)
const single = (map, k) => (map.get(k)?.size === 1 ? [...map.get(k)][0] : null)
const onlyPhysical = (o) =>
  !o.isolated &&
  !o.down &&
  !/^(?:lo(?:opback)?\d|irb|vlan|tunnel|tun\d|null|st0|fxp|em\d|mgmt|management|port-channel|po\d|ae\d|gre|vti|bdi|bridge|br\d)|\.\d+$/i.test(
    o.name,
  )
const known = (o) => o.address.split('/')[0]

export function infer(records, manual = []) {
  const names = new Map(),
    ips = new Map(),
    networks = new Map(),
    issues = new Set(),
    byID = new Map(records.map((r) => [r.id, r]))
  const nameLookup = (name) => {
    const exact = single(names, name.toLowerCase())
    if (exact || !name.includes('.')) return exact
    const partial = single(names, short(name))
    return partial && !partial.name.includes('.') ? partial : null
  }
  const notice = (t) => {
    if (issues.size < 250) issues.add(t)
  }
  const wire = new Map(),
    logical = [],
    claims = new Map(),
    sessions = new Map(),
    tunnels = new Map()
  const owner = (ip) => single(ips, ip)
  const conflict = new Set()
  for (const r of records) {
    add(names, short(r.name), r)
    add(names, r.name.toLowerCase(), r)
    if (r.ip) add(ips, r.ip, r)
    for (const o of r.source.interfaces) {
      if (!o.address || o.isolated || o.down) continue
      add(ips, known(o), r)
      if (!onlyPhysical(o) || o.mode !== 'routed' || !o.address.includes('/')) continue
      const [a, bits] = o.address.split('/'),
        range = subnet(o.address)
      if (!range || +bits > 31 || +bits < 8) continue
      const key = range.join('-')
      if (!networks.has(key)) networks.set(key, [])
      networks.get(key).push({ r, o, bits: +bits, num: ipv4(a), range })
    }
  }
  for (const [k, rows] of ips)
    if (rows.size > 1)
      notice(
        'Address ' +
          k +
          ' belongs to more than one input. Check shared addresses or routing instances before pairing.',
      )
  for (const r of records)
    if (!single(names, r.name.toLowerCase()))
      notice('Duplicate hostname ' + r.name + '. Rename the devices before applying this import.')
  function propose(a, o, b, q, method, lineA, lineB, score, two = false) {
    if (!a || !b || a === b || !o || !q) return
    if (a.id > b.id) return propose(b, q, a, o, method, lineB, lineA, score, two)
    const id = [a.id, portKey(o.name), b.id, portKey(q.name)].join('|')
    const prev = wire.get(id)
    if (prev && prev.score >= score) return
    if (wire.size >= 1000) {
      notice('Link candidate limit reached. Split the batch into smaller sites.')
      return
    }
    wire.set(id, {
      id,
      a: a.id,
      b: b.id,
      ports: [o, q],
      key: 'unknown',
      score,
      source: { method, lines: [lineA || 0, lineB || 0], confirmed: method === 'manual', reciprocal: two },
    })
  }
  for (const m of manual) {
    const a = byID.get(m.a),
      b = byID.get(m.b)
    if (!a || !b) continue
    const o = portAt(a, m.local),
      q = portAt(b, m.remote)
    if (o && q) propose(a, o, b, q, 'manual', o.line, q.line, 110, true)
  }
  for (const r of records) {
    for (const n of r.neighbors) {
      const b = nameLookup(n.remote)
      if (!b || b === r) {
        notice(
          r.name +
            ' · ' +
            n.local +
            ' has an unmatched neighbor. Check the input names and include the peer.',
        )
        continue
      }
      const o = portAt(r, n.local)
      const opposite = b.neighbors.filter(
        (x) =>
          nameLookup(x.remote) === r &&
          (!x.port || portKey(x.port) === portKey(n.local)) &&
          (!n.port || portKey(x.local) === portKey(n.port)),
      )
      const back = opposite.length === 1 ? opposite[0] : null
      const q = portAt(b, n.port || back?.local || '')
      if (!o || !q) {
        notice(
          r.name +
            ' · ' +
            n.local +
            ' sees ' +
            b.name +
            ' but the remote port could not be matched. Pair the ports manually.',
        )
        continue
      }
      propose(r, o, b, q, n.method, n.line, back?.line || q.line, back ? 100 : 90, !!back)
    }
    for (const [id, h] of r.hints) {
      const targets = new Set(
        h.tokens
          .flatMap((t) => [t, t.replace(/^(?:to|uplink|downlink)[_-]/i, '')])
          .map(nameLookup)
          .filter((d) => d && d !== r),
      )
      if (targets.size > 1)
        notice(r.name + ' · ' + id + ' mentions multiple devices. Confirm the peer manually.')
      if (targets.size !== 1) continue
      const [target] = targets
      const other = [...new Set(h.tokens.map((t) => portAt(target, t)).filter(Boolean))]
      if (other.length > 1) continue
      if (!claims.has(r.id)) claims.set(r.id, [])
      claims.get(r.id).push({ target, o: portAt(r, id), q: other[0], line: h.line })
    }
    for (const p of r.source.peers) {
      const other = owner(p.ip)
      if (!other || other === r) {
        notice(r.name + ' · BGP neighbor ' + p.ip + ' has no unique peer in this batch.')
        continue
      }
      const pair = keyOf(r, other)
      if (!sessions.has(pair)) sessions.set(pair, new Map())
      const group = sessions.get(pair)
      if (group.has(r))
        notice(r.name + ' · Multiple BGP addresses for ' + other.name + '. Review all sessions separately.')
      else group.set(r, { p, other })
    }
    for (const v of r.vpn) {
      const b = nameLookup(v.remote) || owner(v.remote)
      if (!b || b === r) {
        notice(r.name + ' · A VPN peer was not resolved.')
        continue
      }
      const pair = keyOf(r, b)
      if (!tunnels.has(pair)) tunnels.set(pair, new Map())
      tunnels.get(pair).set(r, v)
    }
  }
  for (const r of records)
    for (const claim of claims.get(r.id) || []) {
      const { target: b, o, q, line } = claim
      const backs = (claims.get(b.id) || []).filter(
        (c) => c.target === r && (!q || c.o === q) && (!c.q || c.q === o),
      )
      const same = claims.get(r.id).filter((c) => c.target === b)
      if (backs.length === 1 && (q || backs[0].q || same.length === 1))
        propose(r, o, b, backs[0].o, 'both', line, backs[0].line, 70, true)
      else if (q) propose(r, o, b, q, 'description', line, q.line, 35)
      else
        notice(
          r.name +
            ' · ' +
            o.name +
            ' names ' +
            b.name +
            ' without an unambiguous return port. Confirm the connection manually.',
        )
    }
  for (const rows of networks.values()) {
    if (rows.length < 2) continue
    const [x, y] = rows
    if (
      rows.length !== 2 ||
      x.bits < 30 ||
      x.num === y.num ||
      x.r === y.r ||
      rows.some((z) => !owner(known(z.o)) || (z.bits === 30 && z.range.includes(z.num)))
    ) {
      notice(
        'Shared or ambiguous /' +
          x.bits +
          ' addressing on ' +
          rows.length +
          ' interfaces. No cable inferred from this subnet.',
      )
      continue
    }
    propose(x.r, x.o, y.r, y.o, 'point', x.o.line, y.o.line, 60, true)
  }
  const uses = new Map()
  for (const link of wire.values()) {
    for (const [i, id] of [link.a, link.b].entries()) add(uses, identity(id, link.ports[i].name), link)
  }
  for (const overlaps of uses.values())
    if (overlaps.size > 1) {
      const top = Math.max(...[...overlaps].map((t) => t.score))
      const ties = [...overlaps].filter((t) => t.score === top)
      for (const t of overlaps) if (t.score < top || ties.length > 1) conflict.add(t.id)
      notice('Conflicting port evidence. Lower-ranked or tied pairings are off until you choose one.')
    }
  const pairs = new Set()
  const cables = [...wire.values()].sort((a, b) => b.score - a.score)
  for (const c of cables) {
    const pair = ends(c.a, c.b)
    const down = c.ports.some((o) => o.down || o.isolated)
    if (pairs.has(pair))
      notice(
        'Multiple links between the same devices. Select one data cable and check any aggregation separately.',
      )
    c.ambiguous = conflict.has(c.id) || down || pairs.has(pair) || c.score < 50
    c.selected = c.source.confirmed || !c.ambiguous
    if (c.selected) pairs.add(pair)
  }
  for (const [pair, group] of sessions) {
    const [a, b] = pair.split('|').map((id) => byID.get(id)),
      left = group.get(a)?.p,
      right = group.get(b)?.p
    if (!a.source.asn || !b.source.asn) {
      notice('Missing local AS for ' + a.name + ' or ' + b.name + '. No BGP session inferred.')
      continue
    }
    const key = a.source.asn === b.source.asn ? 'ibgp' : 'ebgp'
    const bgp = key === 'ebgp' ? 'external' : left?.client ? 'a' : right?.client ? 'b' : 'peer'
    logical.push({
      id: key + pair,
      a: a.id,
      b: b.id,
      key,
      plan: { bgp, remoteA: left?.asn || '', remoteB: right?.asn || '' },
      selected: true,
      source: {
        method: 'bgp',
        confirmed: false,
        reciprocal: !!(left && right),
        lines: [left?.line || 0, right?.line || 0],
      },
    })
  }
  for (const [pair, group] of tunnels) {
    const [a, b] = pair.split('|').map((id) => byID.get(id))
    if (![a, b].every((r) => group.get(r) && devices[r.type].modes?.includes(group.get(r).mode))) {
      notice(
        a.name + ' ↔ ' + b.name + ' · Both VPN records must be present and match supported hardware modes.',
      )
      continue
    }
    const peers = [a, b].map((r) => {
      const v = group.get(r)
      return { mode: v.mode, local: v.local, remote: v.remoteRange, ike: v.ike, route: v.route }
    })
    logical.push({
      id: 'vpn' + pair,
      a: a.id,
      b: b.id,
      key: 'vpn',
      peers,
      selected: true,
      source: { method: 'vpn', reciprocal: true, confirmed: false, lines: [0, 0] },
    })
  }
  return { links: [...cables, ...logical], issues: [...issues] }
}
export function selectLinks(candidates, edits = {}) {
  const uses = new Set(),
    chosen = [],
    problems = []
  for (const link of candidates) {
    if (!(edits[link.id] ?? link.selected)) continue
    const refs = [link.key + ends(link.a, link.b)]
    if (link.ports) refs.push(...link.ports.map((p, i) => identity(i ? link.b : link.a, p.name)))
    if (refs.some((k) => uses.has(k))) {
      problems.push('Two selected pairings share a port or device pair. Deselect one before applying.')
      continue
    }
    refs.forEach((k) => uses.add(k))
    chosen.push(link)
  }
  return { chosen, problems }
}
// Lay out each connected component in breadth-first levels, centering rows and wrapping large tiers.
function layout(nodes, edges) {
  const graph = new Map(nodes.map((n) => [n.id, new Set()]))
  for (const e of edges) {
    graph.get(e.a).add(e.b)
    graph.get(e.b).add(e.a)
  }
  const ranked = [...nodes].sort(
    (a, b) => graph.get(b.id).size - graph.get(a.id).size || a.name.localeCompare(b.name),
  )
  const seen = new Set(),
    byId = new Map(nodes.map((n) => [n.id, n]))
  let x = 0,
    y = 0,
    rowHeight = 0
  for (const root of ranked) {
    if (seen.has(root.id)) continue
    const levels = [],
      queue = [[root, 0]]
    seen.add(root.id)
    for (const [node, level] of queue) {
      levels[level] ??= []
      levels[level].push(node)
      for (const id of graph.get(node.id))
        if (!seen.has(id)) {
          queue.push([byId.get(id), level + 1])
          seen.add(id)
        }
    }
    // A simple chain can share an endpoint with a logical session. Fold it into lanes
    // so that offset cables never cross the labels on a different branch.
    const line =
      queue.length > 1 &&
      queue.every(([n]) => graph.get(n.id).size <= 2) &&
      queue.filter(([n]) => graph.get(n.id).size === 1)
    if (line && line.length === 2) {
      const sorted = []
      let current = line[0][0],
        last = null
      while (current) {
        sorted.push(current)
        const next = [...graph.get(current.id)].find((v) => v !== last)
        last = current.id
        current = byId.get(next)
      }
      if (sorted.at(-1).source.peers.length > sorted[0].source.peers.length) sorted.reverse()
      const cols = sorted.length <= 4 ? 2 : Math.min(5, Math.ceil(Math.sqrt(sorted.length)))
      const width = cols * 332
      if (x > 0 && x + width > 2100) {
        y += rowHeight
        x = 0
        rowHeight = 0
      }
      sorted.forEach((n, i) => {
        const row = Math.floor(i / cols)
        n.x = x + 166 + 332 * (row % 2 ? i % cols : cols - 1 - (i % cols))
        n.y = y + 103 + row * 210
      })
      x += width + 35
      rowHeight = Math.max(rowHeight, Math.ceil(sorted.length / cols) * 210 + 35)
      continue
    }
    const rows = []
    for (const level of levels) for (let i = 0; i < level.length; i += 8) rows.push(level.slice(i, i + 8))
    const w = Math.max(...rows.map((l) => l.length)) * 260
    if (x > 0 && x + w > 2100) {
      y += rowHeight
      x = 0
      rowHeight = 0
    }
    rows.forEach((row, j) =>
      row.forEach((node, i) => {
        node.x = x + w / 2 + (i - (row.length - 1) / 2) * 260
        node.y = y + 100 + j * 195
      }),
    )
    x += w + 30
    rowHeight = Math.max(rowHeight, rows.length * 195 + 40)
  }
}
function projected(o) {
  const { name, mode, vid, allowed, down, speed, mtu, address } = o
  return { name, mode, vid, allowed, down, speed, mtu, address, mac: 'Unknown' }
}
export function construct(
  records,
  chosen,
  { append = null, pop = false, name = 'Imported network', prefix = '' } = {},
) {
  if (records.length > 300 || chosen.length > 600) throw Error('Split the import into smaller sites.')
  const p = empty(name.trim() || 'Imported network')
  const unique = new Set()
  for (const r of records) {
    if (!hostToken.test(r.name) || unique.has(r.name.toLowerCase()))
      throw Error(
        'Use a unique hostname for each device. Use letters, numbers, underscores, dots and hyphens.',
      )
    unique.add(r.name.toLowerCase())
    p.nodes.push({
      id: prefix + r.id,
      type: r.type,
      name: r.name,
      version: r.version,
      target: '',
      ip: r.ip,
      external: false,
      plan: { ...r.plan },
      source: r.source,
    })
  }
  for (const [i, c] of chosen.entries()) {
    const e = {
      id: prefix + 'wire' + i,
      a: prefix + c.a,
      b: prefix + c.b,
      key: c.key,
      rate: 0,
      length: 0,
      source: c.source,
    }
    if (c.ports) {
      e.ports = c.ports.map(projected)
      if (c.ports.some((o) => /^(?:mgmt|management|fxp|em0)/i.test(o.name))) e.plan = { service: 'oob' }
    }
    if (c.plan) e.plan = c.plan
    if (c.peers) e.peers = c.peers
    p.edges.push(e)
  }
  layout(p.nodes, p.edges)
  if (pop && p.nodes.length) {
    const numbers = [...new Set(p.nodes.map((n) => n.source.asn).filter(Boolean))]
    const w = Math.max(...p.nodes.map((n) => n.x)) + 120,
      h = Math.max(...p.nodes.map((n) => n.y)) + 100
    if (h > 10000) throw Error('Split this PoP into smaller sites or use a standard import.')
    p.sites.push({
      ...newSite(0, -10, p.name, '', 2, w, h + 10, prefix + 'site'),
      plan: { kind: 'pop', fabric: 'ibgp', asn: numbers.length === 1 ? numbers[0] : '' },
    })
  }
  if (append) {
    const dx = Math.max(
      0,
      ...append.nodes.map((n) => n.x + 180),
      ...append.sites.map((s) => s.x + s.w + 80),
      ...append.notes.map((n) => n.x + 190),
    )
    return validate({
      ...append,
      nodes: [...append.nodes, ...p.nodes.map((n) => ({ ...n, x: n.x + dx }))],
      sites: [...append.sites, ...p.sites.map((s) => ({ ...s, x: s.x + dx }))],
      edges: append.edges.concat(p.edges),
    })
  }
  return validate(p)
}
