# 逐句 v0.1 规格（中文稿阶段）

> 这份文档是前端、后端、外部项目对话三方的约定。改契约先改这里和 `src/shared/*.ts`。

## 0. 范围

v0.1 只做**中文初稿**：

1. 外部“项目对话”（本地 Claude Code / Codex）往论文文件夹的 `reference/` 写**中文参考稿**。
2. 逐句监听文件变化，把参考稿按句显示在左侧**对照栏**。
3. 用户在右侧逐句**手打中文**（正文禁止粘贴），自动保存到 `mine/`。
4. 项目对话可以读 `mine/` 看用户写了什么，但**永远不写 `mine/`**。

不在 v0.1：英文阶段（Codex 翻译、英文对照、tex 导出）、页数预算、审稿视图、贡献点矩阵。数据结构给英文留了位置（`MineSentence.en`），读写时必须原样保留未知字段。

技术栈：Electron 45 + electron-vite 6 + React 19 + TypeScript；chokidar 6 监听；yaml 解析配置。

```
src/shared/   契约（model.ts / ipc.ts）——三方只读，改动需先对齐
src/main/     主进程（后端负责）
src/preload/  preload 桥（后端负责）
src/renderer/ 界面（前端负责）
resources/templates/  句槽模板 YAML
docs/research/        调研产出
```

## 1. 论文文件夹布局

用户选择任意一个文件夹作为论文文件夹（`paperDir`）：

```
<paperDir>/
  longhand.yaml              论文配置（App 写；用户也可手改）
  LONGHAND_PROTOCOL.md       给项目对话看的写作协议（initPaper 时生成）
  reference/              ← 项目对话写；App 只读
    abstract.md
    intro.md
    related.md
    method.md
    experiments.md
    conclusion.md
  mine/                   ← App 写；项目对话只读
    abstract.json …
  export/
    draft-zh.md           exportDraft 产物
  .longhand/
    reference-history/<section>/<yyyyMMdd-HHmmss>.md   参考稿每次变化前的快照
```

### longhand.yaml

```yaml
title: 论文标题
venue: conf-8          # conf-8 | conf-9 | journal | custom
pageLimit: 8
sections:
  - { id: abstract,    title: Abstract }
  - { id: intro,       title: Introduction }
  - { id: related,     title: Related Works }
  - { id: method,      title: Method }
  - { id: experiments, title: Experiments }
  - { id: conclusion,  title: Conclusion }
```

venue 预设：conf-8 → pageLimit 8；conf-9 → 9；journal → 14；custom → 用户填。默认 conf-8。

## 2. 参考稿锚点语法（reference/<section>.md）

每句前一行放锚点，锚点独占一行：

```markdown
<!-- lh:p1.s1 slot=task -->
大语言模型（Large Language Models, LLMs）已在多种推理任务上展现出强大能力。
<!-- lh:p1.s2 slot=motivation -->
然而，现有方法在长文档场景下……
```

- 正则：`^\s*<!--\s*lh:(p\d+\.s\d+[a-z]?)(?:\s+slot=([A-Za-z0-9_-]+))?\s*-->\s*$`
- 句子 id：`p<段>.s<句>`，从 1 开始；插入用一个小写字母后缀（`p1.s2a` 排在 `p1.s2` 与 `p1.s3` 之间）。
- 句子文本 = 该锚点之后、下一个锚点之前的所有行：去掉空行、去掉以 `#` 开头的 Markdown 标题行、去掉其他 HTML 注释，剩余行 trim 后以**空字符串**连接（中文不需要空格；若相邻两侧都是 ASCII 字母数字则以一个空格连接）。
- 第一个锚点之前的非空文本、或整个文件没有锚点时的全部文本 → `unanchored`（按空行分块），界面整块显示，不参与逐句对照。
- 重复 id：保留第一个，后者记入 `warnings`。格式不对的 `lh:` 注释记入 `warnings`。
- `hash` = 句子文本 sha1 的前 12 位十六进制。
- 排序：按段号、句号数字升序，字母后缀排在同号之后。显示顺序以此为准，而非文件中的出现顺序。

## 3. 我的稿（mine/<section>.json）

```json
{
  "version": 1,
  "sectionId": "abstract",
  "sentences": [
    { "id": "p1.s1", "zh": "……", "zhRefHash": "a1b2c3d4e5f6",
      "stats": { "typed": 42, "pasteBlocked": 1 }, "updatedAt": 1765000000000 }
  ]
}
```

- 句子 id 与参考稿共用同一命名空间。用户可以新增参考稿里没有的句子（在段尾追加 `p<段>.s<下一个号>`，或新段）。
- `zhRefHash`：用户**第一次**在这句输入时记录当时参考句的 hash。之后参考句 hash 变了 → 界面标“参考已变更”，用户可查看新旧差异，点“已读”后更新为新 hash。
- **绝不**因为参考稿重新分句就自动把用户的文字挪到别的 id 上。参考稿里消失的 id，若用户已写内容，仍显示（标“参考已删除”）。
- 保存：整章写入，**原子写**（写临时文件再 rename）。保留文件里所有未知字段（包括 `en`）。
- 文件不存在 → 视为空章节。

## 4. 主进程职责（后端）

1. **设置**：`<userData>/settings.json`，`AppSettings`。
2. **openPaper**：读 `longhand.yaml`（缺字段补默认值，未知字段保留）；读每章 reference + mine；启动 chokidar 监听 `reference/`。同一时刻只打开一篇论文，打开新论文时关掉旧监听。
3. **监听**：
   - 项目对话常用“写临时文件再 rename”，要能处理 unlink→add、change、add；按文件防抖 ~300ms 后重新解析，推 `evt:reference-changed`。
   - 只认 `reference/<sectionId>.md` 且 sectionId 在配置里的文件；其他忽略。
   - 解析出的内容与上次不同才推送；推送前把**旧内容**快照到 `.longhand/reference-history/`。
4. **initPaper**：建目录与 `longhand.yaml`、`LONGHAND_PROTOCOL.md`（模板在 `resources/LONGHAND_PROTOCOL.md`），已存在的文件不覆盖。
5. **exportDraft**：按章节顺序、句子顺序合并 `mine` 的 zh 为 Markdown：`# <Section title>`，同段句子直接相连，段与段空一行。
6. **getTemplates**：读 `resources/templates/*.yaml`（开发时在项目根，打包后在 `process.resourcesPath`）。
7. **窗口**：macOS 隐藏式标题栏（`titleBarStyle: 'hiddenInset'`），最小 1100×700；自定义菜单时**必须保留** `role: 'editMenu'`，否则撤销/全选快捷键失效；`contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`。
8. 所有路径处理要支持中文路径（项目本身就在 `~/Desktop/逐句`）。

## 5. 前端职责（界面）

- 布局：左侧章节导航；中间对照栏（参考句）与我的稿逐句对齐；顶部当前章节与句槽提示。
- 对照模式：参考句始终可见；我的输入框逐句对应。
- **禁粘贴**：在我的输入框拦截 `paste`、`drop`、`beforeinput(insertFromPaste|insertFromDrop|insertReplacementText 来自拖拽)`；不碰 composition 事件（中文输入法正常）。被拦截时轻提示并计入 `stats.pasteBlocked`。参考栏可以选中、可以复制——但复制了也粘不进来。
- 无 `window.longhand` 时（浏览器里跑 renderer）使用 mock，方便独立开发。
- 视觉：Claude 风格暖色——象牙白底、暖近黑文字、陶土橙强调色、正文衬线体，中文 PingFang SC / Songti SC。不使用 Claude 的 logo 与名字。

## 6. 外部项目对话协议

见 `resources/LONGHAND_PROTOCOL.md`（initPaper 时复制到论文文件夹），也可以把它贴进项目对话的 `CLAUDE.md` / `AGENTS.md`。
