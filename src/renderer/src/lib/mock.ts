// 浏览器里单独跑 renderer 时用的模拟后端（没有 window.longhand）。
import type { LonghandApi } from '@shared/ipc'
import type {
  AppSettings,
  MineSection,
  PaperConfig,
  ParsedReference,
  ReferenceChangedEvent,
  RefSentence,
  SectionState,
  SlotTemplate
} from '@shared/model'

function h(s: string): string {
  let x = 0
  for (const c of s) x = (x * 31 + c.charCodeAt(0)) >>> 0
  return x.toString(16).padStart(12, '0').slice(0, 12)
}

function ref(id: string, text: string, slot?: string): RefSentence {
  return { id, text, slot, hash: h(text) }
}

const SAMPLE: Record<string, { sentences: RefSentence[]; unanchored?: string[] }> = {
  abstract: {
    sentences: [
      ref('p1.s1', '长文档问答（Long-document QA）要求模型在数万词元的上下文中定位并整合分散的证据。', 'task'),
      ref('p1.s2', '然而，现有的检索增强方法通常将文档切分为固定长度的片段，破坏了跨片段的语义依赖，导致多跳推理失败。', 'motivation'),
      ref('p1.s3', '为此，本文提出一种结构感知的检索框架 StructRAG，在检索前先构建文档的层次化结构图。', 'method'),
      ref('p1.s4', '首先，我们设计了结构图构建模块，将章节、段落与实体之间的从属关系显式建模，从而保留跨片段依赖。', 'contribution'),
      ref('p1.s5', '其次，我们提出图上路径检索策略，使模型能够沿结构图逐步聚合多跳证据。', 'contribution'),
      ref('p1.s6', '在三个长文档基准上的实验表明，StructRAG 相比最优基线平均提升 4.2 个 F1 点。', 'result')
    ]
  },
  intro: {
    sentences: [
      ref('p1.s1', '大语言模型（Large Language Models, LLMs）在开放域问答上取得了显著进展。', 'background'),
      ref('p1.s2', '但当输入扩展到整本书或长篇报告时，模型的表现明显下降。', 'problem'),
      ref('p2.s1', '本文的主要贡献如下：', 'contribution'),
      ref('p2.s2', '我们指出固定长度切分是长文档检索中多跳推理失败的关键原因。', 'contribution')
    ]
  },
  related: {
    sentences: [],
    unanchored: ['（项目对话写的这段还没有分句锚点，所以整块显示。）\n检索增强生成方面，已有工作主要关注检索器的训练……']
  }
}

const TEMPLATES: SlotTemplate[] = [
  {
    key: 'abstract',
    title: '摘要',
    guidance: [
      '第一句介绍 task；第二句指出 related works 的缺点（motivation）。',
      '第三句概括本文方法；之后 2–3 句展开贡献点，每条对应一个缺点。',
      '最后一句给实验效果，突出的结果直接写定量指标。'
    ],
    slots: [
      { key: 'task', label: '任务', hint: '一句话介绍研究的任务及其重要性。' },
      { key: 'motivation', label: '现有缺点', hint: '指出现有方法的关键缺点，这就是本文的动机。' },
      { key: 'method', label: '方法概述', hint: '一句话总结本文方法的核心思想。' },
      { key: 'contribution', label: '贡献点', hint: '具体说明一个贡献，并说明它如何解决前文的某个缺点。' },
      { key: 'result', label: '实验效果', hint: '总结实验结论，结果突出时直接写数字。' }
    ]
  }
]

export function createMockApi(): LonghandApi {
  const listeners = new Set<(e: ReferenceChangedEvent) => void>()
  let settings: AppSettings = { recentPapers: [], mode: 'compare' }
  const config: PaperConfig = {
    title: '结构感知的长文档检索（示例）',
    venue: 'conf-8',
    pageLimit: 8,
    sections: [
      { id: 'abstract', title: 'Abstract' },
      { id: 'intro', title: 'Introduction' },
      { id: 'related', title: 'Related Works' },
      { id: 'method', title: 'Method' },
      { id: 'experiments', title: 'Experiments' },
      { id: 'conclusion', title: 'Conclusion' }
    ]
  }
  const mine = new Map<string, MineSection>()
  const refs = new Map<string, ParsedReference>()
  for (const s of config.sections) {
    const sample = SAMPLE[s.id]
    refs.set(s.id, {
      sectionId: s.id,
      exists: !!sample,
      sentences: sample?.sentences ?? [],
      unanchored: sample?.unanchored ?? [],
      warnings: [],
      mtimeMs: sample ? Date.now() : null
    })
    mine.set(s.id, { version: 1, sectionId: s.id, sentences: [] })
  }
  const state = (id: string): SectionState => ({ sectionId: id, reference: refs.get(id)!, mine: mine.get(id)! })
  const snapshot = () => ({ dir: '/mock/paper', config, sections: config.sections.map((s) => state(s.id)) })

  // 控制台里调用 __longhandMock.changeRef() 模拟项目对话改了参考稿
  ;(window as unknown as Record<string, unknown>).__longhandMock = {
    changeRef() {
      const r = refs.get('abstract')!
      const sentences = r.sentences.map((x) =>
        x.id === 'p1.s2' ? ref('p1.s2', x.text.replace('导致多跳推理失败', '使跨段落的多跳推理难以完成'), x.slot) : x
      )
      const next = { ...r, sentences, mtimeMs: Date.now() }
      refs.set('abstract', next)
      listeners.forEach((cb) => cb({ sectionId: 'abstract', reference: next }))
    }
  }

  const delay = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 60))
  return {
    getSettings: () => delay(settings),
    updateSettings: async (patch) => (settings = { ...settings, ...patch }),
    pickPaperDir: () => delay('/mock/paper'),
    openPaper: () => delay(snapshot()),
    initPaper: (_dir, opts) => {
      config.title = opts.title
      config.venue = opts.venue
      return delay(snapshot())
    },
    updatePaperConfig: async (patch) => Object.assign(config, patch),
    getSection: (id) => delay(state(id)),
    saveMine: async (id, sentences) => {
      mine.set(id, { version: 1, sectionId: id, sentences })
    },
    exportDraft: async () => {
      let total = 0
      let written = 0
      for (const m of mine.values()) {
        total += m.sentences.length
        written += m.sentences.filter((s) => s.zh.trim()).length
      }
      return { path: '/mock/paper/export/draft-zh.md', total, written, stale: 0 }
    },
    getTemplates: () => delay(TEMPLATES),
    revealInFinder: async () => {},
    onReferenceChanged: (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    onFlushRequest: () => () => {}
  }
}
