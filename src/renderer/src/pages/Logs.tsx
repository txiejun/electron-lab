// Show recent activity, including IPC failures without a direction arrow.
import { useState, useEffect } from 'react'
import { Card, Input, Button, Flex, Select } from 'antd'
import { api, useAction } from '../ui'
import type { RecordLine } from '../../../shared/contracts'
export default function Logs({ ipc = false }: { ipc?: boolean }) {
  const [lines, set] = useState<RecordLine[]>([]),
    [query, filter] = useState(''),
    [level, select] = useState('all')
  const run = useAction()
  useEffect(() => {
    let live = true
    const off = api.logs.onLine((l) => set((old) => [...old.slice(-249), l]))
    void api.logs.list().then((v) => {
      if (live) set(v)
    })
    return () => {
      live = false
      off()
    }
  }, [])
  return (
    <Card
      title={ipc ? 'IPC 通信记录' : '最近 250 条记录'}
      extra={<Button onClick={() => run(api.logs.open)}>打开日志目录</Button>}
    >
      <Flex gap={12}>
        <Input allowClear placeholder="筛选通道或事件" onChange={(e) => filter(e.target.value)} />
        <Select
          value={level}
          style={{ width: 130 }}
          onChange={select}
          options={['all', 'info', 'warn', 'error'].map((value) => ({
            value,
            label: value === 'all' ? '全部' : value
          }))}
        />
      </Flex>
      <pre>
        {lines
          .filter(
            (l) =>
              (!ipc ||
                /^(Renderer → Main|Main → Renderer|拒绝请求 |调用失败 |system:notify )/.test(l.text)) &&
              (level === 'all' || l.level === level) &&
              l.text.toLowerCase().includes(query.toLowerCase())
          )
          .reverse()
          .map((l) => [l.time, l.level, l.text].join('  '))
          .join('\n') || '暂无匹配记录'}
      </pre>
    </Card>
  )
}
