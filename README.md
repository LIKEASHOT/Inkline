# 逐句 · Inkline

**一句一句，亲手把论文写出来。**

AI 可以几分钟写完一整篇论文，但直接复制粘贴，内容会被你“选择性忽略”——写的人自己都没真正读过。逐句是一个桌面写作工具：AI 给你参考稿，你对照着**逐句手打**，输入框不接受粘贴。

> 依据的写作理念：论文是“八股文”，每个章节、每句话该写什么基本固定（摘要：任务 → 现有缺点 → 方法 → 贡献点 → 实验效果）；审稿人只花 10–15 分钟、只看重点；初稿必须自己写。逐句把这些规范做成每句话旁边的“句槽”提示。

## 工作流（v0.1：中文初稿）

```
项目对话（本地 Claude Code / Codex）          逐句
  └─ 写 reference/<章节>.md  ──自动同步──▶  左栏：参考句（带句槽标签）
                                            右栏：你逐句手打（禁粘贴）
  ◀── 读 mine/<章节>.json ──────────────────  自动保存
```

- **对照模式**：参考句与你的输入逐句对齐；聚焦某句时显示这句该写什么。
- **禁粘贴**：拦截粘贴与拖放，不影响中文输入法；拦下次数会被记录。
- **参考已变更**：项目对话改了某句，你写过的那句会被标出来，绝不自动挪动你的文字。
- **篇幅预设**：会议 8 页（默认）/ 9 页 / 期刊 / 自定义。
- **导出中文稿**：合并为 `export/draft-zh.md`，发给同组同学“以审稿人的方式”看。

### 让你的项目对话配合逐句

新建论文时，逐句会在论文文件夹里生成 `INKLINE_PROTOCOL.md`。把它的内容放进项目对话的 `CLAUDE.md` / `AGENTS.md`（或让它先读这个文件）。最重要的一条：**改稿时保持句子编号不变**，插入用 `p1.s2a`，删除不重排。

参考稿格式：

```markdown
<!-- ink:p1.s1 slot=task -->
长文档问答要求模型在数万词元中定位并整合分散的证据。
<!-- ink:p1.s2 slot=motivation -->
然而，现有方法将文档切成固定长度片段，破坏了跨片段依赖。
```

完整规格见 [docs/SPEC.md](docs/SPEC.md)。

## 开发

需要 Node.js 22+、macOS（其他平台未测试）。

```bash
npm install
# 国内网络下载 Electron 慢可用镜像：
# ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ npm install
npm run dev        # 开发模式
npm test           # 单元测试
npm run e2e        # 端到端测试（启动真实 Electron）
npm run typecheck
npm run install-app  # 打包并安装到 /Applications（会先退出正在运行的逐句）
```

技术栈：Electron + electron-vite + React + TypeScript，chokidar 监听文件。

## 路线图

- [x] v0.1 中文初稿：句槽编辑器、参考稿文件同步、禁粘贴、导出中文稿
- [ ] v0.2 英文稿：用本机已登录的 Codex CLI 把**你写的中文**翻成英文参考，再对照手打；导出 `.tex`
- [ ] 篇幅预算：本地 latexmk 编译，按章节测页数（方案见 [docs/research/latex-page-measure.md](docs/research/latex-page-measure.md)）
- [ ] 审稿人 10 分钟视图、贡献点追踪（缺点 ↔ 贡献 ↔ 方法 ↔ 实验）、AI 审稿

## 许可

MIT
