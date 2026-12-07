import type { InklineApi } from '@shared/ipc'
import { createMockApi } from './mock'

export const isMock = typeof window.inkline === 'undefined'
export const api: InklineApi = isMock ? createMockApi() : window.inkline
