// Desktop actions and user-selected text preview.
import { useState, useEffect } from 'react'
import { Card, Button, Input, Flex } from 'antd'
import { api, useAction } from '../ui'
export default function Desktop({ request }: { request: number }) {
  const [text, set] = useState('Hello, Electron!'),
    [file, show] = useState<{ name: string; text: string } | null>(null)
  const run = useAction()
  const open = () => run(async () => show(await api.system.openTextFile()))
  useEffect(() => {
    if (request) void open()
  }, [request])
  return (
    <>
      <Card title="窗口与系统">
        <Flex gap={12} wrap>
          <Button onClick={() => run(api.window.openNew)}>新建窗口</Button>
          <Button onClick={() => run(api.window.hide)}>隐藏主窗口至托盘</Button>
          <Button onClick={() => run(api.system.openSite)}>Electron 官网 ↗</Button>
        </Flex>
      </Card>
      <Card title="剪贴板与通知">
        <Flex vertical gap={16}>
          <Input.TextArea maxLength={4096} value={text} onChange={(e) => set(e.target.value)} />
          <Flex gap={12}>
            <Button onClick={() => run(() => api.system.copyText(text), '已复制')}>复制文本</Button>
            <Button onClick={() => run(async () => set(await api.system.readText()))}>粘贴</Button>
            <Button
              disabled={!text.trim() || text.length > 240}
              onClick={() => run(() => api.system.showNotification(text))}
            >
              发送通知
            </Button>
          </Flex>
        </Flex>
      </Card>
      <Card
        title="本地文本预览"
        extra={
          <Button type="primary" onClick={open}>
            选择文件
          </Button>
        }
      >
        {file ? (
          <>
            {file.name}
            <pre>
              {file.text.slice(0, 20000)}
              {file.text.length > 20000 ? '…（仅显示前两万字符）' : ''}
            </pre>
          </>
        ) : (
          '支持 UTF-8 编码的 TXT、MD、CSV、JSON 和 LOG，最大 2 MiB。'
        )}
      </Card>
    </>
  )
}
