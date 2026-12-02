import { useEffect, useRef } from 'react'
import type { EventChannel, EventPayload } from '@shared/ipc-contract'

/**
 * 订阅主进程推送的 IPC 事件
 * mount 时自动订阅，unmount 时自动取消
 *
 * @param channel 事件通道名（受契约类型约束）
 * @param callback 收到事件时的回调
 */
export function useIpcEvent<C extends EventChannel>(
  channel: C,
  callback: (payload: EventPayload<C>) => void
): void {
  const callbackRef = useRef(callback)
  callbackRef.current = callback

  useEffect(() => {
    const unsubscribe = window.api.on(channel, (payload) => {
      callbackRef.current(payload)
    })
    return unsubscribe
  }, [channel])
}
