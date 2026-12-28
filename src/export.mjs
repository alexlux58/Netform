import { evidence } from './source.mjs'
import { devices, media, refs, modes } from './catalog.mjs'
import { failureOptions, recovery } from './network.mjs'
import { config, ports } from './settings.mjs'
import { cableLength, sample } from './geometry.mjs'
import { siteAt } from './model.mjs'
import { database, edgeTitle, trace } from './engine.mjs'

export function save(p, filename, content, mime) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  a.download = p.name.replace(/[^\p{L}\p{N}._ -]/gu, '_') + filename
  a.href = url
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
export function inventory(p) {
  const rows = [
    [
      'Category',
      'Vendor',
      'Model or medium',
      'SKU or optic',
      'Qty',
      'Total length (m)',
      'OS or link speed',
      'Runs (m)',
    ],
  ]
  const devicesByType = new Map(),
    links = new Map()
  for (const n of p.nodes) {
    const d = devices[n.type],
      key = n.type + ':' + n.version
    if (!devicesByType.has(key))
      devicesByType.set(key, [
        d.group,
        d.vendor,
        d.model,
        d.sku || '',
        0,
        '',
        d.os ? d.os + ' ' + (n.version || 'unconfirmed') : '',
        '',
      ])
    devicesByType.get(key)[4]++
  }
  for (const e of p.edges) {
    if (e.key === 'vpn' || media[e.key].unknown) continue
    if (media[e.key].virtual) {
      if (e.key === 'serial')
        rows.push(['Management', '', 'Serial console lead', 'Verify pinout', 1, '', 'RS-232', ''])
      if (e.key === 'cell')
        rows.push(['Management', '', 'Mobile service', '', 1, '', config(e, 'edge').network, ''])
      continue
    }
    const m = media[e.key],
      key = e.key + ':' + e.rate
    if (!links.has(key)) links.set(key, [m.kind, '', m.name, m.optic || 'RJ45', 0, 0, e.rate + ' Gbps', []])
    const row = links.get(key)
    row[4]++
    row[5] += e.length
    row[7].push(e.length)
  }
  for (const kind of ['Patch panel', 'Wiring closet']) {
    const count = p.sites.flatMap((s) => s.floor?.marks || []).filter((m) => m.kind === kind).length
    if (count)
      rows.push(['Floor infrastructure', '', kind, 'Verify dimensions and capacity', count, '', '', ''])
  }
  rows.push(...devicesByType.values())
  for (const row of links.values()) {
    row[5] = +row[5].toFixed(2)
    row[7] = row[7].join(' + ')
    rows.push(row)
    if (row[0] === 'Fiber')
      rows.push(['Optics (verify compatibility)', '', row[3], '', row[4] * 2, '', row[6], ''])
  }
  return rows
    .map((row) => row.map((c) => '"' + String(c).replaceAll('"', '""') + '"').join(','))
    .join('\r\n')
}
export function report(p, checks, t = null) {
  const lines = [
    p.name,
    'Netform design review',
    'Compatibility rules ' +
      database.revision +
      ' · reviewed ' +
      database.reviewed +
      ' · review due ' +
      database.nextReview,
    '',
    p.nodes.length +
      ' devices, ' +
      p.edges.length +
      ' links, ' +
      p.sites.length +
      (p.sites.length === 1 ? ' site.' : ' sites.') +
      ' Offline planning checks only.',
    '',
    'SITES',
  ]
  for (const s of p.sites) lines.push(s.name + '  ' + s.cidr)
  lines.push('', 'DEVICES')
  for (const n of p.nodes) {
    const d = devices[n.type]
    lines.push(
      [
        n.name,
        d.vendor,
        d.sku || d.model,
        n.ip,
        d.os ? d.os + ' ' + (n.version || 'unconfirmed') : '',
        n.target ? 'Planned ' + n.target : '',
        n.external ? 'External power' : '',
      ]
        .filter(Boolean)
        .join('  |  '),
    )
  }
  const join = (...parts) => parts.filter(Boolean).join(' · ')
  const yes = (val) => (val ? 'yes' : 'no')
  lines.push('', 'PLANNING DETAILS')
  if (t?.outage) lines.push('Recovery scenario · ' + failureOptions(p).find(([id]) => id === t.outage)?.[1])
  for (const s of p.sites) {
    const v = config(s, 'site')
    if (v.kind === 'pop')
      lines.push(
        join(
          s.name,
          'AS ' + v.asn,
          { ibgp: 'iBGP reachability', evpn: 'EVPN multihoming', rip: 'RIP split horizon' }[v.fabric],
          v.fabric !== 'ibgp' && 'Review confirmed ' + yes(v.sh),
          v.fabric === 'evpn' && v.esi,
        ),
      )
    const f = s.floor
    if (f) {
      lines.push(
        join(
          s.name,
          f.width + ' × ' + f.depth + ' m',
          f.walls.length + ' walls',
          f.samples.length + ' survey points',
        ),
      )
      for (const m of f.marks || []) lines.push('  ' + join(m.name, m.kind))
      const ns = p.nodes.filter((n) => siteAt(p, n)?.id === s.id)
      f.samples.forEach((pt, i) =>
        lines.push(
          '  Point ' +
            (i + 1) +
            ' · ' +
            {
              gap: 'Outside estimated radii',
              near: 'Within a planning radius',
              wall: 'Wall between point and radio',
            }[sample(f, ns, pt)],
        ),
      )
    }
  }
  for (const n of p.nodes) {
    const v = config(n)
    if (v.role || v.power || v.rack || v.critical)
      lines.push(
        join(
          n.name,
          v.role && 'Routing role ' + v.role,
          v.power && 'Power ' + v.power,
          v.rack && 'Rack ' + v.rack,
          v.critical && 'Independent management required',
        ),
      )
    if (v.ha)
      lines.push(
        join(
          n.name,
          'HA group ' + v.ha,
          v.kind === 'vrrp'
            ? 'VRRP ' +
                v.vrid +
                ' on VLAN ' +
                v.vlan +
                ' · virtual IP ' +
                (v.vip || 'unset') +
                ' · priority ' +
                v.priority +
                ' · tracking ' +
                yes(v.tracking)
            : v.kind === 'standby'
              ? 'Active / standby · ' + v.state
              : 'Active / active',
        ),
      )
    if (v.radio)
      lines.push(
        join(
          n.name,
          v.band + ' GHz',
          'channel ' + v.channel,
          v.width + ' MHz',
          v.region,
          v.security,
          'protected management frames ' + yes(v.pmf),
          v.ssidVlan && 'VLAN ' + v.ssidVlan,
          v.radius + ' m planning radius',
          v.clients + ' clients of ' + v.capacity + ' planned',
          v.mount,
          'surveyed ' + yes(v.survey),
        ),
      )
    if (n.plan?.critical || devices[n.type].serial) {
      const r = recovery(p, n, t?.outage)
      lines.push(join(n.name + ' recovery', r.message, r.route.join(' → ')))
    }
  }
  if (p.nodes.some((n) => n.source)) {
    lines.push(
      '',
      'CONFIGURATION SNAPSHOTS',
      'Interface records preserve imported facts. Current link settings appear below. Check actual forwarding and return paths independently.',
    )
    for (const n of p.nodes.filter((n) => n.source)) {
      const s = n.source
      lines.push(join(n.name, 'Input ' + s.index, s.format, s.model, s.release, s.asn && 'AS ' + s.asn))
      for (const o of s.interfaces)
        lines.push(
          '  ' +
            join(
              o.name,
              o.line && 'line ' + o.line,
              o.address,
              o.mode,
              o.vid && 'VLAN ' + o.vid,
              o.allowed && 'allowed ' + o.allowed,
              o.speed && o.speed + ' Mbps',
              o.mtu && 'MTU ' + o.mtu,
              o.down && 'disabled',
              o.isolated && 'isolated',
            ),
        )
      for (const peer of s.peers)
        lines.push(
          '  ' + join('BGP ' + peer.ip, 'remote AS ' + (peer.asn || '?'), peer.line && 'line ' + peer.line),
        )
    }
  }
  lines.push('', 'LINKS')
  for (const e of p.edges) {
    lines.push(
      edgeTitle(p, e) +
        ' · ' +
        media[e.key].name +
        (e.peers || media[e.key].virtual || media[e.key].unknown
          ? ''
          : ' · ' + e.rate + ' Gbps · ' + e.length + ' m'),
    )
    if (e.source)
      lines.push(
        '  ' +
          evidence(
            e,
            [e.a, e.b].map((id) => p.nodes.find((n) => n.id === id)),
          ),
      )
    const v = config(e, 'edge')
    if (e.source?.method === 'bgp')
      lines.push(
        '  Planned peer AS · A expects ' +
          (v.remoteA || 'unconfirmed') +
          ' · B expects ' +
          (v.remoteB || 'unconfirmed'),
      )
    if (e.key === 'serial') lines.push('  Console port ' + v.serial)
    if (e.key === 'cell')
      lines.push(
        '  ' +
          join(
            v.network,
            v.carrier || 'Carrier unspecified',
            'private path ' + yes(v.protected),
            'recovery tested ' + yes(v.tested),
          ),
      )
    if ((media[e.key].rates || media[e.key].unknown) && v.service !== 'data')
      lines.push(v.service === 'oob' ? '  Out-of-band management' : '  HA synchronization')
    if (v.bgp === 'external')
      lines.push(
        '  ' +
          join(
            'eBGP',
            v.carrier || 'Carrier unspecified',
            'policy ' + yes(v.policy),
            'prefix limits ' + yes(v.limit),
          ),
      )
    else if (e.key === 'ibgp' || v.bgp !== 'none') {
      const name = (end) => p.nodes.find((n) => n.id === e[end]).name
      lines.push(
        '  iBGP · ' +
          (['a', 'b'].includes(v.bgp)
            ? name(v.bgp) + ' reflects for ' + name(v.bgp === 'a' ? 'b' : 'a')
            : 'ordinary peers'),
      )
    }
    if (e.ports)
      ports(e).forEach((s, i) =>
        lines.push(
          '  ' +
            join(
              i ? 'B' : 'A',
              s.name,
              v.service === 'oob' && e.rate === 1 && s.management && 'separate management jack',
              s.mode,
              s.address,
              s.mtu && 'MTU ' + s.mtu,
              s.speed && s.speed + ' Mbps',
              s.down && 'disabled',
              s.mode === 'access' && 'VLAN ' + (s.vid || 'unspecified'),
              s.mode === 'trunk' &&
                'native ' + (s.vid || 'unspecified') + ' · allowed ' + (s.allowed || 'unspecified'),
              'MACsec ' + s.mac,
              s.mac !== 'Off' && 'verified ' + yes(s.verified),
            ),
        ),
      )
    for (const { floor } of p.sites)
      if (floor?.paths.some((path) => path.id === e.id)) {
        const size = cableLength(floor, e)
        if (size)
          lines.push(
            '  Floor estimate · ' +
              size.fixed +
              ' m permanent + ' +
              size.patch +
              ' m patch leads · ' +
              size.total +
              ' m channel',
          )
      }
    e.peers?.forEach((peer) =>
      lines.push(
        '  ' +
          [
            modes[peer.mode],
            peer.ike,
            'Local ' + peer.local,
            'Remote ' + peer.remote,
            peer.route ? 'Route planned' : 'Route missing',
          ].join('  |  '),
      ),
    )
  }
  if (p.notes.length) lines.push('', 'NOTES', ...p.notes.map((n) => n.text))
  if (t?.from && t?.to) {
    const omitted = p.edges.find((e) => e.id === t.omit)
    lines.push(
      '',
      'PATH CHECK',
      'Fewest drawn hops. Forwarding, translation and access rules require independent verification.',
    )
    if (t.vlan) lines.push('VLAN ' + t.vlan)
    if (t.outage) lines.push('Scenario · ' + failureOptions(p).find(([k]) => k === t.outage)?.[1])
    if (omitted)
      lines.push('Simulated link failure · ' + edgeTitle(p, omitted) + ' · ' + media[omitted.key].name)
    for (const [name, src, dst] of [
      ['FORWARD', t.from, t.to],
      ['RETURN', t.to, t.from],
    ]) {
      const describe = (id) => {
        const n = p.nodes.find((d) => d.id === id)
        return n.name + (n.ip ? ' (' + n.ip + ')' : '')
      }
      lines.push('', name + ' · ' + describe(src) + ' → ' + describe(dst))
      const hops = trace(p, src, dst, t.omit, checks, t.vlan, t.outage)
      if (!hops) lines.push('No drawn path')
      else
        hops.forEach((step, i) => {
          lines.push(
            i + 1 + '. ' + step.src.name + ' → ' + step.dst.name + ' · ' + media[step.edge.key].name,
          )
          for (const problem of step.problems) lines.push('   Potential blocker · ' + problem)
          for (const warning of step.warnings) lines.push('   Review · ' + warning)
        })
    }
    lines.push(
      '',
      'Test the actual service in both directions. Compare routing, negotiated selectors, firewall logs and encrypt/decrypt counter changes at each peer.',
    )
  }
  lines.push('', 'REVIEW')
  const cited = new Set()
  for (const r of checks) {
    lines.push('[' + r.level.toUpperCase() + '] ' + r.title, r.summary)
    if (r.action) lines.push(r.action)
    for (const k of r.refs) {
      if (!cited.has(k)) lines.push(refs[k].join(' — '))
      cited.add(k)
    }
    lines.push('')
  }
  lines.push(
    'Verify release notes, exact ports, traffic selectors, policy, translations, return routes and actual application traffic independently. No live packet tests were run.',
  )
  return lines.join('\n')
}
export function diagram(p, b) {
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg')
  // Include label overhang from tight links and parallel tunnels in the export.
  const ink = document.getElementById('network').getBBox()
  if (ink.width && ink.height) b = { x: ink.x, y: ink.y, w: ink.width, h: ink.height }
  svg.setAttribute('viewBox', [b.x - 35, b.y - 35, b.w + 70, b.h + 70].join(' '))
  svg.setAttribute('width', b.w + 70)
  svg.setAttribute('height', b.h + 70)
  const content = document.getElementById('network').cloneNode(true)
  content.removeAttribute('transform')
  content.querySelectorAll('.ui').forEach((el) => el.remove())
  content.querySelectorAll('.wire-highlight').forEach((el) => el.setAttribute('opacity', 0))
  const style = document.createElementNS(ns, 'style')
  style.textContent =
    ':root{font-family:Arial,sans-serif;background:white}.hardware{width:100%;height:100%;overflow:visible}.device-art{filter:drop-shadow(0px 4px 3px #14244120)}'
  svg.append(style, document.querySelector('#paint defs').cloneNode(true), content)
  return new XMLSerializer().serializeToString(svg)
}
