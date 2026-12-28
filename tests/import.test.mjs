import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demoConfigs, vpnDemo } from '../src/import-demo.mjs'
import { parseInput, train, identify, maxFile } from '../src/config-read.mjs'
import { infer, construct, selectLinks } from '../src/reconstruct.mjs'
import { review, trace, path, usage } from '../src/engine.mjs'
import { validate, template } from '../src/model.mjs'
import { inventory, report } from '../src/export.mjs'
import { reviewCopy } from '../src/review-copy.mjs'
import { popState } from '../src/network.mjs'
const batch = (inputs) => inputs.flatMap((s, i) => parseInput(s, i + 1))
const demo = () => batch(demoConfigs.map(([, s]) => s))
const build = (rs, options) => construct(rs, selectLinks(infer(rs).links).chosen, options)
const titles = (p) => review(p).map((r) => r.title)
const link = (name, ip, mask = 30, port = 'Gi0/0', options = '') =>
  'hostname ' + name + '\ninterface ' + port + '\n ip address ' + ip + '/' + mask + '\n ' + options
const pair = () => batch([link('a', '10.0.0.1'), link('b', '10.0.0.2')])
test('mixed configs reconstruct editable interface and session evidence without assumed cable data', () => {
  const rows = demo(),
    p = build(rows)
  assert.deepEqual(
    p.nodes.map((n) => n.type),
    ['arista', 'mx204', 'cat', 'ms'],
  )
  assert.deepEqual(
    p.nodes.map((n) => n.version),
    ['4.32', '23.4', '17.12', '16.9'],
  )
  assert.deepEqual(
    p.edges.map((e) => e.source.method),
    ['lldp', 'lldp', 'both', 'bgp'],
  )
  assert.deepEqual(p.edges[0].source.lines, [23, 20])
  assert.ok(p.edges.every((e) => !e.length && !e.rate))
  assert.deepEqual(validate(JSON.parse(JSON.stringify(p))), p)
  assert.equal(usage(p, p.nodes[0]).ports, 0)
  assert.doesNotMatch(inventory(p), /RJ45|Optics|Cat 6|Unspecified link/)
  assert.match(report(p, review(p)), /Input 1 · line 23/)
  assert.doesNotMatch(report(p, review(p)), /0 Gbps|undefined/)
  assert.equal(new Set(p.nodes.map((n) => n.x + ',' + n.y)).size, 4)
  for (const issue of [
    'Native VLAN mismatch',
    'Asymmetric allowed VLANs',
    'Single path between branches',
    'BGP remote AS mismatch',
    'MTU differs',
    'Cable details unknown',
  ])
    assert.ok(titles(p).includes(issue), issue)
})
test('both directions identify the omitted VLAN, never relaying data through a BGP session', () => {
  const p = build(demo())
  for (const [a, b] of [
    ['cfg4', 'cfg1'],
    ['cfg1', 'cfg4'],
  ]) {
    const hops = trace(p, a, b, '', review(p), '20')
    assert.equal(hops.length, 2)
    assert.deepEqual(
      hops.filter((s) => s.problems.some((v) => v.includes('VLAN 20 missing'))).map((s) => s.edge.id),
      ['wire0'],
    )
  }
  assert.equal(path(p, 'cfg1', 'cfg2', 'wire2'), null)
  p.edges[0].ports[1].allowed = '10,20,30'
  p.edges[0].ports[1].vid = '10'
  assert.ok(!titles(p).includes('Native VLAN mismatch'))
  assert.ok(!titles(p).includes('Asymmetric allowed VLANs'))
  assert.ok(!trace(p, 'cfg1', 'cfg4', '', review(p), '20').some((s) => s.problems.length))
  assert.equal(p.nodes[2].source.interfaces[1].vid, '99')
})
test('a remote AS error blocks simulated propagation until the modeled correction', () => {
  const p = build(demo(), { pop: true })
  const reachable = () => popState(p, p.sites[0]).origins.every((row) => !row.missing.length)
  assert.equal(reachable(), false)
  p.edges.at(-1).plan.remoteA = '64512'
  assert.ok(!titles(p).includes('BGP remote AS mismatch'))
  assert.ok(reachable())
  assert.equal(p.nodes[0].source.peers[0].asn, '64513')
})
test('external and one-sided BGP evidence is logical only and calls for corroboration', () => {
  const p = build(
    batch([
      'hostname A\ninterface Loopback0\n ip address 10.1.1.1/32\nrouter bgp 64512\n neighbor 10.1.1.2 remote-as 64513',
      'hostname B\ninterface Loopback0\n ip address 10.1.1.2/32\nrouter bgp 64513',
    ]),
  )
  assert.deepEqual(
    p.edges.map((e) => e.key),
    ['ebgp'],
  )
  assert.equal(path(p, 'cfg1', 'cfg2'), null)
  assert.ok(titles(p).includes('BGP peer incomplete'))
  assert.ok(titles(p).includes('Verify external BGP policy'))
})
test('only unique, live, point-to-point address pairs infer a cable', () => {
  assert.equal(infer(pair()).links[0].source.method, 'point')
  const cases = [
    [link('a', '10.0.0.1', 24), link('b', '10.0.0.2', 24)],
    [link('a', '10.0.0.1', 30, 'Vlan2'), link('b', '10.0.0.2')],
    [link('a', '10.0.0.1', 30, 'Gi0', 'shutdown'), link('b', '10.0.0.2')],
    [link('a', '10.0.0.1', 30, 'Gi0', 'vrf forwarding Corp'), link('b', '10.0.0.2')],
    [link('a', '10.0.0.1'), link('b', '10.0.0.1')],
    [link('a', '10.0.0.1'), link('b', '10.0.0.2'), link('c', '10.0.0.2')],
    [link('a', '10.0.0.0'), link('b', '10.0.0.3')],
  ]
  for (const c of cases) assert.equal(infer(batch(c)).links.length, 0)
  const direct = build(batch([link('a', '10.0.0.0', 31), link('b', '10.0.0.1', 31)]))
  assert.equal(direct.edges.length, 1)
})
test('a single name and port is opt-in, manual overrides work and duplicate names are blocked', () => {
  const a = 'hostname north\ninterface Gi1\n description to south Gi2'
  const b = 'hostname south\ninterface GigabitEthernet2'
  const rows = batch([a, b]),
    match = infer(rows).links
  assert.equal(match[0].source.method, 'description')
  assert.equal(selectLinks(match).chosen.length, 0)
  assert.equal(selectLinks(match, { [match[0].id]: true }).chosen.length, 1)
  const exact = infer(rows, [{ a: 'cfg1', b: 'cfg2', local: 'Gi1', remote: 'Gi2' }])
  assert.equal(exact.links[0].source.method, 'manual')
  assert.equal(exact.links[0].selected, true)
  assert.throws(() => build(batch([a, a])), /unique hostname/)
})
test('CDP detail and LLDP table records resolve shortened physical interface names', () => {
  const remote = 'hostname access\ninterface GigabitEthernet1/0/2'
  for (const [out, method] of [
    [
      'Device ID: access.example.test\nInterface: GigabitEthernet1, Port ID (outgoing port): GigabitEthernet1/0/2',
      'cdp',
    ],
    [
      'Device ID    Local Intf   Hold-time   Capability    Port ID\naccess       Gi1          120         B,R           Gi1/0/2',
      'lldp',
    ],
  ]) {
    const rows = batch(['hostname core\ninterface Gi1\n!\n' + out, remote])
    assert.equal(infer(rows).links[0].source.method, method)
  }
})
test('conflicting port claims default off and explicit duplicate selections are blocked', () => {
  const rows = batch([
    'hostname a\ninterface Gi1\nLocal Intf: Gi1\nSystem Name: b\nPort id: Gi2\nLocal Intf: Gi1\nSystem Name: c\nPort id: Gi3',
    'hostname b\ninterface Gi2',
    'hostname c\ninterface Gi3',
  ])
  const { links, issues } = infer(rows)
  assert.equal(links.length, 2)
  assert.equal(selectLinks(links).chosen.length, 0)
  assert.ok(issues.some((m) => m.includes('Conflicting')))
  assert.ok(selectLinks(links, Object.fromEntries(links.map((l) => [l.id, true]))).problems.length)
})
test('Junos braces and set syntax match named VLANs and offline facts', () => {
  const left = parseInput(
    '# Model: EX2300-24P\nversion 23.4R2.3;\nsystem {\n host-name branch;\n}\ninterfaces { ge-0/0/1 { description "to core Gi1"; native-vlan-id 20; unit 0 {family ethernet-switching {interface-mode trunk; vlan { members [ VOICE DATA ]; }}}}}\nvlans { VOICE {vlan-id 20;} DATA {vlan-id 30;} }',
  )[0]
  const right = parseInput(
    '# Model: EX2300-24P\nset system host-name branch\nset interfaces ge-0/0/1 native-vlan-id 20\nset interfaces ge-0/0/1 unit 0 family ethernet-switching interface-mode trunk\nset interfaces ge-0/0/1 unit 0 family ethernet-switching vlan members [ VOICE DATA ]\nset vlans VOICE vlan-id 20\nset vlans DATA vlan-id 30',
  )[0]
  assert.equal(left.type, 'ex')
  assert.equal(left.version, '23.4')
  for (const row of [left, right]) {
    const o = row.source.interfaces[0]
    assert.equal(o.mode, 'trunk')
    assert.equal(o.allowed, '20,30')
    assert.equal(o.vid, '20')
  }
})
test('Gaia, FortiOS, RouterOS, AOS-CX and PAN-OS set extract only supported facts', () => {
  const rows = batch([
    '# Model: 6200\n# Version: R81.20\nset hostname border\nset interface eth1 ipv4-address 10.0.0.1 mask-length 30\nset interface eth1 state on',
    '#config-version=FGT60F-7.4.3-FW-build\nconfig system global\n set hostname "fort1"\nend\nconfig system interface\n edit "port1"\n set ip 10.0.0.2 255.255.255.252\n next\nend',
    '# by RouterOS 7.18.2\n# model = CCR2004-16G-2S+\n/system identity\nset name=pop\n/ip address\nadd address=10.20.10.1/30 interface=ether1',
    '!Version ArubaOS-CX PL.10.13.1020\n! Model: JL677A\nhostname school\ninterface 1/1/1\nvlan trunk native 20\nvlan trunk allowed 20,30',
    '# Model: PA-440\nset deviceconfig system hostname pa1\nset network interface ethernet ethernet1/1 layer3 ip 10.20.10.2/30',
  ])
  assert.deepEqual(
    rows.map((r) => r.type),
    ['quantum', 'forti', 'ccr', 'aruba', 'pa'],
  )
  assert.deepEqual(
    rows.map((r) => r.version),
    ['R81.20', '7.4', '7.18', '10.13', ''],
  )
  assert.equal(rows[3].source.interfaces[0].mode, 'trunk')
  assert.equal(build(rows).edges.length, 2)
})
test('explicit JSON peer extensions preserve VPN limits, mismatches and incompatible firmware', () => {
  const data = [
    {
      name: 'mx',
      model: 'MX85',
      lanIp: '10.1.1.1',
      firmware: 'wired-16.8',
      vpn: [
        { peer: 'cp', mode: 'dynamic', ike: 'IKEv2', route: true, local: '0.0.0.0/0', remote: '0.0.0.0/0' },
      ],
    },
    {
      name: 'cp',
      model: 'Quantum6200',
      managementIp: '10.2.2.1',
      version: 'R81.20',
      vpn: [
        {
          peer: 'mx',
          mode: 'policy',
          ike: 'IKEv2',
          route: true,
          local: '10.2.2.0/24',
          remote: '10.1.1.0/24',
        },
      ],
    },
  ]
  const p = build(parseInput(JSON.stringify(data)))
  assert.equal(p.edges[0].key, 'vpn')
  assert.ok(titles(p).includes('Unsupported MX mode') && titles(p).includes('IPsec mode mismatch'))
  delete data[0].vpn[0].route
  assert.equal(build(parseInput(JSON.stringify(data))).edges.length, 0)
})
test('unknown model and build stay unknown, catalog boundaries still run', () => {
  const p = build(
    batch([
      'version 17.13\nhostname suite\nswitch 1 provision c9200l-24p-4x\ninterface Gi1',
      'hostname mystery\ninterface mgmt0',
    ]),
  )
  assert.deepEqual(
    p.nodes.map((n) => n.version),
    ['', ''],
  )
  assert.ok(titles(p).includes('Hardware needs mapping'))
  assert.ok(titles(p).includes('Confirm imported release'))
  assert.equal(train('cat', '17.12.03a'), '17.12')
  assert.equal(identify('C9300-48P'), 'unmapped')
  assert.equal(train('cat', '17.120'), '')
  assert.deepEqual(validate(reviewCopy(p)), reviewCopy(p))
  const mx = build(parseInput('{"name":"old","model":"MX85","firmware":"wired-15.44"}'))
  assert.ok(titles(mx).includes('MX85 firmware too old'))
})

test('raw text, banners, credentials and description tokens are not saved or exported', () => {
  const rows = batch([
    [
      'hostname red',
      'banner motd ^C',
      'hostname NeverKeepBanner',
      '^C',
      'enable secret NeverKeepSecret',
      'username net password NeverKeepPw',
      'snmp-server community NeverKeepSnmp ro',
      'interface Gi1',
      ' description blue Gi2 NeverKeepHint',
      ' ip address 10.100.0.1/30',
      '-----BEGIN PRIVATE KEY-----',
      'hostname NeverKeepKey',
      '-----END PRIVATE KEY-----',
    ].join('\n'),
    JSON.stringify({
      hostname: 'blue',
      apiKey: 'NeverKeepAPI',
      serial: 'NeverKeepSerial',
      interfaces: [
        {
          name: 'Gi2',
          address: '10.100.0.2/30',
          description: 'red Gi1 NeverKeepDesc',
          password: 'NeverKeepPassword',
        },
      ],
    }),
  ])
  const p = build(rows)
  assert.equal(p.nodes[0].name, 'red')
  assert.equal(p.edges[0].source.method, 'both')
  const copy = reviewCopy(p)
  for (const output of [JSON.stringify(p), report(p, review(p)), inventory(p), JSON.stringify(copy)])
    assert.doesNotMatch(output, /NeverKeep|BEGIN PRIVATE|snmp-server|banner motd/)
  assert.doesNotMatch(JSON.stringify(copy), /10\.100\.0\.|Gi1|Gi2|"red"|"blue"/)
  const modified = structuredClone(p)
  modified.nodes[0].source.raw = 'NeverKeepUnknown'
  modified.nodes[1].source.interfaces[0].password = 'NeverKeepSecret'
  assert.deepEqual(validate(modified), p)
  modified.edges[0].source.method = 'anything'
  assert.throws(() => validate(modified), /metadata/)
})
test('reject malformed files and invalid saved facts with no raw text in parser errors', () => {
  for (const data of [
    'broken text',
    'hostname ignored\0',
    'hostname a\nhostname b',
    '{"name":"bad"',
    '{"format":"netform-1"}',
    '[{"foo":"bar"}]',
    '<!DOCTYPE config><config/>',
    'x'.repeat(maxFile + 1),
  ]) {
    assert.throws(() => parseInput(data))
  }
  const original = build(demo())
  original.nodes[0].source.interfaces[0].down = 'no'
  assert.throws(() => validate(original), /metadata/)
  assert.throws(
    () => parseInput('{"name":"NeverKeep",'),
    (e) => !e.message.includes('NeverKeep'),
  )
})
test('append preserves the existing layout and adds an independent PoP without modifying input', () => {
  const current = template('floor'),
    before = structuredClone(current)
  const p = build(demo(), { append: current, prefix: 'batch-', pop: true, name: 'Remote' })
  assert.deepEqual(current, before)
  assert.deepEqual(p.nodes.slice(0, current.nodes.length), validate(current).nodes)
  assert.equal(p.sites.at(-1).name, 'Remote')
  assert.equal(p.sites.at(-1).plan.asn, '64512')
  assert.ok(p.nodes.at(-1).x > current.sites[0].w)
  assert.deepEqual(validate(JSON.parse(JSON.stringify(p))), p)
})
test('disabled interfaces, mismatched speed and MTU are correctable without rewriting input', () => {
  const rows = batch([
    link('a', '10.0.0.1', 30, 'Gi0', 'mtu 1500\n speed 1000\n shutdown'),
    link('b', '10.0.1.2', 30, 'Gi0', 'mtu 9000\n speed 10000'),
  ])
  const chosen = infer(rows, [{ a: 'cfg1', b: 'cfg2', local: 'Gi0', remote: 'Gi0' }]).links
  const p = construct(rows, chosen)
  const issues = [
    'Interface administratively down',
    'MTU differs',
    'Configured speeds differ',
    'Routed peers outside subnet',
  ]
  for (const title of issues) assert.ok(titles(p).includes(title), title)
  assert.equal(path(p, 'cfg1', 'cfg2'), null)
  Object.assign(p.edges[0].ports[0], { down: false, mtu: '9000', speed: '10000', address: '10.0.1.1/30' })
  assert.ok(path(p, 'cfg1', 'cfg2'))
  assert.ok(!titles(p).some((t) => issues.includes(t)))
  assert.equal(p.nodes[0].source.interfaces[0].mtu, '1500')
})
test('isolated, disabled and nonmatching DNS suffixes do not establish automatic sessions', () => {
  for (const cmd of ['vrf forwarding Guest', 'shutdown']) {
    const a = link('alpha', '10.0.0.1', 30, 'Gi1', cmd) + '\nrouter bgp 64512'
    const b = link('beta', '10.0.0.2') + '\nrouter bgp 64512\n neighbor 10.0.0.1 remote-as 64512'
    assert.equal(infer(batch([a, b])).links.length, 0)
  }
  assert.equal(
    infer(
      batch([
        'hostname north\ninterface Gi1\nLocal Intf: Gi1\nSystem Name: host.east\nPort id: Gi2',
        'hostname host.west\ninterface Gi2',
      ]),
    ).links.length,
    0,
  )
})

test('the print VPN example has intersecting domains but excludes the printer on the forward and return path', () => {
  const p = build(parseInput(vpnDemo))
  assert.deepEqual(
    p.nodes.map((n) => n.type),
    ['mx85', 'quantum', 'print', 'printer'],
  )
  assert.ok(titles(p).includes('IPsec mode mismatch'))
  assert.ok(titles(p).includes('Selectors intersect'))
  const tunnel = p.edges.find((e) => e.key === 'vpn')
  const excluded = () =>
    [
      ['cfg3', 'cfg4'],
      ['cfg4', 'cfg3'],
    ].map(([a, b]) =>
      trace(p, a, b)
        .filter((step) => step.problems.some((t) => t.includes('excludes 10.20.0.50')))
        .map((s) => s.edge.id),
    )
  assert.deepEqual(excluded(), [[tunnel.id], [tunnel.id]])
  tunnel.peers[1].local += ',10.20.0.50/32'
  assert.deepEqual(excluded(), [[], []])
})
