// Deliberate per-model scope. New catalog entries require a renderer review before use.
import { devices } from './catalog.mjs'
import { portKey } from './source.mjs'
const sources = {
  arv: 'https://www.arista.com/en/um-eos/eos-vrrp-and-varp',
  svi: 'https://www.arubanetworks.com/techdocs/AOS-CX/10.13/PDF/fundamentals_4100i-6000-6100.pdf#page=49',
  bgpConn: 'https://manual.mikrotik.com/docs/cli-reference/routing/bgp/connection/',
  radio:
    'https://docs.ansible.com/projects/ansible/latest/collections/cisco/meraki/devices_wireless_radio_settings_module.html',
  cat: 'https://www.cisco.com/c/en/us/td/docs/switches/lan/catalyst9200/software/release/17-12/configuration_guide/vlan/b_1712_vlan_9200_cg.pdf#page=62',
  ex: 'https://www.juniper.net/documentation/us/en/software/junos/open-config/topics/concept/openconfig-vlan-mapping.html',
  mx: 'https://www.juniper.net/documentation/us/en/software/junos/interfaces-ethernet/topics/topic-map/port-speed-mx-routers.html',
  eos: 'https://www.arista.com/en/um-eos/eos-virtual-lans-vlans',
  aos: 'https://www.arubanetworks.com/techdocs/AOS-CX/10.13/PDF/l2_bridging_4100i-6000-6100-6200.pdf#page=69',
  gaia: 'https://sc1.checkpoint.com/documents/R81.20/WebAdminGuides/EN/CP_R81.20_Gaia_AdminGuide/CP_R81.20_Gaia_AdminGuide.pdf#page=111',
  fort: 'https://docs.fortinet.com/document/fortigate/7.4.4/cli-reference/317104469/config-system-interface',
  ros: 'https://help.mikrotik.com/docs/spaces/ROS/pages/328247/IP%20Addressing',
  og: 'https://resources.opengear.com/om/manuals/25.11/Content/OGCLI_Guide.htm',
  unid: 'https://help.ui.com/hc/en-us/articles/26136855808919-Switch-Port-VLAN-Assignment-Trunk-Access-Ports',
  ap: 'https://developer.arubanetworks.com/aos8/docs/day-1-configuration-tasks',
  bgpR: 'https://help.mikrotik.com/docs/spaces/ROS/pages/328220/BGP',
  bgpJun:
    'https://www.juniper.net/documentation/us/en/software/junos/cli-reference/topics/ref/statement/type-edit-protocols-bgp.html',
  cpbank:
    'https://sc1.checkpoint.com/documents/6000_7000/GSG/EN/Content/Topics/GSG_6000_7000/6000-Appliances-Hardware.htm',
  jex: 'https://www.juniper.net/documentation/us/en/hardware/ex2300/ex2300.pdf#page=166',
  males: 'https://www.juniper.net/documentation/us/en/hardware/srx300/srx300.pdf#page=58',
  mxbank:
    'https://documentation.meraki.com/SASE_and_SD-WAN/MX/Product_Information/Overviews_and_Datasheets/MX85_Datasheet',
  mx95phy:
    'https://documentation.meraki.com/SASE_and_SD-WAN/MX/Install_and_Get_Started/Installation_Guides/MX95%2F%2FMX105_Series_Hardware_Installation_Guide',
  mx64phy:
    'https://documentation.meraki.com/SASE_and_SD-WAN/MX/Install_and_Get_Started/Installation_Guides/MX64_Installation_Guide',
  gaianame:
    'https://sc1.checkpoint.com/documents/R82/WebAdminGuides/EN/CP_R82_Gaia_AdminGuide/Content/Topics-GAG/Hosts-and-DNS-System-Name.htm?TocPath=Network+Management%7CHosts+and+DNS%7C_____1',
  eosPort: 'https://www.arista.com/assets/data/pdf/Datasheets/7050X3-Datasheet.pdf#page=9',
  ogcm: 'https://resources.opengear.com/cm/manuals/25.11.1/Content/Console_Manager_User_Guide.pdf#page=366',
  pa: 'https://knowledgebase.paloaltonetworks.com/KCSArticleDetail?id=kA10g000000Cm2lCAC&lang=en_US',
  bgpEos: 'https://www.arista.com/en/um-eos/eos-border-gateway-protocol-bgp',
  ms: 'https://github.com/meraki/dashboard-api-python/blob/main/meraki/api/switch.py',
  mr: 'https://github.com/meraki/dashboard-api-python/blob/main/meraki/api/wireless.py',
  mxa: 'https://github.com/meraki/dashboard-api-python/blob/main/meraki/api/appliance.py',
  meraki: 'https://developer.cisco.com/meraki/api-v1/update-device/',
}

const family = (driver, label, ext, keys, check, options = {}) => ({
  driver,
  label,
  ext,
  sources: keys.split(' ').map((k) => sources[k]),
  check,
  ...options,
})
const bridge = { switching: true, svi: true }
const routed = { routed: true }
const bgp = { routed: true, bgp: true }
const overlay = { kind: 'Worksheet' }
const dashboard = (keys, options) =>
  family(
    'dashboard',
    'Dashboard API',
    'requests.json',
    'meraki ' + keys,
    'Verify the correct serial, network ID, port numbering, template binding and existing Dashboard values. Compare read-back and client reachability after a lab change.',
    { kind: 'API', ...options },
  )
const consoleProfile = (key) =>
  family(
    'ogcli',
    'Opengear ogcli',
    'ogcli.txt',
    key,
    'Compare ogcli get ports with the patch list. Verify the label, serial parameters, output and return keystrokes from an independent recovery path.',
    { console: true },
  )
const mx = (key) => dashboard('mxa ' + key, { switching: true, mx: true })
const ap = dashboard('mr radio', { radio: true })
const ui = family(
  'unifi',
  'UniFi Network',
  'worksheet.json',
  'unid',
  'Use the correct site and controller version. Confirm native and tagged networks, then test the management network and an associated client.',
  overlay,
)
export const profiles = {
  cat: family(
    'ios',
    'IOS XE CLI',
    'cfg',
    'cat',
    'Compare show interfaces status, show interfaces trunk, show vlan brief and show ip interface brief. Check the connected route and a reply.',
    { ...bridge, ...routed },
  ),
  aruba: family(
    'cx',
    'AOS-CX CLI',
    'cfg',
    'aos svi',
    'Check show interface brief, show vlan and show ip interface brief. Verify the return path to the management VLAN.',
    bridge,
  ),
  arista: family(
    'eos',
    'EOS CLI',
    'cfg',
    'eos eosPort bgpEos arv',
    'Compare show interfaces status, show interfaces trunk, show ip interface brief and show ip bgp summary. Verify both next hops.',
    { ...bridge, ...bgp },
  ),
  ex: family(
    'junos',
    'Junos set',
    'set',
    'ex jex',
    'Review show | compare and commit check in an isolated candidate. Verify show ethernet-switching table and show interfaces terse.',
    { switching: true },
  ),
  srx: family(
    'junos',
    'Junos set',
    'set',
    'males bgpJun',
    'Review show | compare and commit check in a private candidate. Check interface families, zones, host-inbound rules and both route lookups.',
    bgp,
  ),
  mx204: family(
    'junos',
    'Junos set',
    'set',
    'mx bgpJun',
    'Verify PIC and port mode. Review show | compare and commit check on a lab candidate. Check show interfaces terse, show bgp summary and the next hop both ways.',
    bgp,
  ),
  quantum: family(
    'gaia',
    'Gaia Clish',
    'clish.txt',
    'gaia gaianame cpbank',
    'Check show interfaces all and show route. Verify management and synchronization paths independently. Reconcile interface topology, anti-spoofing and policy in SmartConsole.',
    routed,
  ),
  forti: family(
    'forti',
    'FortiOS CLI',
    'conf',
    'fort',
    'Check show system interface in the correct VDOM. Confirm standalone interface membership, VLANs, policies, routes and return traffic before a lab change.',
    routed,
  ),
  pa: family(
    'pan',
    'PAN-OS set',
    'set',
    'pa',
    'Compare the candidate in a lab and validate it. Verify the interface zone, virtual router, matching policy, route and reverse session.',
    routed,
  ),
  ccr: family(
    'ros',
    'RouterOS CLI',
    'rsc',
    'ros bgpR bgpConn',
    'Check /interface ethernet print, /ip address print and /routing bgp session print. Match interface names and existing objects before adding anything.',
    bgp,
  ),
  mx85: mx('mxbank'),
  mx64: mx('mx64phy'),
  mx95: mx('mx95phy'),
  mx105: mx('mx95phy'),
  ms: dashboard('ms', { switching: true }),
  mr: ap,
  cw: ap,
  lite: { ...ui, switching: true },
  udm: { ...ui, switching: true },
  u6: ui,
  u7: ui,
  ap515: family(
    'aos8',
    'ArubaOS controller',
    'worksheet.json',
    'ap',
    'Check the managed device, AP group, radio and virtual AP profiles. Verify association and bidirectional service on the intended VLAN.',
    overlay,
  ),
}
for (const [k, d] of Object.entries(devices))
  if (d.os === 'Opengear' && d.serial && /^(?:om|cm)\d+/.test(k))
    profiles[k] = consoleProfile(k.startsWith('cm') ? 'ogcm' : 'og')
const range = (prefix, n, first = 1, suffix = '') =>
  Array.from({ length: n }, (_, i) => prefix + (i + first) + suffix)
// Port order is for planning vacant slots. Never use an untrusted input port as CLI text.
const banks = {
  cat: [range('GigabitEthernet1/0/', 24), range('TenGigabitEthernet1/1/', 4)],
  aruba: [range('1/1/', 24), range('1/1/', 4, 25)],
  arista: [[], range('Ethernet', 48), range('Ethernet', 8, 49, '/1')],
  ex: [range('ge-0/0/', 24, 0), range('xe-0/1/', 4, 0)],
  srx: [range('ge-0/0/', 6, 0), range('ge-0/0/', 2, 6)],
  mx204: [[], range('xe-0/1/', 8, 0), range('et-0/0/', 4, 0)],
  quantum: [range('eth', 8)],
  forti: [range('internal', 5)],
  pa: [range('ethernet1/', 8)],
  ccr: [range('ether', 16), range('sfp-sfpplus', 2)],
  ms: [range('', 24), range('', 4, 25)],
  lite: [range('', 8)],
  udm: [range('', 8), ['11']],
  mx64: [range('', 4)],
  mx85: [range('', 8, 7), range('', 2, 5)],
  mx95: [range('', 4, 7), range('', 2, 5)],
  mx105: [range('', 4, 7), range('', 2, 5)],
}
export function portBank(type, medium, rate) {
  const b = banks[type] || []
  if (medium.unknown) return [...b.flat(), ...(type === 'ex' ? range('ge-0/1/', 4, 0) : [])]
  if (type === 'ex' && medium.optic && rate === 1) return range('ge-0/1/', 4, 0)
  return b[medium.optic ? (rate === 100 ? 2 : 1) : 0] || []
}
export function matchPort(type, name, choices) {
  if (!name || /[\s"'$]/.test(name)) return ''
  const id = portKey(profiles[type]?.mx ? name.replace(/^lan/i, '') : name)
  return choices.find((o) => portKey(o) === id) || ''
}
export const slot = (name) => portKey(name).replace(/^xe-0\/1\//, 'ge-0/1/')
export const hasBank = (type) => Object.hasOwn(banks, type)
