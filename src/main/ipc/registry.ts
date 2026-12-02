import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import type { InvokeChannel, InvokeRequest, InvokeResponse } from '@shared/ipc-contract'

/**
 * 类型安全的 IPC handler 注册器
 * 包装 ipcMain.handle，通过泛型约束 handler 的参数和返回值类型
 */
export function registerHandler<C extends InvokeChannel>(
  channel: C,
  handler: (
    event: IpcMainInvokeEvent,
    payload: InvokeRequest<C>
  ) => InvokeResponse<C> | Promise<InvokeResponse<C>>
): void {
  ipcMain.handle(channel, (event, payload) => handler(event, payload))
}
