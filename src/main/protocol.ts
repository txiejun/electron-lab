/**
 * 提供应用内静态资源，并限制页面权限和可加载的内容。
 */
import { protocol, session } from 'electron'
import { readFile } from 'node:fs/promises'
import { join, extname } from 'node:path'
import { randomBytes } from 'node:crypto'
import { resource } from './services/policy'

// 协议特权必须在 ready 前声明，实际请求处理器在 ready 后安装。
export function declareScheme() {
  protocol.registerSchemesAsPrivileged([
    { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }
  ])
}

export function registerProtocol() {
  protocol.handle('app', async (req) => {
    const path = resource(req.url)
    if (!path) return new Response(null, { status: 403 })
    // 同一响应的 CSP 和页面共用随机值，供组件库注入样式。
    const nonce = randomBytes(20).toString('base64')
    const mime: Record<string, string> = {
      '.js': 'text/javascript',
      '.css': 'text/css',
      '.html': 'text/html',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.woff2': 'font/woff2'
    }
    const csp = `default-src 'self'; script-src 'self'; style-src 'self' 'nonce-${nonce}'; style-src-attr 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-src 'none'; base-uri 'none'; frame-ancestors 'none'`
    try {
      const data = await readFile(join(import.meta.dirname, '../renderer', path))
      return new Response(
        path === 'index.html' ? data.toString().replace('CSP_NONCE', nonce) : new Uint8Array(data),
        { headers: { 'Content-Type': mime[extname(path)], 'Content-Security-Policy': csp } }
      )
    } catch {
      return new Response(null, { status: 404 })
    }
  })
  session.defaultSession.setPermissionRequestHandler((_wc, _p, cb) => cb(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
}
