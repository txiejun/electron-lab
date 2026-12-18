/**
 * 管理更新检查、下载、取消和安装状态。
 */
import type { Update } from '../../shared/contracts'
import type { AppUpdater } from 'electron-updater'
export function updates(
  client: AppUpdater,
  env: string,
  emit: (u: Update) => void,
  installing: (on: boolean) => void
) {
  let state: Update =
    env === 'dev'
      ? { status: 'disabled', message: '开发环境不连接更新源，请用测试安装包演练升级。' }
      : env === 'github'
        ? { status: 'disabled', message: '请从 GitHub Releases 下载新版本并手动安装。' }
        : { status: 'idle' }
  const set = (value: Update) => {
    state = value
    emit(value)
  }
  client.logger = null
  client.autoDownload = false
  client.autoInstallOnAppQuit = false
  client.allowPrerelease = env === 'beta'
  client.allowDowngrade = false
  let token: ReturnType<typeof cancellation> | undefined
  function cancellation(result: Awaited<ReturnType<AppUpdater['checkForUpdates']>>) {
    return result?.cancellationToken
  }
  let active: Promise<void> | undefined
  let aborted = false
  const error = () => {
    if (state.status === 'installing') installing(false)
    set(
      aborted
        ? { status: 'cancelled' }
        : { status: 'error', message: '更新失败，请检查网络、更新清单或签名，然后重试。' }
    )
  }
  client.on('error', error)
  client.on('download-progress', (p) => {
    if (state.status === 'downloading')
      set({
        ...state,
        percent: Math.round(p.percent),
        speed: p.bytesPerSecond,
        received: p.transferred,
        total: p.total
      })
  })
  function once(run: () => Promise<void>) {
    // 多个窗口同时操作时复用进行中的请求，避免重复检查或下载。
    if (active) return active
    aborted = false
    active = run()
      .catch(error)
      .finally(() => {
        active = undefined
      })
    return active
  }
  const check = () =>
    once(async () => {
      if (['disabled', 'downloaded', 'installing'].includes(state.status)) return
      set({ status: 'checking' })
      const result = await client.checkForUpdates()
      if (!result) throw Error()
      token = cancellation(result)
      const { version, releaseNotes } = result.updateInfo
      set(
        result.isUpdateAvailable
          ? {
              status: 'available',
              version,
              notes: typeof releaseNotes === 'string' ? releaseNotes.slice(0, 1500) : ''
            }
          : { status: 'latest' }
      )
    })
  const download = () =>
    once(async () => {
      if (state.status !== 'available') return
      set({ ...state, status: 'downloading', percent: 0 })
      await client.downloadUpdate(token)
      set(aborted ? { status: 'cancelled' } : { ...state, status: 'downloaded', percent: 100 })
    })
  function install() {
    if (state.status !== 'downloaded') return
    set({ ...state, status: 'installing' })
    installing(true)
    try {
      client.quitAndInstall(false, true)
    } catch {
      error()
    }
  }
  return {
    state: () => state,
    check,
    download,
    install,
    cancel() {
      if (state.status === 'downloading') {
        aborted = true
        token?.cancel()
      }
    }
  }
}
