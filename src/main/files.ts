import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export function hasCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code
}

export function readOptional(path: string): string | null {
  try { return readFileSync(path, 'utf8') }
  catch (error) { if (hasCode(error, 'ENOENT')) return null; throw error }
}

export function atomicWrite(path: string, data: string): void {
  const parent = dirname(path)
  mkdirSync(parent, { recursive: true })
  const temp = join(parent, '.' + randomUUID() + '.tmp')
  try {
    writeFileSync(temp, data, { flag: 'wx' })
    renameSync(temp, path)
  } finally { rmSync(temp, { force: true }) }
}

export function validateSectionId(id: string): void {
  if (typeof id !== 'string' || !id || id === '.' || id === '..' || /[/\\:\0]/.test(id)) {
    throw new Error('无效章节 id')
  }
}
