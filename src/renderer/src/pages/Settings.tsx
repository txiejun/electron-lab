/**
 * 编辑主题、托盘和全局快捷键设置。
 */
import { Card, Switch, Radio, Form } from 'antd'
import { api, useAction } from '../ui'
import type { Info, Settings as Prefs } from '../../../shared/contracts'
export default function Settings({ info }: { info: Info }) {
  const run = useAction(),
    prefs = info.settings
  const save = (patch: Partial<Prefs>) => run(() => api.system.save({ ...prefs, ...patch }))
  return (
    <Card title="应用偏好">
      <Form layout="vertical">
        <Form.Item label="外观">
          <Radio.Group
            optionType="button"
            buttonStyle="solid"
            value={prefs.theme}
            onChange={(e) => save({ theme: e.target.value })}
            options={[
              { value: 'system', label: '跟随系统' },
              { value: 'light', label: '浅色' },
              { value: 'dark', label: '深色' }
            ]}
          />
        </Form.Item>
        <Form.Item label="紧凑控件">
          <Switch checked={prefs.compact} onChange={(compact) => save({ compact })} />
        </Form.Item>
        <Form.Item label="关闭主窗口时隐藏至托盘" extra="关闭此项后，关闭主窗口将退出应用。">
          <Switch checked={prefs.tray} onChange={(tray) => save({ tray })} />
        </Form.Item>
        <Form.Item
          label="全局唤起快捷键"
          extra={
            (info.platform === 'darwin' ? '⌘' : 'Ctrl') +
            ' + Shift + H　' +
            (info.shortcut ? '已注册' : prefs.shortcut ? '注册失败，请检查快捷键冲突' : '已关闭')
          }
        >
          <Switch checked={prefs.shortcut} onChange={(shortcut) => save({ shortcut })} />
        </Form.Item>
      </Form>
    </Card>
  )
}
