import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { template } from '../src/model.mjs'
import { review } from '../src/engine.mjs'
import { inventory, report } from '../src/export.mjs'
const target = await mkdtemp(resolve(tmpdir(), 'netform-'))
console.log('Inspection screenshots in ' + target)
await mkdir('examples', { recursive: true })
const browser = await chromium.launch({ channel: process.env.NETFORM_BROWSER || 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, offline: true })
  page.on('console', (m) => console.log(m.text()))
  page.on('pageerror', (err) => console.error(err))
  await page.goto(pathToFileURL(resolve('Netform.html')).href)
  const shot = async (name) => {
    await page.waitForTimeout(260)
    await page.screenshot({ path: resolve(target, name + '.png') })
  }
  await shot('main')
  await page.screenshot({ path: 'examples/Office.png' })
  const office = template('office')
  await writeFile('examples/Office.json', JSON.stringify(office, null, 2))
  await writeFile('examples/Office - Inventory.csv', inventory(office))
  await writeFile(
    'examples/Office - Review.txt',
    report(office, review(office), { from: 'f', to: 'g', omit: '' }),
  )
  await page.getByRole('button', { name: 'Export' }).click()
  const downloadable = page.waitForEvent('download')
  await page.getByText('Diagram · SVG').click()
  const svg = await downloadable
  await svg.saveAs('examples/Office.svg')
  const diagramPage = await browser.newPage({ viewport: { width: 780, height: 640 }, offline: true })
  await diagramPage.goto(pathToFileURL(resolve('examples/Office.svg')).href)
  await diagramPage.screenshot({ path: resolve(target, 'diagram.png') })
  await diagramPage.close()
  await page.locator('.device[data-id="a"]').click()
  await page.getByText('Compare & swap').click()
  await page.getByLabel('Replacement', { exact: true }).selectOption('mx64')
  await shot('compare')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Back to design review', exact: true }).first().click()
  await page.reload()
  await page.setViewportSize({ width: 1280, height: 780 })
  await shot('small')
  await page.getByRole('button', { name: 'Trace path', exact: true }).click({ timeout: 4000 })
  await shot('trace')
  await page.getByRole('button', { name: 'Back to design review' }).click()
  await page.locator('.finding').last().click()
  await shot('vpn')
  await page.getByRole('button', { name: 'Back to design review', exact: true }).first().click()
  await page.setViewportSize({ width: 393, height: 852 })
  await shot('mobile')
} finally {
  await browser.close()
}
