import { sessionStatus } from './import-review.mjs'
import { isWire } from './source.mjs'
import { devices, media } from './catalog.mjs'
import { config, ports } from './settings.mjs'
import { ends, other, isData, managementJack } from './expansion.mjs'
import { siteAt } from './model.mjs'
import { wirelessReview } from './wireless.mjs'

import { integer, vlan, parseVlans, vlanIssue } from './vlan.mjs'
const sessions = (e) =>
  e.key === 'ibgp' || (isWire(media[e.key]) && isData(e) && ['peer', 'a', 'b'].includes(e.plan?.bgp))
export const isNetwork = (n) =>
  ['Gateways', 'Routers', 'Switches', 'Firewalls'].includes(devices[n.type].group)
const typeOf = (n) => devices[n.type]
export const isRadio = (n) => typeOf(n).group === 'Access points'
export function lostDevices(p, outage) {
  const [kind, ...rest] = (outage || '').split(':')
  const key = rest.join(':')
  return new Set(
    p.nodes
      .filter((n) =>
        kind === 'node'
          ? n.id === key
          : kind === 'power'
            ? n.plan?.power === key
            : kind === 'rack' && n.plan?.rack === key,
      )
      .map((n) => n.id),
  )
}
export function failedLink(e, outage, lost) {
  return (
    e.ports?.some((o) => o.down) ||
    lost.has(e.a) ||
    lost.has(e.b) ||
    outage === 'link:' + e.id ||
    (e.plan?.carrier && outage === 'carrier:' + e.plan.carrier)
  )
}
export function failureOptions(p) {
  const unique = (key, values, label) =>
    [...new Set(values.filter(Boolean))].map((v) => [key + ':' + v, label + ' · ' + v])
  return [
    ['', 'Normal operations'],
    ['blackout', 'Production network unavailable'],
    ...unique(
      'power',
      p.nodes.map((n) => n.plan?.power),
      'Power',
    ),
    ...unique(
      'rack',
      p.nodes.map((n) => n.plan?.rack),
      'Rack',
    ),
    ...unique(
      'carrier',
      p.edges.map((e) => e.plan?.carrier),
      'Carrier',
    ),
    ...p.nodes.map((n) => ['node:' + n.id, 'Device · ' + n.name]),
    ...p.edges.map((e) => [
      'link:' + e.id,
      media[e.key].name + ' · ' + [e.a, e.b].map((id) => p.nodes.find((n) => n.id === id).name).join(' ↔ '),
    ]),
  ]
}
// Management traversal follows explicitly dedicated links only. A console target cannot relay management.
export function recovery(p, n, outage = '') {
  const lost = lostDevices(p, outage),
    nodes = new Map(p.nodes.map((o) => [o.id, o]))
  if (lost.has(n.id)) return { state: 'down', message: 'Device itself is unavailable', route: [] }
  const seen = new Map([[n.id, 0]]),
    queue = [{ node: n, route: [n.name], risks: [] }]
  let candidate
  for (const { node, route, risks } of queue) {
    for (const e of p.edges) {
      if (!ends(e, node.id) || failedLink(e, outage, lost)) continue
      const to = nodes.get(other(e, node.id)),
        d = typeOf(to)
      if (seen.get(to.id) === 0) continue
      const plan = config(e, 'edge')
      const next = [...route, to.name],
        problems = [...risks]
      if (e.key === 'cell' && d.tower && typeOf(node).lte) {
        if (!plan.protected || !plan.tested || !plan.carrier)
          problems.push('Verify carrier, private access and failover')
        if (plan.network === '5G' && !typeOf(node).fiveG) continue
        if (
          p.edges.some((l) => l.plan?.bgp === 'external' && plan.carrier && l.plan.carrier === plan.carrier)
        )
          problems.push('Shared production carrier')
      } else if (e.key === 'serial' && node.id === n.id && d.serial) {
        if (
          !integer(plan.serial, 1, d.serial) ||
          p.edges.filter(
            (l) => l.key === 'serial' && ends(l, to.id) && +config(l, 'edge').serial === +plan.serial,
          ).length > 1
        )
          continue
      } else if (media[e.key].rates && plan.service === 'oob') {
        const m = media[e.key]
        if (
          e.length > m.rates[e.rate] ||
          ![node, to].every(
            (a) =>
              managementJack(e, e.a === a.id ? 0 : 1) ||
              (m.optic ? typeOf(a).fspeeds : typeOf(a).speeds).includes(e.rate),
          )
        )
          continue
        const [a, b] = ports(e)
        if (
          a.mac !== b.mac ||
          (a.mode === b.mode && ['access', 'trunk'].includes(a.mode) && a.vid !== b.vid)
        )
          continue
        if (a.mac !== 'Off' && (!a.verified || !b.verified)) problems.push('Unverified MACsec support')
        if (a.mode !== b.mode && ![a.mode, b.mode].includes('unset'))
          problems.push('Check management VLAN tagging')
        if (!d.hub && !d.lte && !d.serial && d.group !== 'Switches') continue
        if (!d.hub && p.edges.some((l) => ends(l, to.id) && isData(l)))
          problems.push(to.name + ' also serves production')
      } else continue
      if (d.hub || d.tower) {
        const r = {
          state: problems.length ? 'review' : 'path',
          message: problems.join(' · ') || 'Dedicated path drawn',
          route: next,
        }
        if (!problems.length) return r
        candidate = r
      } else if ((seen.get(to.id) ?? Infinity) > problems.length) {
        seen.set(to.id, problems.length)
        queue.push({ node: to, route: next, risks: problems })
      }
    }
  }
  return candidate || { state: 'absent', message: 'No independent path drawn', route: [] }
}
// Test each origin against the RFC 4456 client/non-client export rules. No best-path or filter simulation.
export function propagation(nodes, links) {
  const graph = new Map(nodes.map((n) => [n.id, []]))
  for (const e of links.filter(sessions)) {
    if (!graph.has(e.a) || !graph.has(e.b)) continue
    for (const [local, remote] of [
      ['a', 'b'],
      ['b', 'a'],
    ]) {
      graph.get(e[local]).push({ id: e[remote], client: e.plan?.bgp === local })
    }
  }
  const results = []
  for (const origin of nodes) {
    const visited = new Map([[origin.id, 2]]),
      queue = [[origin.id, 2]]
    for (const [id, status] of queue) {
      for (const next of graph.get(id)) {
        if (status === 1 && !next.client) continue
        const rank = graph.get(next.id).some((a) => a.id === id && a.client) ? 2 : 1
        if ((visited.get(next.id) || 0) >= rank) continue
        visited.set(next.id, rank)
        queue.push([next.id, rank])
      }
    }
    results.push({ origin, missing: nodes.filter((n) => !visited.has(n.id)) })
  }
  return results
}
export function popState(p, site, outage = '') {
  const lost = lostDevices(p, outage)
  const members = p.nodes.filter((n) => siteAt(p, n)?.id === site.id && !lost.has(n.id))
  const links = p.edges.filter((e) => {
    if (failedLink(e, outage, lost) || outage === 'blackout' || e.ports?.some((o) => o.down)) return false
    if (e.source?.method === 'bgp') {
      const status = sessionStatus(...[e.a, e.b].map((id) => p.nodes.find((n) => n.id === id)), e)
      if (status.mismatch || !status.complete) return false
    }
    return true
  })
  const routers = members.filter(
    (n) => isNetwork(n) && (n.plan?.role || p.edges.some((e) => sessions(e) && ends(e, n.id))),
  )
  const transits = links.filter(
    (e) =>
      media[e.key].rates &&
      isData(e) &&
      e.plan?.bgp === 'external' &&
      members.some((n) => ends(e, n.id) && isNetwork(n)),
  )
  return { members, routers, links, transits, origins: propagation(routers, links) }
}
export function networkReview(p, add, ipv4) {
  const byID = new Map(p.nodes.map((n) => [n.id, n])),
    used = new Map(),
    ha = new Map()
  const note = (obj, group, title, text, action, refs = [], level = 'warning', related = []) =>
    add(obj.id, level, group, title, text, action, refs, related)
  for (const e of p.edges) {
    const ns = [byID.get(e.a), byID.get(e.b)],
      ds = ns.map(typeOf),
      pair = ns.map((n) => n.name).join(' ↔ '),
      plan = config(e, 'edge')
    const link = (group, title, detail, action, refs = [], severity = 'warning') =>
      note(e, group, title, pair + ' · ' + detail, action, refs, severity, [e.a, e.b])
    if (e.key === 'serial') {
      const idx = ds.findIndex((d) => d.serial)
      if (idx < 0 || ds.every((d) => d.serial))
        link(
          'Management',
          'Console server required',
          'Pick one console server and one target.',
          'Connect an Opengear serial port to the target console. Verify cable pinout, speed and flow control.',
          ['om12', 'om22', 'cm81'],
          'error',
        )
      else {
        const owner = ns[idx],
          cap = ds[idx].serial
        if (!integer(plan.serial, 1, cap))
          link(
            'Management',
            'Invalid serial port',
            'Port ' + plan.serial + ' falls outside 1–' + cap + '.',
            'Choose an unused serial port on ' + owner.name + '.',
            ds[idx].refs,
            'error',
          )
        else if (
          p.edges.some(
            (l) =>
              l !== e &&
              ends(l, owner.id) &&
              l.key === 'serial' &&
              +config(l, 'edge').serial === +plan.serial,
          )
        )
          link(
            'Management',
            'Serial port already used',
            'Two targets share console ' + plan.serial + '.',
            'Move one cable to an unused port and label both ends.',
            ds[idx].refs,
            'error',
          )
      }
      continue
    }
    if (e.key === 'cell') {
      if (
        !ds.some((d) => d.tower) ||
        !ds.some((d) => d.lte) ||
        (plan.network === '5G' && !ds.some((d) => d.fiveG))
      )
        link(
          'Cellular',
          'Unsupported radio path',
          'This link needs a carrier and a compatible ' + plan.network + ' modem.',
          'Use an LTE-equipped Opengear SKU or a separate cellular router. Verify bands, SIM and antenna.',
          ['om12', 'om22', 'cm81'],
          'error',
        )
      else if (!plan.tested || !plan.protected || !plan.carrier)
        link(
          'Cellular',
          'Cellular recovery unverified',
          'Carrier, access protection or failover test is missing.',
          'Name the carrier. Verify the private management path and test recovery after isolating production. Check signal, data cap, power and SIM status.',
          ['om12', 'om22'],
        )
      continue
    }
    if (e.key === 'ibgp') {
      if (!ns.every(isNetwork))
        link(
          'Routing',
          'Check routing endpoints',
          'A session ends at a non-routing profile.',
          'Select two routing-capable devices and verify loopback reachability.',
          ['r4456'],
          'error',
        )
      continue
    }
    if (!isWire(media[e.key])) continue
    if (plan.bgp !== 'none' && plan.service !== 'data')
      link(
        'Routing',
        'Check session purpose',
        'Routing is assigned to a non-production link.',
        'Move production routing to a data link.',
        ['r4456'],
        'error',
      )
    if (sessions(e) && !ns.every(isNetwork))
      link(
        'Routing',
        'Check routing endpoints',
        'A session ends at a non-routing profile.',
        'Select routing-capable endpoints and verify support.',
        ['r4456'],
        'error',
      )
    if (sessions(e) && p.edges.some((l) => l.key === 'ibgp' && ends(l, e.a) && ends(l, e.b)))
      link(
        'Routing',
        'Session drawn twice',
        'The cable and logical link both define iBGP for these peers.',
        'Keep one representation of this relationship. Check the client and reflector roles.',
        ['r4456'],
      )
    if (plan.bgp === 'external' && (!plan.limit || !plan.policy))
      link(
        'Transit',
        'Review BGP safeguards',
        'Missing ' +
          [!plan.policy && 'import/export policy', !plan.limit && 'prefix limit']
            .filter(Boolean)
            .join(' and ') +
          '.',
        'Agree on prefix scope and limits. Check rejects and accepted routes in both directions. Test default-only versus full-table intent.',
        ['r8212', 'r7454'],
      )
    if (!e.ports) continue
    const ps = ports(e),
      [a, b] = ps
    for (const [i, end] of ps.entries()) {
      if (end.name) {
        const key = ns[i].id + '|' + end.name.toLowerCase()
        if (used.has(key))
          link(
            'Interfaces',
            'Port assignment repeated',
            ns[i].name + ' · ' + end.name + ' is already cabled.',
            'Check the front panel and reserve a different physical port.',
            [],
            'error',
          )
        used.set(key, true)
      }
      if (
        e.source &&
        ((end.mode === 'trunk' && (!end.vid || !end.allowed)) || (end.mode === 'access' && !end.vid))
      )
        link(
          'VLAN',
          'Port settings incomplete',
          ns[i].name + ' has implicit or unknown VLAN settings.',
          'Confirm the effective mode, native VLAN and allowed list on this port.',
          ['vlan'],
        )
      else if (
        ['access', 'trunk'].includes(end.mode) &&
        (!vlan(end.vid) || (end.mode === 'trunk' && !parseVlans(end.allowed)))
      )
        link(
          'VLAN',
          'Invalid VLAN definition',
          ns[i].name + ' has an invalid VLAN or range.',
          'Use VLAN IDs 1–4094 and lists like 1,10,20-30.',
          ['vlan'],
          'error',
        )
    }
    if (a.mode !== b.mode && ![a.mode, b.mode].includes('unset'))
      link(
        'VLAN',
        'Port modes differ',
        a.mode + ' meets ' + b.mode + '.',
        'Verify tagging at the handoff. A routed host may intentionally attach to an untagged access port.',
        ['vlan'],
      )
    if (a.mode === b.mode && ['trunk', 'access'].includes(a.mode)) {
      if (a.vid && b.vid && +a.vid !== +b.vid)
        link(
          'VLAN',
          a.mode === 'trunk' ? 'Native VLAN mismatch' : 'Access VLAN mismatch',
          'Untagged frames map to VLAN ' + a.vid + ' and ' + b.vid + '.',
          'Match untagged intent at both ends. Verify ingress classification, MAC learning and the return path.',
          ['vlan'],
          'error',
        )
      if (a.mode === 'trunk') {
        const sets = ps.map((s) => parseVlans(s.allowed))
        if (sets.every(Boolean)) {
          const missing = sets.map((s, i) => [...s].filter((id) => !sets[1 - i].has(id)))
          if (missing.some((arr) => arr.length))
            link(
              'VLAN',
              'Asymmetric allowed VLANs',
              missing
                .map((arr, i) =>
                  arr.length
                    ? ns[1 - i].name + ' omits ' + arr.slice(0, 8).join(', ') + (arr.length > 8 ? '…' : '')
                    : '',
                )
                .filter(Boolean)
                .join('. ') + '.',
              'Compare required VLANs with each allow list. Permit only intended service VLANs on the full path.',
              ['vlan'],
            )
          else if (a.vid && b.vid && +a.vid === +b.vid)
            link(
              'VLAN',
              'Trunk lists agree',
              'Both sides list the same VLANs and native ID.',
              '',
              ['vlan'],
              'pass',
            )
        }
      }
    }
    if ([a.mac, b.mac].includes('Unknown')) continue
    if (a.mac !== b.mac)
      link(
        'MACsec',
        'MACsec peers disagree',
        a.mac + ' meets ' + b.mac + '.',
        'Align encryption intent and cipher suite. Check MACsec Key Agreement (MKA) session state, protected frame counters and MTU. Never put keys in the design.',
        ['macsec'],
        'error',
      )
    else if (a.mac !== 'Off' && !ps.every((s) => s.verified))
      link(
        'MACsec',
        'Confirm port support',
        a.mac + ' is selected but port support is unconfirmed.',
        'Check exact line card, speed, OS, license and MACsec support on both ports. Verify MKA, MTU and fail-closed behavior before cutover.',
        ['macsec'],
      )
  }
  for (const n of p.nodes) {
    const d = typeOf(n),
      cfg = config(n),
      edges = p.edges.filter((e) => ends(e, n.id))
    if (cfg.ha) {
      const key = (siteAt(p, n)?.id || 'global') + '|' + cfg.ha
      if (!ha.has(key)) ha.set(key, [])
      ha.get(key).push(n)
    }
    if (edges.filter((e) => managementJack(e, e.a === n.id ? 0 : 1)).length > 1)
      note(
        n,
        'Interfaces',
        'Check management port count',
        n.name + ' uses multiple dedicated copper management jacks.',
        'Verify physical jack count and port labels on this chassis. Use a separate management switch if appropriate.',
      )
    if (d.fast) {
      const fiber = edges.filter((e) => media[e.key].optic)
      if (
        fiber.filter((e) => e.rate === 100).length > d.fast ||
        fiber.filter((e) => e.rate === 10).length > d.regular
      )
        note(
          n,
          'Capacity',
          'Optical port bank full',
          n.name + ' exceeds a speed-specific port bank.',
          'Verify the 100G and 10G port groups separately before using breakouts.',
          [n.type],
          'error',
        )
    }
    if (d.serial && edges.filter((e) => e.key === 'serial').length > d.serial)
      note(
        n,
        'Management',
        'Console capacity exceeded',
        n.name + ' has only ' + d.serial + ' console ports.',
        'Add a second server or choose a larger chassis.',
        d.refs,
        'error',
      )
    if (d.serial || cfg.critical) {
      const r = recovery(p, n)
      if (r.state === 'absent')
        note(
          n,
          'Management',
          'No independent recovery path',
          n.name + ' cannot reach a dedicated management exit in this design.',
          'Connect a serial console to Opengear or use a dedicated management link. Add an LTE carrier or connect to the Management hub. Test with production isolated.',
          d.refs,
        )
      else if (r.state === 'review')
        note(
          n,
          'Management',
          'Verify recovery independence',
          n.name + ' · ' + r.message + '.',
          'Check for shared carriers, production transit and recovery dependencies. Test a management login with production offline.',
        )
      else note(n, 'Management', 'Recovery path drawn', r.route.join(' → '), '', [], 'pass')
      if (
        cfg.critical &&
        edges.some(
          (e) => e.key === 'serial' && cfg.power && byID.get(other(e, n.id)).plan?.power === cfg.power,
        )
      )
        note(
          n,
          'Management',
          'Shared console power',
          n.name + ' shares its power domain with its console server.',
          'Use independent UPS power and verify that recovery works during loss of one feed.',
        )
    }
  }
  // Test the impact before flagging a console as a common dependency. Redundant exits may still work.
  for (const consoleNode of p.nodes.filter((n) => typeOf(n).serial)) {
    const attached = p.edges
      .filter((e) => e.key === 'serial' && ends(e, consoleNode.id))
      .map((e) => byID.get(other(e, consoleNode.id)))
      .filter((n) => n.plan?.critical)
    if (attached.length < 2) continue
    const dependent = attached.filter(
      (n) =>
        recovery(p, n).state !== 'absent' && recovery(p, n, 'node:' + consoleNode.id).state === 'absent',
    )
    if (dependent.length > 1)
      note(
        consoleNode,
        'Management',
        'Shared recovery dependency',
        consoleNode.name +
          ' is the only modeled recovery path for ' +
          dependent.map((n) => n.name).join(', ') +
          '.',
        'Try losing this console server in Failure drill. Consider a second independent management route with separate power and backhaul.',
        typeOf(consoleNode).refs,
        'warning',
        dependent.map((n) => n.id),
      )
  }
  const identities = new Map()
  for (const members of ha.values()) {
    const n = members[0],
      a = config(n),
      values = members.map((m) => config(m))
    const risk = (title, text, action, level = 'warning') =>
      note(
        n,
        'High availability',
        title,
        a.ha + ' · ' + text,
        action,
        a.kind === 'vrrp' ? ['r9568'] : [],
        level,
        members.slice(1).map((n) => n.id),
      )
    if (members.length < 2) {
      risk(
        'Missing HA peer',
        'Only ' + n.name + ' is assigned.',
        'Assign another device in this site to the same group.',
        'error',
      )
      continue
    }
    if (values.some((v) => v.kind !== a.kind))
      risk(
        'HA modes differ',
        'Members describe different mechanisms.',
        'Align the intended HA method and verify vendor support.',
        'error',
      )
    for (const field of ['power', 'rack']) {
      const domains = values.map((v) => v[field]).filter(Boolean)
      if (domains.length === members.length && new Set(domains).size === 1)
        risk(
          'Shared ' + field + ' domain',
          'All members depend on ' + domains[0] + '.',
          'Separate failure domains and simulate losing ' + domains[0] + ' in Failure drill.',
        )
    }
    if (a.kind === 'vrrp') {
      const identity = [siteAt(p, n)?.id || '', +a.vlan, +a.vrid].join('|')
      if (identities.has(identity))
        risk(
          'VRRP identifier reused',
          'Group ' +
            identities.get(identity) +
            ' also uses router ID ' +
            a.vrid +
            ' on VLAN ' +
            a.vlan +
            '.',
          'Use unique virtual router IDs within a broadcast domain or document layer 2 separation.',
          'error',
        )
      else identities.set(identity, a.ha)
      const priorities = values.map((v) => +v.priority)
      if (
        values.some(
          (v) =>
            !integer(v.vrid, 1, 255) ||
            !integer(v.priority, 1, 255) ||
            !vlan(v.vlan) ||
            ipv4(v.vip) === null,
        )
      )
        risk(
          'Invalid VRRP parameters',
          'Check virtual IP, VLAN, router ID and priority.',
          'Use an IPv4 address, VLAN 1–4094 and VRID and priority 1–255. Reserve 255 for the IP owner.',
          'error',
        )
      else {
        if (values.some((v) => v.vip !== a.vip || +v.vrid !== +a.vrid || +v.vlan !== +a.vlan))
          risk(
            'VRRP identity mismatch',
            'The gateway address, VLAN or router ID differs.',
            'Verify a shared broadcast domain, virtual IP and VRID at every member.',
            'error',
          )
        if (values.some((v, i) => (+v.priority === 255) !== (members[i].ip === v.vip)))
          risk(
            'Check VRRP ownership',
            'Priority 255 must belong to the address owner.',
            'Check the real interface IP. Use priority 1–254 on other routers.',
            'error',
          )
        if (new Set(priorities).size !== values.length)
          risk(
            'Equal VRRP priorities',
            'An address tie-break may decide the election.',
            'Set distinct priorities and validate the intended active router.',
          )
        if (values.some((v) => !v.tracking))
          risk(
            'Check upstream tracking',
            'A live gateway may lose its usable uplink.',
            'Review uplink or route tracking and test an upstream-only failure. Verify failback and preemption timers.',
          )
        if (members.length === 2) {
          const direct = p.edges.find(
            (e) => media[e.key].rates && ends(e, members[0].id) && ends(e, members[1].id) && isData(e),
          )
          if (direct && vlanIssue(direct, a.vlan))
            risk(
              'Check gateway VLAN',
              vlanIssue(direct, a.vlan) + '.',
              'Verify that advertisements reach all members on the same LAN.',
            )
        }
      }
    } else {
      if (a.kind === 'standby' && values.filter((v) => v.state === 'primary').length !== 1)
        risk(
          'HA role conflict',
          'Expected one preferred active unit.',
          'Choose primary and standby intent and check the election procedure.',
          'error',
        )
      if (
        !p.edges.some(
          (e) => e.plan?.service === 'sync' && [e.a, e.b].every((id) => members.some((n) => n.id === id)),
        )
      )
        risk(
          'No HA sync link',
          'No heartbeat or state synchronization connection is drawn.',
          'Design a dedicated sync path and verify split-brain prevention and session recovery on the selected platform.',
        )
      if (new Set(members.map((n) => n.type + n.version)).size > 1)
        risk(
          'Mixed HA profiles',
          'Model or software varies between members.',
          'Confirm the vendor cluster compatibility matrix and rolling upgrade order.',
        )
    }
  }
  for (const s of p.sites.filter((s) => s.plan?.kind === 'pop')) {
    const cfg = config(s, 'site'),
      state = popState(p, s)
    const site = (title, text, action, refs = [], level = 'warning') =>
      note(s, 'ISP PoP', title, s.name + ' · ' + text, action, refs, level)
    if (!integer(cfg.asn, 1, 4294967294) || [23456, 65535].includes(+cfg.asn))
      site(
        'Review local ASN',
        'Enter a usable autonomous system number.',
        'Confirm your assignment and private-AS handling.',
        ['r7454'],
      )
    const carriers = state.transits.map((e) => e.plan.carrier).filter(Boolean)
    if (new Set(carriers).size < 2)
      site(
        'Transit diversity unproven',
        'Fewer than two named upstream carriers.',
        'Add independent eBGP handoffs. Confirm separate entrances, routes and upstream facilities.',
        ['r7454'],
      )
    if (
      state.transits.length > 1 &&
      new Set(state.transits.flatMap((e) => state.routers.filter((n) => ends(e, n.id)).map((n) => n.id)))
        .size === 1
    )
      site(
        'Single transit router',
        'All handoffs depend on one router.',
        'Terminate an upstream on a different router and test loss of either edge.',
        ['r7454'],
      )
    if (state.routers.some((n) => n.plan?.role === 'edge' && !n.plan.critical))
      site(
        'Check edge recovery',
        'An edge router has no recovery requirement.',
        'Mark critical nodes for out-of-band review and test a management path outside production.',
      )
    if (cfg.fabric === 'ibgp') {
      const gap = state.origins.find((x) => x.missing.length)
      if (state.routers.length < 2)
        site(
          'Define internal peers',
          'Mark at least two routers or configure their internal sessions.',
          'Select routing roles and mark cables as iBGP or draw logical iBGP sessions.',
          ['r4456'],
        )
      else if (gap)
        site(
          'iBGP propagation gap',
          gap.origin.name +
            ' cannot advertise through the drawn peer relationships to ' +
            gap.missing.map((n) => n.name).join(', ') +
            '.',
          'Ordinary iBGP peers do not re-advertise iBGP-learned routes to other internal peers. Verify sessions first. Complete the mesh or configure reflector-client relationships, then check next-hop reachability and policy.',
          ['r4456'],
        )
      else
        site(
          'iBGP reflection graph',
          'All modeled origins have an advertisement path. Verify best-path selection, filters and underlay independently.',
          '',
          ['r4456'],
          'pass',
        )
    } else if (cfg.fabric === 'evpn' && (!cfg.esi || !cfg.sh))
      site(
        'EVPN split horizon',
        'Ethernet segment or loop-prevention verification is missing.',
        'Compare Ethernet segment identifiers, designated forwarder election and the encapsulation-specific split horizon procedure. Verify flooded frames do not return to the originating segment.',
        ['r7432'],
      )
    else if (cfg.fabric === 'rip' && !cfg.sh)
      site(
        'RIP split horizon',
        'Review the shared interface and spoke reachability.',
        'Check whether a route would be learned and advertised on the same interface. Verify per-interface behavior and poison reverse. Consider separate logical interfaces on a hub.',
        ['r2453'],
      )
  }
  wirelessReview(p, note)
}
