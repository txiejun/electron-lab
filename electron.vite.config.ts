import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { visualizer } from 'rollup-plugin-visualizer'
import { resolve } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { macDevExecutable } from './scripts/mac-dev'

// 开发时保留局部变量名，让调试器可以按 TypeScript 源码中的名称取值。
const createConfig = (common: { minify: boolean; sourcemap: boolean }) => defineConfig({
  main: {
    build: {
      ...common,
      rollupOptions: {
        input: { index: resolve('src/main/index.ts'), worker: resolve('src/main/workers/worker.ts') },
        output: { format: 'es', entryFileNames: '[name].js' }
      }
    }
  },
  preload: {
    build: {
      ...common,
      externalizeDeps: false,
      rollupOptions: {
        input: resolve('src/preload/index.ts'),
        output: { format: 'cjs', entryFileNames: 'index.cjs' }
      }
    }
  },
  renderer: {
    base: './',
    plugins: [
      react(),
      {
        // rc-util also creates temporary styles outside ConfigProvider (e.g. feature detection).
        name: 'rc-style-nonce',
        apply: 'build',
        transform(code, id) {
          if (id.endsWith('/@rc-component/util/es/Dom/dynamicCSS.js'))
            return code.replace(
              "const styleNode = document.createElement('style');",
              `$& styleNode.nonce = document.querySelector('meta[name=csp-nonce]')?.content || '';`
            )
        }
      },
      visualizer({ filename: 'reports/bundle.html', gzipSize: true }),
      {
        name: 'size-detail',
        generateBundle(_, bundle) {
          mkdirSync('reports', { recursive: true })
          const chunks = Object.values(bundle).flatMap((b) =>
            b.type === 'chunk'
              ? [
                  {
                    name: b.fileName,
                    entry: b.isEntry,
                    imports: b.imports,
                    modules: Object.entries(b.modules)
                      .filter(([, m]) => m.renderedLength)
                      .map(([id, m]) => [
                        id.split('node_modules/').at(-1)!.replace(process.cwd(), '.'),
                        m.renderedLength
                      ])
                  }
                ]
              : []
          )
          writeFileSync('reports/modules.json', JSON.stringify(chunks))
        }
      }
    ],
    build: { ...common, cssCodeSplit: true, chunkSizeWarningLimit: 1500 }
  }
})

export default defineConfig(({ command }) => {
  if (command === 'serve' && process.platform === 'darwin' && !process.env.ELECTRON_EXEC_PATH)
    process.env.ELECTRON_EXEC_PATH = macDevExecutable()
  const dev = command === 'serve'
  return createConfig({ minify: !dev, sourcemap: dev })
})
