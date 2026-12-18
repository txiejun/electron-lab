/**
 * 管理后台任务的启动、进度、取消和异常退出。
 */
import { utilityProcess } from 'electron'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type { Task } from '../../shared/contracts'
export function tasks(emit: (state: Task) => void) {
  let state: Task = { status: 'idle', progress: 0, id: '' },
    child: Electron.UtilityProcess | undefined
  function set(next: Task) {
    state = next
    emit(state)
  }
  function stop(status: Task['status']) {
    const current = child
    // 先解除关联，避免主动结束触发的退出事件被误判为异常。
    child = undefined
    current?.kill()
    set({ ...state, status })
  }
  return {
    state: () => state,
    start(fail = false) {
      if (child) return state.id
      const id = randomUUID()
      const worker = utilityProcess.fork(join(import.meta.dirname, 'worker.js'))
      child = worker
      set({ id, status: 'running', progress: 0 })
      worker.on('message', (progress: number) => {
        if (worker !== child) return
        set({ ...state, progress })
        if (progress === 100) stop('done')
      })
      worker.once('exit', () => {
        if (worker === child) {
          child = undefined
          set({ ...state, status: 'error' })
        }
      })
      worker.postMessage({ fail })
      return id
    },
    cancel(id = state.id) {
      if (child && id === state.id) stop('cancelled')
    }
  }
}
