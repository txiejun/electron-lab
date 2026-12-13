import { promote } from './promote'
import OSS from 'ali-oss'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { parse, stringify } from 'yaml'
import { channelFor, releaseConfig, required, targets } from '../config/release'
import { verify, validate, sha } from './manifest'
import pkg from '../package.json'
const require = createRequire(import.meta.url)
const { default: CDN, RefreshObjectCachesRequest } =
  require('@alicloud/cdn20180510') as typeof import('@alicloud/cdn20180510')
const { $OpenApiUtil } = require('@alicloud/openapi-core') as typeof import('@alicloud/openapi-core')
const mode = process.env.PUBLISH_MODE || 'publish'
if (!['publish', 'rollout', 'restore'].includes(mode)) throw Error('操作无效')
const version = mode === 'publish' ? pkg.version : required('RELEASE_VERSION')
const channel = channelFor(version)
if (required('GITHUB_REF_NAME') !== 'v' + version) throw Error('请选择目标版本对应的受保护标签')
const percent = Number(process.env.ROLLOUT || (channel === 'stable' ? 5 : 100))
if (!Number.isInteger(percent) || percent < 1 || percent > 100) throw Error('放量比例错误')
const prefix = required('OSS_PREFIX').replace(/^\/+|\/+$/g, '')
if (
  !/^[a-zA-Z0-9_/-]+$/.test(prefix) ||
  new URL(required('UPDATE_BASE_URL')).pathname.replace(/\/$/, '') !== '/' + prefix
)
  throw Error('CDN 目录与 OSS_PREFIX 不匹配')
const auth = {
  accessKeyId: required('ALI_ACCESS_KEY_ID'),
  accessKeySecret: required('ALI_ACCESS_KEY_SECRET'),
  securityToken: required('ALI_SECURITY_TOKEN')
}
const client = new OSS({
  region: required('OSS_REGION'),
  bucket: required('OSS_BUCKET'),
  secure: true,
  accessKeyId: auth.accessKeyId,
  accessKeySecret: auth.accessKeySecret,
  stsToken: auth.securityToken,
  timeout: 180000
})
const cdn = new CDN(new $OpenApiUtil.Config({ ...auth, type: 'sts', endpoint: 'cdn.aliyuncs.com' }))
async function read(key: string): Promise<Buffer | undefined> {
  try {
    return (await client.get(key)).content as Buffer
  } catch (e) {
    if ((e as { code?: string }).code === 'NoSuchKey') return
    throw e
  }
}
async function putOnce(key: string, value: Buffer) {
  const old = await read(key)
  if (old) {
    if (!old.equals(value)) throw Error('禁止覆盖 ' + key)
    return
  }
  await client.put(key, value, {
    headers: { 'Cache-Control': 'public,max-age=31536000,immutable', 'x-oss-forbid-overwrite': 'true' }
  })
}
async function check(url: string, hash: string) {
  for (let i = 0; i < 5; i++) {
    try {
      const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(180000) })
      if (res.ok && sha(Buffer.from(await res.arrayBuffer())) === hash) return
    } catch {
      /* propagation delay */
    }
    await delay(2000 * (i + 1))
  }
  throw Error('CDN 校验失败 ' + url)
}
const plan: { key: string; url: string; next: Buffer; previous?: Buffer }[] = []
for (const target of targets) {
  const meta = releaseConfig(target, version, true)
  const base = prefix + '/' + meta.path + '/'
  const key = base + meta.manifest,
    archive = base + 'history/' + version + '.yml'
  const previous = await read(key)
  if (mode === 'rollout' && (!previous || parse(previous.toString()).version !== version))
    throw Error('只能调整当前版本')
  if (mode === 'publish' && previous && parse(previous.toString()).version !== version) {
    const { gt } = require('semver') as { gt: (a: string, b: string) => boolean }
    if (!gt(version, parse(previous.toString()).version)) throw Error('禁止回退，请使用 restore')
  }
  let raw: Buffer
  if (mode === 'publish') {
    const dir = join('release', meta.path)
    const local = verify(dir, meta.manifest, version, target)
    for (const name of local.artifacts) {
      const bytes = readFileSync(join(dir, name))
      await putOnce(base + name, bytes)
      if (name.endsWith('.blockmap')) await check(meta.url + name, sha(bytes))
    }
    raw = local.data
    await putOnce(archive, raw)
  } else {
    const archived = await read(archive)
    if (!archived) throw Error('历史清单不存在')
    raw = archived
  }
  const info = validate(raw, version, target)
  for (const f of info.files) {
    await check(meta.url + f.url, f.sha512)
    const probe = await fetch(meta.url + f.url, {
      headers: { Range: 'bytes=0-0' },
      redirect: 'error',
      signal: AbortSignal.timeout(30000)
    })
    if (probe.status !== 206 || probe.headers.get('content-range') !== 'bytes 0-0/' + f.size) {
      await probe.body?.cancel()
      throw Error('CDN Range 检查失败')
    }
    await probe.body?.cancel()
  }
  const next = Buffer.from(stringify({ ...parse(raw.toString()), stagingPercentage: percent }))
  validate(next, version, target)
  plan.push({ key, url: meta.url + meta.manifest, next, previous })
}
async function refresh() {
  await cdn.refreshObjectCaches(
    new RefreshObjectCachesRequest({ objectPath: plan.map((i) => i.url).join('\n'), objectType: 'File' })
  )
}
const write = (key: string, data: Buffer) =>
  client.put(key, data, { headers: { 'Cache-Control': 'no-store' } })
await promote(plan, {
  write,
  remove: (key) => client.delete(key),
  refresh,
  check: (item) => check(item.url, sha(item.next))
})
console.log('发布完成', version, percent)
