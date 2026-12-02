/**
 * IPC 通道名称常量
 * 三端（main / preload / renderer）共享，避免通道名硬编码漂移
 */
export const IPC_CHANNELS = {
  /** 占位：渲染进程 ping 主进程，验证 IPC 链路 */
  PING: 'app:ping'
} as const

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS]

/**
 * IPC payload 类型骨架
 * M0.2 将填充完整通道定义
 */
export interface PingResponse {
  message: string
  timestamp: number
}
