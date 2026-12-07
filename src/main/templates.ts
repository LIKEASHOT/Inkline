import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import type { SlotTemplate } from '../shared/model'
import { hasCode } from './files'

export function getTemplates(resources: string): SlotTemplate[] {
  const folder = join(resources, 'templates')
  let files: string[]
  try { files = readdirSync(folder) }
  catch (error) { if (hasCode(error, 'ENOENT')) return []; throw error }
  return files.filter(file => file.endsWith('.yaml')).sort().map(file => parse(readFileSync(join(folder, file), 'utf8')))
}
