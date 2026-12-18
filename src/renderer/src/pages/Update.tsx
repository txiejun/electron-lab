/**
 * 展示更新状态并提供检查、下载和安装操作。
 */
import { useState, useEffect } from 'react'
import { Card, Button, Flex, Progress, Modal, Alert } from 'antd'
import { api, useAction, useLive } from '../ui'
import type { Info } from '../../../shared/contracts'
const labels = {
  idle: '尚未检查',
  checking: '正在检查',
  disabled: '更新已关闭',
  available: '发现新版本',
  latest: '已是最新版本',
  downloading: '正在下载',
  cancelled: '下载已取消',
  downloaded: '下载完成',
  installing: '正在安装',
  error: '更新失败'
}
const mb = (n = 0) => (n / 1048576).toFixed(2)
export default function Update({ info }: { info: Info }) {
  const state = useLive(api.updater.getState, api.updater.onStatus),
    run = useAction()
  const [prompt, show] = useState(false)
  useEffect(() => show(state?.status === 'downloaded'), [state?.status])
  if (!state) return null
  const { status, version, notes, percent, received, total, speed, message } = state
  const install = () => run(api.updater.install)
  return (
    <Card title={'当前版本 v' + info.version} extra={info.env + ' / ' + info.arch}>
      <Flex vertical gap={18}>
        <strong data-testid="update">
          {labels[status]} {version && 'v' + version}
        </strong>
        {notes && <pre>{notes}</pre>}
        {message && <Alert type={status === 'error' ? 'error' : 'info'} title={message} />}
        {status === 'downloading' && (
          <>
            <Progress percent={percent} />
            {mb(received)} / {mb(total)} MB　{mb(speed)} MB/s
          </>
        )}
        <Flex gap={12}>
          <Button
            type="primary"
            disabled={!['idle', 'error', 'latest', 'cancelled'].includes(status)}
            onClick={() => run(api.updater.check)}
          >
            {status === 'error' ? '重试' : '检查更新'}
          </Button>
          {status === 'available' && <Button onClick={() => run(api.updater.download)}>下载更新</Button>}
          {status === 'downloading' && <Button onClick={() => run(api.updater.cancel)}>取消下载</Button>}
          {status === 'downloaded' && <Button onClick={() => show(true)}>重启安装</Button>}
        </Flex>
        <Modal
          title="更新已就绪"
          open={prompt}
          onCancel={() => show(false)}
          cancelText="稍后安装"
          okText="立即重启"
          onOk={install}
        >
          安装将停止后台任务并关闭所有窗口。
        </Modal>
      </Flex>
    </Card>
  )
}
