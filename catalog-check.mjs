import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import db from './src/compatibility.json' with { type: 'json' }
import { devices, media, catalogLinks, mediaRefs, refs } from './src/catalog.mjs'
import { profiles } from './src/device-profiles.mjs'
import { templates } from './src/model.mjs'

const date = (value) =>
  typeof value === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value
const source = (key) => {
  assert.ok(Object.hasOwn(refs, key), 'Unknown reference ' + key)
  assert.equal(new URL(refs[key][1]).protocol, 'https:')
}
export function checkCatalog(data = db) {
  assert.match(data.revision, /^\d{4}\.\d{2}\.\d{2}\.\d+$/)
  assert.ok(
    date(data.reviewed) && date(data.nextReview) && data.nextReview > data.reviewed,
    'Invalid review schedule',
  )
  for (const key of Object.keys(refs)) source(key)
  const unique = new Set(),
    applies = new Set()
  for (const [key, d] of Object.entries(devices)) {
    if (d.vendor !== 'Generic') {
      const profile = profiles[key]
      assert.ok(
        profile?.driver && profile.ext && profile.sources.length,
        'Missing generation profile for ' + key,
      )
      for (const url of profile.sources) assert.equal(new URL(url).protocol, 'https:')
    }
    if (d.os)
      assert.ok(
        d.versions.includes(d.version) && catalogLinks(key).length > 0,
        'Incomplete version or references for ' + key,
      )
    assert.equal(new Set(d.versions).size, d.versions.length, key)
    for (const s of catalogLinks(key)) source(s)
    for (const v of d.versions) assert.match(v, /^R?\d+(\.\d+)*$/)
  }
  for (const k of Object.keys(media)) mediaRefs(k).forEach(source)
  for (const r of data.rules) {
    assert.match(r.id, /^[A-Z0-9-]+$/)
    assert.ok(!unique.has(r.id), 'Duplicate rule ' + r.id)
    unique.add(r.id)
    assert.ok(
      r.title && r.advice && r.models.length && date(r.reviewed) && r.reviewed <= data.reviewed,
      'Missing evidence for ' + r.id,
    )
    assert.ok(
      ['min', 'below', 'dynamic', 'static', 'policy', 'hop', 'terms', 'guide'].includes(r.check),
      'Unknown check ' + r.check,
    )
    assert.equal(r.evidence, r.check === 'guide' ? 'guidance' : 'vendor')
    source(r.source)
    for (const key of r.models) {
      const d = devices[key]
      assert.ok(d?.os, 'No OS for ' + key)
      const item = key + '|' + r.check
      assert.ok(!applies.has(item), 'Duplicate constraint ' + item)
      applies.add(item)
      if (r.check === 'hop')
        for (const item of r.value.split(' ')) {
          const steps = item.split('>')
          assert.ok(
            steps.length === 2 && steps.every((v) => d.versions.includes(v)),
            r.id + ' contains an unknown upgrade path',
          )
        }
      else if (r.check === 'guide') assert.equal(r.value, '')
      else assert.match(r.value, /^R?\d+(\.\d+)*$/)
    }
  }
  for (const [key, d] of Object.entries(devices))
    if (d.os === 'MX')
      for (const mode of d.modes) assert.ok(applies.has(key + '|' + mode), 'Missing MX mode ' + mode)
  assert.ok(applies.has('srx|terms'))
  for (const item of data.examples) {
    assert.ok(
      templates.some((t) => t[0] === item.template) && item.name && item.steps,
      'Invalid reproduction',
    )
    source(item.source)
  }
  const catalog = Object.values(devices).filter((d) => !d.hidden)
  return {
    revision: data.revision,
    profiles: catalog.length,
    branded: catalog.filter((d) => d.vendor !== 'Generic').length,
    versions: new Set(catalog.flatMap((d) => d.versions.map((v) => d.os + ' ' + v))).size,
    records: unique.size,
    references: Object.keys(refs).length,
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log('Catalog structure verified', checkCatalog())
  if (new Date().toISOString().slice(0, 10) > db.nextReview)
    console.warn('A source review is overdue. The offline structure check cannot confirm vendor support.')
}
