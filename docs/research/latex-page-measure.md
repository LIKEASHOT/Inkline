# 本地 LaTeX 按章节精确测页数调研（面向 v0.2）

> 目标：在「逐句」v0.2 接入本地 `latexmk` 编译时，自动且可靠地获取每个章节（`abstract` 及各个 `\section`）的**起止页码**和**页内位置百分比（如“第 3 页 24%”）**，用于自动检查导师的篇幅预算（如：`abstract + intro + related` 到第 2 页结束、最多占第 3 页 1/4；`method` 2.5–3 页；`experiments` ≥ 3.5 页）。

---

## 一、四种技术方案横向对比

| 方案 | 原理 | 能拿到的信息 | 精度 | 优缺点与主要坑点 | 推荐度 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. `.aux` 中的 `\newlabel`（或 `.toc` 的 `\contentsline`）** | 给每个 `\section` 打 `\label`，解析 `.aux` 里的 `\newlabel{sec:xx}{{编号}{页码}...}` | 仅**起始逻辑页码**（整数） | 页级（无法分辨“第 3 页 1/4”与“第 3 页 95%”） | **优点**：零宏包依赖，几乎零侵入。<br>**缺点**：① 无页内纵/横坐标，无法判断 1/4 页；② 拿到的是逻辑页码 `\thepage`（罗马数字/前缀会被干扰，不如物理页码）；③ 缺少章节精确结束点。 | ★☆☆☆☆（不满足页内位置需求） |
| **2. `zref-abspage` + `zref-savepos`** | 使用 CTAN 标准宏包 `zref` 的两个模块，在章节起止处调用 `\zsavepos` 并扩展保存 `abspage`、`posx`、`posy` | **绝对物理页码** + 精确到 **`sp`**（$1\,\text{pt} = 65536\,\text{sp}$）的 `(x, y)` 坐标 | 亚像素级（可区分单栏/双栏精确占比） | **优点**：① 跨引擎统一（`pdfLaTeX` / `XeLaTeX` / `LuaLaTeX` 自动适配底层原语）；② `abspage` 永远是 1-based 物理页号；③ 配合 `latexmk` 自动完成两遍编译收敛；④ 输出结构稳定，易于 App 解析。<br>**坑点**：① `\zsavepos` 默认**只存 `posx`/`posy` 不存 `abspage`**，必须显式调用 `\zref@addprops{savepos}{abspage}`；② 需注意 `\section` 孤行保护引发的换页时机（见第二节）。 | ★★★★★（**推荐**） |
| **3. 引擎原语 `\pdfsavepos` / `\pdflastxpos` / `\pdflastypos`** | 直接调用 pdfTeX 原语（或 LuaTeX 的 `\savepos` / `\lastxpos` / `\lastypos`）写入自定义辅助文件 | 同上（物理页码需自维护船出计数 `shipout`） | 亚像素级 | **优点**：不依赖 `zref` 宏包。<br>**缺点**：① 引擎碎片化严重（pdfTeX 用 `\pdfsavepos`，LuaTeX ≥ 0.85 用 `\savepos`，XeTeX 用 `\pdfsavepos`）；② 自己维护绝对页码（避免 `\pagenumbering{roman}` 干扰）和异步 `\write` 延迟展开极易踩坑，本质是在重复造 `zref` 的轮子。 | ★★☆☆☆（不如直接用 `zref`） |
| **4. 读 `.log`（或 `synctex.gz` / 解析 PDF 文本）** | 解析编译日志里的 `[1] [2]` 船出标记，或解析 PDF / SyncTeX 反查标题坐标 | `.log` 只有粗略页号；PDF/SyncTeX 可得坐标 | `.log` 极粗；PDF 脆弱 | **优点**：完全不改 `.tex`。<br>**缺点**：① `.log` 默认不打印章节纵坐标，且浮动体/警告会打乱行序；② 解析 PDF 文本匹配标题极易被双栏折行、自定义标题样式（如 CVPR 全大写/小号罗马数字编号）、正文出现同名短语误判；③ `synctex.gz` 映射的是源码行号而非语义章节结构，遇到 `\input` 拆文件或宏展开时维护成本高。 | ★★☆☆☆（仅可作为完全无法改 `.tex` 时的兜底） |

**结论**：采用 **`zref-abspage` + `zref-savepos`** 配合一个极简辅助样式文件 `longhand-measure.sty` 是最可靠、跨引擎且最易维护的方案。官方文档参见 [CTAN: zref](https://www.ctan.org/pkg/zref)（[zref.pdf](https://mirrors.ctan.org/macros/latex/contrib/zref/zref.pdf)）。

---

## 二、两个必须避开的 LaTeX 排版陷阱

### 陷阱 1：孤行保护（Orphan Heading）导致的起止点错页

如果直接在 `\section` 之前打点（例如 `\AddToHook{cmd/section/before}`），此时 TeX 尚未做标题防孤行换页判断：
- 若上一页底部只剩 2 行，LaTeX 会把新章节标题推到**下一页顶部**；
- 写在 `\section` **之前**的锚点会留在**上一页底部**，它记录的其实是**上一节的结束位置**，而不是新章节的起始位置！

**正确做法**：
- 在 `\section` **之前**（`before` 钩子）：仅记录**上一节的结束点**（`end`）；
- 在 `\section` **标题实际落位处**（例如 `\@afterheading` 之后，或通过钩子挂在标题排版完成后）：记录**当前节的起始点**（`start`）；
- 在正文结束处（`\bibliography` / `\printbibliography` / `\appendix` 之前，或无参考文献时的 `\AtEndDocument`）：记录**最后一节的结束点**，避免把 References 或 Appendix 误算进 `Conclusion` 的页数。

### 陷阱 2：双栏模板（CVPR / ICCV / ACL / ICML / AAAI）与页边距校准

AI/CV/NLP 顶会分为**双栏**（CVPR、ICCV、ECCV、ACL、EMNLP、ICML、AAAI）与**单栏**（NeurIPS、ICLR）两类：
1. **必须扣除页边距**：`\zposy` 以物理页面**底边**为 0，向上递增（单位 `sp`）。若直接用 `(\paperheight - posy) / \paperheight`，由于上下页边距共占 ~18%–22%，版心第一行会被算成 ~10%，最后一行会被算成 ~89%，无法直观对齐人眼的“第 3 页 1/4”。正确做法是记录版心顶部 `textTop` 与高度 `\textheight` 来归一化。
2. **双栏必须结合 `posx` 判断左栏还是右栏**：在双栏 CVPR 第 3 页左栏中段（`y` 走到版心 50%），实际页面阅读填充率是 **25%（正好 1/4 页）**，而非 50%！因此必须同时输出 `posx` 与 `\if@twocolumn` 标志。

---

## 三、最小可用方案（MVP）

### 1. 需要在用户 `main.tex` 里加什么？

**方式 A（推荐，最显式稳定）**：把「逐句」自带的 `longhand-measure.sty` 放到论文编译目录（或通过 `TEXINPUTS` 指定路径），在用户 `main.tex` 的 `\documentclass{...}` 之后加 **1 行**：

```latex
\usepackage{longhand-measure}
```

> **方式 B（v0.2 零侵入进阶，可选）**：如果不想改用户 `main.tex`，App 调用 `latexmk` 时可通过 `-usepretex` 注入（仅在用户 `\documentclass` 后生效需用 `\AddToHook{begindocument/before}`）：
> ```bash
> latexmk -pdf -interaction=nonstopmode \
>   -usepretex='\AddToHook{begindocument/before}{\RequirePackage{longhand-measure}}' \
>   main.tex
> ```
> 注：方式 B 要求较新的 LaTeX2e（TeX Live 2021+）且部分特殊 class 可能与 `usepretex` 冲突，MVP 阶段建议优先支持方式 A，并用方式 B 作为无修改探测。

### 2. `longhand-measure.sty` 最小实现（约 70 行）

该宏包同时完成三件事：① 用 `zref-savepos` + `zref-abspage` 在 `abstract`、每个 `\section` 及正文结束处自动打点；② 在 `\AtEndDocument` 输出一份干净、机器可直接解析的 `<jobname>.longhand.tsv` 文件（不再去正则硬解脆弱的 `.aux`）；③ 导出物理页高、版心顶/底坐标、单/双栏标志，供 App 精确换算百分比。

```latex
% longhand-measure.sty — 逐句 v0.2 章节页码与页内位置采集宏包
\NeedsTeXFormat{LaTeX2e}
\ProvidesPackage{longhand-measure}[2026/01/01 Longhand section page measurement]

\RequirePackage{zref-abspage}
\RequirePackage{zref-savepos}
\RequirePackage{etoolbox}

\makeatletter
% 关键：默认 savepos 只记录 posx/posy，必须显式加上 abspage
\zref@addprops{savepos}{abspage}

\newcounter{longhand@idx}
\gdef\longhand@list{} % 记录按顺序采集的条目：{idx}{kind}{title}
\newif\iflonghand@bodyended
\longhand@bodyendedfalse

% 记录当前活跃条目的结束点
\newcommand{\longhand@markend}{%
  \ifnum\value{longhand@idx}>0
    \zsavepos{longhand:end:\the\value{longhand@idx}}%
  \fi
}

% 开启一个新条目（start 应在标题或环境开始排版后调用）
\newcommand{\longhand@begin}[2]{% #1=kind (abstract|section), #2=title
  \stepcounter{longhand@idx}%
  \zsavepos{longhand:start:\the\value{longhand@idx}}%
  \xappto\longhand@list{{\the\value{longhand@idx}}{#1}{\detokenize{#2}}}%
}

% 1) 挂钩 abstract 环境
\BeforeBeginEnvironment{abstract}{%
  \iflonghand@bodyended\else
    \longhand@markend
  \fi
}
\AtBeginEnvironment{abstract}{%
  \iflonghand@bodyended\else
    \longhand@begin{abstract}{Abstract}%
  \fi
}
\BeforeEndEnvironment{abstract}{%
  \iflonghand@bodyended\else
    \longhand@markend
  \fi
}

% 2) 挂钩 \section（兼容带星号 \section* 和可选参数 \section[short]{long}）
%    在 \section 之前记录上一节结束点，在标题排版后立即记录本节起点
\let\longhand@orig@section\section
\RenewDocumentCommand{\section}{s o m}{%
  \iflonghand@bodyended\else
    \longhand@markend
  \fi
  \IfBooleanTF{#1}{%
    \longhand@orig@section*{#3}%
  }{%
    \IfNoValueTF{#2}{\longhand@orig@section{#3}}{\longhand@orig@section[#2]{#3}}%
  }%
  \iflonghand@bodyended\else
    \longhand@begin{section}{#3}%
  \fi
}

% 3) 在参考文献或附录前封口正文，避免把 References/Appendix 计入最后一节
\newcommand{\longhand@endbody}{%
  \iflonghand@bodyended\else
    \longhand@markend
    \global\longhand@bodyendedtrue
  \fi
}
\pretocmd{\bibliography}{\longhand@endbody}{}{}
\pretocmd{\printbibliography}{\longhand@endbody}{}{}
\pretocmd{\appendix}{\longhand@endbody}{}{}

% 4) 文档结束时输出干净的 TSV 文件：<jobname>.longhand.tsv
%    注意：第 1 遍编译后 zref 将坐标写入 .aux，latexmk 自动触发第 2 遍编译，
%    第 2 遍输出即为精确的收敛坐标。
\newwrite\longhand@out
\def\longhand@emit#1#2#3{%
  \immediate\write\longhand@out{%
    SEC\string\t#1\string\t#2\string\t#3\string\t%
    \zref@extractdefault{longhand:start:#1}{abspage}{0}\string\t%
    \zposx{longhand:start:#1}\string\t%
    \zposy{longhand:start:#1}\string\t%
    \zref@extractdefault{longhand:end:#1}{abspage}{0}\string\t%
    \zposx{longhand:end:#1}\string\t%
    \zposy{longhand:end:#1}%
  }%
}
\def\longhand@iter#1#2#3{%
  \longhand@emit{#1}{#2}{#3}%
  \@ifnextchar\longhand@stop{\@gobble}{\longhand@iter}%
}

\AtEndDocument{%
  \longhand@endbody
  % 计算版心顶部在物理页面坐标系中的 y（单位 sp）：
  % LaTeX 顶边距 = 1in + \voffset + \topmargin + \headheight + \headsep
  \dimen0=\dimexpr\paperheight - 1in - \voffset - \topmargin - \headheight - \headsep\relax
  \immediate\openout\longhand@out=\jobname.longhand.tsv\relax
  \immediate\write\longhand@out{%
    META\string\t%
    \number\paperwidth\string\t%
    \number\paperheight\string\t%
    \number\dimen0\string\t%
    \number\textheight\string\t%
    \if@twocolumn 2\else 1\fi
  }%
  \ifx\longhand@list\@empty\else
    \expandafter\longhand@iter\longhand@list\longhand@stop
  \fi
  \immediate\closeout\longhand@out
}
\makeatother
```

> **实现注记**：
> - `\zref@newlabel` 在 `.aux` 中本身形如 `\zref@newlabel{longhand:start:1}{\abspage{1}\posx{6479946}\posy{45678900}}`。App 如果不想多生成一个 `.longhand.tsv`，也可直接解析 `.aux` 中的 `\zref@newlabel`；但输出 `.longhand.tsv` 的好处是同时带出了页面几何参数（`META` 行）和章节标题映射，解析代码只需 20 行且不耦合 `zref` 内部序列化格式。
> - `\RenewDocumentCommand` 为 LaTeX2e 2020-10 起内置命令（旧版需 `\RequirePackage{xparse}`）。
> - 在极少数自定义类（如部分会议样式把 `abstract` 塞进 `\twocolumn[...]`）中，`\zsavepos` 仍可正常工作，但 `abstract` 若横跨双栏顶部，App 计算其占比时可按单栏处理（或直接以 `Introduction` 起点判定 `abstract` 结束）。

### 3. App 解析什么文件？如何算出“第 X 页的 Y%”？

`latexmk -pdf main.tex` 结束后，App 读取同目录下的 **`main.longhand.tsv`**（UTF-8 文本，制表符分隔）：

```tsv
META	40258437	52099154	47362867	42598400	2
SEC	1	abstract	Abstract	1	4736286	39500000	1	4736286	30100000
SEC	2	section	Introduction	1	4736286	28900000	2	20800000	36000000
SEC	3	section	Related Work	2	20800000	34800000	3	4736286	26100000
SEC	4	section	Method	3	4736286	24900000	5	20800000	26000000
SEC	5	section	Experiments	5	20800000	24800000	8	20800000	19000000
SEC	6	section	Conclusion	8	20800000	17800000	8	20800000	6200000
```

#### 核心换算公式（TypeScript 伪代码）

```ts
interface PageMeta {
  paperWidth: number   // sp
  paperHeight: number  // sp
  textTopY: number     // sp（版心顶边距物理底边的高度）
  textHeight: number   // sp（版心有效高度）
  columns: 1 | 2
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

/**
 * 将 (posx, posy) 换算为单页内的阅读进度 [0, 1]，即“第 X 页的 Y%”
 */
function pageProgress(x: number, y: number, meta: PageMeta): number {
  // 纵坐标从版心顶边向下归一到 [0, 1]
  const yFrac = clamp01((meta.textTopY - y) / meta.textHeight)
  if (meta.columns === 1) {
    return yFrac
  }
  // 双栏模板：以纸张中线划分左栏 [0, 0.5] 与右栏 [0.5, 1.0]
  const isRightCol = x >= meta.paperWidth * 0.5
  return (isRightCol ? 0.5 : 0) + 0.5 * yFrac
}

/**
 * 计算某个章节跨越的等效页数（例如 2.65 页）
 */
function sectionSpanPages(
  startPage: number, startX: number, startY: number,
  endPage: number, endX: number, endY: number,
  meta: PageMeta
): number {
  const startFrac = pageProgress(startX, startY, meta)
  const endFrac = pageProgress(endX, endY, meta)
  return Math.max(0, (endPage - startPage) + (endFrac - startFrac))
}
```

#### 规则校验示例（直接对应导师规范）

- **前 3 节截止位置判断**（`related` 的结束点 `endPage`, `endPct = Math.round(endFrac * 100)`）：
  - `endPage <= 2` → 🟢 达标（在第 2 页内结束）
  - `endPage === 3 && endFrac <= 0.25` → 🟡 擦线达标（占第 3 页 ≤ 1/4，UI 显示“结束于第 3 页 24%”）
  - 否则 → 🔴 超标提示
- **方法篇幅**：`2.5 <= methodPages && methodPages <= 3.0`（或软提示区间）
- **实验篇幅**：`experimentsPages >= 3.5`

#### 已知误差来源与缓解
- **跨页浮动体（`figure*` / `table`）**：LaTeX 浮动体可能漂移到下一节所在页的顶部，导致章节的“起止文本跨度”包含相邻节的图，或被自己的图顺延。对 8 页论文的宏观预算判断，这种 ±0.15 页波动通常可接受；UI 上建议展示为“约 2.6 页（第 3 页 25% → 第 5 页 85%）”而非过度精确到两位小数。
- **需要两遍编译收敛**：`latexmk` 会自动监测 `.aux` 变化并重跑 `pdflatex`，通常 2 遍后 `.longhand.tsv` 即完全稳定；App 只需等待 `latexmk` 进程以退出码 0 结束后读取即可。

---

## 四、macOS 本地 TeX 安装方案选型（当前未安装 TeX）

用户的 Mac 目前**尚未安装任何 TeX 发行版**。针对「逐句」v0.2 “本地用 `latexmk` 编译 CVPR / NeurIPS / ACL 顶会论文 + 运行 `zref` 测页数”的需求，三种主流方案对比如下：

| 维度 | MacTeX（推荐无 GUI 版） | BasicTeX + `tlmgr` | Tectonic |
| :--- | :--- | :--- | :--- |
| **Homebrew 安装命令** | `brew install --cask mactex-no-gui`（完整含 GUI 为 `mactex`） | `brew install --cask basictex` | `brew install tectonic` |
| **磁盘占用** | ~4–5 GB（无 GUI）/ ~6–8 GB（完整版） | 初始 ~150 MB；补齐顶会常用包后 ~400–600 MB | 二进制 ~50–100 MB + 按需缓存 ~150–300 MB |
| **自带 `latexmk`** | ✅ 自带，开箱即用 | ❌ 初始不含，需 `sudo tlmgr install latexmk` | ❌ **不走 `latexmk`**（内置构建引擎，自己管多遍编译与 BibTeX） |
| **底层编译引擎** | `pdfLaTeX` / `XeLaTeX` / `LuaLaTeX` 全支持 | 全支持（按需装包） | **仅基于 XeTeX**（不支持原生 `pdfLaTeX`） |
| **CVPR / NeurIPS / ACL 模板兼容性** | ★★★★★ **100% 零缺包**，与 arXiv / OpenReview / CMT 后台环境高度一致 | ★★★★☆ 补齐宏包后与 MacTeX 完全一致；但初次编新模板可能报 `File xxx.sty not found` | ★★★☆☆ 现代模板大多能编，但依赖 `pdfLaTeX` 特性（如 `microtype` 扩展、特定 PostScript/T1 字体微调、老旧 `breakurl`）的模板偶有报错或**断行/页数与官方 pdfLaTeX 有细微差异** |
| **支持 `zref` 与 `.longhand.tsv`** | ✅ 原生支持 | ✅ 需 `tlmgr install zref etoolbox` | ✅ 自动拉取 `zref`，但默认删除中间文件，需 `tectonic -X compile --keep-intermediates`（自定义 `\openout` 输出路径亦需实测验证） |
| **离线使用** | ✅ 完全离线 | ✅ 装好包后完全离线 | ⚠️ 首次遇到新宏包必须联网拉取 bundle |
| **中文 PDF 支持（若需）** | ✅ 完整支持 `xelatex` + `ctex` | ⚠️ 需额外 `tlmgr install collection-langchinese`（~300 MB） | ✅ 原生 XeTeX，Unicode/系统字体友好 |

### 给用户与 v0.2 的最终推荐

1. **磁盘充裕（推荐首选）：`mactex-no-gui`**
   - 命令：
     ```bash
     brew install --cask mactex-no-gui
     # 安装后新开终端或确保 /Library/TeX/texbin 在 PATH 中
     ```
   - 理由：去掉了用户不需要的 TeXShop/BibDesk 等桌面软件，比完整版省 1–2 GB，同时保留完整的 TeX Live、原生 `pdflatex`、`xelatex` 与 `latexmk`。编译任何顶会官方模板都不会遇到缺包中断，且**排版断行与顶会审稿系统 / arXiv 100% 一致**（卡 8 页边界时最关键）。

2. **磁盘空间紧张（次选）：`basictex` + 顶会最小宏包清单**
   - 命令：
     ```bash
     brew install --cask basictex
     eval "$(/usr/libexec/path_helper)"
     sudo tlmgr update --self
     sudo tlmgr option docfiles 0
     sudo tlmgr option srcfiles 0
     sudo tlmgr install latexmk zref etoolbox xcolor booktabs multirow \
       subfigure subcaption algorithm2e algorithmicx times helvetic courier \
       natbib biblatex biber microtype url hyperref cleveref enumitem \
       collection-latexrecommended collection-fontsrecommended
     ```
   - 理由：禁用文档与源码包（`docfiles 0`、`srcfiles 0`）后总占用仅 ~500 MB，仍能无缝配合 `latexmk` 与 `pdfLaTeX`；v0.2 可在应用设置里提供“环境检测 + 一键复制缺包安装命令”。

3. **为什么不推荐把 Tectonic 作为主方案？**
   - 本任务明确以 `latexmk` 本地编译为基础，而 Tectonic 是独立替代工具且锁定 XeTeX 引擎。虽然 Tectonic 体验极轻量，但 CVPR/NeurIPS/ACL 投稿终稿几乎全部在 Overleaf/arXiv 上用 `pdfLaTeX` 编译，XeTeX 与 `pdfLaTeX` 在 `microtype` 字距微调和字体度量上的微小差异可能导致“本地刚好 8 页，提交后溢出 3 行到第 9 页”。因此 **Tectonic 只适合作为 v0.2 未来的可选轻量引擎，不建议作为卡页数的默认编译器**。
