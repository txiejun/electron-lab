/**
 * 展示后台任务进度，支持取消和模拟失败。
 */
import { Card, Button, Flex, Progress } from 'antd'
import { api, useAction, useLive } from '../ui'
const labels = {
  idle: '等待启动',
  running: '运行中',
  done: '已完成',
  cancelled: '已取消',
  error: '工作进程异常退出'
}
export default function Task() {
  const task = useLive(api.task.getState, api.task.onProgress),
    run = useAction()
  const busy = task?.status === 'running'
  return (
    <Card title="独立工作进程">
      <Flex vertical gap={20}>
        <span>在 Utility Process 中执行分批计算。切换页面或打开新窗口，再回来查看进度。</span>
        <strong data-testid="task">{task && labels[task.status]}</strong>
        <Progress
          percent={task?.progress}
          status={task?.status === 'error' ? 'exception' : busy ? 'active' : undefined}
        />
        <Flex gap={12}>
          <Button type="primary" disabled={busy} onClick={() => run(() => api.task.start())}>
            启动任务
          </Button>
          <Button danger disabled={busy} onClick={() => run(() => api.task.start(true))}>
            模拟异常
          </Button>
          <Button disabled={!busy} onClick={() => run(() => api.task.cancel(task!.id))}>
            取消任务
          </Button>
        </Flex>
      </Flex>
    </Card>
  )
}
