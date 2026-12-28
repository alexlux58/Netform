import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { validate } from '../src/model.mjs'

const browser = await chromium.launch({ channel: process.env.NETFORM_BROWSER || 'chrome' })
const failure = [],
  requests = []
const url = pathToFileURL(resolve('Netform.html')).href
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  offline: true,
  acceptDownloads: true,
})
page.setDefaultTimeout(3500)
page.on('pageerror', (e) => failure.push(e.message))
page.on('request', (r) => {
  if (r.url() !== url && !r.url().startsWith('blob:')) requests.push(r.url())
})
const button = (name, root = page) => root.getByRole('button', { name, exact: true })
const click = async (name, root) => button(name, root).first().click()
const field = (name, root = page) => root.getByLabel(name, { exact: true })
const text = async (s) => page.getByText(s, { exact: false }).first().waitFor()
const data = async () =>
  validate(await page.evaluate(() => JSON.parse(localStorage.getItem('netform.design.v1'))))
const fit = async () => click('Fit design (F)')
const device = (id) => page.locator('.device[data-id="' + id + '"]')
const part = (type) => page.locator('.part[data-type="' + type + '"]')
const wire = (id) => page.locator('.wire[data-id="' + id + '"]')
const edit = async (name, v) => {
  await field(name).fill(v)
  await field(name).press('Enter')
}
const back = async () => click('Back to design review')
async function drag(from, dx, dy) {
  const box = await from.boundingBox()
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 10 })
  await page.mouse.up()
}
const file = async (label) => {
  await click('Export')
  const downloaded = page.waitForEvent('download')
  await click(label)
  return readFile(await (await downloaded).path(), 'utf8')
}
const upload = async (buffer) => {
  await click('Project menu')
  const ready = page.waitForEvent('filechooser')
  await click('Import design')
  const picker = await ready
  await picker.setFiles({ name: 'test.json', mimeType: 'application/json', buffer: Buffer.from(buffer) })
  await page.waitForTimeout(160)
}
try {
  await page.goto(url)
  await page.locator('.device').first().waitFor()
  await page.waitForTimeout(250)
  const checkFit = async () => {
    const box = await page.locator('#network').boundingBox(),
      canvas = await page.locator('.surface').boundingBox()
    assert.ok(box.width > canvas.width * 0.55 && box.width < canvas.width, JSON.stringify(box))
    assert.ok(box.x >= canvas.x && box.y >= canvas.y && box.y + box.height <= canvas.y + canvas.height)
  }
  await checkFit()
  assert.equal(await page.locator('g.device').count(), 8)
  assert.equal(await page.locator('g.wire').count(), 7)
  assert.equal(await page.locator('button.finding').count(), 2)
  await click('Trace path')
  await text('excludes 10.20.0.50')
  assert.equal(await page.locator('.route').count(), 5)
  const report = await file('Design review · TXT')
  assert.ok(report.includes('FORWARD') && report.includes('RETURN'))
  assert.equal(report.match(/excludes 10.20.0.50/g).length, 2)
  await click('Return')
  await text('Office Printer → Aruba CX 6100')
  await field('Simulate a failed link').selectOption('a-b')
  await text('No drawn path')
  await field('Simulate a failed link').selectOption('')
  await back()
  await page.locator('.finding.warning').click()
  await checkFit()
  await page.getByLabel('Local selector', { exact: true }).last().fill('10.20.0.0/24')
  await page.getByLabel('Local selector', { exact: true }).last().press('Enter')
  await click('Trace a host pair')
  await text('Review this path')
  assert.equal(await page.getByText(/excludes 10.20/).count(), 0)
  await back()
  console.log(
    'PASS · Fit, office findings, directional trace, failed-link scenario and selector correction',
  )
  await device('a').click()
  await click('Compare & swap')
  await field('Replacement').selectOption('mx64')
  await text('New · Unsupported MX mode')
  await click('Use MX64')
  assert.equal((await data()).nodes[0].type, 'mx64')
  assert.equal((await data()).edges.length, 7)
  await click('Undo (⌘Z)')
  await device('a').click()
  await field('Target version').selectOption('18.2')
  await text('Target breaks tunnel mode')
  await field('Target version').selectOption('')
  await back()
  await page.locator('.finding.error').click()
  await edit('Length (m)', '87')
  assert.equal((await data()).edges.find((e) => e.id === 'c-e').length, 87)
  await back()
  assert.equal(await page.locator('.finding.error').count(), 0)
  await page.reload()
  await page.waitForTimeout(200)
  assert.equal((await data()).edges.find((e) => e.id === 'c-e').length, 87)
  const original = (await data()).nodes[0]
  await drag(device('a'), 45, 12)
  assert.ok((await data()).nodes[0].x > original.x)
  await click('Undo (⌘Z)')
  assert.equal((await data()).nodes[0].x, original.x)
  await click('Redo (⇧⌘Z)')
  assert.ok((await data()).nodes[0].x > original.x)
  await page.keyboard.press('Meta+z')
  await page.keyboard.press('/')
  await field('Search library').fill('Fortinet')
  assert.equal(await page.locator('.part').count(), 1)
  await click('Clear search')
  await click('Cables')
  await part('cat5e').dragTo(wire('a-c'))
  assert.equal((await data()).edges[1].key, 'cat5e')
  await back()
  console.log(
    'PASS · Hardware comparison, firmware preview, cable edit, reload, move, undo/redo, search and drag to replace',
  )
  await click('Templates')
  await page.getByText('School Campus', { exact: true }).click()
  await page.locator('.finding.error').click()
  await click('Use OM4 · 10GBASE-SR')
  assert.equal((await data()).edges[0].key, 'om4')
  await field('Cable standard').selectOption('os2')
  assert.equal((await data()).edges[0].key, 'os2')
  await back()
  assert.equal(await page.locator('.finding').count(), 0)
  await click('Templates')
  await page.getByText('Home Network', { exact: true }).click()
  assert.equal((await data()).nodes.length, 5)
  await click('Standards guide')
  await page.getByRole('cell', { name: 'Cat 6A' }).waitFor()
  await click('Compatibility')
  await text('Cross-vendor IPsec')
  await click('Sources')
  assert.ok((await page.locator('dialog a').count()) > 18)
  await click('Close')
  await click('Project menu')
  await click('New blank design')
  assert.equal((await data()).nodes.length, 0)
  const target = page.locator('.surface')
  await part('mx85').dragTo(target, { targetPosition: { x: 180, y: 200 } })
  await part('quantum').dragTo(target, { targetPosition: { x: 590, y: 210 } })
  const nodes = (await data()).nodes
  assert.equal(nodes.length, 2)
  assert.ok(nodes[1].x - nodes[0].x > 200)
  await click('Cables')
  await part('vpn').click()
  await device(nodes[0].id).click()
  await device(nodes[1].id).click()
  assert.equal((await data()).edges[0].key, 'vpn')
  await text('IPsec mode mismatch')
  await click('Delete selection')
  await click('Connect devices (C)')
  await device(nodes[0].id).click()
  await device(nodes[1].id).click()
  assert.equal((await data()).edges[0].key, 'cat6')
  await edit('Length (m)', '101')
  await text('Cable length exceeded')
  await click('Delete selection')
  await device(nodes[0].id).hover()
  const h = device(nodes[0].id).locator('.connector')
  const b = await h.boundingBox(),
    d = await device(nodes[1].id).boundingBox()
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.down()
  await page.mouse.move(d.x + d.width / 2, d.y + d.height / 2, { steps: 12 })
  await page.mouse.up()
  assert.equal((await data()).edges.length, 1)
  console.log(
    'PASS · Templates, fiber substitution, guide, drag from library, IPsec and cable creation, drag connector',
  )
  await click('Draw site (S)')
  const box = await target.boundingBox()
  await page.mouse.move(box.x + 60, box.y + 120)
  await page.mouse.down()
  await page.mouse.move(box.x + 700, box.y + 370, { steps: 14 })
  await page.mouse.up()
  await edit('Site name', 'Workshop')
  assert.equal((await data()).sites[0].name, 'Workshop')
  await click('Add note (N)')
  await target.click({ position: { x: 250, y: 420 } })
  await field('Note text').fill('Review WAN demarcation')
  await field('Note text').blur()
  await back()
  await click('Devices')
  await part('u6').click()
  await click('Duplicate device')
  assert.equal((await data()).nodes.length, 4)
  await click('Delete selection')
  assert.equal((await data()).nodes.length, 3)
  await click('Project menu')
  await click('Rename design')
  await edit('Project name', 'Lab v2')
  await fit()
  const checkpoint = await data()
  assert.equal(checkpoint.name, 'Lab v2')
  assert.equal(checkpoint.notes[0].text, 'Review WAN demarcation')
  const json = await file('Editable design · JSON')
  assert.deepEqual(validate(JSON.parse(json)), checkpoint)
  assert.match(await file('Parts list · CSV'), /Quantum 6200/)
  assert.match(await file('Design review · TXT'), /Review WAN demarcation/)
  const svg = await file('Diagram · SVG')
  assert.ok(svg.includes('Review WAN demarcation') && svg.includes('ink-graphite'))
  assert.equal(
    await page.evaluate(
      (svg) => new DOMParser().parseFromString(svg, 'image/svg+xml').querySelectorAll('parsererror').length,
      svg,
    ),
    0,
  )
  await click('Project menu')
  await click('New blank design')
  await upload(json)
  assert.deepEqual(await data(), checkpoint)
  await upload('{"format":"nope"}')
  assert.deepEqual(await data(), checkpoint)
  console.log(
    'PASS · Sites, notes, click to add, duplicate, delete, rename, four exports and validated re-import',
  )
  await click('Templates')
  await page.getByText('Office & Branch', { exact: true }).click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(260)
  await checkFit()
  await click('Show library')
  await part('cat').click()
  await field('Device name').waitFor()
  await click('Delete selection')
  await click('Show design review')
  await text('IPsec mode mismatch')
  await click('Hide design review')
  await page.setViewportSize({ width: 1280, height: 760 })
  await page.waitForTimeout(270)
  await checkFit()
  assert.deepEqual(requests, [])
  assert.deepEqual(failure, [])
  console.log('PASS · Phone panels, desktop resize, no uncaught page errors or external requests')
} catch (e) {
  const screenshot = resolve(tmpdir(), 'netform-failure-' + Date.now() + '.png')
  await page.screenshot({ path: screenshot })
  console.log('Failure screenshot: ' + screenshot)
  console.log('Page errors:', failure)
  throw e
} finally {
  await browser.close()
}
