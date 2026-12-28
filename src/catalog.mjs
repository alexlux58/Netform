// Source keys are fixed by the app. Imported projects cannot introduce URLs.
const meraki = 'https://documentation.meraki.com/'
const sase = meraki + 'SASE_and_SD-WAN/MX/'
const cisco = 'https://www.cisco.com/c/en/us/'
const ui = 'https://techspecs.ui.com/unifi/'
const cp = 'https://sc1.checkpoint.com/documents/'
const pan = 'https://docs.paloaltonetworks.com/'
const juniper = 'https://www.juniper.net/'
import { expanded, extraRefs, special } from './expansion.mjs'
export const refs = {
  ...extraRefs,
  srx: [
    'Juniper · SRX300',
    juniper + 'documentation/us/en/hardware/srx300/topics/topic-map/srx300-chassis.html',
  ],
  ex: [
    'Juniper · EX2300',
    juniper + 'content/dam/www/assets/datasheets/us/en/switches/ex2300-ethernet-switch-datasheet.pdf',
  ],
  junOS: [
    'Juniper · Junos upgrade policies',
    juniper +
      'documentation/us/en/software/junos/release-notes/23.4/junos-release-notes-23.4r1/junos-release-notes-23.4r1.pdf',
  ],
  junVPN: [
    'Juniper · Route-based traffic selectors',
    juniper +
      'documentation/us/en/software/junos/vpn-ipsec/topics/topic-map/security-traffic-selectors-in-route-based-vpns.html',
  ],
  mxVPN: [
    'Meraki · IPsec mode & firmware matrix',
    sase +
      'Design_and_Configure/Configuration_Guides/Site-to-site_VPN/IKEv1_and_IKEv2_for_IPsec_VPN_Peers_Compared',
  ],
  mxOS: [
    'Meraki · Product firmware restrictions',
    meraki +
      'Platform_Management/Product_Information/Compatibility_and_Firmware/Firmware_Upgrades/Product_Firmware_Version_Restrictions',
  ],
  cpVPN: [
    'Check Point · Domain and route VPNs',
    cp +
      'R81.20/WebAdminGuides/EN/CP_R81.20_SitetoSiteVPN_AdminGuide/Content/Topics-VPNSG/Check-Point-VPN.htm',
  ],
  cpOS: [
    'Check Point · R82 upgrade paths',
    cp + 'R82/WebAdminGuides/EN/CP_R82_RN/Content/Topics-RN/Supported-Upgrade-Paths.htm',
  ],
  paVPN: [
    'Palo Alto · Proxy IDs and selectors',
    pan +
      'network-security/ipsec-vpn/administration/set-up-site-to-site-vpn/set-up-an-ike-gateway/configure-ikev2-traffic-selectors',
  ],
  paOS: [
    'Palo Alto · PAN-OS upgrade paths',
    pan +
      'pan-os/11-1/pan-os-upgrade/upgrade-pan-os/upgrade-the-firewall-pan-os/determine-the-upgrade-path',
  ],
  fortOS: ['Fortinet · Upgrade Path Tool', 'https://docs.fortinet.com/upgrade-tool/fortigate'],
  copper: [
    'Cisco · Multigigabit Ethernet',
    cisco +
      'solutions/collateral/enterprise-networks/catalyst-multigigabit-switching/nb-06-transform-multigigabit-wp-cte-en.html',
  ],
  channel: [
    'Fluke · Channel length',
    'https://www.flukenetworks.com/blog/cabling-chronicles/going-distance',
  ],
  cat6: [
    'Fluke · Testing Cat 6 at 10G',
    'https://www.flukenetworks.com/knowledge-base/applicationstandards-articles-copper/10gbase-t-field-testing-requirements',
  ],
  fiber: [
    'Cisco · 10G optical reach',
    cisco + 'products/collateral/interfaces-modules/transceiver-modules/data_sheet_c78-455693.html',
  ],
  sx: [
    'Cisco · Gigabit SFP reach',
    cisco +
      'products/collateral/interfaces-modules/gigabit-ethernet-gbic-sfp-modules/datasheet-c78-366584.html',
  ],
  poe: [
    'Cisco · PoE power classes',
    cisco +
      'support/docs/switches/catalyst-9300-series-switches/220318-verify-differences-between-poe-802-3at-8.html',
  ],
  mx85: ['Meraki · MX85', sase + 'Product_Information/Overviews_and_Datasheets/MX85_Datasheet'],
  mx64: ['Meraki · MX64', sase + 'Product_Information/Overviews_and_Datasheets/MX64_and_MX65_Datasheet'],
  quantum: [
    'Check Point · 6200',
    'https://www.checkpoint.com/tw/downloads/products/6200-security-gateway-datasheet.pdf',
  ],
  forti: [
    'Fortinet · FortiGate 60F',
    'https://www.fortinet.com/resources/data-sheets/fortigate-fortiwifi-60f-series',
  ],
  pa: [
    'Palo Alto · PA-400 interfaces',
    pan + 'hardware/pa-400-hardware-reference/pa-400-firewall-overview/pa-400-front-panel',
  ],
  cat: [
    'Cisco · Catalyst 9200L',
    cisco + 'td/docs/switches/lan/catalyst9200/hardware/install/b-c9200-hig/product_overview.html',
  ],
  aruba: [
    'HPE Aruba · CX 6100',
    'https://www.arubanetworks.com/techdocs/hardware/switches/6100/IGSG/igsg_6000-6100.pdf',
  ],
  ms: [
    'Meraki · MS120',
    meraki + 'Switching/MS_-_Switches/Product_Information/Overviews_and_Datasheets/MS120_Datasheet',
  ],
  mr: ['Meraki · MR46', meraki + 'Wireless/Product_Information/Overviews_and_Datasheets/MR46_Datasheet'],
  lite: ['Ubiquiti · Lite 8 PoE', ui + 'switching/usw-lite-8-poe'],
  udm: ['Ubiquiti · Dream Machine Pro', ui + 'cloud-gateways/udm-pro'],
  u6: ['Ubiquiti · U6 Pro', ui + 'wifi/u6-pro'],
}
export const modes = {
  route: 'Route-based',
  dynamic: 'Route-based · dynamic',
  static: 'Route-based · static',
  policy: 'Policy-based',
}
export const mxVersions = [
  '15.44',
  '16.8',
  '16.9',
  '16.16',
  '17.10',
  '18.1',
  '18.2',
  '19.1.4',
  '19.2',
  '26.1',
  '26.2',
]
const mx = {
  os: 'MX',
  versions: mxVersions,
  modes: ['dynamic', 'static', 'policy'],
  refs: ['mxOS', 'mxVPN'],
}
const base = (group, vendor, model, art, ports, opts = {}) => ({
  group,
  vendor,
  model,
  art,
  ports,
  speeds: [1],
  fiber: 0,
  fspeeds: [],
  poe: 0,
  budget: 0,
  refs: [],
  versions: [],
  ...opts,
})
const fw = (...args) => base('Firewalls', ...args)
const sw = (...args) => base('Switches', ...args)
const wifi = (...args) => base('Access points', ...args)
const end = (name, art, opts) => base('Endpoints', 'Generic', name, art, 1, opts)
const unifi = { os: 'UniFi', versions: ['6.5', '6.6', '7.0', '7.1'], version: '6.6' }
const junos = {
  os: 'Junos',
  versions: ['20.4', '21.1', '21.4', '22.4', '23.4'],
  version: '23.4',
  refs: ['junOS'],
}
const sw24 = { fiber: 4, fspeeds: [1, 10], poe: 24, budget: 370 }
export const devices = {
  mx85: fw('Cisco Meraki', 'MX85', 'silver', 8, {
    ...mx,
    version: '19.1.4',
    fiber: 2,
    fspeeds: [1],
    label: 'Meraki MX85',
    note: 'LAN ports only. The PoE+ WAN port is excluded.',
  }),
  quantum: fw('Check Point', 'Quantum 6200', 'quantum', 8, {
    os: 'Gaia',
    versions: ['R80.30', 'R80.40', 'R81', 'R81.10', 'R81.20', 'R82'],
    version: 'R81.20',
    modes: ['policy', 'route'],
    refs: ['cpOS', 'cpVPN'],
    label: 'Check Point 6200',
    note: 'Base data ports only. Management, sync and expansion ports excluded.',
  }),
  forti: fw('Fortinet', 'FortiGate 60F', 'forti', 5, {
    os: 'FortiOS',
    versions: ['6.4', '7.0', '7.2', '7.4', '7.6'],
    version: '7.4',
    modes: ['route', 'policy'],
    refs: ['fortOS'],
    note: 'Five internal ports. WAN, DMZ and FortiLink excluded.',
  }),
  pa: fw('Palo Alto Networks', 'PA-440', 'pa', 8, {
    os: 'PAN-OS',
    versions: ['10.1', '10.2', '11.0', '11.1', '11.2', '12.1'],
    version: '11.1',
    modes: ['route'],
    refs: ['paVPN', 'paOS'],
  }),
  mx64: fw('Cisco Meraki', 'MX64', 'silver', 4, {
    ...mx,
    version: '18.1',
    modes: ['policy', 'dynamic', 'static'],
    label: 'Meraki MX64',
  }),
  srx: fw('Juniper', 'SRX300', 'srx', 6, {
    ...junos,
    modes: ['route', 'policy'],
    fiber: 2,
    fspeeds: [1],
    refs: ['junOS', 'junVPN'],
    label: 'Juniper SRX300',
  }),
  cat: sw('Cisco', 'Catalyst 9200L', 'cat', 24, {
    ...sw24,
    os: 'IOS XE',
    versions: ['17.6', '17.9', '17.12', '17.15'],
    version: '17.12',
    sku: 'C9200L-24P-4X',
    note: 'Default 600 W AC supply.',
  }),
  aruba: sw('HPE Aruba', 'CX 6100', 'aruba', 24, {
    ...sw24,
    os: 'AOS-CX',
    versions: ['10.10', '10.12', '10.13', '10.14', '10.15'],
    version: '10.13',
    sku: 'JL677A',
    label: 'Aruba CX 6100',
  }),
  ex: sw('Juniper', 'EX2300-24P', 'ex', 24, { ...sw24, ...junos }),
  ms: sw('Cisco Meraki', 'MS120-24P', 'ms', 24, {
    ...sw24,
    fspeeds: [1],
    os: 'MS',
    versions: ['9.36', '15.22', '16.9', '17.2'],
    version: '16.9',
    refs: ['mxOS'],
  }),
  lite: sw('Ubiquiti', 'UniFi Lite 8 PoE', 'lite', 8, {
    ...unifi,
    poe: 4,
    budget: 52,
    sku: 'USW-Lite-8-PoE',
  }),
  multi: sw('Generic', '10G switch', 'cat', 12, {
    speeds: [1, 2.5, 5, 10],
    fiber: 4,
    fspeeds: [1, 10],
    note: 'Planning assumption. Twelve multigigabit ports and four optical uplinks.',
  }),
  mr: wifi('Cisco Meraki', 'MR46', 'mr', 1, {
    os: 'MR',
    versions: ['26.7', '28', '29', '30', '31'],
    version: '30',
    speeds: [1, 2.5],
    watts: 30,
    refs: ['mxOS'],
    label: 'Meraki MR46',
  }),
  u6: wifi('Ubiquiti', 'UniFi U6 Pro', 'u6', 1, { ...unifi, watts: 15.4 }),
  udm: base('Gateways', 'Ubiquiti', 'Dream Machine Pro', 'udm', 8, {
    os: 'UniFi OS',
    versions: ['3.2', '4.0', '4.1', '4.2'],
    version: '4.1',
    fiber: 1,
    fspeeds: [1, 10],
    note: 'LAN interfaces only.',
  }),
  router: base('Gateways', 'Generic', 'Router', 'router', 4, {
    modes: ['route', 'policy'],
    fiber: 2,
    fspeeds: [1, 10],
  }),
  printer: end('Network printer', 'printer'),
  workstation: end('Workstation', 'computer'),
  server: end('Server', 'server', { ports: 2, speeds: [1, 10], fiber: 2, fspeeds: [1, 10] }),
  camera: end('IP camera', 'camera', { watts: 15.4 }),
  phone: end('VoIP phone', 'phone', { watts: 15.4 }),
  cloud: base('WAN', 'Generic', 'Internet', 'cloud', 32, {
    speeds: [1, 2.5, 5, 10],
    fiber: 32,
    fspeeds: [1, 10],
    note: 'Abstract ISP handoff. Internet is never treated as a private transit path.',
  }),
}
Object.assign(devices, expanded(base, mx, junos))
devices.unmapped = base('Gateways', 'Generic', 'Unmapped hardware', 'router', 0, {
  speeds: [],
  hidden: true,
  note: 'Choose a matching catalog model to enable port, power and release checks.',
})
export const media = {
  ...special,
  unknown: { name: 'Unspecified link', kind: 'Import', unknown: true, hidden: true, color: '#778399' },
  lr4: {
    name: 'OS2 · 100G',
    kind: 'Fiber',
    color: '#d9972a',
    rates: { 100: 10000 },
    optic: '100GBASE-LR4',
  },
  cat5e: { name: 'Cat 5e', kind: 'Copper', color: '#4286e8', rates: { 1: 100, 2.5: 100, 5: 100 } },
  cat6: { name: 'Cat 6', kind: 'Copper', color: '#367cf3', rates: { 1: 100, 2.5: 100, 5: 100, 10: 55 } },
  cat6a: { name: 'Cat 6A', kind: 'Copper', color: '#2b53ad', rates: { 1: 100, 2.5: 100, 5: 100, 10: 100 } },
  om2: { name: 'OM2', kind: 'Fiber', color: '#e5833c', rates: { 1: 550 }, optic: '1000BASE-SX' },
  om3: { name: 'OM3', kind: 'Fiber', color: '#0eae9f', rates: { 10: 300 }, optic: '10GBASE-SR' },
  om4: { name: 'OM4', kind: 'Fiber', color: '#c15397', rates: { 10: 400 }, optic: '10GBASE-SR' },
  os2: { name: 'OS2', kind: 'Fiber', color: '#deae26', rates: { 10: 10000 }, optic: '10GBASE-LR' },
  vpn: { name: 'IPsec VPN', kind: 'Tunnel', color: '#7c4ae8' },
}
export const mediaRefs = (key) =>
  key === 'unknown'
    ? []
    : key === 'ebgp'
      ? ['r7454', 'r8212']
      : key === 'lr4'
        ? ['lr4']
        : key === 'ibgp'
          ? ['r4456']
          : media[key].virtual
            ? ['om12', 'om22', 'cm81']
            : key === 'vpn'
              ? ['mxVPN', 'cpVPN', 'paVPN', 'junVPN']
              : key === 'om2'
                ? ['sx']
                : media[key].optic
                  ? ['fiber']
                  : ['channel', 'copper', 'cat6']
export const speedName = (n) => n + ' Gbps'
export const isLeaf = (d) =>
  ['Access points', 'Endpoints', 'WAN', 'Out of band', 'Servers', 'Console servers'].includes(
    devices[d.type].group,
  )
export const shortName = (d) => d.name || devices[d.type].model
export const catalogLinks = (type) => [...(refs[type] ? [type] : []), ...devices[type].refs]
export function cableNote(key, rate) {
  const m = media[key]
  if (m.optic)
    return (
      m.optic + ' at both ends. Verify module support, connectors and total optical loss before ordering.'
    )
  if (key === 'cat6' && rate === 10)
    return '37 m is the conservative target. Between 37 and 55 m, alien crosstalk can limit performance. Qualify existing runs and specify Cat 6A for new 10G channels.'
  return (
    'Allow 90 m for the permanent link plus up to 10 m of patch leads. ' +
    (rate > 1 && key !== 'cat6a'
      ? 'Qualify installed cable for multigigabit service and alien crosstalk.'
      : 'Include patch leads in the total length.')
  )
}
