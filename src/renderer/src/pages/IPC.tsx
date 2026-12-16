// Compare request replies, shared broadcasts and main-process input validation.
import { useState } from 'react'
import { Card, Input, Button, Flex } from 'antd'
import { api, useAction, useLive } from '../ui'
import Logs from './Logs'

export default function IPC() {
  const [text, set] = useState('Hello, Electron!')
  const [reply, result] = useState<string>()
  const [validation, report] = useState('')
  const count = useLive(api.counter.get, api.counter.onChange)
  const run = useAction()

  async function checkLimit() {
    const sample = 'a'.repeat(4096)
    report('')
    if ((await api.echo(sample)) !== sample) {
      report('4096 字符回显不一致')
      return
    }
    try {
      await api.echo(sample + 'a')
      report('异常：4097 字符也被接受')
    } catch (error) {
      const message = error instanceof Error ? error.message : '请求失败'
      report('4096 字符回显成功，4097 字符返回 ' + message)
    }
  }

  return (
    <>
      <Card title="进程通信">
        <Flex vertical gap={16}>
          <Input aria-label="消息" value={text} maxLength={240} onChange={(e) => set(e.target.value)} />
          <Flex gap={10} wrap>
            <Button type="primary" onClick={() => run(async () => result(await api.echo(text)))}>
              请求响应 · invoke
            </Button>
            <Button disabled={!text.trim()} onClick={() => run(() => api.system.showNotification(text))}>
              单向通知 · send
            </Button>
            <Button onClick={() => run(api.counter.increment)}>广播计数 +1</Button>
          </Flex>
          <details>
            <summary>如何读懂下方的 IPC 记录？</summary>
            <p>
              窗口通过 Preload 调用主进程。ipc:echo 只向发起窗口返回文本，system:notify
              单向发送，不等待系统回执。
            </p>
            <p>
              点击加一时，主进程处理 counter:increment，先向所有窗口广播
              counter:changed，再向发起窗口返回计数。
            </p>
            <p>记录按最新在前排列。请求耗时在处理完成后写入，所以加一请求显示在对应广播的上方。</p>
          </details>
          <div>所有窗口共享计数：{count ?? '–'}</div>
          {reply !== undefined && <div>主进程返回（仅本窗口）　{reply || '空字符串'}</div>}
          <Flex gap={10} align="center" wrap>
            <Button onClick={() => run(checkLimit)}>验证参数上限</Button>
            <span role="status">{validation || '使用固定样本测试 ipc:echo 的 4096 字符限制'}</span>
          </Flex>
        </Flex>
      </Card>
      <Logs ipc />
    </>
  )
}
