import { chromium } from 'playwright'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { validate, template } from '../src/model.mjs'
import { generate } from '../src/generate.mjs'
const browser = await chromium.launch({ channel: process.env.NETFORM_BROWSER || 'chrome' })
const context = await browser.newContext({
  offline: true,
  acceptDownloads: true,
  viewport: { width: 1440, height: 940 },
})
const page = await context.newPage()
const problems = []
page.on('pageerror', (e) => problems.push(e.message))
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) problems.push('External request')
})
page.setDefaultTimeout(4000)
const btn = (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).first()
const click = (name) => btn(name).click()
const field = (name) => page.getByLabel(name, { exact: true }).first()
const open = async () => {
  await click('Export')
  await click('Device configurations')
}
const read = async () =>
  validate(await page.evaluate(() => JSON.parse(localStorage.getItem('netform.design.v1'))))
const download = async (name) => {
  const pending = page.waitForEvent('download')
  await click(name)
  const d = await pending
  return { path: await d.path(), file: d.suggestedFilename() }
}
async function shot(name) {
  await page.mouse.move(1, 1)
  await page.waitForTimeout(220)
  await page.screenshot({ path: 'examples/' + name + '.png' })
}
const text = (s) =>
  page.waitForFunction((s) => document.querySelector('dialog')?.innerText.includes(s), s, { timeout: 4500 })
const validLayout = async () =>
  assert.equal(await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 1), true)
const zipRead = (file, key) => execFileSync('unzip', ['-p', file, key], { encoding: 'utf8' })
try {
  await page.goto(pathToFileURL(resolve('Netform.html')).href)
  await click('Templates')
  await click(/Configuration Lab/)
  await open()
  await click('Preview access-01')
  await validLayout()
  await text('switchport trunk allowed vlan 10,20,30')
  assert.ok(
    await page
      .locator('.cg-source-line')
      .evaluateAll(
        (ls) => ls.length > 10 && ls[1].getBoundingClientRect().top > ls[0].getBoundingClientRect().top,
      ),
  )
  await shot('Device configurations')
  const lab = await read()
  assert.deepEqual(lab, validate(template('config')))
  const jobs = generate(lab)
  const current = await download('Download file')
  const cat = jobs.rows.find((r) => r.id === 'dist')
  assert.equal(current.file, cat.file)
  assert.equal(await readFile(current.path, 'utf8'), cat.body)
  const batch = await download('Download ZIP')
  execFileSync('unzip', ['-tq', batch.path])
  const manifest = JSON.parse(zipRead(batch.path, 'manifest.json'))
  assert.equal(manifest.devices.length, 6)
  for (const r of jobs.rows) assert.equal(zipRead(batch.path, r.file), r.body)
  assert.match(zipRead(batch.path, 'REVIEW.txt'), /No independent recovery path/)
  await writeFile('examples/Configuration Lab.zip', await readFile(batch.path))
  await writeFile('examples/Configuration Lab.json', JSON.stringify(lab, null, 2))
  console.log(
    'PASS · Downloaded single file, ZIP integrity, review, six matching lab files, desktop layout',
  )
  await click('Preview edge-west')
  await text('as=64512 local.role=ibgp')
  await click('Target OS')
  await text('/routing/bgp/instance add')
  await click('Changes')
  await text('Unique lines')
  await shot('Configuration changes')
  await click('Clear all')
  assert.ok(await btn('Download ZIP').isDisabled())
  await field('Include edge-west').check()
  const one = await download('Download ZIP')
  const selection = JSON.parse(zipRead(one.path, 'manifest.json'))
  assert.equal(selection.devices.length, 1)
  assert.equal(selection.devices[0].selected, '7.20')
  assert.equal((await read()).nodes[0].version, '7.18')
  assert.match(await readFile((await download('Review TXT')).path, 'utf8'), /7.20/)
  console.log('PASS · Release comparison, download subset, zero selection and no firmware mutation')
  await click('Current OS')
  await click('Preview access-01')
  await click('Settings')
  const edit = async (label, value) => {
    await field(label).fill(value)
    await field(label).press('Enter')
  }
  await shot('Configuration settings')
  await edit('Configuration hostname', 'campus-a')
  await edit('Interface VLAN', '20')
  await edit('VLAN IPv4 / prefix', '10.20.20.8/24')
  await click('Preview')
  await text('hostname campus-a')
  await text('ip address 10.20.20.8 255.255.255.0')
  await click('Close')
  await page.reload()
  await page.locator('.device[data-id="dist"]').click()
  await click('Generate configuration')
  await text('hostname campus-a')
  await click('Close')
  await click('Templates')
  await click(/Office & Branch/)
  await open()
  await click('Preview Catalyst 9200L')
  await click('Settings')
  await click(/Accept 3 proposed/)
  assert.ok((await read()).edges.some((e) => e.ports?.some((x) => x.name === 'GigabitEthernet1/0/1')))
  await click('Close')
  await click('Undo (⌘Z)')
  assert.ok(!(await read()).edges.some((e) => e.ports?.some((x) => x.name === 'GigabitEthernet1/0/1')))
  console.log('PASS · Persistent settings, device shortcut, proposed interface assignment and undo')
  await page.setViewportSize({ width: 393, height: 850 })
  await open()
  await validLayout()
  await click('Preview Meraki MX85')
  await text('updateDevice')
  await click('Review')
  await text('IPsec mode mismatch')
  await validLayout()
  await click('Settings')
  await field('Current release').selectOption('15.44')
  await click('Preview')
  await text('Configuration withheld')
  assert.equal(await btn('Download file').count(), 0)
  await validLayout()
  await click('Preview Check Point 6200')
  await text('set hostname')
  await validLayout()
  assert.deepEqual(problems, [])
  console.log(
    'PASS · Mobile layout, Meraki firmware hold, Gaia preview, no external requests or page errors',
  )
} catch (e) {
  const path = resolve(tmpdir(), 'netform-generation-failure.png')
  await page.screenshot({ path })
  console.log(path, problems)
  throw e
} finally {
  await browser.close()
}
