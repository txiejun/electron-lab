/**
 * 在独立进程中模拟计算任务并定期上报进度。
 */
import { pbkdf2Sync } from 'node:crypto'
let progress = 0
process.parentPort.on('message', ({ data }) => {
  const timer = setInterval(() => {
    pbkdf2Sync('electron', 'demo', 25000, 16, 'sha256')
    progress += 2
    if (data.fail && progress === 30) process.exit(1)
    process.parentPort.postMessage(progress)
    if (progress >= 100) clearInterval(timer)
  }, 100)
})
