import { readFileSync, writeFileSync, statSync, existsSync, readdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join, relative } from 'node:path'
import { listPackage } from '@electron/asar'
import pkg from '../package.json'
function files(path: string): string[] {
  return existsSync(path)
    ? readdirSync(path, { withFileTypes: true }).flatMap((f) =>
        f.isDirectory() ? files(join(path, f.name)) : f.isFile() ? [join(path, f.name)] : []
      )
    : []
}
const bytes = (p: string) => statSync(p).size
const total = (paths: string[]) => paths.reduce((n, p) => n + bytes(p), 0)
const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
const chunks: { name: string; entry: boolean; imports: string[]; modules: [string, number][] }[] =
  json('reports/modules.json')
const initial = new Set<string>()
function visit(name: string) {
  if (initial.has(name)) return
  initial.add(name)
  chunks.find((c) => c.name === name)?.imports.forEach(visit)
}
chunks.filter((c) => c.entry).forEach((c) => visit(c.name))
const assets = files('out/renderer')
const sizes = assets.map((f) => ({
  file: relative('out/renderer', f).replaceAll('\\', '/'),
  bytes: bytes(f),
  gzip: gzipSync(readFileSync(f)).length
}))
const all = sizes.filter((s) => s.file.endsWith('.js'))
const sum = (rows: typeof sizes) => rows.reduce((n, r) => n + r.gzip, 0)
const modules: Record<string, number> = {}
for (const [id, len] of chunks.flatMap((c) => c.modules)) {
  const group = id.startsWith('@') ? id.split('/').slice(0, 2).join('/') : id.split('/')[0] || 'local'
  modules[group] = (modules[group] ?? 0) + len
}
const baseline: Record<string, number> = existsSync('config/size-baseline.json')
  ? json('config/size-baseline.json')
  : {}
const errors: string[] = []
const packages = files('release')
  .filter(
    (p) =>
      /[/\\]app\.asar$/.test(p) ||
      (/\.(exe|zip|dmg)$/i.test(p) && relative('release', p).split(/[\\/]/).length === 3)
  )
  .map((path) => {
    const size = bytes(path),
      key = relative('release', path).split(/[\\/]/)[1] + '.' + path.split('.').pop()
    if (
      path.endsWith('.asar') &&
      listPackage(path, { isPack: false }).some((id) =>
        /node_modules\/(antd|react|react-dom|@ant-design\/icons)\//.test(id.replaceAll('\\', '/'))
      )
    )
      errors.push('多余 UI 依赖 ' + path)
    const diff = baseline[key] ? Number((100 * (size / baseline[key] - 1)).toFixed(2)) : null
    if (diff !== null && diff > 10) errors.push('较基线增加超过 10% ' + path)
    return {
      path,
      key,
      bytes: size,
      diff,
      unpacked: path.endsWith('.asar') ? total(files(path + '.unpacked')) : undefined
    }
  })
const result = {
  electron: pkg.devDependencies.electron,
  entryGzip: sum(all.filter((s) => initial.has(s.file))),
  jsGzip: sum(all),
  resources: total([
    ...assets.filter((f) => !f.match(/\.(js|css|html)$/)),
    ...files('resources'),
    ...files('build')
  ]),
  main: total(files('out/main')),
  preload: total(files('out/preload')),
  sizes,
  modules,
  packages,
  errors
}
if (
  !result.entryGzip ||
  result.entryGzip > 500 * 1024 ||
  result.jsGzip > 1.2 * 1024 * 1024 ||
  result.resources > 2 * 1024 * 1024
)
  errors.push('超出构建预算或入口缺失')
writeFileSync('reports/size.json', JSON.stringify(result, null, 2))
console.log('JS gzip (bytes)', result.entryGzip, result.jsGzip, 'assets', result.resources)
console.table(packages.map(({ key, bytes, diff }) => ({ key, bytes, diff })))
if (errors.length) {
  console.error(errors)
  if (process.argv.includes('--check')) process.exitCode = 1
}
