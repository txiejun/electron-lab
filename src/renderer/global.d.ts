/**
 * 声明预加载脚本注入的桌面接口类型。
 */
import type { DesktopAPI } from '../preload/index'
declare global {
  interface Window {
    desktop: DesktopAPI
  }
}
