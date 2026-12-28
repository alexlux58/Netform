import { devices, media } from './catalog.mjs'
import { ports } from './settings.mjs'
import { isData } from './expansion.mjs'
import { methods } from './source.mjs'
const owns = (n, addr) =>
  n.ip === addr || n.source?.interfaces.some((o) => !o.isolated && o.address.split('/')[0] === addr)
export function sessionStatus(a, b, e) {
  const left =
      e?.plan?.remoteA !== undefined
        ? { asn: e.plan.remoteA }
        : a?.source?.peers.find((p) => owns(b, p.ip)),
    right =
      e?.plan?.remoteB !== undefined ? { asn: e.plan.remoteB } : b?.source?.peers.find((p) => owns(a, p.ip))
  const mismatch = !!(
    (left?.asn && b.source?.asn && left.asn !== b.source.asn) ||
    (right?.asn && a.source?.asn && right.asn !== a.source.asn)
  )
  const complete = !!(left?.asn && right?.asn && a.source?.asn && b.source?.asn)
  return { left, right, mismatch, complete }
}
// Find physical links whose removal partitions the drawn graph. Ignore endpoint drops and overlays.
function bridges(p) {
  const graph = new Map(p.nodes.map((n) => [n.id, []]))
  for (const e of p.edges) {
    if (!isData(e) || e.key === 'vpn' || e.ports?.some((o) => o.down)) continue
    graph.get(e.a).push([e.b, e])
    graph.get(e.b).push([e.a, e])
  }
  const time = new Map(),
    low = new Map(),
    cuts = []
  function walk(id, parent) {
    time.set(id, time.size + 1)
    low.set(id, time.get(id))
    for (const [peer, link] of graph.get(id)) {
      if (parent === link.id) continue
      if (!time.has(peer)) {
        walk(peer, link.id)
        low.set(id, Math.min(low.get(id), low.get(peer)))
        if (
          link.source &&
          low.get(peer) > time.get(id) &&
          graph.get(id).length > 1 &&
          graph.get(peer).length > 1
        )
          cuts.push(link)
      } else low.set(id, Math.min(low.get(id), time.get(peer)))
    }
  }
  for (const n of p.nodes) if (!time.has(n.id)) walk(n.id, null)
  return new Set(cuts)
}
export function importReview(p, add, ipv4, subnet) {
  if (!p.nodes.some((n) => n.source) && !p.edges.some((e) => e.source)) return
  const byID = new Map(p.nodes.map((n) => [n.id, n])),
    cuts = bridges(p)
  const seen = new Map()
  for (const n of p.nodes) {
    if (!n.source) continue
    const s = n.source
    if (n.type === 'unmapped')
      add(
        n.id,
        'warning',
        'Inventory',
        'Hardware needs mapping',
        n.name + ' · ' + s.format + ' · ' + (s.model || 'Model not identified') + '.',
        'Confirm the SKU from inventory and choose a hardware profile. Port, power and firmware checks remain incomplete.',
      )
    else if (devices[n.type].os && !n.version)
      add(
        n.id,
        'warning',
        'Firmware',
        'Confirm imported release',
        n.name +
          ' · ' +
          (s.release
            ? 'Release ' + s.release + ' is outside the selected menu.'
            : 'No current release was identified.'),
        'Verify the installed software and select the corresponding release only if it matches. Unsupported builds require a manual review.',
      )
    for (const o of s.interfaces) {
      if (o.isolated || o.down || !o.address) continue
      const ip = o.address.split('/')[0],
        other = seen.get(ip)
      if (other && other.n !== n && !(other.n.ip === ip && n.ip === ip))
        add(
          n.id,
          'warning',
          'Addressing',
          'Repeated interface address',
          n.name +
            ' ' +
            o.name +
            ' and ' +
            other.n.name +
            ' ' +
            other.o.name +
            ' both contain ' +
            ip +
            ' in the import.',
          'Check the routing instance and virtual address ownership. A duplicate on the same segment can send replies to the wrong device.',
          [],
          [other.n.id],
        )
      seen.set(ip, { n, o })
    }
  }
  for (const e of p.edges) {
    if (!e.source) continue
    const a = byID.get(e.a),
      b = byID.get(e.b),
      summary = a.name + ' ↔ ' + b.name + ' · '
    const warn = (title, reason, action, group = 'Topology', level = 'warning', refs = []) =>
      add(e.id, level, group, title, summary + reason, action, refs, [a.id, b.id])
    if (e.source.method === 'bgp') {
      const { left, right, mismatch, complete } = sessionStatus(a, b, e)
      const numbers =
        a.name +
        ' expects AS ' +
        (left?.asn || '?') +
        ' and ' +
        b.name +
        ' reports AS ' +
        (b.source?.asn || '?') +
        '. ' +
        b.name +
        ' expects AS ' +
        (right?.asn || '?') +
        ' and ' +
        a.name +
        ' reports AS ' +
        (a.source?.asn || '?') +
        '.'
      if (mismatch)
        warn(
          'BGP remote AS mismatch',
          numbers,
          'Compare the peer addresses and effective local AS on each side. Check any local-AS override before changing a neighbor. Verify Established state and accepted routes in each direction.',
          'Routing',
          'error',
          ['r7454'],
        )
      if (!complete)
        warn(
          'BGP peer incomplete',
          numbers,
          'Confirm the reverse neighbor and any peer groups. Check both session states, source addresses and next-hop reachability.',
          'Routing',
          'warning',
          ['r7454'],
        )
      if (e.key === 'ebgp' && !e.source.confirmed)
        warn(
          'Verify external BGP policy',
          'An external session is configured. Route filters were not parsed.',
          'Check import and export policy, expected prefixes and limits on each peer. Verify the return route for an allowed service.',
          'Transit',
          'warning',
          ['r8212', 'r7454'],
        )
      continue
    }
    if (e.key === 'vpn') continue
    const [x, y] = ports(e)
    if (
      [x, y].some(
        (o) =>
          (o.address && (o.address.includes('/') ? !subnet(o.address) : ipv4(o.address) === null)) ||
          (o.speed && !/^[1-9]\d{0,6}$/.test(o.speed)) ||
          (o.mtu && !/^[1-9]\d{0,5}$/.test(o.mtu)),
      )
    )
      warn(
        'Check interface values',
        'An address, speed or MTU is invalid.',
        'Use IPv4 or a prefix, an integer Mbps rate and an MTU in bytes. Leave unknown values blank.',
        'Interfaces',
        'error',
      )
    if (x.down || y.down)
      warn(
        'Interface administratively down',
        [x.down && a.name + ' ' + x.name, y.down && b.name + ' ' + y.name].filter(Boolean).join(' and ') +
          ' marked disabled.',
        'Check whether this is an intentional standby. Verify interface state and counters before relying on this path.',
        'Interfaces',
        'error',
      )
    if (x.mtu && y.mtu && +x.mtu !== +y.mtu)
      warn(
        'MTU differs',
        x.mtu + ' and ' + y.mtu + ' bytes configured.',
        'Confirm whether each value applies to an IP packet or a full frame. Check encapsulation overhead and verify large packets in both directions.',
        'Interfaces',
      )
    if (x.speed && y.speed && +x.speed !== +y.speed)
      warn(
        'Configured speeds differ',
        x.speed + ' versus ' + y.speed + ' Mbps.',
        'Compare negotiated speed, autonegotiation and optic support on both ends. Check errors after aligning the intended rates.',
        'Interfaces',
        'error',
      )
    if (e.rate && [x, y].some((o) => o.speed && +o.speed !== e.rate * 1000))
      warn(
        'Cable rate differs from port setting',
        'A configured interface speed differs from the selected rate.',
        'Validate the negotiated rate on both ports and choose the matching cable application.',
        'Interfaces',
      )
    const r = [subnet(x.address), subnet(y.address)]
    if (r.every(Boolean) && [x, y].every((o) => o.mode === 'routed')) {
      const [u, v] = [x, y].map((o) => ipv4(o.address.split('/')[0]))
      if (u < r[1][0] || u > r[1][1] || v < r[0][0] || v > r[0][1])
        warn(
          'Routed peers outside subnet',
          x.address + ' and ' + y.address + ' are not mutually on-link.',
          'Confirm the physical pairing, masks and routing instances. Check the directly connected route and neighbor resolution on both devices.',
          'Addressing',
          'error',
        )
      else if (r[0][1] - r[0][0] !== r[1][1] - r[1][0])
        warn(
          'Routed prefix lengths differ',
          x.address + ' versus ' + y.address + '.',
          'Confirm the intended subnet and compare the connected routes and next hops in both directions.',
          'Addressing',
        )
    }
    if (cuts.has(e))
      warn(
        'Single path between branches',
        'Removing this link separates two parts of the imported topology.',
        'Exclude this cable in Trace path and test a request and reply between opposite sides. Check for missing links in the import before designing a second path on independent infrastructure.',
        'Resilience',
      )
    if (media[e.key].unknown || !e.source.confirmed)
      warn(
        media[e.key].unknown ? 'Cable details unknown' : 'Verify inferred connection',
        methods[e.source.method] +
          '. ' +
          (media[e.key].unknown ? 'No medium or length supplied.' : 'Pairing is unconfirmed.'),
        'Confirm the ports with current neighbor data and patch records. Enter the cable, speed and measured channel length for reach and power checks.',
        'Import',
      )
  }
}
