// Exercise the desktop workflow in real Electron windows.
import { test, expect } from '@playwright/test'
import { _electron as electron } from 'playwright'
import { verifyPreview } from './file-preview'
import { mkdirSync } from 'node:fs'
test('真实窗口、沙箱、IPC、主题、后台进程和更新', async () => {
  test.setTimeout(60000)
  const executablePath = process.env.PACKAGED_EXE
  const app = await electron.launch({
    executablePath,
    args: executablePath ? [] : ['.'],
    env: { ...process.env, ELECTRON_TEST: '1' },
    timeout: 18000
  })
  try {
    const page = await app.firstWindow()
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        console.log(msg.text().slice(0, 260))
        errors.push(msg.text())
      }
    })
    await expect(page.getByRole('heading', { name: 'Hello, Electron!' })).toBeVisible()
    await expect(page).toHaveTitle('Electron Lab')
    expect(await page.evaluate(() => typeof window.require)).toBe('undefined')
    await page.evaluate(() => window.desktop.counter.reset())
    await page.getByLabel('增加计数').click()
    await expect(page.getByTestId('count')).toHaveText('1')
    mkdirSync('reports', { recursive: true })
    await page.screenshot({ path: 'reports/home.png' })
    const opened = app.waitForEvent('window')
    await page.getByText('新建窗口').click()
    const other = await opened
    await expect(other.getByTestId('count')).toHaveText('1')
    await other.getByLabel('增加计数').click()
    await expect(page.getByTestId('count')).toHaveText('2')
    await page.getByText('IPC 通信').click()
    await other.getByText('IPC 通信').click()
    await expect(other.getByText('所有窗口共享计数：2')).toBeVisible()
    await page.getByText('请求响应').click()
    await expect(page.getByText(/主进程返回/)).toBeVisible()
    await page.getByText('广播计数 +1').click()
    await expect(page.getByText('所有窗口共享计数：3')).toBeVisible()
    await expect(other.getByText('所有窗口共享计数：3')).toBeVisible()
    await expect(other.getByText(/主进程返回/)).toHaveCount(0)
    await page.getByText('如何读懂下方的 IPC 记录？').click()
    await expect(page.getByText(/记录按最新在前排列/)).toBeVisible()
    await page.getByText('如何读懂下方的 IPC 记录？').click()
    await expect(page.locator('pre')).toContainText(/counter:increment[^\n]*\n[^\n]*counter:changed/)
    await page.screenshot({ path: 'reports/ipc.png' })
    await page.getByText('验证参数上限').click()
    await expect(page.getByText(/4096 字符回显成功，4097 字符返回 INVALID/)).toBeVisible()
    await expect(page.locator('pre')).toContainText('拒绝请求 ipc:echo')
    await expect(page.locator('pre')).not.toContainText('a'.repeat(32))
    // Simulate a native failure without raising a real system banner in CI.
    await app.evaluate(({ Notification }) => {
      Notification.isSupported = () => true
      Notification.prototype.show = function () {
        this.emit('failed', {}, 'test')
      }
    })
    await page.getByRole('button', { name: /单向通知/ }).click()
    await expect(page.getByText(/^通知发送失败/)).toBeVisible()
    await expect(page.locator('pre')).toContainText('system:notify · 通知发送失败')
    await expect(other.getByText(/^通知发送失败/)).toHaveCount(0)

    await Promise.all([page, other].map((win) => win.evaluate(() => window.desktop.counter.increment())))
    await expect(page.getByText('所有窗口共享计数：5')).toBeVisible()
    await expect(other.getByText('所有窗口共享计数：5')).toBeVisible()
    await other.getByText('后台任务').click()
    await page.getByText('后台任务').click()
    await page.getByText('启动任务').click()
    await expect(page.getByTestId('task')).toHaveText('运行中')
    await expect(other.getByTestId('task')).toHaveText('运行中')
    const firstId = await page.evaluate(async () => (await window.desktop.task.getState()).id)
    await other.getByText('取消任务').click()
    await expect(page.getByTestId('task')).toHaveText('已取消')
    await page.getByText('模拟异常').click()
    await page.evaluate((id) => window.desktop.task.cancel(id), firstId)
    await expect(other.getByTestId('task')).toHaveText('工作进程异常退出')
    const auxiliary = await app.browserWindow(other)
    const closed = other.waitForEvent('close')
    await auxiliary.evaluate((window) => window.close())
    await closed
    await expect(page.getByTestId('task')).toHaveText('工作进程异常退出')
    await page.getByText('启动任务').click()
    await expect(page.getByTestId('task')).toHaveText('已完成', { timeout: 12000 })
    await page.getByRole('button', { name: '首页' }).click()
    await verifyPreview(app, page)
    await page.getByText('设置', { exact: true }).click()
    await page.getByText('深色', { exact: true }).click()
    await expect(page.locator('[data-dark]')).toHaveAttribute('data-dark', 'true')
    await page.getByText('跟随系统').click()
    await page.getByText('自动更新').click()
    if (!executablePath) await expect(page.getByTestId('update')).toContainText('更新已关闭')
    if (process.env.EXPECT_UPDATE) {
      const btn = page.getByRole('button', { name: /检查更新|重试/ })
      if (await btn.isEnabled()) await btn.click()
      await expect(page.getByTestId('update')).toContainText('发现新版本')
      await page.getByText('下载更新').click()
      await expect(page.getByText('更新已就绪')).toBeVisible({ timeout: 25000 })
      await page.getByText('稍后安装').click()
    }
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
    expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())).toBe(
      false
    )
    if (!executablePath) {
      const events = await page.evaluate(async () =>
        (await window.desktop.logs.list()).map((line) => line.text)
      )
      const startup = events.filter((text) => text.startsWith('[启动]'))
      expect(startup.slice(0, 8).map((text) => text.split(' ')[1])).toEqual(
        Array.from({ length: 8 }, (_, i) => `${i + 1}/8`)
      )
      expect(startup[8]).toMatch(/主进程初始化完成 · \+\d+ ms/)
      expect(startup[9]).toMatch(/主窗口页面加载完成 · \+\d+ ms/)
      const timeline = events.filter((text) => text.includes('窗口 #')).join('\n')
      expect(timeline).toMatch(/辅助窗口 #(\d+) close .*\n(?:.*\n)*?辅助窗口 #\1 closed /)
      expect(timeline).toMatch(/主窗口 #(\d+) close .*\n主窗口 #\1 保留窗口并隐藏至托盘/)
      expect(timeline).not.toMatch(/主窗口 #\d+ closed /)
    }
    expect(errors).toEqual([])
  } finally {
    await app.evaluate(({ app }) => app.quit()).catch(() => {})
    await app.close().catch(() => {})
  }
})
