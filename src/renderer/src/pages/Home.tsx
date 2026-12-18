/**
 * 展示运行环境、跨窗口计数器和常用桌面操作。
 */
import { Button, Card } from 'antd'
import {
  PlusOutlined,
  MinusOutlined,
  ReloadOutlined,
  BellOutlined,
  FolderOpenOutlined,
  CopyOutlined,
  BlockOutlined,
  ArrowRightOutlined
} from '@ant-design/icons'
import { api, useLive, useAction } from '../ui'
import type { Info } from '../../../shared/contracts'
import shared from '../app.module.css'
import s from './home.module.css'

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
export default function Home({ info, open }: { info: Info; open: () => void }) {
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
          <div className={shared.kicker}>DESKTOP PLAYGROUND</div>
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
        <div className={shared.row}>
          <h3>IPC 计数器</h3>
          <span className={shared.synced}>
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
          <button className={shared.action} key={label} onClick={fn}>
            <Icon />
            {label}
            <ArrowRightOutlined />
          </button>
        ))}
      </div>
    </>
  )
}
