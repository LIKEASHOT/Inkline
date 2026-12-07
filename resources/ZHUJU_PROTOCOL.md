# 逐句写作协议（给项目对话 / Agent 看）

用户正在用「逐句」手写论文中文初稿。你负责提供**中文参考稿**，用户会对照着一句一句**亲手重写**，不会复制粘贴。请遵守以下约定。

## 你写哪里

- 只写本文件夹下的 `reference/<章节id>.md`。
- 章节 id 见 `zhuju.yaml` 的 `sections`，默认：`abstract` `intro` `related` `method` `experiments` `conclusion`。
- **永远不要写 `mine/`**。那是用户亲手写的稿子。你可以读 `mine/<章节id>.json`（字段 `sentences[].zh`）来了解用户写到哪、写得怎样。

## 格式：每句一个锚点

```markdown
<!-- zj:p1.s1 slot=task -->
大语言模型（Large Language Models, LLMs）已在多种推理任务上展现出强大能力。
<!-- zj:p1.s2 slot=motivation -->
然而，现有方法在长文档场景下难以保持推理一致性。
<!-- zj:p2.s1 -->
第二段的第一句……
```

- 锚点独占一行：`<!-- zj:p<段号>.s<句号> slot=<句槽> -->`，`slot=` 可省略。
- **一个锚点只放一句话。** 段号、句号从 1 开始。
- 专业术语可直接写英文（如 Large Language Models、ablation study），不要硬翻。
- 可以用 `#` 标题行做分隔，逐句会忽略它们。

## 修改时保持 id 稳定

- 改写某句：**保留原 id**，只改文字。用户那边会看到“参考已变更”并对比新旧。
- 在两句之间插入：用字母后缀，如 `p1.s2a`（排在 `p1.s2` 和 `p1.s3` 之间）。
- 删除某句：直接删掉该锚点和文字。**不要重新编号**其余句子。

## 常用句槽（slot）

摘要：`task` → `motivation` → `method` → `contribution`（2–3 句，每句对应 motivation 中的一个缺点）→ `result`。

引言最后一段：`contribution`；相关工作最后一段：`difference`（与本文的具体区别）；方法框架图说明：`caption`；实验：`sota` `ablation` `analysis` `visualization`。

每句话都要有信息量；用领域内通用的词，不要造词。
