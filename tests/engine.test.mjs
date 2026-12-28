import { test } from 'node:test'
import assert from 'node:assert/strict'
import { template, templates, empty, newNode, newEdge, newSite, validate } from '../src/model.mjs'
import { ipv4, subnet, review, usage, trace, path } from '../src/engine.mjs'
import { devices, media, refs } from '../src/catalog.mjs'
import { inventory, report } from '../src/export.mjs'

const titles = (p) =>
  review(p)
    .filter((c) => c.level !== 'pass')
    .map((c) => c.title)
const errors = (p) =>
  review(p)
    .filter((c) => c.level === 'error')
    .map((c) => c.title)
const pair = (a, b, key = 'cat6') => {
  const p = empty()
  p.nodes = [newNode(a, 10, 20, '10.0.0.1', 'First', 'A'), newNode(b, 220, 20, '10.1.0.1', 'Second', 'B')]
  p.edges = [newEdge(p, 'A', 'B', key)]
  return p
}
test('templates round trip with sourced findings', () => {
  for (const [k] of templates) {
    const p = template(k)
    assert.deepEqual(validate(JSON.parse(JSON.stringify(p))), p)
    assert.ok(review(p).every((c) => c.refs.every((id) => refs[id]?.[1]?.startsWith('https://'))))
  }
  assert.deepEqual(titles(template('office')), ['Cable length exceeded', 'IPsec mode mismatch'])
  assert.deepEqual(titles(template('home')), [])
  assert.deepEqual(titles(template('campus')), ['Cable length exceeded'])
})
test('IPv4 range boundaries and malformed input', () => {
  for (const ip of ['-1.0.0.0', '10..0.0', '1.256.0.1', '1.2.3', '1.2.3.04']) assert.equal(ipv4(ip), null)
  assert.deepEqual(subnet('0.0.0.0/0'), [0, 4294967295])
  assert.deepEqual(subnet('255.255.255.255/32'), [4294967295, 4294967295])
  assert.equal(subnet('10.0.1.0/33'), null)
  assert.equal(subnet('10.0.1.0'), null)
})
test('site overlap, out of range, reserved and duplicate IP', () => {
  const p = template('office')
  p.sites[1].cidr = '10.10.0.0/16'
  p.nodes[0].ip = '10.10.0.255'
  p.nodes[3].ip = p.nodes[2].ip
  for (const t of [
    'Site subnets overlap',
    'IP outside site subnet',
    'Reserved host address',
    'Repeated IP address',
  ])
    assert.ok(titles(p).includes(t), t)
})
test('trace checks actual host pair against both peer policies in both directions', () => {
  const p = template('office'),
    vpn = p.edges[0]
  for (const [a, b] of [
    ['f', 'g'],
    ['g', 'f'],
  ]) {
    const hops = trace(p, a, b)
    assert.equal(hops.length, 5)
    assert.deepEqual(
      hops.flatMap((h) => h.problems),
      ['Check Point 6200 local selector 10.20.0.0/27 excludes 10.20.0.50'],
    )
  }
  vpn.peers[1].local = '10.20.0.0/27, 10.20.0.50/32'
  assert.deepEqual(
    trace(p, 'f', 'g').flatMap((h) => h.problems),
    [],
  )
  assert.ok(
    trace(p, 'f', 'g')
      .flatMap((h) => h.warnings)
      .includes('IPsec mode mismatch'),
  )
  vpn.peers[1].route = false
  assert.deepEqual(
    trace(p, 'f', 'g').flatMap((h) => h.problems),
    [],
  )
  assert.match(trace(p, 'g', 'f')[2].problems[0], /lacks a route/)
  assert.equal(trace(p, 'g', 'f', vpn.id), null)
})
test('invalid, nonoverlapping and grouped selectors', () => {
  const p = template('office'),
    [a, b] = p.edges[0].peers
  a.mode = 'policy'
  a.local = '10.10.0.0/24,10.40.0.0/24'
  assert.ok(titles(p).includes('Check selector grouping'))
  b.remote = '172.20.0.0/24'
  assert.ok(titles(p).includes('No common selector'))
  b.remote = 'garbage'
  assert.ok(titles(p).includes('Check traffic selectors'))
})
test('version-specific MX modes, IKE mismatch and target preview', () => {
  const p = template('office'),
    a = p.nodes[0],
    peer = p.edges[0].peers[0]
  a.target = '18.2'
  assert.ok(errors(p).includes('Target breaks tunnel mode'))
  a.target = ''
  peer.mode = 'static'
  assert.ok(errors(p).includes('Unsupported MX mode'))
  a.version = '26.2'
  assert.ok(!errors(p).includes('Unsupported MX mode'))
  peer.ike = 'IKEv1'
  assert.ok(errors(p).includes('IKE versions differ'))
  assert.ok(errors(p).includes('Unsupported MX mode'))
  a.version = '15.44'
  assert.ok(errors(p).includes('MX85 firmware too old'))
})
test('MX64 cap, Check Point intermediate and PAN-OS hop', () => {
  const p = pair('mx64', 'quantum')
  p.nodes[0].target = '18.2'
  p.nodes[1].version = 'R80.30'
  p.nodes[1].target = 'R82'
  assert.deepEqual(errors(p), ['MX64 firmware ceiling', 'Intermediate release required'])
  const q = pair('pa', 'cat')
  q.nodes[0].version = '10.1'
  q.nodes[0].target = '12.1'
  assert.ok(errors(q).includes('PAN-OS jump too large'))
})
test('copper and matched optics at distance thresholds', () => {
  for (const [key, rate, max] of [
    ['cat5e', 1, 100],
    ['cat6', 1, 100],
    ['cat6a', 10, 100],
    ['om2', 1, 550],
    ['om3', 10, 300],
    ['om4', 10, 400],
    ['os2', 10, 10000],
  ]) {
    const p = pair('multi', 'multi', key),
      e = p.edges[0]
    e.rate = rate
    e.length = max
    assert.deepEqual(titles(p), [], key)
    e.length += 0.01
    assert.deepEqual(errors(p), ['Cable length exceeded'], key)
  }
  const p = pair('multi', 'multi')
  p.edges[0].rate = 10
  p.edges[0].length = 40
  assert.ok(titles(p).includes('Test Cat 6 at 10G'))
  p.edges[0].length = 60
  assert.ok(titles(p).includes('Qualify this 10G run'))
})
test('interface speed, PoE availability and external injector', () => {
  const p = pair('mr', 'mx85')
  assert.ok(errors(p).includes('Missing PoE source'))
  p.nodes[0].external = true
  assert.deepEqual(errors(p), [])
  p.edges[0].rate = 2.5
  assert.deepEqual(errors(p), ['Incompatible interface'])
})
test('PoE reservation and port budgets', () => {
  const p = pair('lite', 'mr'),
    s = p.nodes[0]
  const n = newNode('mr', 20, 30)
  p.nodes.push(n)
  p.edges.push(newEdge(p, s.id, n.id))
  assert.equal(usage(p, s).budget, 60)
  assert.ok(errors(p).includes('PoE capacity exceeded'))
  n.external = true
  assert.equal(usage(p, s).budget, 30)
  for (let i = 0; i < 7; i++) {
    const d = newNode('printer', 30, i)
    p.nodes.push(d)
    p.edges.push(newEdge(p, s.id, d.id))
  }
  assert.ok(errors(p).includes('Not enough ports'))
})
test('failure path avoids endpoint transit but uses redundant switch', () => {
  const p = pair('cat', 'cat'),
    e = p.edges[0]
  p.nodes.push(newNode('server', 0, 0, '', '', 'C'))
  p.edges.push(newEdge(p, 'A', 'C'), newEdge(p, 'C', 'B'))
  assert.equal(path(p, 'A', 'B', e.id), null)
  p.nodes[2].type = 'aruba'
  assert.equal(path(p, 'A', 'B', e.id).length, 2)
})
test('malformed imports are rejected', () => {
  for (const mutate of [
    (p) => (p.nodes[0].type = 'constructor'),
    (p) => (p.nodes[0].type = '__proto__'),
    (p) => (p.edges[1].a = 'missing'),
    (p) => (p.nodes[0].id = 'b'),
    (p) => (p.edges[0].peers[1].mode = 'test'),
    (p) => (p.edges[0].key = 'mystery'),
    (p) => (p.edges[1].rate = 4),
    (p) => (p.sites[0].color = 9),
    (p) => (p.nodes[0].version = 'not a release'),
    (p) => (p.nodes[3].name = 'a'.repeat(500)),
    (p) => (p.edges[1].length = 0),
    (p) => (p.notes = null),
  ]) {
    const p = template('office')
    mutate(p)
    assert.throws(() => validate(p))
  }
})
test('inventory aggregates runs, excludes VPN and counts two optics per fiber', () => {
  const p = template('office'),
    csv = inventory(p)
  assert.match(csv, /"4","187","1 Gbps"/)
  assert.doesNotMatch(csv, /IPsec/)
  assert.match(inventory(template('campus')), /"Optics \(verify compatibility\)","","10GBASE-SR","","2"/)
  assert.match(report(p, review(p)), /10.20.0.0\/27/)
})
test('device and media catalog across all combinations', () => {
  for (const a of Object.keys(devices))
    for (const b of Object.keys(devices))
      for (const key of Object.keys(media)) {
        if (key === 'vpn' && (!devices[a].modes || !devices[b].modes)) continue
        const p = validate(pair(a, b, key))
        assert.ok(review(p).every((r) => r.title && r.summary && r.refs.every((id) => refs[id])))
      }
})

import { replacements, swap, alternatives } from '../src/compare.mjs'
test('swaps preserve links, preview a regression, and explain mode adjustments', () => {
  const p = template('office'),
    n = p.nodes[0]
  const change = swap(p, n, 'mx64')
  assert.equal(change.candidate.nodes[0].ip, n.ip)
  assert.equal(change.candidate.nodes[0].version, '18.1')
  assert.ok(change.added.some((c) => c.title === 'Unsupported MX mode'))
  assert.deepEqual(change.candidate.edges, p.edges)
  assert.equal(p.nodes[0].type, 'mx85')
  assert.deepEqual(change.candidate, validate(change.candidate))
  const jun = swap(p, n, 'srx')
  assert.match(jun.adjustments[0], /Tunnel to Check Point/)
  assert.deepEqual(jun.candidate, validate(jun.candidate))
  assert.throws(() => swap(p, n, 'mr'))
  for (const node of p.nodes)
    for (const t of replacements(p, node)) {
      const next = swap(p, node, t).candidate
      assert.deepEqual(validate(next), next)
    }
})
test('Junos version and cross-vendor selector guidance', () => {
  const p = pair('mx85', 'srx', 'vpn')
  p.edges[0].peers[1].local = '10.0.0.0/24,10.1.0.0/24'
  assert.ok(titles(p).includes('Check Junos traffic selectors'))
  p.nodes[1].target = '20.4'
  assert.ok(titles(p).includes('Review Junos selector terms'))
})
test('alternative media preserve rate, power, reach and available interfaces', () => {
  const p = template('campus'),
    office = template('office')
  assert.deepEqual(alternatives(p, p.edges[0]), ['om4', 'os2'])
  assert.deepEqual(
    alternatives(
      office,
      office.edges.find((e) => e.length === 118),
    ),
    [],
  )
  const q = pair('multi', 'multi')
  q.edges[0].rate = 10
  q.edges[0].length = 72
  assert.deepEqual(alternatives(q, q.edges[0]), ['cat6a', 'om3', 'om4', 'os2'])
})
