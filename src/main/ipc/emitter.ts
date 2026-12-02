import { BrowserWindow } from 'electron'
import type { EventChannel, EventPayload } from '@shared/ipc-contract'

/**
 * 类型安全的事件推送器
 * 向所有渲染进程窗口推送事件，payload 类型受契约约束
 */
export function emitToRenderer<C extends EventChannel>(channel: C, payload: EventPayload<C>): void {
  const windows = BrowserWindow.getAllWindows()
  for (const win of windows) {
    if (!win.isDestroyed()) {
      win.webContents.send(channel, payload)
    }
  }
}
