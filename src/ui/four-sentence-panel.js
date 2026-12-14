// 纯函数模块：不依赖 document / window，可在浏览器 ESM 与 Node ESM 下直接运行。
import { escapeHtml } from "./diff.js";

/**
 * 「4 句话需求」输入区的字段元数据，按窄边栏单列自上而下排列。
 *
 * @typedef {Object} FourSentenceUiField
 * @property {string} key        字段键名，同时用作 data-fs-field 的取值
 * @property {number} index      序号
 * @property {string} label      标签文案
 * @property {string} placeholder 占位示例
 * @property {string} helper     说明文案
 *
 * rawState 结构：{ audiencePain, coreFlow, exclusions, acceptance, antiPitfall }
 */

export const FOUR_SENTENCE_UI_FIELDS = Object.freeze(
  [
    {
      key: "audiencePain",
      index: 1,
      label: "给谁用 & 解决啥痛点",
      placeholder: "例：给我自己手机上用，3 秒记一笔日常开销",
      helper: "谁、什么场景、现在最烦的那一下。",
    },
    {
      key: "coreFlow",
      index: 2,
      label: "核心流程不超过 3 步",
      placeholder: "例：打开直接输金额、选分类、点保存 → 首页看本月总额和明细",
      helper: "从打开到拿到结果，最多 3 步——步骤一多，AI 就会自己加戏。",
    },
    {
      key: "exclusions",
      index: 3,
      label: "明确不要什么",
      placeholder: "例：不要登录注册、不要复杂图表、不要花哨动画",
      helper: "你不想要的，也是需求的一部分。",
    },
    {
      key: "acceptance",
      index: 4,
      label: "怎么算做好了",
      placeholder: "例：刷新页面数据不能丢；手机竖屏下按钮不重叠",
      helper: "写成能一眼判断「过没过」的标准，别写「好用一点」。",
    },
  ].map(Object.freeze),
);

const FOUR_SENTENCE_UI_FIELDS_EN = Object.freeze(
  [
    {
      key: "audiencePain",
      index: 1,
      label: "Target User & Pain Point",
      placeholder: "e.g., Personal mobile web app to log a daily expense in 3 seconds",
      helper: "Who uses it, in what scenario, and what annoys them most right now.",
    },
    {
      key: "coreFlow",
      index: 2,
      label: "Core Flow (Max 3 Steps)",
      placeholder: "e.g., Open -> enter amount & category -> tap Save -> see monthly total & list",
      helper: "From opening to result in at most 3 steps—more steps invite scope creep.",
    },
    {
      key: "exclusions",
      index: 3,
      label: "What NOT to Build",
      placeholder: "e.g., No login/signup, no cloud sync, no complex charts, no flashy animations",
      helper: "What you don't want is an essential part of the spec.",
    },
    {
      key: "acceptance",
      index: 4,
      label: "Definition of Done",
      placeholder: "e.g., Data persists after refresh; buttons never overlap on mobile portrait",
      helper: "Write observable pass/fail checks instead of vague goals like 'make it nicer'.",
    },
  ].map(Object.freeze),
);

function getUiFields(lang) {
  return lang === "en" ? FOUR_SENTENCE_UI_FIELDS_EN : FOUR_SENTENCE_UI_FIELDS;
}

function readField(rawState, key) {
  return String(rawState?.[key] ?? "");
}

/**
 * 统计 4 个输入框的填写情况（去除首尾空白后非空才算已填）。
 *
 * @returns {{ filledCount: number, totalCount: number, missingLabels: string[], hasAny: boolean }}
 */
export function getFourSentenceFillStats(rawState, lang = "zh") {
  const fields = getUiFields(lang);
  const totalCount = fields.length;
  const missingLabels = [];
  let filledCount = 0;

  for (const field of fields) {
    if (readField(rawState, field.key).trim().length > 0) {
      filledCount += 1;
    } else {
      missingLabels.push(field.label);
    }
  }

  return { filledCount, totalCount, missingLabels, hasAny: filledCount > 0 };
}

function getStatusHint(filledCount, lang = "zh") {
  const total = FOUR_SENTENCE_UI_FIELDS.length;
  if (lang === "en") {
    if (filledCount === 0) return "Fill any 1 box to live-preview";
    if (filledCount < total) return "Live-built (empty boxes skipped, no placeholders)";
    return "All 4 filled — send directly or polish with AI";
  }
  if (filledCount === 0) return "填满任意 1 项即实时预览";
  if (filledCount < total) return "已实时生成（未填项自动略过，零占位符）";
  return "4 项已齐，可直接发送或继续 AI 润色";
}

/**
 * 渲染「4 句话需求」单列结构化输入区 HTML 字符串（所有动态文本均已转义）。
 */
export function renderFourSentencePanelHtml(rawState, { busy = false, lang = "zh" } = {}) {
  const isEn = lang === "en";
  const fields = getUiFields(lang);
  const disabled = busy ? " disabled" : "";
  const antiPitfall = !!rawState?.antiPitfall;
  const { filledCount, totalCount, hasAny } = getFourSentenceFillStats(rawState, lang);
  const actionDisabled = busy || !hasAny ? " disabled" : "";

  const fieldsHtml = fields
    .map(
      (field) =>
        `<div class="fs-field">` +
        `<label class="fs-label" for="fsField_${field.key}"><span class="fs-num">${field.index}</span><span class="fs-label-text">${escapeHtml(field.label)}</span></label>` +
        `<textarea id="fsField_${field.key}" class="fs-textarea" data-fs-field="${field.key}" rows="2" placeholder="${escapeHtml(field.placeholder)}"${disabled}>${escapeHtml(readField(rawState, field.key))}</textarea>` +
        `<div class="fs-helper">${escapeHtml(field.helper)}</div>` +
        `</div>`,
    )
    .join("");

  const headerTitle = isEn ? "1. Describe your spec in 4 plain sentences" : "1. 用 4 句大白话写清需求";
  const filledText = isEn ? `${filledCount}/${totalCount} filled` : `已填 ${filledCount}/${totalCount} 项`;
  const pitfallTitle = isEn
    ? "Appends: Do not write code yet. Act as a product manager and ask me the 5 most critical questions about this idea. Once I answer and we confirm the plan, then start building."
    : "勾选后将在末尾附加：先别写代码，你当产品经理，针对我这个想法向我提 5 个最关键的问题，等我答完我们确认方案后再动手。";
  const pitfallText = isEn
    ? `<strong>Anti-pitfall guard</strong> (ask 5 critical questions &amp; confirm plan before coding)`
    : `<strong>附加懒人防翻车</strong>（先别写代码，先提 5 个关键问题确认方案再动手）`;
  const btnOptLabel = isEn ? "✨ Optimize" : "✨ 优化提示词";
  const btnExampleLabel = isEn ? "Fill Example" : "填入示例";
  const btnClearLabel = isEn ? "Clear" : "清空";

  return (
    `<div class="four-sentence-panel">` +
    `<div class="card-header">` +
    `<span class="card-title">${headerTitle}</span>` +
    `<span id="fsFilledCount" class="hint-text">${filledText}</span>` +
    `</div>` +
    fieldsHtml +
    `<label class="fs-pitfall-toggle${antiPitfall ? " is-checked" : ""}" title="${escapeHtml(pitfallTitle)}">` +
    `<input id="chkAntiPitfall" type="checkbox"${antiPitfall ? " checked" : ""}${disabled} />` +
    `<span class="fs-pitfall-text">${pitfallText}</span>` +
    `</label>` +
    `<div class="actions-row">` +
    `<div class="btn-group">` +
    `<button id="btnFsOptimize" class="btn btn-primary" type="button"${actionDisabled}>${btnOptLabel}</button>` +
    `<button id="btnFsFillExample" class="btn" type="button"${disabled}>${btnExampleLabel}</button>` +
    `<button id="btnFsClear" class="btn btn-ghost" type="button"${actionDisabled}>${btnClearLabel}</button>` +
    `</div>` +
    `<span id="fsStatusHint" class="hint-text">${getStatusHint(filledCount, lang)}</span>` +
    `</div>` +
    `</div>`
  );
}
