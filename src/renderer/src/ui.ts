/**
 * 封装桌面状态订阅和异步操作提示。
 */
import { useEffect, useState } from 'react'
import { App } from 'antd'
export const api = window.desktop
export function useLive<T>(get: () => Promise<T>, subscribe: (cb: (s: T) => void) => () => void) {
  const [value, set] = useState<T>()
  useEffect(() => {
    let current = true
    // 先订阅再读取初值，收到事件后忽略迟到的初值。
    const off = subscribe((v) => {
      current = false
      set(v)
    })
    void get().then((v) => {
      if (current) set(v)
    })
    return () => {
      current = false
      off()
    }
  }, [get, subscribe])
  return value
}
export function useAction() {
  const { message } = App.useApp()
  return async (action: () => Promise<unknown>, success?: string) => {
    try {
      await action()
      if (success) void message.success(success)
    } catch (e) {
      void message.error(e instanceof Error ? e.message : '操作失败')
    }
  }
}
