/**
 * 创建系统托盘，按最新计数刷新菜单，并将操作交给主进程处理。
 */
import { app, Menu, Tray, nativeImage } from 'electron'
import { join } from 'node:path'

interface TrayActions {
  show: () => void
  hide: () => void
  toggle: () => void
  change: (delta: number) => void
  checkUpdates: () => void
  quit: () => void
}

export function createTray(name: string, actions: TrayActions) {
  const { show, hide, toggle, change, checkUpdates, quit } = actions
  const mac = process.platform === 'darwin'
  const icon = nativeImage.createFromPath(
    join(
      app.isPackaged ? process.resourcesPath : app.getAppPath() + '/resources',
      'tray',
      mac ? 'trayTemplate.png' : 'tray.png'
    )
  )
  if (mac) icon.setTemplateImage(true)
  const tray = new Tray(icon)
  tray.setToolTip(name)
  if (!mac) tray.on('click', toggle)
  function refresh(count: number) {
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: '显示主窗口', click: show },
        { label: '隐藏主窗口', click: hide },
        { type: 'separator' },
        { label: '当前计数  ' + count, enabled: false },
        { label: '计数 +1', click: () => change(1) },
        { label: '重置计数', click: () => change(0) },
        { type: 'separator' },
        {
          label: '检查更新',
          click: checkUpdates
        },
        { label: '关于应用', click: () => app.showAboutPanel() },
        { label: '退出应用', click: quit }
      ])
    )
  }
  return { refresh, destroy: () => tray.destroy() }
}
