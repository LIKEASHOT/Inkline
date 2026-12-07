// 逐句 · 共享数据模型（main / preload / renderer 三方共用，修改需先对齐 docs/SPEC.md）

/** 句子 id：`p<段号>.s<句号>`，例如 p1.s1、p2.s3。段号、句号从 1 开始，可带小写字母后缀（p1.s2a）用于插入。 */
export type SentenceId = string

/** 章节 id，例如 abstract / intro / related / method / experiments / conclusion */
export type SectionId = string

// ───────── 论文配置：<paperDir>/inkline.yaml ─────────

export type VenuePreset = 'conf-8' | 'conf-9' | 'journal' | 'custom'

export interface SectionConfig {
  id: SectionId
  /** 显示标题，例如 "Abstract" */
  title: string
  /** 句槽模板 key，对应 resources/templates/<template>.yaml；缺省等于 id */
  template?: string
}

export interface PaperConfig {
  title: string
  venue: VenuePreset
  /** 正文页数上限（不含参考文献），conf-8 默认 8 */
  pageLimit: number
  sections: SectionConfig[]
  // 预留（v0.2 英文阶段）：export、translate 配置。v0.1 读到时原样保留，不要删除未知字段。
}

// ───────── 参考稿：<paperDir>/reference/<section>.md（外部 Agent 写，App 只读） ─────────

export interface RefSentence {
  id: SentenceId
  /** 句槽标签，例如 task / motivation / method / contribution / result；可缺省 */
  slot?: string
  /** 中文参考文本（锚点之间的内容，去首尾空白，多行以单个空格连接） */
  text: string
  /** text 的短哈希（sha1 前 12 位），用于判断“参考已变更” */
  hash: string
}

export interface ParsedReference {
  sectionId: SectionId
  /** 文件是否存在 */
  exists: boolean
  sentences: RefSentence[]
  /** 没有锚点的文本（文件开头、或整份文件没有锚点时），整块显示 */
  unanchored: string[]
  /** 解析警告：重复 id、非法锚点等 */
  warnings: string[]
  /** 文件最后修改时间（ms） */
  mtimeMs: number | null
}

// ───────── 我的稿：<paperDir>/mine/<section>.json（App 写，外部 Agent 只读） ─────────

export interface MineSentence {
  id: SentenceId
  /** 我手打的中文 */
  zh: string
  /** 我开始写这句时，参考中文的 hash；与当前参考 hash 不同即“参考已变更” */
  zhRefHash?: string
  /** 统计：手打字符数、被拦截的粘贴次数 */
  stats?: { typed: number; pasteBlocked: number; /** 允许粘贴时粘进来的字数 */ pasted?: number }
  /** 预留（v0.2 英文阶段）：en、enRefZhHash。v0.1 不读不写，但保存时须原样保留已有字段。 */
  en?: string
  updatedAt: number
}

export interface MineSection {
  version: 1
  sectionId: SectionId
  sentences: MineSentence[]
}

// ───────── 章节整体状态 ─────────

export interface SectionState {
  sectionId: SectionId
  reference: ParsedReference
  mine: MineSection
}

export interface PaperSnapshot {
  dir: string
  config: PaperConfig
  sections: SectionState[]
}

// ───────── 句槽模板：resources/templates/<key>.yaml ─────────

export interface SlotDef {
  key: string
  label: string
  /** 这句该写什么（导师规范） */
  hint: string
}

export interface SlotTemplate {
  key: string
  title: string
  /** 本章节的写作要点 */
  guidance: string[]
  slots: SlotDef[]
}

// ───────── 应用设置：<userData>/settings.json ─────────

export interface AppSettings {
  recentPapers: string[]
  lastPaper?: string
  /** 界面主题；默认 'light'。main 侧同步 nativeTheme.themeSource（标题栏、滚动条、原生控件跟着变） */
  theme?: 'light' | 'dark' | 'system'
  /** 是否允许在我的输入框粘贴；默认 false（禁止） */
  allowPaste?: boolean
  /** 写作模式，v0.1 只有对照模式 */
  mode: 'compare'
}

// ───────── 事件 ─────────

export interface ReferenceChangedEvent {
  sectionId: SectionId
  reference: ParsedReference
}

export interface ExportResult {
  /** 写出的文件绝对路径 */
  path: string
  /** 统计：总句数、已写句数、参考已变更句数 */
  total: number
  written: number
  stale: number
}
