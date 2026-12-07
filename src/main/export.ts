import { join } from 'node:path'
import type { ExportResult, PaperConfig } from '../shared/model'
import { atomicWrite } from './files'
import { readMine } from './mine-store'
import { compareSentences, sentenceParts } from './reference-parser'
import { readReference } from './watcher'

export function exportDraft(dir: string, config: PaperConfig): ExportResult {
  const path = join(dir, 'export', 'draft-zh.md')
  let total = 0, written = 0, stale = 0
  const blocks: string[] = []
  for (const section of config.sections) {
    blocks.push('# ' + section.title)
    const refs = new Map(readReference(dir, section.id).parsed.sentences.map(s => [s.id, s.hash]))
    const sentences = readMine(dir, section.id).sentences.sort(compareSentences)
    total += new Set([...refs.keys(), ...sentences.map(s => s.id)]).size
    let paragraph: bigint | undefined
    let text = ''
    for (const sentence of sentences) {
      if (!sentence.zh.trim()) continue
      written++
      const currentHash = refs.get(sentence.id)
      if (currentHash && sentence.zhRefHash && sentence.zhRefHash !== currentHash) stale++
      const next = sentenceParts(sentence.id).paragraph
      if (text && next !== paragraph) {
        blocks.push(text)
        text = ''
      }
      text += sentence.zh
      paragraph = next
    }
    if (text) blocks.push(text)
  }
  atomicWrite(path, blocks.join('\n\n') + '\n')
  return { path, total, written, stale }
}
