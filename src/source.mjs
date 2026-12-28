// Stored facts are a typed snapshot. Never store input text, comments, filenames or neighbor descriptions.
export const formats = [
  'IOS-style CLI',
  'Cisco IOS',
  'Cisco IOS XE',
  'Cisco NX-OS',
  'Arista EOS',
  'Aruba AOS-CX',
  'Junos',
  'FortiOS',
  'Check Point Gaia',
  'Meraki JSON',
  'Device JSON',
  'PAN-OS',
  'RouterOS',
]
export const methods = {
  neighbor: 'Reported neighbor',
  lldp: 'LLDP neighbor',
  cdp: 'CDP neighbor',
  both: 'Reciprocal descriptions',
  point: 'IPv4 point-to-point pair',
  description: 'One description',
  manual: 'Manual pairing',
  bgp: 'Configured BGP peer',
  vpn: 'Explicit VPN peer',
}
export const portToken = /^[a-z0-9][a-z0-9_.:/+-]{0,59}$/i
export const releaseToken = /^R?\d[\d.]{0,16}(?:[RFSXDMPHA_-][A-Z0-9._-]{0,24})?$/i
export const hardwareToken = /^[a-z0-9][a-z0-9.+_-]{0,39}$/i
export const hostToken = /^[a-z0-9_][a-z0-9_.-]{0,63}$/i
export const addressToken = /^\d{1,3}(?:\.\d{1,3}){3}(?:\/\d{1,2})?$/
export function readSource(obj, kind) {
  if (obj.source === undefined) return {}
  const s = obj.source
  const check = (condition) => {
    if (!condition) throw Error('Invalid configuration import metadata.')
  }
  const record = (x) => check(x && typeof x === 'object' && !Array.isArray(x))
  const number = (x, max = 1000000) => {
    check(Number.isInteger(x) && x >= 0 && x <= max)
    return x
  }
  const safe = (x, re) => {
    check(typeof x === 'string' && x.length <= 160 && (x === '' || re.test(x)))
    return x
  }
  const flag = (x) => {
    check(typeof x === 'boolean')
    return x
  }
  const list = (xs, make, max = 512) => {
    check(Array.isArray(xs) && xs.length <= max)
    return xs.map((x) => {
      record(x)
      return make(x)
    })
  }
  record(s)
  if (kind === 'node') {
    check(formats.includes(s.format))
    const interfaces = list(s.interfaces, (o) => {
      check(['unset', 'access', 'trunk', 'routed'].includes(o.mode))
      return {
        name: safe(o.name, portToken),
        line: number(o.line),
        address: safe(o.address, addressToken),
        mode: o.mode,
        vid: safe(o.vid, /^\d{1,4}$/),
        allowed: safe(o.allowed, /^(?:all|[\d,-]+)$/),
        down: flag(o.down),
        speed: safe(o.speed, /^\d{1,7}$/),
        mtu: safe(o.mtu, /^\d{1,6}$/),
        isolated: flag(o.isolated),
      }
    })
    const peers = list(
      s.peers,
      (o) => ({
        ip: safe(o.ip, addressToken),
        asn: safe(o.asn, /^\d{1,10}$/),
        line: number(o.line),
        client: flag(o.client),
      }),
      256,
    )
    return {
      source: {
        format: s.format,
        index: number(s.index, 300),
        model: safe(s.model, hardwareToken),
        release: safe(s.release, releaseToken),
        asn: safe(s.asn, /^\d{1,10}$/),
        interfaces,
        peers,
      },
    }
  }
  check(typeof s.method === 'string' && Object.hasOwn(methods, s.method))
  check(Array.isArray(s.lines) && s.lines.length === 2)
  return {
    source: {
      method: s.method,
      lines: s.lines.map((x) => number(x)),
      confirmed: flag(s.confirmed),
      reciprocal: flag(s.reciprocal),
    },
  }
}
export function evidence(e, nodes) {
  const s = e.source
  if (!s) return ''
  const positions = nodes.map((n, i) =>
    n.source ? 'Input ' + n.source.index + (s.lines[i] ? ' · line ' + s.lines[i] : '') : n.name,
  )
  return [
    methods[s.method],
    s.confirmed ? 'Reviewed' : s.reciprocal ? 'Both sides' : 'One side',
    positions.join(' ↔ '),
  ].join(' · ')
}
export function portKey(name) {
  return String(name)
    .toLowerCase()
    .replace(/\s/g, '')
    .replace(/^(?:hundredgigabitethernet|hundredgige|hu)(?=\d)/, 'hu')
    .replace(/^(?:twentyfivegigabitethernet|twentyfivegige|twe)(?=\d)/, 'twe')
    .replace(/^(?:tengigabitethernet|tengige|te)(?=\d)/, 'te')
    .replace(/^(?:gigabitethernet|gigethernet|gig|gi)(?=\d)/, 'gi')
    .replace(/^(?:fastethernet|fa)(?=\d)/, 'fa')
    .replace(/^(?:ethernet|eth|et)(?=\d)/, 'et')
    .replace(/^(?:port-channel|portchannel|po)(?=\d)/, 'po')
}
export const isWire = (m) => !!(m?.rates || m?.unknown)
