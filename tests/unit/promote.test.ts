import { it, expect, vi } from 'vitest'
import { promote } from '../../scripts/promote'
it('CDN 回读失败时恢复旧清单，撤销首次上线的新清单', async () => {
  const old = Buffer.from('1.0.0'),
    next = Buffer.from('1.0.1')
  const write = vi.fn().mockResolvedValue(null),
    remove = vi.fn().mockResolvedValue(null),
    refresh = vi.fn().mockResolvedValue(null)
  const check = vi.fn().mockRejectedValue(new Error('stale'))
  await expect(
    promote(
      [
        { key: 'mac', url: '', previous: old, next },
        { key: 'win', url: '', next }
      ],
      { write, remove, refresh, check }
    )
  ).rejects.toThrow('stale')
  expect(write).toHaveBeenLastCalledWith('mac', old)
  expect(remove).toHaveBeenCalledWith('win')
  expect(refresh).toHaveBeenCalledTimes(2)
})
