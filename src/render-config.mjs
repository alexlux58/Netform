// Only typed values and canonical model ports enter the command renderer.
import { parseVlans } from './vlan.mjs'
import { channels } from './wireless.mjs'
const json = (obj) => JSON.stringify(obj, null, 2) + '\n'
const plain = (lines) => lines.join('\n') + '\n'
const cidrMask = (value) => {
  const [ip, len] = value.split('/')
  const bits = '1'.repeat(+len).padEnd(32, '0')
  return (
    ip +
    ' ' +
    bits
      .match(/.{8}/g)
      .map((b) => parseInt(b, 2))
      .join('.')
  )
}
function switchCLI(r, ports, vlans) {
  const driver = r.profile.driver,
    cx = driver === 'cx',
    ios = driver === 'ios'
  const ip = (v) => ' ip address ' + (ios ? cidrMask(v) : v)
  const out = ['hostname ' + r.host]
  for (const id of vlans) if (id !== 1) out.push('vlan ' + id, 'exit')
  if (r.svi) {
    out.push('interface ' + (cx ? 'vlan ' : 'Vlan') + r.svi.vid, ip(r.svi.address))
    if (r.vrrp) {
      const base = ' vrrp ' + r.vrrp.id
      out.push(
        base + ' ipv4 version 3',
        base + ' priority-level ' + r.vrrp.priority,
        base + ' ipv4 ' + r.vrrp.vip,
      )
    }
    out.push('exit')
  }
  for (const p of ports) {
    out.push('interface ' + p.name, ' description ' + p.description)
    if (p.mode === 'routed') out.push(' no switchport', ip(p.address))
    if (p.mode === 'trunk' || p.mode === 'access') {
      if (!cx) out.push(' switchport', ' switchport mode ' + p.mode)
      if (p.mode === 'access') out.push((cx ? ' vlan access ' : ' switchport access vlan ') + p.vid)
      else
        out.push(
          (cx ? ' vlan trunk native ' : ' switchport trunk native vlan ') + p.vid,
          (cx ? ' vlan trunk allowed ' : ' switchport trunk allowed vlan ') + p.allowed,
        )
    }
    out.push('exit')
  }
  if (r.sessions.length) {
    out.push('router bgp ' + r.asn)
    for (const s of r.sessions) out.push(' neighbor ' + s.remote + ' remote-as ' + s.asn)
    out.push('exit')
  }
  return plain(out)
}
function junos(r, ports, vlans) {
  const out = ['set system host-name ' + r.host]
  const label = (id) => (+id === 1 ? 'default' : 'NF-' + id)
  for (const id of vlans) if (id !== 1) out.push('set vlans ' + label(id) + ' vlan-id ' + id)
  for (const p of ports) {
    const base = 'set interfaces ' + p.name
    out.push(base + ' description "' + p.description + '"')
    if (p.address) out.push(base + ' unit 0 family inet address ' + p.address)
    if (p.mode === 'access' || p.mode === 'trunk') {
      const family = base + ' unit 0 family ethernet-switching'
      out.push(family + ' interface-mode ' + p.mode)
      if (p.mode === 'trunk') out.push(base + ' native-vlan-id ' + p.vid)
      const members =
        p.mode === 'access'
          ? [label(p.vid)]
          : p.allowed === 'all'
            ? ['all']
            : [...parseVlans(p.allowed)].map(label)
      for (const name of members) out.push(family + ' vlan members ' + name)
    }
  }
  if (r.sessions.length) {
    out.push(
      'set routing-options autonomous-system ' + r.asn,
      'set protocols bgp group NF-INTERNAL type internal',
    )
    for (const s of r.sessions) out.push('set protocols bgp group NF-INTERNAL neighbor ' + s.remote)
  }
  return plain(out)
}
function routerOS(r, ports) {
  const out = ['/system identity set name=' + r.host]
  for (const p of ports) {
    out.push(
      '/interface ethernet set [find where default-name=' + p.name + '] comment="' + p.description + '"',
    )
    if (p.address) out.push('/ip address add address=' + p.address + ' interface=' + p.name)
  }
  // 7.20 introduced explicit routing instances. Previous releases keep the AS on the connection.
  const explicit = r.version === '7.20'
  if (explicit && r.sessions.length) out.push('/routing/bgp/instance add name=NF-INTERNAL as=' + r.asn)
  for (const s of r.sessions)
    out.push(
      '/routing/bgp/connection add name=NF-' +
        s.remote.replaceAll('.', '-') +
        ' ' +
        (explicit ? 'instance=NF-INTERNAL' : 'as=' + r.asn) +
        ' local.role=ibgp remote.address=' +
        s.remote +
        ' remote.as=' +
        r.asn,
    )
  return plain(out)
}
function dashboard(r, ports) {
  const requests = []
  const put = (operation, path, body) =>
    requests.push({ operation, method: 'PUT', path: '/api/v1' + path, body })
  const device = '/devices/{serial}'
  put('updateDevice', device, { name: r.host })
  for (const p of ports) {
    const body = r.profile.mx ? {} : { name: p.description }
    if (p.vid) Object.assign(body, { type: p.mode, vlan: +p.vid })
    if (p.allowed) body.allowedVlans = p.allowed
    if (r.profile.mx)
      put('updateNetworkAppliancePort', '/networks/{networkId}/appliance/ports/' + p.name, body)
    else put('updateDeviceSwitchPort', device + '/switch/ports/' + p.name, body)
  }
  const c = r.radio
  if (c && channels(c.band).includes(c.channel)) {
    const key = c.band === '5' ? 'fiveGhzSettings' : 'twoFourGhzSettings'
    put('updateDeviceWirelessRadioSettings', device + '/wireless/radio/settings', {
      [key]: {
        channel: +c.channel,
        ...(c.band === '5' &&
        ['20', '40', '80'].includes(c.width) &&
        !r.checks.some((t) => t.title === 'Review channel width')
          ? { channelWidth: +c.width }
          : {}),
      },
    })
  }
  return json({
    format: 'Netform · Dashboard API v1 request plan',
    model: r.d.model,
    firmware: r.d.os + ' ' + r.version,
    requests,
  })
}
function worksheet(r, ports) {
  const c = r.plan
  return json({
    format: 'Netform controller worksheet · manual entry',
    controller: r.profile.label,
    model: r.d.model,
    firmware: r.d.os + ' ' + r.version,
    deviceName: r.host,
    ...(r.profile.switching
      ? {
          ports: ports.map((p) => ({
            port: p.name,
            name: p.description,
            ...(p.vid
              ? {
                  nativeNetworkVlan: +p.vid,
                  taggedVlanManagement:
                    p.mode === 'access' ? 'Block All' : p.allowed === 'all' ? 'Allow All' : 'Custom',
                  ...(p.allowed && p.allowed !== 'all'
                    ? { taggedVlans: [...parseVlans(p.allowed)].filter((n) => n !== +p.vid) }
                    : {}),
                }
              : {}),
          })),
        }
      : {}),
    ...(c.radio
      ? {
          radio: {
            bandGHz: c.band,
            channel: c.channel,
            widthMHz: c.width,
            clientVlan: c.ssidVlan,
            security: c.security,
            protectedManagementFrames: c.pmf,
          },
        }
      : {}),
  })
}
export function render(r) {
  const ports = r.ports.filter((x) => x.active)
  const ids = new Set()
  if (r.svi) ids.add(+r.svi.vid)
  for (const p of ports) {
    if (p.vid) ids.add(+p.vid)
    if (p.allowed && p.allowed !== 'all') {
      const allowed = parseVlans(p.allowed)
      if (allowed.size <= 128)
        for (const v of allowed) if (r.n.type !== 'cat' || v < 1002 || v > 1005) ids.add(v)
    }
  }
  const vlans = [...ids].sort((a, b) => a - b)
  if (r.profile.kind === 'Worksheet') return worksheet(r, ports)
  switch (r.profile.driver) {
    case 'dashboard':
      return dashboard(r, ports)
    case 'ios':
    case 'cx':
    case 'eos':
      return switchCLI(r, ports, vlans)
    case 'junos':
      return junos(r, ports, vlans)
    case 'ros':
      return routerOS(r, ports)
    case 'gaia': {
      const out = ['set hostname ' + r.host]
      for (const p of ports) {
        out.push('set interface ' + p.name + ' comments "' + p.description + '"')
        if (p.address)
          out.push('set interface ' + p.name + ' ipv4-address ' + p.address.replace('/', ' mask-length '))
      }
      return plain(out)
    }
    case 'pan': {
      const out = ['set deviceconfig system hostname ' + r.host]
      for (const p of ports) {
        const base = 'set network interface ethernet ' + p.name
        out.push(base + ' comment "' + p.description + '"')
        if (p.address) out.push(base + ' layer3 ip ' + p.address)
      }
      return plain(out)
    }
    case 'forti': {
      const out = ['config system global', '    set hostname "' + r.host + '"', 'end']
      if (ports.length) {
        out.push('config system interface')
        for (const p of ports) {
          out.push('    edit "' + p.name + '"', '        set description "' + p.description + '"')
          if (p.address) out.push('        set ip ' + cidrMask(p.address))
          out.push('    next')
        }
        out.push('end')
      }
      return plain(out)
    }
    case 'ogcli': {
      const out = [`ogcli update hostname 'hostname="${r.host}"'`]
      for (const c of r.consoles)
        if (c.valid) out.push(`ogcli update port "port${c.port.padStart(2, '0')}" 'label="${c.other}"'`)
      return plain(out)
    }
    default:
      throw Error('No matching configuration renderer.')
  }
}
