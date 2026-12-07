# 句槽模板调研说明（AI / CV / NLP 顶会论文）

> 对应模板产出：`resources/templates/{abstract,intro,related,method,experiments,conclusion}.yaml`
> 目标场景：计算机领域（AI / CV / NLP）8 页会议论文（如 CVPR / ICCV / ECCV / NeurIPS / ICML / ICLR / ACL / EMNLP / AAAI），对应 `longhand.yaml` 默认的 `conf-8` 预设。

---

## 一、设计原则与兼容说明

1. **导师规范为最高优先级**：所有章节的句槽划分、`guidance` 要点及篇幅建议均严格对齐导师规范（摘要逐句结构、引言动机图与贡献点、相关工作末段写区别、方法“图 + caption 看懂 85%”、实验四类必选内容与丰富图表、8 页篇幅分配、每句有信息量、用领域通用词不造词）。
2. **与现有写作协议完全兼容**：`resources/LONGHAND_PROTOCOL.md` 已约定的 11 个常用句槽键（`abstract` 的 `task` / `motivation` / `method` / `contribution` / `result`、`intro` 的 `contribution`、`related` 的 `difference`、`method` 的 `caption`、`experiments` 的 `sota` / `ablation` / `analysis` / `visualization`）全部原样保留，并在此基础上按顶会通用结构补全其余句子类型。
3. **句槽 ≠ 段落号**：除摘要外，其余章节均为多段结构。句槽表示“该句承担的修辞/信息功能”，不与段号强绑定；每个槽位的 `hint` 中标注了其常见位置（如第 1 段、最后一段、各模块小节开头）与中文初稿常用句式。
4. **结构校验契约**：严格符合 `src/shared/model.ts` 中的 `SlotTemplate` / `SlotDef` 类型；`key` 均为 `[a-z0-9_-]` 小写英文，`label` 控制在 6 字以内，`guidance` 为 3–8 条单句中文要点。

### 8 页会议篇幅预算总览

| 章节 | 导师规范预算 | 建议实操目标（8 页正文） | 备注 |
| :--- | :--- | :--- | :--- |
| Abstract + Intro + Related | 到第 2 页结束，最多占第 3 页 1/4（≤ 2.25 页） | ~2.0–2.2 页（摘要 ~0.25 + 引言 ~1.1–1.25 + 相关工作 ~0.55–0.7） | 越紧凑越能给实验留足空间 |
| Method | 2.5–3 页 | 2.5–3 页（含框架主图，以导师规范为准） | 与实验 ≥ 3.5 页冲突时先压缩前三节与结论，不压方法到 2.5 页以下 |
| Experiments | 约 3.5 页，只能多不能少 | ≥ 3.5 页 | 必含 SOTA 对比表、消融、贡献点分析、可视化 |
| Conclusion | （未单独指定） | ~0.25–0.35 页 | 1–2 段收束 + 局限性与未来工作 |

---

## 二、分章节调研依据

### 1. 摘要（`abstract.yaml`）

- **句槽**：`task` → `motivation` → `method` → `contribution`（2–3 句）→ `result`
- **导师规范依据**：
  - 第 1 句介绍 task；第 2 句指出 related works 的缺点（motivation）；第 3 句总结本文方法；随后 2–3 句展开主要贡献点，且必须与前面的缺点**一一对应**，说明方法如何解决这些缺点；最后一句总结实验效果，结果突出时可写定量指标。
- **公开指南交叉印证**：
  - Bill Freeman（MIT）[*How to Write a Good CVPR Submission*](https://billf.mit.edu/sites/default/files/files/documents/cvprPapers.pdf) 与 Jia-Bin Huang [*How to Write a Clear Paper*](https://www.slideshare.net/slideshow/how-to-write-a-clear-paper-111082531/111082531) 均将顶会摘要归纳为紧凑的 5 步流（Context/Problem → Gap → Approach → Key Ideas → Results），强调单段 150–250 词、零废话。
  - Noah A. Smith [*Writing Well*](https://n-smith.github.io/writing-well.html) 强调科学主张精确、避免空洞形容词与无根据的夸大，以及不生造无必要的新术语。
- **有把握之处**：摘要结构高度标准化，导师规范与 `LONGHAND_PROTOCOL.md` 已精确到句级，5 个槽位顺序清晰、无歧义。
- **没把握 / 需关注之处**：部分作者习惯在摘要末尾加一句代码开源承诺（如“代码将开源于……”），当前未单设 `code` 槽，可归入 `result` 句尾或由用户按需补充。

---

### 2. 引言（`intro.yaml`）

- **句槽**：`background`, `existing`, `motivation`, `caption`, `insight`, `method`, `result`, `contribution`
- **导师规范依据**：
  - 审稿人重点看**引言的动机图（阐述 motivation）**和**最后一段（罗列贡献点，极其重要）**；
  - 与摘要、相关工作共同卡在第 2 页结束（最多占第 3 页 1/4）。
- **公开指南交叉印证**：
  - John Swales 的 **CARS（Creating a Research Space）三步模型**是学术引言的经典框架：Move 1 确立领域（`background` + `existing`）→ Move 2 确立研究空白（`motivation` + `caption`）→ Move 3 占据空白（`insight` + `method` + `result` + `contribution`）。
  - Simon Peyton Jones（Microsoft Research）[*How to Write a Great Research Paper*](https://www.microsoft.com/en-us/research/publication/how-to-write-a-great-research-paper/) 提出“用具体例子先传达直觉（intuition）”、“在引言末尾明确列出可核验的贡献清单（list of contributions）——审稿人会直接拿它当评分核对表”。
  - Devi Parikh [*Planning Paper Writing*](https://medium.com/@deviparikh/planning-paper-writing-14502758ec5) 与 Jia-Bin Huang [*Awesome Research Tips*](https://github.com/jbhuang0604/awesome-tips) 均强调第 1 页右上角/顶部的 Teaser / Motivation Figure 是审稿人建立第一印象的关键，需用图注把“旧方法为什么失败 + 新方法怎么破局”讲透。
  - Stanford CS224U [*Writing NLP Papers*](https://web.stanford.edu/class/cs224u/slides/cs224u-writing-slides.pdf) 强调以“理性重构（rational reconstruction）”写引言，而非按研究过程中的弯路流水账叙事。
- **有把握之处**：4 段式漏斗结构（背景→现有与痛点→直觉与方法→贡献列表）在 CV/NLP/ML 顶会几乎通用；把 `caption` 与 `contribution` 单列并高优强调完全符合导师与顶会审稿习惯。
- **没把握 / 需关注之处**：
  - 是否在 `intro` 中直接包含 `caption` 槽（见第四节待确认项 3）。
  - 部分论文会在引言末尾加 1 句“全文组织结构（The rest of the paper is organized as follows...）”，但现代 AI 顶会普遍认为这句没有信息量、浪费宝贵篇幅（Jia-Bin Huang 与 Vered Shwartz 均明确建议删去），故本模板刻意不设该槽。

---

### 3. 相关工作（`related.yaml`）

- **句槽**：`scope`, `taxonomy`, `survey`, `limitation`, `difference`
- **导师规范依据**：
  - 前面各段综述与本文最相关工作的方法特点（`taxonomy` + `survey` + `limitation`）；
  - **最后一段说明本文方法与相关工作的区别，即创新点，必须具体、言之有物**（`difference`）；
  - 与摘要、引言一起结束于第 2 页末（最多占第 3 页 1/4）。
- **公开指南交叉印证**：
  - Simon Peyton Jones [*How to Write a Great Research Paper*](https://www.microsoft.com/en-us/research/publication/how-to-write-a-great-research-paper/) 与 Frédo Durand（MIT CSAIL）[*Notes on Writing*](https://people.csail.mit.edu/fredo/PUBLI/writing.pdf) 指出，糟糕的相关工作是“A 做了 X，B 做了 Y”的罗列清单，优秀的相关工作必须按技术维度分组归类（taxonomy），并真诚、准确地承认前人优点、具体指出机制差异。
  - Vered Shwartz [*Tips for Writing NLP Papers*](https://veredshwartz.medium.com/tips-for-writing-nlp-papers-15822f79024f) 同样强调要围绕“与本文的异同”组织文献，避免空泛贬低前人。
- **有把握之处**：用“主题分类 → 方法特点 → 现有局限”组织前几段，用“与本文具体区别”收尾，逻辑闭环清晰且高度凝练。
- **没把握 / 需关注之处**：
  - **章节顺序**：CV 顶会（CVPR/ICCV/ECCV）多将 Related Work 放在第 2 节（与本项目默认 `longhand.yaml` 一致）；部分 NLP/ML 论文（ACL/NeurIPS）会将其放在实验之后、结论之前，以便读者理解方法后再读对比。当前模板按导师规范（第 2 节）编写。
  - **差异对比位置**：另一常见写法是在**每个子主题段末尾**各写 1–2 句与本文的区别；本模板严格遵循导师要求，统一归口到最后一段的 `difference` 槽。

---

### 4. 方法（`method.yaml`）

- **句槽**：`formulation`, `overview`, `caption`, `module_goal`, `mechanism`, `equation`, `intuition`, `training`, `complexity`
- **导师规范依据**：
  - **审稿人主要看方法框架图和 caption，框架图 + caption 要能让审稿人看懂方法的 85%**；
  - 8 页会议中占 2.5–3 页；
  - 每句话有信息量、用领域通用词汇不造词。
- **公开指南交叉印证**：
  - Jia-Bin Huang [*Awesome Research Tips*](https://github.com/jbhuang0604/awesome-tips) 专门强调 Overview Figure + 自包含 Caption 的重要性，以及“先给高层次架构再逐模块拆解、每个公式后必解释所有符号”的写法。
  - Simon Peyton Jones 强调先讲直觉（`intuition`）与模块目标（`module_goal`），再进形式化推导（`equation`），避免读者一上来迷失在符号海洋里。
  - NeurIPS / ICML 官方评审与作者指南（如 [NeurIPS Paper Checklist](https://neurips.cc/Conferences/2025/PaperChecklist)）越来越看重理论假设、算法细节清晰度与计算复杂度披露（`complexity`）。
- **有把握之处**：9 个句槽覆盖了从 Preliminaries、Overview、主图 Caption、核心模块（动机-机制-公式-直觉循环）到训练推理与复杂度分析的完整链路，且对 AI/CV/NLP 三大子方向都通用。
- **没把握 / 需关注之处**：
  - **偏理论 / 偏分析类论文**：若论文以定理证明（Theorem / Proof / Theoretical Analysis）为主而非深度学习架构设计，`module_goal`、`caption`（框架图）的权重会下降，可能需要额外的 `assumption` / `theorem` / `proof_sketch` 槽。当前模板面向占顶会绝大多数的**方法/模型提出类（method-driven）论文**。
  - **Algorithm 伪代码**：若方法包含伪代码块，其说明文字可复用 `mechanism` 与 `caption` 槽，未单独为伪代码拆槽以防句槽过多。

---

### 5. 实验（`experiments.yaml`）

- **句槽**：`setup`, `implementation`, `sota`, `ablation`, `analysis`, `visualization`, `caption`, `error_analysis`
- **导师规范依据**：
  - 篇幅约 **3.5 页，只能多不能少**；
  - 必须有 **ablation study、与 SOTA 方法对比的表格、可视化结果、与贡献点相关的分析实验**；
  - 图表形式需丰富：表格、柱状图、折线图、可视化图（雷达图等为加分项）。
- **公开指南交叉印证**：
  - Bill Freeman [*How to Write a Good CVPR Submission*](https://billf.mit.edu/sites/default/files/files/documents/cvprPapers.pdf) 与 Jia-Bin Huang [*How to Write a Clear Paper*](https://www.slideshare.net/slideshow/how-to-write-a-clear-paper-111082531/111082531) 强调实验部分的核心是“用证据回答审稿人可能提出的所有质疑”，尤其是严谨的消融与可视化对比，且段落要“先结论后数字”。
  - [ACL Rolling Review Responsible NLP Research Checklist](https://aclrollingreview.org/responsible-nlp-research-checklist/) 与 [NeurIPS Paper Checklist](https://neurips.cc/Conferences/2025/PaperChecklist) 强调评测设定透明、超参/算力复现细节（`setup`, `implementation`）及错误/失败案例分析（`error_analysis`）。
  - Devi Parikh [*Shortening Papers to Fit Page Limits*](https://deviparikh.substack.com/p/shortening-papers-to-fit-page-limits) 提醒在紧缩篇幅时切勿牺牲核心实验与消融，可将次要实现细节放入附录。
- **有把握之处**：8 个槽位完整覆盖了导师指定的四大必选实验模块（`sota`, `ablation`, `analysis`, `visualization`）与复现基础（`setup`, `implementation`），并把图表图注（`caption`）和失败案例（`error_analysis`）纳入规范。
- **没把握 / 需关注之处**：
  - **人工评估（Human Evaluation）**：在生成式 AI（LLM / 图像视频生成）论文中，用户调研/人工评估常见，但并非所有 CV/NLP 论文必选；当前建议归入 `analysis` 或 `sota` 子实验，不单独占槽，避免对非生成任务造成噪音。
  - **统计显著性 / 多次随机种子方差**：NeurIPS/ICML 强烈建议报告 error bar / 多次运行均值与标准差，当前已体现在 `setup`/`sota` 的公平透明原则中，但未硬性规定必须出现在每篇论文的句槽里（CV 顶会因训练成本高往往只报单次运行）。

---

### 6. 结论（`conclusion.yaml`）

- **句槽**：`summary`, `takeaway`, `limitation`, `future_work`
- **导师规范依据**：遵循“每句话有信息量、用领域通用词汇不造词”的通用规范，按顶会惯例补全。
- **公开指南交叉印证**：
  - Stanford CS224U [*Writing NLP Papers*](https://web.stanford.edu/class/cs224u/slides/cs224u-writing-slides.pdf) 与 Vered Shwartz [*Tips for Writing NLP Papers*](https://veredshwartz.medium.com/tips-for-writing-nlp-papers-15822f79024f) 强调结论不要机械复述摘要，而要提炼高层发现并诚实讨论局限。
  - [ARR Responsible NLP Checklist](https://aclrollingreview.org/responsible-nlp-research-checklist/) 与 [NeurIPS Paper Checklist](https://neurips.cc/Conferences/2025/PaperChecklist) 均将 Limitations 列为必需项或强推荐项。
- **有把握之处**：4 个句槽精炼且覆盖了顶会结论的全部核心功能。
- **没把握 / 需关注之处**：
  - **独立 Limitations / Ethics / Broader Impact 章节**：ACL/EMNLP 要求将 `Limitations` 写成单独的无编号节（不计入 8 页上限），NeurIPS 也有单独的 checklist / Broader Impact 说明；本模板暂按常见 6 章结构将 `limitation` 放在 `conclusion` 中。

---

## 三、参考资料链接汇总

1. Bill Freeman (MIT), *How to Write a Good CVPR Submission*: <https://billf.mit.edu/sites/default/files/files/documents/cvprPapers.pdf>
2. Frédo Durand (MIT CSAIL), *Notes on Writing*: <https://people.csail.mit.edu/fredo/PUBLI/writing.pdf>
3. Simon Peyton Jones (Microsoft Research), *How to Write a Great Research Paper*: <https://www.microsoft.com/en-us/research/publication/how-to-write-a-great-research-paper/>
4. Jia-Bin Huang, *Awesome Research Tips*: <https://github.com/jbhuang0604/awesome-tips>
5. Jia-Bin Huang, *How to Write a Clear Paper* (Slides): <https://www.slideshare.net/slideshow/how-to-write-a-clear-paper-111082531/111082531>
6. Devi Parikh, *Planning Paper Writing*: <https://medium.com/@deviparikh/planning-paper-writing-14502758ec5>
7. Devi Parikh, *Shortening Papers to Fit Page Limits*: <https://deviparikh.substack.com/p/shortening-papers-to-fit-page-limits>
8. Stanford CS224U, *Writing NLP Papers* (Slides): <https://web.stanford.edu/class/cs224u/slides/cs224u-writing-slides.pdf>
9. Noah A. Smith, *Writing Well*: <https://n-smith.github.io/writing-well.html>
10. Vered Shwartz, *Tips for Writing NLP Papers*: <https://veredshwartz.medium.com/tips-for-writing-nlp-papers-15822f79024f>
11. ACL Rolling Review, *Responsible NLP Research Checklist*: <https://aclrollingreview.org/responsible-nlp-research-checklist/>
12. NeurIPS, *Paper Checklist Guidelines*: <https://neurips.cc/Conferences/2025/PaperChecklist>

---

## 四、建议与用户确认的问题清单

1. **图注（`caption`）的写作流定位**：我们在 `intro`、`method`、`experiments` 中都加入了 `caption` 句槽以落实导师对动机图/框架图/实验图表的重点要求。由于 v0.1 的 `exportDraft` 会把 `mine/` 里的句子直接按段拼接为 Markdown，请确认用户是否希望把图注作为独立段落纳入“逐句手写”，还是仅作为章节顶部的写作提醒？
2. **8 页会议的篇幅边界（已决定：以导师规范为准，v0.2 默认 前三节 ≤ 2.25 页、方法 2.5–3 页、实验 ≥ 3.5 页）**。调研时的原建议如下，仅供参考：导师单章要求相加（前 3 节 ≤ 2.25 页 + 方法 2.5–3 页 + 实验 ≥ 3.5 页 + 结论 ~0.25 页 = 8.5–9.0 页）略超 8 页上限。在 v0.2 实现自动页数预算提醒时，建议将 8 页会议的默认推荐范围定为：**前 3 节 ≤ 2.0 页（硬红线 2.25 页）、方法 2.25–2.5 页（软上限 2.75 页）、实验 ≥ 3.5 页、结论 ~0.25 页**——请确认是否符合导师对实际投稿的偏好。
3. **Related Work 对比方式与位置**：当前严格按导师规范将 `difference` 放在 Related Work 最后一段，且默认 Related Work 位于第 2 节。如果用户后续投 ACL/NeurIPS 需要将 Related Work 后置或分小段对比，是否需要提供备选模板？
4. **理论型论文 / ACL 独立 Limitations**：当前模板面向最常见的“方法提出型” AI/CV/NLP 论文。若用户有偏理论证明的文章或投 ACL 系需要独立 `limitations` 章节，后续可扩展对应模板。
5. **句槽粒度与 `LONGHAND_PROTOCOL.md` 同步**：目前 6 份模板共有 39 个句槽定义（单章 4–9 个）。待用户审阅确认后，将 `resources/templates/*.yaml` 正式移入 `resources/templates/` 时，建议同步更新 `resources/LONGHAND_PROTOCOL.md` 中的“常用句槽”列表，让外部项目对话也能准确打标新增的句槽（如 `background` / `insight` / `formulation` / `module_goal` / `setup` / `limitation` 等）。
