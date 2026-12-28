// Only declared, typed fields enter the saved project. No secrets or executable rules.
export const settings = {
  node: {
    power: '',
    rack: '',
    hostname: '',
    routingAs: '',
    sviVlan: '',
    sviAddress: '',
    critical: false,
    role: ['', 'edge', 'core', 'access', 'rr'],
    ha: '',
    kind: ['vrrp', 'standby', 'active'],
    state: ['primary', 'secondary'],
    vrid: '1',
    priority: '100',
    vip: '',
    vlan: '1',
    tracking: false,
    band: ['5', '2.4', '6'],
    channel: 'auto',
    width: ['20', '40', '80', '160'],
    region: ['unset', 'US', 'local'],
    security: ['WPA2', 'WPA3', 'OWE', 'Open'],
    pmf: false,
    survey: false,
    clients: '20',
    capacity: '30',
    radius: '10',
    mount: ['ceiling', 'wall', 'outdoor'],
    ssidVlan: '',
    radio: false,
  },
  site: { kind: ['standard', 'pop'], asn: '64512', fabric: ['ibgp', 'evpn', 'rip'], esi: '', sh: false },
  edge: {
    service: ['data', 'oob', 'sync'],
    bgp: ['none', 'peer', 'a', 'b', 'external'],
    carrier: '',
    policy: false,
    limit: false,
    serial: '1',
    network: ['LTE', '5G'],
    tested: false,
    protected: false,
    remoteA: '',
    remoteB: '',
    slack: '3',
    patch: '0',
  },
  port: {
    management: false,
    down: false,
    mtu: '',
    speed: '',
    address: '',
    mode: ['unset', 'access', 'trunk', 'routed'],
    name: '',
    vid: '1',
    allowed: '1',
    mac: ['Off', 'Unknown', 'GCM-AES-128', 'GCM-AES-256'],
    verified: false,
  },
}
export const defaults = (k) =>
  Object.fromEntries(Object.entries(settings[k]).map(([key, v]) => [key, Array.isArray(v) ? v[0] : v]))
export const config = (obj, k = 'node') => ({ ...defaults(k), ...obj.plan })
export const ports = (e) => [0, 1].map((i) => ({ ...defaults('port'), ...e.ports?.[i] }))
export function readSettings(obj, kind) {
  const fail = () => {
    throw Error('Invalid ' + kind + ' planning data.')
  }
  const parse = (raw, k) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail()
    const out = {}
    for (const [key, v] of Object.entries(raw)) {
      if (!Object.hasOwn(settings[k], key)) fail()
      const spec = settings[k][key]
      if (
        Array.isArray(spec)
          ? !spec.includes(v)
          : typeof v !== typeof spec || (typeof v === 'string' && v.length > 160)
      )
        fail()
      out[key] = v
    }
    return out
  }
  const out = {}
  if (obj.plan !== undefined) out.plan = parse(obj.plan, kind)
  if (kind === 'edge' && obj.ports !== undefined) {
    if (!Array.isArray(obj.ports) || obj.ports.length !== 2) fail()
    out.ports = obj.ports.map((p) => parse(p, 'port'))
  }
  if (kind === 'site' && obj.floor !== undefined) {
    const f = obj.floor
    const number = (n, min = 0, max = 1) => {
      if (!Number.isFinite(n) || n < min || n > max) fail()
      return n
    }
    const point = (p) => ({ x: number(p.x), y: number(p.y) })
    const id = (s) => {
      if (typeof s !== 'string' || !/^[\w-]{1,90}$/.test(s)) fail()
      return s
    }
    const list = (a, n, fn) => {
      if (!Array.isArray(a) || a.length > n) fail()
      return a.map(fn)
    }
    if (
      !f ||
      typeof f.image !== 'string' ||
      f.image.length > 950000 ||
      (f.image && !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(f.image))
    )
      fail()
    const pins = list(f.pins, 300, (p) => ({ ...point(p), id: id(p.id) }))
    if (new Set(pins.map((p) => p.id)).size !== pins.length) fail()
    const marks = list(f.marks ?? [], 100, (a) => {
      if (
        !['Patch panel', 'Wiring closet'].includes(a.kind) ||
        typeof a.name !== 'string' ||
        a.name.length > 40
      )
        fail()
      return { ...point(a), id: id(a.id), kind: a.kind, name: a.name }
    })
    if (new Set(marks.map((a) => a.id)).size !== marks.length) fail()
    const bend = (p) => {
      if (!p.via) return point(p)
      if (!marks.some((a) => a.id === p.via)) fail()
      return { via: id(p.via) }
    }
    out.floor = {
      ...(f.marks ? { marks } : {}),
      width: number(f.width, 1, 5000),
      depth: number(f.depth, 1, 5000),
      image: f.image,
      pins,
      walls: list(f.walls, 100, (w) => ({ a: point(w.a), b: point(w.b) })),
      samples: list(f.samples, 100, point),
      paths: list(f.paths, 600, (t) => ({ id: id(t.id), points: list(t.points, 50, bend) })),
    }
  }
  return out
}
