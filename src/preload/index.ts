/**
 * 通过上下文桥向页面暴露限定的桌面操作和事件订阅。
 */
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { Requests, Events, Reply } from '../shared/contracts'
function call<K extends keyof Requests>(channel: K) {
  return async (...args: Parameters<Requests[K]>) => {
    const reply: Reply<ReturnType<Requests[K]>> = await ipcRenderer.invoke(channel, ...args)
    if (!reply.ok) throw new Error(reply.code + ' · ' + reply.message)
    return reply.value
  }
}
function on<K extends keyof Events>(channel: K) {
  return (cb: (value: Events[K]) => void) => {
    // 只向页面传递业务数据，不暴露 Electron 事件对象。
    const listener = (_: IpcRendererEvent, value: Events[K]) => cb(value)
    ipcRenderer.on(channel, listener)
    return () => {
      ipcRenderer.removeListener(channel, listener)
    }
  }
}
const desktop = {
  system: {
    getInfo: call('system:info'),
    showNotification: async (text: string) => {
      ipcRenderer.send('system:notify', text)
    },
    openTextFile: call('system:file'),
    copyText: call('system:copy'),
    readText: call('system:paste'),
    openSite: call('system:site'),
    save: call('settings:set'),
    onChange: on('system:changed')
  },
  counter: {
    get: call('counter:get'),
    increment: call('counter:increment'),
    decrement: call('counter:decrement'),
    reset: call('counter:reset'),
    onChange: on('counter:changed')
  },
  window: {
    hide: call('window:hide'),
    openNew: call('window:new'),
    onNavigate: on('navigate'),
    onWarning: on('warning')
  },
  task: {
    start: call('task:start'),
    cancel: call('task:cancel'),
    getState: call('task:state'),
    onProgress: on('task:changed')
  },
  updater: {
    getState: call('update:state'),
    check: call('update:check'),
    download: call('update:download'),
    cancel: call('update:cancel'),
    install: call('update:install'),
    onStatus: on('update:changed')
  },
  logs: { list: call('logs:list'), open: call('system:logs'), onLine: on('log') },
  echo: call('ipc:echo')
}
contextBridge.exposeInMainWorld('desktop', desktop)
export type DesktopAPI = typeof desktop
