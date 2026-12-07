import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react'

// 只能手打的输入框：拦截粘贴、拖放；不影响中文输入法（composition 事件不碰）。
const BLOCKED_INPUT_TYPES = new Set([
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
  onChange(value: string, typedDelta: number): void
  onBlocked(): void
  onEnter?(): void
  onFocus?(): void
}

export const HandInput = forwardRef<HandInputHandle, Props>(function HandInput(
  { value, placeholder, onChange, onBlocked, onEnter, onFocus },
  ref
) {
  const el = useRef<HTMLTextAreaElement>(null)

  useImperativeHandle(ref, () => ({
    focus(atEnd = true) {
      const t = el.current
      if (!t) return
      t.focus()
      if (atEnd) t.setSelectionRange(t.value.length, t.value.length)
    }
  }))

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
        e.preventDefault()
        onBlocked()
      }}
      onDrop={(e) => {
        e.preventDefault()
        onBlocked()
      }}
      onDragOver={(e) => e.preventDefault()}
      onBeforeInput={(e) => {
        const type = (e.nativeEvent as InputEvent).inputType
        if (BLOCKED_INPUT_TYPES.has(type)) {
          e.preventDefault()
          onBlocked()
        }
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
        const delta = Math.max(0, [...next].length - [...value].length)
        onChange(next, delta)
      }}
    />
  )
})
