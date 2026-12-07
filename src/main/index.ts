import { app, BrowserWindow, Menu } from 'electron'
import { connectWindow } from './ipc'
import { join } from 'node:path'

// 测试用：隔离设置目录，避免端到端测试改写真实设置
if (process.env.ZHUJU_USER_DATA) app.setPath('userData', process.env.ZHUJU_USER_DATA)

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 1100, minHeight: 700,
    titleBarStyle: 'hiddenInset', backgroundColor: '#F5F1E8',
    webPreferences: { preload: join(import.meta.dirname, '../preload/index.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  })
  connectWindow(win)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  // 禁止跳到别的页面，但允许刷新当前页（location.reload / Cmd+R）
  win.webContents.on('will-navigate', (event, url) => {
    if (url !== win.webContents.getURL()) event.preventDefault()
  })
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(join(import.meta.dirname, '../renderer/index.html'))
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' }, { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' }
  ]))
  createWindow()
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
