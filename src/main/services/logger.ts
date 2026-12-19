/**
 * 记录主进程日志，轮转文件并推送最近的记录。
 */
import { app } from 'electron'
import type { Emit } from '../windows'
import log from 'electron-log/main'
import { existsSync, renameSync, rmSync } from 'node:fs'
import type { RecordLine } from '../../shared/contracts'
export function logger(emit: (line: RecordLine) => void) {
  const lines: RecordLine[] = []
  log.transports.ipc.level = false
  log.transports.file.maxSize = 5 * 1024 * 1024
  log.transports.file.archiveLogFn = (file) => {
    const path = file.path
    rmSync(path + '.4', { force: true })
    for (let i = 3; i >= 0; i--) {
      const src = i ? path + '.' + i : path
      if (existsSync(src)) renameSync(src, path + '.' + (i + 1))
    }
  }
  const write = (text: string, level: RecordLine['level'] = 'info') => {
    const line = { time: new Date().toLocaleTimeString('zh-CN', { hour12: false }), level, text }
    log[level](text)
    lines.push(line)
    if (lines.length > 250) lines.shift()
    emit(line)
  }
  return { lines, write, file: () => log.transports.file.getFile().path }
}

export type AppLogger = ReturnType<typeof logger>

export function startLogging(emit: Emit, previous: string | undefined) {
  const log = logger((line) => emit('log', line))
  log.write(
    previous && previous !== app.getVersion()
      ? `版本变更 ${previous} → ${app.getVersion()}`
      : '启动 ' + app.getVersion()
  )
  process.on('unhandledRejection', () => log.write('未处理的异步异常', 'error'))
  process.on('uncaughtExceptionMonitor', () => log.write('未捕获的异常', 'error'))
  return log
}
