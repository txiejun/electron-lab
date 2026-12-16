// Stub only the native picker. The bridge, file reads and validation run in Electron.
import { expect } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export async function verifyPreview(app: ElectronApplication, page: Page) {
  const dir = await mkdtemp(join(tmpdir(), 'electron-preview-'))
  const select = (path: string) =>
    app.evaluate(({ dialog }, file) => {
      Object.assign(dialog, {
        showOpenDialog: async () => ({ canceled: !file, filePaths: file ? [file] : [] })
      })
    }, path)
  try {
    const max = 2 * 1024 * 1024
    const path = join(dir, 'sample.md')
    await writeFile(path, 'preview-only'.padEnd(max, 'x'))
    await select(path)
    await page.getByRole('button', { name: '打开文件' }).click()
    await expect(page.getByText('sample.md')).toBeVisible()
    await expect(page.locator('pre')).toContainText('preview-only')
    await expect(page.locator('pre')).toContainText('仅显示前两万字符')
    await select('')
    await page.getByText('选择文件').click()
    await expect(page.getByText('sample.md')).toHaveCount(0)
    for (const [name, data] of [
      ['invalid.txt', Buffer.from([0xff])],
      ['oversize.txt', Buffer.alloc(max + 1)],
      ['unsupported.bin', Buffer.from('text')]
    ] as const) {
      const file = join(dir, name)
      await writeFile(file, data)
      await select(file)
      await expect(page.evaluate(() => window.desktop.system.openTextFile())).rejects.toThrow(/FAILED/)
    }
    const logs = await page.evaluate(() => window.desktop.logs.list())
    expect(JSON.stringify(logs)).not.toMatch(/preview-only|sample\.md|electron-preview-/)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
