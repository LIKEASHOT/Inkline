import type { MineSentence, RefSentence, SentenceId } from '@shared/model'

const ID_RE = /^p(\d+)\.s(\d+)([a-z]?)$/

export interface ParsedId {
  p: number
  s: number
  suffix: string
}

export function parseId(id: SentenceId): ParsedId | null {
  const m = ID_RE.exec(id)
  if (!m) return null
  return { p: Number(m[1]), s: Number(m[2]), suffix: m[3] ?? '' }
}

/** 段号 → 句号 → 字母后缀；非法 id 排最后 */
export function compareIds(a: SentenceId, b: SentenceId): number {
  const pa = parseId(a)
  const pb = parseId(b)
  if (!pa && !pb) return a.localeCompare(b)
  if (!pa) return 1
  if (!pb) return -1
  return pa.p - pb.p || pa.s - pb.s || pa.suffix.localeCompare(pb.suffix)
}

export function paragraphOf(id: SentenceId): number {
  return parseId(id)?.p ?? Number.MAX_SAFE_INTEGER
}

export function nextSentenceId(paragraph: number, ids: SentenceId[]): SentenceId {
  let max = 0
  for (const id of ids) {
    const p = parseId(id)
    if (p && p.p === paragraph) max = Math.max(max, p.s)
  }
  return `p${paragraph}.s${max + 1}`
}

export function nextParagraph(ids: SentenceId[]): number {
  let max = 0
  for (const id of ids) {
    const p = parseId(id)
    if (p) max = Math.max(max, p.p)
  }
  return max + 1
}

export type RowStatus = 'empty' | 'written' | 'stale' | 'orphan'

export interface Row {
  id: SentenceId
  ref?: RefSentence
  mine?: MineSentence
  status: RowStatus
}

export interface ParagraphGroup {
  p: number
  rows: Row[]
}

export function rowStatus(ref: RefSentence | undefined, mine: MineSentence | undefined): RowStatus {
  const written = !!mine && mine.zh.trim().length > 0
  if (written && !ref) return 'orphan'
  if (written && ref && mine!.zhRefHash && mine!.zhRefHash !== ref.hash) return 'stale'
  return written ? 'written' : 'empty'
}

/** 参考句与我的句按 id 合并、排序、按段分组 */
export function buildRows(refs: RefSentence[], mines: MineSentence[]): ParagraphGroup[] {
  const refMap = new Map(refs.map((r) => [r.id, r]))
  const mineMap = new Map(mines.map((m) => [m.id, m]))
  const ids = [...new Set([...refMap.keys(), ...mineMap.keys()])].sort(compareIds)
  const groups: ParagraphGroup[] = []
  for (const id of ids) {
    const ref = refMap.get(id)
    const mine = mineMap.get(id)
    // 我新增后又清空、且没有参考的句子不显示
    if (!ref && mine && mine.zh === '' && !mine.en) continue
    const p = paragraphOf(id)
    let g = groups[groups.length - 1]
    if (!g || g.p !== p) {
      g = { p, rows: [] }
      groups.push(g)
    }
    g.rows.push({ id, ref, mine, status: rowStatus(ref, mine) })
  }
  return groups
}

export function sectionProgress(refs: RefSentence[], mines: MineSentence[]) {
  const groups = buildRows(refs, mines)
  let total = 0
  let written = 0
  let stale = 0
  for (const g of groups)
    for (const r of g.rows) {
      total++
      if (r.status !== 'empty') written++
      if (r.status === 'stale') stale++
    }
  return { total, written, stale }
}
