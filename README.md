# agy-prompt · Universal Zero-Key Prompt Optimizer for All AI Agents

<p align="center">
  <strong>English</strong> | <a href="README.zh-CN.md">简体中文</a>
</p>

> A sidebar-native MCP App & standalone local Web prompt optimizer that works with **every AI Agent** — **Antigravity (`agy`)**, **ChatGPT / Codex**, **Claude Code**, Cursor, GitHub Copilot, Gemini CLI, Trae, Qwen Code, Kimi CLI, WorkBuddy (`wb`), DeepSeek Harness (`dsh`), OpenCode, Devin, Goose & more via `acpx`. **No API key. Zero placeholders. Live Diff. Built-in 4-Sentence Spec + Anti-Pitfall Guard.**

- **Works with Every AI Agent**: Ready-to-send prompts work seamlessly with **Antigravity**, **ChatGPT**, **Claude**, and any chat UI; under the hood, it drives **Antigravity (`agy`)**, **ChatGPT / OpenAI Codex**, **Claude Code**, Cursor, GitHub Copilot, Gemini CLI, Trae, Qwen Code, Kimi CLI, WorkBuddy (`wb`, including free `hy4flash-free`), DeepSeek Harness (`dsh`), OpenCode, Devin, and Goose via native CLI adapters & universal `acpx`.
- **Two Frictionless Modes**: Runs as a **native Antigravity sidebar MCP App** (preview, edit, one-click Send to Chat), or launch **`npm run web`** on any machine—**no Antigravity required**—to open the exact same visual UI locally at `http://127.0.0.1:4321`.

## Screenshots

### 1. Plain-Language Rewrite + Word-Level Diff + Zero-Placeholder Check

![Word-level Diff view and zero-placeholder check](assets/screenshot-diff.png)

### 2. Built-in "4-Sentence Spec" Builder + Anti-Pitfall Guard

![4-Sentence Spec builder with anti-pitfall guard](assets/screenshot-spec.png)

## How Is `agy-prompt` Different?

Most prompt optimizers fall into two buckets: **heavy standalone web wrappers** (requiring you to buy/configure third-party API keys and often outputting fill-in-the-blank templates like `[paste your code here]`), or **headless CLI/MCP scripts** (black-box rewrites with no preview or diff).

`agy-prompt` takes a third path—**zero-key reuse of whatever AI agent CLI you already have + a visual anti-rework workflow**:

| Dimension | Generic Web Prompt Optimizers | Headless MCP Prompt Plugins | **`agy-prompt` (This Project)** |
| :--- | :--- | :--- | :--- |
| **API Keys & Cost** | Must obtain, fund, and configure third-party API keys | Usually still require OpenRouter / OpenAI keys | **Zero API Key**: Reuses your already signed-in local CLI (`agy`, `wb` free `hy4flash-free`, `dsh`, or any `acpx` agent) with automatic temporary session cleanup |
| **Agent Compatibility** | Detached browser tab, copy-paste workflow | Tied to one IDE, no visual UI | **Universal**: Native Antigravity sidebar MCP App (one-click Send to Chat) + standalone `npm run web` local UI for ChatGPT/Codex, Claude Code, Cursor, Copilot, Gemini CLI, Trae, WorkBuddy, dsh & any client |
| **Ready-to-Send Quality** | Often injects `[insert code]` / `{variable}` placeholders | No automated placeholder guard | **Zero-Placeholder Rule + Automated Regex Check**: Missing details become explicit "ask me first" instructions—never broken fill-in-the-blank templates |
| **Trust & Anti-Rework** | Returns a new wall of text with no change visibility | Black-box rewrite | **Live Red/Green Diff View** + **"4-Sentence Spec" Builder with Anti-Pitfall Guard (ask 5 critical questions before coding)** + **Clarify-First Multiple-Choice Mode** |
| **Privacy & Extensibility** | Cloud accounts or proprietary template stores | Hardcoded prompts in code/JSON | **100% Local-First** (loopback `127.0.0.1` only, zero cloud accounts); drop any `.md` file into `modes/` to add custom styles; instant **EN / 中文** UI toggle |

## Quick Start

### Option 1: Antigravity Sidebar Plugin (Pre-built, Zero `npm install`)

Pre-built bundles (`dist/app.html` and `dist/server.mjs`) are included in the repository. Clone directly into your Antigravity plugins directory:

**Windows (PowerShell):**

```powershell
git clone https://github.com/jasper888vv/agy-prompt.git "$env:USERPROFILE\.gemini\config\plugins\prompt-optimizer-app"
```

**macOS / Linux:**

```bash
git clone https://github.com/jasper888vv/agy-prompt.git ~/.gemini/config/plugins/prompt-optimizer-app
```

Restart or reload Antigravity, click **`+`** in the right sidebar, and pick **Prompt Optimizer** (or **提示词优化**). Click **`EN`** in the top bar for English UI.

### Option 2: Standalone Local Web UI for ChatGPT/Codex, Claude Code, Cursor, Copilot, Gemini CLI, WorkBuddy (`wb`) & Any Agent

**No Antigravity installation required.** As long as you have Node.js >= 20 and any local CLI (`acpx` with ChatGPT/Codex, Claude Code, Cursor, GitHub Copilot, Gemini CLI, Trae, Qwen, Kimi, OpenCode, Devin, Goose, or native `codebuddy` / `dsh`):

```bash
git clone https://github.com/jasper888vv/agy-prompt.git
cd agy-prompt

# Auto-detects available local CLI (agy -> wb -> acpx -> dsh)
npm run web

# Default to universal acpx backend (pick Codex/ChatGPT, Claude Code, Cursor, Copilot, Gemini CLI, etc. in UI)
npm run web:acpx

# Default to WorkBuddy / CodeBuddy (uses free hy4flash-free by default)
npm run web:wb
```

Open `http://127.0.0.1:4321` in your browser, switch engines/models in the top bar, and click **Copy** to paste into any AI agent or chat interface.

### Option 3: Local Development & Build

Requires Node.js >= 20:

```bash
npm install
npm run build
npm test
```

## Core Workflow in 3 Steps

### 1. Pick a Mode (5 Built-in + Custom `.md` Templates)

| Mode | Purpose |
| :--- | :--- |
| **Auto** | Adapts structure automatically based on task complexity |
| **Coding** | Adds scope boundaries, root-cause focus, and concrete verification steps |
| **Analysis** | Requires explicit assumptions, evidence vs. inference, and trade-offs |
| **Writing** | Clarifies audience, tone, structure, and eliminates fluff |
| **4-Sentence Spec** | Structured 4-box spec builder with live preview and optional 5-question anti-pitfall guard |

Drop your own `.md` files into `modes/` to add unlimited custom styles—see [Custom Markdown Modes](#custom-markdown-modes).

### 2. Optimize (or Clarify First)

- **Direct Optimize**: Click **✨ Optimize** (or press `Ctrl`/`Cmd + Enter`). Inspect changes immediately with the **Diff** toggle (`+N chars` green additions, `-M chars` red removals) and the automated **No Placeholders ✓** badge.
- **Clarify First**: Check **Clarify first** for vague one-liners. The model asks 2–3 clickable single/multi-select questions first, then generates a pinpoint prompt from your choices.

### 3. Tweak, Copy, or Send Straight to Chat

- Edit the output textarea directly or click **🔄 Refine** for another pass.
- Click **🚀 Send to Chat** (in Antigravity sidebar) or **📋 Copy** (in Web / Global view).
- Up to 20 recent optimizations are saved locally for one-click reload.

## 4-Sentence Spec Mode (Live Preview + Anti-Pitfall Guard)

Built for turning vague *"I want to build a..."* ideas into airtight engineering specs without scope creep:

1. **Target User & Pain Point**
2. **Core Flow (Max 3 Steps)**
3. **What NOT to Build**
4. **Definition of Done**

- **Instant Live Preview**: Assembles a clean, structured prompt in real time as you type—zero waiting, zero placeholders (empty fields are cleanly skipped).
- **Default Safeguard**: Ends with a pre-coding confirmation instruction so the AI restates its understanding before writing code.
- **Anti-Pitfall Guard**: Toggle on to swap the closing line to *"Do not write code yet. Act as a product manager and ask me the 5 most critical questions about this idea. Once I answer and we confirm the plan, then start building."*
- **Optional AI Polish + Diff**: Send/copy directly, or click **✨ Optimize** to polish with AI and inspect the exact delta via **Diff**.

## Custom Markdown Modes

Each `.md` file in your plugin data `modes/` directory registers a new mode chip automatically:

| OS | Directory |
| :--- | :--- |
| Windows | `%USERPROFILE%\.gemini\config\plugin_data\prompt-optimizer-app\modes\` |
| macOS / Linux | `~/.gemini/config/plugin_data/prompt-optimizer-app/modes/` |

```markdown
---
id: my-mode
label: Short Button Name
hint: One-line hover tooltip
---

Scenario-specific guidance for the prompt optimizer model goes here.
```

Try copying [`examples/modes/bug-triage.md`](examples/modes/bug-triage.md) or [`examples/modes/product-spec.md`](examples/modes/product-spec.md) into `modes/`, then click **↻ Reload** in the UI.

## Project Structure

```text
agy-prompt/
├── plugin.json            # Antigravity plugin metadata
├── package.json           # Dependencies, build, test, and --web scripts
├── mcp_config.json        # Portable MCP stdio server config
├── README.md              # English documentation (main)
├── README.zh-CN.md        # Simplified Chinese documentation
├── LICENSE                # MIT License
├── .gitignore             # Ignores node_modules/ while keeping pre-built dist/
├── assets/
│   ├── logo.svg
│   ├── screenshot-diff.png
│   └── screenshot-spec.png
├── examples/
│   └── modes/
│       ├── bug-triage.md
│       └── product-spec.md
├── scripts/
│   └── build.mjs          # Portable esbuild bundler
├── src/
│   ├── server.mjs         # Dual-mode MCP stdio & --web HTTP entry point
│   ├── app.js             # Frontend state & MCP/HTTP dual-transport bridge
│   ├── template.html      # Zero-framework single-file UI template
│   ├── lib/
│   │   ├── modes.mjs          # Built-in + local modes/*.md loader
│   │   ├── clarify.mjs        # Clarify-first meta-prompt & resilient JSON parser
│   │   ├── four-sentence.mjs  # 4-Sentence Spec assembler & zero-placeholder guard
│   │   ├── providers.mjs      # Multi-CLI adapters (agy / wb / dsh / acpx)
│   │   └── web-host.mjs       # Loopback-only 127.0.0.1 HTTP server
│   └── ui/
│       ├── i18n.js                # EN / ZH bilingual dictionary
│       ├── diff.js                # Token/line-level LCS diff & HTML renderer
│       ├── clarify-panel.js       # Interactive single/multi-select clarify UI
│       └── four-sentence-panel.js # Structured 4-box spec input component
├── dist/                  # Pre-built bundles (app.html & server.mjs)
└── tests/                 # 122 unit & release-hygiene tests (node:test)
```

## Privacy & Security

- **No Cloud Backend or Accounts**: Zero third-party prompt servers and zero API keys stored in this app. Requests execute exclusively through the local CLI you already signed into.
- **Local-Only Persistence**: Drafts, 4-sentence form state, language preference, and recent 20 history items are saved locally in your plugin data directory.
- **Loopback Guard & Session Hygiene**: `--web` binds strictly to `127.0.0.1` with cross-origin rejection; temporary `agy` headless sessions are auto-cleaned and `codebuddy` runs with `--no-session-persistence`.

## License

Released under the [MIT License](LICENSE).
