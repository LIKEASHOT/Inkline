import { constants, copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { stringify } from 'yaml'
import type { PaperConfig, PaperSnapshot, ReferenceChangedEvent, VenuePreset, MineSentence } from '../shared/model'
import { normalizeConfig, readConfig, updateConfig } from './config'
import { hasCode } from './files'
import { readMine, saveMine } from './mine-store'
import { exportDraft } from './export'
import { ReferenceWatcher } from './watcher'
import { Settings } from './settings'

function createOnce(write: () => void): void {
  try { write() } catch (error) { if (!hasCode(error, 'EEXIST')) throw error }
}

export class PaperSession {
  private active?: { dir: string; config: PaperConfig; watcher: ReferenceWatcher }
  constructor(private resources: string, private settings: Settings, private notify: (event: ReferenceChangedEvent) => void) {}

  private current() {
    if (!this.active) throw new Error('请先打开论文')
    return this.active
  }

  async open(dir: string): Promise<PaperSnapshot | null> {
    dir = resolve(dir)
    const config = readConfig(dir)
    if (!config) return null
    const watcher = new ReferenceWatcher(dir, this.notify)
    try {
      await watcher.ready
      watcher.configure(config.sections)
      const sections = config.sections.map(({ id }) => ({
        sectionId: id, reference: watcher.get(id), mine: readMine(dir, id)
      }))
      this.settings.remember(dir)
      const old = this.active
      this.active = { dir, config, watcher }
      await old?.watcher.close()
      return { dir, config, sections }
    } catch (error) { await watcher.close(); throw error }
  }

  async init(dir: string, opts: { title: string; venue: VenuePreset }): Promise<PaperSnapshot> {
    for (const folder of ['reference', 'mine', 'export', '.longhand/reference-history']) {
      mkdirSync(join(dir, folder), { recursive: true })
    }
    createOnce(() => copyFileSync(join(this.resources, 'LONGHAND_PROTOCOL.md'), join(dir, 'LONGHAND_PROTOCOL.md'), constants.COPYFILE_EXCL))
    createOnce(() => writeFileSync(join(dir, 'longhand.yaml'), stringify(normalizeConfig(dir, opts)), { flag: 'wx' }))
    const paper = await this.open(dir)
    if (!paper) throw new Error('论文初始化失败')
    return paper
  }

  updateConfig(patch: Partial<PaperConfig>): PaperConfig {
    const paper = this.current()
    const config = updateConfig(paper.dir, patch)
    paper.watcher.configure(config.sections)
    paper.config = config
    return config
  }

  section(id: string) {
    const paper = this.current()
    return { sectionId: id, reference: paper.watcher.get(id), mine: readMine(paper.dir, id) }
  }

  save(id: string, sentences: MineSentence[]): void {
    const paper = this.current()
    paper.watcher.get(id)
    saveMine(paper.dir, id, sentences)
  }

  exportDraft() {
    const paper = this.current()
    return exportDraft(paper.dir, paper.config)
  }

  async close(): Promise<void> {
    const paper = this.active
    this.active = undefined
    await paper?.watcher.close()
  }
}
