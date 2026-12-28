import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { validate } from '../src/model.mjs'
import { report, inventory } from '../src/export.mjs'
import { review } from '../src/engine.mjs'

const browser = await chromium.launch({ channel: process.env.NETFORM_BROWSER || 'chrome' })
const page = await browser.newPage({
  viewport: { width: 1440, height: 940 },
  offline: true,
  acceptDownloads: true,
})
const errors = []
page.on('pageerror', (e) => {
  console.log(e)
  errors.push(e.message)
})
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) errors.push(r.url())
})
page.setDefaultTimeout(3200)
const btn = (name) => page.getByRole('button', { name, exact: true }).first()
const click = (name) => btn(name).click()
const field = (name) => page.getByLabel(name, { exact: true }).first()
const edit = async (name, value) => {
  await field(name).fill(value)
  await field(name).press('Enter')
}
const check = async (name) => page.getByText(name, { exact: false }).first().waitFor()
const tools = async (name) => {
  await click('Planning tools')
  await click(name)
}
const template = async (name) => {
  await click('Templates')
  await page.locator('dialog').getByText(name, { exact: true }).click()
  await page.waitForTimeout(220)
}
const get = async () =>
  validate(await page.evaluate(() => JSON.parse(localStorage.getItem('netform.design.v1'))))
const shot = async (name) => {
  await page.mouse.move(3, 3)
  await page.waitForTimeout(200)
  await page.screenshot({ path: resolve('examples', name + '.png') })
}
const save = async (name) => {
  const p = await get()
  await writeFile('examples/' + name + '.json', JSON.stringify(p, null, 2))
  await writeFile('examples/' + name + ' - Review.txt', report(p, review(p)))
  await writeFile('examples/' + name + ' - Inventory.csv', inventory(p))
}
try {
  await mkdir('examples', { recursive: true })
  await page.goto(pathToFileURL(resolve('Netform.html')).href)
  await template('ISP PoP')
  await check('iBGP propagation gap')
  await field('Filter library by category').selectOption('Console servers')
  await page.getByText('CM8116', { exact: true }).waitFor({ state: 'attached' })
  await field('Filter library by category').selectOption('')
  await save('PoP')
  await click('Export')
  await click('Review copy · JSON')
  const redaction = page.waitForEvent('download')
  await click('Download review copy')
  const reviewFile = validate(JSON.parse(await readFile(await (await redaction).path(), 'utf8')))
  assert.equal(reviewFile.name, 'Review copy')
  assert.equal((await get()).name, 'ISP PoP')
  await tools('Failure drill')
  await field('Simulated loss').selectOption('power:Feed A')
  await check('Device itself is unavailable')
  await check('0 of 2 powered')
  await field('Simulated loss').selectOption('carrier:Mobile A')
  await check('No independent path drawn')
  await page.locator('.toast.visible').waitFor({ state: 'detached' })
  await page.waitForTimeout(200)
  await shot('Failure drill')
  const drill = page.waitForEvent('download')
  await click('Export drill results')
  const offline = await readFile(await (await drill).path(), 'utf8')
  assert.match(offline, /No independent path drawn/)
  assert.match(offline, /Mobile A/)
  await writeFile('examples/PoP - Mobile failure.txt', offline)
  assert.match(offline, /\nMetro PoP/)
  await click('Close')
  await shot('PoP')
  await page.locator('g[data-id="pe1-sw1"]').click()
  await field('BGP relationship').selectOption('b')
  await page.locator('g[data-id="pe2-sw2"]').click()
  await field('BGP relationship').selectOption('b')
  assert.ok(!review(await get()).some((c) => c.title === 'iBGP propagation gap'))
  await page.locator('g[data-id="sw1"]').click()
  await edit('Priority', '100')
  await check('Equal VRRP priorities')
  await page.locator('g[data-id="og"]').click()
  await click('Compare & swap')
  await field('Replacement').selectOption('cm8116')
  await check('Unsupported radio path')
  await click('Cancel')
  await page.locator('g[data-id="sw1-sw2"]').click()
  await page.locator('summary').filter({ hasText: 'Add a parallel cable' }).click()
  await click('Add management Ethernet')
  await page.locator('summary').filter({ hasText: 'Ports, VLANs' }).click()
  const separate = page.getByLabel('Separate 1G management jack confirmed')
  await separate.first().check()
  await separate.last().check()
  assert.equal((await get()).edges.length, 9)
  assert.ok(!review(await get()).some((c) => c.title === 'Incompatible interface'))
  await click('Undo (⌘Z)')
  await template('ISP PoP')
  console.log('PASS · PoP site, reflector sessions, power and carrier loss, VRRP and Opengear replacement')
  await template('Wi-Fi Office')
  await save('Wi-Fi Office')
  await tools('Floor plan')
  await page.waitForTimeout(2400)
  await shot('Floor plan')
  const svg = page.locator('[aria-label="Scaled floor"]')
  const loc = await svg.boundingBox()
  const downloaded = page.waitForEvent('download')
  await click('Export floor SVG')
  const file = await downloaded
  const content = await readFile(await file.path(), 'utf8')
  assert.equal(
    await page.evaluate(
      (s) =>
        new DOMParser().parseFromString(s, 'image/svg+xml').querySelector('parsererror')?.textContent ||
        null,
      content,
    ),
    null,
  )
  await writeFile('examples/Floor plan.svg', content)
  const picker = page.waitForEvent('filechooser')
  await click('Import floor image')
  await (
    await picker
  ).setFiles({
    name: 'fixture.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    ),
  })
  await page.locator('[aria-label="Scaled floor"] image').waitFor({ state: 'attached' })
  await click('Remove background')
  await click('Closet / panel')
  await svg.click({ position: { x: loc.width * 0.32, y: loc.height * 0.4 } })
  await edit('Marker name', 'North panel')
  await click('Wall')
  await svg.click({ position: { x: loc.width * 0.34, y: loc.height * 0.35 } })
  await svg.click({ position: { x: loc.width * 0.34, y: loc.height * 0.56 } })
  await click('Survey point')
  await svg.click({ position: { x: loc.width * 0.38, y: loc.height * 0.56 } })
  await click('Place')
  const pin = await page.locator('[data-pin="east"] circle').boundingBox()
  const x = pin.x + pin.width / 2,
    y = pin.y + pin.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 55, y - 10, { steps: 12 })
  await page.mouse.up()
  await field('Channel').selectOption('149')
  await edit('Radius (m)', '9.5')
  await edit('Client target', '40')
  await click('Cable route')
  await field('Cable run').selectOption('closet-east')
  await edit('Patch leads, both ends (m)', '5')
  await page.locator('[data-marker]').first().click()
  await svg.click({ position: { x: loc.width * 0.45, y: loc.height * 0.37 } })
  await click('Apply length to cable')
  await click('Save floor plan')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  const plan = await get(),
    f = plan.sites[0].floor
  assert.equal(f.walls.length, 4)
  assert.equal(f.samples.length, 3)
  assert.equal(f.paths[0].points.length, 2)
  assert.equal(f.paths[0].points[0].via, f.marks[0].id)
  assert.equal(f.marks[0].name, 'North panel')
  assert.equal(plan.nodes.at(-1).plan.radius, '9.5')
  assert.ok(f.pins.find((k) => k.id === 'east').x > 0.62)
  assert.equal(plan.nodes.at(-1).plan.channel, '149')
  assert.notEqual(plan.edges.at(-1).length, 24)
  await page.reload()
  await page.waitForTimeout(240)
  assert.deepEqual(await get(), plan)
  await click('Trace path')
  await field('Source').selectOption('gw')
  await field('Destination').selectOption('east')
  await edit('Trace VLAN', '20')
  await check('VLAN 20 missing')
  await page.locator('g[data-id="gw-closet"]').click()
  await page.getByLabel('Allowed VLANs', { exact: true }).last().fill('1,20')
  await page.getByLabel('Allowed VLANs', { exact: true }).last().press('Enter')
  assert.ok(!review(await get()).some((c) => c.title === 'Asymmetric allowed VLANs'))
  await page.getByLabel('MACsec', { exact: true }).first().selectOption('GCM-AES-128')
  await check('MACsec peers disagree')
  console.log(
    'PASS · Floor drag, radio edit, wall, survey, routed length, saved floor, VLAN trace and MACsec mismatch',
  )
  await tools('Troubleshoot')
  await click('EVPN')
  await check('Duplicate flooded frames')
  await field('Symptom').selectOption('4')
  await check('Console server only')
  await click('Close')
  await tools('Compatibility database')
  await field('Search compatibility').fill('Opengear')
  assert.equal(await page.locator('.rule-list > div').count(), 3)
  await click('Close')
  await tools('Wi-Fi design rules')
  await click('Open floor plan')
  await click('Add access point')
  await click('Save floor plan')
  assert.equal((await get()).nodes.length, 5)
  await tools('Compatibility database')
  await click('Open example')
  assert.equal((await get()).name, 'Office & Branch')
  await page.setViewportSize({ width: 393, height: 850 })
  await tools('Floor plan')
  await field('Width (m)').waitFor()
  await click('Close')
  assert.deepEqual(errors, [])
  console.log(
    'PASS · Diagnostic branches, database search, radio guide, floor AP creation and mobile tools',
  )
} catch (e) {
  await page.screenshot({ path: resolve(tmpdir(), 'netform-plan-failure.png') })
  throw e
} finally {
  await browser.close()
}
