/**
 * 统一处理托盘与 IPC 的计数操作，保存后同步到所有窗口。
 */
import type { AppState } from './store'
import type { AppLogger } from './logger'
import type { Emit } from '../windows'

export function createCounter(
  state: AppState,
  emit: Emit,
  log: AppLogger,
  refresh: (count: number) => void
) {
  function change(delta: number) {
    const next = delta === 0 ? 0 : state.count + delta
    // 写入成功后再更新托盘和其他窗口，避免显示未保存的计数。
    state.store.set('counter', next)
    state.count = next
    refresh(next)
    emit('counter:changed', next)
    log.write('Main → Renderer   counter:changed')
    return next
  }
  return { get: () => state.count, change }
}
