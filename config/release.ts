export const targets = ['win-x64', 'mac-arm64', 'mac-x64']
export const required = (key: string) => {
  const val = process.env[key]?.trim()
  if (!val) throw Error('缺少 ' + key)
  return val
}
export function channelFor(version: string) {
  if (/^\d+\.\d+\.\d+$/.test(version)) return 'stable'
  if (/^\d+\.\d+\.\d+-beta\.\d+$/.test(version)) return 'beta'
  throw Error('版本格式不受支持')
}
export function releaseConfig(target: string, version: string, official: boolean) {
  if (!targets.includes(target)) throw Error('目标架构错误')
  const channel = official ? channelFor(version) : 'test'
  const root = official ? required('UPDATE_BASE_URL') : 'http://127.0.0.1:8787'
  const base = new URL(root)
  if (
    official &&
    (base.protocol !== 'https:' ||
      base.hostname.endsWith('example.com') ||
      base.username ||
      base.password ||
      base.search ||
      base.hash)
  )
    throw Error('更新域名无效')
  const id = official ? required('APP_ID') : 'com.example.electronhello'
  if (official && (!/^[a-z][\w-]*(\.[\w-]+){2,}$/i.test(id) || id.startsWith('com.example.')))
    throw Error('应用标识无效')
  const appId = id + (channel === 'stable' ? '' : '.' + channel)
  const productName =
    'Electron Lab' + (channel === 'stable' ? '' : channel === 'beta' ? ' Beta' : ' Test')
  const feed = channel === 'beta' ? 'beta' : 'latest'
  const path = channel + '/' + target
  const url = root.replace(/\/$/, '') + '/' + path + '/'
  const manifest = feed + (target.startsWith('mac') ? '-mac' : '') + '.yml'
  return { path, channel, manifest, url, appId, productName, feed }
}
export function nextTest(version: string) {
  const [major, minor, patch] = version.split('-')[0].split('.')
  return [major, minor, Number(patch) + 1].join('.')
}
