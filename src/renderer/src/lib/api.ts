import type { ZhujuApi } from '@shared/ipc'
import { createMockApi } from './mock'

export const isMock = typeof window.zhuju === 'undefined'
export const api: ZhujuApi = isMock ? createMockApi() : window.zhuju
