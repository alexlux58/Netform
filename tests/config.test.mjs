import { test } from 'node:test'
import assert from 'node:assert/strict'
import { devices, media } from '../src/catalog.mjs'
import { empty, newNode, newEdge, template, validate } from '../src/model.mjs'
import { assignPorts, generate } from '../src/generate.mjs'
import { profiles, portBank } from '../src/device-profiles.mjs'
import { configReview, bundleFiles, zip } from '../src/config-package.mjs'
import { reviewCopy } from '../src/review-copy.mjs'
import { parseInput } from '../src/config-read.mjs'
import { infer, construct, selectLinks } from '../src/reconstruct.mjs'
import { demoConfigs } from '../src/import-demo.mjs'
import { trace } from '../src/engine.mjs'
const node = (type, id, plan = {}) => ({ ...newNode(type, 10, 20, '', id, id), plan })
function design(type, port = {}, key = 'cat6', speed = 1) {
  const p = empty()
  p.nodes = [node(type, 'west'), node('workstation', 'client')]
  p.edges = [{ ...newEdge(p, 'west', 'client', key, 10, 'cable'), rate: speed, ports: [port, {}] }]
  return p
}
const row = (p, stage) => generate(p, stage).rows[0]
const body = (p) => row(p).body
const trunk = { mode: 'trunk', vid: '10', allowed: '10,20-22' }
const routed = { mode: 'routed', address: '192.0.2.5/30' }
test('every branded model and release resolves to a declared renderer or an explicit firmware hold', () => {
  const counts = {}
  let options = 0,
    blocked = 0
  for (const [type, d] of Object.entries(devices)) {
    if (d.vendor === 'Generic') continue
    assert.ok(profiles[type], type)
    const kind = profiles[type].kind || 'CLI'
    counts[kind] = (counts[kind] || 0) + 1
    for (const version of d.versions) {
      const p = empty()
      p.nodes = [{ ...node(type, 'test'), version }]
      const r = row(p)
      options++
      assert.equal(r.version, version)
      assert.ok(r.profile.sources.length && r.profile.sources.every((url) => url.startsWith('https://')))
      if (r.blocked) {
        blocked++
        assert.ok(r.checks.some((c) => c.level === 'error' && c.group === 'Firmware'))
        assert.equal(r.file, '')
        assert.equal(r.body, '')
      } else {
        assert.ok(r.file.includes(version))
        assert.match(r.body, /test/)
        assert.doesNotMatch(r.body, /undefined|null|password|write memory|commit|save config/i)
        if (kind !== 'CLI') JSON.parse(r.body)
      }
    }
  }
  assert.deepEqual(counts, { API: 7, CLI: 20, Worksheet: 5 })
  console.log(options + ' model/release choices, ' + blocked + ' blocked hardware pairings')
})
test('configuration lab retains the design, CLI syntax and vendor addressing on both sides', () => {
  const p = template('config'),
    before = structuredClone(p),
    current = generate(p),
    next = generate(p, 'target')
  assert.deepEqual(p, before)
  const [ccr, mx, eos, og, ms, cat] = current.rows
  assert.match(ccr.body, /as=64512 local.role=ibgp remote.address=192.0.2.1/)
  assert.doesNotMatch(ccr.body, /bgp\/instance/)
  assert.match(next.rows[0].body, /bgp\/instance add name=NF-INTERNAL as=64512/)
  assert.match(next.rows[0].body, /instance=NF-INTERNAL local.role=ibgp/)
  assert.deepEqual(
    next.rows.slice(1).map((x) => x.body),
    current.rows.slice(1).map((x) => x.body),
  )
  assert.match(mx.body, /neighbor 192.0.2.0\n.*neighbor 192.0.2.3/)
  assert.match(eos.body, /ip address 192.0.2.3\/31/)
  assert.match(eos.body, /neighbor 192.0.2.2 remote-as 64512/)
  assert.match(og.body, /port02.+label="edge-west"/)
  assert.equal(JSON.parse(ms.body).requests[1].body.vlan, 10)
  assert.match(cat.body, /interface Vlan10\n ip address 10.20.10.2 255.255.255.0/)
  assert.match(cat.body, /interface TenGigabitEthernet1\/1\/1\n description to-core-01/)
  for (const [a, b] of [
    ['dist', 'access'],
    ['access', 'dist'],
  ]) {
    assert.deepEqual(
      trace(p, a, b, '', undefined, '20').flatMap((o) => o.problems),
      [],
    )
  }
})
test('switching commands distinguish IOS XE, AOS-CX, EOS, Junos ELS and Dashboard operations', () => {
  const cat = body(design('cat', trunk)),
    aos = body(design('aruba', trunk)),
    ex = body(design('ex', trunk))
  assert.match(cat, /interface GigabitEthernet1\/0\/1/)
  assert.match(cat, /switchport trunk allowed vlan 10,20-22/)
  assert.match(aos, /interface 1\/1\/1/)
  assert.match(aos, /vlan trunk native 10\n vlan trunk allowed 10,20-22/)
  assert.doesNotMatch(aos, /switchport/)
  assert.match(ex, /set vlans NF-21 vlan-id 21/)
  assert.match(ex, /ge-0\/0\/0 unit 0 family ethernet-switching vlan members NF-22/)
  const eos = body(design('arista', { mode: 'access', vid: '20' }, 'om4', 10))
  assert.match(
    eos,
    /interface Ethernet1\n description to-client\n switchport\n switchport mode access\n switchport access vlan 20/,
  )
  const mx = JSON.parse(body(design('mx85', { ...trunk, name: '7' })))
  assert.equal(mx.requests[1].path, '/api/v1/networks/{networkId}/appliance/ports/7')
  assert.deepEqual(mx.requests[1].body, { type: 'trunk', vlan: 10, allowedVlans: '10,20,21,22' })
  assert.equal(JSON.parse(body(design('mx85', trunk))).requests.length, 1)
  assert.equal(JSON.parse(body(design('ms', trunk))).requests[1].body.name, 'to-client')
})
test('explicit routed CIDRs render in each supported native syntax and parse back', () => {
  const expected = {
    cat: 'ip address 192.0.2.5 255.255.255.252',
    forti: 'set ip 192.0.2.5 255.255.255.252',
    quantum: 'set interface eth1 ipv4-address 192.0.2.5 mask-length 30',
    srx: 'set interfaces ge-0/0/0 unit 0 family inet address 192.0.2.5/30',
    pa: 'set network interface ethernet ethernet1/1 layer3 ip 192.0.2.5/30',
    ccr: '/ip address add address=192.0.2.5/30 interface=ether1',
  }
  for (const [type, command] of Object.entries(expected)) {
    const text = body(design(type, routed))
    assert.ok(text.includes(command), type)
    const parsed = parseInput(text)[0]
    assert.equal(parsed.name, 'west')
    assert.equal(parsed.source.interfaces[0].address, routed.address, type)
  }
})
test('blocked releases and unknown models never inherit a default, and planned firmware is checked separately', () => {
  const p = design('mx85')
  Object.assign(p.nodes[0], { target: '15.44' })
  assert.ok(row(p).body)
  assert.ok(row(p, 'target').blocked)
  const pr = template('office')
  pr.nodes[0].target = '16.8'
  assert.ok(!row(pr).checks.some((c) => c.title === 'Unsupported MX mode'))
  assert.ok(row(pr, 'target').checks.some((c) => c.title === 'Unsupported MX mode'))
  const rs = parseInput('hostname mystery\ninterface Gi1')
  const q = construct(rs, [])
  assert.equal(row(q).blocked, true)
  q.nodes[0].type = 'cat'
  assert.equal(row(q).blocked, true)
  assert.equal(generate(empty()).rows.length, 0)
})
test('imported configs need confirmation before rendering and edited settings replace original facts', () => {
  const records = demoConfigs.flatMap(([, raw], i) => parseInput(raw, i + 1))
  const p = construct(records, selectLinks(infer(records).links).chosen)
  assert.doesNotMatch(generate(p).rows[2].body, /interface|99/)
  for (const e of p.edges) e.source.confirmed = true
  Object.assign(p.edges[0].ports[1], { vid: '10', allowed: '10,20,30' })
  assert.match(generate(p).rows[2].body, /allowed vlan 10,20,30/)
  assert.doesNotMatch(generate(p).rows[2].body, /native vlan 99/)
  assert.doesNotMatch(row(p).body, /router bgp/)
  p.edges.at(-1).plan.remoteA = '64512'
  assert.match(row(p).body, /neighbor 10.1.0.1 remote-as 64512/)
})
test('console banks, assigned port aliases and crossed media never create duplicate or imaginary assignments', () => {
  const p = template('pop')
  const og = () => generate(p).rows.find((r) => r.d.serial)
  assert.match(og().body, /port01/)
  p.edges.filter((e) => e.key === 'serial').at(-1).plan.serial = '1'
  assert.doesNotMatch(og().body, /update port/)
  p.edges.filter((e) => e.key === 'serial').at(-1).plan.serial = '9'
  assert.doesNotMatch(og().body, /port09/)
  const q = template('office')
  const cat = () => generate(q).rows.find((r) => r.id === 'c')
  q.edges[3].ports = [{ name: 'GigabitEthernet1/0/1' }, {}]
  assert.equal(cat().ports[0].name, 'GigabitEthernet1/0/2')
  const updated = assignPorts(q, [cat()])
  assert.equal(updated.edges[1].ports[1].name, 'GigabitEthernet1/0/2')
  assert.deepEqual(validate(updated), validate(JSON.parse(JSON.stringify(updated))))
  q.edges[1].ports = [{}, { name: 'Gi1/0/1' }]
  assert.doesNotMatch(cat().body, /interface GigabitEthernet1\/0\/1\n/)
  assert.doesNotMatch(body(design('cat', { name: 'Gi1/0/25' })), /interface/)
  assert.doesNotMatch(body(design('cat', { name: 'Gi1/0/1' }, 'om4', 10)), /interface/)
  assert.equal(portBank('mx204', media.lr4, 100)[0], 'et-0/0/0')
})
test('bad labels and command-shaped fields cannot introduce configuration statements or archive paths', () => {
  const p = design('cat', trunk)
  p.nodes[1].name = 'end\nreload; $(bad) ../'
  p.nodes[0].name = '../../device\nbad'
  assert.match(body(p), /hostname device-bad/)
  assert.doesNotMatch(body(p), /[;$]|\.\.|\nreload/)
  for (const patch of [
    { name: 'Gi1/0/3\nend' },
    { vid: '20\nend' },
    { allowed: '1,2\nend' },
    { mode: 'routed', address: '10.0.0.1/24\nend' },
  ]) {
    p.edges[0].ports[0] = { ...trunk, ...patch }
    assert.doesNotMatch(body(p), /\nend|interface/)
  }
  p.nodes[0].plan.hostname = 'bad\nname'
  assert.ok(row(p).blocked)
  assert.throws(() => zip([{ name: '../bad', text: 'x' }]))
  assert.throws(() =>
    zip([
      { name: 'abc', text: 'x' },
      { name: 'ABC', text: 'y' },
    ]),
  )
})

test('VRRP requires matching EOS gateway interfaces, distinct priorities and a shared VLAN', () => {
  const p = empty(),
    plan = { ha: 'pair', kind: 'vrrp', vrid: '27', vlan: '10', vip: '10.0.10.254', sviVlan: '10' }
  p.nodes = [
    node('arista', 'west', { ...plan, sviAddress: '10.0.10.1/24', priority: '120' }),
    node('arista', 'east', { ...plan, sviAddress: '10.0.10.2/24', priority: '100' }),
  ]
  p.edges = [{ ...newEdge(p, 'west', 'east', 'om4', 20, 'trunk'), rate: 10, ports: [trunk, trunk] }]
  for (const r of generate(p).rows) {
    assert.match(r.body, /vrrp 27 ipv4 version 3/)
    assert.match(r.body, /vrrp 27 ipv4 10.0.10.254/)
  }
  for (const patch of [
    { priority: '120' },
    { vip: '10.0.10.253' },
    { sviAddress: '10.0.11.1/24' },
    { sviAddress: '' },
    { vrid: '0' },
  ]) {
    const q = structuredClone(p)
    Object.assign(q.nodes[1].plan, patch)
    assert.doesNotMatch(body(q), /vrrp/)
  }
  p.edges[0].ports[1] = { mode: 'access', vid: '22' }
  assert.doesNotMatch(body(p), /vrrp/)
})
test('security and management intent is held out of ordinary port commands', () => {
  for (const patch of [{ down: true }, { management: true }, { mac: 'GCM-AES-128' }]) {
    const p = design('cat', { ...trunk, ...patch })
    assert.doesNotMatch(body(p), /interface|vlan/)
  }
  for (const service of ['oob', 'sync']) {
    const p = design('aruba', trunk)
    p.edges[0].plan = { service }
    assert.doesNotMatch(body(p), /interface/)
  }
  const p = template('office'),
    batch = generate(p)
  const files = bundleFiles(batch, batch.rows)
  assert.match(files[0].text, /VPN review only/)
  assert.match(files[0].text, /IPsec mode mismatch/)
  assert.doesNotMatch(
    batch.rows.map((r) => r.body).join('\n'),
    /secret|ipsec|0\.0\.0\.0\/0|10\.20\.0\.0\/27|apiKey/i,
  )
})

test('routed mismatch, duplicate IP, reserved VLAN and invalid BGP expectations fail closed', () => {
  const p = template('config')
  p.edges[0].ports[0].address = '10.44.10.1/31'
  assert.doesNotMatch(body(p), /address add|connection add/)
  const q = template('config')
  q.nodes[5].plan.sviAddress = '192.0.2.1/24'
  assert.doesNotMatch(generate(q).rows[5].body, /interface Vlan10/)
  assert.doesNotMatch(body(design('cat', { mode: 'access', vid: '1004' })), /switchport/)
  const lab = template('config')
  lab.nodes[1].plan.routingAs = '64500'
  assert.doesNotMatch(row(lab, 'target').body, /bgp/)
  const broad = body(design('cat', { ...trunk, allowed: '1-4094' }))
  assert.ok(broad.length < 500)
})
test('release and management settings are not left behind in review copies', () => {
  const p = template('config')
  p.nodes[5].plan.hostname = 'private-switch-name'
  const copy = reviewCopy(p)
  assert.doesNotMatch(JSON.stringify(copy), /private-switch-name|10\.20\.10\.2|192\.0\.2\.1|routingAs/)
})
test('Dashboard radio API and controller worksheets stay separate and valid', () => {
  const p = template('floor')
  const ap = () => JSON.parse(generate(p).rows.find((r) => r.id === 'east').body)
  assert.equal(ap().requests[1].body.fiveGhzSettings.channelWidth, 40)
  p.nodes.at(-1).plan.region = 'unset'
  assert.equal(ap().requests.length, 1)
  const ui = JSON.parse(body(design('lite', trunk)))
  assert.equal(ui.controller, 'UniFi Network')
  assert.deepEqual(ui.ports[0].taggedVlans, [20, 21, 22])
  assert.ok(!ui.requests)
})
test('a package is deterministic and selections include only their intended device files', async () => {
  const p = template('office')
  const batch = generate(p)
  const entries = bundleFiles(batch, [batch.rows[1]])
  assert.equal(entries.length, 3)
  assert.equal(JSON.parse(entries[1].text).devices[0].model, 'Quantum 6200')
  assert.match(configReview(batch, batch.rows), /independent/)
  assert.deepEqual(await zip(entries).arrayBuffer(), await zip(entries).arrayBuffer())
})
