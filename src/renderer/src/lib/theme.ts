// 主题：默认浅色；可选深色、跟随系统。
// 用 localStorage 记一份，启动时在 React 渲染前就套上，避免闪一下另一种颜色。
export type ThemePref = 'light' | 'dark' | 'system'

const KEY = 'inkline-theme'
const media = window.matchMedia('(prefers-color-scheme: dark)')
let current: ThemePref = 'light'

function resolve(pref: ThemePref): 'light' | 'dark' {
  if (pref === 'system') return media.matches ? 'dark' : 'light'
  return pref
}

export function applyTheme(pref: ThemePref): void {
  current = pref
  document.documentElement.dataset.theme = resolve(pref)
  try {
    localStorage.setItem(KEY, pref)
  } catch {
    /* 忽略 */
  }
}

export function initialTheme(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'light' || v === 'dark' || v === 'system') return v
  } catch {
    /* 忽略 */
  }
  return 'light'
}

// 跟随系统时，系统切换外观要跟着变
media.addEventListener('change', () => {
  if (current === 'system') applyTheme('system')
})
