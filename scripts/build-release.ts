import { nextTest } from '../config/release'
import { build, Platform, Arch } from 'electron-builder'
import { parse } from 'yaml'
import { readFileSync, existsSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { releaseConfig, required } from '../config/release'
import pkg from '../package.json'
const args = process.argv.slice(2)
const target =
  args.find((s) => !s.startsWith('--')) ??
  (process.platform === 'win32' ? 'win-x64' : 'mac-' + process.arch)
const official = args.includes('--official')
const dir = args.includes('--dir')
const version = official
  ? pkg.version
  : process.env.TEST_VERSION || (process.argv.includes('--next') ? nextTest(pkg.version) : pkg.version)
if (!/^\d+\.\d+\.\d+(-beta\.\d+)?$/.test(version)) throw Error('无效版本')
if (official && required('GITHUB_REF_NAME') !== 'v' + version) throw Error('Tag 与版本不一致')
const meta = releaseConfig(target, version, official)
const win = target.startsWith('win')
const platform = win ? Platform.WINDOWS : Platform.MAC
const arch = target.endsWith('arm64') ? Arch.arm64 : Arch.x64
const output = (args.includes('--next') ? 'release-next/' : 'release/') + meta.path
const config = parse(readFileSync('electron-builder.yml', 'utf8'))
config.directories.output = output
config.productName = meta.productName
// Update manifests require filenames without spaces.
config.artifactName = meta.productName.replaceAll(' ', '') + '-${version}-${os}-${arch}.${ext}'
config.appId = meta.appId
config.extraMetadata = {
  version,
  channel: meta.channel,
  productName: meta.productName,
  applicationId: meta.appId,
  name: pkg.name + '-' + meta.channel
}
config.publish = {
  provider: 'generic',
  channel: meta.feed,
  url: meta.url,
  useMultipleRangeRequest: false
}
config.forceCodeSigning = official
config.mac.notarize = official && !win
if (official && win) {
  const publisherName = required('WINDOWS_PUBLISHER_NAME')
  config.win.signtoolOptions = {
    publisherName,
    certificateSubjectName: publisherName,
    signingHashAlgorithms: ['sha256'],
    rfc3161TimeStampServer: 'http://timestamp.digicert.com'
  }
} else if (official) {
  for (const k of [
    'CSC_LINK',
    'CSC_KEY_PASSWORD',
    'APPLE_ID',
    'APPLE_APP_SPECIFIC_PASSWORD',
    'APPLE_TEAM_ID'
  ])
    required(k)
} else {
  process.env.CSC_IDENTITY_AUTO_DISCOVERY = 'false'
  config.mac.identity = '-'
  config.mac.hardenedRuntime = false
}
if (
  !official &&
  existsSync(
    '.cache/electron-v' +
      pkg.devDependencies.electron +
      '-' +
      (win ? 'win32' : 'darwin') +
      '-' +
      target.split('-')[1] +
      '.zip'
  )
)
  config.electronDist = resolve('.cache')
rmSync(output, { recursive: true, force: true })
await build({
  config,
  targets: platform.createTarget(dir ? 'dir' : win ? 'nsis' : ['dmg', 'zip'], arch),
  publish: 'never'
})
