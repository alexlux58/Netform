import { build } from 'esbuild'
import { checkCatalog } from './catalog-check.mjs'
import { readFile, writeFile } from 'node:fs/promises'
checkCatalog()
const pkg = await build({
  entryPoints: ['src/App.jsx'],
  bundle: true,
  write: false,
  minify: true,
  format: 'iife',
  target: ['safari16', 'chrome110', 'firefox115'],
  legalComments: 'inline',
  define: { 'process.env.NODE_ENV': '"production"' },
})
const font = await readFile(
  'node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
  'base64',
)
const css = (await readFile('src/style.css', 'utf8')).replace('FONTDATA', font)
const licenses = await Promise.all(
  ['react', 'react-dom', 'scheduler', 'lucide-react', '@fontsource-variable/dm-sans'].map(
    async (name) => name + '\n' + (await readFile('node_modules/' + name + '/LICENSE', 'utf8')),
  ),
)
const page =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#6a49e9"><title>Netform — Network Designer</title><link rel="icon" href="data:,"><style>' +
  css +
  '</style></head><body><div id="app"></div><script>' +
  pkg.outputFiles[0].text.replace(/<\/script/gi, '<\\/script') +
  '</script><!--\n' +
  licenses.join('\n').replaceAll('--', '- -') +
  '\n--></body></html>'
await writeFile('Netform.html', page)
console.log('Built Netform.html · ' + Math.ceil(Buffer.byteLength(page) / 1024) + ' KiB')
