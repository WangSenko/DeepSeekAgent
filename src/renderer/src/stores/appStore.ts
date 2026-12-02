import { create } from 'zustand'

interface AppState {
  appName: string
  version: string
  setAppName: (name: string) => void
}

export const useAppStore = create<AppState>((set) => ({
  appName: 'DeepSeekAgent',
  version: '0.1.0',
  setAppName: (name) => set({ appName: name })
}))
