import { app, BrowserWindow, ipcMain, Menu, nativeTheme } from 'electron'
import { IPC } from '../shared/ipc'
import { connectWindow } from './ipc'
import { Settings } from './settings'
import { applyTheme, updateWindowBackgrounds, windowBackgroundColor } from './theme'
import { join } from 'node:path'

// 测试用：隔离设置目录，避免端到端测试改写真实设置
if (process.env.INKLINE_USER_DATA) app.setPath('userData', process.env.INKLINE_USER_DATA)

function createWindow(settings: Settings): void {
  const win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 1100, minHeight: 700,
    titleBarStyle: 'hiddenInset', backgroundColor: windowBackgroundColor(),
    webPreferences: { preload: join(import.meta.dirname, '../preload/index.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  })
  connectWindow(win, settings)
  guardUnsavedOnClose(win)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  // 禁止跳到别的页面，但允许刷新当前页（location.reload / Cmd+R）
  win.webContents.on('will-navigate', (event, url) => {
    if (url !== win.webContents.getURL()) event.preventDefault()
  })
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(join(import.meta.dirname, '../renderer/index.html'))
}

let quitting = false
app.on('before-quit', () => { quitting = true })

// 关窗/退出前先让界面把防抖中的内容写盘（最多等 2 秒），避免最后几个字丢失
function guardUnsavedOnClose(win: BrowserWindow): void {
  let flushed = false
  win.on('close', event => {
    if (flushed || win.webContents.isCrashed()) return
    event.preventDefault()
    const wasQuitting = quitting
    quitting = false
    const done = (): void => {
      if (flushed) return
      flushed = true
      clearTimeout(timer)
      ipcMain.removeListener(IPC.flushDone, onDone)
      if (wasQuitting) app.quit()
      else if (!win.isDestroyed()) win.close()
    }
    const onDone = (e: Electron.IpcMainEvent): void => { if (e.sender === win.webContents) done() }
    const timer = setTimeout(done, 2000)
    ipcMain.on(IPC.flushDone, onDone)
    win.webContents.send(IPC.evtFlushRequest)
  })
}

app.whenReady().then(() => {
  const settings = new Settings(app.getPath('userData'))
  applyTheme(settings.get().theme)
  nativeTheme.on('updated', updateWindowBackgrounds)
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' }, { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' }
  ]))
  createWindow(settings)
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(settings) })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
