/**
 * 通过系统对话框读取用户选择的 UTF-8 文本文件。
 */
import { dialog } from 'electron'
import { open } from 'node:fs/promises'
import { basename, extname } from 'node:path'
export async function readFileDialog() {
  const extensions = ['txt', 'md', 'csv', 'json', 'log']
  const result = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [{ name: '文本文件', extensions }]
  })
  if (result.canceled) return null
  const path = result.filePaths[0]
  if (!extensions.includes(extname(path).slice(1).toLowerCase())) throw Error()
  const file = await open(path, 'r')
  try {
    const stat = await file.stat()
    const max = 2 * 1024 * 1024
    if (!stat.isFile() || stat.size > max) throw Error()
    // 多读一个字节，检测文件在检查大小后继续增长的情况。
    const buf = Buffer.alloc(max + 1)
    let n = 0
    while (n <= max) {
      const { bytesRead } = await file.read(buf, n, buf.length - n, n)
      if (!bytesRead) break
      n += bytesRead
    }
    if (n > max) throw Error()
    return {
      name: basename(path),
      text: new TextDecoder('utf-8', { fatal: true }).decode(buf.subarray(0, n))
    }
  } finally {
    await file.close()
  }
}
