import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs'
import { resolve, join } from 'node:path'
import pkg from '../package.json'

// Use a private bundle so signing never changes pnpm's shared Electron files.
export function macDevExecutable() {
  const name = 'ElectronHello Dev'
  const root = resolve('.cache', 'dev-' + pkg.devDependencies.electron + '-' + process.arch)
  const bundle = join(root, name + '.app')
  const executable = join(bundle, 'Contents/MacOS/Electron')
  if (existsSync(executable)) return executable

  mkdirSync(root, { recursive: true })
  const tmp = mkdtempSync(join(root, 'prepare-'))
  try {
    const app = join(tmp, name + '.app')
    execFileSync('/usr/bin/ditto', [resolve('node_modules/electron/dist/Electron.app'), app])
    const plist = join(app, 'Contents/Info.plist')
    for (const [key, value] of Object.entries({
      CFBundleIdentifier: 'com.example.electronhello.dev',
      CFBundleName: name,
      CFBundleDisplayName: name
    }))
      execFileSync('/usr/bin/plutil', ['-replace', key, '-string', value, plist])
    copyFileSync('build/icon.icns', join(app, 'Contents/Resources/electron.icns'))
    execFileSync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', app])
    execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', app])
    renameSync(app, bundle)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
  return executable
}
