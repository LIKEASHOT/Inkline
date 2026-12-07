import { join, resolve } from 'node:path'
import type { AppSettings } from '../shared/model'
import { atomicWrite, readOptional } from './files'

function normalize(input: Partial<AppSettings>): AppSettings {
  const settings: AppSettings = { ...input, mode: 'compare', recentPapers: [...new Set((input.recentPapers ?? []).map(p => resolve(p)))].slice(0, 10) }
  if (settings.theme !== 'light' && settings.theme !== 'dark' && settings.theme !== 'system') delete settings.theme
  return settings
}

export class Settings {
  private path: string
  constructor(userData: string) { this.path = join(userData, 'settings.json') }

  get(): AppSettings {
    return normalize(JSON.parse(readOptional(this.path) ?? '{}'))
  }

  update(patch: Partial<AppSettings>): AppSettings {
    const settings = normalize({ ...this.get(), ...patch })
    atomicWrite(this.path, JSON.stringify(settings, null, 2) + '\n')
    return settings
  }

  remember(dir: string): void {
    this.update({ lastPaper: dir, recentPapers: [dir, ...this.get().recentPapers] })
  }
}
