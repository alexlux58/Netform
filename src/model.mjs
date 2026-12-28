import { readSource } from './source.mjs'
import { linkKind } from './expansion.mjs'
import { readSettings } from './settings.mjs'
import { devices, media } from './catalog.mjs'
export const uid = () => crypto.randomUUID?.() || 'k' + Math.random().toString(36).slice(2)
export const colors = ['#3f76d6', '#7954ce', '#139381', '#be7437', '#af527f']
export const empty = (name = 'Untitled network') => ({
  format: 'netform-1',
  name,
  nodes: [],
  edges: [],
  sites: [],
  notes: [],
})
export const siteAt = (p, d) =>
  p.sites.find((s) => d.x >= s.x && d.y >= s.y && d.x <= s.x + s.w && d.y <= s.y + s.h)
export function newNode(type, x, y, ip = '', name = '', id = uid()) {
  const d = devices[type]
  return {
    id,
    type,
    x,
    y,
    name: name || d.label || d.model,
    ip,
    version: d.version || '',
    target: '',
    external: false,
  }
}
export function newEdge(p, a, b, key = 'cat6', length = 10, id = uid()) {
  const m = media[key],
    edge = { id, a, b, key, length, rate: m.rates ? +Object.keys(m.rates)[0] : 0 }
  if (key === 'vpn') {
    const nodes = [a, b].map((k) => p.nodes.find((n) => n.id === k))
    edge.peers = nodes.map((n, i) => {
      const mode = devices[n.type].modes?.[0] || 'route'
      const sel = (d) => (mode === 'policy' ? siteAt(p, d)?.cidr || '' : '0.0.0.0/0')
      return { mode, ike: 'IKEv2', local: sel(n), remote: sel(nodes[1 - i]), route: true }
    })
  }
  return edge
}
export function newSite(x, y, name = 'New site', cidr = '', color = 0, w = 326, h = 550, id = uid()) {
  return { id, x, y, name, cidr, color, w, h }
}
export const templates = [
  ['office', 'Office & Branch', 'Compare IPsec peers and trace a uniFLOW print job.'],
  ['campus', 'School Campus', 'Size a fiber run between two school buildings.'],
  ['home', 'Home Network', 'Plan a home gateway, wireless coverage and cameras.'],
  ['pop', 'ISP PoP', 'Test split horizon, redundant gateways, MACsec and LTE recovery.'],
  ['floor', 'Wi-Fi Office', 'Place radios, draw walls and measure cable routes on a scaled plan.'],
  ['config', 'Configuration Lab', 'Export six vendor drafts and compare RouterOS releases.'],
  ['blank', 'Blank canvas', 'Start with an empty workspace.'],
]
export function template(id) {
  const t = templates.find((x) => x[0] === id)
  if (!t || id === 'blank') return empty()
  const p = empty(t[1])
  const node = (id, type, x, y, ip, name) => p.nodes.push(newNode(type, x, y, ip, name, id))
  const link = (a, b, l, key = 'cat6') => p.edges.push(newEdge(p, a, b, key, l, a + '-' + b))
  if (id === 'config') {
    node('router', 'ccr', 130, 120, '192.0.2.0', 'edge-west')
    node('pe', 'mx204', 415, 120, '192.0.2.1', 'edge-east')
    node('core', 'arista', 700, 120, '192.0.2.3', 'core-01')
    node('console', 'om1208l', 130, 360, '', 'console-01')
    node('access', 'ms', 415, 360, '', 'access-02')
    node('dist', 'cat', 700, 360, '10.20.10.2', 'access-01')
    for (const n of p.nodes.slice(0, 3)) n.plan = { routingAs: '64512' }
    p.nodes[0].target = '7.20'
    p.nodes[5].plan = { sviVlan: '10', sviAddress: '10.20.10.2/24' }
    const routed = (name, i) => ({ name, mode: 'routed', address: '192.0.2.' + i + '/31' })
    const trunk = (name) => ({ name, mode: 'trunk', vid: '10', allowed: '10,20,30' })
    const wire = (a, b, key, rate, ends, session = false) => {
      link(a, b, 10, key)
      Object.assign(p.edges.at(-1), { rate, ports: ends, ...(session ? { plan: { bgp: 'peer' } } : {}) })
    }
    wire('router', 'pe', 'om4', 10, [routed('sfp-sfpplus1', 0), routed('xe-0/1/0', 1)], true)
    wire('pe', 'core', 'om4', 10, [routed('xe-0/1/1', 2), routed('Ethernet1', 3)], true)
    wire('core', 'dist', 'om4', 10, [trunk('Ethernet3'), trunk('TenGigabitEthernet1/1/1')])
    wire('dist', 'access', 'cat6', 1, [trunk('GigabitEthernet1/0/12'), trunk('1')])
    link('console', 'router', 0, 'serial')
    p.edges.at(-1).plan = { serial: '2' }
    return p
  }
  if (id === 'pop') {
    p.sites.push({
      ...newSite(0, 0, 'Metro PoP', '10.70.0.0/24', 0, 784, 560, 'pop1'),
      plan: { kind: 'pop', asn: '64512', fabric: 'ibgp' },
    })
    const place = (id, type, x, y, name, ip, plan = {}) =>
      p.nodes.push({ ...newNode(type, x, y, ip ? '10.70.0.' + ip : '', name, id), plan })
    const wire = (a, b, key, plan, length = 5, ports) => {
      link(a, b, length, key)
      Object.assign(p.edges.at(-1), { plan }, ports ? { ports } : {})
    }
    place('isp1', 'transit', 106, 106, 'Transit A')
    place('sim', 'sim', 392, 106, 'LTE carrier')
    place('isp2', 'transit', 678, 106, 'Transit B')
    place('pe1', 'mx204', 106, 280, 'MX204 West', 1, { role: 'edge', power: 'Feed A', critical: true })
    place('og', 'om1208l', 392, 280, 'Opengear OM1208-L', 8, { power: 'UPS' })
    place('pe2', 'mx204', 678, 280, 'MX204 East', 2, { role: 'edge', power: 'Feed B', critical: true })
    const pair = {
      kind: 'vrrp',
      ha: 'Gateway',
      vlan: '120',
      vip: '10.70.0.254',
      vrid: '12',
      role: 'core',
      tracking: true,
      power: 'Feed A',
    }
    place('sw1', 'arista', 106, 462, 'Arista West', 3, { ...pair, priority: '120' })
    place('sw2', 'arista', 678, 462, 'Arista East', 4, { ...pair, priority: '100' })
    for (const i of [1, 2]) {
      wire(
        'isp' + i,
        'pe' + i,
        'lr4',
        { bgp: 'external', carrier: 'Transit ' + i, policy: true, limit: true },
        800,
      )
      wire('pe' + i, 'sw' + i, 'om4', { bgp: 'peer' }, 15)
      wire('og', 'pe' + i, 'serial', { serial: String(i) })
    }
    wire('og', 'sim', 'cell', { carrier: 'Mobile A', protected: true, tested: true })
    const end = { mode: 'trunk', allowed: '1,120', mac: 'GCM-AES-128', verified: false }
    wire('sw1', 'sw2', 'om4', { bgp: 'peer' }, 30, [
      { ...end, name: 'Ethernet1' },
      { ...end, name: 'Ethernet1' },
    ])
    return p
  }
  if (id === 'floor') {
    const site = newSite(0, 0, 'Studio floor', '10.40.0.0/24', 2, 580, 545, 'studio')
    site.floor = {
      width: 36,
      depth: 20,
      image: '',
      pins: [
        { id: 'gw', x: 0.12, y: 0.13 },
        { id: 'closet', x: 0.14, y: 0.27 },
        { id: 'east', x: 0.62, y: 0.5 },
        { id: 'west', x: 0.27, y: 0.52 },
      ],
      walls: [
        { a: { x: 0.5, y: 0 }, b: { x: 0.5, y: 0.4 } },
        { a: { x: 0.5, y: 0.63 }, b: { x: 0.5, y: 1 } },
        { a: { x: 0.72, y: 0.34 }, b: { x: 1, y: 0.34 } },
      ],
      samples: [
        { x: 0.91, y: 0.18 },
        { x: 0.36, y: 0.64 },
      ],
      paths: [],
    }
    p.sites.push(site)
    node('gw', 'mx85', 290, 100, '10.40.0.1')
    node('closet', 'cat', 290, 260, '10.40.0.2')
    node('west', 'u7', 135, 440, '10.40.0.3', 'AP West')
    node('east', 'cw', 445, 440, '10.40.0.4', 'AP East')
    for (const n of p.nodes.slice(-2))
      n.plan = {
        radio: true,
        region: 'US',
        channel: '36',
        width: '40',
        ssidVlan: '20',
        radius: '9',
        survey: false,
      }
    const trunk = { mode: 'trunk', allowed: '1,20' }
    link('gw', 'closet', 6)
    p.edges[0].ports = [trunk, { ...trunk, allowed: '1,30' }]
    link('closet', 'west', 14)
    link('closet', 'east', 24)
    for (const e of p.edges.slice(-2)) e.ports = [trunk, trunk]
    return p
  }
  if (id === 'home') {
    p.sites.push(newSite(0, 0, 'Home', '192.168.1.0/24', 2, 548, 550, 'house'))
    node('gateway', 'udm', 274, 110, '192.168.1.1')
    node('switch', 'lite', 274, 278, '192.168.1.2')
    node('ap', 'u6', 96, 456, '192.168.1.3')
    node('pc', 'workstation', 274, 456, '192.168.1.12')
    node('cam', 'camera', 452, 456, '192.168.1.30')
    link('gateway', 'switch', 3, 'cat6a')
    link('switch', 'ap', 24)
    link('switch', 'pc', 12)
    link('switch', 'cam', 32, 'cat5e')
  } else {
    const office = id === 'office'
    p.sites.push(
      newSite(0, 0, office ? 'Main Office' : 'Administration', '10.10.0.0/24', 0, 326, 550, 'left'),
      newSite(358, 0, office ? 'Branch Office' : 'Science Building', '10.20.0.0/24', 1, 326, 550, 'right'),
    )
    node('a', office ? 'mx85' : 'cat', 163, 111, '10.10.0.1', office ? '' : 'Core switch')
    node('b', office ? 'quantum' : 'aruba', 521, 111, '10.20.0.1', office ? '' : 'Building switch')
    node('c', office ? 'cat' : 'ms', 163, 277, '10.10.0.2')
    node('d', office ? 'aruba' : 'cat', 521, 277, '10.20.0.2')
    node('e', 'mr', 83, 454, '10.10.0.10')
    node('f', 'server', 243, 454, '10.10.0.20', office ? 'uniFLOW Server' : 'File server')
    node('g', office ? 'printer' : 'u6', 441, 454, '10.20.0.50', office ? 'Office Printer' : '')
    node('h', 'workstation', 601, 454, '10.20.0.60')
    link('a', 'b', office ? 0 : 355, office ? 'vpn' : 'om3')
    if (office) p.edges[0].peers[1].local = '10.20.0.0/27'
    link('a', 'c', 5, 'cat6a')
    link('b', 'd', office ? 8 : 24, office ? 'cat6a' : 'om4')
    link('c', 'e', office ? 118 : 58)
    link('c', 'f', 12)
    link('d', 'g', 35)
    link('d', 'h', 22)
  }
  return p
}

// Normalize imported files to a new object. Labels are always rendered as text.
export function validate(p) {
  const guard = (ok, msg = 'Invalid or unsupported design file.') => {
    if (!ok) throw new Error(msg)
  }
  const str = (s, n = 64) => {
    guard(typeof s === 'string' && s.length <= n)
    return s
  }
  const num = (x, min = -1e5, max = 1e5) => {
    guard(Number.isFinite(x) && x >= min && x <= max)
    return x
  }
  const flag = (b) => {
    guard(typeof b === 'boolean')
    return b
  }
  guard(p?.format === 'netform-1', 'Choose a Netform design (.json).')
  const out = empty(str(p.name)),
    seen = new Set(),
    pairs = new Set()
  function checkID(i) {
    guard(/^[A-Za-z0-9_-]+$/.test(str(i, 90)) && !seen.has(i), 'An object ID is invalid or duplicated.')
    seen.add(i)
    return i
  }
  const pos = (d) => ({ id: checkID(d.id), x: num(d.x), y: num(d.y) })
  function records(k, limit, read) {
    guard(Array.isArray(p[k]) && p[k].length <= limit, 'Missing or too many ' + k + ' (max ' + limit + ').')
    out[k] = p[k].map(read)
  }
  records('nodes', 300, (n) => {
    guard(Object.hasOwn(devices, str(n.type)), 'Unknown device type.')
    const d = devices[n.type]
    guard(
      [n.version, n.target].every((v) => d.versions.includes(v) || v === '') &&
        (!d.os || n.version || !!n.source),
    )
    return {
      ...pos(n),
      ...readSettings(n, 'node'),
      ...readSource(n, 'node'),
      type: n.type,
      name: str(n.name),
      ip: str(n.ip, 32),
      version: n.version,
      target: n.target,
      external: flag(n.external),
    }
  })
  records('sites', 60, (s) => {
    guard(Number.isInteger(s.color))
    return {
      ...pos(s),
      ...readSettings(s, 'site'),
      name: str(s.name),
      cidr: str(s.cidr, 32),
      color: num(s.color, 0, colors.length - 1),
      w: num(s.w, 160, 10000),
      h: num(s.h, 130, 10000),
    }
  })
  records('notes', 100, (n) => ({ ...pos(n), text: str(n.text, 200) }))
  records('edges', 600, (e) => {
    const ns = [e.a, e.b].map((i) => out.nodes.find((n) => n.id === i))
    guard(
      ns.every(Boolean) && e.a !== e.b && Object.hasOwn(media, str(e.key)),
      'Broken link or unknown cable.',
    )
    const cleanPlan = readSettings(e, 'edge')
    const pair = [e.a, e.b].sort().join('|') + linkKind(e.key, cleanPlan.plan?.service)
    guard(!pairs.has(pair), 'Duplicated connection.')
    pairs.add(pair)
    const clean = {
      id: checkID(e.id),
      ...cleanPlan,
      ...readSource(e, 'edge'),
      a: e.a,
      b: e.b,
      key: e.key,
      length: num(e.length, 0, 1000000),
      rate: num(e.rate, 0, 100),
    }
    if (e.key === 'vpn') {
      guard(Array.isArray(e.peers) && e.peers.length === 2)
      clean.peers = e.peers.map((peer, i) => {
        guard(devices[ns[i].type].modes?.includes(peer.mode) && ['IKEv1', 'IKEv2'].includes(peer.ike))
        return {
          mode: peer.mode,
          ike: peer.ike,
          route: flag(peer.route),
          local: str(peer.local, 160),
          remote: str(peer.remote, 160),
        }
      })
    } else if (media[e.key].virtual || media[e.key].unknown) guard(clean.rate === 0)
    else guard(clean.length > 0 && Object.hasOwn(media[e.key].rates, e.rate))
    return clean
  })
  return out
}
