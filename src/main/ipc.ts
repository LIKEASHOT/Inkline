import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { join } from 'node:path'
import { IPC, type InklineApi } from '../shared/ipc'
import { PaperSession } from './paper'
import type { Settings } from './settings'
import { getTemplates } from './templates'
import { applyTheme } from './theme'

export function connectWindow(win: BrowserWindow, settings: Settings): void {
  const resources = app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources')
  const paper = new PaperSession(resources, settings, event => {
    if (!win.isDestroyed()) win.webContents.send(IPC.evtReferenceChanged, event)
  })
  type Requests = Omit<InklineApi, 'onReferenceChanged' | 'onFlushRequest'>
  const handlers: Requests = {
    getSettings: async () => settings.get(),
    updateSettings: async patch => {
      const updated = settings.update(patch)
      if ('theme' in patch) applyTheme(updated.theme)
      return updated
    },
    pickPaperDir: async () => {
      const result = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] })
      return result.canceled ? null : result.filePaths[0] ?? null
    },
    openPaper: dir => paper.open(dir),
    initPaper: (dir, opts) => paper.init(dir, opts),
    updatePaperConfig: async patch => paper.updateConfig(patch),
    getSection: async id => paper.section(id),
    saveMine: async (id, sentences) => paper.save(id, sentences),
    exportDraft: async () => paper.exportDraft(),
    getTemplates: async () => getTemplates(resources),
    revealInFinder: async path => shell.showItemInFolder(path)
  }

  // Preserve renderer request order across asynchronous opens and subsequent saves.
  let pending = Promise.resolve()
  for (const key of Object.keys(handlers) as (keyof Requests)[]) {
    const handler = handlers[key] as (...args: unknown[]) => Promise<unknown>
    ipcMain.handle(IPC[key], (event, ...args) => {
      if (win.isDestroyed() || event.senderFrame !== win.webContents.mainFrame) throw new Error('无效窗口')
      const result = pending.then(() => handler(...args))
      pending = result.then(() => {}, () => {})
      return result
    })
  }
  win.once('closed', () => {
    for (const key of Object.keys(handlers) as (keyof Requests)[]) ipcMain.removeHandler(IPC[key])
    void pending.then(() => paper.close()).catch(console.error)
  })
}
