/**
 * 初始化应用，连接共享状态、桌面服务和应用生命周期。
 */
import {
  app,
  type BrowserWindow,
  globalShortcut,
  clipboard,
  shell,
  nativeTheme,
  protocol,
  powerMonitor
} from 'electron'
import Store from 'electron-store'
import updater from 'electron-updater'
import { copyFileSync, existsSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { registerProtocol } from './protocol'
import { registerIpc } from './ipc'
import { createTray } from './tray'
import { windowFactory } from './windows'
import { tasks } from './services/task'
import { updates } from './services/updater'
import { logger } from './services/logger'
import { readFileDialog } from './services/system'
import { settings, trusted, type Exit } from './services/policy'
import type { Events, Info, Settings } from '../shared/contracts'

const meta = JSON.parse(readFileSync(join(app.getAppPath(), 'package.json'), 'utf8'))
const env: string = app.isPackaged ? meta.channel : 'dev'
const name: string = app.isPackaged
  ? meta.productName
  : process.env.ELECTRON_TEST
    ? 'Electron Lab E2E'
    : 'Electron Lab Dev'
app.setName(name)
// 更名后优先沿用已有配置目录，保留用户设置和单实例锁。
const dataRoot = app.getPath('appData')
const legacy = join(
  dataRoot,
  name.replace('Electron Lab', 'ElectronHello').replace(/ (Beta|Test)$/, '$1')
)
const profile = join(dataRoot, name)
app.setPath('userData', !existsSync(profile) && existsSync(legacy) ? legacy : profile)
app.setPath('sessionData', app.getPath('userData'))
app.setAppUserModelId(meta.applicationId || 'com.example.electronhello.dev')
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }
])
const entry =
  !app.isPackaged && process.env.ELECTRON_RENDERER_URL
    ? new URL(process.env.ELECTRON_RENDERER_URL).href
    : 'app://desktop/'
if (!app.requestSingleInstanceLock()) app.quit()
else
  app
    .whenReady()
    .then(start)
    .catch((e) => {
      console.error(e)
      app.exit(1)
    })

function start() {
  registerProtocol()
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
  let prefs: Settings = saved.success ? saved.data : defaults
  let count = Number.isSafeInteger(store.get('counter')) ? store.get('counter') : 0
  let exit: Exit = 'running'
  const windows = new Set<BrowserWindow>()
  function emit<K extends keyof Events>(key: K, value: Events[K]) {
    for (const w of windows)
      if (
        !w.isDestroyed() &&
        !w.webContents.isDestroyed() &&
        w.webContents.getURL() &&
        trusted(w.webContents.getURL(), entry)
      )
        w.webContents.send(key, value)
  }
  const log = logger((line) => emit('log', line))
  log.write(
    previous && previous !== app.getVersion()
      ? `版本变更 ${previous} → ${app.getVersion()}`
      : '启动 ' + app.getVersion()
  )
  store.set('version', app.getVersion())
  process.on('unhandledRejection', () => log.write('未处理的异步异常', 'error'))
  process.on('uncaughtExceptionMonitor', () => log.write('未捕获的异常', 'error'))
  const task = tasks((t) => {
    emit('task:changed', t)
    if (t.status !== 'running' || !t.progress) log.write('任务 ' + t.status)
  })
  let lastUpdate = ''
  const update = updates(
    updater.autoUpdater,
    env,
    (u) => {
      emit('update:changed', u)
      if (u.status !== lastUpdate) {
        lastUpdate = u.status
        log.write('更新 ' + u.status, u.status === 'error' ? 'error' : 'info')
      }
    },
    (on) => {
      exit = on ? 'installing-update' : 'running'
    }
  )
  function show() {
    if (main.isDestroyed()) return
    if (main.isMinimized()) main.restore()
    main.show()
    main.focus()
  }
  function toggle() {
    if (main.isVisible() && !main.isMinimized()) main.hide()
    else show()
  }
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
      settings: prefs,
      shortcut: globalShortcut.isRegistered(key)
    }
  }
  function apply() {
    nativeTheme.themeSource = prefs.theme
    if (prefs.shortcut && !globalShortcut.isRegistered(key)) {
      try {
        if (!globalShortcut.register(key, toggle)) log.write('快捷键冲突', 'warn')
      } catch {
        log.write('快捷键不可用', 'warn')
      }
    } else if (!prefs.shortcut) globalShortcut.unregister(key)
    emit('system:changed', info())
    return info()
  }
  nativeTheme.on('updated', () => emit('system:changed', info()))
  const shutdown = () => {
    exit = 'system-shutdown'
  }
  const create = windowFactory({
    entry,
    windows,
    log,
    loadBounds: () => store.get('bounds'),
    saveBounds: (bounds) => store.set('bounds', bounds),
    exitState: () => exit,
    closeToTray: () => prefs.tray,
    shutdown,
    quit
  })
  function quit() {
    exit = 'quitting'
    app.quit()
  }
  function change(delta: number) {
    const next = delta === 0 ? 0 : count + delta
    // 写入成功后再更新托盘和其他窗口，避免显示未保存的计数。
    store.set('counter', next)
    count = next
    tray.refresh(count)
    emit('counter:changed', count)
    log.write('Main → Renderer   counter:changed')
    return count
  }
  registerIpc(
    { entry, name, windows, log, show },
    {
      'system:info': info,
      'system:file': readFileDialog,
      'system:copy': (text) => clipboard.writeText(text),
      'system:paste': async () => (await clipboard.readText()).slice(0, 4096),
      'system:logs': async () => {
        if (await shell.openPath(dirname(log.file()))) throw Error()
      },
      'system:site': () => shell.openExternal('https://www.electronjs.org/'),
      'settings:set': (value) => {
        store.set('settings', value)
        prefs = value
        return apply()
      },
      'counter:get': () => count,
      'counter:increment': () => change(1),
      'counter:decrement': () => change(-1),
      'counter:reset': () => change(0),
      'window:new': () => {
        create()
      },
      'window:hide': () => main.hide(),
      'logs:list': () => [...log.lines],
      'ipc:echo': (s) => s,
      'task:start': task.start,
      'task:cancel': task.cancel,
      'task:state': task.state,
      'update:check': update.check,
      'update:download': update.download,
      'update:install': update.install,
      'update:cancel': update.cancel,
      'update:state': update.state
    }
  )
  const tray = createTray(name, {
    show,
    hide: () => main.hide(),
    toggle,
    change,
    checkUpdates: () => {
      show()
      main.webContents.send('navigate', 'update')
      void update.check()
    },
    quit
  })
  tray.refresh(count)
  apply()
  const main = create(true)
  app.on('activate', show)
  app.on('second-instance', show)
  app.on('before-quit', () => {
    if (exit === 'running') exit = 'quitting'
  })
  if (process.platform !== 'win32') powerMonitor.on('shutdown', shutdown)
  const check = () => {
    if (['idle', 'latest', 'error'].includes(update.state().status)) void update.check()
  }
  let timer: NodeJS.Timeout, interval: NodeJS.Timeout
  main.webContents.once('did-finish-load', () => {
    if (app.isPackaged) {
      timer = setTimeout(check, 10000)
      interval = setInterval(check, 21600000)
    }
  })
  app.on('will-quit', () => {
    clearTimeout(timer)
    clearInterval(interval)
    globalShortcut.unregisterAll()
    task.cancel()
    tray.destroy()
    log.write('退出 ' + exit)
  })
}
