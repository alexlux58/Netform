import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { writeFile, readFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { validate } from '../src/model.mjs'
import { review } from '../src/engine.mjs'
import { demoConfigs, vpnDemo } from '../src/import-demo.mjs'
const browser = await chromium.launch({ channel: process.env.NETFORM_BROWSER || 'chrome' })
const page = await browser.newPage({
  viewport: { width: 1440, height: 940 },
  offline: true,
  acceptDownloads: true,
})
const failures = []
page.on('pageerror', (e) => {
  failures.push(e.message)
  console.error(e.message)
})
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) failures.push('Network request')
})
page.setDefaultTimeout(3500)
const click = (label) =>
  page
    .getByRole('button', { name: label, exact: typeof label === 'string' })
    .first()
    .click()
const text = (label) => page.getByText(label, { exact: false }).first().waitFor()
const field = (label) => page.getByLabel(label, { exact: true }).first()
const read = async () =>
  validate(await page.evaluate(() => JSON.parse(localStorage.getItem('netform.design.v1'))))
const shot = async (name) => {
  await page.mouse.move(1, 1)
  await page.waitForTimeout(280)
  await page.screenshot({ path: resolve('examples/' + name + '.png') })
}
const importFiles = async (list) => {
  const picker = page.waitForEvent('filechooser')
  await click(/Choose files/)
  await (
    await picker
  ).setFiles(list.map(([name, data]) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(data) })))
}
const edit = async (label, value) => {
  const f = field(label)
  await f.fill(value)
  await f.press('Enter')
}
try {
  await mkdir('examples/configs', { recursive: true })
  await writeFile('examples/Paired VPN.json', vpnDemo + '\n')
  for (const [key, str] of demoConfigs) await writeFile('examples/configs/' + key, str)
  await page.goto(pathToFileURL(resolve('Netform.html')).href)
  await text('Design review')
  const before = await read()
  await click('Import configurations')
  await shot('Import configs')
  await click(/Try a sample import/)
  await text('4 devices · 4 connections')
  await click(/^Connections/)
  await shot('Connection preview')
  const first = page.locator('.import-link input').first()
  await first.uncheck()
  await text('4 devices · 3 connections')
  await first.check()
  await click(/^Review \d/)
  await text('BGP remote AS mismatch')
  await shot('Import findings')
  assert.deepEqual(await read(), before)
  const download = page.waitForEvent('download')
  await click('Download import review')
  const report = await readFile(await (await download).path(), 'utf8')
  assert.match(report, /Native VLAN mismatch/)
  await writeFile('examples/Imported - Review.txt', report)
  await click('Build topology')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  const p = await read()
  assert.equal(p.nodes.length, 4)
  assert.equal(p.edges.length, 4)
  await writeFile('examples/Imported.json', JSON.stringify(p, null, 2))
  await page.locator('.toast.visible').waitFor({ state: 'detached' })
  await shot('Imported topology')
  await page.locator('g.wire[data-id="wire0"] text').click()
  await text('Import evidence')
  await field('Cable standard').selectOption('om3')
  await field('Link speed').selectOption('10')
  await field('Length (m)').fill('321')
  await click('Apply cable details')
  await text('Cable length exceeded')
  await edit('Length (m)', '20')
  const vids = page.getByLabel('Native VLAN', { exact: true })
  await vids.last().fill('10')
  await vids.last().press('Enter')
  assert.ok(!review(await read()).some((c) => c.title === 'Native VLAN mismatch'))
  await page.reload()
  await page.waitForTimeout(250)
  assert.equal((await read()).edges[0].length, 20)
  console.log('PASS · preview, evidence, review download, build, correction, cable checks and persistence')
  await click('Import configurations')
  await importFiles(demoConfigs.map(([k, t]) => ['private-' + k, t + '\n']))
  await text('4 devices · 4 connections')
  await click('Cancel')
  assert.equal((await read()).edges[0].length, 20)
  await click('Import configurations')
  await click(/Paste configuration/)
  await field('Configuration text').fill(
    'hostname west-1\nusername fake password shouldNeverPersist\ninterface Gi1\n ip address 10.44.0.1 255.255.255.252\n---\nhostname east-2\ninterface Gi1\n ip address 10.44.0.2 255.255.255.252',
  )
  await click('Analyze text')
  await text('2 devices · 1 connection')
  await field('Destination').selectOption('append')
  await click('Add to design')
  assert.equal((await read()).nodes.length, 6)
  assert.doesNotMatch(JSON.stringify(await read()), /shouldNeverPersist|private-/)
  await click('Undo (⌘Z)')
  assert.equal((await read()).nodes.length, 4)
  console.log('PASS · local files, cancel, paste blocks, append, secret exclusion and undo')
  await page.locator('g.wire[data-id="wire3"] text').click()
  await edit('core-west · remote AS', '64512')
  assert.ok(!review(await read()).some((c) => c.title === 'BGP remote AS mismatch'))
  assert.equal((await read()).nodes[0].source.peers[0].asn, '64513')
  await click('Import configurations')
  const dataTransfer = await page.evaluateHandle(() => {
    const transfer = new DataTransfer()
    transfer.items.add(
      new File(
        [
          '<config version="11"><devices><entry name="localhost.localdomain"><deviceconfig><system><hostname>pa-west</hostname><password>neverSaveXML</password></system></deviceconfig><network><interface><ethernet><entry name="ethernet1/1"><layer3><ip><entry name="10.88.0.1/24"/></ip><mtu>1500</mtu></layer3></entry></ethernet></interface></network></entry></devices></config>',
        ],
        'scrubbed.xml',
        { type: 'application/xml' },
      ),
    )
    transfer.items.add(
      new File(['hostname east\ninterface Gi0\n ip address 10.88.0.2/24'], 'east.cfg', {
        type: 'text/plain',
      }),
    )
    return transfer
  })
  await page.locator('.importer').dispatchEvent('drop', { dataTransfer })
  await dataTransfer.dispose()
  await text('2 devices · 0 connections')
  await page.locator('.import-device summary').first().click()
  await field('Hardware profile').selectOption('pa')
  await field('Mapped version').selectOption({ index: 1 })
  await click(/^Connections/)
  await page.locator('.pairing summary').click()
  await click('Add pairing')
  await text('2 devices · 1 connection')
  await field('Site type').selectOption('pop')
  await click('Build topology')
  const paired = await read()
  assert.equal(paired.nodes[0].type, 'pa')
  assert.equal(paired.nodes[0].source.format, 'PAN-OS')
  assert.equal(paired.nodes[0].source.interfaces[0].address, '10.88.0.1/24')
  assert.equal(paired.edges[0].source.method, 'manual')
  assert.equal(paired.sites[0].plan.kind, 'pop')
  assert.doesNotMatch(JSON.stringify(paired), /neverSaveXML|scrubbed/)
  await click('Undo (⌘Z)')
  console.log('PASS · BGP correction, XML, drop, hardware mapping, manual pairing and PoP')
  await click('Import configurations')
  await click(/Try a uniFLOW VPN import/)
  await text('4 devices · 3 connections')
  await click(/^Review \d/)
  await text('IPsec mode mismatch')
  await click('Cancel')
  await page.setViewportSize({ width: 393, height: 850 })
  await click('Project menu')
  await click('Import configurations')
  await importFiles([['invalid.cfg', 'random garbage']])
  await text('No supported hostname')
  await click(/Try a sample import/)
  await text('4 devices · 4 connections')
  assert.equal(await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 1), true)
  await click('Build topology')
  await page.waitForTimeout(200)
  assert.equal((await read()).nodes.length, 4)
  assert.deepEqual(failures, [])
  console.log('PASS · invalid input recovery, phone viewport, no external requests or browser errors')
} catch (e) {
  await page.screenshot({ path: resolve(tmpdir(), 'netform-config-failure.png') })
  console.log(resolve(tmpdir(), 'netform-config-failure.png'))
  throw e
} finally {
  await browser.close()
}
