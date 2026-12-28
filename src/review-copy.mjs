import { validate } from './model.mjs'
import { ipv4, subnet } from './engine.mjs'
import { settings } from './settings.mjs'
import { parseVlans } from './vlan.mjs'

// A review copy still exposes the graph, device types and software. It is not an anonymization guarantee.
// A consistent branch swap at each IPv4 prefix keeps subnet membership and overlaps in the illustration.
function addressMapper() {
  const swaps = new Map([['', true]])
  return function address(input, bits = 32) {
    const value = ipv4(input)
    if (value === null) return ''
    const binary = value.toString(2).padStart(32, '0')
    let output = ''
    for (let i = 0; i < bits; i++) {
      const prefix = binary.slice(0, i)
      if (!swaps.has(prefix)) swaps.set(prefix, Math.random() < 0.5)
      output += swaps.get(prefix) ? (binary[i] === '1' ? '0' : '1') : binary[i]
    }
    return output
      .padEnd(32, '0')
      .match(/.{8}/g)
      .map((v) => parseInt(v, 2))
      .join('.')
  }
}

export function reviewCopy(project) {
  const p = validate(project),
    ip = addressMapper()
  const aliases = new Map()
  function alias(kind, original) {
    if (!original) return ''
    if (!aliases.has(kind)) aliases.set(kind, new Map())
    const map = aliases.get(kind)
    if (!map.has(original)) map.set(original, kind + ' ' + (map.size + 1))
    return map.get(original)
  }
  function prefix(raw) {
    if (!subnet(raw)) return ''
    const [base, bits] = raw.split('/')
    return ip(base, +bits) + '/' + Number(bits)
  }
  function selectors(raw) {
    const masked = raw.split(',').map((x) => prefix(x.trim()))
    return masked.every(Boolean) && masked.join(',').length <= 160 ? masked.join(',') : ''
  }
  function plan(raw, kind) {
    const out = {}
    for (const [k, v] of Object.entries(raw || {})) {
      if (typeof v === 'boolean' || Array.isArray(settings[kind][k])) out[k] = v
      else if (k === 'vip') out.vip = ip(v)
      else if (k === 'asn') out.asn = '64512'
      else if (k === 'channel' && v === 'auto') out[k] = v
      else if (k === 'allowed' && parseVlans(v)) out[k] = v.trim().toLowerCase()
      else if (['power', 'rack', 'ha', 'carrier', 'name'].includes(k)) out[k] = alias(k, v)
      else if (
        [
          'priority',
          'vrid',
          'vlan',
          'clients',
          'capacity',
          'radius',
          'channel',
          'ssidVlan',
          'serial',
          'vid',
        ].includes(k) &&
        /^\d{1,6}(\.\d{1,2})?$/.test(v)
      )
        out[k] = v
    }
    return out
  }
  const ids = new Map(p.nodes.map((n, i) => [n.id, 'n' + (i + 1)]))
  const pos = (item, i, tag) => ({ id: tag + (i + 1), x: item.x, y: item.y })
  return validate({
    format: 'netform-1',
    name: 'Review copy',
    notes: [],
    sites: p.sites.map((s, i) => ({
      ...pos(s, i, 's'),
      w: s.w,
      h: s.h,
      color: s.color,
      name: 'Site ' + (i + 1),
      cidr: prefix(s.cidr),
      plan: plan(s.plan, 'site'),
    })),
    nodes: p.nodes.map((n, i) => ({
      ...pos(n, i, 'n'),
      name: 'Device ' + (i + 1),
      ip: ip(n.ip),
      type: n.type,
      version: n.version,
      target: n.target,
      external: n.external,
      ...(n.source && !n.version
        ? {
            source: {
              format: n.source.format,
              index: i + 1,
              model: '',
              release: '',
              asn: '',
              interfaces: [],
              peers: [],
            },
          }
        : {}),
      plan: plan(n.plan, 'node'),
    })),
    edges: p.edges.map((e, i) => ({
      id: 'e' + (i + 1),
      a: ids.get(e.a),
      b: ids.get(e.b),
      key: e.key,
      rate: e.rate,
      length: e.length,
      ...(e.source ? { source: { ...e.source, lines: [0, 0] } } : {}),
      plan: plan(e.plan, 'edge'),
      ...(e.ports ? { ports: e.ports.map((v) => plan(v, 'port')) } : {}),
      ...(e.peers
        ? {
            peers: e.peers.map((peer) => ({
              ...peer,
              local: selectors(peer.local),
              remote: selectors(peer.remote),
            })),
          }
        : {}),
    })),
  })
}
