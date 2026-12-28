// Fictional configurations only. These addresses and relationships are for offline review.
export const demoConfigs = [
  [
    'core-west.cfg',
    `! device: core-west (DCS-7050SX3-48YC8, EOS-4.32.2F)
hostname core-west
interface Loopback0
 ip address 10.255.0.1/32
!
interface Ethernet1
 description to edge-north xe-0/1/0
 no switchport
 ip address 10.1.0.0/31
 mtu 9000
!
interface Ethernet3
 description to access-east TenGigabitEthernet1/1/1
 switchport mode trunk
 switchport trunk native vlan 10
 switchport trunk allowed vlan 10,20,30
!
router bgp 64512
 neighbor 10.1.0.1 remote-as 64513
!
end
core-west#show lldp neighbors detail
Local Intf: Ethernet3
Port id: Te1/1/1
System Name: access-east
`,
  ],
  [
    'edge-north.set',
    `# Model: MX204
set version 23.4R1.9
set system host-name edge-north
set routing-options autonomous-system 64512
set interfaces lo0 unit 0 family inet address 10.255.0.2/32
set interfaces xe-0/1/0 description "to core-west Ethernet1"
set interfaces xe-0/1/0 mtu 1500
set interfaces xe-0/1/0 unit 0 family inet address 10.1.0.1/31
set protocols bgp group CORE type internal
set protocols bgp group CORE neighbor 10.1.0.0
`,
  ],
  [
    'access-east.cfg',
    `version 17.12
hostname access-east
switch 1 provision c9200l-24p-4x
interface Vlan10
 ip address 10.20.10.2 255.255.255.0
!
interface TenGigabitEthernet1/1/1
 description to core-west Ethernet3
 switchport mode trunk
 switchport trunk native vlan 99
 switchport trunk allowed vlan 10,30
!
interface GigabitEthernet1/0/12
 switchport mode trunk
 switchport trunk native vlan 10
 switchport trunk allowed vlan 10,20
!
end
access-east#show lldp neighbors detail
Local Intf: Te1/1/1
Port id: Ethernet3
System Name: core-west
`,
  ],
  [
    'access-south.json',
    JSON.stringify(
      {
        device: { name: 'access-south', model: 'MS120-24P', lanIp: '10.20.10.3', firmware: 'switch-16.9' },
        switchPorts: [{ portId: '1', enabled: true, type: 'trunk', vlan: 10, allowedVlans: '10,20' }],
        lldpCdp: { ports: { 1: { lldp: { systemName: 'access-east', portId: 'Gi1/0/12' } } } },
      },
      null,
      2,
    ),
  ],
]

// A deliberately narrow selector shows why the actual host pair matters even when ranges intersect.
export const vpnDemo = JSON.stringify(
  {
    devices: [
      {
        name: 'HQ-MX85',
        model: 'MX85',
        firmware: 'wired-19.1.4',
        lanIp: '10.10.0.1',
        interfaces: [{ name: 'LAN3', address: '10.10.0.1/24' }],
        neighbors: [{ localPort: 'LAN3', device: 'uniFLOW', remotePort: 'eth0' }],
        vpn: [
          {
            peer: 'Branch-GW',
            mode: 'dynamic',
            ike: 'IKEv2',
            route: true,
            local: '0.0.0.0/0',
            remote: '0.0.0.0/0',
          },
        ],
      },
      {
        name: 'Branch-GW',
        model: 'Quantum6200',
        version: 'R81.20',
        managementIp: '10.20.0.1',
        interfaces: [{ name: 'eth1', address: '10.20.0.1/24' }],
        neighbors: [{ localPort: 'eth1', device: 'Printer', remotePort: 'eth0' }],
        vpn: [
          {
            peer: 'HQ-MX85',
            mode: 'policy',
            ike: 'IKEv2',
            route: true,
            local: '10.20.0.0/27',
            remote: '10.10.0.0/24',
          },
        ],
      },
      { name: 'uniFLOW', profile: 'print', interfaces: [{ name: 'eth0', address: '10.10.0.20/24' }] },
      { name: 'Printer', profile: 'printer', interfaces: [{ name: 'eth0', address: '10.20.0.50/24' }] },
    ],
  },
  null,
  2,
)
