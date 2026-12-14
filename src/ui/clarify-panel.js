// 纯函数模块：不依赖 document / window，可在浏览器 ESM 与 Node ESM 下直接运行。
import { escapeHtml } from "./diff.js";

/**
 * @typedef {Object} ClarifyQuestion
 * @property {string} id 题目 id
 * @property {string} question 题干文本
 * @property {boolean} multiSelect 是否多选
 * @property {Array<{ id: string, label: string }>} options 选项列表
 *
 * selections 结构：{ [questionId]: string[] }
 */

function findQuestion(questions, questionId) {
  return (Array.isArray(questions) ? questions : []).find((q) => q && q.id === questionId);
}

/**
 * 切换一个选项的选中状态。纯函数：不修改传入的 selections 及其内部数组。
 */
export function toggleClarifyOption(questions, selections, questionId, optionId) {
  const base = selections && typeof selections === "object" ? selections : {};
  const question = findQuestion(questions, questionId);
  if (!question) return { ...base };

  const current = Array.isArray(base[questionId]) ? base[questionId] : [];
  const selected = current.includes(optionId);
  let next;

  if (question.multiSelect) {
    next = selected ? current.filter((id) => id !== optionId) : [...current, optionId];
  } else {
    next = selected ? [] : [optionId];
  }

  return { ...base, [questionId]: next };
}

/**
 * 是否存在任何有效输入：任一题目选中至少 1 项，或补充说明非空。
 */
export function hasAnyClarifySelection(selections, extraNote = "") {
  const hasSelection =
    !!selections &&
    typeof selections === "object" &&
    Object.values(selections).some((ids) => Array.isArray(ids) && ids.length > 0);
  return hasSelection || String(extraNote || "").trim().length > 0;
}

/**
 * 汇总澄清答案：只包含选中了有效选项的题目，选项按题目定义顺序排列。
 */
export function collectClarifyAnswers(questions, selections, extraNote = "") {
  const base = selections && typeof selections === "object" ? selections : {};
  const answers = [];

  for (const question of Array.isArray(questions) ? questions : []) {
    if (!question) continue;
    const picked = new Set(Array.isArray(base[question.id]) ? base[question.id] : []);
    const selectedIds = [];
    const selectedLabels = [];
    for (const option of Array.isArray(question.options) ? question.options : []) {
      if (option && picked.has(option.id)) {
        selectedIds.push(option.id);
        selectedLabels.push(option.label);
      }
    }
    if (selectedIds.length > 0) {
      answers.push({
        questionId: question.id,
        question: question.question,
        selectedIds,
        selectedLabels,
      });
    }
  }

  return { answers, extraNote: String(extraNote || "").trim() };
}

/**
 * 渲染“先反问澄清”交互面板 HTML 字符串（所有动态文本均已转义）。
 */
export function renderClarifyCardHtml(
  questions,
  selections = {},
  { extraNote = "", busy = false, lang = "zh" } = {},
) {
  const isEn = lang === "en";
  const disabled = busy ? " disabled" : "";
  const list = Array.isArray(questions) ? questions : [];

  const questionHtml = list
    .map((question, index) => {
      const picked = new Set(Array.isArray(selections?.[question.id]) ? selections[question.id] : []);
      const options = (Array.isArray(question.options) ? question.options : [])
        .map((option) => {
          const selected = picked.has(option.id);
          return (
            `<button type="button" class="clarify-opt${selected ? " is-selected" : ""}"` +
            ` data-clarify-q="${escapeHtml(question.id)}" data-clarify-opt="${escapeHtml(option.id)}"` +
            ` aria-pressed="${selected}"${disabled}>${escapeHtml(option.label)}</button>`
          );
        })
        .join("");

      const badgeText = question.multiSelect ? (isEn ? "Multi" : "多选") : isEn ? "Single" : "单选";

      return (
        `<div class="clarify-question">` +
        `<div class="clarify-q-title">` +
        `<span class="clarify-q-index">${index + 1}.</span>` +
        `<span class="clarify-q-text">${escapeHtml(question.question)}</span>` +
        `<span class="clarify-badge">${badgeText}</span>` +
        `</div>` +
        `<div class="clarify-options">${options}</div>` +
        `</div>`
      );
    })
    .join("");

  const canGenerate = !busy && hasAnyClarifySelection(selections, extraNote);
  const titleText = isEn ? "Clarify First" : "先反问澄清";
  const descText = isEn
    ? "Pick the options that best match your intent, or add a short note before generating"
    : "选择更贴近你意图的选项，或补充一句额外要求，再生成 Prompt";
  const placeholderText = isEn ? "Optional: add one extra constraint…" : "可选：补充一句额外要求…";
  const generateText = isEn ? "✨ Generate Prompt from Choices" : "✨ 根据选项生成 Prompt";
  const cancelText = isEn ? "Cancel" : "取消澄清";

  return (
    `<div class="clarify-card">` +
    `<div class="clarify-header">` +
    `<div class="clarify-title">${titleText}</div>` +
    `<div class="clarify-desc">${descText}</div>` +
    `</div>` +
    `<div class="clarify-list">${questionHtml}</div>` +
    `<input id="clarifyExtraInput" class="clarify-extra-input" type="text" value="${escapeHtml(extraNote)}"` +
    ` placeholder="${placeholderText}"${disabled} />` +
    `<div class="actions-row">` +
    `<button id="btnClarifyGenerate" class="btn btn-primary" type="button"${canGenerate ? "" : " disabled"}>${generateText}</button>` +
    `<button id="btnClarifyCancel" class="btn btn-ghost" type="button"${disabled}>${cancelText}</button>` +
    `</div>` +
    `</div>`
  );
}
