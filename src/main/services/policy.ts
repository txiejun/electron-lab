/**
 * 定义 IPC 参数、可信页面、资源路径和窗口关闭规则。
 */
import { z } from 'zod'
import type { Requests } from '../../shared/contracts'
export const settings = z.strictObject({
  theme: z.enum(['light', 'dark', 'system']),
  tray: z.boolean(),
  compact: z.boolean(),
  shortcut: z.boolean()
})
const none = z.tuple([])
const text = z.tuple([z.string().max(4096)])
export const notify = z.string().trim().min(1).max(240)
export const schemas: Record<keyof Requests, z.ZodType> = {
  'system:info': none,
  'system:file': none,
  'system:copy': text,
  'system:paste': none,
  'system:site': none,
  'system:logs': none,
  'counter:get': none,
  'counter:increment': none,
  'counter:decrement': none,
  'counter:reset': none,
  'window:hide': none,
  'window:new': none,
  'logs:list': none,
  'ipc:echo': text,
  'task:start': z.union([none, z.tuple([z.boolean()])]),
  'task:cancel': z.tuple([z.uuid()]),
  'task:state': none,
  'update:check': none,
  'update:download': none,
  'update:install': none,
  'update:cancel': none,
  'update:state': none,
  'settings:set': z.tuple([settings])
}
export type Exit = 'running' | 'quitting' | 'installing-update' | 'system-shutdown'
export const shouldHide = (state: Exit, tray: boolean) => state === 'running' && tray
export function resource(url: string) {
  const parsed = new URL(url)
  const name = parsed.pathname === '/' ? 'index.html' : parsed.pathname.slice(1)
  if (
    parsed.protocol !== 'app:' ||
    parsed.host !== 'desktop' ||
    !/^(index\.html|assets\/[\w.-]+\.(js|css|svg|png|woff2))$/.test(name)
  )
    return null
  return name
}
export function trusted(url: string, entry: string) {
  const u = new URL(url),
    e = new URL(entry)
  return u.protocol === e.protocol && u.host === e.host && u.pathname === e.pathname
}
