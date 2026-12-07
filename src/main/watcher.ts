import { closeSync, fstatSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { watch, type FSWatcher } from 'chokidar'
import type { ParsedReference, ReferenceChangedEvent, SectionConfig } from '../shared/model'
import { hasCode } from './files'
import { parseReference } from './reference-parser'

export function readReference(dir: string, id: string) {
  let fd: number
  try { fd = openSync(join(dir, 'reference', id + '.md'), 'r') }
  catch (error) {
    if (!hasCode(error, 'ENOENT')) throw error
    return { raw: null, parsed: parseReference(id, null) }
  }
  try {
    const raw = readFileSync(fd, 'utf8')
    return { raw, parsed: parseReference(id, raw, fstatSync(fd).mtimeMs) }
  } finally { closeSync(fd) }
}

function historyStamp(time: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return String(time.getFullYear()) + pad(time.getMonth() + 1) + pad(time.getDate()) + '-' +
    pad(time.getHours()) + pad(time.getMinutes()) + pad(time.getSeconds())
}

function snapshot(dir: string, id: string, raw: string): void {
  const folder = join(dir, '.longhand', 'reference-history', id)
  mkdirSync(folder, { recursive: true })
  let stamp = Date.now()
  for (;;) {
    try {
      writeFileSync(join(folder, historyStamp(new Date(stamp)) + '.md'), raw, { flag: 'wx' })
      return
    } catch (error) {
      if (!hasCode(error, 'EEXIST')) throw error
      stamp += 1000
    }
  }
}

function sameContent(a: ParsedReference, b: ParsedReference): boolean {
  return a.exists === b.exists && JSON.stringify(a.sentences) === JSON.stringify(b.sentences) &&
    JSON.stringify(a.warnings) === JSON.stringify(b.warnings) && JSON.stringify(a.unanchored) === JSON.stringify(b.unanchored)
}

export class ReferenceWatcher {
  private readonly files = new Map<string, ReturnType<typeof readReference>>()
  private readonly timers = new Map<string, NodeJS.Timeout>()
  private readonly watcher: FSWatcher
  readonly ready: Promise<void>

  constructor(private dir: string, private notify: (event: ReferenceChangedEvent) => void) {
    const folder = join(dir, 'reference')
    this.watcher = watch(folder, { ignoreInitial: true, depth: 0, atomic: true })
    this.ready = new Promise((resolve, reject) => {
      this.watcher.once('error', reject)
      this.watcher.once('ready', () => {
        this.watcher.off('error', reject)
        resolve()
      })
    })
    this.watcher.on('error', error => console.error('参考稿监听失败', error))
    this.watcher.on('all', (event, path) => {
      if (!['add', 'change', 'unlink'].includes(event) || dirname(path) !== folder || !path.endsWith('.md')) return
      const id = basename(path, '.md')
      if (!this.files.has(id)) return
      clearTimeout(this.timers.get(id))
      this.timers.set(id, setTimeout(() => {
        this.timers.delete(id)
        try { this.refresh(id) }
        catch (error) { console.error('参考稿更新失败', error) }
      }, 300))
    })
  }

  configure(sections: SectionConfig[]): void {
    const ids = new Set(sections.map(s => s.id))
    for (const id of this.files.keys()) {
      if (ids.has(id)) continue
      clearTimeout(this.timers.get(id))
      this.timers.delete(id)
      this.files.delete(id)
    }
    for (const id of ids) if (!this.files.has(id)) this.files.set(id, readReference(this.dir, id))
  }

  get(id: string): ParsedReference {
    const entry = this.files.get(id)
    if (!entry) throw new Error('章节不存在：' + id)
    return entry.parsed
  }

  private refresh(id: string): void {
    const old = this.files.get(id)
    if (!old) return
    const next = readReference(this.dir, id)
    const changed = !sameContent(old.parsed, next.parsed)
    if (changed && old.raw !== null) snapshot(this.dir, id, old.raw)
    this.files.set(id, next)
    if (changed) this.notify({ sectionId: id, reference: next.parsed })
  }

  close(): Promise<void> {
    this.files.clear()
    for (const timer of this.timers.values()) clearTimeout(timer)
    this.timers.clear()
    return this.watcher.close()
  }
}
