import { parse } from 'yaml'
import { z } from 'zod'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
export const sha = (data: Buffer) => createHash('sha512').update(data).digest('base64')
export const manifestSchema = z
  .object({
    version: z.string(),
    stagingPercentage: z.number().int().min(1).max(100).optional(),
    files: z
      .array(
        z.object({
          url: z.string().regex(/^[\w.-]+\.(exe|zip|dmg)$/),
          size: z.number().positive(),
          sha512: z.string()
        })
      )
      .nonempty()
  })
  .passthrough()
export function validate(raw: Buffer, version: string, target: string) {
  const info = manifestSchema.parse(parse(raw.toString()))
  if (info.version !== version) throw Error('清单版本错误')
  const expected = target.startsWith('mac') ? ['zip', 'dmg'] : ['exe']
  for (const ext of expected)
    if (!info.files.some((f) => f.url.endsWith('.' + ext))) throw Error('缺少 ' + ext)
  if (
    info.files.some((f) => !f.url.endsWith('-' + version + '-' + target + '.' + f.url.split('.').pop()))
  )
    throw Error('错误的平台或版本')
  return info
}
export function verify(dir: string, name: string, version: string, target: string) {
  const data = readFileSync(join(dir, name))
  const info = validate(data, version, target)
  const files = readdirSync(dir)
  const artifacts: string[] = []
  for (const f of info.files) {
    const content = readFileSync(join(dir, f.url))
    if (content.length !== f.size || sha(content) !== f.sha512) throw Error('校验失败 ' + f.url)
    artifacts.push(f.url)
    if (files.includes(f.url + '.blockmap')) artifacts.push(f.url + '.blockmap')
    else if (!f.url.endsWith('.dmg')) throw Error('缺少 blockmap')
  }
  return { data, info, artifacts }
}
