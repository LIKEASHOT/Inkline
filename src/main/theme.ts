import { BrowserWindow, nativeTheme } from 'electron'
import type { AppSettings } from '../shared/model'

export function windowBackgroundColor(): string {
  return nativeTheme.shouldUseDarkColors ? '#262624' : '#FAF7F2'
}

export function updateWindowBackgrounds(): void {
  const color = windowBackgroundColor()
  for (const win of BrowserWindow.getAllWindows()) win.setBackgroundColor(color)
}

export function applyTheme(theme: AppSettings['theme']): void {
  nativeTheme.themeSource = theme ?? 'light'
  updateWindowBackgrounds()
}
