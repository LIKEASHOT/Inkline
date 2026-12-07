// 端到端：启动真实 Electron，经 CDP 驱动渲染进程。
import { spawn, execSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, existsSync, renameSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const S = mkdtempSync(join(tmpdir(), 'inkline-e2e-shots-'))
const paperDir = mkdtempSync(join(tmpdir(), '逐句测试论文-'))
const userData = mkdtempSync(join(tmpdir(), 'inkline-ud-'))
const PORT = 9337
const log = (...a) => console.log('•', ...a)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// INKLINE_APP_BIN=<打包后的可执行文件> 时测试打包产物，否则测试 out/ 的开发构建
const APP_BIN = process.env.INKLINE_APP_BIN
const app = spawn(APP_BIN ?? join(ROOT, 'node_modules/.bin/electron'), APP_BIN ? [`--remote-debugging-port=${PORT}`] : ['.', `--remote-debugging-port=${PORT}`], {
  cwd: ROOT,
  env: { ...process.env, INKLINE_USER_DATA: userData },
  stdio: ['ignore', 'pipe', 'pipe']
})
app.stderr.on('data', (d) => { const s = String(d); if (/error/i.test(s) && !/DevTools|GPU|Autofill/.test(s)) process.stderr.write('[electron] ' + s) })

let ws, seq = 0
const waiters = new Map()
async function connect() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      const page = list.find((t) => t.type === 'page')
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl)
        await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
        ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id) } }
        return
      }
    } catch {}
    await sleep(500)
  }
  throw new Error('无法连接 CDP')
}
const send = (method, params = {}) => new Promise((r) => { const id = ++seq; waiters.set(id, r); ws.send(JSON.stringify({ id, method, params })) })
async function evaluate(expr) {
  const res = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (res.result?.exceptionDetails) throw new Error(JSON.stringify(res.result.exceptionDetails))
  return res.result?.result?.value
}
async function waitFor(expr, label, ms = 8000) {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) { if (await evaluate(expr)) return true; await sleep(150) }
  throw new Error('等待超时：' + label)
}
const clipBackup = execSync('pbpaste').toString()
const results = []
const check = (ok, label) => { results.push([ok, label]); log(ok ? 'PASS' : 'FAIL', label) }
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(S, name), Buffer.from(r.result.data, 'base64'))
}

try {
  await connect()
  await waitFor(`!!document.querySelector('.welcome, .app')`, '首屏')
  check(await evaluate(`typeof window.inkline === 'object' && !!document.querySelector('.welcome')`), '真实 preload 生效，首次启动显示欢迎页')
  check(await evaluate(`document.documentElement.dataset.theme === 'light'`), '默认浅色模式（不随系统深色）')

  // 新建论文（绕过系统对话框）
  await evaluate(`(async () => { await window.inkline.initPaper(${JSON.stringify(paperDir)}, { title: '测试论文', venue: 'conf-8' }); await window.inkline.updateSettings({ lastPaper: ${JSON.stringify(paperDir)} }); location.reload() })()`)
  await sleep(1500)
  await waitFor(`!!document.querySelector('.app .nav-item')`, '论文界面')
  check(existsSync(join(paperDir, 'inkline.yaml')) && existsSync(join(paperDir, 'INKLINE_PROTOCOL.md')), 'initPaper 生成 inkline.yaml 与 INKLINE_PROTOCOL.md')

  // 项目对话写参考稿：先写临时文件再 rename
  mkdirSync(join(paperDir, 'reference'), { recursive: true })
  const md = `# 摘要\n<!-- ink:p1.s1 slot=task -->\n长文档问答要求模型在数万词元中定位证据。\n<!-- ink:p1.s2 slot=motivation -->\n然而，现有方法将文档切成固定长度片段，破坏了跨片段依赖。\n<!-- ink:p1.s3 slot=method -->\n为此，本文提出 StructRAG 框架。\n`
  writeFileSync(join(paperDir, 'reference/.abstract.md.tmp'), md)
  renameSync(join(paperDir, 'reference/.abstract.md.tmp'), join(paperDir, 'reference/abstract.md'))
  await waitFor(`document.querySelectorAll('.row').length === 3`, '参考稿自动出现')
  check(true, '参考稿（临时文件+rename）写入后界面自动出现 3 句')
  check(await evaluate(`document.querySelector('.ref-text').textContent.includes('长文档问答')`), '参考句文本正确')
  check(await evaluate(`document.querySelector('.slot-chip').textContent === '任务介绍'`), '句槽模板已加载（标签显示“任务介绍”而非 task）')

  // 手打：聚焦第一句，用 insertText 模拟键入
  await evaluate(`document.querySelectorAll('.hand-input')[0].focus()`)
  await send('Input.insertText', { text: '长文档问答需要模型在很长的上下文里找证据。' })
  await sleep(100)
  // 回车跳到下一句
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
  await sleep(100)
  check(await evaluate(`document.activeElement === document.querySelectorAll('.hand-input')[1]`), '回车跳到下一句')

  // 粘贴：先放进系统剪贴板，再走真实的 paste 编辑命令（Cmd+V）
  execSync(`printf '%s' '这段是从 AI 那里复制来的' | pbcopy`)
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'v', code: 'KeyV', windowsVirtualKeyCode: 86, modifiers: 4, commands: ['paste'] })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'v', code: 'KeyV', windowsVirtualKeyCode: 86, modifiers: 4 })
  await sleep(200)
  check(await evaluate(`document.querySelectorAll('.hand-input')[1].value === ''`), 'Cmd+V 粘贴被拦截，输入框仍为空')
  check(await evaluate(`!!document.querySelector('.toast') && document.querySelector('.toast').textContent.includes('粘贴')`), '拦截时出现提示')

  // 输入法组字：模拟 composition 期间的回车不应跳句
  await send('Input.imeSetComposition', { text: 'zhong', selectionStart: 5, selectionEnd: 5 })
  await send('Input.insertText', { text: '中文' })
  await sleep(100)
  check(await evaluate(`document.querySelectorAll('.hand-input')[1].value === '中文'`), '输入法上屏文字正常写入')
  await sleep(900)
  const mIme = JSON.parse(readFileSync(join(paperDir, 'mine/abstract.json'), 'utf8'))
  check(mIme.sentences.find((s) => s.id === 'p1.s2')?.stats?.typed === 2, '输入法只按上屏的字计数（拼音字母不算）')

  // 自动保存
  await sleep(1200)
  const minePath = join(paperDir, 'mine/abstract.json')
  const mine = existsSync(minePath) ? JSON.parse(readFileSync(minePath, 'utf8')) : null
  check(!!mine && mine.sentences.find((s) => s.id === 'p1.s1')?.zh === '长文档问答需要模型在很长的上下文里找证据。', 'mine/abstract.json 自动保存了手打内容')
  const s1 = mine?.sentences.find((s) => s.id === 'p1.s1')
  const s2 = mine?.sentences.find((s) => s.id === 'p1.s2')
  check(!!s1?.zhRefHash, '记录了落笔时的参考版本 zhRefHash')
  check((s2?.stats?.pasteBlocked ?? 0) >= 1, '粘贴拦截次数写入 stats')

  // 项目对话改写第一句（保持 id）→ 参考已变更
  writeFileSync(join(paperDir, 'reference/abstract.md'), md.replace('定位证据', '定位并整合分散的证据'))
  await waitFor(`!!document.querySelector('.row.status-stale')`, '参考已变更标记')
  check(true, '参考句改写后，已写的句子标“参考已变更”')
  await shot('e2e-stale.png')

  // 已看过 → 清除
  await evaluate(`[...document.querySelectorAll('.row.status-stale .link-btn')].find(b => b.textContent.includes('已看过')).click()`)
  await waitFor(`!document.querySelector('.row.status-stale')`, '清除变更标记')
  check(true, '点“已看过新参考”后标记清除')
  check(existsSync(join(paperDir, '.inkline/reference-history/abstract')), '旧参考稿已快照到 .inkline/reference-history')

  // 主题切换
  const clickTheme = (label) => evaluate(`[...document.querySelectorAll('.segmented button')].find(b => b.textContent === '${label}').click()`)
  await clickTheme('深色')
  await sleep(300)
  check(await evaluate(`document.documentElement.dataset.theme === 'dark'`), '切换到深色')
  check(JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8')).theme === 'dark', '深色写入设置')
  await shot('e2e-dark.png')
  await clickTheme('浅色')
  await sleep(300)
  check(await evaluate(`document.documentElement.dataset.theme === 'light'`), '切回浅色')

  // 粘贴开关：打开后允许粘贴，并单独记字数；关上后恢复拦截
  const cmdV = async () => {
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'v', code: 'KeyV', windowsVirtualKeyCode: 86, modifiers: 4, commands: ['paste'] })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'v', code: 'KeyV', windowsVirtualKeyCode: 86, modifiers: 4 })
    await sleep(200)
  }
  await evaluate(`document.querySelector('.field.toggle input').click()`)
  await sleep(200)
  await evaluate(`document.querySelectorAll('.hand-input')[2].focus()`)
  await cmdV()
  check(await evaluate(`document.querySelectorAll('.hand-input')[2].value === '这段是从 AI 那里复制来的'`), '打开“允许粘贴”后 Cmd+V 能粘进来')
  await evaluate(`document.querySelector('.field.toggle input').click()`)
  await sleep(200)
  await evaluate(`document.querySelectorAll('.hand-input')[2].focus()`)
  await cmdV()
  check(await evaluate(`document.querySelectorAll('.hand-input')[2].value === '这段是从 AI 那里复制来的'`), '关上开关后再次拦截粘贴')
  await sleep(900)
  const m2 = JSON.parse(readFileSync(join(paperDir, 'mine/abstract.json'), 'utf8'))
  const s3 = m2.sentences.find((s) => s.id === 'p1.s3')
  check(s3?.stats?.pasted === 14 && (s3?.stats?.typed ?? 0) === 0, '粘贴的字单独计入 stats.pasted，不算手打')
  check(JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8')).allowPaste === false, '开关状态写入设置')

  // 导出
  const exp = await evaluate(`window.inkline.exportDraft()`)
  const draft = readFileSync(exp.path, 'utf8')
  check(draft.includes('长文档问答需要模型在很长的上下文里找证据。中文'), '导出中文稿内容正确（同段句子相连）')
  log('导出内容：\n' + draft)

  await evaluate(`document.querySelectorAll('.hand-input')[2].focus()`)
  await sleep(200)
  await shot('e2e-final.png')

  // 打完字立刻关窗：防抖还没到也不能丢
  await evaluate(`document.querySelectorAll('.hand-input')[0].focus()`)
  await send('Input.insertText', { text: '最后一笔' })
  evaluate('window.close()').catch(() => {})
  await new Promise((r) => { app.once('exit', r); setTimeout(r, 4000) })
  const m3 = JSON.parse(readFileSync(join(paperDir, 'mine/abstract.json'), 'utf8'))
  check(m3.sentences.find((s) => s.id === 'p1.s1')?.zh.endsWith('最后一笔'), '打完字立刻关窗，最后的输入也已保存')
} catch (e) {
  check(false, String(e))
  try { await shot('e2e-error.png') } catch {}
} finally {
  app.kill()
  try { execSync('pbcopy', { input: clipBackup }) } catch {}
  const failed = results.filter((r) => !r[0]).length
  console.log(`\n${results.length - failed}/${results.length} 通过；测试论文目录：${paperDir}`)
  process.exit(failed ? 1 : 0)
}
