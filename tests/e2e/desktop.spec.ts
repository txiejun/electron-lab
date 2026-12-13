import { test, expect } from '@playwright/test'
import { _electron as electron } from 'playwright'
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
    // Simulate a native failure without raising a real system banner in CI.
    await app.evaluate(({ Notification }) => {
      Notification.isSupported = () => true
      Notification.prototype.show = function () {
        this.emit('failed', {}, 'test')
      }
    })
    await page.getByRole('button', { name: /发送通知/ }).click()
    await expect(page.getByText(/通知发送失败/)).toBeVisible()
    await expect(page.getByText('通知请求已发送')).toHaveCount(0)
    await expect(other.getByText(/通知发送失败/)).toHaveCount(0)
    await other.close()
    await page.getByText('IPC 通信').click()
    await page.getByText('请求响应').click()
    await expect(page.getByText(/主进程返回/)).toBeVisible()
    expect(await page.evaluate(() => window.desktop.echo('a'.repeat(4097)).catch(() => true))).toBe(true)
    await page.getByText('后台任务').click()
    await page.getByText('启动任务').click()
    await expect(page.getByTestId('task')).toHaveText('运行中')
    await page.getByText('取消任务').click()
    await expect(page.getByTestId('task')).toHaveText('已取消')
    await page.getByText('模拟异常').click()
    await expect(page.getByTestId('task')).toHaveText('工作进程异常退出')
    await page.getByText('启动任务').click()
    await expect(page.getByTestId('task')).toHaveText('已完成', { timeout: 12000 })
    await page.getByText('桌面功能').click()
    await expect(page.getByText('选择文件')).toBeVisible()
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
    expect(errors).toEqual([])
  } finally {
    await app.evaluate(({ app }) => app.quit()).catch(() => {})
    await app.close().catch(() => {})
  }
})
