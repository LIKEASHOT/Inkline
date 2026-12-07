import { join } from 'node:path'
import type { MineSection, MineSentence } from '../shared/model'
import { atomicWrite, readOptional, validateSectionId } from './files'

export function readMine(dir: string, sectionId: string): MineSection {
  validateSectionId(sectionId)
  const raw = readOptional(join(dir, 'mine', sectionId + '.json'))
  if (raw === null) return { version: 1, sectionId, sentences: [] }
  const mine = JSON.parse(raw)
  if (!Array.isArray(mine?.sentences)) throw new Error('我的稿缺少 sentences 数组')
  return mine
}

export function saveMine(dir: string, sectionId: string, sentences: MineSentence[]): void {
  const existing = readMine(dir, sectionId)
  const byId = new Map(existing.sentences.map(s => [s.id, s]))
  const merged = sentences.map(s => {
    const old = byId.get(s.id)
    if (!old) return s
    // Only the Chinese fields belong to this editor. Future fields on disk may
    // have changed since the renderer first loaded this sentence.
    const { zhRefHash: _hash, ...stored } = old
    return {
      ...s, ...stored, zh: s.zh, updatedAt: s.updatedAt,
      ...(s.zhRefHash !== undefined && { zhRefHash: s.zhRefHash }),
      ...(s.stats && { stats: { ...s.stats, ...old.stats, typed: s.stats.typed, pasteBlocked: s.stats.pasteBlocked } })
    }
  })
  atomicWrite(join(dir, 'mine', sectionId + '.json'), JSON.stringify({ ...existing, sectionId, sentences: merged }, null, 2) + '\n')
}
