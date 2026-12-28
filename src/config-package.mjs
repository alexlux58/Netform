import { refs } from './catalog.mjs'
// A small store-only ZIP writer for local UTF-8 files. Fixed ZIP timestamps keep repeated builds identical.
const encode = new TextEncoder()
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  let n = i
  for (let j = 0; j < 8; j++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n >>> 0
})
function crc32(bytes) {
  let crc = 0xffffffff
  for (const b of bytes) crc = crcTable[(crc ^ b) & 255] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}
function block(size, words, dwords) {
  const data = new Uint8Array(size),
    v = new DataView(data.buffer)
  for (const [offset, num] of Object.entries(words)) v.setUint16(+offset, num, true)
  for (const [offset, num] of Object.entries(dwords)) v.setUint32(+offset, num, true)
  return data
}
export function zip(files) {
  const data = [],
    index = [],
    names = new Set()
  let offset = 0,
    dirLength = 0
  for (const { name, text } of files) {
    if (!/^[a-z0-9][a-z0-9._-]{0,178}$/i.test(name) || names.has(name.toLowerCase()))
      throw Error('Invalid or duplicate export filename.')
    names.add(name.toLowerCase())
    const key = encode.encode(name),
      value = encode.encode(text),
      size = value.length,
      crc = crc32(value)
    const local = block(
      30,
      { 4: 20, 6: 2048, 12: 33, 26: key.length },
      { 0: 0x04034b50, 14: crc, 18: size, 22: size },
    )
    const central = block(
      46,
      { 4: 20, 6: 20, 8: 2048, 14: 33, 28: key.length },
      { 0: 0x02014b50, 16: crc, 20: size, 24: size, 42: offset },
    )
    data.push(local, key, value)
    index.push(central, key)
    offset += local.length + key.length + size
    dirLength += central.length + key.length
  }
  const end = block(22, { 8: files.length, 10: files.length }, { 0: 0x06054b50, 12: dirLength, 16: offset })
  return new Blob([...data, ...index, end], { type: 'application/zip' })
}
const clean = (s) =>
  String(s)
    .replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]+/g, ' ')
    .trim()
export const precautions = [
  'Before a change, compare each partial draft with the installed configuration, exact build, hardware and licenses. Check existing VLANs, routing instances and the management return route. Omitted features may still be required.',
  'Back up the current state using the platform’s supported method. Test independent console access and recovery, then validate on matching lab equipment. Some platforms change running state immediately.',
  'For an allowed service, trace the request across ingress port, VLAN, route and policy to the intended endpoint. Verify a reply, reverse route, any translation and the same session in return. Compare drop counters and logs before and after.',
  'Stop on management loss, a missing route, a failed reply or an unexpected access change. Revert the candidate or restore the tested backup through the independent path. Verify management and the original service both ways.',
]
export function configReview(batch, rows) {
  const lines = [
    'NETFORM  /  DEVICE CONFIGURATION REVIEW',
    'Release selection · ' + batch.stage + '     Catalog · ' + batch.revision,
    'Offline drafts only. No connection, validation on hardware, commit or firmware upgrade has run.',
    'CLI files contain partial commands for the vendor’s native configuration context. JSON request plans contain individual API bodies and unresolved identifiers. Controller worksheets require manual entry.',
    'Review all files locally. They can contain internal names, addresses and topology. No deployment keys are requested.',
    '',
    ...precautions,
    '',
  ]
  for (const r of rows) {
    lines.push(
      '—'.repeat(44),
      r.d.vendor +
        ' ' +
        (r.d.sku || r.d.model) +
        ' · ' +
        r.d.os +
        ' ' +
        (r.version || 'unknown') +
        ' · ' +
        clean(r.host),
      r.file || 'WITHHELD · resolve the issues below',
      r.profile.label,
      'Current ' + (r.n.version || 'unknown') + (r.n.target ? ' → planned ' + r.n.target : ''),
    )
    for (const x of r.ports)
      lines.push(
        '  ' +
          (r.blocked || !x.active ? 'Omitted' : x.auto ? 'Proposed' : 'Mapped') +
          ' · ' +
          (x.name || 'unassigned') +
          ' → ' +
          x.other,
      )
    for (const c of r.consoles) if (c.valid) lines.push('  Console ' + c.port + ' → ' + c.other)
    for (const v of r.vpn)
      lines.push(
        '  VPN review only · ' +
          v.peer +
          ' · ' +
          v.mode +
          ' · ' +
          v.ike +
          ' · local ' +
          clean(v.local) +
          ' · remote ' +
          clean(v.remote) +
          ' · route ' +
          (v.route ? 'planned' : 'missing'),
      )
    for (const o of r.notes) lines.push('[' + o.level.toUpperCase() + '] ' + clean(o.text))
    for (const c of r.checks)
      lines.push('[' + c.level.toUpperCase() + '] ' + c.title + ' · ' + clean(c.summary), clean(c.action))
    lines.push('Verify · ' + r.profile.check)
    const sources = [
      ...new Set([
        ...r.profile.sources,
        ...r.checks.flatMap((c) => c.refs.map((id) => refs[id]?.[1]).filter(Boolean)),
      ]),
    ]
    lines.push(...sources, '')
  }
  return lines.join('\n') + '\n'
}
export function bundleFiles(batch, rows) {
  const payload = rows.filter((r) => r.body).map((r) => ({ name: r.file, text: r.body }))
  const manifest = {
    format: 'netform-device-drafts-v1',
    stage: batch.stage,
    catalog: batch.revision,
    devices: rows.map((r) => ({
      hostname: clean(r.host),
      vendor: r.d.vendor,
      model: r.d.sku || r.d.model,
      os: r.d.os,
      current: r.n.version,
      target: r.n.target,
      selected: r.version,
      kind: r.kind,
      file: r.file || null,
      status: r.blocked ? 'withheld' : 'draft',
      notes: r.notes,
      errors: r.checks.filter((c) => c.level === 'error').map((c) => c.title),
      proposedPorts: r.ports
        .filter((x) => x.auto && x.active)
        .map((x) => ({ port: x.name, peer: x.other })),
      verification: r.profile.check,
    })),
  }
  return [
    { name: 'REVIEW.txt', text: configReview(batch, rows) },
    { name: 'manifest.json', text: JSON.stringify(manifest, null, 2) + '\n' },
    ...payload,
  ]
}
