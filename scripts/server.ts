import { createServer } from 'node:http'
import { statSync, createReadStream } from 'node:fs'
import { join } from 'node:path'
const server = createServer((req, res) => {
  const path = new URL(req.url || '/', 'http://127.0.0.1').pathname
  const fail = (status: number) => {
    res.writeHead(status)
    res.end()
  }
  if (
    !/^\/test\/(win-x64|mac-x64|mac-arm64)\/[\w.-]+\.(exe|dmg|zip|blockmap|yml)$/.test(path) ||
    !['GET', 'HEAD'].includes(req.method || '')
  )
    return fail(404)
  const next = join('release-next', path)
  const file =
    process.argv.includes('--next') && statSync(next, { throwIfNoEntry: false })?.isFile()
      ? next
      : join('release', path)
  const size = statSync(file, { throwIfNoEntry: false })?.size
  if (!size) return fail(404)
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Accept-Ranges', 'bytes')
  let start = 0,
    end = size - 1
  if (req.headers.range) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range)
    if (!match) return fail(416)
    start = Number(match[1])
    if (match[2]) end = Math.min(end, Number(match[2]))
    if (start > end) return fail(416)
    res.statusCode = 206
    res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
  }
  res.setHeader('Content-Length', end - start + 1)
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  const stream = createReadStream(file, { start, end })
  stream.on('error', () => res.destroy())
  res.on('close', () => stream.destroy())
  stream.pipe(res)
})
server.listen(8787, '127.0.0.1', () => console.log('本地更新源 http://127.0.0.1:8787/test/'))
