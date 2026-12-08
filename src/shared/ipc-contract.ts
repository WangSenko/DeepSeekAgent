/**
 * IPC 契约类型系统
 * 三端（main / preload / renderer）共享，编译期保证通道名与 payload 类型一致
 */

// ============================================================
// Invoke 通道（renderer → main，请求-响应模式）
// ============================================================

/**
 * 所有 invoke 通道的类型映射
 * key = 通道名，value = { request: 请求类型; response: 响应类型 }
 * 后续各模块在此集中扩展通道定义
 */
export interface IpcInvokeMap {
  'app:ping': {
    request: void
    response: { message: string; timestamp: number }
  }
  'settings:get': {
    request: { key: string }
    response: { value: unknown }
  }
  'settings:set': {
    request: { key: string; value: unknown }
    response: { success: boolean }
  }
  // 密钥通道：只写不回显，契约层不提供任何返回 API Key 明文的通道
  'secret:has-key': {
    request: void
    response: { hasKey: boolean }
  }
  'secret:set-key': {
    request: { apiKey: string }
    response: { success: boolean }
  }
  'secret:clear-key': {
    request: void
    response: { success: boolean }
  }
}

// ============================================================
// Event 通道（main → renderer，推送模式）
// ============================================================

/**
 * 所有 event 通道的类型映射
 * key = 通道名，value = { payload: 事件载荷类型 }
 */
export interface IpcEventMap {
  'app:status': {
    payload: { status: string; detail?: string; timestamp: number }
  }
}

// ============================================================
// 辅助类型
// ============================================================

/** 所有已注册的 invoke 通道名联合类型 */
export type InvokeChannel = keyof IpcInvokeMap

/** 所有已注册的 event 通道名联合类型 */
export type EventChannel = keyof IpcEventMap

/** 获取指定 invoke 通道的请求类型 */
export type InvokeRequest<C extends InvokeChannel> = IpcInvokeMap[C]['request']

/** 获取指定 invoke 通道的响应类型 */
export type InvokeResponse<C extends InvokeChannel> = IpcInvokeMap[C]['response']

/** 获取指定 event 通道的 payload 类型 */
export type EventPayload<C extends EventChannel> = IpcEventMap[C]['payload']

// ============================================================
// 向后兼容（M0.1 占位常量，后续可移除）
// ============================================================

/** @deprecated 使用 InvokeChannel / EventChannel 类型代替 */
export const IPC_CHANNELS = {
  PING: 'app:ping' as const
}

/** @deprecated 使用 InvokeResponse<'app:ping'> 代替 */
export type PingResponse = InvokeResponse<'app:ping'>
