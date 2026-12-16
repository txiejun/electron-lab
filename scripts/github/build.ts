// Build standalone downloads without credentials or an update feed.
import { extractFile } from '@electron/asar'
import { Arch, build, Platform } from 'electron-builder'
import { createHash } from 'node:crypto'
import { globSync, writeFileSync, existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'yaml'
import pkg from '../../package.json'

const [target, version] = process.argv.slice(2)
if (
  !/^(mac-(arm64|x64|universal)|(win|linux)-(arm64|x64))$/.test(target) ||
  !/^\d+\.\d+\.\d+$/.test(version)
)
  throw Error('Invalid GitHub build target or version')
const [os, cpu] = target.split('-')
const platform = os === 'mac' ? Platform.MAC : os === 'win' ? Platform.WINDOWS : Platform.LINUX
const arch = cpu === 'universal' ? Arch.universal : cpu === 'arm64' ? Arch.arm64 : Arch.x64
const formats = os === 'mac' ? ['dmg', 'zip'] : os === 'win' ? ['nsis'] : ['AppImage', 'deb']
const config = parse(readFileSync('electron-builder.yml', 'utf8'))
const output = 'release/github/' + target
config.directories.output = output
config.appId = 'com.github.txiejun.electronlab'
config.productName = 'Electron Lab GitHub'
config.artifactName = 'ElectronLab-' + version + '-' + target + '.${ext}'
config.extraMetadata = {
  version,
  channel: 'github',
  productName: config.productName,
  applicationId: config.appId,
  name: pkg.name + '-github'
}
config.publish = null
config.mac.identity = '-'
config.mac.hardenedRuntime = false
config.mac.notarize = false
config.linux = {
  category: 'Development',
  syncDesktopName: true,
  maintainer: 'txiejun <txiejun@users.noreply.github.com>',
  icon: 'build/icon.icns'
}
config.extraMetadata.desktopName = 'electron-lab-github.desktop'
config.extraMetadata.homepage = 'https://github.com/txiejun/electron-lab'
process.env.CSC_IDENTITY_AUTO_DISCOVERY = 'false'
if (
  (cpu === 'universal' ? ['x64', 'arm64'] : [cpu]).every((archName) =>
    existsSync(
      '.cache/electron-v' +
        pkg.devDependencies.electron +
        '-' +
        platform.nodeName +
        '-' +
        archName +
        '.zip'
    )
  )
)
  config.electronDist = resolve('.cache')
await build({ config, targets: platform.createTarget(formats, arch), publish: 'never' })
const archives = globSync(output + '/**/app.asar')
if (archives.length !== 1) throw Error('Expected one application archive')
const embedded = JSON.parse(extractFile(archives[0], 'package.json').toString())
if (
  embedded.version !== version ||
  embedded.channel !== 'github' ||
  embedded.applicationId !== config.appId
)
  throw Error('Unexpected packaged version or channel')
const hashes: string[] = []
for (const ext of formats) {
  const file = output + '/ElectronLab-' + version + '-' + target + '.' + (ext === 'nsis' ? 'exe' : ext)
  if (statSync(file).size < 10_000_000) throw Error('Invalid installer ' + file)
  hashes.push(
    createHash('sha256').update(readFileSync(file)).digest('hex') + '  ' + file.slice(output.length + 1)
  )
}
writeFileSync(output + '/' + target + '.sha256', hashes.join('\n') + '\n')
