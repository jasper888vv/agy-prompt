// 纯函数多语言词典模块：支持面板内「中 / EN」实时切换，零外部依赖。

export const SUPPORTED_LANGS = Object.freeze(["zh", "en"]);

export function normalizeLang(lang) {
  return lang === "en" ? "en" : "zh";
}

export const BUILTIN_MODE_I18N = {
  zh: {
    auto: { label: "智能适配", hint: "按需求复杂度自动决定精简或结构化分段" },
    coding: { label: "代码工程", hint: "补充范围边界、定位要求、验证标准与自检" },
    analysis: { label: "深度分析", hint: "要求先列假设/引述依据、多视角权衡与结论" },
    writing: { label: "写作润色", hint: "明确受众、语气、结构与禁绝空话套话" },
    "four-sentence": {
      label: "4 句话需求",
      hint: "分 4 框填大白话，实时拼出防返工需求 Prompt，可一键附加懒人防翻车",
    },
  },
  en: {
    auto: { label: "Auto", hint: "Adapts structure automatically based on task complexity" },
    coding: { label: "Coding", hint: "Adds scope boundaries, root-cause focus, and verification steps" },
    analysis: { label: "Analysis", hint: "Requires explicit assumptions, trade-offs, and evidence" },
    writing: { label: "Writing", hint: "Clarifies audience, tone, structure, and cuts fluff" },
    "four-sentence": {
      label: "4-Sentence Spec",
      hint: "Fill 4 plain boxes to live-build a clear spec prompt with anti-pitfall guard",
    },
  },
};

export const MODEL_HINT_I18N = {
  zh: {
    "gemini-4-hydrogen-high": "均衡高质 · 推荐",
    "gemini-4-hydrogen-medium": "更快响应",
    "gemini-4-hydrogen-low": "极速轻量",
    "gemini-4-neon-high": "深度推理",
    "hy4flash-free": "免费默认 · 推荐",
    "glm-5.4": "均衡高质",
    "deepseek-v4.1-flash": "极速轻量",
    "deepseek-v4-pro": "深度推理",
    "kimi-k3.1-pro": "长文表达",
    "minimax-m4": "综合稳健",
    default: "使用本机 dsh 默认配置",
    claude: "经由 acpx 调用",
    codex: "经由 acpx 调用",
    gemini: "经由 acpx 调用",
    cursor: "经由 acpx 调用",
    copilot: "经由 acpx 调用",
    qwen: "经由 acpx 调用",
    kimi: "经由 acpx 调用",
    opencode: "经由 acpx 调用",
    trae: "经由 acpx 调用",
    goose: "经由 acpx 调用",
    devin: "经由 acpx 调用",
    wb: "经由 acpx 调用",
    "deepseek-harness": "经由 acpx 调用",
  },
  en: {
    "gemini-4-hydrogen-high": "Balanced · Recommended",
    "gemini-4-hydrogen-medium": "Faster",
    "gemini-4-hydrogen-low": "Fastest · Lightweight",
    "gemini-4-neon-high": "Deep Reasoning",
    "hy4flash-free": "Free · Recommended",
    "glm-5.4": "Balanced",
    "deepseek-v4.1-flash": "Fast · Lightweight",
    "deepseek-v4-pro": "Deep Reasoning",
    "kimi-k3.1-pro": "Long-form",
    "minimax-m4": "General",
    default: "Local dsh default",
    claude: "via acpx",
    codex: "via acpx",
    gemini: "via acpx",
    cursor: "via acpx",
    copilot: "via acpx",
    qwen: "via acpx",
    kimi: "via acpx",
    opencode: "via acpx",
    trae: "via acpx",
    goose: "via acpx",
    devin: "via acpx",
    wb: "via acpx",
    "deepseek-harness": "via acpx",
  },
};

export const MESSAGES = {
  zh: {
    appTitle: "提示词优化",
    appBadge: "零 Key · 多引擎",
    providerSelectTitle: "选择底层调用的本机 CLI 引擎（Antigravity / WorkBuddy / dsh / 通用 ACPX 任意 Agent）",
    providerUnavailableTag: "未检测到",
    modelSelectTitle: "选择用于改写提示词的模型",
    langToggleLabel: "EN",
    langToggleTitle: "Switch interface to English",
    refreshModes: "↻ 刷新模板",
    refreshModesTitle: "重新加载数据目录 modes/*.md 自定义模板",
    refreshModesTitleWithDir: (dir) => `重新扫描自定义模板目录：${dir}`,
    customTemplateTip: (fileName) => `自定义模板：${fileName}`,
    singleCardTitle: "1. 输入原始想法 / 口语草稿",
    singleShortcutHint: "快捷键 Ctrl+Enter 直接执行",
    draftPlaceholder: "例如：帮我查一下为什么网页弹窗按 ESC 关不掉，或者写一个整理周报的提示词…",
    btnOptimize: "✨ 优化提示词",
    btnClarifyFirst: "💬 先反问澄清",
    clarifyToggleText: "先反问澄清",
    clarifyToggleTitle: "需求较模糊时，先让模型问 2~3 个选择题再生成最终 Prompt",
    btnClearDraft: "清空草稿",
    charCount: (n) => `${n} 字`,
    loadingClarify: (model) => `正在用 ${model} 生成澄清选择题…`,
    loadingRefine: (model) => `正在用 ${model} 进一步打磨提示词…`,
    loadingOptimize: (model) => `正在用 ${model} 改写提示词…`,
    outputCardTitle: "2. 优化后提示词（可查看与直接微调）",
    outputPlaceholder:
      "点击「✨ 优化提示词」后，这里会完整展示改写后的成品 Prompt，你可以直接查看、修改，再发送到当前对话或复制。",
    outputPlaceholderFourSentence:
      "在上方任意框输入内容，这里会实时拼出零占位符需求 Prompt，可直接发送、复制，或点「✨ 优化提示词」继续润色。",
    btnDiffShow: "对比改动",
    btnDiffHide: "返回编辑",
    btnDiffTitle: "切换查看优化前后的增删改动高亮",
    btnSend: "🚀 发送到当前对话",
    btnCopy: "📋 复制提示词",
    btnRefine: "🔄 再打磨一版",
    sendHintGlobal: "全局视图无关联对话，请用右侧边栏「+」打开或先复制使用",
    sendHintWeb: "本地 Web 模式：点击「复制提示词」贴回 WorkBuddy / dsh / 任意对话",
    sendHintDiff: "当前为 Diff 对比视图，点「返回编辑」可手动微调",
    sendHintNormal: "发前可直接在上方文本框修改",
    pillLivePreview: "实时拼接",
    pillClarified: "澄清生成",
    pillPlaceholderOk: "零占位符 ✓",
    pillPlaceholderWarn: "含疑似占位符，请核对",
    historyTitle: "最近优化记录",
    btnClearHistory: "清空记录",
    historyEmpty: "暂无记录，优化一次后会自动保存最近 20 条。",
    historyClarifyTag: "澄清",
    diffBaseOriginal: "原草稿",
    diffBasePrevious: "上一版",
    diffBaseFourSentence: "4句话原稿",
    diffAfterLabel: "优化后",
    toastEmptyClarify: "请先输入想要澄清的想法或草稿",
    toastClarifyFailed: "生成澄清问题失败",
    toastClarifyReady: (n) => `已生成 ${n} 个澄清问题，点选后即可生成 Prompt`,
    toastClarifyEmptyResult: "未返回有效澄清问题，请重试",
    toastEmptyFourSentence: "请先至少填写 1 项需求内容",
    toastEmptyDraft: "请先输入想要优化的提示词或想法",
    toastOptimizeFailed: "优化失败",
    toastRefineDone: "已再打磨一版，可点「对比改动」查看变化",
    toastOptimizeDone: "优化完成，可点「对比改动」查看变化或一键发送",
    toastCallFailed: (msg) => `调用失败：${msg}`,
    toastModesReloaded: (n) =>
      n > 0 ? `已刷新模板，当前载入 ${n} 个自定义模式` : "已刷新模板（modes 目录暂无自定义 .md 文件）",
    toastModesReloadFailed: (msg) => `刷新模板失败：${msg}`,
    toastCopied: "已复制到剪贴板",
    toastCopyFailed: "复制失败，请手动全选文本框内容复制",
    toastSent: "已发送到当前对话",
    toastSendFailed: (msg) => `发送失败：${msg}`,
    toastExampleFilled: "已填入示例，可直接复制、发送或继续 AI 润色",
    toastFourSentenceCleared: "已清空 4 句话需求内容",
    toastClarifyNeedSelection: "请先至少选择一个选项或填写补充说明",
    toastClarifyCancelled: "已取消澄清",
    toastHistoryCleared: "历史记录已清空",
    toastHistoryClearFailed: (msg) => `清空失败：${msg}`,
    toastHistoryLoaded: "已载入该条历史提示词",
    toastInitFailed: (msg) => `初始化失败：${msg}`,
    toastLangSwitched: "已切换为中文界面",
  },
  en: {
    appTitle: "Prompt Optimizer",
    appBadge: "No Key · Multi-CLI",
    providerSelectTitle: "Choose local CLI backend (Antigravity / WorkBuddy / dsh / ACPX Any Agent)",
    providerUnavailableTag: "not found",
    modelSelectTitle: "Choose model for rewriting prompts",
    langToggleLabel: "中文",
    langToggleTitle: "切换界面为简体中文",
    refreshModes: "↻ Reload",
    refreshModesTitle: "Reload custom modes/*.md templates from plugin data folder",
    refreshModesTitleWithDir: (dir) => `Reload custom templates from: ${dir}`,
    customTemplateTip: (fileName) => `Custom template: ${fileName}`,
    singleCardTitle: "1. Draft your rough idea",
    singleShortcutHint: "Ctrl+Enter to run",
    draftPlaceholder:
      "e.g., Find out why pressing ESC won't close the modal, or draft a weekly status update prompt…",
    btnOptimize: "✨ Optimize",
    btnClarifyFirst: "💬 Clarify First",
    clarifyToggleText: "Clarify first",
    clarifyToggleTitle: "For vague ideas, ask 2–3 quick multiple-choice questions before generating",
    btnClearDraft: "Clear",
    charCount: (n) => `${n} chars`,
    loadingClarify: (model) => `Generating clarifying questions with ${model}…`,
    loadingRefine: (model) => `Refining prompt with ${model}…`,
    loadingOptimize: (model) => `Optimizing prompt with ${model}…`,
    outputCardTitle: "2. Ready-to-send prompt (editable)",
    outputPlaceholder:
      'Click "✨ Optimize" to preview the rewritten prompt here. You can edit it directly, copy it, or send it straight to the current chat.',
    outputPlaceholderFourSentence:
      'Type in any box above to live-build a placeholder-free spec prompt. Send/copy immediately or click "✨ Optimize" to polish further.',
    btnDiffShow: "Diff",
    btnDiffHide: "Edit",
    btnDiffTitle: "Toggle highlighted diff view",
    btnSend: "🚀 Send to Chat",
    btnCopy: "📋 Copy",
    btnRefine: "🔄 Refine",
    sendHintGlobal: 'Global view has no linked chat. Open via right sidebar "+" or copy instead.',
    sendHintWeb: "Local Web mode: click Copy and paste into WorkBuddy, dsh, or any chat.",
    sendHintDiff: 'Viewing Diff. Click "Edit" to tweak the text.',
    sendHintNormal: "You can edit directly before sending",
    pillLivePreview: "Live",
    pillClarified: "Clarified",
    pillPlaceholderOk: "No Placeholders ✓",
    pillPlaceholderWarn: "Possible Placeholder",
    historyTitle: "Recent History",
    btnClearHistory: "Clear History",
    historyEmpty: "No history yet. Up to 20 recent optimizations are saved locally.",
    historyClarifyTag: "Clarified",
    diffBaseOriginal: "Draft",
    diffBasePrevious: "Previous",
    diffBaseFourSentence: "4-Sentence Draft",
    diffAfterLabel: "Optimized",
    toastEmptyClarify: "Please enter a rough idea to clarify first",
    toastClarifyFailed: "Failed to generate clarifying questions",
    toastClarifyReady: (n) => `Generated ${n} clarifying questions. Pick answers to build your prompt.`,
    toastClarifyEmptyResult: "No valid clarifying questions returned. Please retry.",
    toastEmptyFourSentence: "Please fill at least 1 field first",
    toastEmptyDraft: "Please enter a draft or idea to optimize first",
    toastOptimizeFailed: "Optimization failed",
    toastRefineDone: 'Refined! Click "Diff" to inspect changes.',
    toastOptimizeDone: 'Done! Inspect with "Diff" or send directly to chat.',
    toastCallFailed: (msg) => `Request failed: ${msg}`,
    toastModesReloaded: (n) =>
      n > 0 ? `Reloaded templates (${n} custom mode${n > 1 ? "s" : ""})` : "Reloaded (no custom .md templates found)",
    toastModesReloadFailed: (msg) => `Reload failed: ${msg}`,
    toastCopied: "Copied to clipboard",
    toastCopyFailed: "Copy failed. Please select and copy manually.",
    toastSent: "Sent to current chat",
    toastSendFailed: (msg) => `Send failed: ${msg}`,
    toastExampleFilled: "Example filled. Ready to copy, send, or polish with AI.",
    toastFourSentenceCleared: "Cleared 4-sentence fields",
    toastClarifyNeedSelection: "Select at least one option or add a short note first",
    toastClarifyCancelled: "Clarification cancelled",
    toastHistoryCleared: "History cleared",
    toastHistoryClearFailed: (msg) => `Failed to clear history: ${msg}`,
    toastHistoryLoaded: "Loaded prompt from history",
    toastInitFailed: (msg) => `Initialization failed: ${msg}`,
    toastLangSwitched: "Switched to English UI",
  },
};

export function t(lang, key, ...args) {
  const dict = MESSAGES[normalizeLang(lang)];
  const val = dict[key] ?? MESSAGES.zh[key];
  return typeof val === "function" ? val(...args) : val ?? key;
}

export function getModeDisplay(mode, lang) {
  const loc = normalizeLang(lang);
  if (mode && mode.source !== "custom" && BUILTIN_MODE_I18N[loc]?.[mode.id]) {
    return BUILTIN_MODE_I18N[loc][mode.id];
  }
  return {
    label: mode?.label || mode?.id || "",
    hint: mode?.hint || "",
  };
}

export function getModelHint(model, lang) {
  const loc = normalizeLang(lang);
  if (model && MODEL_HINT_I18N[loc]?.[model.id]) {
    return MODEL_HINT_I18N[loc][model.id];
  }
  return model?.hint || "";
}

export function localizeDiffBaseLabel(label, lang) {
  const loc = normalizeLang(lang);
  if (loc === "en") {
    if (label === "上一版" || label === "Previous") return MESSAGES.en.diffBasePrevious;
    if (label === "4句话原稿" || label === "4-Sentence Draft") return MESSAGES.en.diffBaseFourSentence;
    return MESSAGES.en.diffBaseOriginal;
  }
  if (label === "Previous" || label === "上一版") return MESSAGES.zh.diffBasePrevious;
  if (label === "4-Sentence Draft" || label === "4句话原稿") return MESSAGES.zh.diffBaseFourSentence;
  return MESSAGES.zh.diffBaseOriginal;
}
