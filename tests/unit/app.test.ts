import { it, expect, describe, vi } from 'vitest'
import { EventEmitter } from 'node:events'
import { schemas, resource, trusted, shouldHide } from '../../src/main/services/policy'
import { updates } from '../../src/main/services/updater'
import { releaseConfig, channelFor } from '../../config/release'
import { sha, validate, verify } from '../../scripts/manifest'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import type { AppUpdater } from 'electron-updater'
import type { Update } from '../../src/shared/contracts'
describe('桌面安全边界', () => {
  it('限制本地协议路径', () => {
    expect(resource('app://desktop/assets/index-abc.js')).toBe('assets/index-abc.js')
    for (const path of [
      'file:///etc/passwd',
      'app://foo/index.html',
      'app://desktop/assets/%2e%2e%2fx.js',
      'app://desktop/out/main/index.js'
    ])
      expect(resource(path)).toBeNull()
    expect(trusted('app://desktop/', 'app://desktop/')).toBe(true)
    expect(trusted('app://other/', 'app://desktop/')).toBe(false)
  })
  it('严格校验参数', () => {
    expect(schemas['counter:get'].safeParse(['oops']).success).toBe(false)
    expect(schemas['system:copy'].safeParse(['a'.repeat(4097)]).success).toBe(false)
    expect(schemas['task:cancel'].safeParse(['abc']).success).toBe(false)
  })
  it('显式退出、升级和关机时不驻留', () => {
    expect(shouldHide('running', true)).toBe(true)
    for (const state of ['quitting', 'system-shutdown', 'installing-update'] as const)
      expect(shouldHide(state, true)).toBe(false)
    expect(shouldHide('running', false)).toBe(false)
  })
})
function fake(channel = 'stable') {
  const current: Update[] = []
  const flag = vi.fn()
  const client = Object.assign(new EventEmitter(), {
    checkForUpdates: vi
      .fn()
      .mockResolvedValue({ isUpdateAvailable: true, updateInfo: { version: '1.0.1' } }),
    downloadUpdate: vi.fn().mockResolvedValue([]),
    quitAndInstall: vi.fn()
  })
  const service = updates(client as unknown as AppUpdater, channel, (s) => current.push(s), flag)
  return { current, service, client, flag }
}
describe('更新', () => {
  it('GitHub 直发包只提示手动更新', async () => {
    const { client, service } = fake('github')
    await service.check()
    expect(service.state().status).toBe('disabled')
    expect(client.checkForUpdates).not.toHaveBeenCalled()
  })
  it('重复点击仅发起一次检查，下载后才能安装', async () => {
    const { client, service, flag } = fake()
    service.install()
    expect(client.quitAndInstall).not.toHaveBeenCalled()
    await Promise.all([service.check(), service.check()])
    expect(client.checkForUpdates).toHaveBeenCalledTimes(1)
    await service.download()
    expect(service.state().status).toBe('downloaded')
    service.install()
    expect(flag).toHaveBeenCalledWith(true)
    expect(client.quitAndInstall).toHaveBeenCalledOnce()
    client.emit('error', new Error())
    expect(flag).toHaveBeenLastCalledWith(false)
  })
  it('校验失败不安装并允许重试', async () => {
    const { client, service } = fake()
    await service.check()
    client.downloadUpdate.mockRejectedValueOnce(new Error('sha512'))
    await service.download()
    expect(service.state().status).toBe('error')
    service.install()
    expect(client.quitAndInstall).not.toHaveBeenCalled()
    await service.check()
    expect(service.state().status).toBe('available')
  })
  it('网络异常与无新版本', async () => {
    const { client, service } = fake()
    client.checkForUpdates.mockRejectedValueOnce(new Error('offline'))
    await service.check()
    expect(service.state().status).toBe('error')
    client.checkForUpdates.mockResolvedValueOnce({
      isUpdateAvailable: false,
      updateInfo: { version: '1.0.0' }
    })
    await service.check()
    expect(service.state().status).toBe('latest')
  })
})
describe('发布', () => {
  it('环境和架构隔离', () => {
    vi.stubEnv('UPDATE_BASE_URL', 'https://cdn.unit.test/app')
    vi.stubEnv('APP_ID', 'com.unit.hello')
    const stable = releaseConfig('mac-arm64', '1.0.0', true),
      beta = releaseConfig('mac-x64', '1.0.1-beta.1', true)
    expect(stable.appId).not.toBe(beta.appId)
    expect(beta.manifest).toBe('beta-mac.yml')
    expect(stable.url).toContain('/stable/mac-arm64/')
    expect(() => channelFor('1.0.0-rc')).toThrow()
    vi.stubEnv('APP_ID', 'com.example.hello')
    expect(() => releaseConfig('win-x64', '1.0.0', true)).toThrow()
    vi.unstubAllEnvs()
  })
  it('拒绝错误架构、损坏的安装包及缺失 blockmap', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hello-'))
    try {
      const url = 'ElectronLab-1.0.1-win-x64.exe',
        version = '1.0.1',
        content = Buffer.from('abc')
      const raw = Buffer.from(
        JSON.stringify({ version, files: [{ url, size: 3, sha512: sha(content) }] })
      )
      expect(() => validate(raw, version, 'mac-arm64')).toThrow()
      writeFileSync(join(dir, 'latest.yml'), raw)
      writeFileSync(join(dir, url), content)
      const check = () => verify(dir, 'latest.yml', version, 'win-x64')
      expect(check).toThrow()
      writeFileSync(join(dir, url + '.blockmap'), '1')
      expect(check).not.toThrow()
      writeFileSync(join(dir, url), 'bad')
      expect(check).toThrow()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
