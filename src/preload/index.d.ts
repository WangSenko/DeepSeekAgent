import { ElectronAPI } from '@electron-toolkit/preload'

interface Api {
  ping: () => Promise<string>
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: Api
  }
}
