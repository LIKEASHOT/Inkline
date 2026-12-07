import { createHash } from 'node:crypto'
import type { ParsedReference, RefSentence } from '../shared/model'

const anchor = /^\s*<!--\s*ink:(p\d+\.s\d+[a-z]?)(?:\s+slot=([A-Za-z0-9_-]+))?\s*-->\s*$/
const idPattern = /^p(\d+)\.s(\d+)([a-z]?)$/

export function sentenceParts(id: string) {
  const match = id.match(idPattern)
  if (!match) throw new Error('无效句子 id：' + id)
  return { paragraph: BigInt(match[1]), sentence: BigInt(match[2]), suffix: match[3] }
}

export function compareSentences(a: { id: string }, b: { id: string }): number {
  const x = sentenceParts(a.id), y = sentenceParts(b.id)
  if (x.paragraph !== y.paragraph) return x.paragraph < y.paragraph ? -1 : 1
  if (x.sentence !== y.sentence) return x.sentence < y.sentence ? -1 : 1
  return x.suffix.localeCompare(y.suffix, 'en')
}

function append(text: string, line: string): string {
  const space = /[A-Za-z0-9]$/.test(text) && /^[A-Za-z0-9]/.test(line)
  return text + (space ? ' ' : '') + line
}

export function parseReference(sectionId: string, raw: string | null, mtimeMs: number | null = null): ParsedReference {
  const sentences: RefSentence[] = []
  const unanchored: string[] = []
  const warnings: string[] = []
  const seen = new Set<string>()
  let id = '', slot: string | undefined, text = '', inComment = false

  function flush() {
    if (id && !seen.has(id)) {
      seen.add(id)
      const hash = createHash('sha1').update(text).digest('hex').slice(0, 12)
      sentences.push({ id, ...(slot && { slot }), text, hash })
    } else if (!id && text) unanchored.push(text)
    text = ''
  }

  for (const [index, line] of (raw ?? '').split(/\r\n?|\n/).entries()) {
    const match = !inComment && line.match(anchor)
    if (match && sentenceParts(match[1]).paragraph > 0n && sentenceParts(match[1]).sentence > 0n) {
      flush()
      id = match[1]
      slot = match[2]
      if (seen.has(id)) warnings.push('第 ' + (index + 1) + ' 行重复锚点 ' + id)
      continue
    }
    if (!inComment && /<!--\s*ink:/.test(line)) warnings.push('第 ' + (index + 1) + ' 行锚点格式无效')
    if (!id && !inComment && !line.trim()) flush()
    let tail = line
    if (inComment) {
      const end = tail.indexOf('-->')
      if (end < 0) continue
      tail = tail.slice(end + 3)
      inComment = false
    }
    tail = tail.replace(/<!--.*?-->/g, '')
    const start = tail.indexOf('<!--')
    if (start >= 0) {
      tail = tail.slice(0, start)
      inComment = true
    }
    tail = tail.trim()
    if (tail && !tail.startsWith('#')) text = append(text, tail)
  }
  flush()
  return { sectionId, exists: raw !== null, sentences: sentences.sort(compareSentences), unanchored, warnings, mtimeMs }
}
