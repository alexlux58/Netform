import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkCatalog } from '../catalog-check.mjs'
import { database, review, path, trace } from '../src/engine.mjs'
import { validate, template, empty, newEdge, newNode } from '../src/model.mjs'
import { recovery, propagation, popState, lostDevices } from '../src/network.mjs'
import { parseVlans, vlanIssue } from '../src/vlan.mjs'
import { sample, cableLength } from '../src/geometry.mjs'
import { devices, refs } from '../src/catalog.mjs'
import { inventory, report } from '../src/export.mjs'

const get = (p, id) => [...p.nodes, ...p.edges].find((n) => n.id === id)
const has = (p, name) => review(p).some((c) => c.title === name)
const add = (p, id, type, plan = {}) => p.nodes.push({ ...newNode(type, 50, 50, '', id, id), plan })
const wire = (p, a, b, key, plan = {}) => p.edges.push({ ...newEdge(p, a, b, key, 10, a + '-' + b), plan })

test('compatibility records resolve to known models and sources, reject unsafe or inconsistent updates', () => {
  assert.ok(checkCatalog().branded >= 32)
  for (const fail of [
    (r) => (r[0].source = 'bad'),
    (r) => r[1].models.push('unknown'),
    (r) => r.push({ ...r[0] }),
    (r) => (r[3].value = 'unsupported'),
    (r) => (r[1].reviewed = '2026-02-31'),
  ]) {
    const db = structuredClone(database)
    fail(db.rules)
    assert.throws(() => checkCatalog(db))
  }
  for (const example of database.examples)
    assert.ok(review(template(example.template)).every((c) => c.refs.every((id) => refs[id])))
})
test('new hardware minimum and upgrade guides are applied by model', () => {
  const p = empty()
  for (const t of ['mx95', 'mx105', 'om2216', 'cm8148', 'om1204l']) {
    add(p, t, t)
    const n = p.nodes.at(-1)
    if (t.startsWith('mx')) n.version = '16.8'
    else n.target = devices[t].versions[0]
  }
  assert.equal(review(p).filter((c) => c.title === 'MX95 / MX105 firmware too old').length, 2)
  assert.equal(review(p).filter((c) => c.group === 'Upgrade').length, 3)
  for (const t of ['mx95', 'mx105']) get(p, t).version = '16.9'
  assert.ok(!has(p, 'MX95 / MX105 firmware too old'))
})
test('trunk VLAN ranges, port mode, tagging and reuse', () => {
  assert.deepEqual([...parseVlans('1,10,20-21,20')], [1, 10, 20, 21])
  assert.equal(parseVlans('all').size, 4094)
  for (const bad of ['0', '4095', '1,,3', '5-2', '12.5', 'abc', '1-10-50'])
    assert.equal(parseVlans(bad), null)
  const p = template('floor'),
    e = p.edges[0]
  assert.match(vlanIssue(e, '20'), /missing/)
  e.ports = [
    { mode: 'trunk', allowed: '1,20', vid: '1', name: 'p1' },
    { mode: 'trunk', allowed: '20,1', vid: '20', name: 'p2' },
  ]
  assert.match(vlanIssue(e, '20'), /tagged/)
  assert.ok(has(p, 'Native VLAN mismatch'))
  e.ports[1].vid = '1'
  assert.equal(vlanIssue(e, '20'), '')
  assert.ok(!has(p, 'Asymmetric allowed VLANs'))
  p.edges[1].ports = [{ ...e.ports[1] }, {}]
  assert.ok(has(p, 'Port assignment repeated'))
  assert.ok(has(p, 'SSID VLAN at risk'))
})
test('VLAN trace isolates the same trunk in both directions', () => {
  const p = template('floor')
  for (const [a, b] of [
    ['gw', 'east'],
    ['east', 'gw'],
  ]) {
    const hops = trace(p, a, b, '', review(p), '20')
    assert.deepEqual(
      hops.filter((s) => s.problems.some((t) => t.includes('VLAN 20 missing'))).map((s) => s.edge.id),
      ['gw-closet'],
    )
  }
  assert.equal(trace(p, 'east', 'gw', '', review(p), '20', 'link:gw-closet'), null)
  assert.equal(path(p, 'east', 'gw', '', 'blackout'), null)
})
test('MACsec mismatch and unverified port capability are different states', () => {
  const p = template('pop'),
    e = get(p, 'sw1-sw2')
  assert.ok(has(p, 'Confirm port support'))
  e.ports[0].mac = 'Off'
  assert.ok(has(p, 'MACsec peers disagree'))
  e.ports.forEach((s) => Object.assign(s, { mac: 'GCM-AES-256', verified: true }))
  assert.ok(!has(p, 'Confirm port support') && !has(p, 'MACsec peers disagree'))
})
test('iBGP ordinary peers stop relaying, reflectors deliver client prefixes, loss partitions the graph', () => {
  const p = template('pop'),
    s = p.sites[0]
  const state = (outage) => popState(p, s, outage)
  assert.ok(has(p, 'iBGP propagation gap'))
  const missing = state()
    .origins.find((o) => o.origin.id === 'pe1')
    .missing.map((n) => n.id)
  assert.ok(missing.includes('sw2') && missing.includes('pe2'))
  for (const id of ['pe1-sw1', 'pe2-sw2']) get(p, id).plan.bgp = 'b'
  assert.ok(state().origins.every((o) => !o.missing.length))
  assert.ok(has(p, 'iBGP reflection graph'))
  assert.ok(state('link:sw1-sw2').origins.every((o) => o.missing.length > 0))
  assert.equal(state('carrier:Transit 1').transits.length, 1)
  assert.equal(state('blackout').transits.length, 0)
  assert.ok(state('node:pe1').routers.every((n) => n.id !== 'pe1'))
  assert.equal(state('power:Feed A').routers.length, 1)
})
test('split horizon distinguishes reflector direction and EVPN/RIP intent', () => {
  const p = empty()
  for (const n of ['A', 'B', 'C']) add(p, n, 'mx204')
  wire(p, 'A', 'B', 'ibgp', { bgp: 'a' })
  wire(p, 'B', 'C', 'ibgp', { bgp: 'peer' })
  assert.equal(propagation(p.nodes, p.edges)[0].missing[0].id, 'C')
  p.edges[0].plan.bgp = 'b'
  assert.ok(propagation(p.nodes, p.edges).every((s) => s.missing.length === 0))
  assert.equal(path(p, 'A', 'C'), null)
  const q = template('pop'),
    v = q.sites[0].plan
  v.fabric = 'evpn'
  assert.ok(has(q, 'EVPN split horizon'))
  v.esi = 'esi01'
  v.sh = true
  assert.ok(!has(q, 'EVPN split horizon'))
  v.sh = false
  v.fabric = 'rip'
  assert.ok(has(q, 'RIP split horizon'))
})
test('VRRP checks virtual IP owner, VLAN identity, shared domains and tracking', () => {
  const p = template('pop'),
    a = get(p, 'sw1').plan,
    b = get(p, 'sw2').plan
  assert.ok(has(p, 'Shared power domain'))
  b.power = 'Feed B'
  b.priority = '120'
  b.tracking = false
  assert.ok(!has(p, 'Shared power domain'))
  assert.ok(has(p, 'Equal VRRP priorities') && has(p, 'Check upstream tracking'))
  b.priority = '255'
  b.vlan = '130'
  a.rack = b.rack = 'Rack A'
  assert.ok(has(p, 'VRRP identity mismatch') && has(p, 'Check VRRP ownership'))
  assert.ok(has(p, 'Shared rack domain'))
  assert.equal(lostDevices(p, 'rack:Rack A').size, 2)
  b.priority = '0'
  assert.ok(has(p, 'Invalid VRRP parameters'))
})
test('standby intent detects same-role peers and requires a separate heartbeat', () => {
  const p = empty()
  for (const n of ['A', 'B']) add(p, n, 'mx85', { kind: 'standby', ha: 'Geo', state: 'primary' })
  assert.ok(has(p, 'No HA sync link') && has(p, 'HA role conflict'))
  p.nodes[1].plan.state = 'secondary'
  wire(p, 'A', 'B', 'cat6', { service: 'sync' })
  assert.ok(!has(p, 'No HA sync link') && !has(p, 'HA role conflict'))
  assert.equal(path(p, 'A', 'B'), null)
})
test('serial, cellular, production and surviving recovery paths remain distinct', () => {
  const p = template('pop'),
    n = get(p, 'pe1'),
    cell = get(p, 'og-sim')
  assert.equal(recovery(p, n, 'blackout').state, 'path')
  assert.equal(recovery(p, n, 'carrier:Mobile A').state, 'absent')
  assert.equal(recovery(p, n, 'power:UPS').state, 'absent')
  assert.equal(recovery(p, n, 'power:Feed A').state, 'down')
  assert.equal(path(p, 'pe1', 'sim'), null)
  cell.plan.carrier = 'Transit 1'
  assert.equal(recovery(p, n).state, 'review')
  cell.plan.network = '5G'
  assert.ok(has(p, 'Unsupported radio path'))
  assert.equal(recovery(p, n).state, 'absent')
  cell.plan.network = 'LTE'
  cell.plan.tested = false
  assert.ok(has(p, 'Cellular recovery unverified'))
  get(p, 'og-pe2').plan.serial = '1'
  assert.ok(has(p, 'Serial port already used'))
  assert.equal(recovery(p, n).state, 'absent')
  get(p, 'og-pe2').plan.serial = '9'
  assert.ok(has(p, 'Invalid serial port'))
})
test('non-cellular Opengear chassis recovers via a separate 5G router or wired exit', () => {
  const p = empty()
  for (const [id, t] of [
    ['r', 'mx204'],
    ['og', 'cm8116'],
    ['mod', 'modem'],
    ['sim', 'sim'],
    ['hub', 'noc'],
  ])
    add(p, id, t)
  wire(p, 'r', 'og', 'serial')
  wire(p, 'og', 'mod', 'cat6', { service: 'oob' })
  wire(p, 'mod', 'sim', 'cell', { network: '5G', protected: true, tested: true, carrier: 'Y' })
  assert.deepEqual(recovery(p, p.nodes[0], 'blackout').route, ['r', 'og', 'mod', 'sim'])
  assert.equal(recovery(p, p.nodes[0], 'carrier:Y').state, 'absent')
  wire(p, 'og', 'hub', 'cat6', { service: 'oob' })
  assert.deepEqual(recovery(p, p.nodes[0], 'carrier:Y').route, ['r', 'og', 'hub'])
  const last = p.edges.at(-1)
  last.ports = [{ mac: 'Off' }, { mac: 'GCM-AES-256' }]
  assert.equal(recovery(p, p.nodes[0], 'carrier:Y').state, 'absent')
  assert.equal(path(p, 'og', 'hub'), null)
})
test('100G bank and reach count separately from other optical ports', () => {
  const p = empty()
  add(p, 'r', 'mx204')
  for (let i = 1; i <= 5; i++) {
    add(p, 'i' + i, 'transit')
    wire(p, 'r', 'i' + i, 'lr4')
  }
  assert.ok(has(p, 'Optical port bank full'))
  p.edges.pop()
  p.edges[0].length = 10000
  assert.ok(!has(p, 'Cable length exceeded') && !has(p, 'Optical port bank full'))
  p.edges[0].length++
  assert.ok(has(p, 'Cable length exceeded'))
})
test('wireless planning considers bonded channels, radar, low-band reuse, 6 GHz and sample obstructions', () => {
  const p = template('floor'),
    n = get(p, 'west'),
    s = p.sites[0],
    v = n.plan
  assert.ok(has(p, 'Potential channel overlap'))
  v.channel = '40'
  assert.ok(has(p, 'Potential channel overlap'))
  v.channel = '52'
  assert.ok(has(p, 'Check DFS readiness') && !has(p, 'Potential channel overlap'))
  v.channel = '13'
  v.band = '2.4'
  assert.ok(has(p, 'Channel outside plan') && has(p, 'Review 2.4 GHz reuse'))
  n.type = 'u6'
  n.version = devices.u6.version
  v.channel = '5'
  v.band = '6'
  v.width = '20'
  assert.ok(has(p, '6 GHz radio unavailable') && has(p, '6 GHz security mismatch'))
  v.pmf = true
  v.security = 'WPA3'
  assert.ok(!has(p, '6 GHz security mismatch'))
  v.capacity = '5'
  assert.ok(has(p, 'Check airtime budget'))
  const f = s.floor
  assert.equal(sample(f, p.nodes, f.samples[0]), 'gap')
  assert.equal(sample(f, p.nodes, f.samples[1]), 'near')
  f.walls.push({ a: { x: 0.3, y: 0 }, b: { x: 0.3, y: 1 } })
  assert.equal(sample(f, p.nodes, f.samples[1]), 'wall')
  n.plan.radio = false
  assert.equal(sample(f, p.nodes, f.samples[1]), 'gap')
  assert.ok(has(p, 'Radio plan missing'))
})
test('metric floor uses bends, patch panels, permanent length and independent cords', () => {
  const p = template('floor'),
    f = p.sites[0].floor,
    e = p.edges[0]
  f.width = 80
  f.depth = 40
  f.pins = [
    { id: e.a, x: 0, y: 0 },
    { id: e.b, x: 0.75, y: 1 },
  ]
  f.marks = [{ id: 'm', kind: 'Wiring closet', name: 'IDF', x: 0, y: 0.5 }]
  f.paths = [{ id: e.id, points: [{ via: 'm' }, { x: 0.75, y: 0.5 }] }]
  e.plan = { slack: '2', patch: '4' }
  assert.deepEqual(cableLength(f, e), { fixed: 102, patch: 4, total: 106 })
  assert.ok(has(p, 'Check permanent link and patch leads') && has(p, 'Floor measurement changed'))
  e.length = 106
  assert.ok(!has(p, 'Floor measurement changed') && has(p, 'Cable length exceeded'))
  assert.match(inventory(p), /Wiring closet/)
  assert.match(report(p, review(p)), /102 m permanent/)
  assert.deepEqual(validate(p), p)
  e.plan.patch = '-1'
  assert.equal(cableLength(f, e), null)
})
test('reject malformed floor data, unknown options, invalid links and secrets', () => {
  const invalid = [
    (p) => (p.nodes[2].plan.password = 'never'),
    (p) => (p.nodes[2].plan.radio = 'true'),
    (p) => (p.nodes[2].plan.channel = 36),
    (p) => (p.edges[0].ports[0].mac = 'undefined'),
    (p) => (p.sites[0].floor.image = 'https://example.invalid/plan.png'),
    (p) => (p.sites[0].floor.samples[0].x = 1.1),
    (p) => (p.sites[0].floor.paths = [{ id: 'a', points: [{ via: 'missing' }] }]),
    (p) => p.edges.push({ ...p.edges[0], id: 'other' }),
  ]
  for (const change of invalid) {
    const p = structuredClone(template('floor'))
    change(p)
    assert.throws(() => validate(p))
  }
})
test('planning reports retain labels and references without private binary data', () => {
  const p = template('pop'),
    text = report(p, review(p))
  assert.match(text, /VRRP 12 on VLAN 120/)
  assert.match(text, /Console port 2/)
  assert.match(text, /Mobile A/)
  assert.match(text, /rfc4456/)
  assert.doesNotMatch(text, /undefined|\{"[a-z]+":/)
  assert.match(inventory(p), /100GBASE-LR4/)
})

import { reviewCopy } from '../src/review-copy.mjs'
test('review copies replace identifiers and IPs while retaining host exclusions in both directions', () => {
  for (const key of ['pop', 'floor', 'office']) {
    const p = template(key)
    p.name = 'Hidden'
    p.nodes[0].name = 'Private name'
    p.nodes[0].plan = { power: 'Private feed', rack: 'Private rack', critical: true }
    p.notes = [{ id: 'sensitive-note', text: 'Private note', x: 10, y: 10 }]
    p.sites[0].name = 'Private site'
    const before = JSON.stringify(p)
    const copy = reviewCopy(p)
    assert.deepEqual(copy, validate(copy))
    assert.equal(before, JSON.stringify(p))
    assert.doesNotMatch(
      JSON.stringify(copy),
      /Hidden|Private|sensitive-note|"floor":|10\.20\.0\.|10\.10\.0\./,
    )
    if (key === 'office')
      for (const [from, to] of [
        ['n6', 'n7'],
        ['n7', 'n6'],
      ]) {
        const problems = trace(copy, from, to).flatMap((step) => step.problems)
        assert.ok(problems.some((msg) => msg.includes('excludes')))
      }
  }
})

test('parallel management jack and HA link usage stays out of production forwarding', () => {
  const p = template('pop')
  wire(p, 'sw2', 'sw1', 'cat6', { service: 'oob' })
  const mgmt = p.edges.at(-1)
  mgmt.id = 'mgmt'
  assert.ok(has(p, 'Incompatible interface'))
  mgmt.ports = [{ management: true }, { management: true }]
  assert.ok(!has(p, 'Incompatible interface'))
  wire(p, 'sw1', 'sw2', 'om4', { service: 'sync' })
  p.edges.at(-1).id = 'state'
  assert.deepEqual(validate(p), p)
  assert.equal(path(p, 'sw2', 'sw1', 'sw1-sw2'), null)
  p.edges.at(-1).plan.service = 'oob'
  assert.throws(() => validate(p), /Duplicated/)
})

test('a dedicated second path removes a shared console dependency', () => {
  const p = template('pop')
  assert.ok(has(p, 'Shared recovery dependency'))
  add(p, 'noc', 'noc')
  wire(p, 'pe2', 'noc', 'cat6', { service: 'oob' })
  p.edges.at(-1).ports = [{ management: true }, {}]
  assert.equal(recovery(p, get(p, 'pe2'), 'node:og').state, 'path')
  assert.ok(!has(p, 'Shared recovery dependency'))
})
