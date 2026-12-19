/**
 * 打开本地配置，备份升级前的数据并恢复有效的偏好设置和计数。
 */
import { app } from 'electron'
import Store from 'electron-store'
import { copyFileSync } from 'node:fs'
import { settings } from './policy'
import type { Settings } from '../../shared/contracts'

export function restoreState() {
  const store = new Store<{
    counter: number
    settings: Settings
    bounds: Electron.Rectangle
    version: string
  }>()
  const previous = store.get('version')
  // 先备份旧版本配置，再写入新版本号。
  if (previous && previous !== app.getVersion()) copyFileSync(store.path, store.path + '.previous')
  const defaults: Settings = { theme: 'system', tray: true, compact: false, shortcut: true }
  const saved = settings.safeParse({ ...defaults, ...store.get('settings') })
  const prefs: Settings = saved.success ? saved.data : defaults
  const count = Number.isSafeInteger(store.get('counter')) ? store.get('counter') : 0
  return { store, previous, prefs, count }
}

export type AppState = ReturnType<typeof restoreState>
