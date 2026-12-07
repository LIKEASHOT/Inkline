import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC, type LonghandApi } from '../shared/ipc'
import type { ReferenceChangedEvent } from '../shared/model'

const api: LonghandApi = {
  getSettings: () => ipcRenderer.invoke(IPC.getSettings),
  updateSettings: patch => ipcRenderer.invoke(IPC.updateSettings, patch),
  pickPaperDir: () => ipcRenderer.invoke(IPC.pickPaperDir),
  openPaper: dir => ipcRenderer.invoke(IPC.openPaper, dir),
  initPaper: (dir, opts) => ipcRenderer.invoke(IPC.initPaper, dir, opts),
  updatePaperConfig: patch => ipcRenderer.invoke(IPC.updatePaperConfig, patch),
  getSection: id => ipcRenderer.invoke(IPC.getSection, id),
  saveMine: (id, sentences) => ipcRenderer.invoke(IPC.saveMine, id, sentences),
  exportDraft: () => ipcRenderer.invoke(IPC.exportDraft),
  getTemplates: () => ipcRenderer.invoke(IPC.getTemplates),
  revealInFinder: path => ipcRenderer.invoke(IPC.revealInFinder, path),
  onReferenceChanged(cb) {
    const listener = (_event: IpcRendererEvent, change: ReferenceChangedEvent) => cb(change)
    ipcRenderer.on(IPC.evtReferenceChanged, listener)
    return () => { ipcRenderer.removeListener(IPC.evtReferenceChanged, listener) }
  },
  onFlushRequest(cb) {
    const listener = () => { cb().catch(() => {}).finally(() => ipcRenderer.send(IPC.flushDone)) }
    ipcRenderer.on(IPC.evtFlushRequest, listener)
    return () => { ipcRenderer.removeListener(IPC.evtFlushRequest, listener) }
  }
}

contextBridge.exposeInMainWorld('longhand', api)
