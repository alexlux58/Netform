export const extraRefs = {
  permanent: [
    'Fluke · Permanent links and patch cords',
    'https://www.flukenetworks.com/blog/cabling-chronicles/channel-permanent-link-patch-cords-mptl-e2e-oh-my',
  ],
  channels: [
    'Meraki · Channel planning',
    'https://documentation.meraki.com/Wireless/Design_and_Configure/Architecture_and_Best_Practices/Channel_Planning_Best_Practices',
  ],
  dfs: [
    'Meraki · DFS events',
    'https://documentation.meraki.com/Wireless/Operate_and_Maintain/User_Guides/Radio_Settings/Dynamic_Frequency_Selection_%28DFS%29',
  ],
  owe: [
    'Cisco · WPA3 and Enhanced Open',
    'https://www.cisco.com/c/en/us/td/docs/wireless/controller/9800/technical-reference/wpa3-dg.pdf',
  ],
  om12: ['Opengear · OM1200 models', 'https://resources.opengear.com/om/datasheets/om1200/'],
  om22: ['Opengear · OM2200 models', 'https://resources.opengear.com/om/datasheets/om2200/'],
  cm81: ['Opengear · CM8100 models', 'https://resources.opengear.com/cm/datasheets/cm8100/'],
  om12fw: [
    'Opengear · OM1200 firmware',
    'https://ftp.opengear.com/download/opengear_appliances/OM/OM1200/current/OM12xx-Release-Notes.pdf',
  ],
  om22fw: [
    'Opengear · OM2200 firmware',
    'https://ftp.opengear.com/download/opengear_appliances/OM/OM2200/current/OM22xx-Release-Notes.pdf',
  ],
  cmfw: [
    'Opengear · CM8100 firmware',
    'https://ftp.opengear.com/download/opengear_appliances/CM/CM8100/current/CM81xx-Release-Notes.pdf',
  ],
  mx204: [
    'Juniper · MX204',
    'https://www.juniper.net/documentation/us/en/hardware/mx204/topics/concept/mx204-description.html',
  ],
  ccr: ['MikroTik · CCR2004', 'https://mikrotik.com/product/ccr2004_16g_2splus'],
  arista: ['Arista · 7050X3', 'https://www.arista.com/en/products/7050x3-series/specifications'],
  mx9: [
    'Meraki · MX95 / MX105',
    'https://documentation.meraki.com/SASE_and_SD-WAN/MX/Install_and_Get_Started/Installation_Guides/MX95%2F%2FMX105_Series_Hardware_Installation_Guide',
  ],
  cw: [
    'Cisco · CW9166',
    'https://documentation.meraki.com/Wireless/Product_Information/Overviews_and_Datasheets/CW9166_Datasheet',
  ],
  u7: ['Ubiquiti · U7 Pro Max', 'https://techspecs.ui.com/unifi/wifi/u7-pro-max'],
  ap515: [
    'HPE Aruba · AP-515',
    'https://support.arubanetworks.com/DesktopModules/Bring2mind/DMX/Download.aspx?PortalId=0&TabId=77&command=core_download&dmxmodule=512&entryid=37296',
  ],
  vlan: [
    'Cisco · Layer 2 interfaces',
    'https://www.cisco.com/c/en/us/td/docs/switches/datacenter/nexus9000/sw/7-x/interfaces/configuration/guide/b_Cisco_Nexus_9000_Series_NX-OS_Interfaces_Configuration_Guide_7x/configuring_layer_2_interfaces.pdf',
  ],
  macsec: [
    'Cisco · MACsec and MKA',
    'https://www.cisco.com/c/en/us/td/docs/ios-xml/ios/macsec/configuration/xe-16-10/macsec-xe-16-10-book.pdf',
  ],
  lr4: [
    'Cisco · 100G optics',
    'https://www.cisco.com/c/en/us/products/collateral/interfaces-modules/transceiver-modules/datasheet-c78-736282.html',
  ],
  air: [
    'Cisco · High density Wi-Fi',
    'https://www.cisco.com/c/en/us/td/docs/wireless/controller/technotes/8-7/b_wireless_high_client_density_design_guide.html',
  ],
  air6: [
    'Meraki · Wi-Fi 6E',
    'https://documentation.meraki.com/Wireless/Operate_and_Maintain/FAQs/Wi-Fi_6E_Frequently_Asked_Questions',
  ],
  wifiPlan: [
    'Cisco · Wireless design',
    'https://www.cisco.com/c/en/us/support/docs/wireless/catalyst-9800-series-wireless-controllers/222000-design-guide-cx-wireless-for-large-pub.html',
  ],
  ...Object.fromEntries(
    [
      [4456, 'iBGP route reflection'],
      [7432, 'EVPN split horizon'],
      [2453, 'RIP split horizon'],
      [9568, 'VRRPv3'],
      [7454, 'BGP operations'],
      [8212, 'eBGP policy'],
    ].map(([num, name]) => [
      'r' + num,
      ['RFC ' + num + ' · ' + name, 'https://www.rfc-editor.org/rfc/rfc' + num + '.html'],
    ]),
  ),
}
export function expanded(base, mx, junos) {
  const og = (model, serial, ref, lte = false) =>
    base('Console servers', 'Opengear', model, 'og', 2, {
      serial,
      lte,
      os: 'Opengear',
      version: '25.11.3',
      versions: ['25.11.0', '25.11.1', '25.11.2', '25.11.3', ...(ref === 'cm81' ? ['25.11.4'] : [])],
      refs: [ref, ref === 'cm81' ? 'cmfw' : ref + 'fw'],
      note:
        serial +
        ' RS-232 ports · ' +
        (lte ? 'Integrated LTE' : 'No internal LTE') +
        '. Two Ethernet uplinks modeled. Verify pinout and speed per console.',
    })
  const server = (label, opts = {}) =>
    base('Servers', 'Generic', label, 'server', 2, {
      fiber: 2,
      fspeeds: [10],
      ...opts,
      note: 'Illustrative two-port copper and two-port 10G host. Confirm the installed NICs and independent management controller.',
    })
  const mx9 = (model) =>
    base('Firewalls', 'Cisco Meraki', model, 'silver', 4, {
      ...mx,
      version: '19.2',
      fiber: 2,
      fspeeds: [1, 10],
      refs: ['mx9', 'mxOS', 'mxVPN'],
      note: 'LAN interfaces only.',
    })
  return {
    mx95: mx9('MX95'),
    mx105: mx9('MX105'),
    mx204: base('Routers', 'Juniper', 'MX204', 'router', 0, {
      ...junos,
      speeds: [],
      fiber: 12,
      fspeeds: [10, 100],
      fast: 4,
      regular: 8,
      note: 'Eight 10G and four 100G profiles. Breakouts and 40G are outside this model.',
    }),
    ccr: base('Routers', 'MikroTik', 'CCR2004-16G-2S+', 'silver', 16, {
      fiber: 2,
      fspeeds: [10],
      os: 'RouterOS',
      versions: ['7.12', '7.14', '7.16', '7.17', '7.18', '7.19', '7.20'],
      version: '7.18',
    }),
    arista: base('Switches', 'Arista', '7050SX3-48YC8', 'aruba', 0, {
      speeds: [],
      fiber: 56,
      fspeeds: [10, 100],
      fast: 8,
      regular: 48,
      os: 'EOS',
      versions: ['4.28', '4.29', '4.30', '4.31', '4.32', '4.33'],
      version: '4.32',
      note: 'Models 48 downlinks at 10G and 8 uplinks at 100G. Check breakout mode and optic coding.',
    }),
    u7: base('Access points', 'Ubiquiti', 'UniFi U7 Pro Max', 'u6', 1, {
      six: true,
      watts: 30,
      speeds: [1, 2.5],
      os: 'UniFi',
      versions: ['7.0', '7.1', '7.2', '8.0'],
      version: '7.1',
    }),
    cw: base('Access points', 'Cisco Meraki', 'CW9166', 'mr', 1, {
      six: true,
      watts: 30,
      speeds: [1, 2.5, 5],
      os: 'MR',
      versions: ['29', '30', '31', '32'],
      version: '31',
      note: 'PoE+ plan excludes USB power. Check UPOE if USB is required.',
    }),
    ap515: base('Access points', 'HPE Aruba', 'AP-515', 'mr', 1, {
      watts: 30,
      speeds: [1, 2.5],
      os: 'ArubaOS',
      versions: ['8.9', '8.10', '8.11', '8.12'],
      version: '8.10',
      note: 'Primary uplink only.',
    }),
    om1204: og('OM1204', 4, 'om12'),
    om1204l: og('OM1204-L', 4, 'om12', true),
    om1208: og('OM1208', 8, 'om12'),
    om1208l: og('OM1208-L', 8, 'om12', true),
    om2216: og('OM2216-L', 16, 'om22', true),
    om2232: og('OM2232-L', 32, 'om22', true),
    om2248: og('OM2248-L', 48, 'om22', true),
    cm8116: og('CM8116', 16, 'cm81'),
    cm8132: og('CM8132', 32, 'cm81'),
    cm8148: og('CM8148', 48, 'cm81'),
    modem: base('Out of band', 'Generic', 'LTE / 5G router', 'router', 2, { lte: true, fiveG: true }),
    sim: base('Out of band', 'Generic', 'Mobile carrier', 'tower', 0, { speeds: [], tower: true }),
    noc: base('Out of band', 'Generic', 'Management hub', 'cloud', 12, { hub: true }),
    transit: base('WAN', 'Generic', 'IP transit', 'cloud', 4, { fiber: 8, fspeeds: [1, 10, 100] }),
    dns: server('DNS resolver'),
    auth: server('RADIUS / TACACS+'),
    time: server('NTP server'),
    dhcp: server('DHCP server'),
    logs: server('Syslog collector'),
    monitor: server('Monitoring server'),
    file: server('File server'),
    hyper: server('Hypervisor'),
    web: server('Web server'),
    database: server('Database server'),
    print: server('Print server'),
    jump: server('Jump host'),
  }
}
export const special = {
  ebgp: { name: 'eBGP', kind: 'Routing', virtual: true, hidden: true, color: '#ad6c30' },
  serial: {
    name: 'Serial console',
    kind: 'Management',
    color: '#058e9b',
    virtual: true,
    desc: 'RS-232 · out of band',
  },
  cell: {
    name: 'Cellular',
    kind: 'Management',
    color: '#058e9b',
    virtual: true,
    desc: 'LTE or 5G backhaul',
  },
  ibgp: { name: 'iBGP', kind: 'Routing', color: '#ad6c30', virtual: true, desc: 'Internal BGP session' },
}
export const linkKind = (key, service = 'data') =>
  Object.hasOwn(special, key) || key === 'vpn' ? key : 'physical-' + service
export const other = (e, id) => (e.a === id ? e.b : e.a)
export const ends = (e, id) => e.a === id || e.b === id
export const managementJack = (e, i) =>
  e.plan?.service === 'oob' && e.key.startsWith('cat') && e.rate === 1 && e.ports?.[i]?.management === true
export const isData = (e) => !Object.hasOwn(special, e.key) && !['oob', 'sync'].includes(e.plan?.service)
