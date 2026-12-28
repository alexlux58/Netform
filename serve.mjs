import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
const port = Number(process.env.PORT || 4185)
export const server = createServer(async (req, res) => {
  if (!['/', '/Netform.html'].includes(req.url)) {
    res.writeHead(404)
    res.end()
    return
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(await readFile('Netform.html'))
}).listen(port, '127.0.0.1', () =>
  console.log('Netform on http://127.0.0.1:' + server.address().port + '/'),
)
