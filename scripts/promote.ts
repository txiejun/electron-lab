// Update all platforms only after all installers and metadata have passed verification.
export type Promotion = { key: string; url: string; next: Buffer; previous?: Buffer }
export async function promote(
  plan: Promotion[],
  ops: {
    write: (key: string, data: Buffer) => Promise<unknown>
    remove: (key: string) => Promise<unknown>
    refresh: () => Promise<void>
    check: (item: Promotion) => Promise<void>
  }
) {
  const changed: Promotion[] = []
  try {
    for (const item of plan) {
      changed.push(item)
      await ops.write(item.key, item.next)
    }
    await ops.refresh()
    for (const item of plan) await ops.check(item)
  } catch (e) {
    const result = await Promise.allSettled(
      changed.map((i) => (i.previous ? ops.write(i.key, i.previous) : ops.remove(i.key)))
    )
    if (result.some((r) => r.status === 'rejected'))
      console.error('恢复不完整，请按手册检查 OSS 历史版本')
    await ops.refresh().catch(() => console.error('请手动刷新清单缓存'))
    throw e
  }
}
