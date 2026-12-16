// Plan from full Git history. Only the publish job may persist this plan.
import { execFileSync } from 'node:child_process'
import { readFileSync, appendFileSync } from 'node:fs'

export const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
export const read = (path) => readFileSync(path, 'utf8')
export const api = (...args) =>
  JSON.parse(execFileSync('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }))
export const endpoint = 'repos/' + process.env.GITHUB_REPOSITORY + '/releases'
export const releases = () => api('--paginate', '--slurp', endpoint + '?per_page=100').flat()
export const summary = (text) => appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n\n')
const stable = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

export function plan(history, env = process.env) {
  const pkg = JSON.parse(read('package.json'))
  const current = 'v' + pkg.version
  const tags = git('tag', '--sort=-v:refname')
    .split('\n')
    .filter((t) => stable.test(t))
  const previous = tags[0]
  const head = git('rev-parse', 'HEAD')
  if (!stable.test(current) || (previous && previous !== current))
    throw Error('Check main version and stable tags')
  const publicTags = history.filter((r) => !r.draft && !r.prerelease && stable.test(r.tag_name))
  if (publicTags.some((r) => !tags.includes(r.tag_name))) throw Error('Missing published tag')
  if (previous) {
    git('merge-base', '--is-ancestor', previous, head)
    const published = publicTags.find((r) => r.tag_name === previous)
    const marker = git('tag', '-l', previous, '--format=%(contents:subject)')
    const match = /^GitHub Release run (\d+) sha256 ([a-f0-9]{64})$/.exec(marker)
    if (published && match) {
      const manifest = published.assets.find((asset) => asset.name === 'SHA256SUMS')
      if (manifest?.digest !== 'sha256:' + match[2] || published.assets.length !== 13)
        throw Error('Published release is incomplete or has changed')
    }
    if (!published) {
      if (
        !match ||
        git('cat-file', '-t', previous) !== 'tag' ||
        git('log', '-1', '--format=%s', previous) !== 'chore(release): prepare ' + previous ||
        git('diff', '--name-only', previous + '^', previous) !== 'CHANGELOG.md\npackage.json'
      )
        throw Error('Unrecognized pending tag ' + previous)
      const body = git('show', previous + ':CHANGELOG.md')
        .split(/^## v\d+\.\d+\.\d+ - \d{4}-\d\d-\d\d$/m)[1]
        .trim()
      return { mode: 'resume', version: pkg.version, run: match[1], digest: match[2], body }
    }
    if (!git('diff', '--name-only', previous, head))
      return { mode: 'skip', version: pkg.version, body: '没有待发布的变更。' }
  }
  const index = ['major', 'minor', 'patch'].indexOf(env.BUMP)
  if (index < 0) throw Error('Invalid bump')
  const version = pkg.version
    .split('.')
    .map((n, i) => (i === index ? Number(n) + 1 : i > index ? 0 : n))
    .join('.')
  const tag = 'v' + version
  if (history.some((r) => r.tag_name === tag)) throw Error('Release already exists')
  const subjects = git('log', '--no-merges', '--format=%s', previous ? previous + '..HEAD' : 'HEAD')
    .split('\n')
    .filter(Boolean)
  const groups = new Map()
  for (const subject of subjects) {
    const title = /^feat\b/.test(subject)
      ? '新增功能'
      : /^fix\b/.test(subject)
        ? '问题修复'
        : /^perf\b/.test(subject)
          ? '性能优化'
          : '文档与维护'
    if (!groups.has(title)) groups.set(title, [])
    groups.get(title).push('- ' + subject)
  }
  const url = 'https://github.com/' + env.GITHUB_REPOSITORY
  const body = [
    env.RELEASE_NOTE?.trim().replace(/\s+/g, ' ').replace(/^#+ /, '') ||
      '本次更新包含 ' + subjects.length + ' 项提交。',
    ...Array.from(groups, ([title, items]) => '### ' + title + '\n\n' + items.join('\n')),
    '### 安装说明\n\nmacOS 提供 DMG 和 ZIP，Windows 提供 NSIS EXE，Linux 提供 AppImage 和 DEB。此渠道需手动更新。macOS 仅临时签名、未经公证，Windows 未签名，系统可能阻止安装。',
    previous
      ? '[查看完整变更（' +
        previous +
        ' → ' +
        tag +
        '）](' +
        url +
        '/compare/' +
        previous +
        '...' +
        tag +
        ')'
      : '[查看提交历史](' + url + '/commits/' + tag + ')'
  ].join('\n\n')
  if (body.length > 60000) throw Error('Release notes too long')
  return { mode: 'new', version, run: env.GITHUB_RUN_ID, body }
}
