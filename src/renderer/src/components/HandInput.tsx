import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react'

// 只能手打的输入框：拦截粘贴、拖放；不影响中文输入法。
// 注意：React 的 onBeforeInput 不是原生 beforeinput（拿不到 inputType），所以这里直接挂原生监听。
const PASTE_INPUT_TYPES = new Set([
  'insertFromPaste',
  'insertFromPasteAsQuotation',
  'insertFromDrop',
  'insertFromYank'
])

export interface HandInputHandle {
  focus(atEnd?: boolean): void
}

interface Props {
  value: string
  placeholder?: string
  /** 默认 true：禁止粘贴与拖放 */
  blockPaste?: boolean
  /** source：这次增加的字是手打的还是粘贴/拖放进来的 */
  onChange(value: string, delta: number, source: 'typed' | 'pasted'): void
  onBlocked(): void
  onEnter?(): void
  onFocus?(): void
}

const len = (s: string) => [...s].length

export const HandInput = forwardRef<HandInputHandle, Props>(function HandInput(
  { value, placeholder, blockPaste = true, onChange, onBlocked, onEnter, onFocus },
  ref
) {
  const el = useRef<HTMLTextAreaElement>(null)
  const pasting = useRef(false)
  const composing = useRef<{ baseLen: number } | null>(null)
  // 原生监听里要读到最新的 props
  const latest = useRef({ blockPaste, onBlocked })
  latest.current = { blockPaste, onBlocked }

  useImperativeHandle(ref, () => ({
    focus(atEnd = true) {
      const t = el.current
      if (!t) return
      t.focus()
      if (atEnd) t.setSelectionRange(t.value.length, t.value.length)
    }
  }))

  // 原生 beforeinput：兜底拦截（菜单“粘贴”、拖放、Services 等不经过 paste 事件的路径）
  useEffect(() => {
    const t = el.current
    if (!t) return
    const onBeforeInput = (e: InputEvent) => {
      if (!PASTE_INPUT_TYPES.has(e.inputType)) return
      if (latest.current.blockPaste) {
        e.preventDefault()
        latest.current.onBlocked()
      } else {
        pasting.current = true
      }
    }
    t.addEventListener('beforeinput', onBeforeInput)
    return () => t.removeEventListener('beforeinput', onBeforeInput)
  }, [])

  // 自动增高
  useLayoutEffect(() => {
    const t = el.current
    if (!t) return
    t.style.height = '0px'
    t.style.height = `${t.scrollHeight}px`
  }, [value])

  return (
    <textarea
      ref={el}
      className="hand-input"
      rows={1}
      spellCheck={false}
      value={value}
      placeholder={placeholder}
      onFocus={onFocus}
      onPaste={(e) => {
        if (!blockPaste) {
          pasting.current = true
          return
        }
        e.preventDefault()
        onBlocked()
      }}
      onDrop={(e) => {
        if (!blockPaste) {
          pasting.current = true
          return
        }
        e.preventDefault()
        onBlocked()
      }}
      onDragOver={(e) => {
        if (blockPaste) e.preventDefault()
      }}
      onCompositionStart={() => {
        composing.current = { baseLen: len(value) }
      }}
      onCompositionEnd={(e) => {
        // 组字结束：只把上屏的字计入手打（拼音字母不算）
        const c = composing.current
        composing.current = null
        const cur = e.currentTarget.value.replace(/\r?\n/g, '')
        if (c) onChange(cur, Math.max(0, len(cur) - c.baseLen), 'typed')
      }}
      onKeyDown={(e) => {
        // 回车 = 下一句（输入法组字时的回车不算）
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
          e.preventDefault()
          onEnter?.()
        }
      }}
      onChange={(e) => {
        // 句子内不保留换行
        const next = e.target.value.replace(/\r?\n/g, '')
        const source = pasting.current ? 'pasted' : 'typed'
        pasting.current = false
        // 组字中只更新文字，不计数（在 compositionend 里统一计）
        const delta = composing.current ? 0 : Math.max(0, len(next) - len(value))
        onChange(next, delta, source)
      }}
    />
  )
})
