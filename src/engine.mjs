import { importReview } from './import-review.mjs'
import database from './compatibility.json' with { type: 'json' }
import { vlanIssue } from './vlan.mjs'
import { networkReview, failedLink, lostDevices } from './network.mjs'
import { isData, managementJack } from './expansion.mjs'
export { database }
export const matchRule = (type, key) =>
  database.rules.find((r) => r.models.includes(type) && r.check === key)
import { devices, media, mediaRefs, isLeaf, catalogLinks, shortName } from './catalog.mjs'
import { siteAt } from './model.mjs'

export function ipv4(ip) {
  const parts = ip.split('.')
  if (parts.length !== 4 || parts.some((s) => !/^(0|[1-9]\d{0,2})$/.test(s) || +s > 255)) return null
  return parts.reduce((v, s) => 256 * v + Number(s), 0)
}
export function subnet(s) {
  const parts = s.split('/')
  const ip = ipv4(parts[0])
  if (parts.length !== 2 || ip === null || !/^(0|[1-9]\d?)$/.test(parts[1]) || +parts[1] > 32) return null
  const span = 2 ** (32 - Number(parts[1])),
    start = Math.floor(ip / span) * span
  return [start, start + span - 1]
}
const contains = (range, n) => n !== null && range && n >= range[0] && n <= range[1]
const match = (list, ip) => list.split(',').some((s) => contains(subnet(s.trim()), ipv4(ip)))
const prefixes = (s) => s.split(',').map((c) => subnet(c.trim()))
const overlaps = (a, b) => a[0] <= b[1] && a[1] >= b[0]
const compare = (a, b) => {
  const parts = a.replace(/^R/, '').split('.').map(Number),
    other = b.replace(/^R/, '').split('.').map(Number)
  for (let i = 0; i < Math.max(parts.length, other.length); i++) {
    const diff = (parts[i] || 0) - (other[i] || 0)
    if (diff) return diff
  }
  return 0
}
export const edgeNodes = (p, e) => [e.a, e.b].map((id) => p.nodes.find((n) => n.id === id))
export const edgeTitle = (p, e) => edgeNodes(p, e).map(shortName).join(' ↔ ')
export const connected = (p, n) => p.edges.filter((e) => e.a === n.id || e.b === n.id)
export function usage(p, n) {
  const cables = connected(p, n).filter((e) => media[e.key].rates)
  const copper = cables.filter((e) => !media[e.key].optic)
  const loads = copper
    .map((e) => p.nodes.find((o) => o.id === (e.a === n.id ? e.b : e.a)))
    .map((o) => (o.external ? 0 : devices[o.type].watts || 0))
    .filter(Boolean)
  return {
    ports: copper.filter((e) => !managementJack(e, e.a === n.id ? 0 : 1)).length,
    fiber: cables.length - copper.length,
    poe: loads.length,
    budget: Math.round(loads.reduce((a, b) => a + b, 0) * 10) / 10,
  }
}
export function upgradeNote(n) {
  const d = devices[n.type],
    v = n.version,
    t = n.target
  if (!v) return 'Verify the current software before planning an upgrade.'
  if (!t || v === t)
    return d.os === 'MX'
      ? 'Meraki checks include hardware limits and the configured tunnel modes. Select a target to preview a change.'
      : 'Select a target release to plan a change. Check the hardware revision and maintenance build against vendor notes.'
  if (compare(t, v) < 0)
    return 'Downgrade planned. Verify downgrade support, configuration compatibility and backup restore procedures before rolling back.'
  if (n.type === 'quantum' && t === 'R82')
    return v === 'R80.30'
      ? 'R80.30 requires an intermediate release before R82.'
      : 'The R82 release notes list ' +
          v +
          ' as a direct source. Verify the appliance, management server and required hotfixes separately.'
  const guide = matchRule(n.type, 'guide')
  if (guide) return guide.advice
  if (n.type === 'forti')
    return 'Enter the exact source and target builds in Fortinet’s Upgrade Path Tool. Plan a backup and health check at every recommended hop.'
  if (n.type === 'pa')
    return 'Check the supported skip-version path and preferred maintenance builds. Verify content releases, Panorama compatibility and a rollback image.'
  if (d.os === 'Junos')
    return 'Check platform-specific Junos release notes, standard versus extended support and permitted upgrade hops. Save the configuration and verify the recovery image.'
  if (n.type === 'cat')
    return 'Verify the IOS XE upgrade guide for this SKU, boot mode, ROMMON and stack members. Save a recovery image.'
  if (n.type === 'aruba')
    return 'Read the AOS-CX release notes for required intermediate versions and component updates. Preserve the fallback boot bank.'
  if (d.vendor === 'Ubiquiti')
    return 'Verify the UniFi Network application can manage the target firmware. Back up the controller and stage one device first.'
  return 'Review release notes, the upgrade sequence and a rollback plan. Retest management access and connected services on a pilot device.'
}
export function mxProblem(version, peer, model = 'mx85') {
  if (peer.mode === 'policy') return ''
  if (peer.ike !== 'IKEv2') return 'Route-based tunnels on MX require IKEv2.'
  const min = matchRule(model, peer.mode)?.value
  if (!min) return 'No release threshold recorded for this tunnel mode.'
  return compare(version, min) < 0
    ? 'MX ' +
        version +
        ' predates ' +
        (peer.mode === 'static' ? 'static' : 'dynamic') +
        ' route-based IPsec support (MX ' +
        min +
        ').'
    : ''
}

export function review(p) {
  const all = []
  function result(id, level, group, title, summary, action = '', refs = [], related = []) {
    all.push({ id, level, group, title, summary, action, refs: [...new Set(refs)], related })
  }
  const pass = (id, group, title, summary, refs = []) => result(id, 'pass', group, title, summary, '', refs)
  const byId = new Map(p.nodes.map((n) => [n.id, n]))
  for (const [i, site] of p.sites.entries()) {
    if (!site.cidr) continue
    const r = subnet(site.cidr)
    if (!r)
      result(
        site.id,
        'error',
        'Addressing',
        'Invalid site subnet',
        site.name + ' needs an IPv4 network prefix.',
        'Use CIDR notation, e.g. 10.30.0.0/24.',
      )
    else
      for (const other of p.sites.slice(0, i)) {
        const r2 = subnet(other.cidr)
        if (r2 && overlaps(r, r2))
          result(
            site.id,
            'warning',
            'Addressing',
            'Site subnets overlap',
            site.name + ' and ' + other.name + ' share address space.',
            'Renumber before routing between sites, or document translation and isolation.',
            [],
            [other.id],
          )
      }
  }
  const ips = new Map()
  for (const n of p.nodes) {
    const d = devices[n.type],
      label = shortName(n),
      id = n.id,
      use = usage(p, n)
    const issue = (level, group, title, summary, action, refs = catalogLinks(n.type)) =>
      result(id, level, group, title, summary, action, refs)
    if (!connected(p, n).length)
      issue(
        'warning',
        'Topology',
        'Unconnected device',
        label + ' has no links.',
        'Select a cable, then choose the two endpoints.',
        [],
      )
    if (n.ip) {
      const num = ipv4(n.ip),
        site = siteAt(p, n),
        r = subnet(site?.cidr || '')
      if (num === null)
        issue(
          'error',
          'Addressing',
          'Invalid IP address',
          label + ' has an invalid IPv4 address.',
          'Use four numbers from 0 to 255 separated by dots.',
          [],
        )
      else if (ips.has(n.ip))
        result(
          id,
          'warning',
          'Addressing',
          'Repeated IP address',
          label + ' and ' + ips.get(n.ip).name + ' both use ' + n.ip + '.',
          'Check routing domains or assign a unique address.',
          [],
          [ips.get(n.ip).id],
        )
      else if (r && !contains(r, num))
        issue(
          'warning',
          'Addressing',
          'IP outside site subnet',
          label + ' is outside ' + site.cidr + '.',
          'Check the intended management network or update the site boundary.',
          [],
        )
      else if (r && r[1] - r[0] > 1 && r.includes(num))
        issue(
          'error',
          'Addressing',
          'Reserved host address',
          label + ' uses the network or broadcast address in ' + site.cidr + '.',
          'Assign a usable host address.',
          [],
        )
      ips.set(n.ip, n)
    }
    if (n.type !== 'unmapped' && (use.ports > d.ports || use.fiber > d.fiber))
      issue(
        'error',
        'Capacity',
        'Not enough ports',
        label +
          ' uses ' +
          use.ports +
          ' of ' +
          d.ports +
          ' copper and ' +
          use.fiber +
          ' of ' +
          d.fiber +
          ' fiber ports.',
        'Add port capacity or redistribute the links.',
      )
    if ((use.poe > d.poe || use.budget > d.budget) && d.poe)
      issue(
        'error',
        'Power',
        'PoE capacity exceeded',
        label +
          ' reserves ' +
          use.budget +
          ' W of ' +
          d.budget +
          ' W across ' +
          use.poe +
          ' of ' +
          d.poe +
          ' PoE ports.',
        'Move a load to another switch or plan a suitable injector. Check both port count and total power.',
      )
    if (d.budget && use.poe && use.poe <= d.poe && use.budget <= d.budget)
      pass(
        id,
        'Power',
        label + ' · power budget',
        use.budget +
          ' W reserved of ' +
          d.budget +
          ' W for ' +
          use.poe +
          (use.poe === 1 ? ' powered device.' : ' powered devices.'),
        catalogLinks(n.type),
      )
    for (const v of new Set([n.version, n.target].filter(Boolean))) {
      const when = v === n.version ? 'Selected' : 'Proposed'
      for (const rule of database.rules.filter((r) => r.models.includes(n.type))) {
        if (
          (rule.check === 'min' && compare(v, rule.value) < 0) ||
          (rule.check === 'below' && compare(v, rule.value) >= 0)
        ) {
          issue(
            'error',
            'Firmware',
            rule.title,
            when +
              ' ' +
              d.os +
              ' ' +
              v +
              ' on ' +
              label +
              ' violates the ' +
              (rule.check === 'min' ? 'minimum of ' : 'exclusive upper bound of ') +
              rule.value +
              '.',
            rule.advice,
            [rule.source],
          )
        }
      }
    }
    if (n.version && n.target && n.target !== n.version) {
      const hop = matchRule(n.type, 'hop')
      if (hop && hop.value.split(' ').includes(n.version + '>' + n.target))
        issue(
          'error',
          'Upgrade',
          hop.title,
          label + ' cannot jump from ' + n.version + ' to ' + n.target + '.',
          hop.advice,
          [hop.source],
        )
      else
        issue(
          'warning',
          'Upgrade',
          compare(n.target, n.version) < 0 ? 'Review downgrade' : 'Verify upgrade path',
          label + ' · ' + d.os + ' ' + n.version + ' → ' + n.target + '.',
          upgradeNote(n),
        )
    }
  }
  for (const e of p.edges) {
    const ns = [byId.get(e.a), byId.get(e.b)],
      ds = ns.map((n) => devices[n.type]),
      m = media[e.key],
      title = edgeTitle(p, e)
    const issue = (level, group, headline, summary, action, refs = mediaRefs(e.key)) =>
      result(e.id, level, group, headline, summary, action, refs, [e.a, e.b])
    if (m.virtual || m.unknown) continue
    if (e.key !== 'vpn') {
      const max = m.rates[e.rate],
        questionable = e.key === 'cat6' && e.rate === 10
      if (e.length > max) {
        const conditional = questionable && e.length <= 100
        const message =
          m.name +
          ' from ' +
          ns[0].name +
          ' to ' +
          ns[1].name +
          ' is ' +
          e.length +
          ' m, ' +
          Number((e.length - max).toFixed(2)) +
          ' m over the ' +
          max +
          ' m ' +
          (questionable ? 'planning target.' : 'limit.')
        issue(
          conditional ? 'warning' : 'error',
          'Cabling',
          conditional ? 'Qualify this 10G run' : 'Cable length exceeded',
          message,
          questionable
            ? 'For 10G, test for alien crosstalk or specify Cat 6A up to 100 m. Longer runs need a different design.'
            : m.optic
              ? 'Select a longer-reach fiber and matched optics. Verify the optical loss budget end to end.'
              : 'Shorten the channel or move the access switch closer. For longer runs, use a fiber uplink to a local switch. Fiber alone cannot power a remote device.',
        )
      } else if (questionable)
        issue(
          'warning',
          'Cabling',
          'Test Cat 6 at 10G',
          e.length +
            ' m · ' +
            (e.length > 37
              ? 'Above 37 m, performance depends on neighboring cables.'
              : 'A short channel still needs qualification.'),
          'Certify the installed channel for alien crosstalk or use Cat 6A for a new run.',
        )
      else
        pass(
          e.id,
          'Cabling',
          m.name + ' · ' + e.length + ' m / ' + max + ' m',
          title + ' · ' + e.rate + ' Gbps',
          mediaRefs(e.key),
        )
      const bad = ds
        .map((d, i) =>
          ns[i].type === 'unmapped' ||
          managementJack(e, i) ||
          (m.optic ? d.fspeeds : d.speeds).includes(e.rate)
            ? null
            : ns[i].name,
        )
        .filter(Boolean)
      if (bad.length)
        issue(
          'error',
          'Interfaces',
          'Incompatible interface',
          bad.join(' and ') +
            (bad.length === 1 ? ' lacks a modeled ' : ' lack a modeled ') +
            e.rate +
            ' Gbps ' +
            (m.optic ? 'fiber' : 'copper') +
            ' port.',
          'Check the exact port and module. Change the link speed or medium, or select a device with a suitable interface.',
          ds.flatMap((_, i) => catalogLinks(ns[i].type)),
        )
      else if (!ns.some((n) => n.type === 'unmapped'))
        pass(
          e.id,
          'Interfaces',
          e.rate + ' Gbps · ' + (m.optic || 'RJ45'),
          title +
            (managementJack(e, 0) || managementJack(e, 1)
              ? ' · includes a user-confirmed management jack.'
              : ' · both profiles list this interface speed.'),
        )
      ds.forEach((d, i) => {
        if (!d.watts || ns[i].external) return
        if (m.optic || (!ds[1 - i].poe && ns[1 - i].type !== 'unmapped'))
          issue(
            'error',
            'Power',
            'Missing PoE source',
            ns[i].name + ' needs a ' + d.watts + ' W port reservation.',
            'Provide a suitable Power over Ethernet (PoE) switch or injector. Mark external power on the device if supplied separately.',
            ['poe', ...catalogLinks(ns[i].type)],
          )
      })
      continue
    }
    const [a, b] = e.peers
    const references = [
      'mxVPN',
      ...(ns.some((n) => n.type === 'quantum') ? ['cpVPN'] : []),
      ...(ns.some((n) => n.type === 'pa') ? ['paVPN'] : []),
      ...(ns.some((n) => n.type === 'srx') ? ['junVPN'] : []),
    ]
    const vpn = (level, heading, summary, action) =>
      issue(level, 'IPsec VPN', heading, summary, action, references)
    if (a.ike !== b.ike)
      vpn(
        'error',
        'IKE versions differ',
        title + ' selects different Internet Key Exchange versions.',
        'Agree on a common supported IKE version and verify both peers’ proposals.',
      )
    else pass(e.id, 'IPsec VPN', a.ike + ' on both peers', title)
    e.peers.forEach((peer, i) => {
      const n = ns[i]
      if (!peer.route)
        vpn(
          'error',
          'Missing remote route',
          n.name + ' has no planned route to the remote network.',
          'Check the forwarding table, next hop and return route to each protected subnet.',
        )
      if (n.type === 'srx' && peer.mode === 'route') {
        const explicit = peer.local !== '0.0.0.0/0' || peer.remote !== '0.0.0.0/0'
        if (explicit && e.peers[1 - i].mode === 'dynamic')
          vpn(
            'warning',
            'Check Junos traffic selectors',
            'Explicit SRX traffic selectors have restrictions with dynamic routing.',
            'Confirm whether Junos traffic-selector configuration is required. Check routing protocol traffic and tunnel monitoring on st0 before relying on dynamic routes.',
          )
        if (
          [peer.local, peer.remote].some((s) => s.includes(',')) &&
          [n.version, n.target].filter(Boolean).some((v) => compare(v, matchRule('srx', 'terms').value) < 0)
        )
          issue(
            'warning',
            'Firmware',
            'Review Junos selector terms',
            'Review selector terms on releases earlier than Junos OS ' +
              matchRule(n.type, 'terms').value +
              '.',
            matchRule(n.type, 'terms').advice + ' Separate selectors can trigger separate negotiations.',
            ['junVPN'],
          )
      }
      if (ds[i].os !== 'MX') return
      for (const v of new Set([n.version, n.target].filter(Boolean))) {
        const problem = mxProblem(v, peer, n.type)
        if (problem)
          issue(
            'error',
            'Firmware',
            v === n.version ? 'Unsupported MX mode' : 'Target breaks tunnel mode',
            n.name + ' · ' + problem,
            'Verify the actual tunnel type. Use a supported release and IKE mode. Dynamic MX routing requires the documented routing and health-check setup.',
            ['mxVPN', 'mxOS'],
          )
        if (
          peer.mode === 'policy' &&
          peer.ike === 'IKEv2' &&
          compare(v, matchRule(n.type, 'policy').value) >= 0
        )
          issue(
            'warning',
            'Firmware',
            'MX policy behavior changes',
            'MX ' + v + ' prefers a route-based IKEv2 tunnel.',
            'Verify whether the peer explicitly requests policy mode. Check the negotiated selectors and route health after rekey.',
            ['mxVPN'],
          )
      }
    })
    if ((a.mode === 'policy') !== (b.mode === 'policy')) {
      const desc = (peer, i) =>
        ns[i].name + ' uses ' + (peer.mode === 'policy' ? 'policy-based' : 'route-based') + ' VPN'
      vpn(
        'warning',
        'IPsec mode mismatch',
        desc(a, 0) + ' and ' + desc(b, 1) + '.',
        'A tunnel can establish while a narrower traffic selector excludes a host. Compare the negotiated IP ranges with the routes and VPN domains on both sides. Trace the exact host pair, then check translation, access rules and reply counters.' +
          (ns.some((n) => n.type === 'pa') ? ' Verify Palo Alto proxy IDs against the policy peer.' : ''),
      )
    }
    const lists = [a.local, a.remote, b.local, b.remote].map(prefixes)
    if (lists.some((list) => list.some((r) => !r)))
      vpn(
        'warning',
        'Check traffic selectors',
        'One or more IPsec ranges are blank or invalid.',
        'Enter the expected local and remote IPv4 CIDRs on each peer. Separate ranges with commas.',
      )
    else if (
      ![
        [0, 3],
        [1, 2],
      ].every(([i, j]) => lists[i].some((r) => lists[j].some((other) => overlaps(r, other))))
    )
      vpn(
        'error',
        'No common selector',
        title + ' has disjoint local and remote address ranges.',
        'Compare each local VPN domain with the other side’s remote domain. Verify only the intended subnet pairs.',
      )
    else {
      pass(
        e.id,
        'IPsec VPN',
        'Selectors intersect',
        title + ' · at least one shared range in each direction. Trace individual hosts to check coverage.',
      )
      if (
        a.mode === 'policy' &&
        b.mode === 'policy' &&
        lists.some((list) => list.length > 1) &&
        ds.some((d) => d.os === 'MX') &&
        a.ike === 'IKEv2'
      )
        vpn(
          'warning',
          'Check selector grouping',
          'Meraki can aggregate several subnets into one IKEv2 selector pair.',
          'Verify whether the peer accepts this grouping or expects a separate security association per subnet pair. Test every pair.',
        )
    }
  }
  networkReview(p, result, ipv4)
  importReview(p, result, ipv4, subnet)
  const priority = { error: 0, warning: 1, pass: 2 }
  return all.sort((a, b) => priority[a.level] - priority[b.level])
}

// Breadth-first, fewest drawn hops. Do not treat endpoints as routers.
export function path(p, from, to, omit = '', outage = '') {
  const lost = lostDevices(p, outage)
  if (outage === 'blackout' || lost.has(from) || lost.has(to)) return null
  if (!from || !to || from === to) return null
  const queue = [[from, []]],
    seen = new Set([from]),
    byId = new Map(p.nodes.map((n) => [n.id, n]))
  for (const [id, steps] of queue) {
    for (const e of p.edges) {
      if (!isData(e) || failedLink(e, outage, lost) || e.id === omit || (e.a !== id && e.b !== id)) continue
      const next = e.a === id ? e.b : e.a
      if (seen.has(next)) continue
      const hop = [...steps, { edge: e, src: byId.get(id), dst: byId.get(next) }]
      if (next === to) return hop
      if (!isLeaf(byId.get(next))) queue.push([next, hop])
      seen.add(next)
    }
  }
  return null
}
export function trace(p, from, to, omit = '', checks = review(p), vlan = '', outage = '') {
  const hops = path(p, from, to, omit, outage)
  if (!hops) return null
  const source = hops[0].src,
    dest = hops.at(-1).dst
  return hops.map(({ edge, src, dst }) => {
    const problems = [],
      warnings = []
    for (const check of checks) {
      if (check.level === 'pass' || ![edge.id, src.id, dst.id].includes(check.id)) continue
      if (
        check.title === 'Missing remote route' ||
        check.title === 'Target breaks tunnel mode' ||
        check.group === 'Upgrade' ||
        check.summary.startsWith('Proposed ')
      )
        continue
      const notes = check.level === 'error' ? problems : warnings
      notes.push(check.title)
    }
    const vlanError = vlanIssue(edge, vlan)
    if (vlanError)
      (vlanError.includes('missing') || vlanError.includes('tagged') ? problems : warnings).push(vlanError)
    if (edge.key === 'vpn') {
      const [left, right] = src.id === edge.a ? edge.peers : [edge.peers[1], edge.peers[0]]
      if (!left.route) problems.unshift(src.name + ' lacks a route to ' + dest.name)
      for (const [peer, device, local, remote] of [
        [left, src, source, dest],
        [right, dst, dest, source],
      ]) {
        for (const [side, n] of [
          ['local', local],
          ['remote', remote],
        ]) {
          if (ipv4(n.ip) === null) warnings.push('Set a valid IPv4 address on ' + n.name)
          else if (prefixes(peer[side]).every(Boolean) && !match(peer[side], n.ip))
            problems.push(device.name + ' ' + side + ' selector ' + peer[side] + ' excludes ' + n.ip)
        }
      }
    }
    return { edge, src, dst, problems, warnings }
  })
}
