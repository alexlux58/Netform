import { devices, media } from './catalog.mjs'
import { ipv4, subnet, review, database } from './engine.mjs'
import { validate, siteAt } from './model.mjs'
import { config, ports } from './settings.mjs'
import { isWire } from './source.mjs'
import { parseVlans, vlan, vlanIssue, integer } from './vlan.mjs'
import { profiles, portBank, matchPort, slot, hasBank } from './device-profiles.mjs'
import { render } from './render-config.mjs'
const asNumber = (v) => /^[1-9]\d{0,9}$/.test(v) && +v <= 4294967294 && +v !== 65535
const validHost = (v) => /^[A-Za-z](?:[a-zA-Z0-9-]{0,29}[a-zA-Z0-9])?$/.test(v)
export const suggestedHost = (value, index) => {
  const clean = value
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return (clean ? (/^[a-z]/i.test(clean) ? clean : 'n-' + clean) : 'device-' + index)
    .slice(0, 31)
    .replace(/-+$/, '')
}
export const ipPart = (cidr) => cidr.split('/')[0]
const goodAddress = (cidr) => {
  const r = subnet(cidr),
    a = ipPart(cidr),
    v = ipv4(a),
    b = +cidr.split('/')[1]
  return !!(
    r &&
    b > 0 &&
    b <= 31 &&
    v >= 2 ** 24 &&
    v < 224 * 2 ** 24 &&
    !a.startsWith('127.') &&
    (b === 31 || !r.includes(v))
  )
}
const sameSubnet = (a, b) =>
  goodAddress(a) && goodAddress(b) && a !== b && subnet(a).join() === subnet(b).join()
const cleanVlanList = (v) =>
  v
    .trim()
    .replace(/\s*([,-])\s*/g, '$1')
    .toLowerCase()
const add = (map, key, obj) => {
  if (!map.has(key)) map.set(key, [])
  map.get(key).push(obj)
}
function note(row, text, level = 'review') {
  if (!row.notes.some((o) => o.text === text)) row.notes.push({ text, level })
}
const hold = (r, msg) => {
  r.blocked = true
  note(r, msg, 'hold')
}
const skip = (r, msg) => note(r, msg, 'omitted')
const osFor = (node, target) => (target && node.target ? node.target : node.version)
// Reserve explicit ports before picking any vacant slot, including unused interfaces from imports.
function mapPorts(row, edges, labels) {
  const { n, d, profile: f } = row
  const used = new Set((n.source?.interfaces || []).map((o) => slot(o.name)))
  const claimed = new Map()
  for (const e of edges) {
    const i = e.a === n.id ? 0 : 1,
      peer = i ? e.a : e.b,
      other = labels.get(peer)
    if (e.key === 'serial' && f.console) {
      const port = e.plan?.serial || ''
      row.consoles.push({ port, other, valid: /^[1-9][0-9]?$/.test(port) && +port <= d.serial })
      continue
    }
    if (e.key === 'cell') {
      note(
        row,
        'Validate the modem, carrier, private access and return console path separately. No cellular credentials or settings emitted.',
      )
      continue
    }
    if (e.key === 'vpn') {
      const v = e.peers[i]
      row.vpn.push({
        peer: other,
        mode: v.mode,
        ike: v.ike,
        local: v.local,
        remote: v.remote,
        route: v.route,
      })
      skip(
        row,
        'VPN to ' +
          other +
          ' is a review item. Check selectors, routing, negotiation and policy on both peers. No firewall, secret or VPN changes emitted.',
      )
      continue
    }
    const m = media[e.key]
    if (!isWire(m)) continue
    const o = ports(e)[i]
    if (!hasBank(n.type)) {
      if (f.console) note(row, 'Network uplinks and management addresses stay unchanged.')
      continue
    }
    const bank = portBank(n.type, m, e.rate)
    const name = matchPort(n.type, o.name, bank)
    const x = {
      e,
      i,
      peer,
      other,
      bank,
      name,
      raw: o,
      auto: false,
      active: false,
      description: 'to-' + other,
      mode: 'unset',
      address: '',
      vid: '',
      allowed: '',
    }
    row.ports.push(x)
    if (o.name) used.add(slot(name || o.name))
    if (name) add(claimed, slot(name), x)
  }
  for (const c of row.consoles) {
    if (row.consoles.filter((v) => v.port === c.port).length > 1) c.valid = false
    if (!c.valid)
      skip(
        row,
        'A serial assignment is missing, duplicated or outside this console server. Check port numbers 1–' +
          d.serial +
          '.',
      )
  }
  for (const x of row.ports) {
    const { e, raw: o, bank, other } = x
    const omit = (t) => skip(row, other + ' · ' + t)
    if ((e.plan?.service && e.plan.service !== 'data') || o.management) {
      omit('Dedicated management and HA ports stay unchanged. Verify recovery separately.')
      continue
    }
    if (o.down) {
      omit('Disabled port excluded. No port state changes are generated.')
      continue
    }
    if (e.source && !e.source.confirmed) {
      omit('Confirm the imported link before generating port commands.')
      continue
    }
    if ((n.source?.interfaces || []).some((a) => a.isolated && slot(a.name) === slot(o.name))) {
      omit('Isolated, aggregated or multi-address interface requires a separate review.')
      continue
    }
    if (o.name && !x.name) {
      omit('Port does not match this model and medium. Choose a listed interface.')
      continue
    }
    if (!o.name && !n.source && !e.source && !f.mx) {
      x.name = bank.find((id) => !used.has(slot(id))) || ''
      if (x.name) {
        x.auto = true
        used.add(slot(x.name))
      }
    }
    if (!x.name) {
      omit(
        f.mx
          ? 'Choose the actual LAN port ID shown in Dashboard.'
          : 'Assign an available port on the selected model.',
      )
      continue
    }
    if (claimed.get(slot(x.name))?.length > 1) {
      omit('Port ' + x.name + ' is repeated. Assign a unique port before export.')
      continue
    }
    if (e.rate && !(media[e.key].optic ? d.fspeeds : d.speeds)?.includes(e.rate)) {
      omit('Selected rate is outside this model’s port profile.')
      continue
    }
    if (ports(e).some((t) => !['Unknown', 'Off'].includes(t.mac))) {
      omit(
        'MACsec requested. Keep this link out of the draft until both protected endpoints and fail-closed behavior are verified.',
      )
      continue
    }
    if (o.speed || o.mtu)
      note(
        row,
        'Speed and MTU are verification items. Check the negotiated rate, endpoint units and frame overhead.',
      )
    if (o.mode === 'access' || o.mode === 'trunk') {
      if (!e.ports?.[x.i]?.vid || (o.mode === 'trunk' && !e.ports[x.i].allowed))
        note(row, 'Verify the default VLAN values shown in Settings before changing this port.')
      if (!f.switching) {
        omit('Switching mode is outside this renderer.')
        continue
      }
      const allowed = cleanVlanList(o.allowed)
      if (
        !vlan(o.vid) ||
        (o.mode === 'trunk' && (!/^(?:all|[\d,-]+)$/.test(allowed) || !parseVlans(allowed)))
      ) {
        omit('Enter a valid access or native VLAN and, for trunks, the complete allowed list.')
        continue
      }
      if (n.type === 'cat' && +o.vid >= 1002 && +o.vid <= 1005) {
        omit('Choose a non-reserved VLAN on this Catalyst.')
        continue
      }
      if (o.address) {
        omit('A switchport also has a routed address. Resolve the layer 2 / layer 3 intent.')
        continue
      }
      x.mode = o.mode
      x.vid = String(+o.vid)
      if (o.mode === 'trunk') {
        const ids = parseVlans(allowed)
        if (!ids.has(+o.vid)) {
          omit(
            'The native VLAN is excluded from the allowed list. Confirm tagging and untagged traffic intent.',
          )
          continue
        }
        if (f.driver === 'junos' && allowed !== 'all' && ids.size > 128) {
          omit('Verify the large VLAN membership list on the EX switch.')
          continue
        }
        if (allowed !== 'all' && ids.size > 128)
          note(
            row,
            'Large allowed lists do not create VLANs automatically. Verify the VLAN database on both endpoints.',
          )
        x.allowed = f.mx && allowed !== 'all' ? [...ids].join(',') : allowed
        if (x.allowed.length > 240) {
          omit('Allowed list is too long for this renderer. Plan a smaller explicit set.')
          continue
        }
      }
    } else if (o.mode === 'routed') {
      if (!f.routed) {
        omit('Routed physical interfaces are outside this profile.')
        continue
      }
      if (!goodAddress(o.address)) {
        omit('Enter a valid routed IPv4 host and prefix, for example 192.0.2.1/30.')
        continue
      }
      const far = ports(e)[1 - x.i]
      if (far.mode === 'routed' && far.address && !sameSubnet(o.address, far.address)) {
        omit(
          'The routed endpoints do not have distinct usable addresses with a common prefix. Confirm both ends.',
        )
        continue
      }
      x.mode = 'routed'
      x.address = o.address
    } else if (o.address) {
      omit('Choose Routed before assigning an IPv4 prefix.')
      continue
    } else if (f.mx) {
      omit('Set access or trunk mode and the VLAN in Dashboard port settings.')
      continue
    } else
      note(
        row,
        'Unspecified ports receive descriptions only. Choose access, trunk or routed mode for additional commands.',
      )
    x.active = true
  }
  if (row.ports.some((x) => x.auto && x.active))
    note(
      row,
      'Proposed ports appear in this draft. Confirm the physical mapping against the actual chassis and patch records.',
    )
  if (row.ports.some((x) => x.active && x.mode === 'trunk'))
    note(
      row,
      'Compare the complete allowed list with the existing trunk and every required management VLAN. A replacement list can interrupt access.',
    )
  if (f.driver === 'junos' && f.switching)
    note(
      row,
      'Match generated NF VLAN names to the existing Junos database. Verify member lists, native VLAN and the default VLAN before merging.',
    )
  if (f.radio && row.plan.radio) {
    const c = row.plan
    if (
      c.band === '6' ||
      c.channel === 'auto' ||
      c.region === 'unset' ||
      row.checks.some(
        (t) => t.group === 'Wi-Fi' && (t.level === 'error' || t.title === 'Review channel width'),
      )
    )
      skip(
        row,
        'Radio override omitted. Use a confirmed region, valid fixed 2.4 or 5 GHz channel and supported width.',
      )
    else {
      row.radio = { band: c.band, channel: c.channel, width: c.width }
      note(
        row,
        'Review the manual radio override, regulatory domain, SSID and security in Dashboard. The plan includes 5 GHz widths through 80 MHz only.',
      )
    }
  }
  if (row.ports.some((x) => x.mode === 'routed' && x.active) && ['eos', 'ios'].includes(f.driver))
    note(
      row,
      'Changing a switchport to a routed interface can remove Layer 2 settings. Back up the port and verify management reachability independently.',
    )
  if (f.driver === 'forti')
    note(
      row,
      'Confirm each internal port is standalone and uses static addressing. No hardware switch members, virtual domains or DHCP modes are changed.',
    )
  if (f.driver === 'ros')
    note(
      row,
      'RouterOS add commands create new objects. Inspect existing addresses and sessions before using a line twice.',
    )
}

function addressChecks(rows, nodes) {
  const assigned = new Map()
  for (const row of rows) {
    const { plan, profile } = row
    for (const x of row.ports) if (x.active && x.address) add(assigned, ipPart(x.address), { row, x })
    if (profile.svi && (plan.sviAddress || plan.sviVlan)) {
      if (
        vlan(plan.sviVlan) &&
        !(row.n.type === 'cat' && +plan.sviVlan >= 1002 && +plan.sviVlan <= 1005) &&
        goodAddress(plan.sviAddress) &&
        +plan.sviAddress.split('/')[1] < 31
      ) {
        row.svi = { vid: String(+plan.sviVlan), address: plan.sviAddress }
        add(assigned, ipPart(row.svi.address), { row })
        note(
          row,
          'Verify this VLAN exists on the management path and the new address has a return route. No gateway or route change is included.',
        )
      } else
        skip(
          row,
          'VLAN interface omitted. Specify a valid VLAN and usable IPv4 address with a /1–/30 prefix.',
        )
    }
  }
  for (const [ip, entries] of assigned) {
    for (const { row, x } of entries) {
      if (
        entries.length > 1 ||
        nodes.some(
          (n) =>
            n.id !== row.n.id &&
            (n.ip === ip ||
              n.source?.interfaces.some((i) => !i.isolated && !i.down && ipPart(i.address) === ip)),
        )
      ) {
        skip(
          row,
          'Address ' + ip + ' is assigned more than once. Check ownership and the routing instance.',
        )
        if (x) x.active = false
        else row.svi = null
      }
    }
  }
  for (const row of rows)
    if (
      row.n.ip &&
      ipPart(row.svi?.address || '') !== row.n.ip &&
      !row.ports.some((x) => x.active && ipPart(x.address) === row.n.ip)
    )
      note(
        row,
        'The canvas IPv4 address is a device label. Assign a prefix to a specific interface to include it in the configuration.',
      )
}
// Only render a matching pair with a modeled, continuous gateway VLAN.
function gatewayChecks(rows, p) {
  const groups = new Map()
  for (const r of rows) if (r.plan.ha) add(groups, JSON.stringify([siteAt(p, r.n)?.id, r.plan.ha]), r)
  for (const pair of groups.values()) {
    const eligible = pair.filter((r) => r.n.type === 'arista' && r.plan.kind === 'vrrp')
    if (!eligible.length) continue
    const [a, b] = pair,
      v = a.plan
    const ok =
      pair.length === 2 &&
      eligible.length === 2 &&
      integer(v.vrid, 1, 255) &&
      vlan(v.vlan) &&
      +a.plan.priority !== +b.plan.priority &&
      ipv4(v.vip) !== null &&
      pair.every(
        (r) =>
          !r.blocked &&
          r.svi &&
          r.svi.vid === v.vlan &&
          r.plan.vlan === v.vlan &&
          r.plan.vrid === v.vrid &&
          r.plan.vip === v.vip &&
          integer(r.plan.priority, 1, 254) &&
          sameSubnet(r.svi.address, v.vip + '/' + a.svi.address.split('/')[1]) &&
          !r.checks.some((c) => c.group === 'High availability' && c.level === 'error') &&
          r.ports.some((x) => x.active && x.peer === (r === a ? b : a).id && !vlanIssue(x.e, v.vlan)),
      ) &&
      !p.nodes.some((n) => n.ip === v.vip) &&
      !rows.some(
        (r) =>
          (r.svi && ipPart(r.svi.address) === v.vip) || r.ports.some((x) => ipPart(x.address) === v.vip),
      )
    for (const r of eligible) {
      if (!ok) {
        skip(
          r,
          'VRRP requires a matched EOS pair, separate VLAN interface addresses, a shared virtual address, distinct priorities and a verified common VLAN.',
        )
        continue
      }
      r.vrrp = { id: +v.vrid, priority: +r.plan.priority, vip: v.vip }
      note(
        r,
        'VRRPv3 can start an election immediately. Confirm the broadcast domain, existing virtual routers, tracking and failover before use. Tracking commands are omitted.',
      )
    }
  }
}
function routeChecks(rows, p) {
  const byId = new Map(rows.map((r) => [r.n.id, r]))
  const seen = new Set()
  for (const e of p.edges) {
    const external = e.key === 'ebgp' || e.plan?.bgp === 'external'
    if (!external && e.key !== 'ibgp' && !['peer', 'a', 'b'].includes(e.plan?.bgp)) continue
    const pair = [e.a, e.b].map((id) => byId.get(id)),
      [a, b] = pair
    const omit = (t) =>
      pair.forEach((r, i) => {
        if (r) skip(r, 'BGP with ' + (pair[1 - i]?.host || 'peer') + ' · ' + t)
      })
    if (external) {
      omit('External routing policy, filtering and prefix limits must be designed separately.')
      continue
    }
    if (!pair.every((r) => r?.profile.bgp && !r.blocked)) {
      omit('Both devices need supported internal routing profiles.')
      continue
    }
    if (e.source && !e.source.confirmed) {
      omit('Confirm the imported session.')
      continue
    }
    if (
      !asNumber(a.asn) ||
      a.asn !== b.asn ||
      (e.plan?.remoteA && e.plan.remoteA !== b.asn) ||
      (e.plan?.remoteB && e.plan.remoteB !== a.asn) ||
      (e.source?.method === 'bgp' && (!e.plan?.remoteA || !e.plan.remoteB))
    ) {
      omit('Confirm matching local and expected remote autonomous system numbers.')
      continue
    }
    const link = (r) =>
      r.ports.find(
        (x) => x.peer === (r === a ? e.b : e.a) && x.active && x.address && (e.key === 'ibgp' || x.e === e),
      )
    const left = link(a),
      right = link(b)
    if (!left || !right || left.e !== right.e || !sameSubnet(left.address, right.address)) {
      omit(
        'Set directly connected routed IPv4 prefixes on both ends. Loopback and multihop sessions need separate design.',
      )
      continue
    }
    if (
      e.source?.method === 'bgp' &&
      !pair.every((r, i) =>
        r.n.source?.peers.some((peer) => peer.ip === ipPart(i ? left.address : right.address)),
      )
    ) {
      omit('The imported peer uses a different address from the direct link. Verify the update source.')
      continue
    }
    if (['a', 'b'].includes(e.plan?.bgp)) {
      omit('Route reflection needs an explicit cluster plan and client policy.')
      continue
    }
    const id = [e.a, e.b].sort().join('|')
    if (seen.has(id)) continue
    seen.add(id)
    for (const [r, other] of [
      [a, right],
      [b, left],
    ]) {
      r.sessions.push({ remote: ipPart(other.address), asn: r.asn })
      note(
        r,
        'Internal BGP uses directly connected addresses only. Verify routing is enabled, current processes, inbound and outbound policy, authentication and next hops.',
      )
    }
  }
}
export function generate(input, stage = 'current') {
  const p = validate(input),
    target = stage === 'target'
  const selected = { ...p, nodes: p.nodes.map((n) => ({ ...n, version: osFor(n, target), target: '' })) }
  const checks = review(selected)
  if (target) checks.push(...review(p).filter((c) => c.group === 'Upgrade'))
  const rows = [],
    byHost = new Map(),
    labels = new Map(),
    links = new Map()
  for (const e of p.edges) {
    add(links, e.a, e)
    add(links, e.b, e)
  }
  for (const [index, n] of p.nodes.entries()) {
    const plan = config(n),
      host = plan.hostname || suggestedHost(n.name, index + 1)
    labels.set(n.id, validHost(host) ? host : 'device-' + (index + 1))
    const d = devices[n.type],
      profile = profiles[n.type] || {
        label: 'No renderer',
        check: 'Map the device to a supported model.',
        sources: [],
      }
    if (d.vendor === 'Generic' && n.type !== 'unmapped') continue
    const version = osFor(n, target),
      site = siteAt(p, n),
      edges = links.get(n.id) || []
    const asn = plan.routingAs || n.source?.asn || (site?.plan?.kind === 'pop' ? site.plan.asn : '') || ''
    const related = checks.filter(
      (c) =>
        c.level !== 'pass' &&
        (c.id === n.id || edges.some((e) => e.id === c.id) || c.related.includes(n.id)),
    )
    const r = {
      id: n.id,
      n,
      d,
      profile,
      plan,
      version,
      host,
      asn,
      kind: profile.kind || 'CLI',
      ports: [],
      consoles: [],
      vpn: [],
      sessions: [],
      notes: [],
      checks: related,
      blocked: false,
      body: '',
      file: '',
      svi: null,
    }
    rows.push(r)
    if (!profile.driver) {
      hold(r, 'Map this hardware to a supported model before exporting.')
      continue
    }
    if (!validHost(host))
      hold(
        r,
        'Use a unique hostname of 1–31 letters, digits or hyphens. Start with a letter and end with a letter or digit.',
      )
    else add(byHost, host.toLowerCase(), r)
    if (!plan.hostname && host !== n.name)
      note(
        r,
        'Proposed hostname ' + host + ' is derived from the device label. Verify the name before use.',
      )
    if (!version || !d.versions.includes(version))
      hold(r, 'Choose a confirmed software version for this model.')
    if (related.some((c) => c.id === n.id && c.level === 'error' && c.group === 'Firmware'))
      hold(r, 'The hardware and selected release conflict. Resolve the firmware finding first.')
    if (related.some((c) => c.id === n.id && c.group === 'Upgrade' && c.level === 'error'))
      note(r, 'The target is an end state. Review the required upgrade sequence separately.')
    if (plan.ha && !(n.type === 'arista' && plan.kind === 'vrrp'))
      skip(
        r,
        'HA and VRRP are design intent only. Verify the election, state synchronization, tracking and failover paths independently.',
      )
    if (profile.kind === 'Worksheet')
      note(
        r,
        'Enter these values in the controller after verifying its version and site. This worksheet has no upload schema.',
      )
    if (r.kind === 'API')
      note(
        r,
        'Use each JSON body only with the indicated Dashboard operation after verifying the device and network. Identifiers are placeholders.',
      )
    if (n.source)
      note(
        r,
        'Only mapped, reviewed design links are considered. This is a partial reconstruction. Unlinked imported interfaces and original policy are not reproduced.',
      )
    if (profile.driver === 'ros')
      note(
        r,
        version === '7.20'
          ? 'RouterOS 7.20 uses an explicit BGP instance.'
          : 'This RouterOS release uses per-connection AS settings for the modeled BGP peer.',
      )
  }
  for (const group of byHost.values())
    if (group.length > 1)
      for (const r of group)
        hold(r, 'The generated hostname is duplicated. Enter a different hostname in Settings.')
  for (const r of rows) mapPorts(r, links.get(r.id) || [], labels)
  addressChecks(rows, p.nodes)
  gatewayChecks(rows, p)
  routeChecks(rows, p)
  for (const [i, r] of rows.entries()) {
    if (r.blocked) continue
    const tag = r.d.sku || r.d.model
    r.file =
      String(i + 1).padStart(3, '0') +
      '-' +
      r.host +
      '-' +
      tag.replace(/[^A-Za-z0-9-]/g, '') +
      '-' +
      r.version +
      '.' +
      r.profile.ext
    r.body = render(r)
  }
  return {
    rows,
    stage: target ? 'target' : 'current',
    revision: database.revision,
    excluded: p.nodes.length - rows.length,
  }
}

export function assignPorts(p, rows) {
  const names = new Map()
  for (const r of rows)
    for (const x of r.ports) if (x.active && x.auto) names.set(x.e.id + '|' + x.i, x.name)
  return {
    ...p,
    edges: p.edges.map((e) => {
      if (![0, 1].some((i) => names.has(e.id + '|' + i))) return e
      return {
        ...e,
        ports: [0, 1].map((i) => {
          const name = names.get(e.id + '|' + i),
            old = e.ports?.[i] || {}
          return name ? { ...old, name } : old
        }),
      }
    }),
  }
}
