// Verify all downloads before reserving a version. Never replace an existing attachment.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { api, endpoint, git, plan, read, releases, summary } from './plan.mjs'

const env = process.env
const history = releases()
const candidate = plan(history)
const { mode, version, run, body } = candidate
if (
  mode !== env.MODE ||
  run !== env.ARTIFACT_RUN ||
  version !== env.VERSION ||
  !['new', 'resume'].includes(mode)
)
  throw Error('Release state changed. Dispatch again from main.')
const tag = 'v' + version
const targets = {
  'mac-arm64': ['dmg', 'zip'],
  'mac-x64': ['dmg', 'zip'],
  'mac-universal': ['dmg', 'zip'],
  'win-x64': ['exe'],
  'win-arm64': ['exe'],
  'linux-x64': ['AppImage', 'deb'],
  'linux-arm64': ['AppImage', 'deb']
}
const hash = (value) => createHash('sha256').update(value).digest('hex')
const assets = new Map()
for (const [target, formats] of Object.entries(targets)) {
  const lines = read('downloads/' + target + '.sha256')
    .trim()
    .split('\n')
  for (const format of formats) {
    const name = 'ElectronLab-' + version + '-' + target + '.' + format
    const digest = hash(readFileSync('downloads/' + name))
    if (!lines.includes(digest + '  ' + name)) throw Error('Checksum mismatch ' + name)
    assets.set(name, digest)
  }
}
const sums = Array.from(assets, ([name, digest]) => digest + '  ' + name + '\n').join('')
writeFileSync('downloads/SHA256SUMS', sums)
assets.set('SHA256SUMS', hash(sums))
summary(
  '## ' +
    tag +
    ' · ' +
    mode +
    ' · [binary-* run ' +
    run +
    '](https://github.com/' +
    env.GITHUB_REPOSITORY +
    '/actions/runs/' +
    run +
    ')\n\nSHA256SUMS: ' +
    hash(sums)
)
if (mode === 'new') {
  if (
    git('ls-remote', 'origin', 'refs/heads/main').split(/\s/)[0] !== env.GITHUB_SHA ||
    git('rev-parse', 'HEAD') !== env.GITHUB_SHA
  )
    throw Error('main advanced')
  const pkg = JSON.parse(read('package.json'))
  pkg.version = version
  writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n')
  const old = existsSync('CHANGELOG.md') ? read('CHANGELOG.md').replace(/^# Changelog\s*/, '') : ''
  writeFileSync(
    'CHANGELOG.md',
    '# Changelog\n\n## ' +
      tag +
      ' - ' +
      new Date().toISOString().slice(0, 10) +
      '\n\n' +
      body +
      '\n' +
      (old ? '\n' + old : '')
  )
  git('add', 'package.json', 'CHANGELOG.md')
  git('commit', '-m', 'chore(release): prepare ' + tag, '--', 'package.json', 'CHANGELOG.md')
  git('tag', '-a', tag, '-m', 'GitHub Release run ' + run + ' sha256 ' + hash(sums))
  git('push', '--atomic', 'origin', 'HEAD:refs/heads/main', 'refs/tags/' + tag)
} else if (hash(sums) !== candidate.digest) throw Error('Original release artifacts required')
const commit = git('rev-parse', tag + '^{commit}')
if (git('ls-remote', 'origin', 'refs/tags/' + tag).split(/\s/)[0] !== git('rev-parse', tag))
  throw Error('Remote tag mismatch')
const matches = history.filter((r) => r.tag_name === tag)
if (matches.length > 1) throw Error('Conflicting releases')
const draft =
  matches[0] ??
  api(
    endpoint,
    '-f',
    'tag_name=' + tag,
    '-f',
    'name=' + tag,
    '-f',
    'target_commitish=' + commit,
    '-f',
    'body=' + body,
    '-F',
    'draft=true'
  )
const path = endpoint + '/' + draft.id
function verify(release, isDraft, partial = false) {
  if (
    release.draft !== isDraft ||
    release.prerelease ||
    release.tag_name !== tag ||
    release.name !== tag ||
    release.body?.replaceAll('\r\n', '\n') !== body ||
    release.target_commitish !== commit
  )
    throw Error('Release metadata mismatch')
  const seen = new Set()
  for (const asset of release.assets) {
    if (
      seen.has(asset.name) ||
      !assets.has(asset.name) ||
      asset.state !== 'uploaded' ||
      asset.digest !== 'sha256:' + assets.get(asset.name)
    )
      throw Error('Unexpected release asset ' + asset.name)
    seen.add(asset.name)
  }
  if (!partial && seen.size !== assets.size) throw Error('Incomplete release')
  return seen
}
const present = verify(draft, true, true)
for (const name of assets.keys()) {
  if (!present.has(name))
    execFileSync('gh', ['release', 'upload', tag, 'downloads/' + name], { stdio: 'inherit' })
}
verify(api(path), true)
api(path, '-X', 'PATCH', '-F', 'draft=false', '-F', 'prerelease=false', '-f', 'make_latest=true')
const published = api(path)
verify(published, false)
summary(
  'Published [' +
    tag +
    '](' +
    published.html_url +
    ') · ' +
    commit +
    ' · ' +
    assets.size +
    ' verified assets'
)
