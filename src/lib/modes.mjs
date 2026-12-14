import fs from "node:fs";
import path from "node:path";

export const BUILTIN_MODES = [
  {
    id: "auto",
    label: "智能适配",
    hint: "按需求复杂度自动决定精简或结构化分段",
    guidance:
      "根据原始输入复杂度自适应：简单任务保持一段清晰直白的指令；复杂任务使用清晰的标签或分点组织背景、任务、格式与边界。",
    source: "builtin",
  },
  {
    id: "coding",
    label: "代码工程",
    hint: "补充范围边界、定位要求、验证标准与自检",
    guidance:
      "任务偏软件工程/排障/开发：明确要求定位根因与影响边界、遵循项目既有规范、修改后给出实际验证步骤与检查结果，严禁臆测未读代码。",
    source: "builtin",
  },
  {
    id: "analysis",
    label: "深度分析",
    hint: "要求先列假设/引述依据、多视角权衡与结论",
    guidance:
      "任务偏研究/决策/分析：要求区分客观事实与推断、给出多方案对比或假设检验、指出关键风险与可执行建议。",
    source: "builtin",
  },
  {
    id: "writing",
    label: "写作润色",
    hint: "明确受众、语气、结构与禁绝空话套话",
    guidance:
      "任务偏写作/表达/文档：明确目标读者、行文语气、篇幅节奏与信息重点，避免空泛套话与机械排比。",
    source: "builtin",
  },
  {
    id: "four-sentence",
    label: "4 句话需求",
    hint: "分 4 框填大白话，实时拼出防返工需求 Prompt，可一键附加懒人防翻车",
    guidance:
      "任务为把「4 句话需求」草稿进一步润色为清晰、零占位符的可执行开发提示词：严格保留用户已填写的受众与痛点、核心流程（不超过 3 步）、明确排除项与可验证验收标准，不擅自加戏或篡改边界，并保留末尾的开工前确认方案或先提 5 个关键问题的约束。",
    source: "builtin",
  },
];

const CUSTOM_PREFIX = "custom:";

export function getModesDir(dataDir) {
  return path.join(dataDir, "modes");
}

export function ensureModesDir(dataDir) {
  if (typeof dataDir !== "string" || !dataDir.trim()) {
    throw new Error("ensureModesDir 需要提供有效的 dataDir");
  }
  const dir = getModesDir(dataDir);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function stripQuotes(value) {
  if (value.length >= 2) {
    const first = value[0];
    const last = value[value.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return value.slice(1, -1).trim();
    }
  }
  return value;
}

function splitFrontmatter(raw) {
  const text = raw.replace(/^\uFEFF/, "").trimStart();
  const lines = text.split(/\r?\n/);
  if (lines[0]?.trim() !== "---") return { meta: {}, body: text };

  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === "---") {
      end = i;
      break;
    }
  }
  // 没有闭合的 ---：当作普通正文处理
  if (end === -1) return { meta: {}, body: text };

  const meta = {};
  for (const line of lines.slice(1, end)) {
    const separator = line.indexOf(":");
    if (separator === -1) continue;
    const key = line.slice(0, separator).trim().toLowerCase();
    const value = stripQuotes(line.slice(separator + 1).trim());
    if (key && value) meta[key] = value;
  }
  return { meta, body: lines.slice(end + 1).join("\n") };
}

function shortHash(input) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

function toModeId(rawId) {
  let candidate = String(rawId ?? "").trim();
  if (candidate.toLowerCase().startsWith(CUSTOM_PREFIX)) {
    candidate = candidate.slice(CUSTOM_PREFIX.length);
  }
  const lowered = candidate.toLowerCase();
  let slug = lowered
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "");
  // 中文等无法转成 ASCII 的名称，用稳定哈希兜底，保证 id 安全且可复现
  if (!slug) slug = `mode-${shortHash(lowered)}`;
  return `${CUSTOM_PREFIX}${slug}`;
}

export function parseModeMarkdown(rawContent, fileName = "") {
  const name = String(fileName ?? "");
  const { meta, body } = splitFrontmatter(String(rawContent ?? ""));
  const guidance = body.trim();
  if (!guidance) return null;

  const fileStem = name.replace(/\.md$/i, "").trim();
  const firstLine = guidance.split(/\r?\n/, 1)[0];
  const heading = firstLine.match(/^ {0,3}#{1,6}[ \t]+(.+?)[ \t#]*$/);
  const label = meta.label || meta.title || (heading && heading[1].trim()) || fileStem;

  return {
    id: toModeId(meta.id || fileStem),
    label,
    hint: meta.hint || meta.description || "",
    guidance,
    source: "custom",
    fileName: name,
  };
}

function uniqueId(baseId, usedIds) {
  if (!usedIds.has(baseId)) return baseId;
  for (let n = 2; ; n++) {
    const candidate = `${baseId}-${n}`;
    if (!usedIds.has(candidate)) return candidate;
  }
}

export function loadAllModes(dataDir) {
  const modes = [...BUILTIN_MODES];
  if (!dataDir) return modes;

  const dir = getModesDir(dataDir);
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return modes;
  }

  const usedIds = new Set(modes.map((mode) => mode.id));
  const files = entries
    .filter(
      (entry) =>
        entry.isFile() && entry.name.toLowerCase().endsWith(".md") && !entry.name.startsWith("."),
    )
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  for (const file of files) {
    let mode;
    try {
      mode = parseModeMarkdown(fs.readFileSync(path.join(dir, file.name), "utf8"), file.name);
    } catch {
      continue;
    }
    if (!mode) continue;
    const id = uniqueId(mode.id, usedIds);
    usedIds.add(id);
    modes.push(id === mode.id ? mode : { ...mode, id });
  }
  return modes;
}

export function getModeById(dataDir, modeId) {
  return loadAllModes(dataDir).find((mode) => mode.id === modeId) || BUILTIN_MODES[0];
}
