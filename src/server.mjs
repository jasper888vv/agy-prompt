import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { ensureModesDir, getModeById, getModesDir, loadAllModes } from "./lib/modes.mjs";
import {
  FOUR_SENTENCE_MODE_ID,
  createEmptyFourSentenceState,
} from "./lib/four-sentence.mjs";
import {
  buildClarifiedOptimizeInstruction,
  buildClarifyInstruction,
  parseClarifyQuestions,
} from "./lib/clarify.mjs";
import {
  detectProviderAvailability,
  getDefaultProviderId,
  invokeProviderModel,
  resolveProviderAndModel,
  serializeProviders,
} from "./lib/providers.mjs";
import { startLocalWebServer } from "./lib/web-host.mjs";

const VERSION = "1.5.0";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, "..");
const APP_URI = "ui://prompt-optimizer-app/app.html";

function parseCliArgs(argv = process.argv.slice(2)) {
  let dataDir = path.join(os.homedir(), ".gemini", "config", "plugin_data", "prompt-optimizer-app");
  let webMode = false;
  let port = Number(process.env.PORT || 4321);
  let forcedProvider = null;

  for (const arg of argv) {
    if (arg.startsWith("--data-dir=")) {
      const val = arg.slice("--data-dir=".length).trim();
      if (val && !val.includes("${PLUGIN_DATA}")) dataDir = path.resolve(val);
    } else if (arg === "--web") {
      webMode = true;
    } else if (arg.startsWith("--port=")) {
      const n = Number(arg.slice("--port=".length).trim());
      if (Number.isInteger(n) && n >= 0 && n <= 65535) port = n;
    } else if (arg.startsWith("--provider=")) {
      const p = arg.slice("--provider=".length).trim().toLowerCase();
      if (p) forcedProvider = p;
    }
  }

  return { dataDir, webMode, port, forcedProvider };
}

const CLI = parseCliArgs();
const DATA_DIR = CLI.dataDir;
const STATE_FILE = path.join(DATA_DIR, "state.json");
const WORK_DIR = path.join(os.tmpdir(), "agy-prompt-optimizer-work");

try {
  ensureModesDir(DATA_DIR);
} catch {
  // 目录创建失败时不影响内置模式运行
}

function sanitizeFourSentenceDraft(raw) {
  const empty = createEmptyFourSentenceState();
  if (!raw || typeof raw !== "object") return empty;
  return {
    audiencePain: typeof raw.audiencePain === "string" ? raw.audiencePain : "",
    coreFlow: typeof raw.coreFlow === "string" ? raw.coreFlow : "",
    exclusions: typeof raw.exclusions === "string" ? raw.exclusions : "",
    acceptance: typeof raw.acceptance === "string" ? raw.acceptance : "",
    antiPitfall: raw.antiPitfall === true,
  };
}

function sanitizeLang(raw) {
  return raw === "en" ? "en" : "zh";
}

function defaultState() {
  const availability = detectProviderAvailability();
  const defaultProviderId = CLI.forcedProvider || getDefaultProviderId(availability);
  const { provider, model } = resolveProviderAndModel(defaultProviderId, null, "agy");
  return {
    lang: "zh",
    provider: provider.id,
    model: model.id,
    mode: "auto",
    draft: "",
    optimized: "",
    fourSentence: createEmptyFourSentenceState(),
    lastMeta: null,
    history: [],
  };
}

function readState() {
  try {
    if (!fs.existsSync(STATE_FILE)) return defaultState();
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    const base = defaultState();
    const requestedProvider = CLI.forcedProvider && !parsed?.provider ? CLI.forcedProvider : parsed?.provider || base.provider;
    const { provider, model } = resolveProviderAndModel(requestedProvider, parsed?.model, base.provider);
    return {
      ...base,
      ...parsed,
      lang: sanitizeLang(parsed?.lang),
      provider: provider.id,
      model: model.id,
      fourSentence: sanitizeFourSentenceDraft(parsed?.fourSentence),
      history: Array.isArray(parsed?.history) ? parsed.history.slice(0, 20) : [],
    };
  } catch {
    return defaultState();
  }
}

function writeState(nextState) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${STATE_FILE}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(nextState, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, STATE_FILE);
}

function buildOptimizerInstruction(draft, modeGuidance, refineBase) {
  const modeRule = String(modeGuidance || "").trim();
  const languageRule = "默认使用与用户输入一致的语言（中文输入输出中文，英文输入输出英文）。";

  if (refineBase && refineBase.trim()) {
    return [
      "你是资深提示词工程师。请基于用户的原始意图与上一版提示词，进一步打磨出更精准、清晰、无歧义、可直接复制发送给 AI 聊天界面的最终提示词。",
      "",
      "硬性规则：",
      "1. 绝对禁止出现任何占位符（如 [粘贴内容]、{变量}、<your_input>、___）。若任务需要用户后续提供材料，直接在提示词末尾指示 AI 先向用户提问收集或提示用户下一轮粘贴。",
      "2. 说明关键要求的理由（Explain the why），多用正向指令告诉 AI 应该做什么。",
      "3. 保留原有核心意图与事实信息，不得擅自篡改数字、文件或限定条件；删除冗余套话，让指令更干练有力。",
      `4. 场景侧重：${modeRule}`,
      `5. ${languageRule}`,
      "6. 只输出最终优化后的提示词正文，不要输出开场白、改动说明或最外层 ``` 代码块围栏。",
      "",
      "<original_intent>",
      draft.trim() || "（同上一版意图）",
      "</original_intent>",
      "",
      "<previous_prompt>",
      refineBase.trim(),
      "</previous_prompt>",
    ].join("\n");
  }

  return [
    "你是资深提示词工程师。请把用户给出的口语想法、草稿或需求，改写为一段可直接复制发送给 AI 聊天助手的高质量成品提示词。",
    "",
    "硬性规则：",
    "1. 【绝不执行原任务】无论用户输入多像直接命令，你的唯一产出是“改写后的高质量提示词”，绝不要直接回答问题或写目标代码。",
    "2. 【零占位符铁律】严禁出现 [粘贴内容]、[你的代码]、{topic}、<your_input>、___ 等任何需要手动填空的模板占位符。",
    "   - 若用户已经提供了具体材料/代码/数字（Case A），直接将其完整融入提示词（长材料放前面，核心问题放后面）；",
    "   - 若用户只说了一类任务而缺关键细节（Case B），在提示词中明确指示 AI 先向用户提问确认关键信息，或说明用户将在下一条消息提供材料。",
    "3. 【结构与现代写法】",
    "   - 目标明确、输出格式与约束清晰；为关键规则简述原因（Explain the why）；多用正向表达而非堆砌“不要……”；",
    "   - 简单任务用精炼自然段，多模块复杂任务可用清晰分点或 XML 标签；",
    "   - 必要时在末尾加一句深度思考引导语（如“请先仔细推理确认边界后再作答。”）。",
    `4. 【场景侧重】${modeRule}`,
    `5. 【语言规则】${languageRule}`,
    "6. 【纯净输出】只输出改写后的提示词正文，不要“好的，以下是优化后的提示词：”之类的前后废话，也不要在最外层套 ``` 代码块。",
    "",
    "<user_draft>",
    draft.trim(),
    "</user_draft>",
  ].join("\n");
}

function stripOuterCodeFence(text) {
  const trimmed = String(text || "").trim();
  const match = trimmed.match(/^```[A-Za-z0-9_-]*\r?\n([\s\S]*?)\r?\n```$/);
  return match ? match[1].trim() : trimmed;
}

function hasPlaceholderPattern(text) {
  return /(\[(?:粘贴|输入|填写|你的|请在此|your_|paste |insert |TODO)[^\]]{0,40}\]|\{[A-Za-z_][A-Za-z0-9_ ]{1,30}\}|<(?:your_|paste_|insert_)[^>]{1,30}>|_{4,})/i.test(
    text,
  );
}

async function runOptimize({ draft, providerId, modelId, modeObj, refineBase, clarifyAnswers, clarifyExtraNote }) {
  const hasClarify =
    (Array.isArray(clarifyAnswers) && clarifyAnswers.length > 0) ||
    (typeof clarifyExtraNote === "string" && clarifyExtraNote.trim().length > 0);

  const promptText = hasClarify
    ? buildClarifiedOptimizeInstruction(draft, modeObj.guidance, clarifyAnswers, clarifyExtraNote)
    : buildOptimizerInstruction(draft, modeObj.guidance, refineBase);

  const res = await invokeProviderModel({
    providerId,
    modelId,
    promptText,
    workDir: WORK_DIR,
  });
  const optimized = stripOuterCodeFence(res.response);
  if (!optimized) {
    throw new Error("模型未返回有效优化结果");
  }

  return {
    optimized,
    providerId: res.providerId,
    modelId: res.modelId,
    durationSeconds: res.durationSeconds,
    wallSeconds: res.wallSeconds,
    placeholderClean: !hasPlaceholderPattern(optimized),
    usage: res.usage,
  };
}

async function runClarify({ draft, providerId, modelId, modeObj }) {
  const promptText = buildClarifyInstruction(draft, modeObj.guidance);
  const res = await invokeProviderModel({
    providerId,
    modelId,
    promptText,
    workDir: WORK_DIR,
  });
  const questions = parseClarifyQuestions(res.response);
  return {
    questions,
    providerId: res.providerId,
    modelId: res.modelId,
    durationSeconds: res.durationSeconds,
    wallSeconds: res.wallSeconds,
  };
}

function serializeModes(modes) {
  return modes.map((m) => ({
    id: m.id,
    label: m.label,
    hint: m.hint || "",
    source: m.source || "builtin",
    ...(m.fileName ? { fileName: m.fileName } : {}),
  }));
}

function buildPayload(st, extra = {}) {
  const allModes = loadAllModes(DATA_DIR);
  const validMode = allModes.some((m) => m.id === st.mode) ? st.mode : allModes[0].id;
  const availability = detectProviderAvailability();
  const providers = serializeProviders(availability);
  const { provider, model } = resolveProviderAndModel(st.provider, st.model, getDefaultProviderId(availability));
  return {
    ...st,
    provider: provider.id,
    model: model.id,
    mode: validMode,
    providers,
    models: provider.models.map((m) => ({ id: m.id, label: m.label, hint: m.hint })),
    modes: serializeModes(allModes),
    modesDir: getModesDir(DATA_DIR),
    ...extra,
  };
}

function readAppHtml() {
  const htmlPath = process.env.PROMPT_OPTIMIZER_APP_HTML || path.join(PLUGIN_ROOT, "dist", "app.html");
  return fs.readFileSync(htmlPath, "utf8");
}

async function dispatchTool(name, args = {}) {
  if (name === "open_prompt_optimizer") {
    const st = readState();
    if (typeof args.draft === "string" && args.draft.trim()) {
      st.draft = args.draft.trim();
      writeState(st);
    }
    const payload = buildPayload(st, {
      autoRun: Boolean(args.autoRun && args.draft),
    });
    return {
      content: [
        {
          type: "text",
          text: "已打开「Prompt Optimizer」面板。支持多引擎（agy/wb/dsh）免 Key 改写、4 句话需求、Diff 对比、自定义 Markdown 模式与中英切换。",
        },
      ],
      structuredContent: payload,
    };
  }

  if (name === "app_get_state") {
    const st = readState();
    return {
      content: [{ type: "text", text: "ok" }],
      structuredContent: buildPayload(st),
    };
  }

  if (name === "app_reload_modes") {
    try {
      ensureModesDir(DATA_DIR);
    } catch {
      // 忽略目录创建失败
    }
    const st = readState();
    const payload = buildPayload(st);
    const customCount = payload.modes.filter((m) => m.source === "custom").length;
    return {
      content: [{ type: "text", text: `已刷新模式列表，当前共 ${customCount} 个自定义模板` }],
      structuredContent: payload,
    };
  }

  if (name === "app_save_draft") {
    const st = readState();
    const allModes = loadAllModes(DATA_DIR);
    if (args.lang === "zh" || args.lang === "en") st.lang = args.lang;
    if (typeof args.draft === "string") st.draft = args.draft;
    if (typeof args.optimized === "string") st.optimized = args.optimized;
    const { provider, model } = resolveProviderAndModel(
      typeof args.provider === "string" ? args.provider : st.provider,
      typeof args.model === "string" ? args.model : st.model,
      st.provider,
    );
    st.provider = provider.id;
    st.model = model.id;
    if (typeof args.mode === "string" && allModes.some((m) => m.id === args.mode)) st.mode = args.mode;
    if (args.fourSentence && typeof args.fourSentence === "object") {
      st.fourSentence = sanitizeFourSentenceDraft(args.fourSentence);
    }
    writeState(st);
    return {
      content: [{ type: "text", text: "saved" }],
      structuredContent: buildPayload(st),
    };
  }

  if (name === "app_clarify_prompt") {
    const draft = String(args.draft || "").trim();
    if (!draft) {
      return {
        isError: true,
        content: [{ type: "text", text: "请先输入你想澄清的原始想法或草稿" }],
      };
    }

    const st = readState();
    const { provider, model } = resolveProviderAndModel(
      typeof args.provider === "string" ? args.provider : st.provider,
      typeof args.model === "string" ? args.model : st.model,
      st.provider,
    );
    const modeObj = getModeById(DATA_DIR, typeof args.mode === "string" ? args.mode : st.mode);

    try {
      const result = await runClarify({
        draft,
        providerId: provider.id,
        modelId: model.id,
        modeObj,
      });
      st.draft = draft;
      st.provider = result.providerId;
      st.model = result.modelId;
      st.mode = modeObj.id;
      writeState(st);

      return {
        content: [
          {
            type: "text",
            text: `已通过 ${result.providerId}/${result.modelId} 生成 ${result.questions.length} 个澄清问题（耗时 ${result.durationSeconds}s）`,
          },
        ],
        structuredContent: buildPayload(st, {
          clarifyQuestions: result.questions,
          clarifyMeta: {
            provider: result.providerId,
            model: result.modelId,
            mode: modeObj.id,
            durationSeconds: result.durationSeconds,
            wallSeconds: result.wallSeconds,
          },
        }),
      };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: "text", text: err?.message || "生成澄清问题失败，请重试" }],
      };
    }
  }

  if (name === "app_optimize_prompt") {
    const draft = String(args.draft || "").trim();
    const refineBase = typeof args.refineBase === "string" ? args.refineBase.trim() : "";
    const clarifyAnswers = Array.isArray(args.clarifyAnswers) ? args.clarifyAnswers : [];
    const clarifyExtraNote = typeof args.clarifyExtraNote === "string" ? args.clarifyExtraNote.trim() : "";

    if (!draft && !refineBase) {
      return {
        isError: true,
        content: [{ type: "text", text: "请先输入你想优化的原始想法或草稿" }],
      };
    }

    const st = readState();
    const { provider, model } = resolveProviderAndModel(
      typeof args.provider === "string" ? args.provider : st.provider,
      typeof args.model === "string" ? args.model : st.model,
      st.provider,
    );
    const modeObj = getModeById(DATA_DIR, typeof args.mode === "string" ? args.mode : st.mode);

    try {
      const result = await runOptimize({
        draft,
        providerId: provider.id,
        modelId: model.id,
        modeObj,
        refineBase,
        clarifyAnswers,
        clarifyExtraNote,
      });

      const effectiveDraft = draft || st.draft;
      const isFourSentence = modeObj.id === FOUR_SENTENCE_MODE_ID;
      const diffBase = refineBase || effectiveDraft;
      const diffBaseLabel = refineBase ? "上一版" : isFourSentence ? "4句话原稿" : "原草稿";
      const usedClarify = clarifyAnswers.length > 0 || clarifyExtraNote.length > 0;

      const entry = {
        id: `${Date.now()}`,
        createdAt: new Date().toISOString(),
        draft: effectiveDraft,
        optimized: result.optimized,
        diffBase,
        diffBaseLabel,
        provider: result.providerId,
        model: result.modelId,
        mode: modeObj.id,
        modeLabel: modeObj.label,
        durationSeconds: result.durationSeconds,
        placeholderClean: result.placeholderClean,
        usedClarify,
      };

      const nextState = {
        ...st,
        provider: result.providerId,
        model: result.modelId,
        mode: modeObj.id,
        draft: isFourSentence ? st.draft : effectiveDraft,
        optimized: result.optimized,
        lastMeta: {
          provider: result.providerId,
          model: result.modelId,
          mode: modeObj.id,
          modeLabel: modeObj.label,
          durationSeconds: result.durationSeconds,
          wallSeconds: result.wallSeconds,
          placeholderClean: result.placeholderClean,
          diffBase,
          diffBaseLabel,
          usedClarify,
          createdAt: entry.createdAt,
        },
        history: [entry, ...st.history.filter((h) => h.optimized !== entry.optimized)].slice(0, 20),
      };
      writeState(nextState);

      return {
        content: [
          {
            type: "text",
            text: `已使用 ${result.providerId}/${result.modelId} 完成提示词优化（耗时 ${result.durationSeconds}s）`,
          },
        ],
        structuredContent: buildPayload(nextState),
      };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: "text", text: err?.message || "优化提示词失败，请重试" }],
      };
    }
  }

  if (name === "app_clear_history") {
    const st = readState();
    st.history = [];
    writeState(st);
    return {
      content: [{ type: "text", text: "已清空优化历史" }],
      structuredContent: buildPayload(st),
    };
  }

  return {
    isError: true,
    content: [{ type: "text", text: `未知工具：${name}` }],
  };
}

function createMcpServer() {
  const server = new Server(
    { name: "prompt-optimizer-app", version: VERSION },
    { capabilities: { tools: {}, resources: {} } },
  );

  server.setRequestHandler(ListResourcesRequestSchema, async () => ({
    resources: [
      {
        uri: APP_URI,
        name: "Prompt Optimizer Panel",
        description: "Multi-CLI (agy / wb / dsh) sidebar prompt optimizer panel",
        mimeType: "text/html;profile=mcp-app",
        _meta: { ui: { prefersBorder: false } },
      },
    ],
  }));

  server.setRequestHandler(ReadResourceRequestSchema, async (req) => {
    if (req.params.uri !== APP_URI) {
      throw new Error(`Unknown resource: ${req.params.uri}`);
    }
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: "text/html;profile=mcp-app",
          text: readAppHtml(),
          _meta: { ui: { prefersBorder: false } },
        },
      ],
    };
  });

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: "open_prompt_optimizer",
        title: "Prompt Optimizer",
        description:
          "打开侧边栏提示词优化器面板（Prompt Optimizer）。支持 agy / wb / dsh 以及通用 acpx（通吃 Claude Code / Codex / Gemini CLI / Cursor / Qwen / Kimi 等 20+ 主流 Agent），免 API Key 改写为零占位符 Prompt，内置 4 句话需求、Diff 对比、自定义 Markdown 模板、先反问澄清与中英切换。",
        inputSchema: {
          type: "object",
          properties: {
            draft: { type: "string", description: "可选：预填入面板草稿框的原始想法或待优化提示词" },
            autoRun: { type: "boolean", description: "可选：预填 draft 后是否打开面板立即自动优化" },
          },
          additionalProperties: false,
        },
        _meta: {
          ui: { resourceUri: APP_URI },
          "com.google.antigravity/ui": {
            entrypoints: [
              { type: "aux_pane", title: "Prompt Optimizer", hideFloatingComposer: false },
              { type: "global", title: "Prompt Optimizer" },
            ],
          },
        },
      },
      {
        name: "app_get_state",
        title: "读取优化器状态",
        description: "读取草稿、上次优化结果、引擎/模型偏好、历史记录与自定义模式列表。",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
        _meta: { ui: { visibility: ["app"] } },
      },
      {
        name: "app_reload_modes",
        title: "刷新自定义模式",
        description: "重新扫描插件数据目录 modes/*.md 并返回最新模式列表。",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
        _meta: { ui: { visibility: ["app"] } },
      },
      {
        name: "app_save_draft",
        title: "保存草稿与偏好",
        description: "保存当前草稿文本、4 句话需求表单草稿、语言、引擎、模型与场景偏好。",
        inputSchema: {
          type: "object",
          properties: {
            lang: { type: "string", enum: ["zh", "en"] },
            provider: { type: "string", enum: ["agy", "wb", "dsh", "acpx"] },
            draft: { type: "string" },
            optimized: { type: "string" },
            model: { type: "string" },
            mode: { type: "string" },
            fourSentence: {
              type: "object",
              properties: {
                audiencePain: { type: "string" },
                coreFlow: { type: "string" },
                exclusions: { type: "string" },
                acceptance: { type: "string" },
                antiPitfall: { type: "boolean" },
              },
              additionalProperties: false,
            },
          },
          additionalProperties: false,
        },
        _meta: { ui: { visibility: ["app"] } },
      },
      {
        name: "app_clarify_prompt",
        title: "生成反问澄清选择题",
        description: "针对模糊草稿调用所选引擎（agy/wb/dsh）生成 2~3 个可点选澄清问题。",
        inputSchema: {
          type: "object",
          properties: {
            draft: { type: "string" },
            provider: { type: "string", enum: ["agy", "wb", "dsh", "acpx"] },
            model: { type: "string" },
            mode: { type: "string" },
          },
          required: ["draft"],
          additionalProperties: false,
        },
        _meta: { ui: { visibility: ["app"] } },
      },
      {
        name: "app_optimize_prompt",
        title: "优化提示词",
        description: "使用所选引擎（agy/wb/dsh）与模型改写提示词（支持直接优化、再打磨与澄清后生成）。",
        inputSchema: {
          type: "object",
          properties: {
            draft: { type: "string" },
            provider: { type: "string", enum: ["agy", "wb", "dsh", "acpx"] },
            model: { type: "string" },
            mode: { type: "string" },
            refineBase: { type: "string" },
            clarifyAnswers: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  questionId: { type: "string" },
                  question: { type: "string" },
                  selectedIds: { type: "array", items: { type: "string" } },
                  selectedLabels: { type: "array", items: { type: "string" } },
                },
                additionalProperties: true,
              },
            },
            clarifyExtraNote: { type: "string" },
          },
          required: ["draft"],
          additionalProperties: false,
        },
        _meta: { ui: { visibility: ["app"] } },
      },
      {
        name: "app_clear_history",
        title: "清空历史记录",
        description: "清空保存的提示词优化历史。",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
        _meta: { ui: { visibility: ["app"] } },
      },
    ],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const { name, arguments: args = {} } = req.params;
    return dispatchTool(name, args);
  });

  return server;
}

async function main() {
  if (CLI.webMode) {
    const availability = detectProviderAvailability();
    const { url } = await startLocalWebServer({
      readAppHtml,
      dispatchTool,
      port: CLI.port,
      version: VERSION,
    });
    const availText = Object.entries(availability)
      .map(([k, ok]) => `${k}:${ok ? "ok" : "missing"}`)
      .join(", ");
    console.log(`[agy-prompt v${VERSION}] Local Web UI running at ${url}`);
    console.log(`[agy-prompt] Detected CLI providers: ${availText}`);
    return;
  }

  const server = createMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("[prompt-optimizer-app] fatal:", err);
  process.exit(1);
});
