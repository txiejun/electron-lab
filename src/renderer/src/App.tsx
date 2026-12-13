import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ConfigProvider, App, theme, Button, Spin, Alert, Card, Tooltip } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import {
  HomeOutlined,
  ApiOutlined,
  DesktopOutlined,
  ThunderboltOutlined,
  CloudDownloadOutlined,
  FileTextOutlined,
  SettingOutlined,
  PlusOutlined,
  MinusOutlined,
  ReloadOutlined,
  BellOutlined,
  FolderOpenOutlined,
  CopyOutlined,
  BlockOutlined,
  ArrowRightOutlined,
  SunOutlined,
  MoonOutlined
} from '@ant-design/icons'
import { api, useLive, useAction } from './ui'
import type { Info } from '../../shared/contracts'
import s from './app.module.css'
const IPC = lazy(() => import('./pages/IPC')),
  Desktop = lazy(() => import('./pages/Desktop')),
  Task = lazy(() => import('./pages/Task')),
  Update = lazy(() => import('./pages/Update')),
  Logs = lazy(() => import('./pages/Logs')),
  Settings = lazy(() => import('./pages/Settings'))
const nav = [
  ['首页', HomeOutlined],
  ['IPC 通信', ApiOutlined],
  ['桌面功能', DesktopOutlined],
  ['后台任务', ThunderboltOutlined],
  ['自动更新', CloudDownloadOutlined],
  ['运行日志', FileTextOutlined],
  ['设置', SettingOutlined]
] as const
class Boundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <Alert
        type="error"
        title="页面加载失败"
        action={<Button onClick={() => location.reload()}>重新加载</Button>}
      />
    ) : (
      this.props.children
    )
  }
}
function Orbit() {
  return (
    <svg viewBox="0 0 260 178" aria-hidden="true">
      <defs>
        <linearGradient id="ring" x2="1" y2="1">
          <stop stopColor="#a9dcff" />
          <stop offset=".6" stopColor="#538dff" />
          <stop offset="1" stopColor="#5455de" />
        </linearGradient>
        <radialGradient id="orb" cx=".3" cy=".22" r=".8">
          <stop stopColor="#c9fbff" />
          <stop offset=".55" stopColor="#609cff" />
          <stop offset="1" stopColor="#4347db" />
        </radialGradient>
      </defs>
      <g transform="translate(130 89) rotate(-14)">
        {[0, 60, 120].map((a, i) => (
          <g key={a} transform={`rotate(${a})`}>
            <ellipse rx="92" ry="33" stroke="url(#ring)" fill="none" strokeWidth="3" />
            <circle cx={i === 1 ? -92 : 92} r="6" fill="url(#orb)" />
          </g>
        ))}
        <circle r="19" fill="url(#orb)" />
      </g>
    </svg>
  )
}
function Home({ info, open }: { info: Info; open: () => void }) {
  const count = useLive(api.counter.get, api.counter.onChange),
    run = useAction()
  const actions = [
    ['发送通知', BellOutlined, () => run(() => api.system.showNotification('Hello, Electron!'))],
    ['打开文件', FolderOpenOutlined, open],
    ['复制文本', CopyOutlined, () => run(() => api.system.copyText('Hello, Electron!'), '已复制问候语')],
    ['新建窗口', BlockOutlined, () => run(api.window.openNew)]
  ] as const
  return (
    <>
      <section className={s.hero}>
        <div>
          <div className={s.kicker}>DESKTOP PLAYGROUND</div>
          <h1>Hello, Electron!</h1>
          <div>一个窗口，探索桌面应用的核心能力。</div>
        </div>
        <Orbit />
      </section>
      <div className={s.versions}>
        {[
          ['Electron', info.electron, '⚛'],
          ['Node.js', info.node, 'JS'],
          ['Chromium', info.chrome, '◉']
        ].map(([label, v, symbol]) => (
          <div className={s.version} key={label}>
            <i>{symbol}</i>
            <div>
              <small>{label}</small>
              <strong>v{v}</strong>
            </div>
          </div>
        ))}
      </div>
      <Card className={s.count}>
        <div className={s.row}>
          <h3>IPC 计数器</h3>
          <span className={s.synced}>
            <b />
            多窗口同步
          </span>
        </div>
        <div className={s.controls}>
          <Button
            aria-label="减少计数"
            size="large"
            icon={<MinusOutlined />}
            onClick={() => run(api.counter.decrement)}
          />
          <output data-testid="count">{count ?? '–'}</output>
          <Button
            aria-label="增加计数"
            type="primary"
            size="large"
            icon={<PlusOutlined />}
            onClick={() => run(api.counter.increment)}
          />
          <Button type="text" icon={<ReloadOutlined />} onClick={() => run(api.counter.reset)}>
            重置
          </Button>
        </div>
      </Card>
      <h3>快捷操作</h3>
      <div className={s.actions}>
        {actions.map(([label, Icon, fn]) => (
          <button key={label} onClick={fn}>
            <Icon />
            {label}
            <ArrowRightOutlined />
          </button>
        ))}
      </div>
    </>
  )
}
function Panel({ info }: { info: Info }) {
  const [page, set] = useState(0),
    [fileRequest, request] = useState(0)
  const { message } = App.useApp(),
    run = useAction()
  useEffect(() => api.window.onNavigate(() => set(4)), [])
  useEffect(() => api.window.onWarning((text) => void message.warning(text)), [message])
  useEffect(() => {
    if (info.settings.shortcut && !info.shortcut)
      void message.warning('快捷键不可用，可通过托盘恢复窗口')
  }, [info.shortcut, info.settings.shortcut, message])
  const os = info.platform === 'darwin' ? 'macOS' : info.platform === 'win32' ? 'Windows' : info.platform
  return (
    <div className={s.shell} data-dark={info.dark}>
      <aside>
        <div className={s.brand}>
          <span>⚛</span>Electron<span>Lab</span>
        </div>
        <nav>
          {nav.map(([label, Icon], i) => (
            <button
              key={label}
              aria-current={i === page ? 'page' : undefined}
              onClick={() => {
                set(i)
                request(0)
              }}
            >
              <Icon />
              {label}
            </button>
          ))}
        </nav>
        <div className={s.foot}>
          <small>{info.env.toUpperCase()}</small>
          <div>v{info.version}</div>
        </div>
      </aside>
      <main>
        <header>
          <strong>{nav[page][0]}</strong>
          <div className={s.row}>
            <span className={s.synced}>
              <b />
              运行正常
            </span>
            <Tooltip title="切换主题">
              <Button
                aria-label="切换主题"
                type="text"
                icon={info.dark ? <SunOutlined /> : <MoonOutlined />}
                onClick={() =>
                  run(() => api.system.save({ ...info.settings, theme: info.dark ? 'light' : 'dark' }))
                }
              />
            </Tooltip>
          </div>
        </header>
        <article key={page}>
          <Boundary>
            <Suspense fallback={<Spin />}>
              {
                [
                  <Home
                    key="home"
                    info={info}
                    open={() => {
                      request(Date.now())
                      set(2)
                    }}
                  />,
                  <IPC key="ipc" />,
                  <Desktop key="desktop" request={fileRequest} />,
                  <Task key="task" />,
                  <Update key="update" info={info} />,
                  <Logs key="log" />,
                  <Settings key="settings" info={info} />
                ][page]
              }
            </Suspense>
          </Boundary>
        </article>
        <footer>
          <span>
            <b />
            主进程已连接
          </span>
          <span>
            {os}　{info.arch}
          </span>
        </footer>
      </main>
    </div>
  )
}
function Root() {
  const info = useLive(api.system.getInfo, api.system.onChange)
  if (!info) return <Spin fullscreen />
  const algorithm = [info.dark ? theme.darkAlgorithm : theme.defaultAlgorithm]
  if (info.settings.compact) algorithm.push(theme.compactAlgorithm)
  return (
    <ConfigProvider
      locale={zhCN}
      csp={{ nonce: document.querySelector<HTMLMetaElement>('meta[name=csp-nonce]')!.content }}
      theme={{
        algorithm,
        token: {
          colorPrimary: '#4369eb',
          borderRadius: 9,
          fontFamily: 'system-ui, sans-serif',
          colorBgContainer: info.dark ? '#1d2330' : '#fff'
        }
      }}
    >
      <App>
        <Panel info={info} />
      </App>
    </ConfigProvider>
  )
}
createRoot(document.getElementById('root')!).render(
  <Boundary>
    <Root />
  </Boundary>
)
