/**
 * 挂载应用，管理主题、页面导航和加载失败时的恢复入口。
 */
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ConfigProvider, App, theme, Button, Spin, Alert, Tooltip } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import {
  HomeOutlined,
  ApiOutlined,
  DesktopOutlined,
  ThunderboltOutlined,
  CloudDownloadOutlined,
  FileTextOutlined,
  SettingOutlined,
  SunOutlined,
  MoonOutlined
} from '@ant-design/icons'
import { api, useLive, useAction } from './ui'
import type { Info } from '../../shared/contracts'
import s from './app.module.css'
import Home from './pages/Home'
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
