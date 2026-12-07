import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { MineSentence, PaperSnapshot, SectionState, SlotTemplate, VenuePreset } from '@shared/model'
import { api, isMock } from './lib/api'
import { sectionProgress } from './lib/ids'
import { SectionView } from './components/SectionView'
import { applyTheme, initialTheme, type ThemePref } from './lib/theme'

const VENUES: { value: VenuePreset; label: string; pages: number }[] = [
  { value: 'conf-8', label: '会议 · 8 页', pages: 8 },
  { value: 'conf-9', label: '会议 · 9 页', pages: 9 },
  { value: 'journal', label: '期刊', pages: 14 },
  { value: 'custom', label: '自定义', pages: 8 }
]

type Phase =
  | { kind: 'loading' }
  | { kind: 'welcome' }
  | { kind: 'init'; dir: string }
  | { kind: 'paper' }

export function App() {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' })
  const [paper, setPaper] = useState<PaperSnapshot | null>(null)
  const [sections, setSections] = useState<Record<string, SectionState>>({})
  const [activeId, setActiveId] = useState<string>('abstract')
  const [templates, setTemplates] = useState<SlotTemplate[]>([])
  const [allowPaste, setAllowPaste] = useState(false)
  const [theme, setTheme] = useState<ThemePref>(initialTheme())
  const changeTheme = useCallback(async (t: ThemePref) => {
    setTheme(t)
    applyTheme(t)
    await api.updateSettings({ theme: t })
  }, [])
  const [toast, setToast] = useState<{ text: string; action?: { label: string; run(): void } } | null>(null)
  const toastTimer = useRef<number>(0)

  const showToast = useCallback((text: string, action?: { label: string; run(): void }) => {
    window.clearTimeout(toastTimer.current)
    setToast({ text, action })
    toastTimer.current = window.setTimeout(() => setToast(null), action ? 5000 : 1800)
  }, [])

  const loadPaper = useCallback(async (snap: PaperSnapshot) => {
    setPaper(snap)
    setSections(Object.fromEntries(snap.sections.map((s) => [s.sectionId, s])))
    setActiveId((cur) => (snap.config.sections.some((s) => s.id === cur) ? cur : snap.config.sections[0]?.id))
    setPhase({ kind: 'paper' })
    const settings = await api.getSettings()
    await api.updateSettings({
      lastPaper: snap.dir,
      recentPapers: [snap.dir, ...settings.recentPapers.filter((p) => p !== snap.dir)].slice(0, 10)
    })
  }, [])

  const openDir = useCallback(
    async (dir: string) => {
      const snap = await api.openPaper(dir)
      if (snap) await loadPaper(snap)
      else setPhase({ kind: 'init', dir })
    },
    [loadPaper]
  )

  // 启动：恢复上次打开的论文
  useEffect(() => {
    api.getTemplates().then(setTemplates).catch(() => setTemplates([]))
    api
      .getSettings()
      .then(async (s) => {
        setAllowPaste(!!s.allowPaste)
        const t = s.theme ?? 'light'
        setTheme(t)
        applyTheme(t)
        if (s.lastPaper) {
          try {
            const snap = await api.openPaper(s.lastPaper)
            if (snap) return loadPaper(snap)
          } catch {
            /* 上次的文件夹可能已移动 */
          }
        }
        setPhase(isMock ? { kind: 'paper' } : { kind: 'welcome' })
        if (isMock) loadPaper((await api.openPaper('/mock/paper'))!)
      })
      .catch(() => setPhase({ kind: 'welcome' }))
  }, [loadPaper])

  // 参考稿变化
  useEffect(
    () =>
      api.onReferenceChanged((e) => {
        setSections((prev) => (prev[e.sectionId] ? { ...prev, [e.sectionId]: { ...prev[e.sectionId], reference: e.reference } } : prev))
      }),
    []
  )

  // 我的稿：本地立即更新，防抖保存
  const pending = useRef(new Map<string, { timer: number; sentences: MineSentence[] }>())
  const flush = useCallback(
    async (sectionId: string): Promise<void> => {
      const p = pending.current.get(sectionId)
      if (!p) return
      window.clearTimeout(p.timer)
      pending.current.delete(sectionId)
      try {
        await api.saveMine(sectionId, p.sentences)
      } catch (err) {
        showToast(`保存失败：${String(err)}`)
      }
    },
    [showToast]
  )
  const flushAll = useCallback(() => Promise.all([...pending.current.keys()].map(flush)).then(() => {}), [flush])

  const onMineChange = useCallback(
    (sectionId: string, sentences: MineSentence[]) => {
      setSections((prev) => ({ ...prev, [sectionId]: { ...prev[sectionId], mine: { ...prev[sectionId].mine, sentences } } }))
      const old = pending.current.get(sectionId)
      if (old) window.clearTimeout(old.timer)
      const timer = window.setTimeout(() => flush(sectionId), 600)
      pending.current.set(sectionId, { timer, sentences })
    },
    [flush]
  )

  // 关窗/退出前，主进程会等这里写完再关
  useEffect(() => api.onFlushRequest(flushAll), [flushAll])
  useEffect(() => {
    const onUnload = () => void flushAll()
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [flushAll])

  const switchSection = (id: string) => {
    void flush(activeId)
    setActiveId(id)
    document.querySelector('.main')?.scrollTo({ top: 0 })
  }

  const totals = useMemo(() => {
    let typed = 0
    let blocked = 0
    let pasted = 0
    for (const s of Object.values(sections))
      for (const m of s.mine.sentences) {
        typed += m.stats?.typed ?? 0
        blocked += m.stats?.pasteBlocked ?? 0
        pasted += m.stats?.pasted ?? 0
      }
    return { typed, blocked, pasted }
  }, [sections])

  if (phase.kind === 'loading') return <div className="splash">逐句</div>
  if (phase.kind === 'welcome') return <Welcome onPick={async () => { const d = await api.pickPaperDir(); if (d) openDir(d) }} />
  if (phase.kind === 'init')
    return (
      <InitPaper
        dir={phase.dir}
        onCancel={() => setPhase({ kind: 'welcome' })}
        onCreate={async (title, venue) => loadPaper(await api.initPaper(phase.dir, { title, venue }))}
      />
    )
  if (!paper) return <div className="splash">逐句</div>

  const active = paper.config.sections.find((s) => s.id === activeId) ?? paper.config.sections[0]
  const activeState = active ? sections[active.id] : undefined
  const template = templates.find((t) => t.key === (active?.template ?? active?.id))

  return (
    <div className="app">
      <div className="titlebar" />
      <aside className="sidebar">
        <div className="brand">逐句</div>
        <div className="paper-title" title={paper.dir}>
          {paper.config.title || '未命名论文'}
        </div>
        <nav className="section-nav">
          {paper.config.sections.map((s) => {
            const st = sections[s.id]
            const pr = st ? sectionProgress(st.reference.sentences, st.mine.sentences) : { total: 0, written: 0, stale: 0 }
            return (
              <button key={s.id} className={`nav-item${s.id === active?.id ? ' active' : ''}`} onClick={() => switchSection(s.id)}>
                <span className="nav-name">{s.title}</span>
                <span className="nav-count">
                  {pr.stale > 0 && <span className="dot stale" title={`${pr.stale} 句参考已变更`} />}
                  {pr.total > 0 ? `${pr.written}/${pr.total}` : '—'}
                </span>
                {pr.total > 0 && (
                  <span className="nav-bar">
                    <span style={{ width: `${(pr.written / pr.total) * 100}%` }} />
                  </span>
                )}
              </button>
            )
          })}
        </nav>
        <div className="sidebar-foot">
          <label className="field">
            <span>篇幅</span>
            <select
              value={paper.config.venue}
              onChange={async (e) => {
                const v = VENUES.find((x) => x.value === e.target.value)!
                const config = await api.updatePaperConfig({ venue: v.value, pageLimit: v.pages })
                setPaper({ ...paper, config })
              }}
            >
              {VENUES.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
          <div className="field">
            <span>外观</span>
          </div>
          <div className="segmented" role="radiogroup" aria-label="外观">
            {(
              [
                ['light', '浅色'],
                ['dark', '深色'],
                ['system', '跟随系统']
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                role="radio"
                aria-checked={theme === v}
                className={theme === v ? 'on' : ''}
                onClick={() => changeTheme(v)}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="field toggle" title="默认关闭：输入框只接受手打">
            <span>允许粘贴</span>
            <input
              type="checkbox"
              role="switch"
              checked={allowPaste}
              onChange={async (e) => {
                const v = e.target.checked
                setAllowPaste(v)
                await api.updateSettings({ allowPaste: v })
                showToast(v ? '已允许粘贴，粘进来的字会单独记录' : '已恢复只能手打')
              }}
            />
          </label>
          <div className="stats">
            手打 {totals.typed} 字 · 拦下粘贴 {totals.blocked} 次{totals.pasted > 0 && ` · 粘贴 ${totals.pasted} 字`}
          </div>
          <div className="foot-actions">
            <button
              className="ghost-btn"
              onClick={async () => {
                await flushAll()
                const r = await api.exportDraft()
                showToast(`已导出中文稿：${r.written}/${r.total} 句${r.stale ? `，${r.stale} 句参考已变更` : ''}`, {
                  label: '在访达中显示',
                  run: () => api.revealInFinder(r.path)
                })
              }}
            >
              导出中文稿
            </button>
            <button
              className="ghost-btn"
              onClick={async () => {
                await flushAll()
                const d = await api.pickPaperDir()
                if (d) openDir(d)
              }}
            >
              打开其他论文
            </button>
          </div>
        </div>
      </aside>

      <main className="main">
        {active && activeState ? (
          <SectionView
            key={active.id}
            section={active}
            state={activeState}
            template={template}
            allowPaste={allowPaste}
            onMineChange={(s) => onMineChange(active.id, s)}
            onBlocked={() => showToast('逐句只收手打的字，粘贴已拦下')}
          />
        ) : (
          <div className="empty-state">这篇论文还没有章节。</div>
        )}
      </main>

      {toast && (
        <div className="toast" role="status">
          {toast.text}
          {toast.action && (
            <button className="link-btn" onClick={toast.action.run}>
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function Welcome({ onPick }: { onPick(): void }) {
  return (
    <div className="welcome">
      <div className="titlebar" />
      <div className="welcome-card">
        <div className="welcome-brand">逐句</div>
        <p className="welcome-lead">一句一句，亲手把论文写出来。</p>
        <p className="welcome-sub">
          选一个文件夹作为论文目录。项目对话把中文参考写进 <code>reference/</code>，你在这里对照着逐句手打。
        </p>
        <button className="primary-btn" onClick={onPick}>
          打开论文文件夹
        </button>
      </div>
    </div>
  )
}

function InitPaper({
  dir,
  onCreate,
  onCancel
}: {
  dir: string
  onCreate(title: string, venue: VenuePreset): void
  onCancel(): void
}) {
  const [title, setTitle] = useState('')
  const [venue, setVenue] = useState<VenuePreset>('conf-8')
  return (
    <div className="welcome">
      <div className="titlebar" />
      <form
        className="welcome-card"
        onSubmit={(e) => {
          e.preventDefault()
          onCreate(title.trim(), venue)
        }}
      >
        <div className="welcome-brand small">新建论文</div>
        <p className="welcome-sub">
          <code>{dir}</code> 里还没有逐句的配置，将在这里创建 <code>inkline.yaml</code>、<code>reference/</code>、
          <code>mine/</code> 和给项目对话看的 <code>INKLINE_PROTOCOL.md</code>（已有文件不会被覆盖）。
        </p>
        <label className="field block">
          <span>论文标题（可以先写暂定名）</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        </label>
        <label className="field block">
          <span>投稿篇幅</span>
          <select value={venue} onChange={(e) => setVenue(e.target.value as VenuePreset)}>
            {VENUES.map((v) => (
              <option key={v.value} value={v.value}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <div className="form-actions">
          <button type="button" className="ghost-btn" onClick={onCancel}>
            返回
          </button>
          <button type="submit" className="primary-btn">
            创建
          </button>
        </div>
      </form>
    </div>
  )
}
