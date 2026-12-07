import type { LonghandApi } from '@shared/ipc'
import { createMockApi } from './mock'

export const isMock = typeof window.longhand === 'undefined'
export const api: LonghandApi = isMock ? createMockApi() : window.longhand
