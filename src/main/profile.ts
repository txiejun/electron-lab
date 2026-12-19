/**
 * 设置应用身份、用户目录和渲染页面入口。
 */
import { app } from 'electron'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export function configureProfile() {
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
  const entry =
    !app.isPackaged && process.env.ELECTRON_RENDERER_URL
      ? new URL(process.env.ELECTRON_RENDERER_URL).href
      : 'app://desktop/'
  return { name, env, entry }
}
