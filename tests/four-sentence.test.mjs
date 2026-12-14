import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ANTI_PITFALL_LINE,
  DEFAULT_CLOSING_LINE,
  EXAMPLE_FOUR_SENTENCE,
  FOUR_SENTENCE_FIELDS,
  FOUR_SENTENCE_MODE_ID,
  buildFourSentencePrompt,
  countFilledFourSentenceFields,
  createEmptyFourSentenceState,
  createExampleFourSentenceState,
  getMissingFourSentenceFields,
  normalizeFourSentenceState,
} from "../src/lib/four-sentence.mjs";
import { BUILTIN_MODES, getModeById } from "../src/lib/modes.mjs";

const TITLES = FOUR_SENTENCE_FIELDS.map((field) => field.sectionTitle);
const [audiencePain, coreFlow, exclusions, acceptance] = TITLES;
const V = { audiencePain: "受众甲", coreFlow: "流程乙", exclusions: "排除丙", acceptance: "验收丁" };

function assertNoPlaceholder(text) {
  assert.ok(!text.includes("待补充"), "不应包含「待补充」占位符");
  assert.ok(!text.includes("["), "不应包含 [ 占位符");
  assert.ok(!text.includes("]"), "不应包含 ] 占位符");
  assert.ok(!text.includes("{"), "不应包含 { 占位符");
  assert.ok(!text.includes("}"), "不应包含 } 占位符");
  assert.ok(!text.includes("___"), "不应包含 ___ 占位符");
}

// ---------- 常量与元数据 ----------

test("常量与字段元数据符合契约", () => {
  assert.equal(FOUR_SENTENCE_MODE_ID, "four-sentence");
  assert.equal(
    DEFAULT_CLOSING_LINE,
    "开工前请先复述你对需求的理解并确认方案，不要直接写代码。",
  );
  assert.equal(
    ANTI_PITFALL_LINE,
    "先别写代码，你当产品经理，针对我这个想法向我提 5 个最关键的问题，等我答完我们确认方案后再动手。",
  );

  assert.equal(FOUR_SENTENCE_FIELDS.length, 4);
  assert.deepEqual(
    FOUR_SENTENCE_FIELDS.map((field) => [field.key, field.index]),
    [
      ["audiencePain", 1],
      ["coreFlow", 2],
      ["exclusions", 3],
      ["acceptance", 4],
    ],
  );
  for (const field of FOUR_SENTENCE_FIELDS) {
    for (const prop of ["label", "sectionTitle", "placeholder", "helper"]) {
      assert.equal(typeof field[prop], "string");
      assert.ok(field[prop].length > 0);
    }
  }
  assert.deepEqual(TITLES, [
    "① 给谁用 & 解决什么痛点",
    "② 核心流程（不超过 3 步）",
    "③ 明确不要这些",
    "④ 怎么算做好了",
  ]);

  assert.deepEqual(EXAMPLE_FOUR_SENTENCE, {
    audiencePain:
      "给我自己手机上用，每天下班 3 秒记一笔日常开销，现在最烦记账软件广告多、步骤太长。",
    coreFlow:
      "打开直接输金额、选分类、点保存 → 首页直接看本月总额和最近明细。",
    exclusions: "不要登录注册、不要云端同步、不要复杂图表、不要花哨动画。",
    acceptance:
      "刷新页面数据不能丢；手机竖屏下按钮不重叠；从打开到记完一笔不超过 3 次点击。",
    antiPitfall: false,
  });
});

// ---------- 状态工厂与归一化 ----------

test("createEmptyFourSentenceState 返回全新的空状态", () => {
  const empty = createEmptyFourSentenceState();
  assert.deepEqual(empty, {
    audiencePain: "",
    coreFlow: "",
    exclusions: "",
    acceptance: "",
    antiPitfall: false,
  });
  assert.deepEqual(Object.keys(empty), [
    "audiencePain",
    "coreFlow",
    "exclusions",
    "acceptance",
    "antiPitfall",
  ]);
  assert.notEqual(empty, createEmptyFourSentenceState());
  assert.equal(countFilledFourSentenceFields(empty), 0);
  assert.deepEqual(getMissingFourSentenceFields(empty), FOUR_SENTENCE_FIELDS);
});

test("createExampleFourSentenceState 返回浅拷贝并设置 antiPitfall", () => {
  const example = createExampleFourSentenceState();
  assert.deepEqual(example, EXAMPLE_FOUR_SENTENCE);
  assert.notEqual(example, EXAMPLE_FOUR_SENTENCE);

  assert.equal(createExampleFourSentenceState(true).antiPitfall, true);
  assert.equal(createExampleFourSentenceState(false).antiPitfall, false);
  assert.equal(createExampleFourSentenceState(1).antiPitfall, true);
  assert.equal(createExampleFourSentenceState("").antiPitfall, false);

  example.audiencePain = "被改动";
  assert.notEqual(EXAMPLE_FOUR_SENTENCE.audiencePain, "被改动");
  assert.equal(countFilledFourSentenceFields(createExampleFourSentenceState()), 4);
});

test("normalizeFourSentenceState 归一化标准输入并裁剪空白", () => {
  assert.deepEqual(
    normalizeFourSentenceState({ ...V, antiPitfall: true }),
    { ...V, antiPitfall: true },
  );
  assert.deepEqual(normalizeFourSentenceState({ ...V, antiPitfall: "yes" }), {
    ...V,
    antiPitfall: false,
  });
  assert.equal(normalizeFourSentenceState({ audiencePain: "  带空白  " }).audiencePain, "带空白");
  assert.equal(normalizeFourSentenceState({ audiencePain: "\t\n" }).audiencePain, "");
});

test("normalizeFourSentenceState 对异常入参容错", () => {
  const emptyState = {
    audiencePain: "",
    coreFlow: "",
    exclusions: "",
    acceptance: "",
    antiPitfall: false,
  };
  for (const raw of [null, undefined, "", "文本", 42, 0, true, false, Symbol("x"), () => {}]) {
    assert.deepEqual(normalizeFourSentenceState(raw), emptyState);
  }
  assert.deepEqual(normalizeFourSentenceState([]), emptyState);
  assert.deepEqual(normalizeFourSentenceState(NaN), emptyState);
  assert.deepEqual(
    normalizeFourSentenceState({
      audiencePain: 123,
      coreFlow: null,
      exclusions: undefined,
      acceptance: ["数组"],
      antiPitfall: "true",
    }),
    emptyState,
  );
  assert.deepEqual(
    normalizeFourSentenceState({ audiencePain: new String("对象字符串") }),
    emptyState,
  );
});

test("填写统计与缺失字段", () => {
  assert.equal(countFilledFourSentenceFields(V), 4);
  assert.deepEqual(getMissingFourSentenceFields(V), []);

  const partial = { audiencePain: "甲", acceptance: "  " };
  assert.equal(countFilledFourSentenceFields(partial), 1);
  assert.deepEqual(
    getMissingFourSentenceFields(partial).map((field) => field.key),
    ["coreFlow", "exclusions", "acceptance"],
  );
  assert.equal(
    getMissingFourSentenceFields(partial)[0],
    FOUR_SENTENCE_FIELDS[1],
    "应返回 FOUR_SENTENCE_FIELDS 中的同一对象引用",
  );

  assert.equal(countFilledFourSentenceFields(null), 0);
  assert.equal(countFilledFourSentenceFields(undefined), 0);
  assert.deepEqual(getMissingFourSentenceFields("bad"), FOUR_SENTENCE_FIELDS);
});

// ---------- 拼接 ----------

test("空状态返回空字符串", () => {
  assert.equal(buildFourSentencePrompt(createEmptyFourSentenceState()), "");
  assert.equal(buildFourSentencePrompt({ antiPitfall: true }), "");
  for (const raw of [null, undefined, {}, "", 42]) {
    assert.equal(buildFourSentencePrompt(raw), "");
  }
});

test("全填：开头 + 4 段 + 默认结尾句", () => {
  const prompt = buildFourSentencePrompt(V);
  assert.equal(
    prompt,
    [
      "请帮我做一个东西：",
      `${audiencePain}\n受众甲`,
      `${coreFlow}\n流程乙`,
      `${exclusions}\n排除丙`,
      `${acceptance}\n验收丁`,
      DEFAULT_CLOSING_LINE,
    ].join("\n\n"),
  );
  assert.ok(prompt.startsWith("请帮我做一个东西：\n\n"));
  assert.ok(prompt.endsWith(`\n\n${DEFAULT_CLOSING_LINE}`));
  assert.equal(prompt.split("\n\n").length, 6);
});

test("示例数据拼接结果", () => {
  const example = createExampleFourSentenceState();
  const prompt = buildFourSentencePrompt(example);
  assert.equal(
    prompt,
    [
      "请帮我做一个东西：",
      `${audiencePain}\n${EXAMPLE_FOUR_SENTENCE.audiencePain}`,
      `${coreFlow}\n${EXAMPLE_FOUR_SENTENCE.coreFlow}`,
      `${exclusions}\n${EXAMPLE_FOUR_SENTENCE.exclusions}`,
      `${acceptance}\n${EXAMPLE_FOUR_SENTENCE.acceptance}`,
      DEFAULT_CLOSING_LINE,
    ].join("\n\n"),
  );
  assert.ok(prompt.includes("不超过 3 次点击"));
});

test("部分填写：只拼接非空段落且零占位符", () => {
  const prompt = buildFourSentencePrompt({
    audiencePain: "  给自己用  ",
    exclusions: "不要登录",
    antiPitfall: false,
  });
  assert.equal(
    prompt,
    [
      "请帮我做一个东西：",
      `${audiencePain}\n给自己用`,
      `${exclusions}\n不要登录`,
      DEFAULT_CLOSING_LINE,
    ].join("\n\n"),
  );
  assert.ok(!prompt.includes(coreFlow));
  assert.ok(!prompt.includes(acceptance));
  assertNoPlaceholder(prompt);

  const single = buildFourSentencePrompt({ acceptance: "刷新不丢数据" });
  assert.equal(
    single,
    ["请帮我做一个东西：", `${acceptance}\n刷新不丢数据`, DEFAULT_CLOSING_LINE].join("\n\n"),
  );
  assertNoPlaceholder(single);
});

test("部分填写：各字段顺序保持 index 顺序", () => {
  const prompt = buildFourSentencePrompt({
    acceptance: "丁",
    coreFlow: "乙",
  });
  assert.equal(
    prompt,
    ["请帮我做一个东西：", `${coreFlow}\n乙`, `${acceptance}\n丁`, DEFAULT_CLOSING_LINE].join(
      "\n\n",
    ),
  );
});

test("antiPitfall 为 true 时用防翻车结尾句替换默认结尾句", () => {
  const prompt = buildFourSentencePrompt({ ...V, antiPitfall: true });
  assert.ok(prompt.endsWith(`\n\n${ANTI_PITFALL_LINE}`));
  assert.ok(!prompt.includes(DEFAULT_CLOSING_LINE), "不应重复叠加默认结尾句");
  assert.equal(prompt.split(ANTI_PITFALL_LINE).length, 2, "结尾句只出现一次");

  const partialAnti = buildFourSentencePrompt({ coreFlow: "乙", antiPitfall: true });
  assert.equal(
    partialAnti,
    ["请帮我做一个东西：", `${coreFlow}\n乙`, ANTI_PITFALL_LINE].join("\n\n"),
  );
  assertNoPlaceholder(partialAnti);

  const exampleAnti = buildFourSentencePrompt(createExampleFourSentenceState(true));
  assert.ok(exampleAnti.endsWith(ANTI_PITFALL_LINE));
  assert.ok(!exampleAnti.includes(DEFAULT_CLOSING_LINE));
  assert.equal(buildFourSentencePrompt(createExampleFourSentenceState(false)).split(DEFAULT_CLOSING_LINE).length, 2);
});

test("antiPitfall 非布尔真值不会触发防翻车结尾句", () => {
  for (const value of ["true", 1, {}, null, undefined]) {
    const prompt = buildFourSentencePrompt({ ...V, antiPitfall: value });
    assert.ok(prompt.endsWith(DEFAULT_CLOSING_LINE), `antiPitfall=${String(value)}`);
  }
});

test("输入状态不会被修改", () => {
  const raw = { audiencePain: "  甲  ", antiPitfall: true };
  const snapshot = { ...raw };
  buildFourSentencePrompt(raw);
  countFilledFourSentenceFields(raw);
  getMissingFourSentenceFields(raw);
  assert.deepEqual(raw, snapshot);
});

// ---------- 与 modes.mjs 联动 ----------

test("modes.mjs 包含 four-sentence 内置模式", () => {
  const mode = BUILTIN_MODES.find((item) => item.id === FOUR_SENTENCE_MODE_ID);
  assert.ok(mode);
  assert.equal(mode.label, "4 句话需求");
  assert.equal(mode.source, "builtin");
  assert.match(mode.guidance, /零占位符/);
  assert.match(mode.guidance, /5 个关键问题/);
  assert.equal(BUILTIN_MODES[BUILTIN_MODES.length - 1].id, "four-sentence");
});

test("getModeById(null, 'four-sentence') 正常命中", () => {
  const mode = getModeById(null, "four-sentence");
  assert.equal(mode.id, "four-sentence");
  assert.equal(mode.label, "4 句话需求");
  assert.equal(mode, BUILTIN_MODES[4]);
  assert.notEqual(mode.id, "auto");
});
