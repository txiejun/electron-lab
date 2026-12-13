import { useState } from 'react'
import { Card, Input, Button, Flex } from 'antd'
import { api, useAction } from '../ui'
import Logs from './Logs'
export default function IPC() {
  const [text, set] = useState('Hello, Electron!'),
    [reply, result] = useState('')
  const run = useAction()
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
          {reply && <div>主进程返回　{reply}</div>}
        </Flex>
      </Card>
      <Logs ipc />
    </>
  )
}
