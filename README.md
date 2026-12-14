# agy-prompt · Multi-CLI Prompt Optimizer

> A sidebar-native & local Web prompt optimizer for Antigravity, WorkBuddy (`wb`), and DeepSeek Harness (`dsh`) — no API key, no placeholders.

**多端零 API Key 提示词优化器**：既可作为 **Antigravity 原生侧边栏 MCP App** 一键直发对话，也可以通过 **`--web` 本地网页模式** 在 **WorkBuddy (`wb`) / DeepSeek Harness (`dsh`) / 任意客户端** 中独立运行（不依赖 Antigravity）。支持 **中 / EN 一键切换**、零占位符质检、Diff 对比、自定义 Markdown 模板、一句话反问澄清与「4 句话需求」生成器。

## 界面预览

### 1. 大白话改写 + Diff 对比高亮 + 零占位符质检

![Diff 对比高亮与零占位符质检](assets/screenshot-diff.png)

### 2. 「4 句话需求」结构化生成器 + 懒人防翻车开关

![4 句话需求结构化生成器](assets/screenshot-spec.png)

## 为什么做这个工具

市面上的 Prompt Optimizer 大多是独立的重型网页：要先申请模型 API Key，改写完还要手动复制、再切回对话粘贴。本工具换个思路，直接长在 Antigravity 的侧边栏里，调用宿主自带的模型，改完即发。

| 对比项 | 通用重型网页版 Prompt Optimizer | 本工具 |
| --- | --- | --- |
| 模型接入 | 自行申请并填写模型 API Key | **免配 API Key**：直接复用本机已有 CLI 引擎（Antigravity `agy` / WorkBuddy `wb` 免费 `hy4flash-free` 与 `glm-5.4` 等 / DeepSeek Harness `dsh`），自动清理临时会话 |
| 使用位置 | 独立网页，结果需要复制后粘贴回对话 | **双形态运行**：在 Antigravity 内嵌入侧边栏一键直发；在 WorkBuddy / `dsh` / 任意端用 `--web` 本地回环服务打开同款界面 |
| 输出质量 | 常见“请在此粘贴内容”式模板占位符 | **零占位符铁律**，并由代码自动质检，发现疑似占位符立即提示核对 |
| 数据与账号 | 多需注册登录或接入第三方服务 | **本地优先**：草稿与历史只保存在本机，无需云端账号 |

## 快速安装

### 方式一：开箱即用（推荐，无需安装 Node 依赖）

仓库已预构建 `dist/app.html` 与 `dist/server.mjs`，把仓库克隆或下载到 Antigravity 插件目录即可使用。

Windows (PowerShell)：

```powershell
git clone https://github.com/Jasper888vv/agy-prompt.git "$env:USERPROFILE\.gemini\config\plugins\prompt-optimizer-app"
```

macOS / Linux：

```bash
git clone https://github.com/Jasper888vv/agy-prompt.git ~/.gemini/config/plugins/prompt-optimizer-app
```

然后重启或重载 Antigravity，在右侧边栏点 `+` 选择 **「Prompt Optimizer」**，或直接对话说“打开提示词优化侧边栏面板”。

### 方式二：在 WorkBuddy (`wb`) / DeepSeek Harness (`dsh`) / 任意端独立使用（不依赖 Antigravity）

不需要安装 Antigravity，只要本机已安装 Node.js >= 20 以及 `codebuddy`（WorkBuddy）或 `dsh` 任意一个 CLI，即可启动本地回环 Web 面板（仅监听 `127.0.0.1`）：

```bash
git clone https://github.com/Jasper888vv/agy-prompt.git
cd agy-prompt

# 默认启动（若本机无 agy 仅有 wb，自动选中 WorkBuddy 与免费 hy4flash-free）
npm run web

# 或显式指定默认使用 WorkBuddy (wb) 引擎
npm run web:wb
```

启动后在浏览器打开终端输出的地址（默认 `http://127.0.0.1:4321`），即可使用全部功能（4 句话需求、Diff 对比、自定义 `modes/*.md`、反问澄清、中英切换），改完点 **复制** 贴回 WorkBuddy、dsh 或任意对话即可。

### 方式三：源码修改与本地构建（面向开发者）

环境要求：Node.js >= 20、本机已安装并登录 Antigravity CLI（`agy`）。

```bash
npm install
npm run build
npm test
```

## 核心功能：3 步用法

### 第 1 步：选模式

面板提供 5 种内置模式，按需求类型选择改写侧重：

| 模式 | 侧重 |
| --- | --- |
| 智能适配 | 按需求复杂度自动决定精简或结构化分段 |
| 代码工程 | 补充范围边界、定位要求、验证标准与自检 |
| 深度分析 | 要求先列假设与依据、多视角权衡后给结论 |
| 写作润色 | 明确受众、语气、结构与禁绝空话套话 |
| 4 句话需求 | 分 4 框填大白话（受众痛点 / 核心流程不超过 3 步 / 明确不要什么 / 验收标准），边填边实时拼出防返工 Prompt，可一键附加懒人防翻车 |

内置模式之外，可以在数据目录放置 `modes/*.md` 自定义风格模板，详见下文[自定义 Markdown 模式](#自定义-markdown-模式)。“4 句话需求”的用法见下文[4 句话需求模式](#4-句话需求模式边填边出先问再干)。

### 第 2 步：优化

- **普通优化**：点击优化（或在草稿框按 `Ctrl` / `Cmd` + `Enter`），模型改写完成后展示优化前后的 **Diff 对比视图**，新增内容标绿、删除内容标红，改了什么一眼看清。
- **一句话反问澄清**：需求还比较模糊时，切换到澄清模式。优化器会先提出 2 到 3 个单选或多选问题，点选答案后再生成最终的高质量提示词。

### 第 3 步：微调并发送

- 结果框里的文字可以直接编辑；点“再打磨一版”会让模型基于当前版本继续改进。
- 点“发送”，提示词直接进入当前对话；也可以复制到别处使用。
- 面板自动保留最近 20 条优化历史，点击任意一条即可重新载入。

在全局视图中打开时没有关联对话，此时请复制提示词，或从右侧边栏的“+”入口重新打开面板后再发送。

## 4 句话需求模式（边填边出，先问再干）

适合刚有一个模糊的“我想要个…”开发想法、又怕 AI 自行加戏导致返工的场景。切换到该模式后，输入区变为 4 个带示例提示的单列输入框：受众痛点、核心流程（不超过 3 步）、明确不要什么、验收标准。

- **零等待实时预览**：每填一项，下方立刻拼出完整的需求 Prompt，无需等待模型。
- **零占位符**：未填写的项自动略过，不留占位符。
- **默认收尾**：Prompt 末尾自动带上“开工前先复述理解并确认方案，不要直接写代码”。
- **懒人防翻车开关**：勾选后，末尾替换为“先别写代码，你当产品经理，针对我这个想法向我提 5 个最关键的问题，等我答完我们确认方案后再动手。”
- **填入示例与清空**：可一键填入示例或清空全部输入框；填写内容自动保存在本机，与普通模式的草稿互不干扰。
- **继续优化**：拼好的 Prompt 可以直接复制或一键发送到当前对话，也可以再点“✨ 优化提示词”调用宿主模型深度润色，并通过“对比改动”查看 Diff。

## 自定义 Markdown 模式

每个 `.md` 文件定义一种模式：文件头的 Frontmatter 提供按钮名称与提示，正文是写给优化器模型的场景侧重指导。

### 存放路径

| 系统 | 路径 |
| --- | --- |
| Windows | `%USERPROFILE%\.gemini\config\plugin_data\prompt-optimizer-app\modes\` |
| macOS / Linux | `~/.gemini/config/plugin_data/prompt-optimizer-app/modes/` |

### 文件格式

```markdown
---
id: my-mode
label: 按钮上显示的名称
hint: 鼠标悬停时显示的一句话说明
---

这里是给提示词优化器模型看的场景侧重指导正文。
```

| 字段 | 说明 |
| --- | --- |
| `id` | 模式唯一标识，使用小写字母、数字与连字符，不要与内置模式的 `id` 重名 |
| `label` | 面板上模式按钮显示的名称，建议简短 |
| `hint` | 一句话说明，显示为按钮的悬停提示 |
| 正文 | 第一条 `---` 分隔线之后的内容，告诉优化器改写这类提示词时应该侧重什么 |

正文用简体中文书写，表述清晰具体、采用正向指令（写明应该做什么），并且不要留需要手动填写的占位符。正文里不要再出现单独成行的 `---`。

### 操作步骤

1. 打开上表中的 `modes` 目录；目录不存在时新建一个。
2. 把 [`examples/modes/`](examples/modes/) 里的任意一个文件复制进去，或者新建一个 `.md` 文件并按上面的格式填写。

   | 示例 | 用途 |
   | --- | --- |
   | [`bug-triage.md`](examples/modes/bug-triage.md) | 排障定位：排查代码报错、异常行为与回归缺陷 |
   | [`product-spec.md`](examples/modes/product-spec.md) | 4句话需求拆解：把模糊的产品想法拆成可执行的开发指令 |

3. 按需修改 Frontmatter 与正文并保存。
4. 重新打开或刷新面板，新模式会立即出现在模式按钮中。

## 项目结构

```text
prompt-optimizer-app/
├── plugin.json            # 插件元信息：名称、描述与推荐提示语
├── package.json           # 依赖声明与构建/测试脚本
├── mcp_config.json        # MCP 服务启动配置
├── README.md
├── LICENSE                 # MIT 开源协议
├── .gitignore              # Git 忽略规则
├── assets/
│   ├── logo.svg
│   ├── screenshot-diff.png # Diff 对比高亮实机截图
│   └── screenshot-spec.png # 4 句话需求模式实机截图
├── examples/
│   └── modes/             # 自定义模式示例模板
│       ├── bug-triage.md
│       └── product-spec.md
├── scripts/
│   └── build.mjs           # esbuild 打包脚本
├── src/
│   ├── server.mjs          # MCP 服务端：调用宿主模型、读写状态与历史
│   ├── app.js              # 面板交互逻辑
│   ├── template.html       # 面板页面模板
│   ├── lib/
│   │   ├── modes.mjs           # 内置与本地 modes/*.md 自定义模式加载器
│   │   ├── clarify.mjs         # 一句话反问澄清指令与 JSON 容错解析
│   │   ├── four-sentence.mjs   # 4 句话需求实时拼接与零占位符校验
│   │   ├── providers.mjs       # 多引擎 CLI 适配器（agy / wb / dsh）
│   │   └── web-host.mjs        # 本地 127.0.0.1 回环 Web 服务（--web 模式）
│   └── ui/
│       ├── i18n.js                 # 面板中/英双语词典与模式/提示本地化
│       ├── diff.js                 # 优化前后轻量 Diff 算法与高亮渲染
│       ├── clarify-panel.js        # 澄清问答单/多选交互组件
│       └── four-sentence-panel.js  # 4 句话结构化输入区组件
├── dist/                   # 构建产物：app.html 与 server.mjs
└── tests/                  # 单元测试：模式与澄清、Diff 与澄清组件、4 句话需求核心与 UI，与开源发布卫生体检
```

## 本地构建与测试

修改 `src/` 下的源码后，需要重新构建才能在面板中看到效果。

```bash
# 构建面板页面与服务端到 dist/
npm run build

# 运行单元测试
npm test
```

构建完成后，在 Antigravity 右侧边栏点击“+”并选择“提示词优化”打开面板，也可以直接对助手说“打开提示词优化侧边栏面板”。

### 隐私说明

- **无独立云端服务与账号**：不接入任何第三方提示词服务，也不需要填写 API Key。优化请求通过宿主自带的 `agy` 模型完成，与平时在 Antigravity 中对话使用的是同一套模型。
- **数据保存在本机**：草稿、偏好设置与最近 20 条历史记录写入本机的插件数据目录（与 `modes` 目录同级），不会上传到本工具的任何服务器。
- **临时会话自动清理**：每次优化产生的临时会话在任务结束后自动删除。

## 开源协议

本项目采用 [MIT License](LICENSE)。
