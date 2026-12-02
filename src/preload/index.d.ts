import { ElectronAPI } from '@electron-toolkit/preload'
import type {
  InvokeChannel,
  InvokeRequest,
  InvokeResponse,
  EventChannel,
  EventPayload
} from '@shared/ipc-contract'

interface Api {
  /** 类型安全的 invoke 调用（renderer → main） */
  invoke<C extends InvokeChannel>(
    channel: C,
    ...args: InvokeRequest<C> extends void ? [] : [payload: InvokeRequest<C>]
  ): Promise<InvokeResponse<C>>

  /** 订阅主进程推送事件，返回 unsubscribe 函数 */
  on<C extends EventChannel>(channel: C, callback: (payload: EventPayload<C>) => void): () => void

  /** 取消订阅事件 */
  off<C extends EventChannel>(channel: C, callback: (payload: EventPayload<C>) => void): void

  /** 向后兼容：ping 快捷方法 */
  ping(): Promise<InvokeResponse<'app:ping'>>
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: Api
  }
}
