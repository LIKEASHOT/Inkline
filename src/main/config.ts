import { basename, join } from 'node:path'
import { parse, stringify } from 'yaml'
import type { PaperConfig, SectionConfig, VenuePreset } from '../shared/model'
import { atomicWrite, readOptional, validateSectionId } from './files'

const defaults: SectionConfig[] = [
  { id: 'abstract', title: 'Abstract' }, { id: 'intro', title: 'Introduction' },
  { id: 'related', title: 'Related Works' }, { id: 'method', title: 'Method' },
  { id: 'experiments', title: 'Experiments' }, { id: 'conclusion', title: 'Conclusion' }
]
const pages: Record<VenuePreset, number> = { 'conf-8': 8, 'conf-9': 9, journal: 14, custom: 8 }

export function normalizeConfig(dir: string, input: Partial<PaperConfig>): PaperConfig {
  const venue = input.venue ?? 'conf-8'
  const seen = new Set<string>()
  const sections = (input.sections ?? defaults).map(section => {
    validateSectionId(section.id)
    if (seen.has(section.id)) throw new Error('重复章节 id：' + section.id)
    seen.add(section.id)
    return { ...section, title: section.title ?? defaults.find(s => s.id === section.id)?.title ?? section.id }
  })
  return { ...input, title: input.title ?? basename(dir), venue, pageLimit: input.pageLimit ?? pages[venue], sections }
}

export function readConfig(dir: string): PaperConfig | null {
  const raw = readOptional(join(dir, 'longhand.yaml'))
  if (raw === null) return null
  return normalizeConfig(dir, parse(raw) ?? {})
}

export function updateConfig(dir: string, patch: Partial<PaperConfig>): PaperConfig {
  const current = readConfig(dir)
  if (!current) throw new Error('找不到 longhand.yaml')
  const byId = new Map(current.sections.map(s => [s.id, s]))
  const updated = normalizeConfig(dir, {
    ...current, ...patch,
    pageLimit: patch.pageLimit ?? (patch.venue && patch.venue !== current.venue && patch.venue !== 'custom'
      ? pages[patch.venue] : current.pageLimit),
    sections: patch.sections?.map(s => ({ ...byId.get(s.id), ...s })) ?? current.sections
  })
  atomicWrite(join(dir, 'longhand.yaml'), stringify(updated))
  return updated
}
