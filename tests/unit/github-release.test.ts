// Exercise real atomic Git pushes against a disposable remote and a fake GitHub CLI.
import { it, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'

it.skipIf(process.platform === 'win32')(
  'previews, reserves and resumes one verified GitHub release',
  () => {
    const cwd = mkdtempSync(join(tmpdir(), 'lab-release-'))
    const file = (path: string) => join(cwd, path)
    const write = (path: string, data: string) => writeFileSync(file(path), data, { mode: 0o755 })
    const read = (path: string) => readFileSync(file(path), 'utf8')
    const git = (...args: string[]) =>
      execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim()
    try {
      git('init', '-b', 'main')
      git('config', 'user.email', 'test@example.com')
      git('config', 'user.name', 'Test')
      git('config', 'commit.gpgsign', 'false')
      git('init', '--bare', 'remote.git')
      git('remote', 'add', 'origin', file('remote.git'))
      write('package.json', '{"version":"1.0.0"}')
      git('add', 'package.json')
      git('commit', '-m', 'feat: first feature')
      git('push', 'origin', 'main')
      write(
        'gh',
        `#!/usr/bin/env node
 const fs=require('node:fs')
 const args=process.argv.slice(2)
 let data=fs.existsSync('state')?JSON.parse(fs.readFileSync('state')):[]
 let release=data[0]
 if(args.includes('--slurp')){console.log(JSON.stringify([data]));process.exit()}
 if(args[0]==='release'){
   if(process.env.INTERRUPT && release.assets.length===1)process.exit(1)
   const name=args[3].split('/').pop()
   const digest='sha256:'+require('node:crypto').createHash('sha256').update(fs.readFileSync(args[3])).digest('hex')
   release.assets.push({name,digest,state:'uploaded'})
 } else if(args.includes('draft=true')){
   release={assets:[],id:1}
   for(const arg of args.filter(a=>a.includes('='))){
     const index=arg.indexOf('=')
     release[arg.slice(0,index)]=arg.slice(index+1)
   }
   release.draft=true
   data.push(release)
 } else if(args.includes('PATCH'))release.draft=false
 fs.writeFileSync('state',JSON.stringify(data))
 console.log(JSON.stringify(release))
 `
      )
      const env = {
        ...process.env,
        PATH: cwd + ':' + process.env.PATH,
        GITHUB_OUTPUT: file('output'),
        GITHUB_STEP_SUMMARY: file('summary'),
        GITHUB_SHA: git('rev-parse', 'HEAD'),
        GITHUB_RUN_ID: '42',
        GITHUB_REPOSITORY: 'test/lab',
        BUMP: 'patch',
        MODE: 'new',
        ARTIFACT_RUN: '42',
        VERSION: '1.0.1',
        INTERRUPT: '1'
      }
      const run = (script = 'prepare') =>
        execFileSync(process.execPath, [resolve('scripts/github/' + script + '.mjs')], {
          cwd,
          env,
          stdio: 'pipe'
        })
      run()
      expect(read('output')).toContain('version=1.0.1')
      expect(read('summary')).toContain('新增功能')
      expect(git('tag')).toBe('')
      expect(git('diff')).toBe('')
      mkdirSync(file('downloads'))
      for (const target of [
        'mac-x64',
        'mac-arm64',
        'mac-universal',
        'win-arm64',
        'win-x64',
        'linux-x64',
        'linux-arm64'
      ]) {
        const formats = target.startsWith('mac')
          ? ['zip', 'dmg']
          : target.startsWith('win')
            ? ['exe']
            : ['deb', 'AppImage']
        const lines = formats.map((ext) => {
          const name = 'ElectronLab-1.0.1-' + target + '.' + ext
          write('downloads/' + name, name)
          return createHash('sha256').update(name).digest('hex') + '  ' + name
        })
        write('downloads/' + target + '.sha256', lines.join('\n'))
      }
      const asset = 'downloads/ElectronLab-1.0.1-win-x64.exe'
      const original = read(asset)
      write(asset, 'corrupt')
      expect(() => run('publish')).toThrow(/Checksum mismatch/)
      write(asset, original)
      const sha = env.GITHUB_SHA
      env.GITHUB_SHA = 'stale'
      expect(() => run('publish')).toThrow(/main advanced/)
      env.GITHUB_SHA = sha
      expect(() => run('publish')).toThrow()
      expect(git('tag')).toBe('v1.0.1')
      expect(JSON.parse(read('state'))[0].assets).toHaveLength(1)
      expect(git('rev-parse', 'origin/main')).toBe(git('rev-parse', 'v1.0.1^{}'))
      env.INTERRUPT = ''
      env.MODE = 'resume'
      run()
      expect(read('output')).toContain('mode=resume')
      run('publish')
      const [published] = JSON.parse(read('state'))
      expect(published.draft).toBe(false)
      expect(published.assets).toHaveLength(13)
      run()
      expect(read('output')).toContain('mode=skip')
      write('app', 'new')
      git('add', 'app')
      git('commit', '-m', 'fix: second change')
      env.BUMP = 'minor'
      run()
      expect(read('output')).toContain('version=1.1.0')
      expect(read('summary')).toContain('compare/v1.0.1...v1.1.0')
      git('tag', 'v1.1.0')
      expect(() => run()).toThrow(/stable tags/)
    } finally {
      rmSync(cwd, { recursive: true, force: true })
    }
  },
  30000
)
