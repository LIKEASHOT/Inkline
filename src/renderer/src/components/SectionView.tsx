import { useMemo, useRef, useState } from 'react'
import type { MineSentence, SectionConfig, SectionState, SlotTemplate } from '@shared/model'
import { buildRows, nextParagraph, nextSentenceId, type Row } from '../lib/ids'
import { HandInput, type HandInputHandle } from './HandInput'

interface Props {
  section: SectionConfig
  state: SectionState
  template?: SlotTemplate
  allowPaste: boolean
  onMineChange(sentences: MineSentence[]): void
  onBlocked(): void
}

const STATUS_TEXT: Record<Row['status'], string> = {
  empty: '',
  written: '已写',
  stale: '参考已变更',
  orphan: '参考已删除'
}

export function SectionView({ section, state, template, allowPaste, onMineChange, onBlocked }: Props) {
  const [showGuide, setShowGuide] = useState(true)
  const [activeId, setActiveId] = useState<string | null>(null)
  const inputs = useRef(new Map<string, HandInputHandle>())

  const groups = useMemo(
    () => buildRows(state.reference.sentences, state.mine.sentences),
    [state.reference.sentences, state.mine.sentences]
  )
  const order = useMemo(() => groups.flatMap((g) => g.rows.map((r) => r.id)), [groups])
  const slotMap = useMemo(() => new Map(template?.slots.map((s) => [s.key, s]) ?? []), [template])

  const upsert = (id: string, patch: (m: MineSentence) => MineSentence) => {
    const list = state.mine.sentences
    const i = list.findIndex((m) => m.id === id)
    const base: MineSentence = i >= 0 ? list[i] : { id, zh: '', updatedAt: Date.now() }
    const nextItem = { ...patch(base), updatedAt: Date.now() }
    const next = i >= 0 ? list.map((m, j) => (j === i ? nextItem : m)) : [...list, nextItem]
    onMineChange(next)
  }

  const handleChange = (row: Row, value: string, delta: number, source: 'typed' | 'pasted') => {
    upsert(row.id, (m) => {
      const st = { typed: 0, pasteBlocked: 0, ...m.stats }
      if (source === 'typed') st.typed += delta
      else st.pasted = (st.pasted ?? 0) + delta
      return {
        ...m,
        zh: value,
        // 第一次落笔时记下当时参考句的版本
        zhRefHash: m.zhRefHash ?? (m.zh === '' ? row.ref?.hash : undefined),
        stats: st
      }
    })
  }

  const handleBlocked = (row: Row) => {
    onBlocked()
    upsert(row.id, (m) => ({
      ...m,
      stats: { typed: 0, ...m.stats, pasteBlocked: (m.stats?.pasteBlocked ?? 0) + 1 }
    }))
  }

  const acknowledge = (row: Row) => upsert(row.id, (m) => ({ ...m, zhRefHash: row.ref?.hash }))

  const focusNext = (id: string) => {
    const i = order.indexOf(id)
    const nextId = order[i + 1]
    if (nextId) inputs.current.get(nextId)?.focus()
  }

  const addSentence = (paragraph: number) => {
    const id = nextSentenceId(paragraph, order)
    onMineChange([...state.mine.sentences, { id, zh: '', updatedAt: Date.now() }])
    requestAnimationFrame(() => inputs.current.get(id)?.focus())
  }

  const removeSentence = (id: string) => onMineChange(state.mine.sentences.filter((m) => m.id !== id))

  const empty = groups.length === 0
  const ref = state.reference

  return (
    <div className="section-view">
      <header className="section-head">
        <div className="section-title-row">
          <h1 className="section-title">{section.title}</h1>
          {template && (
            <button className="link-btn" onClick={() => setShowGuide((v) => !v)}>
              {showGuide ? '收起写作要点' : '写作要点'}
            </button>
          )}
        </div>
        {template && showGuide && (
          <ul className="guide">
            {template.guidance.map((g, i) => (
              <li key={i}>{g}</li>
            ))}
          </ul>
        )}
        {ref.warnings.length > 0 && (
          <div className="notice warn">参考稿格式提示：{ref.warnings.join('；')}</div>
        )}
      </header>

      <div className="columns-head">
        <span>参考</span>
        <span>我的</span>
      </div>

      {ref.unanchored.length > 0 && (
        <div className="unanchored">
          <div className="unanchored-label">未分句的参考</div>
          {ref.unanchored.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </div>
      )}

      {empty && (
        <div className="empty-state">
          {ref.exists ? (
            <p>参考稿里还没有分好句的内容。</p>
          ) : (
            <p>
              还没有参考稿。让项目对话按 <code>LONGHAND_PROTOCOL.md</code> 写入 <code>reference/{section.id}.md</code>
              ，这里会自动出现。
            </p>
          )}
          <button className="ghost-btn" onClick={() => addSentence(1)}>
            不看参考，直接写第一句
          </button>
        </div>
      )}

      {groups.map((g) => (
        <section className="paragraph" key={g.p}>
          <div className="paragraph-label">第 {g.p} 段</div>
          {g.rows.map((row) => {
            const slot = row.ref?.slot ? slotMap.get(row.ref.slot) : undefined
            return (
              <div
                key={row.id}
                className={`row status-${row.status}${activeId === row.id ? ' active' : ''}`}
              >
                <div className="ref-cell">
                  {row.ref ? (
                    <>
                      {row.ref.slot && (
                        <span className="slot-chip" title={slot?.hint}>
                          {slot?.label ?? row.ref.slot}
                        </span>
                      )}
                      <span className="ref-text">{row.ref.text}</span>
                      {activeId === row.id && slot?.hint && <div className="slot-hint">{slot.hint}</div>}
                    </>
                  ) : (
                    <span className="ref-missing">{row.status === 'orphan' ? '参考里已没有这句' : '自己加的句子'}</span>
                  )}
                </div>
                <div className="mine-cell">
                  <HandInput
                    ref={(h) => {
                      if (h) inputs.current.set(row.id, h)
                      else inputs.current.delete(row.id)
                    }}
                    value={row.mine?.zh ?? ''}
                    blockPaste={!allowPaste}
                    placeholder={row.ref ? '照着参考，用自己的话写这句' : '写下这句'}
                    onFocus={() => setActiveId(row.id)}
                    onChange={(v, d, src) => handleChange(row, v, d, src)}
                    onBlocked={() => handleBlocked(row)}
                    onEnter={() => focusNext(row.id)}
                  />
                  <div className="row-meta">
                    {row.status !== 'empty' && <span className={`badge ${row.status}`}>{STATUS_TEXT[row.status]}</span>}
                    {row.status === 'stale' && (
                      <button className="link-btn" onClick={() => acknowledge(row)}>
                        已看过新参考
                      </button>
                    )}
                    {!row.ref && (
                      <button className="link-btn muted" onClick={() => removeSentence(row.id)}>
                        删除
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
          <button className="add-btn" onClick={() => addSentence(g.p)}>
            ＋ 在本段末尾加一句
          </button>
        </section>
      ))}

      {!empty && (
        <button className="add-btn para" onClick={() => addSentence(nextParagraph(order))}>
          ＋ 新起一段
        </button>
      )}
    </div>
  )
}
