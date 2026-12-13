import { nextTest } from '../config/release'
import { verify } from './manifest'
import { releaseConfig, targets } from '../config/release'
import { existsSync } from 'node:fs'
import pkg from '../package.json'
const official = process.argv.includes('--official')
const version = official
  ? pkg.version
  : process.env.TEST_VERSION || (process.argv.includes('--next') ? nextTest(pkg.version) : pkg.version)
const list = targets.filter((t) => process.argv.includes(t))
let count = 0
for (const target of list.length ? list : targets) {
  const m = releaseConfig(target, version, official)
  const path = (process.argv.includes('--next') ? 'release-next/' : 'release/') + m.path
  if (!official && !list.length && !existsSync(path)) continue
  console.log(target, verify(path, m.manifest, version, target).artifacts)
  count++
}
if (!count) throw Error('未找到构建产物')
