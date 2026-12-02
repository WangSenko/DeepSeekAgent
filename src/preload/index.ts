import { contextBridge, ipcRenderer } from 'electron'
import type {
  InvokeChannel,
  InvokeRequest,
  InvokeResponse,
  EventChannel,
  EventPayload
} from '@shared/ipc-contract'

/**
 * 事件订阅 listener 存储，用于支持 off 取消订阅
 */
const listenerMap = new Map<
  string,
  Map<(payload: never) => void, (event: Electron.IpcRendererEvent, ...args: unknown[]) => void>
>()

const api = {
  /**
   * 类型安全的 invoke 调用（renderer → main）
   */
  invoke<C extends InvokeChannel>(
    channel: C,
    ...args: InvokeRequest<C> extends void ? [] : [payload: InvokeRequest<C>]
  ): Promise<InvokeResponse<C>> {
    return ipcRenderer.invoke(channel, ...args) as Promise<InvokeResponse<C>>
  },

  /**
   * 订阅主进程推送事件（main → renderer）
   * 返回 unsubscribe 函数
   */
  on<C extends EventChannel>(channel: C, callback: (payload: EventPayload<C>) => void): () => void {
    const wrappedListener = (_event: Electron.IpcRendererEvent, payload: unknown): void => {
      callback(payload as EventPayload<C>)
    }

    if (!listenerMap.has(channel)) {
      listenerMap.set(channel, new Map())
    }
    listenerMap.get(channel)!.set(callback, wrappedListener)

    ipcRenderer.on(channel, wrappedListener)

    return () => {
      api.off(channel, callback)
    }
  },

  /**
   * 取消订阅事件
   */
  off<C extends EventChannel>(channel: C, callback: (payload: EventPayload<C>) => void): void {
    const channelListeners = listenerMap.get(channel)
    if (channelListeners) {
      const wrappedListener = channelListeners.get(callback)
      if (wrappedListener) {
        ipcRenderer.removeListener(channel, wrappedListener)
        channelListeners.delete(callback)
      }
    }
  },

  /**
   * 向后兼容：ping 快捷方法
   */
  ping(): Promise<InvokeResponse<'app:ping'>> {
    return ipcRenderer.invoke('app:ping') as Promise<InvokeResponse<'app:ping'>>
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-expect-error (define in dts)
  window.api = api
}
