import { devices } from './catalog.mjs'
import { ipv4, subnet } from './engine.mjs'
import { portToken, hostToken, hardwareToken, releaseToken, portKey, readSource } from './source.mjs'
import { parseVlans } from './vlan.mjs'

export const maxFile = 2_000_000,
  maxBatch = 8_000_000
const scalar = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '')
const clean = (v, re) => (scalar(v).length <= 64 && re.test(scalar(v)) ? scalar(v) : '')
const number = (v, max) => {
  const n = scalar(v)
  return /^\d{1,10}$/.test(n) && +n > 0 && +n <= max ? String(+n) : ''
}
const asn = (v) => number(v, 4294967294)
const ip = (v) => (ipv4(scalar(v)) !== null ? scalar(v) : '')
const take = (s, pattern) => s.match(pattern)?.[1] || ''
const unquote = (s) => s.replace(/^"(.*)"$/, '$1')
const host = (v) => clean(v, hostToken)
const release = (v) =>
  clean(scalar(v).replace(/^(?:v|MX |MS |MR |switch-|wired-|wireless-)/i, ''), releaseToken)
export function train(type, build) {
  if (!build) return ''
  const choices = devices[type].versions
  const normal = (v) => v.toUpperCase().replace(/\b0+(\d)/g, '$1')
  return (
    [...choices]
      .sort((a, b) => b.length - a.length)
      .find(
        (v) =>
          normal(build) === normal(v) ||
          (normal(build).startsWith(normal(v)) && /^[.RSH-]/.test(normal(build).slice(normal(v).length))),
      ) || ''
  )
}
export function identify(model) {
  const key = scalar(model)
    .toLowerCase()
    .replace(/^dcs-/, '')
    .replace(/^(?:fortigate-|fgt)60f$/, 'fortigate60f')
  const match = Object.keys(devices).find(
    (k) =>
      devices[k].vendor !== 'Generic' &&
      [devices[k].sku, devices[k].model]
        .filter(Boolean)
        .some((v) => v.replace(/\s/g, '').toLowerCase() === key),
  )
  return (
    match ||
    {
      'catalyst9200l-24p-4x': 'cat',
      'c9200l-24p-4x-e': 'cat',
      'c9200l-24p-4x-a': 'cat',
      'ap-515': 'ap515',
      'u7-pro-max': 'u7',
      'u6-pro': 'u6',
    }[key] ||
    'unmapped'
  )
}
function address(raw, mask) {
  const [a, slash, ...extra] = scalar(raw).split('/')
  if (extra.length || slash === '') return ''
  if (!ip(a)) return ''
  let bits = slash ?? scalar(mask)
  if (bits.includes('.')) {
    if (!ip(bits)) return ''
    const binary = ipv4(bits).toString(2).padStart(32, '0')
    if (!/^1*0*$/.test(binary)) return ''
    bits = String(binary.replaceAll('0', '').length)
  }
  if (!bits) return a
  return /^\d{1,2}$/.test(bits) && +bits <= 32 ? a + '/' + Number(bits) : ''
}
function allowed(raw) {
  const x = scalar(raw)
    .trim()
    .replace(/^\[|\]$/g, '')
    .trim()
    .replace(/\s*,\s*/g, ',')
    .replace(/\s+/g, ',')
    .toLowerCase()
  return x.length <= 160 && /^(?:[\d,-]+|all)$/.test(x) && parseVlans(x) ? x : ''
}
function state(format, index) {
  return {
    format,
    index,
    name: '',
    model: '',
    release: '',
    ip: '',
    asn: '',
    ports: new Map(),
    peers: [],
    neighbors: [],
    vpn: [],
    hints: new Map(),
    warnings: new Set(),
    vrrp: new Map(),
  }
}
const warn = (s, message) => s.warnings.add(message)
function iface(s, raw, line) {
  const name = clean(raw, portToken)
  if (!name || ['range', 'breakout', 'default'].includes(name.toLowerCase())) return null
  const id = portKey(name)
  if (!s.ports.has(id)) {
    if (s.ports.size >= 512) {
      warn(s, 'Interface limit reached. Only the first 512 interfaces are modeled.')
      return null
    }
    s.ports.set(id, {
      name,
      line,
      address: '',
      vid: '',
      allowed: '',
      mode: 'unset',
      down: false,
      isolated: false,
      speed: '',
      mtu: '',
    })
  }
  return s.ports.get(id)
}
function hint(s, o, text, line) {
  if (!o || !text) return
  // Keep a small, transient set of tokens only until device names have been correlated.
  const tokens =
    scalar(text)
      .slice(0, 220)
      .match(/[a-z0-9_][a-z0-9_./+-]{0,62}/gi) || []
  s.hints.set(portKey(o.name), { tokens, line })
}
function neighbor(s, local, remote, port, line, method = 'lldp') {
  if (!host(remote) || !clean(local, portToken) || s.neighbors.length >= 1024) return
  const intf = iface(s, local, line)
  if (intf)
    s.neighbors.push({ local: intf.name, remote: host(remote), port: clean(port, portToken), line, method })
}
function setIP(s, o, a, m) {
  const value = address(a, m)
  if (!value) {
    warn(s, 'An IPv4 address or mask could not be read.')
    return
  }
  if (o.address && o.address !== value) {
    o.isolated = true
    warn(
      s,
      'An interface has multiple addresses. Only the first is shown and automatic subnet matching is disabled.',
    )
    return
  }
  o.address = value
  if (o.mode === 'unset') o.mode = 'routed'
}
function bgp(s, remote, remoteAS, line, client = false) {
  if (!ip(remote)) return
  let peer = s.peers.find((t) => t.ip === remote)
  if (!peer) {
    if (s.peers.length >= 256) {
      warn(s, 'BGP preview is limited to 256 neighbors.')
      return
    }
    peer = { ip: remote, asn: '', client: false, line }
    s.peers.push(peer)
  }
  if (asn(remoteAS)) peer.asn = asn(remoteAS)
  if (client) peer.client = true
}
function gateway(s, o, id, vip, pri) {
  const vid = take(o.name, /^(?:vlan|irb\.?|vlan\.)(\d+)$/i)
  if (!vid || !number(id, 255)) return
  const key = vid + '-' + id
  const a = s.vrrp.get(key) || { ha: 'VRRP ' + key, kind: 'vrrp', vrid: id, vlan: vid, priority: '100' }
  if (ip(vip)) a.vip = vip
  if (number(pri, 255)) a.priority = pri
  s.vrrp.set(key, a)
}
function finalize(s) {
  const interfaces = [...s.ports.values()]
  const gateways = [...s.vrrp.values()].filter((a) => a.vip)
  if (gateways.length > 1)
    warn(s, 'Multiple VRRP instances found. Only the first complete group is modeled.')
  const type = s.format === 'Check Point Gaia' && s.model === '6200' ? 'quantum' : identify(s.model)
  const profile = s.profile || (Object.hasOwn(devices, type) ? type : 'unmapped')
  const live = interfaces.filter((o) => o.address && !o.down && !o.isolated)
  const preferred =
    live.find((o) => /^(mgmt|management|fxp|em0)/i.test(o.name)) ||
    live.find((o) => /^lo/i.test(o.name)) ||
    live[0]
  const main = s.ip || preferred?.address.split('/')[0] || ''
  if (interfaces.some((o) => o.isolated))
    warn(s, 'Isolated or ambiguous interface addresses are excluded from subnet and routing inference.')
  if (interfaces.some((o) => o.mode === 'trunk' && (!o.allowed || !o.vid)))
    warn(s, 'Some trunk settings are implicit or unsupported. Check native and allowed VLANs.')
  if (!s.name) warn(s, 'No usable hostname. Assign a device name to match neighbor records.')
  if (!interfaces.length) warn(s, 'No supported interfaces found. This is an inventory entry only.')
  const { source } = readSource({ source: { ...s, interfaces } }, 'node')
  return {
    id: 'cfg' + s.index,
    name: s.name || 'Device-' + s.index,
    source,
    ip: main,
    type: profile,
    version: train(profile, s.release),
    hints: [...s.hints.entries()],
    neighbors: s.neighbors,
    vpn: s.vpn,
    warnings: [...s.warnings],
    plan: gateways[0] || {},
  }
}
const boundedList = (v) => (Array.isArray(v) ? v.slice(0, 1024) : [])
function jsonDevice(d, index) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null
  const data = d.device && typeof d.device === 'object' ? d.device : d
  const meraki = !!(
    data.lanIp ||
    data.serial ||
    (/^(?:MS|MX|MR|CW)\d/i.test(scalar(data.model)) && identify(data.model) !== 'mx204')
  )
  const s = state(meraki ? 'Meraki JSON' : 'Device JSON', index)
  s.name = host(data.name) || host(data.hostname)
  s.model = clean(data.model, hardwareToken)
  if (
    !s.model &&
    typeof data.profile === 'string' &&
    Object.hasOwn(devices, data.profile) &&
    !devices[data.profile].hidden
  )
    s.profile = data.profile
  s.release = release(data.firmware || data.version)
  s.ip = ip(data.lanIp) || ip(data.managementIp)
  s.asn = asn(data.asn)
  if (
    !(s.name || s.model) ||
    !(Array.isArray(d.interfaces) || d.switchPorts || d.ports || s.ip || (s.model && s.release))
  )
    return null
  const records = boundedList(d.interfaces || d.switchPorts || d.ports)
  if (records.length > 512) warn(s, 'Only the first 512 interfaces are modeled.')
  for (const p of records) {
    if (!p || typeof p !== 'object') continue
    const o = iface(s, p.portId ?? p.name, 0)
    if (!o) continue
    if (p.ip || p.address) setIP(s, o, p.ip || p.address, p.prefix || p.mask)
    if (['access', 'trunk', 'routed'].includes(p.type || p.mode)) o.mode = p.type || p.mode
    o.vid = number(p.vlan || p.nativeVlan, 4094)
    o.allowed = allowed(p.allowedVlans || p.allowed)
    o.down = p.enabled === false || p.shutdown === true
    o.isolated ||= !!p.vrf
    o.speed = number(p.speedMbps, 1000000)
    o.mtu = number(p.mtu, 999999)
    hint(s, o, p.description || (p.portId != null ? p.name : ''), 0)
    if (p.lldp || p.cdp) {
      const n = p.lldp || p.cdp
      neighbor(s, o.name, n.systemName || n.deviceId, n.portId, 0, p.lldp ? 'lldp' : 'cdp')
    }
  }
  for (const [local, p] of Object.entries(
    d.lldpCdp?.ports || (!Array.isArray(d.ports) && d.ports) || {},
  ).slice(0, 512)) {
    const n = p?.lldp || p?.cdp
    if (n) neighbor(s, local, n.systemName || n.deviceId, n.portId, 0, p.lldp ? 'lldp' : 'cdp')
  }
  for (const n of boundedList(d.neighbors))
    if (n)
      neighbor(
        s,
        n.localPort,
        n.device,
        n.remotePort,
        0,
        n.protocol === 'cdp' ? 'cdp' : n.protocol === 'lldp' ? 'lldp' : 'neighbor',
      )
  for (const n of boundedList(d.bgp)) if (n) bgp(s, n.ip, n.remoteAs, 0, n.client === true)
  // Netform's explicit extension for a paired, sanitized policy extract. No default IKE or routing assumptions.
  for (const n of boundedList(d.vpn)) {
    const prefixes = (v) =>
      typeof v === 'string' && v.length <= 160 && v.split(',').every((a) => subnet(a.trim()))
    if (
      n &&
      host(n.peer) &&
      ['policy', 'route', 'dynamic', 'static'].includes(n.mode) &&
      ['IKEv1', 'IKEv2'].includes(n.ike) &&
      typeof n.route === 'boolean' &&
      prefixes(n.local) &&
      prefixes(n.remote)
    )
      s.vpn.push({
        remote: n.peer,
        mode: n.mode,
        ike: n.ike,
        route: n.route,
        local: n.local,
        remoteRange: n.remote,
      })
    else warn(s, 'Incomplete VPN peer. Provide explicit selectors, mode, route and IKE on both peers.')
  }
  return finalize(s)
}
function normalizeText(raw) {
  if (typeof raw !== 'string' || raw.length > maxFile || raw.includes('\0') || raw.includes('\uFFFD'))
    throw Error('Choose a UTF-8 text configuration under 2 MB.')
  const lines = raw.replace(/^\uFEFF/, '').split(/\r\n?|\n/)
  if (lines.length > 60000) throw Error('Split this input into files of at most 60,000 lines.')
  return lines.map((text, i) => ({
    text: text.length > 4096 ? '' : text.trim(),
    long: text.length > 4096,
    line: i + 1,
  }))
}
function usable(lines) {
  let banner = '',
    block = false
  return lines.filter(({ text }) => {
    if (!text) return false
    if (banner) {
      if (text.includes(banner)) banner = ''
      return false
    }
    if (block) {
      if (/^-----END /.test(text)) block = false
      return false
    }
    if (/^-----BEGIN /.test(text)) {
      block = true
      return false
    }
    const m = text.match(/^banner\s+\S+\s+(\^[A-Za-z]|.)/i)
    if (m) {
      if (!text.slice(m[0].length).includes(m[1])) banner = m[1]
      return false
    }
    return !/(?:^|[\s-])(?:password|passwd|secret|passphrase|pre-shared-key|psksecret|community|api-key|private-key|key-string|authentication-key|encrypted-password|access-token|auth-key|priv-key|radius-key|tacacs-key|credential)(?:\s|$)/i.test(
      text,
    )
  })
}
// Cisco detail output can be included after a device's text configuration.
function neighbors(s, lines) {
  let record = {},
    table = '',
    rowPending = ''
  function flush() {
    if (record.remote && record.local)
      neighbor(s, record.local, record.remote, record.port, record.line, record.method)
    record = {}
  }
  for (const { text: t, line } of lines) {
    let m
    if (/^(?:-+|.*#\s*show\s+|total entries)/i.test(t)) {
      flush()
      table = ''
      rowPending = ''
      continue
    }
    if (/^Device ID\s+Local (?:Int|Intrf)/i.test(t)) {
      table = /Capability.*Platform/i.test(t) ? 'cdp' : 'lldp'
      continue
    }
    if (table) {
      if (!/\s/.test(t) && host(t)) {
        rowPending = t
        continue
      }
      const row = (rowPending + ' ' + t).trim().split(/\s+/)
      rowPending = ''
      const last = row.findIndex(
        (v, i) => i >= 2 && /^\d+$/.test(v) && i < 4 && /\d/.test(row.slice(1, i).join('')),
      )
      if (last > 1 && row.length > last + 1) {
        const port =
          /^\d/.test(row.at(-1)) && /^(?:gi[g]?|eth|te|fas?|hu)$/i.test(row.at(-2))
            ? row.slice(-2).join('')
            : row.at(-1)
        neighbor(s, row.slice(1, last).join(''), row[0], port, line, table)
      }
      continue
    }
    if ((m = t.match(/^Local (?:Intf|Interface|Port id)\s*:\s*(\S+)/i))) {
      flush()
      record = { line, method: 'lldp', local: m[1] }
    } else if ((m = t.match(/^System Name\s*:\s*(\S+)/i))) record.remote = m[1]
    else if ((m = t.match(/^Port id\s*:\s*(\S+)/i))) record.port = m[1]
    else if ((m = t.match(/^Device ID\s*:\s*([a-z0-9_.-]+)/i))) {
      flush()
      record = { line, method: 'cdp', remote: m[1] }
    } else if ((m = t.match(/^Interface:\s*([^,]+),\s*Port ID[^:]*:\s*(\S+)/i))) {
      record.local = m[1].trim()
      record.port = m[2]
    }
  }
  flush()
}

function ios(s, lines) {
  let o = null,
    scope = false,
    otherVRF = false,
    peerIP = '',
    range = false
  for (const { text: t, line } of lines) {
    let m
    if (/^hostname\s+/i.test(t)) s.name = host(t.split(/\s+/)[1])
    if ((m = t.match(/^!\s*device:\s*\S+\s+\((?:DCS-)?([\w.+-]+),\s*EOS-([\w.-]+)/i))) {
      s.model = clean(m[1], hardwareToken)
      s.release = release(m[2])
      s.format = 'Arista EOS'
    }
    if (
      (m = t.match(/^(?:!\s*)?(?:Model(?: number)?\s*[:=]|switch\s+\d+\s+provision|PID\s*:)\s*([\w.+-]+)/i))
    )
      s.model = clean(m[1], hardwareToken)
    if ((m = t.match(/^!\s*Version\s+ArubaOS-CX\s+\w+\.(\d+[\d.]+)/i))) {
      s.format = 'Aruba AOS-CX'
      s.release = release(m[1])
    }
    if (/^!\s*.*\bJL677A\b/i.test(t)) s.model = 'JL677A'
    if ((m = t.match(/^Cisco IOS XE Software,\s*Version\s+([\d.]+[a-z]?)/i))) {
      s.format = 'Cisco IOS XE'
      s.release = release(m[1])
    }
    if ((m = t.match(/^(?:version|! software version)\s+(\d+[\d.]*[a-z]?)(?:\s|$)/i)) && !s.release)
      s.release = release(m[1])
    if ((m = t.match(/^router bgp\s+(\d+)\b/i))) {
      s.asn = asn(m[1])
      scope = true
      o = null
      otherVRF = false
      continue
    }
    if (/^(?:router\s+|end$|\S+[>#]|show )/i.test(t)) {
      scope = false
      o = null
    }
    if (/^interface range\b/i.test(t)) {
      o = null
      range = true
      warn(s, 'Interface ranges are not expanded. Check inherited membership and port settings.')
      continue
    }
    if ((m = t.match(/^interface\s+([a-z-]+)\s+(\d[\w./:-]*)$|^interface\s+([\w./:+-]+)$/i))) {
      range = false
      scope = false
      o = iface(s, m[3] || m[1] + m[2], line)
      continue
    }
    if (/^!$|^exit$/i.test(t)) {
      o = null
      range = false
      continue
    }
    if (range) continue
    if (scope) {
      if (/^address-family\b/i.test(t)) otherVRF = /\bvrf\b/i.test(t)
      if (/^exit-address-family/i.test(t)) otherVRF = false
      if (/^vrf\s/i.test(t)) otherVRF = true
      if (otherVRF) {
        warn(s, 'Per-VRF BGP statements are omitted. Review routing instances separately.')
        continue
      }
      if ((m = t.match(/^neighbor\s+([\d.]+)(?:\s+(.*))?$/i))) {
        peerIP = ip(m[1])
        const remote = take(m[2] || '', /^remote-as\s+(\d+)$/i),
          rr = /^route-reflector-client$/i.test(m[2] || '')
        if (remote || rr) bgp(s, peerIP, remote, line, rr)
      } else if (peerIP && (m = t.match(/^remote-as\s+(\d+)$/i))) bgp(s, peerIP, m[1], line)
    }
    if (!o) continue
    if ((m = t.match(/^description\s+(.+)/i))) hint(s, o, m[1], line)
    else if ((m = t.match(/^ip address\s+([\d./]+)(?:\s+([\d.]+))?/i))) setIP(s, o, m[1], m[2])
    else if (/^(?:ip )?vrf (?:forwarding|attach|member)\s/i.test(t)) o.isolated = true
    else if (/^no switchport$|^routing$/i.test(t)) o.mode = 'routed'
    else if ((m = t.match(/^switchport mode (access|trunk)$/i))) o.mode = m[1].toLowerCase()
    else if ((m = t.match(/^(?:switchport access vlan|vlan access)\s+(\d+)$/i))) {
      o.vid = m[1]
      if (o.mode === 'unset' || /^vlan access/i.test(t)) o.mode = 'access'
    } else if ((m = t.match(/^(?:switchport trunk native vlan|vlan trunk native)\s+(\d+)/i))) {
      o.vid = m[1]
      if (o.mode === 'unset' || /^vlan trunk/i.test(t)) o.mode = 'trunk'
    } else if ((m = t.match(/^(?:switchport trunk allowed vlan|vlan trunk allowed)\s+(.+)/i))) {
      let value = m[1]
      if (/^add /i.test(value) && o.allowed) value = o.allowed + ',' + value.slice(4)
      o.allowed = allowed(value)
      if (o.mode === 'unset' || /^vlan trunk/i.test(t)) o.mode = 'trunk'
      if (!o.allowed)
        warn(s, 'A VLAN list or incremental operation was not fully resolved. Review the trunk.')
    } else if ((m = t.match(/^(?:ip )?mtu\s+(\d+)$/i))) o.mtu = number(m[1], 999999)
    else if ((m = t.match(/^speed\s+(\d+)$/i))) o.speed = number(m[1], 1000000)
    else if (/^(no )?shutdown$/i.test(t)) o.down = !/^no /i.test(t)
    else if ((m = t.match(/^vrrp\s+(\d+)\s+(ip|priority)\s+([\d.]+)/i)))
      gateway(s, o, m[1], m[2] === 'ip' ? m[3] : '', m[2] === 'priority' ? m[3] : '')
    else if (/^channel-group /i.test(t)) {
      o.isolated = true
      warn(s, 'Port-channel members are not aggregated. Confirm the logical bundle and its member links.')
    }
  }
  if (['IOS-style CLI', 'Cisco IOS'].includes(s.format) && s.model.toLowerCase().startsWith('c9200'))
    s.format = 'Cisco IOS XE'
}
function junos(s, lines) {
  // Normalize brace and "display set" forms to paths without evaluating configuration groups.
  const rows = [],
    stack = []
  let token = '',
    start = 0,
    comment = false,
    quoted = false
  for (const { text, line } of lines) {
    if (/^set /i.test(text) && !stack.length && !comment) {
      rows.push([text.slice(4), line])
      continue
    }
    if (/^#/.test(text)) continue
    for (let i = 0; i < text.length; i++) {
      const c = text[i],
        pair = text.slice(i, i + 2)
      if (comment) {
        if (pair === '*/') {
          comment = false
          i++
        }
        continue
      }
      if (!quoted && pair === '/*') {
        comment = true
        i++
        continue
      }
      if (!quoted && c === '#') break
      if (c === '"' && text[i - 1] !== '\\') quoted = !quoted
      if (!quoted && '{};'.includes(c)) {
        if (c === '{') {
          stack.push(token.trim())
          if (stack.length > 40) throw Error('Junos hierarchy exceeds the import depth limit.')
        }
        if (c === '}') stack.pop()
        if (c === ';' && token.trim() && stack.length < 40)
          rows.push([[...stack, token.trim()].join(' '), start || line])
        start = 0
        token = ''
        continue
      }
      if (c.trim() && !start) start = line
      token += c
      if (token.length > 4096) throw Error('An unsupported Junos statement is too long.')
    }
    if (token.trim()) token += ' '
    else token = ''
    if (rows.length > 60000) throw Error('Too many Junos statements. Split this configuration.')
  }
  if (stack.length || comment || quoted) warn(s, 'Unclosed Junos hierarchy. Verify the source is complete.')
  const vlans = new Map(),
    groups = new Map(),
    isolated = new Set()
  for (const [t, line] of rows) {
    let m
    if ((m = t.match(/^system host-name\s+(\S+)/))) s.name = host(m[1])
    if ((m = t.match(/^version\s+(\S+)/))) s.release = release(m[1])
    if ((m = t.match(/^vlans\s+(\S+)\s+vlan-id\s+(\d+)/))) vlans.set(m[1], m[2])
    if ((m = t.match(/^routing-options autonomous-system\s+(\d+)/))) s.asn = asn(m[1])
    if ((m = t.match(/^routing-instances \S+ interface (\S+)/))) isolated.add(m[1].split('.')[0])
    if (/^(groups |apply-groups |inactive:|routing-instances )/.test(t))
      warn(s, 'Inactive, inherited and routing-instance configuration needs separate review.')
    if ((m = t.match(/^protocols bgp group (\S+) (.*)$/))) {
      if (!groups.has(m[1])) groups.set(m[1], { peers: new Map() })
      const group = groups.get(m[1]),
        cmd = m[2]
      const peer = cmd.match(/^neighbor ([\d.]+)(?: (.*))?$/)
      if (peer && ip(peer[1])) {
        const a = group.peers.get(peer[1]) || { line }
        if (/^peer-as /.test(peer[2])) a.asn = asn(peer[2].split(' ')[1])
        group.peers.set(peer[1], a)
      } else if (/^type internal/.test(cmd)) group.internal = true
      else if (/^peer-as /.test(cmd)) group.asn = asn(cmd.split(' ')[1])
      else if (/^cluster /.test(cmd)) group.rr = true
    }
    if ((m = t.match(/^interfaces (\S+)(?: unit (\d+))? (.+)$/))) {
      const [, base, unit, cmd] = m
      const id = unit && (unit !== '0' || ['irb', 'lo0', 'vlan'].includes(base)) ? base + '.' + unit : base
      const o = iface(s, id, line)
      if (!o) continue
      if (cmd.startsWith('description ')) hint(s, o, unquote(cmd.slice(12)), line)
      else if (cmd === 'disable') o.down = true
      else if (/^mtu /.test(cmd)) o.mtu = number(cmd.slice(4), 999999)
      else if (/^native-vlan-id /.test(cmd)) o.vid = number(cmd.slice(15), 4094)
      else if (cmd.startsWith('family inet address ')) {
        const [, addr, group, kind, val] =
          cmd.match(
            /^family inet address ([\d./]+)(?: vrrp-group (\d+) (virtual-address|priority) ([\d.]+))?/,
          ) || []
        if (addr) setIP(s, o, addr)
        if (group)
          gateway(s, o, group, kind === 'virtual-address' ? val : '', kind === 'priority' ? val : '')
      } else if ((m = cmd.match(/^family ethernet-switching (?:interface-mode|port-mode) (trunk|access)/)))
        o.mode = m[1]
      else if ((m = cmd.match(/^family ethernet-switching vlan members (.+)/)))
        o.members = [
          ...(o.members || []),
          ...m[1]
            .replace(/[\[\]"]/g, ' ')
            .trim()
            .split(/\s+/),
        ].slice(0, 160)
    }
  }
  for (const [key, o] of s.ports) {
    const base = key.split('.')[0]
    if (isolated.has(base)) o.isolated = true
    if (s.ports.get(base)?.down) o.down = true
    if (!o.members) continue
    const list = o.members.map((t) => vlans.get(t) || t)
    if (o.mode === 'access' && list.length === 1) o.vid = number(list[0], 4094)
    else if (o.mode === 'trunk') o.allowed = allowed(list.join(','))
    if (!o.vid && !o.allowed) warn(s, 'Resolve named VLANs and confirm the interface mode.')
  }
  for (const group of groups.values())
    for (const [a, p] of group.peers)
      bgp(s, a, p.asn || group.asn || (group.internal ? s.asn : ''), p.line, !!group.rr)
}
function forti(s, lines) {
  const stack = []
  for (const { text: t, line } of lines) {
    let m
    if ((m = t.match(/^#config-version=([a-z0-9]+)-([\d.]+)/i))) {
      s.model = clean(m[1], hardwareToken)
      s.release = release(m[2])
      continue
    }
    if ((m = t.match(/^config (.+)/i))) {
      stack.push({ block: m[1].toLowerCase() })
      if (stack.length > 32) throw Error('FortiOS nesting is too deep.')
      continue
    }
    if (t === 'end') {
      stack.pop()
      continue
    }
    const block = stack.at(-1)
    if (!block) continue
    if (t === 'next') {
      block.current = null
      continue
    }
    if ((m = t.match(/^edit "?([^"]+)"?$/i))) block.current = m[1]
    if (block.block === 'system global' && t.startsWith('set hostname '))
      s.name = host(unquote(t.slice(13)))
    if (block.block === 'system interface' && block.current) {
      const o = iface(s, block.current, line)
      if (!o) continue
      if ((m = t.match(/^set ip (\S+)(?: (\S+))?/))) setIP(s, o, m[1], m[2])
      if ((m = t.match(/^set (?:alias|description) (.+)/))) hint(s, o, unquote(m[1]), line)
      if (t === 'set status down') o.down = true
      if (t.startsWith('set mtu ')) o.mtu = number(t.slice(8), 999999)
      if (/^set (?:vrf [1-9]|vdom (?!["]?root)|type (?:tunnel|loopback)|vlanid )/.test(t)) o.isolated = true
    }
    if (block.block === 'router bgp' && t.startsWith('set as ')) s.asn = asn(t.slice(7))
    if (
      block.block === 'neighbor' &&
      stack.at(-2)?.block === 'router bgp' &&
      t.startsWith('set remote-as ')
    )
      bgp(s, block.current, t.slice(14), line)
  }
  if (stack.length) warn(s, 'FortiOS configuration ends inside a block. Confirm the input is complete.')
}
function gaia(s, lines) {
  for (const { text: t, line } of lines) {
    let m
    if ((m = t.match(/^set hostname (\S+)/))) s.name = host(m[1])
    if ((m = t.match(/^set interface (\S+) (.*)/))) {
      const o = iface(s, m[1], line),
        cmd = m[2]
      if (!o) continue
      if ((m = cmd.match(/^ipv4-address (\S+) (?:mask-length|subnet-mask) (\S+)/))) setIP(s, o, m[1], m[2])
      if (cmd.startsWith('comments ')) hint(s, o, unquote(cmd.slice(9)), line)
      if (cmd === 'state off') o.down = true
      if (cmd.startsWith('mtu ')) o.mtu = number(cmd.slice(4), 999999)
    }
  }
  warn(s, 'Gaia interface data cannot establish a SmartConsole VPN domain or firewall policy.')
}
function routerOS(s, lines) {
  let section = '',
    combined = ''
  for (const { text, line } of lines) {
    if (/^#/.test(text)) {
      const model = take(text, /^# model\s*=\s*([\w.+-]+)$/i)
      const version = take(text, /\bby RouterOS ([\d.]+)/i)
      if (model) s.model = clean(model, hardwareToken)
      if (version) s.release = release(version)
      continue
    }
    const t = combined + text
    if (t.length > 8192) throw Error('RouterOS line continuation exceeds the size limit.')
    if (t.endsWith('\\')) {
      combined = t.slice(0, -1)
      continue
    }
    combined = ''
    const match = t.match(/^\/([a-z0-9/-]+(?:\s+[a-z0-9/-]+)*?)(?=\s+(?:add|set)\s|$)/i)
    if (match) section = match[1].replaceAll('/', ' ')
    if (/\$|;|\[.*(?:script|execute)/i.test(t)) continue
    const params = new Map(
      [...t.matchAll(/(?:^|\s)([\w-]+)=("[^"]*"|[^\s\]]+)/g)].map((a) => [a[1], unquote(a[2])]),
    )
    const val = (k) => params.get(k) || ''
    if (section === 'system identity' && val('name')) s.name = host(val('name'))
    if (section === 'interface ethernet' || section === 'ip address') {
      const o = iface(
        s,
        section === 'interface ethernet' ? val('name') || val('default-name') : val('interface'),
        line,
      )
      if (!o) continue
      if (val('disabled') === 'yes') o.down = true
      if (val('address')) setIP(s, o, val('address'))
      if (val('comment')) hint(s, o, val('comment'), line)
      if (val('mtu')) o.mtu = number(val('mtu'), 999999)
    }
  }
  warn(
    s,
    'RouterOS import covers static interface records. Review bridges, interface lists, routing tables and scripts separately.',
  )
}
function pan(s, lines) {
  for (const { text: t, line } of lines) {
    const name = take(t, /^set deviceconfig system hostname (\S+)/)
    if (name) s.name = host(unquote(name))
    const mgmt = take(t, /^set deviceconfig system ip-address ([\d.]+)/)
    if (mgmt) s.ip = ip(mgmt)
    const m = t.match(/^set network interface (?:ethernet|aggregate-ethernet) (\S+) (.+)$/)
    if (!m) continue
    const o = iface(s, m[1], line)
    if (!o) continue
    const a = take(m[2], /^layer3 ip ([\d./]+)/)
    if (a) setIP(s, o, a)
    if (m[2].startsWith('comment ')) hint(s, o, unquote(m[2].slice(8)), line)
    if (m[2] === 'link-state down') o.down = true
    if (m[2].startsWith('layer3 mtu ')) o.mtu = number(m[2].slice(11), 999999)
  }
  warn(
    s,
    'PAN-OS interface data covers the parent interface. Check subinterfaces, zones, virtual routers and policies separately.',
  )
}
function panXML(text, index) {
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text))
    throw Error('XML declarations with external resources or entities are unsupported.')
  if (typeof DOMParser === 'undefined') throw Error('Open the XML file in the Netform browser app.')
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.querySelector('parsererror')) throw Error('Invalid XML configuration.')
  const entries = doc.querySelectorAll('config > devices > entry')
  if (entries.length !== 1) throw Error('Select a standalone PAN-OS configuration with one device entry.')
  const s = state('PAN-OS', index),
    device = entries[0]
  const value = (node, selector) => node.querySelector(selector)?.textContent?.trim() || ''
  s.name = host(value(device, ':scope > deviceconfig > system > hostname'))
  s.ip = ip(value(device, ':scope > deviceconfig > system > ip-address'))
  for (const el of device.querySelectorAll(
    ':scope > network > interface > ethernet > entry, :scope > network > interface > aggregate-ethernet > entry',
  )) {
    const o = iface(s, el.getAttribute('name'), 0)
    if (!o) continue
    const entries = el.querySelectorAll(':scope > layer3 > ip > entry')
    for (const a of entries) setIP(s, o, a.getAttribute('name'))
    o.down = value(el, ':scope > link-state') === 'down'
    o.mtu = number(value(el, ':scope > layer3 > mtu'), 999999)
    hint(s, o, value(el, ':scope > comment'), 0)
  }
  if (!s.name && !s.ports.size) throw Error('No supported PAN-OS hostname or Ethernet interface found.')
  warn(
    s,
    'Confirm hardware and running software separately. XML schema version, subinterfaces, policy and virtual routers are not imported.',
  )
  return finalize(s)
}
function parseCLI(lines, index) {
  const has = (pattern) => lines.some(({ text }) => pattern.test(text))
  const format = has(/^\/(?:system[ /]identity|ip[ /]address|interface[ /]ethernet)\b/)
    ? 'RouterOS'
    : has(/^set (?:deviceconfig system |network interface (?:ethernet|aggregate-ethernet) )/)
      ? 'PAN-OS'
      : has(/^(#config-version=|config system (?:global|interface)$)/i)
        ? 'FortiOS'
        : has(/^(?:set )?(?:system host-name |interfaces \{|set interfaces |system \{|routing-options \{)/)
          ? 'Junos'
          : has(/^set (?:hostname |interface \S+ (?:state |ipv4-address ))/)
            ? 'Check Point Gaia'
            : has(/(?:^!.*\bEOS[- ]|^! device:)/i)
              ? 'Arista EOS'
              : has(/^(?:!.*ArubaOS-CX|vlan trunk (?:native|allowed)|vlan access \d)/i)
                ? 'Aruba AOS-CX'
                : has(/(?:NX-OS|^version .+NXOS)/i)
                  ? 'Cisco NX-OS'
                  : has(/^Cisco IOS XE/i)
                    ? 'Cisco IOS XE'
                    : has(/^Cisco IOS |^switch \d+ provision /i)
                      ? 'Cisco IOS'
                      : 'IOS-style CLI'
  const s = state(format, index)
  const config = lines.slice(
    0,
    (() => {
      const i = lines.findIndex((l) => /^(?:[\w.-]+[>#]\s*)?show (?:lldp|cdp) nei/i.test(l.text))
      return i < 0 ? lines.length : i
    })(),
  )
  if (format === 'RouterOS') routerOS(s, config)
  else if (format === 'PAN-OS') pan(s, config)
  else if (format === 'Junos') junos(s, config)
  else if (format === 'FortiOS') forti(s, config)
  else if (format === 'Check Point Gaia') gaia(s, config)
  else ios(s, config)
  for (const { text: t } of config) {
    const model = take(t, /^(?:[#!]\s*)?(?:model|hardware model|chassis)\s*[:=]\s*([\w.+-]+)\s*$/i)
    if (model) s.model = clean(model, hardwareToken)
    const version = take(
      t,
      /^(?:[#!]\s*)?(?:junos|gaia|firmware|os version|version)\s*[:=]\s*(R?[\d\w.-]+)\s*$/i,
    )
    if (version) s.release = release(version)
  }
  if (
    new Set(
      config
        .filter((l) => /^(?:hostname |set (?:system host-name|hostname) )/i.test(l.text))
        .map((l) => l.text),
    ).size > 1
  )
    throw Error('Multiple hostnames in one input. Use one text file per device.')
  if (
    has(/^(?:crypto (?:map|ipsec|ikev)|config vpn |set security (?:ike|ipsec)|security ipsec|vpn ipsec)/i)
  )
    warn(
      s,
      'VPN configuration found. Verify negotiated selectors and routes separately before adding a tunnel.',
    )
  if (
    has(
      /^(?:router ospf |ipv6 |ip access-list|ip route |set routing-options static|config firewall policy|access-list )/i,
    )
  )
    warn(s, 'Policy, static routes, IPv6 and dynamic forwarding behavior require a separate review.')
  if (!s.name && !s.ports.size && !s.model) throw Error('No supported hostname, model or interface found.')
  if (format === 'IOS-style CLI' && !s.name && !s.ports.size)
    throw Error('Incomplete device configuration.')
  neighbors(s, lines)
  return finalize(s)
}
export function parseInput(text, start = 1) {
  const lines = normalizeText(text)
  const trimmed = text.trim()
  if (trimmed.startsWith('<')) return [panXML(trimmed, start)]
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    let data
    try {
      data = JSON.parse(trimmed)
    } catch {
      throw Error('Invalid JSON. Check the file format.')
    }
    if (data?.format === 'netform-1') throw Error('This is a Netform project. Use Import design instead.')
    const records = Array.isArray(data) ? data : Array.isArray(data?.devices) ? data.devices : [data]
    if (records.length + start > 301) throw Error('A batch can contain up to 300 devices.')
    const results = records.map((o, i) => jsonDevice(o, start + i)).filter(Boolean)
    if (!results.length) throw Error('No supported device records. Include device identity with port data.')
    if (results.length !== records.length)
      throw Error(
        'Some JSON records lack a supported identity or port data. Separate the device objects and retry.',
      )
    return results
  }
  const record = parseCLI(usable(lines), start)
  if (lines.some((l) => l.long))
    record.warnings.push(
      'One or more lines exceed 4096 characters and were skipped. Verify the input manually.',
    )
  return [record]
}
