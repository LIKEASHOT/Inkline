// 逐句 · IPC 契约（v0.1：中文稿阶段）。renderer 只通过 window.longhand 访问主进程。
// main 侧在 src/main 实现每个 channel；preload 侧把它们包装成 LonghandApi。

import type {
  AppSettings,
  ExportResult,
  MineSentence,
  PaperConfig,
  PaperSnapshot,
  ReferenceChangedEvent,
  SectionId,
  SectionState,
  SlotTemplate,
  VenuePreset
} from './model'

export type Unsubscribe = () => void

export interface LonghandApi {
  // 设置
  getSettings(): Promise<AppSettings>
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>

  // 论文
  /** 弹出系统文件夹选择框，返回路径或 null */
  pickPaperDir(): Promise<string | null>
  /** 打开论文文件夹并开始监听 reference/；没有 longhand.yaml 时返回 null（由前端引导 initPaper） */
  openPaper(dir: string): Promise<PaperSnapshot | null>
  /** 在 dir 下创建 longhand.yaml、reference/、mine/、LONGHAND_PROTOCOL.md（不覆盖已有文件），然后打开 */
  initPaper(dir: string, opts: { title: string; venue: VenuePreset }): Promise<PaperSnapshot>
  updatePaperConfig(patch: Partial<PaperConfig>): Promise<PaperConfig>
  getSection(sectionId: SectionId): Promise<SectionState>

  /** 保存某章节我的稿（整章覆盖写，原子写入）。前端自行防抖（约 600ms）。 */
  saveMine(sectionId: SectionId, sentences: MineSentence[]): Promise<void>

  /** 把我的中文稿合并导出为 <paperDir>/export/draft-zh.md（给同组同学或项目对话看） */
  exportDraft(): Promise<ExportResult>

  // 模板
  getTemplates(): Promise<SlotTemplate[]>

  // 杂项
  revealInFinder(path: string): Promise<void>

  // 事件：reference/ 下文件新增/修改/删除后推送（防抖后）
  onReferenceChanged(cb: (e: ReferenceChangedEvent) => void): Unsubscribe
  /** 窗口关闭/退出前，主进程请求界面把未保存的内容写盘；cb 完成后主进程才关窗 */
  onFlushRequest(cb: () => Promise<void>): Unsubscribe
}

/** ipcMain.handle / ipcRenderer.invoke 的 channel 名 */
export const IPC = {
  getSettings: 'settings:get',
  updateSettings: 'settings:update',
  pickPaperDir: 'paper:pick',
  openPaper: 'paper:open',
  initPaper: 'paper:init',
  updatePaperConfig: 'paper:updateConfig',
  getSection: 'section:get',
  saveMine: 'mine:save',
  exportDraft: 'export:draft',
  getTemplates: 'templates:get',
  revealInFinder: 'shell:reveal',
  // main → renderer 事件
  evtReferenceChanged: 'evt:reference-changed',
  evtFlushRequest: 'evt:flush-request',
  flushDone: 'flush:done'
} as const

declare global {
  interface Window {
    longhand: LonghandApi
  }
}
