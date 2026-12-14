import assert from "node:assert/strict";
import { test } from "node:test";
import { BUILTIN_MODES } from "../src/lib/modes.mjs";
import {
  buildFourSentencePrompt,
  createExampleFourSentenceState,
} from "../src/lib/four-sentence.mjs";
import { renderDiffViewHtml } from "../src/ui/diff.js";
import { renderClarifyCardHtml } from "../src/ui/clarify-panel.js";
import { renderFourSentencePanelHtml } from "../src/ui/four-sentence-panel.js";
import {
  BUILTIN_MODE_I18N,
  MESSAGES,
  getModeDisplay,
  getModelHint,
  localizeDiffBaseLabel,
  normalizeLang,
  t,
} from "../src/ui/i18n.js";

test("MESSAGES.zh 与 MESSAGES.en 键集合完全一致", () => {
  const zhKeys = Object.keys(MESSAGES.zh).sort();
  const enKeys = Object.keys(MESSAGES.en).sort();
  assert.deepEqual(enKeys, zhKeys);
});

test("BUILTIN_MODE_I18N 覆盖全部 5 个内置模式", () => {
  for (const mode of BUILTIN_MODES) {
    assert.ok(BUILTIN_MODE_I18N.zh[mode.id]?.label, `缺少中文模式文案: ${mode.id}`);
    assert.ok(BUILTIN_MODE_I18N.en[mode.id]?.label, `缺少英文模式文案: ${mode.id}`);
  }
});

test("getModeDisplay 本地化内置模式，但原样保留自定义模式", () => {
  assert.equal(getModeDisplay({ id: "coding", label: "代码工程", source: "builtin" }, "en").label, "Coding");
  assert.equal(
    getModeDisplay({ id: "four-sentence", label: "4 句话需求", source: "builtin" }, "en").label,
    "4-Sentence Spec",
  );
  assert.equal(
    getModeDisplay({ id: "custom:bug-triage", label: "排障定位", source: "custom" }, "en").label,
    "排障定位",
  );
});

test("normalizeLang、t、getModelHint 与 localizeDiffBaseLabel 行为正确", () => {
  assert.equal(normalizeLang("en"), "en");
  assert.equal(normalizeLang("zh"), "zh");
  assert.equal(normalizeLang("fr"), "zh");
  assert.equal(t("en", "appTitle"), "Prompt Optimizer");
  assert.equal(t("en", "charCount", 42), "42 chars");
  assert.equal(getModelHint({ id: "gemini-4-neon-high" }, "en"), "Deep Reasoning");
  assert.equal(localizeDiffBaseLabel("4句话原稿", "en"), "4-Sentence Draft");
  assert.equal(localizeDiffBaseLabel("上一版", "en"), "Previous");
  assert.equal(localizeDiffBaseLabel("原草稿", "en"), "Draft");
});

test("4 句话需求英文模式：示例、默认结尾与防翻车替换均无中文残留", () => {
  const sample = createExampleFourSentenceState(false, "en");
  const promptDefault = buildFourSentencePrompt(sample, { lang: "en" });
  assert.ok(promptDefault.startsWith("Please help me build something:"));
  assert.ok(promptDefault.includes("1. Target User & Core Pain Point"));
  assert.ok(promptDefault.includes("confirm the implementation plan"));
  assert.ok(!/[\u4e00-\u9fff]/.test(promptDefault));

  const promptAnti = buildFourSentencePrompt({ ...sample, antiPitfall: true }, { lang: "en" });
  assert.ok(promptAnti.includes("ask me the 5 most critical questions"));
  assert.ok(!promptAnti.includes("restate your understanding"));
  assert.ok(!/[\u4e00-\u9fff]/.test(promptAnti));
});

test("各纯函数 UI 组件在 lang=en 下完整输出英文界面文案", () => {
  const fsHtml = renderFourSentencePanelHtml(createExampleFourSentenceState(true, "en"), { lang: "en" });
  assert.ok(fsHtml.includes("4/4 filled"));
  assert.ok(fsHtml.includes("Anti-pitfall guard"));
  assert.ok(fsHtml.includes("Fill Example"));
  assert.ok(!/[\u4e00-\u9fff]/.test(fsHtml));

  const diffHtml = renderDiffViewHtml("hello world", "hello Antigravity", { lang: "en" });
  assert.ok(diffHtml.includes("Diff: Draft → Optimized"));
  assert.ok(diffHtml.includes("chars"));
  assert.ok(!/[\u4e00-\u9fff]/.test(diffHtml));

  const emptyDiffHtml = renderDiffViewHtml("same", "same", { lang: "en" });
  assert.ok(emptyDiffHtml.includes("No changes detected."));

  const clarifyHtml = renderClarifyCardHtml(
    [{ id: "q1", question: "Target platform?", multiSelect: true, options: [{ id: "a", label: "Web" }, { id: "b", label: "CLI" }] }],
    { q1: ["a"] },
    { lang: "en" },
  );
  assert.ok(clarifyHtml.includes("Clarify First"));
  assert.ok(clarifyHtml.includes("Multi"));
  assert.ok(clarifyHtml.includes("Generate Prompt from Choices"));
  assert.ok(!/[\u4e00-\u9fff]/.test(clarifyHtml));
});
