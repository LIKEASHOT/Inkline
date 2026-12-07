import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { parse } from 'yaml'
import type { ReferenceChangedEvent } from '../src/shared/model'
import { readConfig, updateConfig } from '../src/main/config'
import { readMine, saveMine } from '../src/main/mine-store'
import { PaperSession } from '../src/main/paper'
import { Settings } from '../src/main/settings'
import { getTemplates } from '../src/main/templates'

let root: string, dir: string, session: PaperSession, settings: Settings
let events: ReferenceChangedEvent[]
const opts = { title: '论文', venue: 'journal' } as const
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), '逐句-'))
  dir = join(root, '论文')
  mkdirSync(dir)
  settings = new Settings(join(root, '设置'))
  events = []
  session = new PaperSession(resolve('resources'), settings, event => events.push(event))
})
afterEach(async () => { await session.close(); rmSync(root, { recursive: true, force: true }) })

it('writes mine atomically while retaining unknown document, sentence and stats fields', () => {
  expect(readMine(dir, 'abstract').sentences).toEqual([])
  mkdirSync(join(dir, 'mine'))
  const file = join(dir, 'mine/abstract.json')
  const before = { version: 1, sectionId: 'abstract', future: [8], sentences: [
    { id: 'p1.s1', zh: '旧', en: 'English', future: { x: 1 }, stats: { typed: 1, pasteBlocked: 0, time: 3 } }
  ] }
  writeFileSync(file, JSON.stringify(before))
  const fd = openSync(file, 'r')
  try {
    saveMine(dir, 'abstract', [{ id: 'p1.s1', zh: '新', en: 'stale cached English', updatedAt: 1, stats: { typed: 2, pasteBlocked: 0 } }])
    expect(JSON.parse(readFileSync(fd, 'utf8'))).toEqual(before)
    expect(readMine(dir, 'abstract')).toMatchObject({
      future: [8], sentences: [{ zh: '新', en: 'English', future: { x: 1 }, stats: { typed: 2, time: 3 } }]
    })
    expect(readdirSync(join(dir, 'mine'))).toEqual(['abstract.json'])
  } finally { closeSync(fd) }
})

it('fills venue and section defaults and preserves extra YAML fields on updates', () => {
  const file = join(dir, 'inkline.yaml')
  for (const [input, pages] of [['{}', 8], ['venue: conf-9', 9], ['venue: journal', 14]]) {
    writeFileSync(file, String(input))
    expect(readConfig(dir)?.pageLimit).toBe(pages)
    expect(readConfig(dir)?.sections.map(s => s.id)).toEqual(['abstract', 'intro', 'related', 'method', 'experiments', 'conclusion'])
  }
  writeFileSync(file, 'future: { nested: 1 }\nsections: [{id: intro, extra: hello}]')
  updateConfig(dir, { title: '新标题', sections: [{ id: 'intro', title: '引言' }] })
  expect(parse(readFileSync(file, 'utf8'))).toMatchObject({
    title: '新标题', future: { nested: 1 }, sections: [{ id: 'intro', title: '引言', extra: 'hello' }]
  })
})

it('smoke: initializes a paper, reads three new anchors, saves and exports the Chinese draft', async () => {
  expect(await session.open(dir)).toBeNull()
  const first = await session.init(dir, opts)
  expect(first.config.pageLimit).toBe(14)
  expect(readFileSync(join(dir, 'INKLINE_PROTOCOL.md'), 'utf8')).toBe(readFileSync(resolve('resources/INKLINE_PROTOCOL.md'), 'utf8'))
  const raw = ['p1.s1', 'p1.s2', 'p2.s1'].map(id => '<!-- ink:' + id + ' -->\n参考' + id).join('\n')
  writeFileSync(join(dir, 'reference/abstract.md'), raw)
  await vi.waitFor(() => expect(session.section('abstract').reference.sentences).toHaveLength(3), { timeout: 4000 })
  const refs = session.section('abstract').reference.sentences
  session.save('abstract', [
    { id: refs[2].id, zh: '第三句。', updatedAt: 1 },
    { id: refs[0].id, zh: '第一句。', zhRefHash: refs[0].hash, updatedAt: 1 },
    { id: refs[1].id, zh: '第二句。', zhRefHash: 'old', updatedAt: 1 }
  ])
  session.updateConfig({ sections: first.config.sections.slice(0, 2) })
  const output = session.exportDraft()
  expect(output).toEqual({ path: join(dir, 'export/draft-zh.md'), written: 3, stale: 1, total: 3 })
  expect(readFileSync(output.path, 'utf8')).toBe('# Abstract\n\n第一句。第二句。\n\n第三句。\n\n# Introduction\n')
  writeFileSync(join(dir, 'INKLINE_PROTOCOL.md'), '用户的版本')
  expect((await session.init(dir, { title: '替代', venue: 'conf-8' })).config.sections).toHaveLength(2)
  expect(readFileSync(join(dir, 'INKLINE_PROTOCOL.md'), 'utf8')).toBe('用户的版本')
})

it('coalesces atomic replacements, snapshots old bytes, ignores content-equivalent changes and closes old watchers', async () => {
  const folder = join(dir, 'reference')
  const file = join(folder, 'intro.md')
  const raw = '<!-- ink:p1.s1 -->\n原稿'
  mkdirSync(folder)
  writeFileSync(file, raw)
  await session.init(dir, opts)
  const replacement = raw.replace('原稿', '改稿')
  writeFileSync(join(folder, '.temp'), replacement)
  unlinkSync(file)
  renameSync(join(folder, '.temp'), file)
  await vi.waitFor(() => expect(events).toHaveLength(1), { timeout: 4000 })
  expect(events[0].reference.sentences[0].text).toBe('改稿')
  const history = join(dir, '.inkline/reference-history/intro')
  const entries = readdirSync(history)
  expect(entries).toHaveLength(1)
  expect(entries[0]).toMatch(/^\d{8}-\d{6}\.md$/)
  expect(readFileSync(join(history, entries[0]), 'utf8')).toBe(raw)
  writeFileSync(file, replacement + '\n')
  writeFileSync(join(folder, 'unknown.md'), raw)
  await delay(650)
  expect(events).toHaveLength(1)
  unlinkSync(file)
  await vi.waitFor(() => expect(events).toHaveLength(2), { timeout: 4000 })
  expect(events[1].reference.exists).toBe(false)
  await session.init(join(root, '另一本'), opts)
  writeFileSync(file, raw)
  await delay(600)
  expect(events).toHaveLength(2)
  expect(settings.get().lastPaper).toBe(join(root, '另一本'))
})

it('deduplicates and caps recent papers and reads YAML templates', () => {
  for (let i = 0; i < 12; i++) settings.remember(join(root, String(i)))
  settings.remember(join(root, '7'))
  expect(settings.get().recentPapers).toEqual(['7', '11', '10', '9', '8', '6', '5', '4', '3', '2'].map(n => join(root, n)))
  expect(getTemplates(root)).toEqual([])
  mkdirSync(join(root, 'templates'))
  writeFileSync(join(root, 'templates/intro.yaml'), 'key: intro\ntitle: 引言\nguidance: []\nslots: []\n')
  expect(getTemplates(root)).toEqual([{ key: 'intro', title: '引言', guidance: [], slots: [] }])
  expect(existsSync(join(root, '设置/settings.json'))).toBe(true)
})

it.each(['light', 'dark', 'system'] as const)('preserves the %s theme across settings updates', theme => {
  expect(settings.update({ theme }).theme).toBe(theme)
  expect(settings.update({ allowPaste: true }).theme).toBe(theme)
  expect(settings.get().theme).toBe(theme)
})

it('omits the theme for missing or unsupported values', () => {
  expect(settings.get()).not.toHaveProperty('theme')
  const userData = join(root, '设置')
  mkdirSync(userData)
  writeFileSync(join(userData, 'settings.json'), JSON.stringify({ theme: 'auto' }))
  expect(settings.get()).not.toHaveProperty('theme')
})
