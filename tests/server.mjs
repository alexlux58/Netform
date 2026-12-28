import { readFile } from 'node:fs/promises'
import { once } from 'node:events'
import assert from 'node:assert/strict'

process.env.PORT = '0'
const { server } = await import('../serve.mjs')
try {
  await once(server, 'listening')
  const address = server.address()
  assert.equal(address.address, '127.0.0.1')
  const root = 'http://127.0.0.1:' + address.port
  const file = await readFile('Netform.html', 'utf8')
  for (const pathname of ['/', '/Netform.html']) {
    const r = await fetch(root + pathname)
    assert.equal(r.status, 200)
    assert.equal(await r.text(), file)
  }
  assert.equal((await fetch(root + '/src/App.jsx')).status, 404)
  console.log('PASS · Loopback serves the standalone build and does not serve source files')
} finally {
  server.close()
}
