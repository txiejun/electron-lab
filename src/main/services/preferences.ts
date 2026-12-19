/**
 * 应用主题和全局快捷键，并向各窗口同步系统信息。
 */
import { app, nativeTheme, globalShortcut } from 'electron'
import type { Info, Settings } from '../../shared/contracts'
import type { AppState } from './store'
import type { AppLogger } from './logger'
import type { Emit } from '../windows'

export function createPreferences(
  env: string,
  state: AppState,
  emit: Emit,
  log: AppLogger,
  toggle: () => void
) {
  const key = 'CommandOrControl+Shift+H'
  function info(): Info {
    return {
      electron: process.versions.electron!,
      node: process.versions.node,
      chrome: process.versions.chrome!,
      arch: process.arch,
      platform: process.platform,
      version: app.getVersion(),
      env,
      dark: nativeTheme.shouldUseDarkColors,
      settings: state.prefs,
      shortcut: globalShortcut.isRegistered(key)
    }
  }
  function apply() {
    nativeTheme.themeSource = state.prefs.theme
    if (state.prefs.shortcut && !globalShortcut.isRegistered(key)) {
      try {
        if (!globalShortcut.register(key, toggle)) log.write('快捷键冲突', 'warn')
      } catch {
        log.write('快捷键不可用', 'warn')
      }
    } else if (!state.prefs.shortcut) globalShortcut.unregister(key)
    emit('system:changed', info())
    return info()
  }
  nativeTheme.on('updated', () => emit('system:changed', info()))
  return {
    info,
    apply,
    save(value: Settings) {
      state.store.set('settings', value)
      state.prefs = value
      return apply()
    }
  }
}
