export const FOUR_SENTENCE_MODE_ID = "four-sentence";

export const DEFAULT_CLOSING_LINE =
  "开工前请先复述你对需求的理解并确认方案，不要直接写代码。";

export const ANTI_PITFALL_LINE =
  "先别写代码，你当产品经理，针对我这个想法向我提 5 个最关键的问题，等我答完我们确认方案后再动手。";

export const FOUR_SENTENCE_FIELDS = [
  {
    key: "audiencePain",
    index: 1,
    label: "给谁用 & 解决啥痛点",
    sectionTitle: "① 给谁用 & 解决什么痛点",
    placeholder: "例：给我自己手机上用，3 秒记一笔日常开销",
    helper: "谁、什么场景、现在最烦的那一下。",
  },
  {
    key: "coreFlow",
    index: 2,
    label: "核心流程不超过 3 步",
    sectionTitle: "② 核心流程（不超过 3 步）",
    placeholder: "例：打开直接输金额、选分类、点保存 → 首页看本月总额和明细",
    helper: "从打开到拿到结果，最多 3 步——步骤一多，AI 就会自己加戏。",
  },
  {
    key: "exclusions",
    index: 3,
    label: "明确不要什么",
    sectionTitle: "③ 明确不要这些",
    placeholder: "例：不要登录注册、不要复杂图表、不要花哨动画",
    helper: "你不想要的，也是需求的一部分。",
  },
  {
    key: "acceptance",
    index: 4,
    label: "怎么算做好了",
    sectionTitle: "④ 怎么算做好了",
    placeholder: "例：刷新页面数据不能丢；手机竖屏下按钮不重叠",
    helper: "写成能一眼判断「过没过」的标准，别写「好用一点」。",
  },
];

export const EXAMPLE_FOUR_SENTENCE = {
  audiencePain:
    "给我自己手机上用，每天下班 3 秒记一笔日常开销，现在最烦记账软件广告多、步骤太长。",
  coreFlow:
    "打开直接输金额、选分类、点保存 → 首页直接看本月总额和最近明细。",
  exclusions: "不要登录注册、不要云端同步、不要复杂图表、不要花哨动画。",
  acceptance:
    "刷新页面数据不能丢；手机竖屏下按钮不重叠；从打开到记完一笔不超过 3 次点击。",
  antiPitfall: false,
};

export const FOUR_SENTENCE_LOCALES = {
  zh: {
    opening: "请帮我做一个东西：",
    defaultClosing: DEFAULT_CLOSING_LINE,
    antiPitfallLine: ANTI_PITFALL_LINE,
    fields: FOUR_SENTENCE_FIELDS,
    example: EXAMPLE_FOUR_SENTENCE,
  },
  en: {
    opening: "Please help me build something:",
    defaultClosing:
      "Before writing any code, please restate your understanding of these requirements and confirm the implementation plan with me first.",
    antiPitfallLine:
      "Do not write code yet. Act as a product manager and ask me the 5 most critical questions about this idea. Once I answer and we confirm the plan, then start building.",
    fields: [
      {
        key: "audiencePain",
        index: 1,
        label: "Target User & Pain Point",
        sectionTitle: "1. Target User & Core Pain Point",
        placeholder: "e.g., Personal mobile web app to log a daily expense in 3 seconds",
        helper: "Who uses it, in what scenario, and what annoys them most right now.",
      },
      {
        key: "coreFlow",
        index: 2,
        label: "Core Flow (Max 3 Steps)",
        sectionTitle: "2. Core Flow (Up to 3 Steps)",
        placeholder: "e.g., Open -> enter amount & category -> tap Save -> see monthly total & list",
        helper: "From opening to getting the result in at most 3 steps—more steps invite scope creep.",
      },
      {
        key: "exclusions",
        index: 3,
        label: "What NOT to Build",
        sectionTitle: "3. Explicit Exclusions (What NOT to Build)",
        placeholder: "e.g., No login/signup, no cloud sync, no complex charts, no flashy animations",
        helper: "What you explicitly don't want is just as important as what you want.",
      },
      {
        key: "acceptance",
        index: 4,
        label: "Definition of Done",
        sectionTitle: "4. Definition of Done (Acceptance Criteria)",
        placeholder: "e.g., Data persists after refresh; buttons never overlap on mobile portrait",
        helper: "Write observable pass/fail checks instead of vague goals like 'make it nicer'.",
      },
    ],
    example: {
      audiencePain:
        "For my own phone use to log a daily expense in 3 seconds after work; existing apps have too many ads and steps.",
      coreFlow:
        "Open -> enter amount & pick a category -> tap Save -> view this month's total and recent entries on the home screen.",
      exclusions: "No login or signup, no cloud sync, no complex charts, no flashy animations.",
      acceptance:
        "Data persists across page reloads; buttons never overlap on mobile portrait; logging one expense takes at most 3 taps.",
      antiPitfall: false,
    },
  },
};

export function getFourSentenceLocale(lang = "zh") {
  return lang === "en" ? FOUR_SENTENCE_LOCALES.en : FOUR_SENTENCE_LOCALES.zh;
}

function toText(value) {
  return typeof value === "string" ? value.trim() : "";
}

export function normalizeFourSentenceState(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const state = {};
  for (const field of FOUR_SENTENCE_FIELDS) {
    state[field.key] = toText(source[field.key]);
  }
  state.antiPitfall = source.antiPitfall === true;
  return state;
}

export function createEmptyFourSentenceState() {
  return normalizeFourSentenceState(null);
}

export function createExampleFourSentenceState(antiPitfall = false, lang = "zh") {
  const locale = getFourSentenceLocale(lang);
  return { ...locale.example, antiPitfall: Boolean(antiPitfall) };
}

export function countFilledFourSentenceFields(state) {
  const normalized = normalizeFourSentenceState(state);
  return FOUR_SENTENCE_FIELDS.filter(
    (field) => normalized[field.key].length > 0,
  ).length;
}

export function getMissingFourSentenceFields(state) {
  const normalized = normalizeFourSentenceState(state);
  return FOUR_SENTENCE_FIELDS.filter(
    (field) => normalized[field.key].length === 0,
  );
}

export function buildFourSentencePrompt(rawState, { lang = "zh" } = {}) {
  const state = normalizeFourSentenceState(rawState);
  if (countFilledFourSentenceFields(state) === 0) return "";

  const locale = getFourSentenceLocale(lang);
  const parts = [locale.opening];
  for (const field of locale.fields) {
    const value = state[field.key];
    if (!value) continue;
    parts.push(`${field.sectionTitle}\n${value}`);
  }
  parts.push(state.antiPitfall ? locale.antiPitfallLine : locale.defaultClosing);
  return parts.join("\n\n");
}
