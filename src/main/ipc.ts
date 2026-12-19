/**
 * 统一校验 IPC 来源和参数，将处理异常转换为可公开的错误信息。
 */
import { ipcMain, Notification, type BrowserWindow } from 'electron'
import { schemas, notify, trusted } from './services/policy'
import type { Requests } from '../shared/contracts'
import type { logger } from './services/logger'

export type Handlers = {
  [K in keyof Requests]: (
    ...args: Parameters<Requests[K]>
  ) => ReturnType<Requests[K]> | Promise<ReturnType<Requests[K]>>
}
interface IpcOptions {
  entry: string
  name: string
  windows: ReadonlySet<BrowserWindow>
  log: ReturnType<typeof logger>
  show: () => void
}
export function registerIpc({ entry, name, windows, log, show }: IpcOptions, handlers: Handlers) {
  function allowed(e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) {
    const frame = e.senderFrame
    return (
      !!frame &&
      frame === e.sender.mainFrame &&
      [...windows].some((w) => w.webContents === e.sender) &&
      trusted(frame.url, entry)
    )
  }
  for (const channel of Object.keys(handlers) as (keyof Requests)[]) {
    ipcMain.removeHandler(channel)
    ipcMain.handle(channel, async (e, ...args) => {
      if (!allowed(e) || !schemas[channel].safeParse(args).success) {
        log.write('拒绝请求 ' + channel, 'warn')
        return { ok: false, code: 'INVALID', message: '请求来源或参数无效' }
      }
      const start = performance.now()
      try {
        const value = await Reflect.apply(handlers[channel], null, args)
        if (channel !== 'logs:list')
          log.write(`Renderer → Main   ${channel}   ${Math.round(performance.now() - start)} ms`)
        return { ok: true, value }
      } catch {
        log.write('调用失败 ' + channel, 'error')
        return {
          ok: false,
          code: 'FAILED',
          message:
            channel === 'system:file'
              ? '请选取 2 MiB 以内的 UTF-8 文本文件'
              : '操作失败，请检查系统权限或运行日志'
        }
      }
    })
  }
  const mac = process.platform === 'darwin'
  ipcMain.on('system:notify', (event, text) => {
    if (!allowed(event)) return
    const warn = (message: string) => {
      log.write('system:notify · ' + message, 'warn')
      // 系统可能延迟报告失败，回复前重新确认页面身份。
      if (!event.sender.isDestroyed() && allowed(event)) event.reply('warning', message)
    }
    const body = notify.safeParse(text)
    if (!body.success) return warn('通知内容应为 1 至 240 个字符')
    if (!Notification.isSupported()) return warn('系统不支持通知')
    const failed = () =>
      warn(
        mac
          ? '通知发送失败，请在「系统设置 → 通知」中允许 ' + name + ' 发送通知'
          : '通知发送失败，请检查系统通知权限'
      )
    try {
      const n = new Notification({ title: 'Electron Lab', body: body.data })
      n.once('click', show)
      n.once('failed', failed)
      n.once('show', () => log.write('system:notify · 系统已接收通知'))
      n.show()
      log.write('Renderer → Main   system:notify')
    } catch {
      failed()
    }
  })
}
