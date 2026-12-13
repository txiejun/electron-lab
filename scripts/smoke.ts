import { fileURLToPath } from 'node:url'
// Only launch the local Test build. The production channel must never run test UI automation.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { dirname, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import { createServer } from 'node:net'
const target = (process.platform === 'darwin' ? 'mac' : 'win') + '-' + process.arch
const root = resolve('release/test', target)
const exe =
  process.platform === 'darwin'
    ? resolve(
        root,
        process.arch === 'arm64' ? 'mac-arm64' : 'mac',
        'ElectronHelloTest.app/Contents/MacOS/ElectronHelloTest'
      )
    : resolve(root, 'win-unpacked/ElectronHelloTest.exe')
if (!existsSync(exe)) throw Error('请先构建测试包 ' + target)
const next = process.argv.includes('--next')
const resources = resolve(dirname(exe), process.platform === 'darwin' ? '../Resources' : 'resources')
if (next && !existsSync(resolve(resources, 'app-update.yml'))) {
  throw Error(
    '未封装目录缺少更新配置。请先执行 pnpm run build:' +
      target.replace('-', ':').replace('win:x64', 'win')
  )
}
const manifest = process.platform === 'darwin' ? 'latest-mac.yml' : 'latest.yml'
if (next && !existsSync(resolve('release-next/test', target, manifest))) throw Error('缺少新版本测试包')
const port = createServer()
port.listen(8787, '127.0.0.1')
await once(port, 'listening')
port.close()
await once(port, 'close')
const server = spawn(
  process.execPath,
  ['--import', 'tsx', 'scripts/server.ts', ...(next ? ['--next'] : [])],
  { stdio: 'inherit' }
)
try {
  for (let i = 0; i < 50; i++) {
    if (server.exitCode !== null) throw Error('更新服务启动失败')
    const res = await fetch('http://127.0.0.1:8787/test/' + target + '/' + manifest, {
      method: 'HEAD'
    }).catch(() => null)
    if (res) break
    await wait(100)
  }
  const child = spawn(
    process.execPath,
    [fileURLToPath(import.meta.resolve('@playwright/test/cli')), 'test', 'tests/e2e', '--workers=1'],
    { stdio: 'inherit', env: { ...process.env, PACKAGED_EXE: exe, EXPECT_UPDATE: next ? '1' : '' } }
  )
  const [code] = await once(child, 'exit')
  if (code !== 0) process.exitCode = 1
} finally {
  server.kill()
}
