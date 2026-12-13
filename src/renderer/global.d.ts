import type { DesktopAPI } from '../preload/index'
declare global {
  interface Window {
    desktop: DesktopAPI
  }
}
